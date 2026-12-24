#!/bin/sh
# Contrôle de santé de l'image autonome (HEALTHCHECK du Dockerfile, lu par Coolify et par Traefik).
# Arrêt demandé (demarrer.sh) : malade tout de suite, le proxy cesse d'envoyer des visiteurs ici.
[ -e /tmp/arret ] && exit 1

if wget -q -T 4 -O /dev/null "http://127.0.0.1:${PORT:-3000}/api/sante"; then
  touch /tmp/sain
  exit 0
fi

# Une réponse manquée alors que le serveur allait bien il y a moins d'une minute : un à-coup (construction en cours sur le
# même serveur, base qui redémarre), pas de quoi retirer le site. Un serveur qui n'a encore jamais répondu échoue ici.
[ -n "$(find /tmp/sain -mmin -1 2>/dev/null)" ]
