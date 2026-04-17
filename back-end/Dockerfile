# Stage 1: Dependencies
FROM node:22-alpine AS deps
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# Stage 2: Build
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Force la régénération du client Prisma à chaque build (gitignored, pas dans le contexte)
RUN npx prisma generate
RUN pnpm build

# Stage 3: Production
FROM node:22-alpine AS production
RUN corepack enable
WORKDIR /app

RUN apk add --no-cache curl

COPY --from=deps /app/package.json /app/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod

COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/prisma.config.ts ./
COPY start.sh ./
RUN chmod +x start.sh

RUN chown -R node:node /app

USER node

ENV PORT=3001
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:3001/api/v1/health || exit 1

CMD ["./start.sh"]
