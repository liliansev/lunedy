# Site de présentation (site/), fermé par un code tant que SITE_OUVERT ne vaut pas 1. Notice : site/README.md.
#
#   docker build -f deploy/site/Dockerfile -t lunedy-site .
#   docker run -e SITE_CODE=<8 caractères au moins> -p 3000:3000 lunedy-site
FROM node:22-trixie-slim AS construction
RUN corepack enable
WORKDIR /site
COPY site/package.json site/pnpm-lock.yaml site/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY site ./
ARG SITE_OUVERT=0
ENV SITE_OUVERT=$SITE_OUVERT ASTRO_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:22-trixie-slim
COPY --from=construction /site/dist /site
COPY deploy/site/serveur.mjs /serveur.mjs
ARG SITE_OUVERT=0
# Décidé à la construction : la page et le serveur s'ouvrent ensemble
RUN echo "$SITE_OUVERT" > /ouvert
ENV PORT=3000
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=4 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/sante`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["sh", "-c", "SITE_OUVERT=$(cat /ouvert) exec node /serveur.mjs"]
