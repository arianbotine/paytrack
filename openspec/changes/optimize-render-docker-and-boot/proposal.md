# Proposal

## Why

A análise dos logs do último deploy no Render (`paytrack-backend`, deploy `dep-dcimepdbedkc73b366p0`) revelou dois gargalos diretamente controláveis no repositório: (1) os Dockerfiles invalidam o cache de dependências (`npm ci`) quando arquivos de schema/config mudam, copiam contexto desnecessário e incluem artefatos dispensáveis no stage de produção; e (2) o boot do NestJS em produção leva **20,1 segundos** no plano Free do Render devido ao wrapper `npm` como processo filho, geração incondicional de Swagger no startup, tentativa de leitura de `.env` inexistente e conexão síncrona (`$connect()`) bloqueando a abertura da porta HTTP contra o Neon Free (scale-to-zero).

## What Changes

- Otimizar [backend/Dockerfile](file:///home/arian/workspace/paytrack/backend/Dockerfile), [bff-mobile/Dockerfile](file:///home/arian/workspace/paytrack/bff-mobile/Dockerfile) e o [Dockerfile](file:///home/arian/workspace/paytrack/Dockerfile) da raiz:
  - Fixar a imagem base em `node:26.15-alpine` (alinhada ao `.nvmrc`).
  - Reordenar camadas do stage `builder` (`package*.json` -> `npm ci` -> `prisma generate` -> cópia restrita dos inputs de build) usando BuildKit cache mount (`--mount=type=cache,target=/root/.npm`) e flags `--ignore-scripts --no-audit --no-fund`.
  - Remover `openssl` e cópias de `prisma/` + `prisma.config.ts` do stage `production` do backend (Prisma 7 Rust-free com `@prisma/adapter-pg` e migrações executadas fora do container).
  - Substituir `CMD ["npm", "run", "start:prod"]` por `CMD ["node", "dist/main"]` no backend e definir `ENV NODE_ENV=production` no stage final.
- Reforçar [backend/.dockerignore](file:///home/arian/workspace/paytrack/backend/.dockerignore) e criar `bff-mobile/.dockerignore` para excluir testes, cobertura, logs, documentação e arquivos de configuração não usados no build.
- Otimizar o startup em produção do `backend` e do `bff-mobile`:
  - Condicionar a geração e montagem do Swagger (`/api/docs` e `/bff/docs`) para ocorrer apenas fora de produção ou quando `ENABLE_SWAGGER=true`.
  - Pular carregamento de arquivo `.env` em `NODE_ENV === 'production'` no `backend/src/bootstrap-env.ts` e no `ConfigModule.forRoot` do `backend/src/app.module.ts`.
  - Tornar a conexão do `PrismaService` sob demanda (remover `await this.$connect()` síncrono de `onModuleInit`, mantendo `onModuleDestroy` para encerramento gracioso do pool).
  - Habilitar `app.enableShutdownHooks()` em `bff-mobile/src/main.ts`.

## Capabilities

### New Capabilities

- `backend-build-and-runtime`: Define os requisitos duráveis de empacotamento Docker (base pinada, cache de camadas, contexto enxuto e execução direta do Node) e inicialização de runtime em produção (Swagger condicional, carregamento de `.env` apenas fora de produção, conexão sob demanda ao banco e shutdown gracioso) para os serviços NestJS (`backend` e `bff-mobile`).

### Modified Capabilities

<!-- Nenhum requisito de capability existente está sendo alterado. -->

## Impact

- **Infraestrutura / Docker:** `backend/Dockerfile`, `bff-mobile/Dockerfile`, `Dockerfile` (raiz), `backend/.dockerignore`, `bff-mobile/.dockerignore`.
- **Backend (`backend/`):** `src/main.ts`, `src/app.module.ts`, `src/bootstrap-env.ts`, `src/infrastructure/database/prisma.service.ts` e documentação de variáveis de ambiente (`.env.example` para `ENABLE_SWAGGER`).
- **BFF Mobile (`bff-mobile/`):** `src/main.ts` e `.env.example` (para `ENABLE_SWAGGER`).
- **Comportamento observável:** Em produção (`NODE_ENV=production`), `/api/docs` e `/bff/docs` deixam de ser expostos por padrão (reativáveis via `ENABLE_SWAGGER=true`); a porta HTTP do backend abre imediatamente sem aguardar despertar do Neon.
