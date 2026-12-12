# Proposal

## Why

O pacote `frontend/` acumula atualmente **25 vulnerabilidades no `npm audit`** (2 críticas, 12 altas e 11 moderadas), sendo 9 delas em dependências de produção (`--omit=dev`) e 16 em `devDependencies`. Além disso, a auditoria revelou **5 dependências de produção não importadas em nenhum arquivo de `frontend/src/`** — incluindo `better-auth`, responsável isoladamente pela única vulnerabilidade crítica de produção, por `kysely` (alta) e por uma cópia aninhada vulnerável de `zod`, além de ~35 MB de pacotes mortos em `node_modules` e entradas obsoletas em `vite.config.ts`.

Endereçar agora a limpeza de dependências mortas, os patches sem breaking (`npm audit fix`) e as atualizações major de baixo risco (`react-router-dom` v7 e `vite` v7) elimina 100% das vulnerabilidades críticas e de desenvolvimento e reduz o `npm audit` de 25 para 1 alerta residual (`zod` v3), sem alterar nenhuma funcionalidade ou contrato da aplicação.

## What Changes

- **Remoção de dependências mortas e redundantes em `frontend/package.json`**:
  - Remover de `dependencies`: `better-auth`, `@mui/x-data-grid`, `@mui/x-date-pickers-pro`, `@date-io/date-fns` e `sonner` (0 imports em `frontend/src/`).
  - Remover de `devDependencies`: `@types/uuid` (redundante porque `uuid@13.0.2` já inclui tipos nativos em `./dist/index.d.ts`).
- **Higiene de configuração e scripts do frontend**:
  - Remover `'better-auth'` (em `vendor-data`) e `'@mui/x-data-grid'` (em `vendor-mui-x`) de `build.rollupOptions.output.manualChunks` em `frontend/vite.config.ts`.
  - Alinhar `eslint-plugin-react-hooks` em `frontend/package.json` de `^5.1.0-rc.0` para `^5.2.0` (versão estável já resolvida no lockfile).
  - Adicionar script `"lint:check": "eslint ."` em `frontend/package.json` para checagem somente leitura sem autofix.
- **Correções de vulnerabilidades sem breaking change (`npm audit fix`)**:
  - Atualizar `axios` (`1.16.0` -> `^1.22.0`), `typescript-eslint` (`8.57.1` -> `^8.75.0`) e dependências transitivas vulneráveis (`follow-redirects`, `form-data`, `cross-spawn`, `js-yaml`, `brace-expansion`, `minimatch`, `@humanfs/node`, `postcss`, `nanoid`, `source-map-js`).
- **Atualizações major de baixo risco (sem quebra funcional)**:
  - Atualizar `react-router-dom` de `^6.26.1` (`6.30.3`) para `^7.18.7`, removendo a prop `future` já obsoleta em `frontend/src/main.tsx` (`v7_startTransition` e `v7_relativeSplatPath` já estavam habilitados e tornam-se padrão na v7).
  - Atualizar `vite` de `^5.4.1` (`5.4.21`) para `^7.3.8` e `@vitejs/plugin-react-swc` de `^3.5.0` (`3.11.0`) para `^4.3.3` (mantendo Rollup 4 e esbuild `>=0.27`, compatíveis com `vite.config.ts` e Node `>=22.12`).
- **Não-objetivos (fora de escopo nesta mudança)**:
  - Migração de `zod` v3 (`3.25.76`) para v4 (`>=4.6.6`), que exigiria atualizar `@hookform/resolvers` v3 -> v7, reescrever opções de erro em `batchValidation.ts` e revisar tipagem de `z.coerce.number()` em 6 formulários; o risco prático do alerta residual (`GHSA-mrhx-c7xc-m3w5`) em uma SPA cliente é baixo e será tratado em mudança dedicada se necessário.
  - Consolidação de `date-fns` e `dayjs` em uma única biblioteca de datas.
  - Migração para `vite` v8 (Rolldown/LightningCSS) ou substituição de `uuid` por `crypto.randomUUID()`.

## Capabilities

### New Capabilities

Nenhuma — esta mudança trata exclusivamente de segurança de dependências, limpeza de pacotes não utilizados e atualização de tooling do frontend, sem introduzir novos comportamentos observáveis. (`skip_specs: true` configurado em `.openspec.yaml`.)

### Modified Capabilities

Nenhuma — nenhum requisito funcional ou especificação existente sofre alteração de comportamento.

## Impact

- **Arquivos modificados**:
  - `frontend/package.json`
  - `frontend/package-lock.json`
  - `frontend/vite.config.ts`
  - `frontend/src/main.tsx` (remoção da prop `future` de `BrowserRouter`)
  - `frontend/src/features/reports/pages/InstallmentItemsReportPage.tsx` (correção de formatação `prettier/prettier` pré-existente detectada por `lint:check`)
- **Segurança (`npm audit`)**: redução de **25 vulnerabilidades (2 critical, 12 high, 11 moderate)** para **1 alerta residual de produção (`zod` v3, high)** — **0 críticas** e **0 vulnerabilidades em `devDependencies`**.
- **Dependências e build**: remoção de ~35 MB+ em `node_modules`, chunks de produção preservados sem entradas mortas, compatível com o contrato de deploy na Vercel (`frontend/vercel.json`) e com o requisito atual de `engines.node >=22.0.0`.
- **APIs, banco de dados e outros pacotes do monorepo**: nenhum impacto em `backend/`, `bff-mobile/`, `mobile/` ou schema Prisma.
