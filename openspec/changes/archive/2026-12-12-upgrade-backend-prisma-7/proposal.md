# Proposal

## Why

O backend do PayTrack utiliza Prisma `6.19.3` (última versão da linha 6, que ainda depende do Query Engine binário em Rust). Atualizar para o **Prisma `7.10.1`** (versão GA estável mais recente da linha 7, compatível com `better-auth@^1.7.30` e `Node >=22`) elimina o binário Rust em runtime — reduzindo tamanho da imagem Docker, consumo de RAM e cold start no **Render Free Tier (512 MB)** — além de adotar a arquitetura oficial de Driver Adapters (`@prisma/adapter-pg`) e `prisma.config.ts` com resiliência explícita para o **Neon Free Tier (scale-to-zero)**.

## What Changes

- **BREAKING (interno ao backend):** Atualização das dependências `prisma` e `@prisma/client` de `^6.19.3` para `^7.10.1` (pinado explicitamente na linha 7 para evitar `prisma@latest`, que hoje aponta para `8.0.0-rc.43`), com adição de `@prisma/adapter-pg@^7.10.1`, `pg` e `@types/pg` (além de `dotenv` explícito para CLI/bootstrap fora de teste).
- **Migração de configuração para `prisma.config.ts`:** Remoção de `url` e `directUrl` do `datasource db` em `backend/prisma/schema.prisma`, criação de `backend/prisma.config.ts` resolvendo `DIRECT_DATABASE_URL || DATABASE_URL` (carregando `.env` apenas quando `NODE_ENV !== 'test'`) e remoção do bloco legado `"prisma": { "seed": ... }` em `backend/package.json`.
- **Novo gerador Rust-free em CommonJS:** Alteração de `provider = "prisma-client-js"` para `provider = "prisma-client"` com `output = "../src/generated/prisma"` e `moduleFormat = "cjs"`, mantendo compatibilidade total com NestJS + SWC + `ts-jest` em CommonJS sem migração para ESM.
- **Barrel centralizado de imports e migração de `Decimal`:** Criação de `backend/src/infrastructure/database/prisma-client.ts` re-exportando `PrismaClient`, `Prisma`, `Decimal` (`Prisma.Decimal`), enums e tipos de modelos do client gerado; atualização dos imports em ~72 arquivos de `backend/src/` e `backend/tests/` (via imports relativos compatíveis com SWC) e substituição completa dos 10 imports removidos de `@prisma/client/runtime/library`.
- **Pool `pg.Pool` compartilhado e resiliente para Render Free + Neon Free:** Substituição da opção removida `datasources: { db: { url } }` por fábrica centralizada de driver adapter (`prisma-adapter.factory.ts`) compartilhando um único `pg.Pool` entre `PrismaService` e `better-auth-database.adapter.ts`, com `max` limitado (default `5`), `idleTimeoutMillis` curto (`30_000` ms) para permitir auto-suspend do Neon sem queimar compute hours, `connectionTimeoutMillis` tolerante ao wake-up do Neon, listener obrigatório `pool.on('error')` para evitar crash em quedas de socket ocioso e encerramento limpo no `onModuleDestroy`.
- **Compatibilidade de tradução de erros `P2002` com `@prisma/adapter-pg`:** Centralização de extração de campos de constraint única em `PrismaErrorHandler` (reutilizada por `OrganizationsRepository`) suportando tanto `error.meta.target` quanto `error.meta.driverAdapterError.cause.constraint.fields`.
- **Adaptação de testes E2E, Docker, Makefile e ferramentas de qualidade:** Atualização de `backend/tests/helpers/global-setup.ts` (verificação do client gerado em `src/generated/prisma`), `backend/tests/helpers/e2e-database.helper.ts` (migração para `pg.Client`/`PrismaPg`), `backend/Dockerfile`, `Dockerfile` raiz, `Makefile`, `.gitignore`, `backend/.eslintrc.cjs` e `.sonarcloud.properties`.

### Non-goals

- Não atualizar para o **Prisma 8** (`8.0.0-rc.x`), que ainda está em Release Candidate e fora da faixa de peerDependencies do `better-auth@^1.7.30`.
- Não migrar o backend de CommonJS para ESM nem alterar o builder SWC do NestJS.
- Não adotar `@prisma/adapter-neon` (WebSocket), já que o backend roda em container Node.js persistente no Render e precisa de paridade TCP com PostgreSQL local e Testcontainers.
- Não alterar o schema de banco de dados (tabelas, colunas, índices ou migrações SQL) nem os contratos HTTP externos consumidos pelo `frontend/` (Vercel), `bff-mobile/` e `mobile/`.

## Capabilities

### New Capabilities

*(Nenhuma nova capability — a mudança evolui requisitos de duas capabilities existentes.)*

### Modified Capabilities

- `backend-data-access-layer`: Adicionar requisitos de resiliência do pool de conexões para infraestrutura Free Tier (pool compartilhado `pg.Pool`, `idleTimeoutMillis`, `connectionTimeoutMillis`, `pool.on('error')` e shutdown limpo), ajustar o requisito de centralização da conexão do `better-auth` para compartilhar o pool da camada de banco sem autoload implícito de `.env`, e atualizar o encapsulamento de erros `P2002` para extrair campos de constraint no formato do `@prisma/adapter-pg`.
- `backend-e2e-runtime`: Ajustar o provisionamento e isolamento de ambiente E2E para garantir que `prisma.config.ts` e o bootstrap não carreguem `.env` local em `NODE_ENV=test`, que o `globalSetup` verifique/gere o Prisma Client no diretório configurado (`src/generated/prisma`) e que o helper administrativo de banco não dependa da API removida `datasources` do Prisma 6.

## Impact

- **Dependências (`backend/package.json`):** `prisma@^7.10.1`, `@prisma/client@^7.10.1`, `@prisma/adapter-pg@^7.10.1`, `pg`, `@types/pg`, `dotenv`.
- **Camada de banco e auth (`backend/src/infrastructure/database/`, `backend/src/main.ts`):** `prisma.service.ts`, `prisma-adapter.factory.ts` (novo), `prisma-client.ts` (novo), `better-auth-database.adapter.ts`, `transaction.manager.ts` e repositories.
- **Utilitários, interceptors e módulos (`backend/src/`):** `prisma-error-handler.ts`, `organizations.repository.ts`, `money.utils.ts`, `serialization.interceptor.ts`, `account.utils.ts`, calculadores/use-cases/DTOs/controllers (~72 arquivos atualizando imports de `@prisma/client` e `@prisma/client/runtime/library`).
- **Consultas SQL brutas (`$queryRaw`):** Verificação via suíte E2E de `dashboard.repository.ts`, `account-ranking-report.repository.ts`, `payments-reports.repository.ts` e `pending-accounts-report.repository.ts` sob `@prisma/adapter-pg`.
- **Infraestrutura e tooling:** `backend/prisma.config.ts` (novo), `backend/prisma/schema.prisma`, `backend/Dockerfile`, `Dockerfile`, `Makefile`, `backend/tests/helpers/global-setup.ts`, `backend/tests/helpers/e2e-database.helper.ts`, `.gitignore`, `backend/.eslintrc.cjs`, `.sonarcloud.properties`.
- **Zero impacto em outros pacotes:** `frontend/` (Vercel), `bff-mobile/` e `mobile/` permanecem inalterados e compatíveis com os mesmos contratos HTTP.
