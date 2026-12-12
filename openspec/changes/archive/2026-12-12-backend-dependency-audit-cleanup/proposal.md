# Proposal

## Why

Após a atualização do Prisma para a linha `7.10.1`, o pacote `backend/` ainda reporta **50 vulnerabilidades no `npm audit`** (3 `high`, 47 `moderate`, 0 `critical`), sendo 3 `high` reportadas também em `npm audit --omit=dev`. Todas as 50 entradas derivam de apenas **5 pacotes-raiz transitivos** (`effect`, `file-type`, `uuid`, `minimatch` e `glob`) concentrados em ferramentas de build, lint, CLI e testes.

Agora que o Prisma 7 já está estabilizado, é possível eliminar 100% das vulnerabilidades — levando tanto `npm audit` quanto `npm audit --omit=dev` para **0 vulnerabilidades** — combinando atualizações limpas e compatíveis de tooling de desenvolvimento (ESLint 9 + `typescript-eslint` v8 e Jest 30) com `overrides` cirúrgicos para pacotes cujos upstreams ainda não publicaram bump (ou conflitam em peerDependencies, como `@swc/cli@0.8` com `chokidar@5` vs `@nestjs/cli@11` com `chokidar@4`), sem alterar nenhuma regra de negócio, schema de banco ou contrato HTTP da API.

## What Changes

- **Upgrades de `devDependencies` em `backend/package.json`:**
  - Migrar a stack de lint de ESLint 8 legado (`eslint@^8.57.1`, `@typescript-eslint/eslint-plugin@^7.18.0`, `@typescript-eslint/parser@^7.18.0`) para **ESLint 9 (`eslint@^9.39.5`)** + **`typescript-eslint@^8.75.0`** + `eslint-config-prettier@^10.2.0` + `eslint-plugin-prettier@^5.5.7` + `globals@^17.15.0`, eliminando nativamente a cadeia `eslint@8 -> file-entry-cache -> flat-cache -> rimraf -> glob@7.2.3` e `minimatch@9.0.9` do linter.
  - Atualizar `jest` de `^29.7.0` para `^30.5.2` e `@types/jest` de `^29.5.12` para `^30.0.0` (compatíveis com `ts-jest@^29.4.15` e sem uso de matchers removidos na base), removendo as cópias incompatíveis de `glob@7.2.3` e movendo os consumidores do Jest para a API moderna `glob >= 10`.
  - Manter `@swc/cli` em `^0.7.9` (`chokidar@^4.0.3`), evitando conflito de `peerOptional` (`@swc/cli@0.8.2` exige `chokidar@^5.0.0`, incompatível com `@nestjs/cli@11.0.24` e `@angular-devkit/core@19.2.27` que fixam `chokidar@4`).
- **Migração da configuração de lint e higiene de scripts:**
  - Substituir `backend/.eslintrc.cjs` por `backend/eslint.config.mjs` em formato Flat Config (alinhado ao padrão já adotado em `frontend/eslint.config.js`), preservando as regras existentes do backend, a formatação Prettier e os ignores (`dist/**`, `src/generated/prisma/**`).
  - Adicionar o script somente leitura `"lint:check": "eslint \"src/**/*.ts\""` em `backend/package.json` e alinhar `"lint": "eslint \"src/**/*.ts\" --fix"` para evitar falhas do ESLint 9 com diretórios inexistentes (`apps`, `libs`, `test`).
- **Overrides cirúrgicos e temporários em `backend/package.json`:**
  - `"@prisma/config": { "effect": "^3.22.6" }` — resolve `GHSA-7589-6fvf-x4pw` (`high`, `effect <=3.22.0`) na mesma major `3.x`, zerando os 3 alertas `high` de `prisma@7.10.1` sem downgrade para Prisma 6 nem adoção do Prisma 8 RC.
  - `"dockerode": { "uuid": "^11.1.1" }` — resolve `GHSA-w5hq-g745-h8pq` (`moderate`, `uuid <11.1.1`) preservando `@testcontainers/postgresql@^11.14.0` e a compatibilidade com Node `22.13.0` (`.nvmrc`).
  - `"glob": "^14.0.9"` — resolve `GHSA-3g3m-2fjr-6pw4`, `GHSA-qxr8-q827-836c` e `GHSA-c6wh-w8c3-cv3g` (`moderate`, `glob <=14.0.5`) nos consumidores remanescentes já na API v9+ (`@nestjs/cli@11.0.24`, `jest@30`/`test-exclude` e `archiver-utils@5.0.2`).
  - `"@swc/cli": { "@xhmikosr/bin-wrapper": "^14.0.0", "minimatch": "^11.0.12" }` e `"test-exclude": { "minimatch": "^11.0.12" }` — eliminam as 6 cópias vulneráveis de `file-type@20.5.0` (`GHSA-5v7r-6r5c-r473`, `GHSA-j47w-4g3g-c36v`, via `@xhmikosr/downloader@^16.0.1` → `file-type@^21.3.4`) e resolvem `GHSA-g3hv-75wg-m249` e `GHSA-c859-jr93-m5j4` (`moderate`, `minimatch 7.0.0 - 11.0.7`) sem sobrescrever cópias seguras de `minimatch@3.1.5` (API legada default-export) usadas por `eslint@9` e `fork-ts-checker-webpack-plugin`.
- **Não-objetivos (fora de escopo nesta mudança):**
  - Atualização para `prisma@8` (ainda em Release Candidate e fora da faixa de peerDependencies de `better-auth@^1.7.30`).
  - Atualização para `@nestjs/cli@12` (acoplado à linha NestJS 12 / TypeScript 6).
  - Atualização para `@testcontainers/postgresql@12` (exige `engines.node >= 22.22`, acima do `.nvmrc` `22.13.0` do repositório, e ainda depende de `archiver@^7.0.1`).
  - Alterações em código de negócio, endpoints HTTP, isolamento multi-tenant, precisão financeira ou schema/migrações Prisma.

## Capabilities

### New Capabilities

Nenhuma — esta mudança trata exclusivamente de segurança de dependências, atualização de tooling de desenvolvimento e higiene de lint no backend, sem introduzir novos comportamentos observáveis. (`skip_specs: true` configurado em `.openspec.yaml`.)

### Modified Capabilities

Nenhuma — nenhum requisito das capabilities existentes (`backend-data-access-layer`, `backend-e2e-runtime`, `system-settings`) sofre alteração de comportamento.

## Impact

- **Arquivos modificados/criados:**
  - `backend/package.json`
  - `backend/package-lock.json`
  - `backend/eslint.config.mjs` (novo, substituindo `backend/.eslintrc.cjs`)
  - Eventuais ajustes pontuais de lint em `backend/src/` apenas se alguma regra do `typescript-eslint@8` acusar inconformidade pré-existente sem impacto funcional (avaliados caso a caso)
- **Segurança (`npm audit`):** redução de **50 vulnerabilidades (3 high, 47 moderate)** para **0 vulnerabilidades** tanto em `npm audit` quanto em `npm audit --omit=dev`.
- **Build, testes e Docker:** compatível com `engines.node >=22.0.0` (`.nvmrc` `22.13.0`), builder SWC (`nest-cli.json`), `Dockerfile` (`npm ci --ignore-scripts` e `npm ci --omit=dev --ignore-scripts`), suíte unitária (`jest`) e suíte E2E (`testcontainers`).
- **Outros pacotes e banco de dados:** zero impacto em `frontend/`, `bff-mobile/`, `mobile/` e schema/migrações Prisma.
