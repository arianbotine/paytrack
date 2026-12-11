# Proposal

## Why

Atualmente, a execução de `npm run test:e2e` no pacote `backend` depende de infraestrutura externa previamente iniciada e sincronizada (PostgreSQL de desenvolvimento na porta `5433`, variáveis em `backend/.env` e `DATABASE_URL` exportada no shell), clona schemas manualmente via SQL dinâmico sujeito a divergências com as migrações reais (perda de `DEFAULT` em colunas enum e cópia de `_prisma_migrations`) e carrega utilitários de teste legados sem uso no repositório. Além disso, a evolução recente do backend introduziu endpoints ainda sem cobertura E2E e pode ter deixado cenários antigos defasados frente ao schema e aos contratos atuais da API. Tornar a suíte E2E autônoma, limpa (sem código morto), isolada por contexto e alinhada aos contratos atuais garante qualidade real e execuções reproduzíveis em qualquer máquina ou CI.

## What Changes

- Provisionar automaticamente um container PostgreSQL 16 efêmero (`@testcontainers/postgresql`) por execução de `npm run test:e2e` (porta aleatória livre e armazenamento em `tmpfs`), com destruição automática ao término ou em interrupções abruptas.
- Aplicar as migrações Prisma versionadas (`prisma migrate deploy`) uma única vez sobre um banco template dentro da instância efêmera, validando a suíte contra o schema real de migrações.
- Substituir o isolamento por clone manual de schema (`copySchemaStructure`) por isolamento por banco de dados clonado via `CREATE DATABASE ... TEMPLATE` a cada contexto `setupE2ETest()`, com remoção via `DROP DATABASE ... WITH (FORCE)` no `teardownE2ETest()`.
- Tornar o ambiente de teste autocontido, forçando `NODE_ENV=test`, sobrescrevendo URLs de banco com o alvo efêmero, fornecendo defaults determinísticos de segredos/configurações de teste e ignorando o `backend/.env` local durante os testes.
- Reforçar a execução sequencial da suíte E2E (`--runInBand` + `maxWorkers: 1`), configurar timeout adequado no Jest e suportar opt-in explícito (`E2E_EXTERNAL_DATABASE_URL`) para ambientes de CI que já forneçam um PostgreSQL dedicado.
- Eliminar código morto e excessos ligados à infraestrutura de testes E2E: remover `backend/tests/helpers/shared-auth.helper.ts`, `PrismaService.cleanDatabase()`, `copySchemaStructure()`, `withSchemaInDatabaseUrl()`, `createMultipleUsers()`, campos/variáveis legadas sem uso em `test-setup.helper.ts` (`originalDatabaseUrl`, `originalDirectDatabaseUrl`, `E2E_DATABASE_URL`, `E2E_DIRECT_DATABASE_URL`) e o template obsoleto `backend/tests/e2e/EXAMPLE-COMPLETE.e2e-spec.ts.example`.
- Auditar e atualizar cenários E2E antigos impactados por mudanças reais no domínio ou nas migrações (corrigindo bugs reais no código ou atualizando expectativas defasadas sem enfraquecer asserções) e adicionar cobertura E2E para fluxos novos ou descobertos do backend (`system-settings`, relatórios de `installment-items`, `ai-query` e rotas `GET/DELETE /api/payments/:id`), garantindo 100% da suíte passando ao final.
- Atualizar `backend/tests/README.md` e `.github/instructions/testing-quality.md` para refletir fielmente a arquitetura e a cobertura atuais.

## Capabilities

### New Capabilities

- `backend-e2e-runtime`: Ciclo de vida independente, efêmero, sequencial e livre de código morto para os testes E2E do backend, incluindo provisionamento de PostgreSQL 16, aplicação de migrações em banco template, isolamento por contexto, bootstrap determinístico de ambiente e aderência completa da suíte aos fluxos atuais da API.

### Modified Capabilities

<!-- Nenhuma capability existente em openspec/specs/ é alterada. -->

## Impact

- **Dependências (`backend/package.json`)**: adição de `@testcontainers/postgresql` em `devDependencies`; ajuste do script `test:e2e` para incluir `--runInBand`.
- **Aplicação (`backend/src/`)**:
  - `backend/src/app.module.ts`: `ignoreEnvFile: process.env.NODE_ENV === 'test'` no `ConfigModule.forRoot`.
  - `backend/src/infrastructure/database/prisma.service.ts`: remoção do método morto `cleanDatabase()`.
  - Eventuais correções pontuais caso a execução da suíte contra o schema real migrado revele regressões reais em módulos de produção.
- **Infraestrutura e helpers de teste (`backend/tests/`)**:
  - `backend/tests/jest-e2e.json` (`globalSetup`, `globalTeardown`, `setupFiles`, `testTimeout`, `maxWorkers: 1`).
  - Novos helpers enxutos de ciclo de vida global, env e operações administrativas de banco em `backend/tests/helpers/`.
  - Refatoração limpa de `backend/tests/helpers/test-setup.helper.ts` e `backend/tests/helpers/auth.helper.ts`, removendo `shared-auth.helper.ts` e `EXAMPLE-COMPLETE.e2e-spec.ts.example`.
- **Suíte E2E (`backend/tests/e2e/`)**:
  - Atualização de specs antigos que apresentem divergência frente aos contratos/migrações atuais.
  - Novos specs E2E para `system-settings`, `reports/installment-items*`, `ai-query` e `payments` (`GET/DELETE :id`).
- **Documentação e automação**: `backend/tests/README.md`, `.github/instructions/testing-quality.md`; o alvo `make tests` do `Makefile` passa a funcionar sem depender de `make db-up`/`make db-sync`.
- **Pré-requisito de runtime**: Docker daemon disponível para o modo padrão efêmero (ou `E2E_EXTERNAL_DATABASE_URL` no modo opt-in externo).
