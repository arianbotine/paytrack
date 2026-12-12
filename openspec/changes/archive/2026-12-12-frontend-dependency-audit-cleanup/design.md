# Design

## Context

Veja `proposal.md` para a motivação completa e o inventário do `npm audit`.

O pacote `frontend/` é uma SPA React 18 + TypeScript 5.9 empacotada com Vite (`tsc -b && vite build`) e publicada na Vercel (`frontend/vercel.json`, output `dist/`). O ambiente do projeto exige `node >= 22.0.0` e `npm >= 11.0.0`.

No diagnóstico atual:
- O `vite.config.ts` define `build.rollupOptions.output.manualChunks` no formato de objeto estático (Rollup 4).
- O roteamento em `frontend/src/main.tsx` e `frontend/src/App.tsx` usa exclusivamente APIs declarativas (`BrowserRouter`, `Routes`, `Route`, `Navigate`, `Outlet`, `useNavigate`, `useLocation`, `useSearchParams`) e já habilita `future={{ v7_startTransition: true, v7_relativeSplatPath: true }}`.
- O fluxo OAuth com Google em `GoogleCallbackPage.tsx` apenas troca a sessão via `api.post('/auth/google/token', body)` — o cliente `better-auth` nunca é importado no frontend.

## Goals / Non-Goals

**Goals:**
- Executar a remoção de dependências mortas, patches transitivos e majors de baixo risco em uma sequência determinística que preserve 100% do comportamento de runtime e do contrato de build/deploy.
- Garantir compatibilidade de `manualChunks` e do pipeline SWC/TypeScript após a atualização do Vite.
- Validar com critérios objetivos (build, lint somente leitura, `npm audit` e inspeção dos chunks gerados em `dist/assets`).

**Non-Goals:**
- Refatoração de formulários ou schemas Zod (migração `zod` v3 → v4 fica fora desta mudança).
- Alteração de arquitetura de chunks ou substituição do bundler Rollup por Rolldown.
- Mudanças de código em componentes de UI, stores, interceptors ou rotas além da remoção da prop `future` obsoleta em `main.tsx`.

## Decisions

### 1. Remover dependências mortas antes de rodar `npm audit fix`
- **Escolha**: Desinstalar primeiro `better-auth`, `@mui/x-data-grid`, `@mui/x-date-pickers-pro`, `@date-io/date-fns`, `sonner` e `@types/uuid` e limpar `vite.config.ts`, para só então resolver/atualizar o restante do lockfile.
- **Motivo**: `better-auth` traz consigo `kysely`, `@better-auth/*` e uma cópia aninhada de `zod@4.3.6`. Removê-lo primeiro evita atualizar dezenas de subpacotes que seriam descartados logo em seguida e mantém o diff do `package-lock.json` mínimo e limpo.
- **Alternativa considerada**: Rodar `npm audit fix` mantendo `better-auth` em `1.7.30`. Rejeitada porque o pacote não é importado em nenhum arquivo de `src/` e amplia desnecessariamente a superfície de supply-chain (~20 MB).

### 2. Atualizar `vite` para v7 (`^7.3.8`) em vez de v8 (`8.4.2`)
- **Escolha**: Atualizar `vite` de `5.4.21` para `^7.3.8` acompanhado de `@vitejs/plugin-react-swc` `^4.3.3` (que declara `peerDependencies.vite: "^4 || ^5 || ^6 || ^7 || ^8"`).
- **Motivo**:
  - Todas as vulnerabilidades de `vite` (`<=6.4.3`) e `esbuild` (`<=0.24.2`) são eliminadas no Vite 7 (`esbuild ^0.27.0 || ^0.28.0`, `postcss ^8.5.6`).
  - O Vite 7 mantém **Rollup 4** como bundler de produção, preservando `build.rollupOptions.output.manualChunks` sem reescrever a configuração de chunking.
  - O requisito de engine do Vite 7 (`node ^20.19.0 || >=22.12.0`) é compatível com o ambiente Node 22 do repositório.
- **Alternativa considerada**: Pular direto para `vite@8.4.2`. Rejeitada nesta rodada porque o Vite 8 substitui Rollup/esbuild por Rolldown/LightningCSS, introduzindo risco desnecessário na configuração de `manualChunks` e na compilação de CSS.

### 3. Atualizar `react-router-dom` para v7 (`^7.18.7`) mantendo o pacote `react-router-dom`
- **Escolha**: Atualizar `react-router-dom` de `^6.26.1` (`6.30.3`) para `^7.18.7` (que depende de `react-router@7.18.7`) e remover a prop `future` em `frontend/src/main.tsx`.
- **Motivo**:
  - Permanecer na linha `6.30.6` ainda deixa 4 vulnerabilidades abertas em `react-router` (incluindo 1 High ReDoS com faixa `>=6.0.0 <7.18.3`).
  - Manter o import via `react-router-dom` (em vez de reescrever 15 arquivos para importar de `react-router`) entrega 100% da correção de segurança com toque mínimo em código.
  - `main.tsx` já operava com `v7_startTransition: true` e `v7_relativeSplatPath: true`; em v7 esses comportamentos são nativos e a prop `future` deixa de ser necessária.
- **Alternativa considerada**: Permanecer em `react-router-dom@6.30.6` ou migrar todos os imports para `react-router`. A primeira não zera as CVEs High de produção; a segunda gera churn desnecessário em 15 arquivos sem ganho técnico.

### 4. Aceitar explicitamente o alerta residual de `zod` v3 (`GHSA-mrhx-c7xc-m3w5`)
- **Escolha**: Manter `zod@3.25.76` e `@hookform/resolvers@3.10.0` intactos nesta mudança.
- **Motivo**: A correção existe apenas em `zod >=4.6.6`, que exige migração major de `@hookform/resolvers` (`3.10.0` → `^7.x`), adaptação das opções `required_error`/`invalid_type_error` e `z.ZodIssue` em `src/features/batch-import/utils/batchValidation.ts` e revisão de tipagem de `z.coerce.number()` em 6 arquivos de formulário. Como `zod` roda exclusivamente no browser validando inputs do próprio usuário autenticado, o vetor de DoS de memória com coleções gigantes tem risco prático muito baixo nesta camada.
- **Alternativa considerada**: Migrar `zod` v4 junto. Rejeitada para preservar a garantia de impacto zero nas validações de formulário financeiras.

### 5. Adicionar script `lint:check` sem alterar o comportamento de `lint`
- **Escolha**: Manter `"lint": "eslint . --fix"` (para não surpreender quem já o usa) e adicionar `"lint:check": "eslint ."`.
- **Motivo**: Permite validações somente leitura no fluxo de revisão/CI sem risco de reescrever arquivos durante verificações.

## Risks / Trade-offs

- **[Incompatibilidade de tipo na prop `future` do `BrowserRouter` em `react-router-dom@7`]** → Remover `future={{ v7_startTransition: true, v7_relativeSplatPath: true }}` em `frontend/src/main.tsx` e validar via `npm run build` (`tsc -b && vite build`).
- **[Aviso ou erro de Rollup/Vite 7 em `manualChunks` após remover `better-auth` e `@mui/x-data-grid`]** → Atualizar `frontend/vite.config.ts` antes do build e inspecionar os chunks gerados em `frontend/dist/assets/` confirmando que todos os `vendor-*` continuam sendo emitidos sem warnings de módulos ausentes.
- **[Diferenças de versão mínima do Node no Vercel ou ambiente local com Vite 7]** → Confirmar que o runtime de build usa Node `>=22.12.0` (já coberto por `engines.node >=22.0.0`, localmente `v22.13.1`); caso o projeto Vercel esteja em Node 20 `<20.19`, alinhar para Node 22 nas configurações de projeto.
- **[Alerta residual `zod` High no `npm audit`]** → Documentado explicitamente no `proposal.md` e no `design.md` como débito consciente para uma mudança futura isolada (`zod` v4 + `@hookform/resolvers` v7) caso algum gate de CI passe a exigir zero vulnerabilidades absolutas.
- **[Novas regras ou avisos de `typescript-eslint` `8.57 -> 8.75`]** → Executar `npm run lint:check` ao final e confirmar que nenhuma nova regra gera erro nos arquivos existentes; se surgir erro apenas de lint por regra nova sem relação funcional, avaliar caso a caso antes de aplicar autofix.

## Migration Plan

1. Aplicar as remoções de dependências mortas e atualizações em `frontend/package.json` / `frontend/package-lock.json` via npm (sem `--force` no `npm audit fix`).
2. Limpar `frontend/vite.config.ts` e remover a prop `future` em `frontend/src/main.tsx`.
3. Validar localmente:
   - `cd frontend && npm run build` (verifica TypeScript strict + empacotamento Vite 7 / Rollup 4)
   - `cd frontend && npm run lint:check` (verifica ESLint sem modificar arquivos)
   - `cd frontend && npm audit` e `npm audit --omit=dev` (confirma 0 críticas, 0 em dev e apenas `zod` v3 residual)
   - Smoke test de inicialização do dev server (`vite`) ou `vite preview` para confirmar carregamento da SPA e roteamento básico.
4. **Rollback**: Como a mudança toca apenas 5 arquivos versionados em `frontend/` (sem migrações de banco nem alterações de API), o rollback completo é um `git revert` seguido de `npm ci`.
