# Design

## Context

Veja `proposal.md` para motivação e escopo, e `specs/backend-e2e-runtime/spec.md` para os requisitos de comportamento do runtime E2E.

O `backend/` é uma API NestJS 11 (`^11.2.12`) + Prisma `7.10.1` (`moduleFormat = "cjs"`, Rust-free via `@prisma/adapter-pg` + `pg`) + `better-auth` `1.7.30`, compilada com **SWC em CommonJS** (`backend/nest-cli.json`, `backend/.swcrc`) e empacotada via dois Dockerfiles (`backend/Dockerfile` no Render e `Dockerfile` raiz no Railway), ambos em `node:22-alpine`. O repositório compartilha um `.nvmrc` raiz (`22.13.0`) com `bff-mobile/` (NestJS 10), `frontend/` (Vite 7) e `mobile/` (Expo 54 / RN 0.81).

Restrições verificadas diretamente no código e no registry npm que moldam este desenho:
- Todos os pacotes `@nestjs/*` v12 (`@nestjs/common@12.6.3`, `@nestjs/core@12.6.3`, `@nestjs/platform-express@12.6.3`, `@nestjs/testing@12.6.3`, `@nestjs/config@12.1.1`, `@nestjs/jwt@12.0.5`, `@nestjs/swagger@12.1.3`) são publicados como **pure ESM** (`"type": "module"`). Apenas `@nestjs/throttler@6.8.0` permanece CJS e já declara peerDependency para `@nestjs/core@^12.0.0`.
- `@nestjs/schematics@12.0.17` exige `engines.node: "^22.22.3 || ^24.15.0 || >=26.0.0"` e `peerDependencies.typescript: "^6.0.0"`.
- No npm atual, `typescript@latest` já é `7.0.2`, o que conflita com `@nestjs/schematics@12` (`^6.0.0`), `typescript-eslint@8.75.0` (`>=4.8.4 <6.1.0`) e `@nestjs/swagger@12.1.3` (`^5.5.0 || ^6.0.0`).
- `@nestjs/cli@12.0.15` exige `@swc/cli@^0.8.0`, `@swc/core@^1.15.18` e `ts-loader@^9.5.4`; `@swc/cli@0.8.2` exige `chokidar@^5.0.0` (enquanto `chokidar@latest` já é `6.0.1`).
- Em `backend/`, a suíte possui apenas 4 testes unitários (`src/**/*.spec.ts`) e 67 testes E2E (`tests/**/*.e2e-spec.ts`), com apenas **12 chamadas `jest.*`** em 4 arquivos (`prisma-adapter.factory.spec.ts`, `transaction.manager.spec.ts`, `reports-account-ranking.e2e-spec.ts` e `tests/__mocks__/better-auth-config.mock.ts`), e **69 ocorrências** de `import request = require('supertest')`.
- `backend/src/` não usa `@nestjs/terminus`, `@nestjs/graphql`, `@nestjs/microservices`, Webpack nem addons C++ nativos em produção (`bcryptjs`, `pg` e Prisma 7 são livres de compilação `node-gyp`).

## Goals / Non-Goals

**Goals:**
- Migrar o runtime de execução e containers do `backend/` para **Node.js 26 Active LTS (`v26.15.0`, `node:26-alpine`)** mantendo isolamento dos demais pacotes do monorepo.
- Atualizar toda a stack NestJS do `backend/` para **v12** e **TypeScript 6 (`^6.0.3`)** preservando compilação CommonJS via SWC (`dist/main.js` e `dist/generated/prisma/`).
- Substituir Jest + `ts-jest` por **Vitest 5 + `unplugin-swc`** nas suítes unitária e E2E, atendendo integralmente a spec `backend-e2e-runtime` sem flags experimentais de VM.
- Preservar 0 vulnerabilidades no `npm audit` (ou documentar/mitigar qualquer transitiva via `overrides` mínimos) e manter 100% dos testes unitários, 67 E2E, lint, typecheck e builds Docker aprovados.

**Non-Goals:**
- Migrar o código-fonte do `backend/` ou o gerador Prisma para ESM (`"type": "module"`).
- Alterar `.nvmrc` raiz, `bff-mobile/`, `frontend/` ou `mobile/`.
- Adotar `typescript@7`, `prisma@8` ou `chokidar@6`.
- Introduzir novas features do NestJS 12 (como Standard Schema / `@nestjs/observe`) no código de negócio nesta mesma mudança.

## Decisions

### 1. Node.js 26 Active LTS (`26.15.0`) isolado no `backend/`
- **Decisão:** Adotar `node:26-alpine` em `backend/Dockerfile` e `Dockerfile` raiz, atualizar `engines.node` em `backend/package.json` para `">=26.0.0"`, `@types/node` para `"^26.6.12"` e criar `backend/.nvmrc` com `26.15.0`, mantendo o `.nvmrc` raiz em `22.13.0`.
- **Justificativa:** Node 26 entrou em Active LTS em outubro/2026 com suporte até abril/2029 (12 meses a mais que o Node 24, que já está em Maintenance LTS desde outubro/2026). Como `backend/` roda em containers isolados (Render e Railway), isolar a versão via `backend/.nvmrc` + Dockerfiles garante o salto sem arriscar quebras de tooling em `bff-mobile/` (Nest 10 / ESLint 8) ou `mobile/` (Expo 54 / RN 0.81).
- **Alternativas consideradas:**
  - *Node 24 Maintenance LTS:* menor vida útil (EOL abr/2028), exigiria nova migração em breve sem ganho técnico no backend.
  - *Alterar `.nvmrc` raiz para 26:* expõe `bff-mobile/` e `mobile/` a avisos/incompatibilidades fora do escopo pedido.

### 2. NestJS 12 em app CommonJS + SWC (via `require(esm)` nativo do Node 26)
- **Decisão:** Atualizar `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `@nestjs/testing` (`^12.6.3`), `@nestjs/config` (`^12.1.1`), `@nestjs/jwt` (`^12.0.5`), `@nestjs/swagger` (`^12.1.3`), `@nestjs/cli` (`^12.0.15`), `@nestjs/schematics` (`^12.0.17`) e manter `backend/.swcrc` (`"module": { "type": "commonjs" }`) e `prisma/schema.prisma` (`moduleFormat = "cjs"`).
- **Justificativa:** Node 26 suporta `require(esm)` nativamente e sem flags para módulos síncronos. Manter o output de produção em CommonJS preserva toda a configuração de SWC, Prisma 7 (`src/generated/prisma`) e imports relativos sem extensões `.js`, reduzindo drasticamente o risco da migração.
- **Alternativas consideradas:**
  - *Migrar todo o backend para ESM (`"type": "module"`):* exigiria reescrever imports relativos/resolução, ajustar `prisma/schema.prisma`, `.swcrc`, `nest-cli.json` e validar toda a cadeia de decorators/metadata em ESM puro — complexidade desproporcional ao objetivo.

### 3. TypeScript 6 (`^6.0.3`, pinado `<7`) e modernização do `tsconfig.json`
- **Decisão:** Instalar `typescript@^6.0.3` e atualizar `backend/tsconfig.json`:
  - Definir `"module": "commonjs"` com `"moduleResolution": "bundler"` (combinação oficialmente suportada no TS 6, capaz de resolver `exports` ESM como `@nestjs/jwt@12` que não declara chave `"require"`).
  - Declarar explicitamente `"types": ["node", "vitest/globals"]` (no TS 6 o default passou para `[]`).
  - Remover `"baseUrl": "./"` e `"ignoreDeprecations": "6.0"`, prefixando `paths` com `./src/*` (ou mantendo apenas os aliases necessários) e verificando `rootDir` junto a `backend/tsconfig.build.json` (`extends: "./tsconfig.json"` ou validação do layout de `dist/`).
- **Justificativa:** Satisfaz o peer `typescript@^6.0.0` de `@nestjs/schematics@12.0.17` mantendo compatibilidade total com `typescript-eslint@8.75.0` (`<6.1.0`) e `@nestjs/swagger@12.1.3` (`^5.5 || ^6.0`).
- **Alternativas consideradas:**
  - *`typescript@latest` (`7.0.2`):* quebra peers de `@nestjs/schematics`, `@nestjs/swagger` e `typescript-eslint`.
  - *Manter `typescript@5.9` com `--legacy-peer-deps`:* viola resolução limpa de `npm ci` nos Dockerfiles e ignora requisito explícito do Nest 12.

### 4. Migração do runner de testes para Vitest 5 + `unplugin-swc`
- **Decisão:** Remover `jest`, `ts-jest`, `@types/jest`, `backend/jest.config.js` e `backend/tests/jest-e2e.json`. Instalar `vitest@^5.1.2`, `@vitest/coverage-v8@^5.1.2` e `unplugin-swc@^2.0.0`, criando dois arquivos de configuração:
  - `backend/vitest.config.ts` (unitários `src/**/*.spec.ts`): `plugins: [swc.vite()]`, `oxc: false`, `test: { globals: true, environment: 'node', include: ['src/**/*.spec.ts'] }`, alias alinhados ao `tsconfig.json`.
  - `backend/vitest.e2e.config.ts` (E2E `tests/**/*.e2e-spec.ts`): `plugins: [swc.vite()]`, `oxc: false`, `test: { globals: true, environment: 'node', include: ['tests/**/*.e2e-spec.ts'], setupFiles: ['tests/helpers/e2e-env.ts'], globalSetup: ['tests/helpers/global-setup.ts'], fileParallelism: false, maxWorkers: 1, testTimeout: 30000 }`, e `resolve.alias` mapeando `better-auth.config` para `tests/__mocks__/better-auth-config.mock.ts`.
- **Adaptações pontuais necessárias:**
  - Em `backend/tests/helpers/global-setup.ts`, retornar a função de teardown (`return async () => { await globalTeardown(); }`) conforme o contrato de `globalSetup` do Vitest, mantendo a limpeza de containers/bancos template mesmo em falha ou interrupção.
  - Em `backend/tests/helpers/test-setup.helper.ts`, atualizar a mensagem diagnóstica que menciona `tests/jest-e2e.json` para `vitest.e2e.config.ts`.
  - Migrar as 12 chamadas `jest.*` nos 4 arquivos (`prisma-adapter.factory.spec.ts`, `transaction.manager.spec.ts`, `reports-account-ranking.e2e-spec.ts` com `vi.setConfig`/`testTimeout`, e `better-auth-config.mock.ts`) para `vi.*` (com `/// <reference types="vitest/globals" />` onde aplicável).
  - Substituir `import request = require('supertest')` por `import request from 'supertest'` nos 67 arquivos E2E (sintaxe `import = require` não é suportada em transformação ESM/Vitest).
  - Atualizar `backend/eslint.config.mjs` trocando `...globals.jest` por `...globals.vitest` (já presente em `globals@17.15.0`).
  - Atualizar scripts em `backend/package.json`: `"test": "vitest run"`, `"test:watch": "vitest"`, `"test:cov": "vitest run --coverage"`, `"test:e2e": "vitest run --config ./vitest.e2e.config.ts"` (preservando suporte a filtro posicional `npm run test:e2e -- <arquivo>`).
- **Justificativa:** Vitest 5 carrega pacotes pure ESM do NestJS 12 nativamente sem `--experimental-vm-modules`, usa o mesmo compilador SWC do build (`unplugin-swc`) preservando `emitDecoratorMetadata`, reduz drasticamente o tempo da suíte E2E e elimina acoplamentos frágeis com `jest-runtime`.
- **Alternativas consideradas:**
  - *Manter Jest 30 + `ts-jest` com `--experimental-vm-modules` ou `transformIgnorePatterns`:* exige flag experimental do Node, ainda exigiria mexer nos `import request = require('supertest')` em modo ESM e apresenta risco conhecido de erro `Cannot require() ES Module in a cycle` com `@nestjs/throttler` (CJS) + `@nestjs/common` (ESM).

### 5. Higiene de peers de build, `@testcontainers/postgresql` e `overrides`
- **Decisão:**
  - Atualizar `@swc/cli@^0.8.2`, `@swc/core@^1.16.30`, `chokidar@^5.0.0` (pinado na v5) e `ts-loader@^9.6.2`.
  - Remover overrides obsoletos: `test-exclude` (era exclusivo do Jest) e `@swc/cli > @xhmikosr/bin-wrapper` (já veio `^14.0.0` no `@swc/cli@0.8.2`).
  - Atualizar `@testcontainers/postgresql` para `^12.2.2` (agora desbloqueado pelo Node 26) e reavaliar `dockerode > uuid`, `glob`, `@prisma/config > effect` e `@swc/cli > minimatch` rodando `npm audit` e `npm audit --omit=dev` ao final da resolução do lockfile.
- **Justificativa:** Mantém o lockfile limpo, sem overrides mortos e com zero regressões de segurança.

## Risks / Trade-offs

- **[Vitest 5 usa Oxc por padrão e não emite `emitDecoratorMetadata`]** → **Mitigação:** Configurar explicitamente `oxc: false` junto a `swc.vite()` em `vitest.config.ts` e `vitest.e2e.config.ts`, e validar com a suíte E2E completa (que instancia `AppModule` inteiro com DI, guards, interceptors e pipes).
- **[Propagação de `process.env` entre `globalSetup` e workers no Vitest]** → **Mitigação:** `globalSetup` executa no processo principal antes do fork dos workers, portanto `process.env.E2E_ADMIN_DATABASE_URL` e `process.env.E2E_TEMPLATE_DATABASE` são herdados; caso o pool de threads/forks isole alguma variável, expor também via `provide`/`inject` do Vitest ou `pool: 'forks'` com `singleFork: true` e validar na execução de múltiplos arquivos E2E em sequência.
- **[`import request from 'supertest'` sob SWC/Vitest com interop CJS/ESM]** → **Mitigação:** Verificar `esModuleInterop: true` em `backend/tsconfig.json` (ou `allowSyntheticDefaultImports: true`, já presente) e confirmar no primeiro teste E2E que `request(app.getHttpServer())` invoca corretamente a função exportada por `supertest`.
- **[`@nestjs/throttler@6.8.0` (CJS) + `@nestjs/common@12` (ESM) em runtime e testes]** → **Mitigação:** Validar no boot real (`node dist/main`) sob Node 26 e nos testes E2E de autenticação (que usam `@Throttle()`).
- **[OpenSSL 3.5 (security level 2) e `fetch`/`Headers` mais estritos no Node 26]** → **Mitigação:** Executar a aplicação compilada contra PostgreSQL local/Neon e testar o middleware `socialAuthMiddleware` e healthcheck antes de promover produção.
- **[Novo detector de conflito de rotas no NestJS 12]** → **Mitigação:** Conferir o bootstrap de `AppModule` nos testes E2E e em `node dist/main` para garantir que nenhum controller possui shadowing inesperado.
- **[Ambiente local do desenvolvedor sem Node 26 instalado]** → **Mitigação:** Incluir passo inicial explícito nas tarefas para instalar/ativar Node 26 LTS (`26.15.0`) via NVM antes de regenerar `package-lock.json` e executar validações.
- **[Mudança de comportamento em `npm test -- --runInBand` (flag específica do Jest)]** → **Mitigação:** Documentar em `AGENTS.md` / `backend/tests/README.md` que `npm test` com Vitest já substitui a invocação antiga de Jest (`--runInBand` não existe no Vitest), mantendo `npm test` e `npm run test:e2e` como comandos canônicos.

## Migration Plan

1. **Preparação local:** Instalar e ativar Node.js `26.15.0` via NVM (`nvm install 26.15.0 && nvm use 26.15.0`) e criar `backend/.nvmrc`.
2. **Atualização de dependências e configs:** Atualizar `backend/package.json`, regenerar `backend/package-lock.json` sob Node 26 / npm 11, ajustar `tsconfig.json`, `tsconfig.build.json`, `eslint.config.mjs` e criar `vitest.config.ts` / `vitest.e2e.config.ts`.
3. **Adaptação da suíte de testes:** Atualizar os 4 arquivos com `jest.*`, helpers de E2E (`global-setup.ts`, `test-setup.helper.ts`), imports de `supertest` nos 67 E2E, remover configs legadas do Jest e atualizar `backend/tests/README.md`.
4. **Atualização de containers:** Atualizar `backend/Dockerfile` e `Dockerfile` raiz para `node:26-alpine`.
5. **Validação completa local:** Executar `npx prisma generate`, `npm run build`, `npx tsc --noEmit`, `npm run lint:check`, `npm test`, `npm run test:e2e` (suíte completa + filtro de arquivo único), `npm audit` / `npm audit --omit=dev` e build das duas imagens Docker.
6. **Deploy e validação pós-deploy:** Publicar no Render/Railway e verificar `/api/health`, `/api/docs`, login tradicional, OAuth social (`better-auth`) e conexão TLS com Neon.
7. **Rollback:** Como não há alterações de schema ou migrações SQL, o rollback é imediato revertendo o commit ou promovendo a imagem Docker anterior (`node:22-alpine` + NestJS 11) no Render/Railway.
