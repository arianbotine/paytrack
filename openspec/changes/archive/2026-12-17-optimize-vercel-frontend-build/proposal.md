# Proposal

## Why

O último deploy do frontend no Vercel (`dpl_EM2yE2bZBmKqD5Ba2VHHLKUzc1dM`) levou ~70,5 s no total, com gargalos claros no log: 17,3 s em `tsc -b`, 10,6 s no `vite build` transformando 13.644 módulos (causados por 48 barrel imports de `@mui/icons-material`), 35,5 s criando um build cache de 74,79 MB inchado por dependências exclusivas de E2E (`@playwright/test`, `@testcontainers/postgresql`, `pg`, `ssh2`, `protobufjs`, `cpu-features`), além de um chunk `vendor-mui-x` de 521,36 kB puxado já no boot via barrel import em `main.tsx`, um chunk `vendor-react` quase vazio (`0,19 kB`) e warnings de versão do Node.js (`>=26.0.0` sobrescrevendo `24.x` no Vercel). Atacar esses pontos de forma estruturada reduz o tempo de build e cache no Vercel, melhora o carregamento inicial e cache do navegador para o usuário final, e elimina riscos de upgrade automático de versão major do Node.js.

## What Changes

- Migrar todos os 48 barrel imports de `@mui/icons-material` em `frontend/src/` para subpath imports (`@mui/icons-material/<IconName>`) e adicionar regra ESLint `no-restricted-imports` bloqueando barrel imports de `@mui/icons-material` e `@mui/x-date-pickers`.
- Corrigir o barrel import de `LocalizationProvider` em `frontend/src/main.tsx` para `@mui/x-date-pickers/LocalizationProvider`.
- Unificar o uso de bibliotecas de data em `date-fns` (`AdapterDateFnsV3` nos date pickers) nos 3 arquivos que hoje usam `dayjs` (`main.tsx`, `EditPaymentDialog.tsx`, `AccountFilters.tsx`) e remover `dayjs` de `frontend/package.json`.
- Ajustar o `codeSplitting` do Rolldown em `frontend/vite.config.ts` para incluir `react-router` e `scheduler` no chunk `vendor-react`.
- Habilitar compilação incremental de TypeScript em `frontend/tsconfig.json` (`incremental: true` com `tsBuildInfoFile` dentro de `node_modules/.tmp/tsconfig.tsbuildinfo`, aproveitando o build cache do Vercel).
- Isolar as dependências exclusivas de E2E (`@playwright/test`, `@testcontainers/postgresql`, `pg`, `@types/pg`) em um sub-pacote dedicado `frontend/e2e/package.json` com lockfile próprio, mantendo os scripts `test:e2e`, `test:e2e:mocked`, `test:e2e:full` e `test:e2e:ui` em `frontend/package.json` delegando para `e2e/` e adicionando `test:e2e:install`.
- Fixar `engines.node` para `"26.x"` em `frontend/package.json` e alinhar `nodeVersion` do projeto no Vercel para `26.x`.
- Atualizar `frontend/vercel.json` para adicionar headers de cache imutável (`Cache-Control: public, max-age=31536000, immutable`) em `/assets/(.*)` e remover o bloco legado `"env"` (passando a usar exclusivamente as Environment Variables já configuradas no projeto Vercel).

## Capabilities

### New Capabilities

- `frontend-build-and-deploy`: Requisitos duráveis de higiene de imports, divisão de chunks, biblioteca única de datas, compilação incremental, cabeçalhos de cache de assets estáticos e configuração determinística de runtime/deploy do frontend no Vercel.

### Modified Capabilities

- `frontend-e2e-runtime`: Isolamento das dependências de execução E2E em sub-pacote dedicado (`frontend/e2e/package.json`) para não poluir o install/cache de deploy de produção, preservando a interface de comandos `npm run test:e2e*` em `frontend/`.

## Impact

- **Código frontend (`frontend/src/`):** ~48 arquivos com imports de ícones MUI, `main.tsx`, `EditPaymentDialog.tsx`, `AccountFilters.tsx`.
- **Configuração de build/lint (`frontend/`):** `vite.config.ts`, `tsconfig.json`, `eslint.config.js`, `vercel.json`, `package.json`, `package-lock.json`.
- **Runtime E2E (`frontend/e2e/`):** novo `frontend/e2e/package.json` e `frontend/e2e/package-lock.json`, ajuste de caminhos em `playwright.config.ts` e scripts delegados em `frontend/package.json`.
- **Infraestrutura Vercel:** alinhamento de `nodeVersion` para `26.x` e confirmação de `VITE_API_URL` nas Environment Variables do projeto `paytrack`.
- **Sem impacto:** `backend/`, `bff-mobile/`, `mobile/`, schema Prisma ou contratos de API.
