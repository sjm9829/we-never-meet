FROM node:24-alpine@sha256:d32cdf619f63fe0471182d08996dd516c6275bb5fd31ae06e55a570bd9e1ad43 AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine@sha256:d32cdf619f63fe0471182d08996dd516c6275bb5fd31ae06e55a570bd9e1ad43

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=5173 \
    WNM_DB_PATH=/var/lib/we-never-meet/we-never-meet.sqlite \
    WNM_BACKUP_DIR=/var/lib/we-never-meet/backups

WORKDIR /app
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node server.mjs ./
COPY --chown=node:node server/ ./server/
COPY --chown=node:node scripts/backup-db.mjs scripts/backup-scheduler.mjs scripts/check-db.mjs scripts/snapshot-db.mjs ./scripts/

USER node

EXPOSE 5173
VOLUME ["/var/lib/we-never-meet"]

HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:5173/healthz').then(async (response) => { const body = await response.json(); if (!response.ok || !body.ok || !body.dataReady) process.exit(1); }).catch(() => process.exit(1));"

CMD ["node", "server.mjs"]
