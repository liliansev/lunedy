#!/bin/sh
# Démarrage de l'image autonome (dernière étape du Dockerfile) : migrations, puis serveur, avec un arrêt qui laisse au
# proxy le temps de ne plus envoyer personne ici. C'est ce qui permet une mise en ligne sans coupure : Coolify démarre la
# nouvelle version à côté de l'ancienne, attend qu'elle réponde, puis arrête l'ancienne.
set -eu

# Marques lues par sante.sh ; un conteneur redémarré garde ses fichiers
rm -f /tmp/arret /tmp/sain

if [ -n "${REGISTRE_DATABASE_URL:-}" ]; then
  echo "[demarrage] Plusieurs organismes (REGISTRE_DATABASE_URL) : cette image ne sait migrer qu'une base" >&2
  exit 1
fi

# L'ancienne version sert encore pendant ce temps : une migration doit rester lisible par elle (ajouts seulement). Si elle
# échoue, ce conteneur s'arrête et l'ancienne version continue.
(cd /migrations && ./node_modules/.bin/prisma migrate deploy)

cd /app
# Fichiers de page (/_next/static) déposés dans le dossier commun avant que cette version ne serve : l'ancienne sait ainsi
# les donner tant qu'elles répondent ensemble, et la suivante saura donner ceux-ci à une page ouverte avant elle
# (app/api/fichiers-page). Un dossier absent ou fermé ne bloque pas la mise en ligne.
commun=${FICHIERS_PAGE_COMMUNS:-}
fichiers_de_page() { (cd /app/.next/static && find . -type f); }
if [ -n "$commun" ] && [ -w "$commun" ]; then
  fichiers_de_page | while read -r fichier; do
    [ -e "$commun/$fichier" ] && continue
    mkdir -p "$commun/${fichier%/*}"
    # Copie puis renommage : personne ne lit un fichier à moitié écrit
    cp "/app/.next/static/$fichier" "$commun/$fichier.en-cours" && mv "$commun/$fichier.en-cours" "$commun/$fichier"
  done || echo "[demarrage] fichiers de page non déposés dans $commun, la mise en ligne continue" >&2
  fichiers_de_page | (cd "$commun" && xargs touch -c) || true
else
  commun=
fi

node server.js &
serveur=$!

# Le proxy ne retire un conteneur que s'il est arrêté ou jugé malade. À l'ordre d'arrêt, sante.sh le déclare donc malade,
# le serveur répond encore le temps que le proxy l'apprenne, puis il finit les requêtes en cours et s'arrête.
arreter() {
  trap '' TERM INT
  echo "[demarrage] arrêt demandé : le serveur répond encore ${DELAI_ARRET:-10} s, le temps que le proxy cesse d'envoyer ici"
  touch /tmp/arret
  # Les fichiers de cette version sont datés de son dernier jour de service ; ceux qui n'ont servi à aucune version
  # depuis 30 jours partent
  if [ -n "$commun" ]; then
    { fichiers_de_page | (cd "$commun" && xargs touch -c); find "$commun" -type f -mtime +30 -exec rm -f {} +; } || true
  fi
  sleep "${DELAI_ARRET:-10}"
  kill -TERM "$serveur" 2>/dev/null || true
}
trap arreter TERM INT

# wait rend la main dès qu'un signal arrive : on attend de nouveau tant que le serveur vit
code=0
wait "$serveur" || code=$?
while kill -0 "$serveur" 2>/dev/null; do
  code=0
  wait "$serveur" || code=$?
done
exit "$code"
