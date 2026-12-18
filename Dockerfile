# ==============================================================================
# Dockerfile para Backend NestJS + Prisma
# Usado pelo Railway (build context = raiz do repositório)
# ==============================================================================

# ------------------------------------------------------------------------------
# Stage 1: Builder - Instala dependências e compila o TypeScript
# ------------------------------------------------------------------------------
FROM node:26.15-alpine AS builder

WORKDIR /app

COPY backend/package.json backend/package-lock.json ./

RUN --mount=type=cache,target=/root/.npm \
    npm ci --ignore-scripts --no-audit --no-fund

COPY backend/prisma.config.ts ./
COPY backend/prisma ./prisma/

RUN ./node_modules/.bin/prisma generate

COPY backend/tsconfig.json backend/tsconfig.build.json backend/nest-cli.json backend/.swcrc ./
COPY backend/src ./src/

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
