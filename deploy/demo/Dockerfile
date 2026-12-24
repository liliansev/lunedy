# Image de la démo : l'application, sa base et ses faux services dans un seul conteneur, sur un seul port. Rien n'y est
# gardé, aucune clé n'y entre. Notice : scripts/demo/README.md.
#
#   docker build -f deploy/demo/Dockerfile --build-arg DEMO_URL=https://demo.exemple.fr -t lunedy-demo .
#   docker run -e DEMO_CODE=<8 caractères au moins> -p 3000:3000 lunedy-demo
FROM node:22-trixie-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable \
  && install -d -o node -g node /app
# initdb refuse root
USER node
WORKDIR /app
COPY --chown=node:node package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY --chown=node:node prisma ./prisma
# prisma.config.ts lit DATABASE_URL : une valeur factice suffit pour générer le client
RUN DATABASE_URL=postgresql://construction:construction@localhost:5432/construction pnpm install --frozen-lockfile
COPY --chown=node:node . .
# L'adresse publique est inscrite dans l'application à la compilation : la changer demande de reconstruire
ARG DEMO_URL
ENV DEMO_URL=$DEMO_URL PORT=3000
RUN test -n "$DEMO_URL" && node scripts/demo/demarrer.mjs --construire && rm -rf /tmp/lunedy-demo
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=120s --retries=4 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/sante`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "scripts/demo/demarrer.mjs"]
