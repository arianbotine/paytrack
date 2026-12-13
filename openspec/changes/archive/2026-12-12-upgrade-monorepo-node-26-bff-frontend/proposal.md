# Proposal

## Why

O `backend/` do PayTrack já foi migrado para **Node.js 26 Active LTS (`26.15.0`, `node:26-alpine`)**, **NestJS 12**, **TypeScript 6** e **ESLint 9** (commit `cb236e3`), mas o restante do monorepo permanece fragmentado: a raiz ainda fixa `.nvmrc` em `22.13.0`, o `bff-mobile/` opera em **NestJS 10 / TypeScript 5.1 / ESLint 8 (quebrado sem arquivo de configuração)** com containers desalinhados (`node:22-alpine` no Render e `node:20-alpine` no Railway) acumulando **16 vulnerabilidades em produção** (`1 critical`, `10 high`, `5 moderate`), e o `frontend/` permanece em `engines.node >=22.0.0`, TypeScript `5.5` e Vite `7`.

Elevar o runtime padrão do monorepo para **Node.js 26.15.0** e modernizar integralmente **`bff-mobile/`** e **`frontend/`** (mantendo `mobile/` fora de escopo por ora devido à matriz de imagens do EAS Build) unifica a versão de Node entre desenvolvimento local e deploys (Render, Railway e Vercel), espelha a stack NestJS 12 + SWC + TypeScript 6 + ESLint 9 entre `backend/` e `bff-mobile/`, elimina vulnerabilidades críticas/altas de produção no BFF e adota Vite 8 (Rolldown) + TypeScript 6 no frontend sem alterar contratos de API ou regras de negócio.

## What Changes

- **Alinhamento de runtime Node.js 26 na raiz e documentação:**
  - **BREAKING (ambiente de desenvolvimento local):** Atualizar `.nvmrc` na raiz de `22.13.0` para `26.15.0` e remover `backend/.nvmrc` (agora redundante), estabelecendo fonte única de verdade na raiz.
  - Atualizar `AGENTS.md` e `README.md` para documentar Node.js 26+ e npm 11+ como padrão para `backend/`, `bff-mobile/` e `frontend/`, registrando que `mobile/` permanece fora desta migração (`>=22.0.0`).
- **Modernização completa do `bff-mobile/` (alinhado ao `backend/`):**
  - **BREAKING (runtime e containers):** Atualizar `engines.node` em `bff-mobile/package.json` para `">=26.0.0"` e atualizar tanto `bff-mobile/Dockerfile` (`node:22-alpine`) quanto `bff-mobile/Dockerfile.railway` (`node:20-alpine`) para `node:26-alpine` (stages `builder` e `production`).
  - Atualizar a stack NestJS para **v12** nas mesmas versões do `backend/`: `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` (`^12.6.3`), `@nestjs/config` (`^12.1.1`), `@nestjs/jwt` (`^12.0.5`), `@nestjs/swagger` (`^12.1.3`), `@nestjs/cli` (`^12.0.15`), `@nestjs/schematics` (`^12.0.17`), além de `reflect-metadata` (`^0.2.2`), `axios` (`^1.22.0`), `@types/express` (`^5.0.6`) e `@types/node` (`^26.6.12`).
  - Adotar compilação **SWC em CommonJS** (`bff-mobile/.swcrc` + `bff-mobile/nest-cli.json` com `builder: "swc"`, `@swc/cli@^0.8.2`, `@swc/core@^1.16.30`, `chokidar@^5.0.0`, `ts-loader@^9.6.2`), consumindo os pacotes pure ESM do NestJS 12 via `require(esm)` nativo do Node 26.
  - Atualizar para **TypeScript 6 (`^6.0.3`)** e modernizar `bff-mobile/tsconfig.json` (`module: "commonjs"`, `moduleResolution: "bundler"`, `esModuleInterop: true`, `types: ["node"]`, `strict: true`, `useDefineForClassFields: false`, remoção de `baseUrl` deprecado).
  - Substituir ESLint 8 (hoje sem configuração e quebrado) por **ESLint 9 flat config** (`bff-mobile/eslint.config.mjs` espelhando `backend/eslint.config.mjs` com `eslint@^9.39.5`, `typescript-eslint@^8.75.0`, `eslint-config-prettier@^10.2.0`, `eslint-plugin-prettier@^5.5.7`, `globals@^17.15.0`, `prettier@^3.10.2`) e adicionar o script `"lint:check": "eslint \"src/**/*.ts\""` em `bff-mobile/package.json`.
  - Zerar as 16 vulnerabilidades de produção (`npm audit --omit=dev`) e regenerar `bff-mobile/package-lock.json` sob Node 26 / npm 11.
- **Modernização de runtime e toolchain do `frontend/`:**
  - **BREAKING (runtime de build):** Atualizar `engines.node` em `frontend/package.json` para `">=26.0.0"` (compatível com o runtime `26.x` da Vercel).
  - Atualizar **Vite 7 → Vite 8 (`^8.4.2`, Rolldown)** mantendo `@vitejs/plugin-react-swc@^4.3.3` e adaptar a configuração de chunking em `frontend/vite.config.ts` de `build.rollupOptions.output.manualChunks` para o formato compatível com Rolldown no Vite 8.
  - Atualizar para **TypeScript 6 (`^6.0.3`)** com `@types/node@^26.6.12` (para `vite.config.ts`), modernizando `frontend/tsconfig.json` (remoção de `baseUrl` deprecado e prefixação de `paths` com `./src/*`).
  - Atualizar e higienizar o stack de lint/formatação: `eslint@^9.39.5`, `@eslint/js@^9.39.5`, `typescript-eslint@^8.75.0`, `eslint-config-prettier@^10.2.0`, `eslint-plugin-prettier@^5.5.7`, `globals@^17.15.0`, `prettier@^3.10.2`, refatorando `frontend/eslint.config.js` para usar `defineConfig` (substituindo `tseslint.config()` deprecado) e removendo regras de estilo redundantes com Prettier.
- **Não-objetivos (fora de escopo nesta mudança):**
  - Qualquer alteração em `mobile/` (`package.json`, `eas.json`, código ou lockfile) — permanece intocado em `>=22.0.0`.
  - Migração de `zod` v3 → v4 (`@hookform/resolvers` v3 → v7) no `frontend/` (mantém o alerta residual já documentado em `2026-12-12-frontend-dependency-audit-cleanup` para uma mudança dedicada de validação/formulários).
  - Upgrades major de UI/React no `frontend/` (`react` 19, `@mui/*` 9, `recharts` 3, `framer-motion` 15).
  - Introdução de nova suíte de testes automatizados no `bff-mobile/` ou alteração de rotas/contratos HTTP do BFF ou do backend.
  - Alterações em `backend/src/` ou `backend/prisma/` (o backend já está em Node 26 / NestJS 12).

## Capabilities

### New Capabilities

Nenhuma — esta mudança trata de alinhamento de runtime Node.js 26, atualização de frameworks/toolchains de build, lint e containers em `bff-mobile/`, `frontend/` e raiz do monorepo, sem introduzir novos comportamentos funcionais observáveis. (`skip_specs: true` configurado em `.openspec.yaml`.)

### Modified Capabilities

Nenhuma — nenhum requisito funcional ou especificação existente (`backend-data-access-layer`, `backend-e2e-runtime`, `system-settings`) sofre alteração.

## Impact

- **Raiz e documentação:** `.nvmrc`, remoção de `backend/.nvmrc`, `AGENTS.md`, `README.md`.
- **BFF Mobile (`bff-mobile/`):** `package.json`, `package-lock.json`, `Dockerfile`, `Dockerfile.railway`, `tsconfig.json`, `nest-cli.json`, `.swcrc` (novo), `eslint.config.mjs` (novo) e eventuais ajustes pontuais de tipagem estrita/lint em `bff-mobile/src/` exigidos por TypeScript 6, NestJS 12 ou ESLint 9.
- **Frontend (`frontend/`):** `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `eslint.config.js` e eventuais ajustes pontuais de tipagem/lint em `frontend/src/` exigidos por TypeScript 6 ou ESLint atualizado.
- **Segurança (`npm audit`):** eliminação das 16 vulnerabilidades de produção no `bff-mobile/`; preservação do patamar atual no `frontend/` (0 críticas, 0 devDependencies, apenas o alerta residual já conhecido de `zod` v3).
- **Deploy / Produção:** imagens Docker do `bff-mobile` no Render e Railway passam para `node:26-alpine`; projeto `frontend` na Vercel deve ter a configuração de *Node.js Version* alinhada para `26.x`.
- **Sem impacto:** `mobile/`, `backend/src/`, `backend/prisma/`, banco de dados e contratos HTTP de API.
