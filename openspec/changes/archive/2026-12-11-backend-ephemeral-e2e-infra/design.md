# Design

## Context

Ver `proposal.md` para motivação e `specs/backend-e2e-runtime/spec.md` para os requisitos comportamentais.

O pacote `backend` (NestJS + Prisma + PostgreSQL 16) possui 63 arquivos `*.e2e-spec.ts` (64 contextos `setupE2ETest()`, pois `payments-get.e2e-spec.ts` declara dois blocos `describe` independentes). O backend não depende de Redis, mensageria ou object storage em runtime, e o `better-auth` já é substituído por mock via `moduleNameMapper` em `backend/tests/jest-e2e.json`.

Restrições e lacunas observadas no código atual:
- `AppModule` carrega `ConfigModule.forRoot({ isGlobal: true })`, que lê `backend/.env` para qualquer chave ausente em `process.env`.
- `AuthController` altera limites de throttling de login e aceita refresh token no header `Authorization` quando `NODE_ENV === 'test'`.
- `PrismaService` monta sua URL anexando parâmetros de keepalive e pool (`keepalives`, `connection_limit`, `pool_timeout`) diretamente a `process.env.DATABASE_URL`, e mantém um método `cleanDatabase()` sem uso em todo o projeto.
- Os 63 specs existentes invocam `setupE2ETest()` no `beforeAll` e `teardownE2ETest({ app, prisma, testSchema })` no `afterAll` (sem passar `originalDatabaseUrl`).
- Há código morto confirmado na pasta de testes: `backend/tests/helpers/shared-auth.helper.ts` (`getSharedAuth`, `clearAuthCache`), `createMultipleUsers()` em `backend/tests/helpers/auth.helper.ts` e o template defasado `backend/tests/e2e/EXAMPLE-COMPLETE.e2e-spec.ts.example`.
- Há controllers/rotas recentes sem cobertura E2E: `system-settings` (`GET /system-settings/features`, `GET/PATCH /admin/system-settings`), `reports` (`GET /reports/installment-items`, `grouped`, `grouped-by-tag`), `ai-query` (`POST /ai-query/chat`) e `payments` (`GET/DELETE /payments/:id`).
- `backend/package.json` não possui o driver `pg`; o acesso ao PostgreSQL é feito exclusivamente via `@prisma/client`.

## Goals / Non-Goals

**Goals:**
- Garantir execução autônoma de `cd backend && npm run test:e2e` (e `make tests`) sem nenhum pré-requisito de banco local rodando ou `backend/.env` configurado.
- Provisionar 1 instância efêmera de PostgreSQL 16 por execução, aplicando as migrações Prisma versionadas uma única vez.
- Isolar cada contexto `setupE2ETest()` em um banco de dados dedicado clonado do banco template migrado, descartando-o no teardown sem quebrar a assinatura esperada pelos 63 specs existentes.
- Eliminar completamente código morto e utilitários legados ligados à infraestrutura de testes E2E.
- Garantir que todos os testes antigos passem contra o schema migrado real (reconciliando divergências reais ou cenários modificados) e adicionar cobertura E2E para os endpoints descobertos, validando qualidade real do projeto.

**Non-Goals:**
- Paralelização de suites E2E entre múltiplos workers Jest (execução sequencial é requisito explícito).
- Isolamento automático por `it` via truncate global (vários specs existentes criam dados base no `beforeAll` e os compartilham entre `it`s).
- Subir o serviço Python `ai-query-engine` real na suíte E2E do backend (a fronteira HTTP externa do `AiQueryService` é simulada no teste para manter o backend independente).
- Refatorações arquiteturais fora do escopo de testes/correções pontuais evidenciadas pela suíte.

## Decisions

### 1. Orquestração efêmera com `@testcontainers/postgresql` em `globalSetup` / `globalTeardown`
- **Decisão**: Subir um único container `postgres:16-alpine` no `globalSetup` do Jest usando `@testcontainers/postgresql`, configurado com porta aleatória livre, volume em memória (`tmpfs` em `/var/lib/postgresql/data`) e flags de banco efêmero (`fsync=off`, `synchronous_commit=off`, `full_page_writes=off`), e encerrá-lo no `globalTeardown`.
- **Racional**:
  - Garante isolamento total do `paytrack-db` de desenvolvimento (porta `5433`), permitindo rodar `npm run test:e2e` com `make up` ligado ou desligado.
  - O sidecar Ryuk do Testcontainers garante a remoção do container mesmo sob `Ctrl+C`, crash ou `SIGKILL`.
  - 1 container por execução + clonagem de template entrega o mesmo isolamento de 1 container por arquivo com custo de startup único (~2–4 s).
- **Alternativas consideradas**:
  - *Docker CLI via `child_process`*: zero nova dependência, porém exige boilerplate de polling/parsing de porta e não limpa containers órfãos em `SIGKILL`.
  - *1 container por arquivo `.e2e-spec.ts`*: inviável para 63+ arquivos sequenciais (overhead de vários minutos).

### 2. Isolamento por contexto via `CREATE DATABASE ... TEMPLATE` (substituindo `copySchemaStructure`)
- **Decisão**:
  1. No `globalSetup`, criar um banco template exclusivo da execução (`paytrack_e2e_template_<id>`) e executar `npx prisma migrate deploy` sobre ele uma única vez.
  2. Em cada `setupE2ETest()`, criar um banco isolado `e2e_<uuid>` a partir do template (`CREATE DATABASE "e2e_<uuid>" TEMPLATE "<template>"`) e configurar `DATABASE_URL` e `DIRECT_DATABASE_URL` apontando para esse banco antes de instanciar `AppModule`.
  3. Em cada `teardownE2ETest()`, desconectar `prisma`, fechar `app`, executar `DROP DATABASE IF EXISTS "e2e_<uuid>" WITH (FORCE)` (nativo no PostgreSQL 16) e restaurar `process.env` internamente.
- **Racional**:
  - Elimina o SQL dinâmico frágil de `copySchemaStructure()`, corrigindo o bug que removia `DEFAULT` de colunas enum e copiava `_prisma_migrations`.
  - Mantém fidelidade integral às migrações versionadas do Prisma (constraints, defaults, índices, tipos e futuras extensões).
  - Em `tmpfs`, `CREATE DATABASE ... TEMPLATE` leva ~50–150 ms por contexto.
- **Alternativas consideradas**:
  - *Corrigir `copySchemaStructure()`*: continuaria suscetível a drift em futuras migrações.
  - *Rodar `prisma migrate deploy` por contexto*: adicionaria ~1–2 s × 65+ contextos (~1–2 min extras).

### 3. Operações administrativas DDL via `PrismaClient` temporário no banco `postgres`
- **Decisão**: Executar `CREATE DATABASE` e `DROP DATABASE ... WITH (FORCE)` usando um helper administrativo dedicado que abre um `PrismaClient` temporário conectado ao banco de manutenção `postgres` (`E2E_ADMIN_DATABASE_URL`), roda `$executeRawUnsafe` (em modo autocommit, sem transação) com identificadores validados por regex estrita (`/^[a-z0-9_]+$/`) e desconecta imediatamente no `finally`.
- **Racional**: Evita adicionar uma dependência extra (`pg` + `@types/pg`) apenas para instruções DDL e garante que não restem handles abertos ao encerrar o Jest.
- **Alternativas consideradas**:
  - *Adicionar `pg` em `devDependencies`*: fallback imediato caso alguma limitação do pool do Prisma apareça na prática.

### 4. Bootstrap determinístico de ambiente e isolamento do `backend/.env`
- **Decisão**:
  - Configurar `ignoreEnvFile: process.env.NODE_ENV === 'test'` em `ConfigModule.forRoot()` em `backend/src/app.module.ts`.
  - Criar `backend/tests/helpers/e2e-env.ts` (referenciado em `setupFiles` do `jest-e2e.json` e invocado no `globalSetup`) que força `NODE_ENV = 'test'` e define defaults determinísticos para `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `DATABASE_CONNECTION_LIMIT`, `DATABASE_POOL_TIMEOUT`, `AI_SERVICE_URL` e `AI_SERVICE_API_KEY`.
  - Manter `E2E_ADMIN_DATABASE_URL` e `E2E_TEMPLATE_DATABASE` imutáveis por execução, derivando a URL de cada contexto a partir da URL base limpa.
- **Racional**: Garante que `npm run test:e2e` produza o mesmo resultado em clone limpo ou em máquina com `backend/.env` de desenvolvimento e variáveis exportadas no shell.

### 5. Eliminação explícita de código morto e contrato enxuto de helpers
- **Decisão**: Remover todo código morto identificado na auditoria em vez de preservá-lo por compatibilidade artificial:
  - Deletar `backend/tests/helpers/shared-auth.helper.ts` e remover seu export em `backend/tests/helpers/index.ts` (0 usos no repositório).
  - Remover `PrismaService.cleanDatabase()` de `backend/src/infrastructure/database/prisma.service.ts` (0 usos no repositório).
  - Remover `copySchemaStructure()`, `withSchemaInDatabaseUrl()`, `originalDatabaseUrl`, `originalDirectDatabaseUrl`, `E2E_DATABASE_URL` e `E2E_DIRECT_DATABASE_URL` de `backend/tests/helpers/test-setup.helper.ts`.
  - Remover `createMultipleUsers()` de `backend/tests/helpers/auth.helper.ts` (0 usos em testes reais) e deletar o arquivo obsoleto `backend/tests/e2e/EXAMPLE-COMPLETE.e2e-spec.ts.example`.
  - Manter apenas os campos ativos em `E2ETestContext` (`app`, `prisma`, `testSchema`) guardando os metadados de restauração de ambiente internamente em um registro privado do módulo `test-setup.helper.ts`. Caso `setupE2ETest()` falhe após criar o banco, o bloco `catch` remove o banco antes de propagar o erro.
- **Racional**: Reduz superfície de manutenção, elimina falsos caminhos de configuração e mantém compatibilidade com os 63 specs existentes sem carregar excessos.

### 6. Execução sequencial e opt-in para banco externo
- **Decisão**:
  - Atualizar `test:e2e` em `backend/package.json` para `jest --config ./tests/jest-e2e.json --runInBand`, mantendo `"maxWorkers": 1` e `"testTimeout": 30000` em `backend/tests/jest-e2e.json`.
  - No `globalSetup`, verificar se o Prisma Client gerado existe (`node_modules/.prisma/client/index.js`) e executar `npx prisma generate` automaticamente caso falte.
  - Suportar `E2E_EXTERNAL_DATABASE_URL` como opt-in explícito: quando definido, reutiliza o servidor informado para criar/migrar apenas o banco template exclusivo da execução e o `globalTeardown` remove apenas esse banco template sem parar o servidor externo.

### 7. Reconciliação de cenários antigos e cobertura de fluxos descobertos
- **Decisão**:
  - Após estabilizar o runtime efêmero, executar os 63 arquivos existentes e classificar qualquer falha em duas categorias: (a) **regressão real no código** (corrigir a implementação respeitando os contratos de domínio/financeiros) ou (b) **teste antigo defasado** frente a uma evolução intencional do contrato da API ou das migrações (atualizar o teste para validar fielmente o comportamento atual — nunca removendo ou enfraquecendo asserções essenciais).
  - Adicionar specs E2E enxutos e focados em qualidade (autenticação, autorização/RBAC, multi-tenancy, validações de erro e persistência no banco) para os fluxos descobertos:
    1. `backend/tests/e2e/system-settings/system-settings.e2e-spec.ts` (`GET /api/system-settings/features`, `GET/PATCH /api/admin/system-settings`).
    2. `backend/tests/e2e/reports/reports-installment-items.e2e-spec.ts` (`GET /api/reports/installment-items`, `grouped`, `grouped-by-tag`).
    3. `backend/tests/e2e/ai-query/ai-query-chat.e2e-spec.ts` (`POST /api/ai-query/chat`, validando feature flag `aiQueryChatEnabled`, payload inválido, isolamento de `organization_id` e tratamento de resposta/erro/timeout usando `jest.spyOn(global, 'fetch')` limpo no `afterEach`, sem depender do serviço Python).
    4. `backend/tests/e2e/payments/payments-get-id.e2e-spec.ts` e `backend/tests/e2e/payments/payments-delete.e2e-spec.ts` (ou ampliação coerente na pasta `payments/` cobrindo `GET /api/payments/:id` e `DELETE /api/payments/:id` com verificação de estorno de saldos/status em `payables`/`receivables` e isolamento multi-tenant).
- **Racional**: Garante que o investimento na infra efêmera resulte em uma suíte 100% verde e realmente representativa do estado atual do backend.

## Risks / Trade-offs

- **[Dependência de Docker daemon no modo padrão]** → Se o Docker não estiver ativo na máquina do desenvolvedor, o `globalSetup` falha rapidamente com mensagem clara em português indicando como iniciar o Docker ou configurar `E2E_EXTERNAL_DATABASE_URL`.
- **[Conexão remanescente no banco template impedindo `CREATE DATABASE ... TEMPLATE`]** → O `prisma migrate deploy` encerra suas conexões ao terminar o processo CLI; defensivamente, o helper administrativo encerra conexões ociosas no template (`pg_terminate_backend`) antes da primeira clonagem.
- **[Falhas pré-existentes em specs antigos reveladas pelo schema real migrado]** → Cada falha deve ser investigada na causa raiz (código vs teste desatualizado) antes de editar, garantindo que bugs reais não sejam mascarados.
- **[Mocks de `global.fetch` vazando entre testes no spec de `ai-query`]** → Sempre restaurar espiões via `jest.restoreAllMocks()` em `afterEach`/`afterAll`.
- **[Interação de `ts-jest` com `globalSetup`/`globalTeardown` em TypeScript]** → Evitar imports de path aliases (`@/...`) nesses dois arquivos e usar imports relativos diretos.
