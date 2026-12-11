# Testing & Quality

## Testing Setup

- Framework: Jest (`ts-jest`) para a suíte E2E do backend.
- Escopo atual: o fluxo de testes automatizados do backend é focado exclusivamente em testes E2E (`backend/tests/e2e/**/*.e2e-spec.ts`), sem suíte de testes unitários configurada no momento.
- Estrutura: `backend/tests/` com `e2e/`, `factories/`, `helpers/` e `__mocks__/`.
- Comandos principais:
  - Suíte completa: `cd backend && npm run test:e2e` (ou `make tests` na raiz)
  - Execução seletiva: `cd backend && npm run test:e2e -- <filtro>`
  - Modo com PostgreSQL externo dedicado (opt-in): `cd backend && E2E_EXTERNAL_DATABASE_URL="postgresql://..." npm run test:e2e`

## E2E Runtime Architecture

- **Infraestrutura efêmera**: o `globalSetup` provisiona automaticamente um container `postgres:16-alpine` via `@testcontainers/postgresql` em porta aleatória livre com `tmpfs` (`/var/lib/postgresql/data`) e flags efêmeras (`fsync=off`, `synchronous_commit=off`, `full_page_writes=off`), removendo-o no `globalTeardown` (ou via Ryuk em interrupções abruptas).
- **Migrações reais em banco template**: `npx prisma migrate deploy` é executado uma única vez sobre um banco template exclusivo da execução (`paytrack_e2e_template_<id>`), validando integralmente o schema migrado (constraints, índices, enums e defaults).
- **Isolamento por contexto**: cada `setupE2ETest()` clona um banco dedicado (`e2e_<uuid>`) via `CREATE DATABASE ... TEMPLATE` e o remove via `DROP DATABASE IF EXISTS ... WITH (FORCE)` em `teardownE2ETest()`.
- **Ambiente determinístico**: `tests/helpers/e2e-env.ts` força `NODE_ENV=test` e aplica defaults determinísticos; `AppModule` configura `ignoreEnvFile: process.env.NODE_ENV === 'test'` no `ConfigModule.forRoot`, isolando completamente os testes do `backend/.env` local.
- **Execução sequencial**: `npm run test:e2e` usa `--runInBand` e `jest-e2e.json` define `maxWorkers: 1` e `testTimeout: 30000`.

## Factories & Helpers

- **Factories (`backend/tests/factories/`)**: geram entidades de domínio (`CategoryFactory`, `CustomerFactory`, `VendorFactory`, `PayableFactory`, `ReceivableFactory`, `PaymentFactory`, `TagFactory`).
- **Helpers (`backend/tests/helpers/`)**:
  - `setupE2ETest()` / `teardownE2ETest()` em `test-setup.helper.ts`.
  - `createAuthenticatedUser()` em `auth.helper.ts`.
  - `e2e-env.ts`, `e2e-database.helper.ts`, `global-setup.ts`, `global-teardown.ts` para o ciclo de vida global.

## Code Quality

### TypeScript

- Tipos explícitos sempre; evitar `any` (preferir tipos específicos ou `unknown`).
- Usar tipos gerados do Prisma (ex.: `Prisma.PayableGetPayload<{ include: ... }>`).
- Propriedades obrigatórias em DTOs com decorators `class-validator` devem usar `!:` para compatibilidade com `strict: true` no `ts-jest`.
- Usar enums corretos do Prisma (ex.: `AccountStatus.PARTIAL`).

### SonarQube/SonarLint

- Complexidade cognitiva ≤ 15.
- Formatação consistente com Prettier/ESLint:
  - Arrays multi-linha com vírgula final.
  - Quebrar strings/linhas longas.
  - Evitar funções com muitos parâmetros.

### Best Practices

- Isolamento multi-tenant obrigatório validado nos specs E2E (derivar `organizationId` do contexto autenticado).
- Precisão financeira (`Decimal(15,2)`) e datas em UTC/ISO.
- Separação de responsabilidades e transações atômicas quando aplicável.
- Mensagens de erro e textos voltados ao usuário em português.
- Fronteiras HTTP externas (ex.: `ai-query`) simuladas via `jest.spyOn(global, 'fetch')` com `jest.restoreAllMocks()` no `afterEach`.
