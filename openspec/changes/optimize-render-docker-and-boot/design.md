# Design

## Context

Veja [proposal.md](proposal.md) para a motivação baseada nos logs do último deploy no Render (`dep-dcimepdbedkc73b366p0`).

Estado atual relevante:
- O `backend` usa NestJS 12 + SWC (`nest build`) + Prisma 7 (`provider = "prisma-client"`, Rust-free em `src/generated/prisma`, compilado para `dist/generated/prisma`) com `@prisma/adapter-pg` e `pg.Pool` compartilhado (`PrismaAdapterFactory`).
- O `bff-mobile` usa NestJS 12 + SWC e já executa `dumb-init node dist/main`, mas não possui `.dockerignore`, monta Swagger incondicionalmente em produção e não habilita `app.enableShutdownHooks()`.
- O repositório mantém três Dockerfiles: `backend/Dockerfile` (Render), `bff-mobile/Dockerfile` (Render) e `Dockerfile` na raiz (Railway, espelho do backend com build context na raiz).
- As migrações Prisma são executadas manualmente fora dos containers de produção.

## Goals / Non-Goals

**Goals:**
- Maximizar reaproveitamento de cache Docker nos builds do Render e reduzir o tamanho/contexto das imagens de produção.
- Reduzir o tempo de cold start e o consumo de memória no plano Free do Render (`0.1 CPU`, `512MB RAM`).
- Manter consistência entre `backend/Dockerfile`, `Dockerfile` (raiz) e `bff-mobile/Dockerfile`.
- Preservar integralmente o comportamento em desenvolvimento local e testes (`vitest`, E2E).

**Non-Goals:**
- Alterar o plano do Render (`free` vs `starter`), região (`oregon` vs `virginia`) ou blueprint `render.yaml` (tratados separadamente se priorizados depois).
- Introduzir pipeline CI/CD no GitHub Actions ou automatizar `prisma migrate deploy`.
- Modificar contratos HTTP de negócio, regras multi-tenant ou o `pg.Pool` compartilhado em `prisma-adapter.factory.ts`.

## Decisions

### 1. Reordenação de camadas, BuildKit cache mount e cópia restrita de build inputs
- **Decisão:** No stage `builder` dos Dockerfiles, copiar somente `package.json` e `package-lock.json` antes de `RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --no-audit --no-fund`. No backend, copiar `prisma.config.ts` e `prisma/` apenas após `npm ci` para executar `./node_modules/.bin/prisma generate`, e então copiar explicitamente `tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`, `.swcrc` e `src/` antes de `npm run build`. No stage `production`, usar o mesmo cache mount com `npm ci --omit=dev --ignore-scripts --no-audit --no-fund` (dispensando `npm cache clean --force`).
- **Racional:** Evita que alterações em `prisma/schema.prisma`, `tsconfig.json`, testes ou arquivos auxiliares invalidem o `npm ci` (890 pacotes no builder) ou o `nest build`. O cache mount evita gravar o cache do npm na camada da imagem.
- **Alternativas consideradas:** Manter `COPY . .` confiando apenas no `.dockerignore` (mais frágil a novos arquivos temporários na raiz do pacote). Usar `pnpm`/monorepo workspace prune (escopo invasivo fora da stack atual npm 11).

### 2. Stage de produção enxuto e execução direta do Node.js
- **Decisão:** Fixar `node:26.15-alpine` (alinhado ao `.nvmrc`), remover `openssl` e cópias de `prisma/` + `prisma.config.ts` do stage `production` do backend, definir `ENV NODE_ENV=production` e usar `ENTRYPOINT ["dumb-init", "--"]` com `CMD ["node", "dist/main"]`.
- **Racional:** Com Prisma 7 Rust-free + `pg` puro JS e migrações manuais externas, `openssl` e o schema não são necessários em runtime. Executar `node dist/main` diretamente elimina o processo filho do `npm` (~30–50MB de RAM e latência de boot).
- **Alternativas consideradas:** Manter `prisma/` e `openssl` caso futuramente se use `preDeployCommand` no Render Starter (facilmente reversível se/quando migrar de plano).

### 3. Swagger condicional via `ENABLE_SWAGGER`
- **Decisão:** Em `backend/src/main.ts` e `bff-mobile/src/main.ts`, montar `SwaggerModule.createDocument` e `SwaggerModule.setup` somente quando `process.env.NODE_ENV !== 'production' || process.env.ENABLE_SWAGGER === 'true'`. Documentar `ENABLE_SWAGGER` em `backend/.env.example` e `bff-mobile/.env.example`.
- **Racional:** `SwaggerModule.createDocument` reflete metadados de todos os controllers e DTOs no startup, pesando vários segundos na CPU compartilhada do Render Free, além de expor a superfície completa da API em produção sem necessidade.
- **Alternativas consideradas:** Desabilitar Swagger definitivamente em produção sem flag (pior ergonomia caso seja necessário inspecionar docs em staging/prod pontualmente).

### 4. Ignorar `.env` em produção
- **Decisão:** Em `backend/src/bootstrap-env.ts`, executar `dotenv.config()` somente quando `process.env.NODE_ENV !== 'test' && process.env.NODE_ENV !== 'production'`. Em `backend/src/app.module.ts`, configurar `ignoreEnvFile: process.env.NODE_ENV === 'test' || process.env.NODE_ENV === 'production'`.
- **Racional:** Elimina leitura redundante de disco e ruído nos logs de produção (`◇ injected env (0) from .env`), garantindo que produção dependa exclusivamente das variáveis injetadas pela plataforma.

### 5. Conexão sob demanda no `PrismaService` e shutdown hooks no BFF
- **Decisão:** Remover `OnModuleInit` / `await this.$connect()` de `backend/src/infrastructure/database/prisma.service.ts`, mantendo `OnModuleDestroy` (`$disconnect()` + `closeSharedPool()`). Adicionar `app.enableShutdownHooks()` em `bff-mobile/src/main.ts`.
- **Racional:** O `pg.Pool` compartilhado já abre conexões sob demanda na primeira query com `connectionTimeoutMillis: 30000`. Remover o `$connect()` síncrono libera o `app.listen()` imediatamente no cold start, mesmo quando o Neon Free está suspenso.
- **Alternativas consideradas:** Manter `$connect()` síncrono para fail-fast de credenciais (mantém o cold start do Neon bloqueando o startup HTTP do Render).

## Risks / Trade-offs

- **[Primeira requisição absorve despertar do Neon]** → Quando o Neon Free estiver suspenso, a primeira query após o boot arcará com a latência de reativação (antes absorvida no boot). Mitigação: o pool já possui `connectionTimeoutMillis: 30000` e `/api/health` responde instantaneamente para o Render considerar o serviço saudável.
- **[Erro de `DATABASE_URL` inválida só aparece na primeira query]** → Como `PrismaAdapterFactory.resolveDatabaseUrl` valida a presença da env ainda no construtor do `PrismaService` (durante `NestFactory.create`), ausência da variável continua falhando no boot; apenas erros de rede/credencial ficam para a primeira query.
- **[Dependência de `node:26.15-alpine` fixa]** → Exige atualizar o tag do Dockerfile quando `.nvmrc` subir de versão minor. Mitigação: manter alinhamento explícito com `.nvmrc`.
- **[Execução manual futura de `prisma migrate deploy` via Render Shell]** → Sem `prisma/` na imagem final, migrações continuam sendo rodadas externamente (localmente ou via CI), conforme já documentado em `render.yaml`.

## Migration Plan

1. Aplicar as alterações nos Dockerfiles, `.dockerignore`, arquivos de bootstrap e `.env.example`.
2. Validar localmente `npm run build` e testes unitários em `backend/` e `npm run build` + `npm run lint:check` em `bff-mobile/`.
3. Após merge na `main`, acompanhar o deploy automático no Render verificando:
   - Tempo de build e reaproveitamento de cache;
   - Ausência de `> paytrack-backend@1.0.0 start:prod` e `◇ injected env (0) from .env` nos logs;
   - Redução do tempo entre início do processo e `PayTrack API running on port ...`;
   - Resposta `200` em `/api/health` e `/bff/health`, e `404` em `/api/docs` e `/bff/docs` (sem `ENABLE_SWAGGER=true`).
4. **Rollback:** Reverter o commit na `main` ou usar rollback de deploy no painel do Render; não há alteração de schema nem de dados.
