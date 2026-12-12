# ==============================================================================
# Dockerfile para Backend NestJS + Prisma
# Otimizado para deploy no Render
# ==============================================================================

# ------------------------------------------------------------------------------
# Stage 1: Builder - Instala dependências e compila o TypeScript
# ------------------------------------------------------------------------------
FROM node:22-alpine AS builder

WORKDIR /app

# Copiar arquivos de dependências primeiro (cache optimization)
COPY package*.json ./
COPY tsconfig.json ./
COPY prisma.config.ts ./
COPY prisma ./prisma/

# Instalar todas as dependências sem executar lifecycle scripts arbitrários
RUN npm ci --ignore-scripts

# Gerar Prisma Client (Rust-free em src/generated/prisma) usando binário local
RUN ./node_modules/.bin/prisma generate

# Copiar código fonte
COPY . .

# Compilar TypeScript
RUN npm run build

# ------------------------------------------------------------------------------
# Stage 2: Production - Imagem final otimizada
# ------------------------------------------------------------------------------
FROM node:22-alpine AS production

WORKDIR /app

# Instalar dependências de runtime (dumb-init para signals, openssl para Prisma)
# e criar usuário não-root para segurança
RUN apk add --no-cache dumb-init openssl && \
    addgroup -g 1001 -S nodejs && \
    adduser -S nestjs -u 1001

# Copiar package.json para npm scripts
COPY --from=builder /app/package*.json ./

# Instalar apenas dependências de produção sem lifecycle scripts
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# Copiar configuração e schema do Prisma (client compilado já reside em dist/generated/prisma)
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/prisma ./prisma

# Copiar aplicação compilada
COPY --from=builder /app/dist ./dist

# Usar usuário não-root
USER nestjs

# Expor porta (Render usa variável PORT)
EXPOSE 3000

# Usar dumb-init como PID 1 para handling correto de signals
ENTRYPOINT ["dumb-init", "--"]
CMD ["npm", "run", "start:prod"]
