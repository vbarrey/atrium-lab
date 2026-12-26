# Autonome : ce dossier peut vivre dans son propre dépôt.
ARG NODE_IMAGE=node:22-slim
# L'image précédente, donnée par `npm run deploy` : les onglets encore ouverts lui
# demandent des fichiers JS, qu'on garde donc une semaine.
ARG PREVIOUS=${NODE_IMAGE}
FROM ${NODE_IMAGE} AS build
WORKDIR /srv
RUN corepack enable
COPY package.json pnpm-lock.yaml .pnpmfile.cjs ./
COPY atrium ./atrium
RUN pnpm install --frozen-lockfile
COPY . .
ARG ATRIUM_BUILD
RUN pnpm build

FROM ${PREVIOUS} AS previous
USER root
RUN mkdir -p /srv/support/.next/static && find /srv/support/.next/static -type f -mtime +7 -delete

FROM ${NODE_IMAGE}
WORKDIR /srv
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /srv/support/.next/standalone ./
COPY --from=previous /srv/support/.next/static ./support/.next/static
COPY --from=build /srv/support/.next/static ./support/.next/static
USER node
CMD ["node", "support/server.js"]
