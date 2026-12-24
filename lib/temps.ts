// Moment d'une vidéo : « 4:05 », « 1:02:03 » au-delà d'une heure.
export function moment(secondes: number) {
  const s = Math.max(0, Math.floor(secondes));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const reste = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${reste}` : `${m}:${reste}`;
}
