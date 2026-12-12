# Tasks

## 1. Ambiente Node.js 26 LTS e Dependências NestJS 12 / TypeScript 6

- [x] 1.1 Instalar e ativar Node.js `26.15.0` via NVM no ambiente local e criar `backend/.nvmrc` com `26.15.0` (preservando `.nvmrc` raiz em `22.13.0`), verificando `node -v` (`v26.x`) e `npm -v` (`>=11.x`) dentro de `backend/`.
- [x] 1.2 Atualizar `backend/package.json` (`engines.node: ">=26.0.0"`, `@nestjs/common`/`core`/`platform-express`/`testing` para `^12.6.3`, `@nestjs/config` para `^12.1.1`, `@nestjs/jwt` para `^12.0.5`, `@nestjs/swagger` para `^12.1.3`, `@nestjs/cli` para `^12.0.15`, `@nestjs/schematics` para `^12.0.17`, `typescript` para `^6.0.3`, `@types/node` para `^26.6.12`, `@swc/cli` para `^0.8.2`, `@swc/core` para `^1.16.30`, `chokidar` para `^5.0.0`, `ts-loader` para `^9.6.2`, `@testcontainers/postgresql` para `^12.2.2`), substituir `jest`/`ts-jest`/`@types/jest` por `vitest@^5.1.2`, `@vitest/coverage-v8@^5.1.2` e `unplugin-swc@^2.0.0`, atualizar os scripts de teste (`test`, `test:watch`, `test:cov`, `test:e2e`) e remover overrides obsoletos (`test-exclude`, `@swc/cli > @xhmikosr/bin-wrapper`), verificando instalação limpa com `npm install` sem `--legacy-peer-deps` e regeneração de `backend/package-lock.json`.
- [x] 1.3 Revisar os overrides remanescentes em `backend/package.json` (`@prisma/config > effect`, `glob`, `@swc/cli > minimatch`, `dockerode > uuid`) contra a nova árvore de dependências e verificar `npm audit` e `npm audit --omit=dev` sem vulnerabilidades `high` ou `critical` (almejando 0 vulnerabilidades).

## 2. Configuração de TypeScript 6, SWC, Lint e Build

- [x] 2.1 Atualizar `backend/tsconfig.json` para TypeScript 6 (`"module": "commonjs"`, `"moduleResolution": "bundler"`, `"esModuleInterop": true`, `"types": ["node", "vitest/globals"]`, remover `"baseUrl": "./"` e `"ignoreDeprecations": "6.0"`, prefixar `paths` com `./src/*`) e revisar `backend/tsconfig.build.json` (`rootDir`/layout de saída), verificando `npx prisma generate`, `npx tsc --noEmit` e `npm run build` gerando `dist/main.js` e `dist/generated/prisma/` sem erros.
- [x] 2.2 Atualizar `backend/eslint.config.mjs` trocando `...globals.jest` por `...globals.vitest` e corrigir eventuais apontamentos de lint/tipagem sob TypeScript 6 em `backend/src/`, verificando `npm run lint:check` com 0 erros.

## 3. Migração da Suíte Unitária para Vitest 5 + `unplugin-swc`

- [x] 3.1 Criar `backend/vitest.config.ts` com `unplugin-swc` (`swc.vite()`), `oxc: false`, `globals: true`, `environment: 'node'`, `include: ['src/**/*.spec.ts']` e remover o arquivo legado `backend/jest.config.js`, verificando carregamento limpo da configuração pelo Vitest.
- [x] 3.2 Migrar os mocks de Jest para Vitest nos arquivos unitários (`backend/src/infrastructure/database/prisma-adapter.factory.spec.ts` e `backend/src/infrastructure/database/transaction.manager.spec.ts`), verificando que `npm test` executa todos os 4 arquivos unitários com sucesso e que `npm run test:cov` gera relatório de cobertura.

## 4. Migração do Runtime E2E e Documentação de Testes

- [x] 4.1 Criar `backend/vitest.e2e.config.ts` com `swc.vite()`, `oxc: false`, `globals: true`, `environment: 'node'`, `include: ['tests/**/*.e2e-spec.ts']`, `setupFiles: ['tests/helpers/e2e-env.ts']`, `globalSetup: ['tests/helpers/global-setup.ts']`, execução estritamente sequencial (`fileParallelism: false`, `maxWorkers: 1`), `testTimeout: 30000` e `resolve.alias` mapeando `better-auth.config` para `tests/__mocks__/better-auth-config.mock.ts`, removendo o arquivo legado `backend/tests/jest-e2e.json`.
- [x] 4.2 Adaptar `backend/tests/helpers/global-setup.ts` para retornar a função de teardown (`globalTeardown`), atualizar `backend/tests/helpers/test-setup.helper.ts` (mensagem diagnóstica apontando para `vitest.e2e.config.ts`) e migrar `backend/tests/__mocks__/better-auth-config.mock.ts` de `jest.fn()` para `vi.fn()` com `/// <reference types="vitest/globals" />`, verificando execução seletiva de um arquivo E2E (`npm run test:e2e -- tests/e2e/health/health-get.e2e-spec.ts`) com container efêmero subindo e encerrando sem resíduos.
- [x] 4.3 Substituir `import request = require('supertest')` por `import request from 'supertest'` em todos os arquivos `backend/tests/e2e/**/*.e2e-spec.ts` e migrar `jest.setTimeout(30000)` em `backend/tests/e2e/reports/reports-account-ranking.e2e-spec.ts`, verificando com `grep -rn "import .* = require(\|jest\." backend/src backend/tests` (0 ocorrências restantes em código).
- [x] 4.4 Atualizar `backend/tests/README.md` e a tabela de comandos do backend em `AGENTS.md` (substituindo `npm test -- --runInBand` por `npm test` e atualizando a nota de ambiente base para incluir o Node 26 no `backend/`), verificando que todos os comandos documentados executam exatamente como escritos.

## 5. Containers Docker para Render e Railway

- [x] 5.1 Atualizar `FROM node:22-alpine` para `FROM node:26-alpine` (stages `builder` e `production`) em `backend/Dockerfile` e no `Dockerfile` raiz, verificando o build local de ambas as imagens (`docker build -f backend/Dockerfile backend` e `docker build -f Dockerfile .`) sem erros em `npm ci --ignore-scripts`, `prisma generate` e `npm run build`.

## 6. Validação Integrada de Sistema

- [x] 6.1 Executar a suíte E2E completa (`cd backend && npm run test:e2e`) com banco de desenvolvimento desligado e confirmar todos os 67 arquivos E2E aprovados (incluindo `@Throttle()` em auth, `Decimal` em contas/pagamentos/relatórios, `system-settings`, isolamento multi-tenant e remoção do container efêmero ao final).
- [x] 6.2 Validar o artefato compilado de produção em CommonJS rodando `node dist/main` sob Node.js 26 (`npm run start:prod` com banco PostgreSQL ativo), confirmando bootstrap sem conflitos de rotas no NestJS 12, carregamento nativo de `@nestjs/*` v12 via `require(esm)` e resposta saudável de `/api/health` e `/api/docs`.
- [x] 6.3 Verificar que nenhum arquivo de `frontend/`, `bff-mobile/`, `mobile/`, `.nvmrc` raiz ou `backend/prisma/migrations/` foi alterado indevidamente (`git status` e `git diff --stat`).

## Workflow follow-up

- Após a implementação e revisão estarem concluídas, arquivar a change (`openspec archive upgrade-backend-node-26-nestjs-12`) e verificar o merge do delta em `openspec/specs/backend-e2e-runtime/spec.md`.
