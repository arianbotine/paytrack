# Design

## Context

Veja `proposal.md` para a motivação completa e o inventário das 50 entradas do `npm audit` (reduzidas a 5 pacotes-raiz transitivos: `effect`, `file-type`, `uuid`, `minimatch` e `glob`).

Restrições técnicas atuais do `backend/`:
- Runtime alvo: **Node.js `22.13.0`** (`.nvmrc`), `engines.node >=22.0.0`, `npm >=11.0.0`, módulo CommonJS (`tsconfig.json`), compilação via NestJS CLI (`@nestjs/cli@11.0.24`) com builder SWC (`nest-cli.json`, `.swcrc`).
- ORM: **Prisma `7.10.1`** com `prisma.config.ts` (client Rust-free em `src/generated/prisma`, ignorado pelo linter). `prisma` reside em `devDependencies`, mas é listado como `peerOptional` por `@prisma/client` e `better-auth`, o que faz o lockfile marcá-lo como `devOptional: true` e o `npm audit --omit=dev` reportar os 3 alertas `high` de `effect@3.20.0`.
- Testes: `jest@29.7.0` + `ts-jest@29.4.15` (que já declara `peerDependencies.jest: "^29.0.0 || ^30.0.0"`), suíte unitária (`jest.config.js`) e suíte E2E com `@testcontainers/postgresql@11.14.0` (`tests/jest-e2e.json`). Nenhum teste usa matchers removidos no Jest 30 (`toBeCalled`, `toThrowError`, `lastCalledWith`, `nthCalledWith`, `toReturn`).
- Lint: `backend/.eslintrc.cjs` com `eslint@8.57.1` e `@typescript-eslint/*@7.18.0`; nenhuma outra ferramenta ou workflow do repositório referencia `.eslintrc.cjs`. O `frontend/` já utiliza Flat Config (`frontend/eslint.config.js`) com `typescript-eslint@8` e script somente leitura `lint:check`.
- Docker: `backend/Dockerfile` executa `npm ci --ignore-scripts` no estágio `builder` e `npm ci --omit=dev --ignore-scripts` no estágio `production` — totalmente compatível com `overrides` resolvidos no `package-lock.json`.

## Goals / Non-Goals

**Goals:**
- Zerar 100% das vulnerabilidades reportadas tanto em `npm audit` quanto em `npm audit --omit=dev` no `backend/`.
- Substituir consumidores legados de `glob@7` (`eslint@8` e `jest@29`) por versões suportadas e compatíveis (`eslint@9` + `typescript-eslint@8`, `jest@30`) antes de aplicar overrides na faixa `glob@14`, eliminando incompatibilidades de API.
- Restringir `overrides` ao menor escopo possível (escopados por pacote-pai sempre que houver convivência de majors com APIs incompatíveis, como `minimatch@3` vs `minimatch@9+`), documentando cada override para fácil remoção futura quando os upstreams publicarem bumps.
- Validar integralmente build SWC, geração Prisma, lint somente leitura, testes unitários e testes E2E após as atualizações.

**Non-Goals:**
- Atualizar `prisma` para v8 (RC), `@nestjs/cli` para v12 (TypeScript 6) ou `@testcontainers/postgresql` para v12 (`engines.node >= 22.22`).
- Alterar regras de negócio, repositories, endpoints HTTP, `prisma/schema.prisma`, `Dockerfile` ou configurações de runtime.
- Expandir o escopo do linter para novos diretórios (`tests/`) além do escopo atual (`src/`), evitando churn não relacionado à auditoria.

## Decisions

### 1. Resolver `file-type` sob `@swc/cli@^0.7.9` via override de `@xhmikosr/bin-wrapper@^14.0.0`
- **Escolha:** Manter `@swc/cli` em `^0.7.9` (`0.7.10`, preservando `chokidar@^4.0.3`) e aplicar o override escopado `"@swc/cli": { "@xhmikosr/bin-wrapper": "^14.0.0" }`.
- **Motivo:** `@swc/cli@0.8.2` declara `peerOptional chokidar@"^5.0.0"`, o que gera `ERESOLVE` no `npm install` contra `chokidar@^4.0.3` do root, `dependencies.chokidar: "4.0.3"` do `@nestjs/cli@11.0.24` e `peerOptional chokidar@"^4.0.0"` do `@angular-devkit/core@19.2.27`. O override de `@xhmikosr/bin-wrapper@^14.0.0` dentro de `@swc/cli` traz exatamente a mesma cadeia corrigida do `@swc/cli@0.8.2` (`@xhmikosr/downloader@^16.0.1` → `@xhmikosr/decompress@^11.0.2` → `file-type@^21.3.4`), eliminando todas as 6 cópias vulneráveis de `file-type@20.5.0` sem conflito de peer nem necessidade de `--legacy-peer-deps`.
- **Alternativa considerada:** Atualizar `@swc/cli` para `^0.8.2`. Rejeitada após validação prática do `npm install` revelar `ERESOLVE` em `chokidar@4` vs `chokidar@5` (conflito que já havia motivado o downgrade anterior no commit `9bd76bb7`).

### 2. Migrar para ESLint 9 (`^9.39.5`) + `typescript-eslint@^8.75.0` com Flat Config (`backend/eslint.config.mjs`)
- **Escolha:** Substituir `eslint@^8.57.1`, `@typescript-eslint/eslint-plugin@^7.18.0` e `@typescript-eslint/parser@^7.18.0` por `eslint@^9.39.5`, `typescript-eslint@^8.75.0`, `eslint-config-prettier@^10.2.0`, `eslint-plugin-prettier@^5.5.7` e `globals@^17.15.0`, migrando `backend/.eslintrc.cjs` para `backend/eslint.config.mjs`.
- **Motivo:**
  - `eslint@9.39.5` migra `file-entry-cache` para `^8.0.0` → `flat-cache@^4.0.0`, removendo `rimraf@3` e `glob@7.2.3` nativamente; seu `minimatch@^3.1.5` não é afetado pelos advisories (`7.0.0 - 11.0.7`).
  - `typescript-eslint@8.75.0` atualiza `@typescript-eslint/typescript-estree` para `minimatch@^11.0.1` (resolvendo `11.0.12`, seguro).
  - Alinha o backend ao padrão Flat Config já adotado em `frontend/eslint.config.js`, usando `eslint.config.mjs` (o `backend/package.json` não declara `"type": "module"`, então `.mjs` evita ambiguidade ESM/CJS).
  - Preserva as regras vigentes de `.eslintrc.cjs` (`no-explicit-any: off`, opções Prettier com `printWidth: 80`, `singleQuote: true`, `trailingComma: 'es5'`) e os ignores (`dist/**`, `src/generated/prisma/**`), além de adicionar `"lint:check": "eslint \"src/**/*.ts\""` e atualizar `"lint": "eslint \"src/**/*.ts\" --fix"` (evitando erro do ESLint 9 nos diretórios inexistentes `apps`, `libs` e `test` do glob legado).
- **Alternativa considerada:** Ir direto para `eslint@^10.17.0` ou manter `eslint@8`. ESLint 10 ainda é mais recente no ecossistema NestJS/Prettier e não traz ganho adicional de segurança sobre ESLint 9.39.5 (que já fica 100% livre de vulnerabilidades); manter ESLint 8 preserva `glob@7.2.3` incompatível com overrides para `glob@14`.

### 3. Atualizar `jest` para `^30.5.2` e `@types/jest` para `^30.0.0`
- **Escolha:** Atualizar `jest` (`^29.7.0` → `^30.5.2`) e `@types/jest` (`^29.5.12` → `^30.0.0`), mantendo `ts-jest@^29.4.15`.
- **Motivo:**
  - No Jest 29, `@jest/reporters`, `jest-config`, `jest-runtime` e `test-exclude` dependem de `glob@7.2.3` (API legada de callbacks), o que tornaria inseguro forçar `glob@14`.
  - O Jest 30 migra todas essas subdependências para a API moderna `glob >= 10` (`glob@^13.0.6` e `test-exclude@7` com `glob@^10.4.1`), permitindo que o override para `glob@^14.0.9` opere exclusivamente sobre consumidores compatíveis com a API v9+.
  - `ts-jest@29.4.15` declara suporte oficial a `jest@^30.0.0`, `engines.node` suporta `^22.0.0`, e a base de testes não utiliza aliases de matchers removidos na v30.
- **Alternativa considerada:** Permanecer no Jest 29 sem override de `glob` (deixaria dezenas de alertas moderados abertos) ou forçar `glob@14` sobre Jest 29 (alto risco de quebra de runtime no runner/coverage).

### 4. Aplicar `overrides` cirúrgicos para gaps temporários de upstream
- **Escolha:** Declarar em `backend/package.json`:
  ```json
  "overrides": {
    "@prisma/config": {
      "effect": "^3.22.6"
    },
    "dockerode": {
      "uuid": "^11.1.1"
    },
    "glob": "^14.0.9",
    "@swc/cli": {
      "@xhmikosr/bin-wrapper": "^14.0.0",
      "minimatch": "^11.0.12"
    },
    "test-exclude": {
      "minimatch": "^11.0.12"
    }
  }
  ```
- **Motivo (por entrada):**
  - **`@prisma/config > effect: ^3.22.6`:** `@prisma/config@7.10.1` fixa versão exata `"effect": "3.20.0"`, mas `effect@3.22.6` pertence à mesma major `3.x`, corrige `GHSA-7589-6fvf-x4pw` (`high`) e preserva `Schema.Struct`/`Schema.String`/`Either`/`Function` usados pelo config loader do Prisma.
  - **`dockerode > uuid: ^11.1.1`:** `dockerode@4.0.12` chama apenas `require("uuid").v4` em `lib/session.js`, e `uuid@11.1.1` mantém export CommonJS (`./dist/cjs/index.js`) compatível com Node `22.13.0` sem exigir `@testcontainers/postgresql@12` (`node >= 22.22`).
  - **`glob: ^14.0.9`:** Após sair do ESLint 8 e Jest 29, todos os consumidores remanescentes de `glob` (`@nestjs/cli@11.0.24`, `jest@30`, `test-exclude@7`, `archiver-utils@5.0.2`) já utilizam a API v9+ (`glob.sync` / `globSync`), compatível com `glob@14.0.9` (dual CJS/ESM, Node `>=18`, e puxa `minimatch@^11.0.8` resolvendo `11.0.12`).
  - **`@swc/cli > @xhmikosr/bin-wrapper: ^14.0.0`:** Atualiza a cadeia `@xhmikosr/downloader@^16.0.1` → `file-type@^21.3.4` dentro de `@swc/cli@0.7.10`, preservando `chokidar@^4.0.3` compatível com `@nestjs/cli@11.0.24` e eliminando as 6 cópias vulneráveis de `file-type@20.5.0`.
  - **`@swc/cli > minimatch: ^11.0.12` e `test-exclude > minimatch: ^11.0.12`:** Escopar o override de `minimatch` aos consumidores que já usam a API v9+ (named export `{ minimatch }`) **evita sobrescrever** `minimatch@3.1.5` (default export) usado por `eslint@9` e `fork-ts-checker-webpack-plugin` (que já está fora da faixa vulnerável `7.0.0 - 11.0.7`).
- **Alternativa considerada:** Override global `"minimatch": "^11.0.12"`. Rejeitada porque quebraria `eslint@9` e plugins que consomem `minimatch@3` via default export.

## Risks / Trade-offs

- **[Novas regras default do `typescript-eslint@8` acusarem erros em `backend/src/`]** → Rodar `npm run lint:check` (somente leitura) logo após migrar para `eslint.config.mjs`. Se aparecerem alertas puramente estilísticos/de regras novas sem impacto funcional, ajustar a configuração em `eslint.config.mjs` (preservando equivalência com `.eslintrc.cjs`) ou corrigir pontualmente de forma revisada — sem rodar `--fix` cegamente.
- **[Diferenças sutis de comportamento ou tipos no Jest 30 / `@types/jest@30`]** → Validar tanto `npm test -- --runInBand` quanto `npm run test:e2e` (incluindo `globalSetup` com Testcontainers + `prisma migrate deploy`) e `npx tsc --noEmit` para garantir compatibilidade de tipos e runtime.
- **[Override de `glob@^14.0.9` ou `minimatch@^11.0.12` falhar em alguma chamada interna de `@nestjs/cli`, `@swc/cli`, `jest` ou `archiver-utils`]** → Verificar a árvore resolvida via `npm ls glob minimatch effect uuid file-type` (confirmando ausência de `glob@7` e preservação de `minimatch@3.1.5` no ESLint) e exercitar todas as ferramentas reais (`prisma generate`, `nest build`, `lint:check`, `jest` unitário, `jest` E2E com container efêmero).
- **[Manutenção futura dos `overrides` em `backend/package.json`]** → Manter os 4 overrides restritos e revisáveis; quando Prisma 7.x/8 GA, `@nestjs/cli`, `jest`, `testcontainers` ou `@swc/cli` atualizarem suas dependências upstream, cada bloco poderá ser removido individualmente.

## Migration Plan

1. Atualizar `backend/package.json` com os upgrades de `devDependencies` (`eslint`, `typescript-eslint`, `eslint-config-prettier`, `eslint-plugin-prettier`, `globals`, `jest`, `@types/jest`), manutenção de `@swc/cli@^0.7.9` (`chokidar@^4.0.3`), remoção dos pacotes substituídos (`@typescript-eslint/eslint-plugin`, `@typescript-eslint/parser`), novos scripts (`lint`, `lint:check`) e o bloco `overrides`.
2. Criar `backend/eslint.config.mjs` equivalente ao `backend/.eslintrc.cjs` e remover `backend/.eslintrc.cjs`.
3. Regenerar `backend/package-lock.json` via `npm install` (sem `--force` no `npm audit fix`) e inspecionar a árvore resolvida (`npm ls effect file-type uuid glob minimatch`).
4. Executar validação completa em `backend/`:
   - `npm audit` e `npm audit --omit=dev` (ambos devem reportar `0 vulnerabilities`)
   - `npx prisma generate` (valida `@prisma/config` com `effect@^3.22.6`)
   - `npm run build` (valida `@nestjs/cli` + `@swc/cli@0.7` com `glob@^14.0.9`, `@xhmikosr/bin-wrapper@^14.0.0` e `minimatch@^11.0.12`)
   - `npm run lint:check` (valida ESLint 9 + Flat Config + Prettier sem alterar arquivos)
   - `npm test -- --runInBand` (valida Jest 30 + `ts-jest`)
   - `npm run test:e2e` (valida Testcontainers + `dockerode` com `uuid@^11.1.1` + `archiver-utils` com `glob@^14.0.9` + Jest 30)
5. **Rollback:** Como não há alterações de banco, APIs ou código de negócio, o rollback completo consiste em `git revert` seguido de `cd backend && npm ci`.
