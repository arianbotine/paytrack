# Tasks

## 1. Limpeza de dependências mortas e higiene de configuração

- [x] 1.1 Remover de `frontend/package.json` (e atualizar `frontend/package-lock.json` via `npm uninstall`) as dependências não utilizadas `better-auth`, `@mui/x-data-grid`, `@mui/x-date-pickers-pro`, `@date-io/date-fns`, `sonner` e `@types/uuid`, verificando com `npm ls` que nenhum desses pacotes permanece como dependência direta ou em `node_modules` (incluindo `kysely`).
- [x] 1.2 Remover `'better-auth'` de `vendor-data` e `'@mui/x-data-grid'` de `vendor-mui-x` em `build.rollupOptions.output.manualChunks` no arquivo `frontend/vite.config.ts`, verificando que nenhuma referência aos pacotes removidos resta em `frontend/vite.config.ts`.
- [x] 1.3 Alinhar `eslint-plugin-react-hooks` em `frontend/package.json` de `^5.1.0-rc.0` para `^5.2.0` e adicionar o script `"lint:check": "eslint ."`, verificando que `cd frontend && npm run lint:check` executa sem modificar arquivos.

## 2. Correções sem breaking change (`npm audit fix`)

- [x] 2.1 Executar `cd frontend && npm audit fix` (sem `--force`) para atualizar `axios`, `typescript-eslint` e dependências transitivas vulneráveis (`follow-redirects`, `form-data`, `cross-spawn`, `js-yaml`, `brace-expansion`, `minimatch`, `@humanfs/node`, `postcss`, `nanoid`, `source-map-js`), verificando via `npm audit` que restam 0 vulnerabilidades críticas e apenas os alertas de `react-router`, `vite`/`esbuild` e `zod`.

## 3. Atualizações major de baixo risco (`react-router-dom` v7 e `vite` v7)

- [x] 3.1 Atualizar `react-router-dom` em `frontend/` para `^7.18.7` e remover a prop `future` obsoleta de `<BrowserRouter>` em `frontend/src/main.tsx`, verificando com `cd frontend && npx tsc -b` que não há erros de tipo nas 15 importações de roteamento.
- [x] 3.2 Atualizar `vite` para `^7.3.8` e `@vitejs/plugin-react-swc` para `^4.3.3` em `frontend/`, verificando com `cd frontend && npm run build` que `tsc -b && vite build` conclui sem erros e emite todos os chunks esperados (`vendor-react`, `vendor-mui-core`, `vendor-mui-icons`, `vendor-mui-x`, `vendor-data`, `vendor-charts`, `vendor-animation`, `vendor-date`) em `frontend/dist/assets/`.

## 4. Verificação integrada de segurança, qualidade e runtime

- [x] 4.1 Executar `cd frontend && npm audit` e `cd frontend && npm audit --omit=dev`, confirmando 0 vulnerabilidades críticas, 0 vulnerabilidades em `devDependencies` e exatamente 1 alerta residual conhecido (`zod` v3, `GHSA-mrhx-c7xc-m3w5`).
- [x] 4.2 Executar `cd frontend && npm run build` e `cd frontend && npm run lint:check` após todas as alterações, confirmando saída com código 0 e `git status` restrito aos 5 arquivos esperados (`frontend/package.json`, `frontend/package-lock.json`, `frontend/vite.config.ts`, `frontend/src/main.tsx`, `frontend/src/features/reports/pages/InstallmentItemsReportPage.tsx`).
- [x] 4.3 Subir brevemente o preview/dev server (`cd frontend && npm run preview` ou `npm run dev`) e verificar que a página inicial/login da SPA carrega com HTTP 200 e sem erros de compilação ou runtime no console.
