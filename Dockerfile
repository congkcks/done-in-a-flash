# syntax=docker/dockerfile:1

FROM node:22-alpine AS frontend-builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_API_URL=""
ARG VITE_APP_URL=""
ARG VITE_AUTH_MODE=""

ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_APP_URL=${VITE_APP_URL}
ENV VITE_AUTH_MODE=${VITE_AUTH_MODE}
ENV NITRO_PRESET=node-server

RUN npm run build

FROM node:22-alpine AS backend-builder

WORKDIR /app/backend

RUN apk add --no-cache openssl

COPY backend/package.json backend/package-lock.json ./
RUN npm ci

COPY backend/ ./

RUN npx prisma generate && npm run build && npm prune --omit=dev

FROM node:22-alpine AS runner

WORKDIR /app

RUN apk add --no-cache openssl

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=10000
ENV BACKEND_PORT=4000
ENV BACKEND_INTERNAL_URL=http://127.0.0.1:4000

COPY --from=frontend-builder --chown=node:node /app/.output ./.output
COPY --from=backend-builder --chown=node:node /app/backend/dist ./backend/dist
COPY --from=backend-builder --chown=node:node /app/backend/node_modules ./backend/node_modules
COPY --from=backend-builder --chown=node:node /app/backend/package.json ./backend/package.json
COPY --from=backend-builder --chown=node:node /app/backend/prisma ./backend/prisma
COPY --chown=node:node docker-entrypoint.sh ./docker-entrypoint.sh

RUN sed -i 's/\r$//' ./docker-entrypoint.sh && chmod +x ./docker-entrypoint.sh

USER node

EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 10000) + '/api/health').then((r) => process.exit(r.status < 500 ? 0 : 1)).catch(() => process.exit(1))"

CMD ["./docker-entrypoint.sh"]
