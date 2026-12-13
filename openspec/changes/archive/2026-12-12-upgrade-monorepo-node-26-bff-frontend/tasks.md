# Tasks

## 1. Alinhamento de Node.js 26 na Raiz e Documentação

- [x] 1.1 Atualizar `.nvmrc` na raiz de `22.13.0` para `26.15.0` e remover `backend/.nvmrc`, verificando com `nvm use` na raiz que o shell ativa `v26.15.0` e npm `11+`.
- [x] 1.2 Atualizar `AGENTS.md` (seção de ambiente base e comandos de validação do BFF, incluindo `lint:check`) e `README.md` (pré-requisitos de `Node.js 18+` para `Node.js 26+` e nota explícita de que `mobile/` permanece em `>=22.0.0`), conferindo que não restam referências desatualizadas de Node 18/22 na documentação raiz.

## 2. Modernização do `bff-mobile/` (Node 26, NestJS 12, SWC, TypeScript 6 e ESLint 9)

- [x] 2.1 Atualizar `bff-mobile/package.json` (`engines.node: ">=26.0.0"`, `@nestjs/common`/`core`/`platform-express` `^12.6.3`, `@nestjs/config` `^12.1.1`, `@nestjs/jwt` `^12.0.5`, `@nestjs/swagger` `^12.1.3`, `@nestjs/cli` `^12.0.15`, `@nestjs/schematics` `^12.0.17`, `reflect-metadata` `^0.2.2`, `axios` `^1.22.0`, `typescript` `^6.0.3`, `@types/node` `^26.6.12`, `@types/express` `^5.0.6`, `@swc/cli` `^0.8.2`, `@swc/core` `^1.16.30`, `chokidar` `^5.0.0`, `ts-loader` `^9.6.2`, `eslint` `^9.39.5`, `typescript-eslint` `^8.75.0`, `eslint-config-prettier` `^10.2.0`, `eslint-plugin-prettier` `^5.5.7`, `globals` `^17.15.0`, `prettier` `^3.10.2`), remover `swagger-ui-express`, `@typescript-eslint/eslint-plugin` e `@typescript-eslint/parser`, atualizar scripts de lint (`lint` e `lint:check`) e regenerar `bff-mobile/package-lock.json` via `npm install` limpo (sem `--legacy-peer-deps`) sob Node 26.
- [x] 2.2 Configurar compilação SWC CommonJS e TypeScript 6 no BFF: criar `bff-mobile/.swcrc` (espelhando `backend/.swcrc`), atualizar `bff-mobile/nest-cli.json` (`builder: "swc"`, `typeCheck: false`) e modernizar `bff-mobile/tsconfig.json` (`module: "commonjs"`, `moduleResolution: "bundler"`, `esModuleInterop: true`, `types: ["node"]`, `strict: true`, `useDefineForClassFields: false`, sem `baseUrl`, `paths` prefixados com `./src/*`), corrigindo eventuais erros de tipagem em `bff-mobile/src/` até `cd bff-mobile && npx tsc --noEmit && npm run build` passarem sem erros gerando `dist/main.js`.
- [x] 2.3 Criar `bff-mobile/eslint.config.mjs` (ESLint 9 flat config espelhando `backend/eslint.config.mjs`, sem `globals.vitest`), corrigir violações pré-existentes detectadas em `bff-mobile/src/` e verificar que `cd bff-mobile && npm run lint:check` passa com zero erros.
- [x] 2.4 Atualizar `bff-mobile/Dockerfile` (Render) e `bff-mobile/Dockerfile.railway` (Railway) para `FROM node:26-alpine` nos stages `builder` e `production`, e validar o build local de ambas as imagens (`docker build -f bff-mobile/Dockerfile bff-mobile` e `docker build -f bff-mobile/Dockerfile.railway .`) sem erros.
- [x] 2.5 Verificar segurança e runtime do BFF: rodar `cd bff-mobile && npm audit --omit=dev` e `npm audit` (aplicando `overrides` mínimos em devDependencies apenas se necessário, no padrão do `backend/`, até zerar produção) e validar boot real com `JWT_SECRET=test-secret node dist/main` confirmando respostas saudáveis de `GET /bff/health` e `GET /bff/docs`.

## 3. Modernização do `frontend/` (Node 26, Vite 8 Rolldown, TypeScript 6 e ESLint 9)

- [x] 3.1 Atualizar `frontend/package.json` (`engines.node: ">=26.0.0"`, `vite` `^8.4.2`, `typescript` `^6.0.3`, adicionar `@types/node` `^26.6.12`, atualizar `eslint` `^9.39.5`, `@eslint/js` `^9.39.5`, `typescript-eslint` `^8.75.0`, `eslint-config-prettier` `^10.2.0`, `eslint-plugin-prettier` `^5.5.7`, `globals` `^17.15.0`, `prettier` `^3.10.2`) e regenerar `frontend/package-lock.json` via `npm install` limpo sob Node 26.
- [x] 3.2 Migrar `frontend/vite.config.ts` de `build.rollupOptions.output.manualChunks` para `build.rolldownOptions.output.codeSplitting.groups` (Vite 8 / Rolldown) preservando os 8 grupos de vendors (`vendor-react`, `vendor-mui-core`, `vendor-mui-icons`, `vendor-mui-x`, `vendor-data`, `vendor-charts`, `vendor-animation`, `vendor-date`), e modernizar `frontend/tsconfig.json` removendo `baseUrl` deprecado e prefixando `paths` com `./src/*`.
- [x] 3.3 Refatorar `frontend/eslint.config.js` para usar `defineConfig` de `eslint/config` (removendo `tseslint.config()` deprecado e regras de estilo duplicadas `semi`/`quotes`/`comma-dangle` já cobertas pelo Prettier), corrigir eventuais apontamentos de TS 6 / ESLint em `frontend/src/` e validar `cd frontend && npx tsc -b --noEmit && npm run lint:check && npm run build`, conferindo a tabela de chunks gerada em `dist/`.
- [x] 3.4 Validar `cd frontend && npm audit` (confirmando 0 vulnerabilidades em `devDependencies` e apenas o alerta residual já documentado de `zod` v3 em produção) e testar o bundle compilado localmente via `npm run preview` confirmando carregamento da SPA sem erros de console/runtime.

## 4. Verificação Final e Isolamento do Monorepo

- [x] 4.1 Conferir com `git status` e `git diff --stat` que nenhum arquivo de `mobile/`, `backend/src/` ou `backend/prisma/` foi alterado, e executar `cd backend && npm run build` para confirmar que a remoção de `backend/.nvmrc` e a elevação do `.nvmrc` raiz preservam o build do backend sob Node `v26.15.0`.

## Workflow follow-up

- Após deploy do `frontend/`, conferir nas configurações do projeto na Vercel (*Settings → Build and Deployment → Node.js Version*) que a versão selecionada está em `26.x`.
- Após a implementação e revisão estarem concluídas, arquivar a change (`openspec archive upgrade-monorepo-node-26-bff-frontend`).
