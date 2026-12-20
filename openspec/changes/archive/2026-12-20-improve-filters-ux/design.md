# Design

## Context

Veja `proposal.md` para motivação e escopo. Hoje o frontend (`frontend/src/`) possui:
- `CollapsibleFilterPanel.tsx` usado por `AccountFilters.tsx` (Contas a Pagar e Contas a Receber) e `PaymentFilters.tsx` (Pagamentos), com aplicação imediata via `useState` nas páginas.
- `ReportFilters.tsx` (823 linhas) usado apenas em `PaymentsReportPage.tsx`, com estado local + botão `"Aplicar Filtros"`.
- Três layouts ad-hoc nos demais relatórios (`PendingAccountsReportPage.tsx`, `AccountRankingReportPage.tsx` e `InstallmentItemsReportPage.tsx`).

O projeto usa React 18, MUI v5 (`@mui/material`), `@mui/x-date-pickers` v7, `date-fns` v3 (`ptBR`), React Router v7 (`useSearchParams`), TanStack Query v5 e `framer-motion`. O tema em `frontend/src/lib/theme.ts` já expõe variantes semânticas `lighter` (`primary.lighter`, `error.lighter`, etc.) para light e dark mode.

## Goals / Non-Goals

**Goals:**
- Estabelecer uma arquitetura composicional em `frontend/src/shared/components/filters/` onde o visual, a acessibilidade e a gestão de chips ativos são compartilhados, mas cada tela declara apenas seus próprios filtros.
- Suportar explicitamente `mode="instant"` (Pagar, Receber, Pagamentos) e `mode="staged"` (Relatórios) com um contrato uniforme para remoção imediata de chips já aplicados.
- Eliminar duplicação de código (especialmente os 4 `Autocomplete` de `ReportFilters.tsx`) e inconsistências técnicas (`<input type="date">` vs `DatePicker`, `toISOString()` em data local, `""` vs `null` em `ToggleButtonGroup`, `<Box onClick>` sem semântica de botão).
- Preparar o terreno para futuros filtros (busca, presets salvos) sem introduzir novos critérios agora.

**Non-Goals:**
- Alterar endpoints, parâmetros de query ou contratos do `backend/`.
- Criar novos filtros de negócio ou views salvas nesta iteração.
- Alterar o aplicativo `mobile/` ou `bff-mobile/`.

## Decisions

### 1. Arquitetura composicional em `frontend/src/shared/components/filters/`
Em vez de criar um componente monolítico configurável por JSON/flags para todas as 7 telas, criaremos um conjunto enxuto de blocos reutilizáveis:
- `FilterPanel`: shell com `<Paper variant="outlined">`, cabeçalho acessível (`ButtonBase` / `<button type="button">` com `aria-expanded` e `aria-controls`), slot opcional de controles rápidos sempre visíveis (`primaryContent` — usado por Relatórios para período/agrupamento e por Contas para o chip rápido `Vencidas`), barra de chips ativos (`activeChips: ActiveFilterChip[]`) sempre renderizada **fora** do `<Collapse>`, e ações de cabeçalho (`Limpar tudo`, e no modo `staged`: contador de pendências, `Descartar` e `Aplicar Filtros`).
- `FilterChipGroup`: grupo acessível de chips (single ou multi-seleção) com suporte opcional à opção `"Todos"` sem `whileHover scale`.
- `FilterEntityField`: wrapper sobre MUI `Autocomplete` (single ou multi) suportando indicador de cor opcional (bolinha para categorias/tags), `limitTags`, `isOptionEqualToValue` e `noOptionsText` em português. Substitui os 4 blocos duplicados de `ReportFilters.tsx` e padroniza `AccountFilters`/`PaymentFilters`/`InstallmentItemsReportPage`.
- `FilterDateRangeField`: par de `DatePicker` (`@mui/x-date-pickers`, `format="dd/MM/yyyy"`) + validação de intervalo + barra opcional de atalhos de período compactos (chips/toggle buttons) em uma única faixa horizontal com `overflowX: auto` em telas estreitas.
- `FilterToggleChip`: chip/toggle compacto para filtros booleanos de acesso rápido (substitui o card inteiro de `"Apenas contas com parcelas vencidas"`).
- `useStagedFilters<T>`: hook leve que encapsula `draft`, `hasPendingChanges`, `pendingCount`, `updateDraft`, `apply`, `discard` e `applyImmediate` (usado ao remover um chip já aplicado).

**Alternativa considerada:** Evoluir `CollapsibleFilterPanel` mantendo `ReportFilters` separado. Descartada porque perpetuaria duas gramáticas visuais e duplicação nos 4 relatórios.

### 2. Semântica do modo `staged` nos Relatórios
Nos relatórios, alterações nos campos do formulário atualizam apenas `draft`, mantendo o botão `"Aplicar Filtros"` habilitado apenas quando `hasPendingChanges === true` (e válido, ex.: sem `invalidDateRange` e com ao menos 1 tag/categoria em `InstallmentItemsReportPage`).
- Remover um chip na barra de filtros **já aplicados** chama `applyImmediate` (atualiza simultaneamente `draft` e `applied`), corrigindo o bug atual de `ReportFilters` onde clicar no `X` não surtia efeito.
- Para relatórios sem filtros colapsáveis (`PendingAccountsReportPage`, `AccountRankingReportPage` e `InstallmentItemsReportPage`), `FilterPanel` aceita `collapsible={false}` (renderizando o mesmo container, cabeçalho discreto, ações `Descartar`/`Aplicar Filtros` e barra de chips ativos quando aplicável).
- O botão `"Aplicar Filtros"` não usa `@keyframes pulse`; o feedback vem de `variant="contained"`, rótulo com contagem quando há pendências (ex.: `Aplicar filtros (2)`) e botão secundário `Descartar`.

**Alternativa considerada:** Auto-apply com debounce nos relatórios. Descartada conforme decisão do produto para evitar queries analíticas intermediárias enquanto o usuário monta múltiplos critérios.

### 3. Sincronização de URL nas listagens operacionais (`useSearchParams`)
Criar um helper puro `frontend/src/shared/utils/filterSearchParams.ts` para serializar e ler filtros de `PayablesPage`, `ReceivablesPage` e `PaymentsPage` via `useSearchParams` (usando `replace: true` para não poluir o histórico do botão Voltar a cada clique de filtro):
- Parâmetros previstos: `status`, `vendorId`/`customerId`, `categoryId`, `tagIds`, `installmentTagIds`, `overdue=1`, `nextDueMonth`, `type`, `method`, `dateFrom`, `dateTo`.
- Preservar parâmetros de foco existentes (`accountId`, `installmentId`) ao atualizar filtros, garantindo compatibilidade total com os deep-links de notificações (`due-notifications-center.spec.ts`).
- Ao trocar de organização, o fluxo já existente de limpeza/navegação continua válido; caso um ID da URL não exista na lista carregada da nova organização, o chip exibe fallback seguro ou é ignorado na seleção visual sem quebrar a tela.

### 4. Datas locais e correção de bugs pontuais
- Substituir `getYesterdayDate()` em `PayablesPage.tsx` e `ReceivablesPage.tsx` por utilitário usando `format(subDays(new Date(), 1), 'yyyy-MM-dd')` (`date-fns`), garantindo cálculo no fuso local.
- Em `PaymentFilters.tsx`, normalizar `typeFilter` para `'ALL' | 'payable' | 'receivable'` na UI (convertendo `'ALL' -> null` na query `usePayments`), evitando o estado vazio do `ToggleButtonGroup` exclusivo ao clicar no item já ativo.
- Manter `CollapsibleFilterPanel.tsx` como re-export fino ou removê-lo após migrar todos os consumidores (`AccountFilters` e `PaymentFilters` são os únicos 2 usos no repositório).

### 5. Acessibilidade e interações de teclado
- Cabeçalho do `FilterPanel` renderizado com `<ButtonBase component="button" type="button">` (ou estrutura com botão dedicado separado dos botões de ação no header para evitar `<button>` dentro de `<button>`), com `aria-expanded={expanded}` e `aria-controls={contentId}`.
- Handler `onKeyDown` no container do painel: `Escape` recolhe quando expandido e nenhum popup/listbox (`role="listbox"` / `role="dialog"`) estiver aberto.
- Todos os botões de ícone (`Limpar`, `Atualizar`, `Expandir/Recolher`) com `aria-label` descritivo em português.

## Risks / Trade-offs

- **[Quebra de testes E2E existentes por mudança de seletores/estrutura]** → Inspecionar e atualizar os seletores em `frontend/e2e/specs/` (`reports.spec.ts`, `payables.spec.ts`, `receivables.spec.ts`, `payments.spec.ts`) como parte da mesma mudança e executar a suíte mocked antes de concluir.
- **[Conflito entre `useSearchParams` e deep-links de foco (`accountId`/`installmentId`)]** → Manter os parâmetros de foco intocados ao serializar filtros e cobrir o cenário explicitamente em teste.
- **[Mudança de `PendingAccountsReportPage` e `AccountRankingReportPage` de auto-apply para `staged`]** → Garantir que o estado inicial já carregue automaticamente com os defaults (sem exigir clique inicial em "Aplicar"), ativando `"Aplicar Filtros"` somente após o usuário alterar critérios.
- **[Contraste de chips coloridos de tags]** → Usar estilo consistente (fundo suave com `alpha(color, 0.14)` + borda e indicador circular ou cálculo de contraste seguro) para atender WCAG 2.1 AA tanto em light quanto em dark mode.

## Migration Plan

1. Construir a camada compartilhada (`filters/` + `useStagedFilters` + `filterSearchParams`) sem quebrar os componentes atuais.
2. Migrar `AccountFilters` + `PayablesPage` + `ReceivablesPage`.
3. Migrar `PaymentFilters` + `PaymentsPage`.
4. Migrar `ReportFilters` (`PaymentsReportPage`) e alinhar `PendingAccountsReportPage`, `AccountRankingReportPage` e `InstallmentItemsReportPage`.
5. Remover código morto (`CollapsibleFilterPanel.tsx` se sem uso), validar `npm run build`, `npm run lint:check` e atualizar/executar testes E2E.
