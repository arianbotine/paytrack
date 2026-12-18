# Design

## Context

Veja `proposal.md` (seção *Why*) para o diagnóstico quantitativo extraído do log de deploy `dpl_EM2yE2bZBmKqD5Ba2VHHLKUzc1dM` no Vercel.

O pacote `frontend/` utiliza React 18, Vite 8.4.2 (Rolldown), `@vitejs/plugin-react-swc`, MUI v5, `@mui/x-date-pickers` v7, React Router v7 e TypeScript 6.0.3. No Vercel, o projeto `paytrack` aponta para `frontend/`, executa `npm install` seguido de `npm run build` (`tsc -b && vite build`) e persiste `node_modules` no build cache entre deploys.

Restrições observadas no código atual:
- `frontend/e2e/` não possui nenhum import de `frontend/src/` — toda comunicação com o frontend é feita via HTTP/Playwright.
- `frontend/tsconfig.json` tem `"include": ["src"]`, portanto não depende de tipos de `e2e/`.
- `frontend/eslint.config.js` faz lint de `e2e/**/*.ts` apenas por análise sintática/AST, sem exigir `@playwright/test` em `frontend/node_modules`.
- `VITE_API_URL` já existe configurada nas Environment Variables do projeto Vercel para `production`, `preview` e `development`.

## Goals / Non-Goals

**Goals:**
- Reduzir o tempo de `tsc -b` e `vite build` eliminando a transformação desnecessária de milhares de módulos de `@mui/icons-material` e habilitando compilação TypeScript incremental reaproveitada pelo cache do Vercel.
- Reduzir o bundle inicial e melhorar o cache de longo prazo no navegador (removendo o barrel import de `@mui/x-date-pickers` em `main.tsx`, corrigindo `vendor-react`, unificando datas em `date-fns` e configurando `Cache-Control: immutable` em `/assets/*`).
- Reduzir o tamanho e o tempo de geração do build cache do Vercel removendo dependências exclusivas de E2E de `frontend/package.json` sem violar a spec `frontend-e2e-runtime`.
- Eliminar os warnings de versão do Node.js e o campo legado `env` em `frontend/vercel.json`.

**Non-Goals:**
- Não alterar `backend/`, `bff-mobile/`, `mobile/` nem o schema Prisma.
- Não migrar MUI v5 para v6/v7 nem reescrever gráficos (`recharts`) ou animações (`framer-motion`).
- Não remover ou reduzir cobertura da suíte E2E existente.
- Não remover `tsc -b` do comando `npm run build` (mantém a barreira de tipagem no deploy).

## Decisions

### 1. Sub-pacote `frontend/e2e/package.json` em vez de `optionalDependencies` + `--omit=optional`
- **Decisão:** Mover `@playwright/test`, `@testcontainers/postgresql`, `pg` e `@types/pg` para `frontend/e2e/package.json` (com `frontend/e2e/package-lock.json` próprio). Os scripts `test:e2e*` em `frontend/package.json` passam a delegar para `npm --prefix e2e exec -- playwright test -c ../playwright.config.ts ...` (ou mover `playwright.config.ts` para `frontend/e2e/` e referenciá-lo). Adicionar `test:e2e:install` (`npm --prefix e2e ci`).
- **Alternativa descartada:** Usar `optionalDependencies` em `frontend/package.json` com `installCommand: "npm ci --omit=optional"` no Vercel. Foi descartada porque Vite 8 (Rolldown) e `@swc/core` dependem de `optionalDependencies` para baixar seus binários nativos de Linux (`@rolldown/binding-linux-x64-gnu`, `@swc/core-linux-x64-gnu`), o que quebraria o build no Vercel.
- **Alternativa descartada:** Mover `e2e/` inteiro para a raiz do monorepo. Descartada por exigir reescrever caminhos, convenções da spec `frontend-e2e-runtime` e `.gitignore` desnecessariamente.

### 2. Migração de barrel imports de `@mui/icons-material` + trava no ESLint
- **Decisão:** Converter os 48 arquivos que importam de `@mui/icons-material` para subpath imports (`import EditIcon from '@mui/icons-material/Edit'`), permitindo que o alias existente em `frontend/vite.config.ts` (`@mui/icons-material/<X>` → `@mui/icons-material/esm/<X>`) atue em 100% dos ícones. Adicionar regra `no-restricted-imports` em `frontend/eslint.config.js` proibindo import direto de `@mui/icons-material` e `@mui/x-date-pickers`.
- **Alternativa descartada:** Plugin Babel/SWC de transformação de imports (`@swc/plugin-transform-imports`). Requer compatibilidade estrita de versão WASM com `@swc/core` em cada atualização e não resolve o custo de typechecking no `tsc -b` (que lê `index.d.ts` do barrel).

### 3. Unificação de datas em `date-fns` via `AdapterDateFnsV3`
- **Decisão:** Substituir `AdapterDayjs` por `AdapterDateFnsV3` (`@mui/x-date-pickers/AdapterDateFnsV3`) com `ptBR` de `date-fns/locale/pt-BR` em `frontend/src/main.tsx`, atualizar os dois componentes que usam `Dayjs` (`EditPaymentDialog.tsx` e `AccountFilters.tsx`) para `Date` nativo + helpers de `date-fns` (`parseISO`, `format`, `isValid`), e remover `dayjs` de `frontend/package.json`.
- **Alternativa descartada:** Migrar `date-fns` (6 arquivos) para `dayjs`. Exigiria mais alterações de código de domínio financeiro (`installmentCalculator.ts`, `accountUtils.ts`, `installmentUtils.ts`) com maior risco de regressão em cálculos de parcelas.

### 4. Ajuste de `codeSplitting` para `vendor-react` no Rolldown (Vite 8)
- **Decisão:** Atualizar o regex do grupo `vendor-react` em `frontend/vite.config.ts` para incluir `react`, `react-dom`, `react-router`, `react-router-dom` e `scheduler`, e validar os tamanhos dos chunks gerados no output do `vite build`.
- **Motivo:** No React Router v7, `react-router-dom` é apenas um re-export fino (`0,19 kB`) sobre `react-router`; sem incluir `react-router` e `scheduler`, o grupo `vendor-react` ficava praticamente vazio.

### 5. `tsc -b` incremental com `.tsbuildinfo` dentro de `node_modules/.tmp/`
- **Decisão:** Adicionar `"incremental": true` e `"tsBuildInfoFile": "./node_modules/.tmp/tsconfig.tsbuildinfo"` em `frontend/tsconfig.json` (e remover qualquer `frontend/tsconfig.tsbuildinfo` órfão da raiz de `frontend/`).
- **Motivo:** O build cache do Vercel preserva `node_modules/` entre deploys. Colocar o `.tsbuildinfo` dentro de `node_modules/.tmp/` garante reaproveitamento automático entre builds no Vercel sem sujar o diretório versionado.

### 6. Alinhamento de Node.js `26.x` e limpeza de `frontend/vercel.json`
- **Decisão:** Alterar `engines.node` em `frontend/package.json` de `">=26.0.0"` para `"26.x"`, atualizar `nodeVersion` no projeto Vercel de `"24.x"` para `"26.x"`, adicionar `headers` de cache imutável para `/assets/(.*)` em `frontend/vercel.json` e remover o bloco legado `"env"` de `frontend/vercel.json`.

## Risks / Trade-offs

- **[Risco] Desenvolvedor ou CI executar `npm run test:e2e*` sem ter rodado `npm run test:e2e:install` antes** → Mitigação: incluir checagem clara nos scripts ou mensagem orientativa (e documentar `test:e2e:install` na documentação de comandos).
- **[Risco] Resolução de módulos em `frontend/playwright.config.ts` ao mover deps para `frontend/e2e/node_modules`** → Mitigação: mover `playwright.config.ts` para `frontend/e2e/playwright.config.ts` (ou executar via `--prefix e2e` com `NODE_PATH`) e validar `npm run test:e2e:mocked` localmente antes de concluir a implementação.
- **[Risco] Comportamento de fuso horário ou parsing ao trocar `dayjs(nextDueMonth + '-01')` por `date-fns` em `AccountFilters.tsx` e `EditPaymentDialog.tsx`** → Mitigação: usar `parse(nextDueMonth, 'yyyy-MM', new Date())` / `parseISO` de forma explícita e validar formatação `pt-BR` e payloads enviados à API nos fluxos de filtro e edição de pagamento.
- **[Risco] Remoção de `env.VITE_API_URL` de `frontend/vercel.json` caso o valor na Environment Variable do Vercel esteja diferente da URL esperada** → Mitigação: verificar explicitamente o valor/target de `VITE_API_URL` no projeto Vercel antes de remover o campo do `vercel.json`.

## Migration Plan

1. Aplicar as otimizações de código e build em `frontend/` (imports, `date-fns`, `vite.config.ts`, `tsconfig.json`, `eslint.config.js`, `vercel.json`, `engines.node`).
2. Isolar dependências E2E em `frontend/e2e/package.json` e validar `npm run build`, `npm run lint:check` e `npm run test:e2e:mocked`.
3. Alinhar `nodeVersion` do projeto `paytrack` no Vercel para `26.x` (via MCP `update_project` ou painel) e confirmar `VITE_API_URL` nas Environment Variables.
4. Após o deploy no Vercel, comparar o novo log de build com o baseline (`dpl_EM2yE2bZBmKqD5Ba2VHHLKUzc1dM`: 13.644 módulos, 17,3 s de `tsc`, 521 kB de `vendor-mui-x`, 74,79 MB / 36 s de cache, 6 warnings).
5. **Rollback:** todas as mudanças são reversíveis via `git revert` e restauração da configuração `nodeVersion` no Vercel sem impacto em dados ou banco.
