# Autonome : ce dossier peut vivre dans son propre dépôt.
ARG NODE_IMAGE=node:22-slim
FROM ${NODE_IMAGE} AS build
WORKDIR /srv
RUN corepack enable
COPY package.json pnpm-lock.yaml .pnpmfile.cjs ./
COPY atrium ./atrium
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM ${NODE_IMAGE}
WORKDIR /srv
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /srv/chatbot/.next/standalone ./
COPY --from=build /srv/chatbot/.next/static ./chatbot/.next/static
USER node
CMD ["node", "chatbot/server.js"]
