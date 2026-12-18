# Tasks

## 1. Higiene de imports MUI e trava no ESLint

- [x] 1.1 Migrar todos os 48 barrel imports de `@mui/icons-material` em `frontend/src/` para subpath imports (`@mui/icons-material/<IconName>`) e verificar com `grep -rn "from '@mui/icons-material'" frontend/src` retornando 0 ocorrências
- [x] 1.2 Corrigir o import de `LocalizationProvider` em `frontend/src/main.tsx` para `@mui/x-date-pickers/LocalizationProvider` e verificar com `grep -rn "from '@mui/x-date-pickers'" frontend/src` retornando 0 ocorrências
- [x] 1.3 Adicionar regra `no-restricted-imports` em `frontend/eslint.config.js` proibindo barrel imports de `@mui/icons-material` e `@mui/x-date-pickers` e verificar que `cd frontend && npm run lint:check` passa sem erros

## 2. Unificação da biblioteca de datas em `date-fns`

- [x] 2.1 Substituir `AdapterDayjs` e `dayjs/locale/pt-br` por `AdapterDateFnsV3` (`@mui/x-date-pickers/AdapterDateFnsV3`) e `ptBR` (`date-fns/locale/pt-BR`) em `frontend/src/main.tsx` e verificar que `cd frontend && npm run build` compila sem erros de tipo
- [x] 2.2 Migrar os usos de `dayjs` / `Dayjs` em `frontend/src/features/payments/components/EditPaymentDialog.tsx` e `frontend/src/shared/components/AccountFilters.tsx` para `Date` nativo com `date-fns`, preservando a formatação `pt-BR` e o formato de valores enviados à API, e verificar com `grep -rn "dayjs\|Dayjs" frontend/src` retornando 0 ocorrências
- [x] 2.3 Remover `dayjs` de `frontend/package.json` (atualizando `frontend/package-lock.json`) e verificar que `cd frontend && npm run build` e `npm run lint:check` passam

## 3. Otimização de chunks, TypeScript incremental e configuração do Vercel

- [x] 3.1 Atualizar o grupo `vendor-react` em `frontend/vite.config.ts` para incluir `react`, `react-dom`, `react-router`, `react-router-dom` e `scheduler` e verificar no output de `cd frontend && npm run build` a redução de módulos transformados, a queda de `vendor-mui-x` e o agrupamento efetivo em `vendor-react`
- [x] 3.2 Habilitar `"incremental": true` com `"tsBuildInfoFile": "./node_modules/.tmp/tsconfig.tsbuildinfo"` em `frontend/tsconfig.json`, remover eventual `frontend/tsconfig.tsbuildinfo` órfão da raiz de `frontend/` e verificar que `cd frontend && npm run build` gera `./node_modules/.tmp/tsconfig.tsbuildinfo`
- [x] 3.3 Atualizar `frontend/package.json` fixando `"engines": { "node": "26.x" }` e atualizar `nodeVersion` do projeto `paytrack` no Vercel para `26.x` (via MCP `update_project` ou painel), verificando que `get_project` retorna `nodeVersion: "26.x"`
- [x] 3.4 Confirmar via Vercel que `VITE_API_URL` está configurada nos ambientes `production`, `preview` e `development`, remover o bloco legado `"env"` de `frontend/vercel.json` e adicionar o header `Cache-Control: public, max-age=31536000, immutable` para `/assets/(.*)`, validando a sintaxe JSON do arquivo

## 4. Isolamento das dependências de E2E em `frontend/e2e/package.json`

- [x] 4.1 Criar `frontend/e2e/package.json` com `@playwright/test`, `@testcontainers/postgresql`, `pg` e `@types/pg` (gerando `frontend/e2e/package-lock.json`), remover essas dependências de `frontend/package.json` (atualizando `frontend/package-lock.json`) e verificar que `cd frontend && npm ci` conclui sem instalar `playwright`, `testcontainers`, `ssh2`, `cpu-features` ou `protobufjs`
- [x] 4.2 Ajustar `playwright.config.ts` (ou sua referência a partir de `frontend/e2e/`) e atualizar os scripts `test:e2e:install`, `test:e2e`, `test:e2e:mocked`, `test:e2e:full` e `test:e2e:ui` em `frontend/package.json` para delegar ao sub-pacote `e2e/`, garantindo que `frontend/e2e/node_modules` esteja ignorado no `.gitignore`
- [x] 4.3 Executar `cd frontend && npm run test:e2e:install && npm run test:e2e:mocked` e confirmar que a suíte E2E mockada passa integralmente com as dependências isoladas
- [x] 4.4 Atualizar a documentação de comandos de E2E do frontend (se houver referência em `.github/instructions/testing-quality.md` ou `frontend/README.md`) registrando o passo `npm run test:e2e:install` e verificar que o comando documentado executa sem erros

## 5. Validação integrada final

- [x] 5.1 Executar `cd frontend && npm run lint:check && npm run build` após todas as alterações, registrando a comparação local de módulos transformados e tamanho dos chunks (`vendor-react`, `vendor-mui-x`, `vendor-date`, `index`) em relação ao baseline do log anterior

## Workflow follow-up

- Após o push para `main` e conclusão do deploy no Vercel, inspecionar o novo log de build via MCP (`list_deployment_events`) comparando tempo de `tsc -b`, quantidade de módulos transformados, tamanho/tempo do build cache e ausência dos warnings de Node.js e `install-scripts`.
- Arquivar a change no OpenSpec (`openspec archive`) após validação em produção.
