# Tasks

## 1. Atualização de dependências e overrides em `backend/package.json`

- [x] 1.1 Atualizar `devDependencies` em `backend/package.json` (`eslint` para `^9.39.5`, `eslint-config-prettier` para `^10.2.0`, `eslint-plugin-prettier` para `^5.5.7`, `jest` para `^30.5.2`, `@types/jest` para `^30.0.0`, mantendo `@swc/cli` em `^0.7.9` e `chokidar` em `^4.0.3`, adicionando `typescript-eslint` `^8.75.0` e `globals` `^17.15.0` e removendo `@typescript-eslint/eslint-plugin` e `@typescript-eslint/parser`) e verificar que `backend/package.json` é JSON válido sem alterações em `dependencies` de produção
- [x] 1.2 Adicionar o bloco `overrides` cirúrgico em `backend/package.json` (`@prisma/config > effect: ^3.22.6`, `dockerode > uuid: ^11.1.1`, `glob: ^14.0.9`, `@swc/cli > @xhmikosr/bin-wrapper: ^14.0.0`, `@swc/cli > minimatch: ^11.0.12`, `test-exclude > minimatch: ^11.0.12`) e atualizar os scripts `lint` (`eslint "src/**/*.ts" --fix`) e `lint:check` (`eslint "src/**/*.ts"`), verificando o diff de `backend/package.json`
- [x] 1.3 Executar `cd backend && npm install` para regenerar `backend/package-lock.json` e verificar via `npm ls effect file-type uuid glob minimatch` que não restam versões vulneráveis (`effect <=3.22.0`, `file-type <=21.3.1`, `uuid <11.1.1`, `glob <=14.0.5`, `minimatch 7.0.0 - 11.0.7`) e que `eslint@9` preserva sua cópia segura `minimatch@3.1.5`
- [x] 1.4 Executar `cd backend && npm audit` e `cd backend && npm audit --omit=dev` e confirmar **0 vulnerabilidades** em ambos os relatórios

## 2. Migração do ESLint 8 para ESLint 9 Flat Config

- [x] 2.1 Criar `backend/eslint.config.mjs` equivalente ao `backend/.eslintrc.cjs` (com `@eslint/js` ou `typescript-eslint` recommended, `globals.node` + `globals.jest`, regras preservadas, configuração Prettier com `printWidth: 80` / `singleQuote: true` / `trailingComma: 'es5'` e `ignores: ['dist/**', 'src/generated/prisma/**']`) e remover `backend/.eslintrc.cjs`, verificando que não há referências restantes a `.eslintrc.cjs` no repositório
- [x] 2.2 Executar `cd backend && npm run lint:check` (somente leitura) e resolver eventuais incompatibilidades de regras novas do `typescript-eslint@8` em `backend/eslint.config.mjs` ou ajustes pontuais revisados até `npm run lint:check` encerrar com código 0 sem erros

## 3. Validação integrada de tooling, build e suítes de teste

- [x] 3.1 Executar `cd backend && npx prisma generate` e `cd backend && npm run build` (mais `npx tsc --noEmit`) e verificar que a geração do Prisma Client (usando `@prisma/config` com `effect@^3.22.6`) e o build NestJS + SWC (`@swc/cli@0.7` + `@nestjs/cli@11` com `glob@^14.0.9`, `@xhmikosr/bin-wrapper@^14.0.0` e `minimatch@^11.0.12`) concluem sem erros
- [x] 3.2 Executar `cd backend && npm test -- --runInBand` e verificar que toda a suíte unitária passa sob Jest 30 + `ts-jest` sem falhas ou alertas de incompatibilidade
- [x] 3.3 Executar `cd backend && npm run test:e2e` e verificar que a suíte E2E completa (incluindo container PostgreSQL efêmero via Testcontainers/`dockerode` com `uuid@^11.1.1`, `archiver-utils` com `glob@^14.0.9` e `prisma migrate deploy`) passa integralmente
- [x] 3.4 Revisar `git status` e `git diff --stat` confirmando que apenas arquivos de `backend/` esperados pela mudança foram alterados, e reconfirmar `cd backend && npm audit` e `npm audit --omit=dev` com **0 vulnerabilidades**
