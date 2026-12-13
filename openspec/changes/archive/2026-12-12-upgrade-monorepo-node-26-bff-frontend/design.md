# Design

## Context

Veja `proposal.md` para motivação e escopo.

Estado atual verificado no repositório sob Node.js `v26.15.0` / npm `11.21.3`:
- **Raiz:** `.nvmrc` está em `22.13.0`, enquanto `backend/.nvmrc` já está em `26.15.0` (criado na migração `2026-12-12-upgrade-backend-node-26-nestjs-12`). `AGENTS.md` e `README.md` ainda citam Node `22+` / `18+`.
- **`bff-mobile/`:** serviço NestJS 10 (`^10.0.0`) com 47 arquivos em `src/`, sem banco/Prisma e sem suíte de testes configurada. Usa `tsc` padrão (sem SWC), `TypeScript 5.1.3`, `@types/node@^20.3.1`, `@types/express@^4.17.17`, `swagger-ui-express@^5.0.1` e `ESLint 8` sem arquivo de configuração (`npm run lint` quebra). Os dois containers estão desalinhados: `bff-mobile/Dockerfile` (Render) usa `node:22-alpine` e `bff-mobile/Dockerfile.railway` (Railway) usa `node:20-alpine`. O `npm audit --omit=dev` acusa **16 vulnerabilidades em produção** (5 moderate, 10 high, 1 critical).
- **`frontend/`:** SPA React 18 + Vite `7.3.8` + `@vitejs/plugin-react-swc@^4.3.3` + `TypeScript 5.5.3` (`5.9.3` resolvido) + ESLint 9 flat config (`frontend/eslint.config.js` com `tseslint.config()` deprecado e regras de estilo redundantes com Prettier). `frontend/vite.config.ts` usa `build.rollupOptions.output.manualChunks` na forma de objeto (8 vendor chunks) e importa `node:path` sem `@types/node` em `devDependencies`. `frontend/vercel.json` define `framework: "vite"` e `buildCommand: "npm run build"`.
- **`mobile/`:** mantido integralmente fora de escopo nesta mudança (`engines.node >=22.0.0`, sem alterações em arquivos ou lockfile).

Restrições verificadas diretamente no registry npm e no `backend/`:
- Todos os pacotes `@nestjs/*` v12 (`12.6.3`, `@nestjs/config@12.1.1`, `@nestjs/jwt@12.0.5`, `@nestjs/swagger@12.1.3`) são **pure ESM** e carregam via `require(esm)` nativo do Node 26 em apps CommonJS compilados com SWC.
- `@nestjs/swagger@12.1.3` já inclui `swagger-ui-dist@5.35.0` internamente e dispensa a dependência direta `swagger-ui-express` (mesmo padrão adotado em `backend/package.json`).
- `@nestjs/schematics@12.0.17` exige `peerDependencies.typescript: "^6.0.0"` e `typescript-eslint@8.75.0` suporta `>=4.8.4 <6.1.0`; `typescript@latest` já é `7.0.2`, portanto ambos os pacotes devem pinar `typescript@^6.0.3` (`<7`).
- No **Vite 8 (`^8.4.2`)**, Rollup foi substituído por **Rolldown**: `build.rollupOptions` passou a `build.rolldownOptions` e o formato objeto de `manualChunks` foi removido (causa erro no build), sendo substituído por `build.rolldownOptions.output.codeSplitting.groups`. `@vitejs/plugin-react-swc@4.3.3` já declara suporte a `vite: "^8"`.

## Goals / Non-Goals

**Goals:**
- Unificar o runtime Node.js 26 Active LTS (`26.15.0`, `>=26.0.0`, `node:26-alpine`) na raiz do monorepo, `bff-mobile/` e `frontend/`, eliminando a duplicação de `.nvmrc`.
- Espelhar em `bff-mobile/` a arquitetura de build, tipagem e lint já comprovada no `backend/` (NestJS 12 + SWC CommonJS + TypeScript 6 + ESLint 9 flat config + `lint:check`), zerando vulnerabilidades de produção (`npm audit --omit=dev`).
- Modernizar o toolchain do `frontend/` para Node 26 + Vite 8 (Rolldown com `codeSplitting.groups`) + TypeScript 6 + `@types/node@^26.6.12` + ESLint 9 higienizado, mantendo compatibilidade total com deploy na Vercel (`26.x`).
- Preservar `mobile/` e `backend/src/` 100% intocados.

**Non-Goals:**
- Alterar qualquer arquivo de `mobile/` ou do schema/código de `backend/`.
- Migrar `bff-mobile/` para ESM puro (`"type": "module"`).
- Adotar `typescript@7`, `eslint@10` ou `chokidar@6`.
- Migrar `zod` v3 → v4 (`@hookform/resolvers`) ou realizar upgrades major de UI (`react` 19, `@mui/*` 9, `recharts` 3, `framer-motion` 15) no `frontend/`.
- Criar suíte de testes automatizados nova no `bff-mobile/` fora do objetivo de upgrade/validação de boot.

## Decisions

### 1. Fonte única de `.nvmrc` na raiz (`26.15.0`) e documentação explícita do `mobile/`
- **Decisão:** Atualizar `.nvmrc` na raiz para `26.15.0`, remover `backend/.nvmrc` e atualizar `AGENTS.md` e `README.md` indicando Node.js 26+ como ambiente padrão do monorepo (com nota clara de que `mobile/` permanece fora desta migração em `>=22.0.0`).
- **Justificativa:** Com `backend/`, `bff-mobile/` e `frontend/` todos em Node 26, manter `backend/.nvmrc` perde o sentido e induz divergência. Não criar `mobile/.nvmrc` preserva integralmente a decisão de não tocar em `mobile/`.
- **Alternativas consideradas:**
  - *Manter `.nvmrc` raiz em `22.13.0` e criar `.nvmrc` em `bff-mobile/` e `frontend/`:* prolifera arquivos duplicados e quebra a experiência padrão ao entrar na raiz do projeto.

### 2. `bff-mobile/` em NestJS 12 + SWC CommonJS + TypeScript 6 (espelho do `backend/`)
- **Decisão:**
  - Atualizar `bff-mobile/package.json` com `engines.node: ">=26.0.0"`, `@nestjs/common`/`core`/`platform-express` (`^12.6.3`), `@nestjs/config` (`^12.1.1`), `@nestjs/jwt` (`^12.0.5`), `@nestjs/swagger` (`^12.1.3`), `@nestjs/cli` (`^12.0.15`), `@nestjs/schematics` (`^12.0.17`), `reflect-metadata` (`^0.2.2`), `axios` (`^1.22.0`), `typescript` (`^6.0.3`), `@types/node` (`^26.6.12`), `@types/express` (`^5.0.6`), `@swc/cli` (`^0.8.2`), `@swc/core` (`^1.16.30`), `chokidar` (`^5.0.0`) e `ts-loader` (`^9.6.2`).
  - Remover `swagger-ui-express` (coberto internamente por `@nestjs/swagger@12` via `swagger-ui-dist`) e substituir `@typescript-eslint/eslint-plugin`/`@typescript-eslint/parser` v6 + `eslint` v8 por `eslint@^9.39.5`, `typescript-eslint@^8.75.0`, `eslint-config-prettier@^10.2.0`, `eslint-plugin-prettier@^5.5.7`, `globals@^17.15.0` e `prettier@^3.10.2`.
  - Criar `bff-mobile/.swcrc` (`module.type: "commonjs"`, `legacyDecorator: true`, `decoratorMetadata: true`) e habilitar `"builder": "swc"` + `"typeCheck": false` em `bff-mobile/nest-cli.json`.
  - Modernizar `bff-mobile/tsconfig.json` para TypeScript 6 (`module: "commonjs"`, `moduleResolution: "bundler"`, `esModuleInterop: true`, `types: ["node"]`, `strict: true`, `useDefineForClassFields: false`, remover `baseUrl` e prefixar `paths` com `./src/*`).
  - Criar `bff-mobile/eslint.config.mjs` no mesmo formato flat config de `backend/eslint.config.mjs` (sem `globals.vitest`) e adicionar `"lint:check": "eslint \"src/**/*.ts\""` junto ao `"lint": "eslint \"src/**/*.ts\" --fix"`.
  - Atualizar `bff-mobile/Dockerfile` (Render) e `bff-mobile/Dockerfile.railway` (Railway) para `FROM node:26-alpine` nos stages `builder` e `production`.
- **Justificativa:** Reaproveita exatamente o padrão validado no `backend/`, evita manter duas gerações de NestJS/Express/ESLint no mesmo monorepo, elimina as 16 vulnerabilidades de produção (Express 4 / `qs` / `axios`) e restaura o lint funcional no BFF.
- **Alternativas consideradas:**
  - *Apenas atualizar Node para 26 mantendo NestJS 10 / ESLint 8:* deixaria 16 vulnerabilidades em produção, lint quebrado e dois padrões de NestJS/TS no monorepo.
  - *Migrar `bff-mobile/` para ESM puro:* desnecessário com `require(esm)` nativo do Node 26 e divergente do `backend/`.

### 3. `frontend/` em Node 26 + Vite 8 (Rolldown) + TypeScript 6 + ESLint 9 higienizado
- **Decisão:**
  - Atualizar `engines.node` para `">=26.0.0"`, `vite` para `^8.4.2`, `typescript` para `^6.0.3`, adicionar `@types/node@^26.6.12`, e atualizar `eslint@^9.39.5`, `@eslint/js@^9.39.5`, `typescript-eslint@^8.75.0`, `eslint-config-prettier@^10.2.0`, `eslint-plugin-prettier@^5.5.7`, `globals@^17.15.0`, `prettier@^3.10.2`.
  - Em `frontend/vite.config.ts`, migrar `build.rollupOptions.output.manualChunks` (objeto com os 8 grupos de vendors) para `build.rolldownOptions.output.codeSplitting.groups`, preservando os mesmos 8 chunks (`vendor-react`, `vendor-mui-core`, `vendor-mui-icons`, `vendor-mui-x`, `vendor-data`, `vendor-charts`, `vendor-animation`, `vendor-date`) via regex `test` sobre `node_modules` e prioridades explícitas.
  - Em `frontend/tsconfig.json`, remover `"baseUrl": "."` (deprecado no TS 6), prefixar todos os `paths` com `./src/*` e verificar `tsc -b --noEmit` (garantindo que `vite.config.ts` e `src/` tipem limpos sob TS 6).
  - Em `frontend/eslint.config.js`, migrar `tseslint.config(...)` (deprecado) para `defineConfig(...)` de `eslint/config` (mesmo padrão do `backend/`), remover as regras duplicadas `semi`, `quotes` e `comma-dangle` já cobertas por `prettier/prettier` + `eslint-config-prettier`, e atualizar `ecmaVersion` para `'latest'` (ou `2022`).
- **Justificativa:** Entrega ganho real de velocidade de build com Rolldown (Vite 8), alinha TypeScript 6 e ESLint 9 com `backend/` e `bff-mobile/`, remove deprecações do TS 6 e do `typescript-eslint`, sem mexer em bibliotecas de UI ou validação de formulários.
- **Alternativas consideradas:**
  - *Manter Vite 7:* menor esforço imediato, mas perde a oportunidade de eliminar Rollup/esbuild e já padronizar `vite.config.ts` para Rolldown.
  - *Incluir `zod` 4 / React 19 / MUI 9 nesta mesma mudança:* mistura risco funcional/visual de UI com modernização de runtime/toolchain.

### 4. Higiene de overrides e `npm audit`
- **Decisão:** Após regenerar `bff-mobile/package-lock.json` e `frontend/package-lock.json` sob Node 26 / npm 11, executar `npm audit` e `npm audit --omit=dev` em ambos os pacotes. No `bff-mobile/`, aplicar `overrides` mínimos apenas se alguma transitiva de dev (`@nestjs/cli` / `@swc/cli` -> `minimatch`, `glob`) acusar alerta, seguindo o mesmo padrão de `backend/package.json`. No `frontend/`, confirmar que permanece 0 vulnerabilidades em `devDependencies` e apenas o alerta residual já documentado de `zod` v3 em produção.
- **Justificativa:** Garante que a modernização não introduz regressões de segurança nem `overrides` desnecessários.

## Risks / Trade-offs

- **[Tipagem estrita do TypeScript 6 + `strict: true` no `bff-mobile/src/`]** → **Mitigação:** O `bff-mobile` já tinha `strictNullChecks: true`, `noImplicitAny: true` e `strictBindCallApply: true`, então o salto para `strict: true` é pequeno (principalmente `strictPropertyInitialization` em DTOs — mitigado com `!` ou ajustes pontuais — e `useUnknownInCatchVariables`). Validar com `npx tsc --noEmit` em todo o `bff-mobile/src/`.
- **[Compatibilidade de `signOptions: { expiresIn: '15m' }` no `@nestjs/jwt@12` e Express 5 no `bff-mobile/`]** → **Mitigação:** Verificar `bff-mobile/src/app.module.ts`, `main.ts` e todos os controllers durante `tsc --noEmit`, `npm run build` e boot real (`node dist/main` + `GET /bff/health` e `GET /bff/docs`).
- **[ESLint 9 detectando violações pré-existentes no `bff-mobile/src/` (hoje sem config)]** → **Mitigação:** Rodar `npm run lint:check` após criar `bff-mobile/eslint.config.mjs` e corrigir apenas formatação/avisos estritamente necessários, mantendo a mesma política de regras de `backend/eslint.config.mjs`.
- **[Chunking no Vite 8 (Rolldown `codeSplitting.groups`) gerando agrupamento diferente ou warning de tamanho]** → **Mitigação:** Mapear os 8 grupos de vendors com regexes precisas (`node_modules[\\/]...`) e prioridades ordenadas (ex.: `@mui/icons-material` e `@mui/x-date-pickers` com prioridade maior que `@mui/material`), conferindo a tabela de chunks gerada por `npm run build` e testando o bundle servido em `npm run preview`.
- **[Versão de Node na Vercel desatualizada para o `frontend/`]** → **Mitigação:** Documentar no plano de migração a verificação da opção *Settings → Build and Deployment → Node.js Version* (`26.x`) no dashboard da Vercel após o push, além de declarar `engines.node: ">=26.0.0"` em `frontend/package.json`.
- **[Desenvolvedor usando `mobile/` localmente com `.nvmrc` raiz em `26.15.0`]** → **Mitigação:** Já verificamos empiricamente que `mobile/` passa `npm run ts:check`, `npx expo config` e carrega `sharp`/`lightningcss` em Node `v26.15.0`; caso encontre qualquer atrito com Expo/EAS localmente, basta alternar para Node 22 (`nvm use 22`) — comportamento documentado em `AGENTS.md`.

## Migration Plan

1. **Raiz e documentação:** Atualizar `.nvmrc` para `26.15.0`, remover `backend/.nvmrc`, atualizar `AGENTS.md` e `README.md`.
2. **Modernização do `bff-mobile/`:** Atualizar `package.json`, criar `.swcrc` e `eslint.config.mjs`, atualizar `nest-cli.json`, `tsconfig.json`, `Dockerfile` e `Dockerfile.railway`, regenerar `package-lock.json` sob Node 26, ajustar eventuais erros de TS 6 / Nest 12 / ESLint 9, validar `tsc --noEmit`, `lint:check`, `npm run build`, `npm audit`, builds Docker e boot real (`node dist/main` + `/bff/health` e `/bff/docs`).
3. **Modernização do `frontend/`:** Atualizar `package.json`, migrar `vite.config.ts` para Vite 8 (`rolldownOptions.output.codeSplitting.groups`), atualizar `tsconfig.json` e higienizar `eslint.config.js`, regenerar `package-lock.json` sob Node 26, ajustar eventuais erros de TS 6 / ESLint, validar `tsc -b --noEmit`, `lint:check`, `npm run build`, `npm audit` e smoke test em `npm run preview`.
4. **Verificação de isolamento:** Confirmar via `git status` e `git diff --stat` que nenhum arquivo de `mobile/`, `backend/src/` ou `backend/prisma/` foi alterado.
5. **Deploy e rollback:** Publicar `bff-mobile` (Render/Railway) e `frontend` (Vercel com Node `26.x`). Como não há alteração de banco, schema ou contrato de API, o rollback é imediato revertendo o commit ou promovendo o deployment/imagem anterior nas plataformas.
