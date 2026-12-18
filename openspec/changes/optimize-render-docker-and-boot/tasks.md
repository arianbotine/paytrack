# Tasks

## 1. Otimização dos Dockerfiles e contexto de build

- [x] 1.1 Atualizar `backend/.dockerignore` para ignorar `tests/`, `coverage/`, `logs/`, `*.md`, `vitest*.ts`, `eslint.config.mjs`, `railway.toml` e `.env*`, e verificar que apenas os inputs necessários permanecem no contexto de build
- [x] 1.2 Otimizar `backend/Dockerfile` fixando `node:26.15-alpine`, reordenando camadas (`package*.json` -> `npm ci` com BuildKit cache mount e `--ignore-scripts --no-audit --no-fund` -> `prisma generate` -> cópia restrita de `src/` e configs de build), removendo `openssl` e cópias de `prisma/` do stage `production`, definindo `ENV NODE_ENV=production` e executando `CMD ["node", "dist/main"]` sob `dumb-init`; validar com `docker build -f backend/Dockerfile backend` (se Docker estiver disponível localmente) ou revisão estática do multi-stage
- [x] 1.3 Alinhar `Dockerfile` da raiz (Railway) às mesmas otimizações de `backend/Dockerfile` preservando o build context na raiz (`backend/...`), verificando consistência de base image, cache mount, usuário não-root e `CMD ["node", "dist/main"]`
- [x] 1.4 Criar `bff-mobile/.dockerignore` (ignorando `.git`, `node_modules`, `dist`, `.env*`, `Dockerfile*`, `railway.toml`, `eslint.config.mjs`, `*.md`) e otimizar `bff-mobile/Dockerfile` com `node:26.15-alpine`, BuildKit cache mount, `--no-audit --no-fund`, cópia restrita de `src/` + configs de build e `ENV NODE_ENV=production`; verificar que o build do BFF (`cd bff-mobile && npm run build`) continua íntegro

## 2. Otimização de bootstrap e runtime do backend

- [x] 2.1 Atualizar `backend/src/bootstrap-env.ts` e `ConfigModule.forRoot` em `backend/src/app.module.ts` para ignorar o carregamento de arquivo `.env` quando `NODE_ENV === 'production'` ou `NODE_ENV === 'test'`, verificando com build e suíte unitária (`cd backend && npm run build && npm test`)
- [x] 2.2 Condicionar a criação e montagem do Swagger em `backend/src/main.ts` a `NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true'` e documentar `ENABLE_SWAGGER` em `backend/.env.example`, verificando que o log de Swagger só é emitido quando habilitado
- [x] 2.3 Remover `OnModuleInit` e `await this.$connect()` de `backend/src/infrastructure/database/prisma.service.ts` para habilitar conexão sob demanda mantendo `OnModuleDestroy` (`$disconnect()` + `closeSharedPool()`), e validar com `cd backend && npm test` que todos os testes unitários passam sem regressão

## 3. Otimização de bootstrap e shutdown do BFF mobile

- [x] 3.1 Condicionar o Swagger em `bff-mobile/src/main.ts` a `NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true'`, habilitar `app.enableShutdownHooks()` e documentar `ENABLE_SWAGGER` em `bff-mobile/.env.example`, validando com `cd bff-mobile && npm run build && npm run lint:check`

## 4. Verificação integrada

- [x] 4.1 Executar as validações finais dos dois pacotes afetados (`cd backend && npm run build && npm test` e `cd bff-mobile && npm run build && npm run lint:check`) e revisar o `git diff` para confirmar conformidade com todos os cenários da spec `backend-build-and-runtime`
