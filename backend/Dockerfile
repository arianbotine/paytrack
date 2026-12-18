# ==============================================================================
# Dockerfile para Backend NestJS + Prisma
# Otimizado para deploy no Render
# ==============================================================================

# ------------------------------------------------------------------------------
# Stage 1: Builder - Instala dependências e compila o TypeScript
# ------------------------------------------------------------------------------
FROM node:26.15-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./

RUN --mount=type=cache,target=/root/.npm \
    npm ci --ignore-scripts --no-audit --no-fund

COPY prisma.config.ts ./
COPY prisma ./prisma/

RUN ./node_modules/.bin/prisma generate

COPY tsconfig.json tsconfig.build.json nest-cli.json .swcrc ./
COPY src ./src/

RUN npm run build

# ------------------------------------------------------------------------------
# Stage 2: Production - Imagem final otimizada
# ------------------------------------------------------------------------------
FROM node:26.15-alpine AS production

WORKDIR /app

ENV NODE_ENV=production

RUN apk add --no-cache dumb-init && \
    addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

COPY --from=builder /app/package.json /app/package-lock.json ./

RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --ignore-scripts --no-audit --no-fund

COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist

USER nestjs

EXPOSE 3000

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/main"]
