# Proposal

## Why

O `backend/` do PayTrack opera hoje em **Node.js 22** (`.nvmrc` `22.13.0`, `node:22-alpine`, em Maintenance LTS com EOL em abril/2027) e **NestJS 11** (`^11.2.12`), com `TypeScript 5.9` e suíte de testes em `Jest 30` + `ts-jest`. Em dezembro de 2026, o **Node.js 26 (`Lithium`)** já é a versão **Active LTS** atual (EOL em abril/2029) e o **NestJS 12** já está estável (`12.6.3`), trazendo pacotes pure ESM, detecção de conflitos de rotas no bootstrap, endurecimento de segurança em `@nestjs/config` v12 e suporte a TypeScript 6. Atualizar o `backend/` agora estende a janela de suporte LTS em dois anos, desbloqueia atualizações travadas por versão mínima do Node (`@nestjs/schematics@12`, `@swc/cli@0.8`, `@testcontainers/postgresql@12`) e elimina a fricção de ESM nos testes ao adotar **Vitest 5 + `unplugin-swc`** (padrão oficial do NestJS 12).

## What Changes

- **BREAKING (runtime e tooling do `backend/`):** Atualização do runtime alvo do backend de Node.js 22 (`>=22.0.0`, `node:22-alpine`) para **Node.js 26 Active LTS (`>=26.0.0`, `node:26-alpine`, `26.15.0`)**, com atualização de `@types/node` para `^26.6.12`, criação de `backend/.nvmrc` (`26.15.0`) e atualização dos dois Dockerfiles do backend (`backend/Dockerfile` para Render e `Dockerfile` raiz para Railway).
- **BREAKING (framework):** Atualização completa do ecossistema NestJS no `backend/` de v11 para **v12**: `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/testing` (`^12.6.3`), `@nestjs/config` (`^12.1.1`), `@nestjs/jwt` (`^12.0.5`), `@nestjs/swagger` (`^12.1.3`), `@nestjs/cli` (`^12.0.15`) e `@nestjs/schematics` (`^12.0.17`), mantendo `@nestjs/throttler@^6.8.0` (já compatível com Nest 12) e atualizando os peers de build (`@swc/cli@^0.8.2`, `@swc/core@^1.16.30`, `chokidar@^5.0.0`, `ts-loader@^9.6.2`).
- **Compilação CommonJS preservada em runtime:** O código-fonte da aplicação e o gerador do Prisma 7 (`moduleFormat = "cjs"`) permanecem em CommonJS compilado por SWC (`dist/main.js`), consumindo os pacotes pure ESM do NestJS 12 via `require(esm)` nativo do Node 26 sem migração invasiva do app para ESM.
- **Atualização para TypeScript 6 (`^6.0.3`, pinado `<7`):** Alinhamento obrigatório com `@nestjs/schematics@12` (`typescript: ^6.0.0`), mantendo compatibilidade com `typescript-eslint@8.75` (`<6.1.0`) e `@nestjs/swagger@12`, acompanhado dos ajustes de `backend/tsconfig.json` exigidos pelos novos defaults do TS 6 (`moduleResolution: "bundler"`, `types` explícito, remoção de `baseUrl` e `ignoreDeprecations`).
- **Migração da suíte de testes de Jest/ts-jest para Vitest 5 + `unplugin-swc`:** Substituição de `jest`, `ts-jest`, `@types/jest`, `backend/jest.config.js` e `backend/tests/jest-e2e.json` por `vitest@^5.1.2`, `@vitest/coverage-v8@^5.1.2` e `unplugin-swc@^2.0.0` (com `oxc: false` para preservar `emitDecoratorMetadata`), criando `backend/vitest.config.ts` (unitários) e `backend/vitest.e2e.config.ts` (E2E sequencial com Testcontainers), migrando os 4 arquivos com `jest.*` para `vi.*`, ajustando `import request = require('supertest')` para `import request from 'supertest'` nos 67 arquivos E2E e atualizando `backend/eslint.config.mjs` para `globals.vitest`.
- **Higiene de `overrides` e dependências de teste:** Remoção de `overrides` tornados obsoletos (`test-exclude`, `@swc/cli > @xhmikosr/bin-wrapper`) e avaliação/atualização de `@testcontainers/postgresql` para `^12.2.2` (removendo o override legado `dockerode > uuid`, mantendo `npm audit` limpo).

### Non-goals

- Não atualizar `.nvmrc` raiz (`22.13.0`), `bff-mobile/` (NestJS 10), `frontend/` ou `mobile/` (Expo 54), mantendo o escopo estritamente isolado no `backend/`.
- Não migrar o código-fonte de produção do `backend/` nem o gerador Prisma para ESM (`"type": "module"`).
- Não atualizar para `typescript@7` (`7.0.2`), `prisma@8` ou `chokidar@6`, evitando incompatibilidades de peerDependencies no ecossistema atual.
- Não alterar schema/migrações SQL do banco de dados, regras de negócio financeiras, isolamento multi-tenant ou contratos HTTP da API.

## Capabilities

### New Capabilities

*(Nenhuma nova capability — a mudança preserva integralmente os contratos externos da API e evolui o runtime de execução de testes E2E.)*

### Modified Capabilities

- `backend-e2e-runtime`: Evoluir os requisitos do runtime E2E para garantir execução nativa contra os pacotes pure ESM do NestJS 12 sob Node.js 26 LTS (sem flags experimentais de VM do Node), preservando provisionamento efêmero via Testcontainers, isolamento por contexto, execução sequencial, ambiente autocontido, filtro seletivo por arquivo e ausência de artefatos legados de runner substituído.

## Impact

- **Dependências e scripts (`backend/package.json`, `backend/package-lock.json`):** `@nestjs/*` v12, `typescript@^6.0.3`, `@types/node@^26.6.12`, `@swc/cli@^0.8.2`, `@swc/core@^1.16.30`, `chokidar@^5.0.0`, `ts-loader@^9.6.2`, `vitest@^5.1.2`, `@vitest/coverage-v8@^5.1.2`, `unplugin-swc@^2.0.0`, `@testcontainers/postgresql@^12.2.2`; remoção de `jest`, `ts-jest`, `@types/jest`.
- **Configuração de compilação, lint e testes (`backend/`):** `tsconfig.json`, `tsconfig.build.json`, `eslint.config.mjs`, `.nvmrc` (novo), `vitest.config.ts` (novo), `vitest.e2e.config.ts` (novo); remoção de `jest.config.js` e `tests/jest-e2e.json`.
- **Arquivos de teste (`backend/src/**/*.spec.ts`, `backend/tests/`):** adaptação dos 4 arquivos com `jest.*` (`prisma-adapter.factory.spec.ts`, `transaction.manager.spec.ts`, `reports-account-ranking.e2e-spec.ts`, `tests/__mocks__/better-auth-config.mock.ts`), atualização dos helpers (`global-setup.ts`, `global-teardown.ts`, `test-setup.helper.ts`), troca de `import request = require('supertest')` nos 67 E2E e atualização de `backend/tests/README.md`.
- **Containers e documentação:** `backend/Dockerfile`, `Dockerfile` raiz e menções de ambiente do backend em documentação técnica onde aplicável.
- **Outros pacotes e banco de dados:** zero impacto em `frontend/`, `bff-mobile/`, `mobile/` e `backend/prisma/migrations/`.
