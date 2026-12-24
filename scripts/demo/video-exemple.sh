#!/bin/bash
# Refait la vidéo d'exemple de la démo (scripts/demo/stockage/demo/video) : deux minutes, deux qualités, sans son. Elle est
# rangée dans le dépôt : ce script ne sert qu'à la redessiner. Il demande ffmpeg (avec drawtext) et la police Inter.
#
#   scripts/demo/video-exemple.sh [dossier des polices Inter]
set -euo pipefail

SORTIE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)/stockage/demo/video"
POLICES="${1:-/usr/share/fonts/opentype/inter}"
DUREE=120
CADENCE=10
SEGMENT=10

TRAVAIL="$(mktemp -d)"
trap 'rm -rf "$TRAVAIL"' EXIT
printf 'Vidéo d’exemple' >"$TRAVAIL/titre.txt"
printf 'La vidéo de votre leçon se lit ici.' >"$TRAVAIL/texte.txt"
printf '%s' '%{pts:gmtime:0:%M\:%S} / 02:00' >"$TRAVAIL/temps.txt"

rm -rf "$SORTIE"
mkdir -p "$SORTIE"

# Segments en .mpegts et non .ts : le dépôt prendrait un .ts pour du TypeScript
ffmpeg -y -hide_banner -loglevel error \
  -f lavfi -i "color=c=0x17171a:s=1280x720:r=$CADENCE:d=$DUREE" \
  -f lavfi -i "color=c=0xf4f4f5:s=1280x6:r=$CADENCE:d=$DUREE" \
  -filter_complex "
    [0:v]
    drawtext=fontfile=$POLICES/Inter-SemiBold.otf:textfile=$TRAVAIL/titre.txt:fontsize=52:fontcolor=0xf4f4f5:x=(w-text_w)/2:y=290,
    drawtext=fontfile=$POLICES/Inter-Regular.otf:textfile=$TRAVAIL/texte.txt:fontsize=24:fontcolor=0xb4b4bb:x=(w-text_w)/2:y=374,
    drawtext=fontfile=$POLICES/Inter-Medium.otf:textfile=$TRAVAIL/temps.txt:fontsize=20:fontcolor=0x8b8b94:x=(w-text_w)/2:y=436
    [fond];
    [fond][1:v]overlay=x='-W+W*t/$DUREE':y=H-h,split=2[grand][petit];
    [petit]scale=-2:480[petit480]" \
  -map "[grand]" -map "[petit480]" \
  -c:v libx264 -preset veryslow -profile:v main -level:v:0 3.1 -level:v:1 3.0 -refs 3 -crf:v:0 28 -crf:v:1 29 -tune stillimage \
  -g $((CADENCE * SEGMENT)) -keyint_min $((CADENCE * SEGMENT)) -sc_threshold 0 -pix_fmt yuv420p \
  -f hls -hls_time $SEGMENT -hls_playlist_type vod -hls_flags independent_segments \
  -hls_segment_filename "$SORTIE/%v/seg_%03d.mpegts" \
  -var_stream_map "v:0,name:720p v:1,name:480p" \
  "$SORTIE/%v/index.m3u8"

# La playlist maîtresse s'écrit à la main : sans débit imposé, ffmpeg n'y inscrit aucune qualité
debit() {
  local plus_gros=0 taille segment
  for segment in "$SORTIE/$1"/seg_*.mpegts; do
    taille="$(wc -c <"$segment")"
    [ "$taille" -le "$plus_gros" ] || plus_gros="$taille"
  done
  echo $((plus_gros * 8 / SEGMENT))
}
{
  echo "#EXTM3U"
  echo "#EXT-X-VERSION:6"
  echo "#EXT-X-INDEPENDENT-SEGMENTS"
  echo "#EXT-X-STREAM-INF:BANDWIDTH=$(debit 720p),RESOLUTION=1280x720,FRAME-RATE=$CADENCE.000,CODECS=\"avc1.4d401f\""
  echo "720p/index.m3u8"
  echo "#EXT-X-STREAM-INF:BANDWIDTH=$(debit 480p),RESOLUTION=854x480,FRAME-RATE=$CADENCE.000,CODECS=\"avc1.4d401e\""
  echo "480p/index.m3u8"
} >"$SORTIE/master.m3u8"
