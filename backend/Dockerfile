# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder

WORKDIR /app/backend

RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

RUN npx prisma generate && npm run build && npm prune --omit=dev

FROM node:22-alpine AS runner

WORKDIR /app/backend

RUN apk add --no-cache openssl

ENV NODE_ENV=production
ENV BACKEND_PORT=4000

COPY --from=builder --chown=node:node /app/backend/dist ./dist
COPY --from=builder --chown=node:node /app/backend/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/backend/package.json ./package.json
COPY --from=builder --chown=node:node /app/backend/prisma ./prisma

USER node

EXPOSE 4000

CMD ["node", "dist/main.js"]
