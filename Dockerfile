# Image de Lunedy. Deux façons de la déployer :
# - la dernière étape, « autonome » (type « Dockerfile » de Coolify, sans étape choisie) : une seule image qui migre puis
#   sert, remplacée sans coupure ;
# - les étapes « migrate » et « app » séparées (Docker Compose) :
#   le site est coupé une dizaine de secondes à chaque mise en ligne.
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

# Dépendances, y compris la CLI Prisma (postinstall : prisma generate)
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY prisma ./prisma
# prisma.config.ts lit DATABASE_URL : une valeur factice suffit pour générer le client
ENV DATABASE_URL=postgresql://construction:construction@localhost:5432/construction
RUN pnpm install --frozen-lockfile

FROM deps AS builder
COPY . .
ENV SKIP_ENV_VALIDATION=1 NEXT_TELEMETRY_DISABLED=1
# Marque blanche (lib/marque.ts) : lue aussi pendant la construction (pages prérendues, next.config.ts). Vides, la
# marque est Lunedy. Les mêmes valeurs sont données à l'exécution .
ARG MARQUE_NOM MARQUE_NOM_COURT MARQUE_DESCRIPTION MARQUE_LOGO_URL MARQUE_ICONES_DIR MARQUE_ACCENT MARQUE_SITE_URL \
  MARQUE_CONTACT MARQUE_HEBERGEUR MARQUE_CGV_URL MARQUE_CONFIDENTIALITE_URL STRIPE_PORTAIL_URL FONCTION_LAB FONCTION_CIRCLE \
  BETTER_AUTH_URL EMAIL_FROM
# Image pour plusieurs organismes : NEXT_PUBLIC_MULTI_ORGANISMES=1, sans aucune
# valeur de marque (chaque organisme a la sienne au registre). Une image construite sans ce drapeau refuse de démarrer
# avec un registre (instrumentation.ts).
ARG NEXT_PUBLIC_MULTI_ORGANISMES
# Clé des Server Actions, la même d'une version à l'autre : une page ouverte avant une mise en ligne sait encore
# enregistrer après. Vide, chaque construction tire la sienne et cette page doit être rechargée.
ARG NEXT_SERVER_ACTIONS_ENCRYPTION_KEY
RUN pnpm build

# Image courte qui applique les migrations avant chaque mise en ligne : la base de l'installation, ou, avec un registre
# (REGISTRE_DATABASE_URL), celle de chaque organisme (scripts/orgs/migrer-tout.ts : un échec isolé passe l'organisme en
# MIGRATION_ECHEC sans arrêter la mise en ligne ; aucune base migrée l'arrête).
FROM deps AS migrate
COPY scripts/orgs ./scripts/orgs
COPY lib/organisme/chiffrement.ts lib/organisme/services.ts ./lib/organisme/
CMD ["sh", "-c", "if [ -n \"$REGISTRE_DATABASE_URL\" ]; then exec pnpm exec tsx --conditions=react-server scripts/orgs/migrer-tout.ts; else exec pnpm prisma migrate deploy; fi"]

# Outils de migration seuls, pour l'étape « autonome » : la CLI Prisma et dotenv (lu par prisma.config.ts), aux versions
# du verrou, sans le reste des dépendances
FROM deps AS outils-migration
WORKDIR /migrations
RUN node -e 'const { devDependencies: d, packageManager } = require("/app/package.json"); console.log(JSON.stringify({ name: "migrations", private: true, packageManager, dependencies: { dotenv: d.dotenv, prisma: d.prisma } }))' > /tmp/package.json \
  && mv /tmp/package.json package.json \
  && cp /app/pnpm-lock.yaml /app/pnpm-workspace.yaml ./ \
  && pnpm install --no-frozen-lockfile --prefer-offline \
  && cp /app/prisma.config.ts ./ \
  && mkdir prisma \
  && cp -r /app/prisma/schema.prisma /app/prisma/migrations prisma/

# Image de l'application : serveur Next autonome
FROM node:22-alpine AS app
WORKDIR /app
# Dates formatées côté serveur à l'heure de Paris (inscription, fin d'accès), pas en UTC
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 TZ=Europe/Paris
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
COPY --chown=node:node deploy/image/repartir.mjs ./repartir.mjs
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --start-interval=1s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/sante >/dev/null || exit 1
# Plusieurs organismes : PROCESSUS=4 lance quatre serveurs et les répartit entre eux ; sinon, server.js tel quel
CMD ["node", "repartir.mjs"]

# Image autonome : l'application et ses migrations (deploy/image/demarrer.sh). Doit rester la dernière étape : Coolify
# construit la dernière et y lit HEALTHCHECK, sur lequel repose le remplacement sans coupure (deploy/image/sante.sh).
FROM app AS autonome
# Dossier commun aux versions successives, à monter en volume (app/api/fichiers-page) ; créé ici pour que le volume neuf
# appartienne à node
ENV CHECKPOINT_DISABLE=1 PRISMA_HIDE_UPDATE_MESSAGE=1 FICHIERS_PAGE_COMMUNS=/fichiers-page
USER root
RUN install -d -o node -g node /fichiers-page
USER node
COPY --from=outils-migration --chown=node:node /migrations /migrations
COPY --chown=node:node deploy/image /demarrage
HEALTHCHECK --interval=5s --timeout=5s --start-period=90s --start-interval=1s --retries=1 CMD ["/demarrage/sante.sh"]
CMD ["/demarrage/demarrer.sh"]
