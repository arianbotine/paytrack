# Proposal

## Why

Os filtros das telas de Contas a Pagar, Contas a Receber, Pagamentos e Relatórios evoluíram em padrões divergentes (`CollapsibleFilterPanel`, `ReportFilters` e layouts próprios nos demais relatórios), gerando atrito operacional no uso diário: quando recolhidos escondem quais filtros estão ativos, exigem até 3 níveis de interação para critérios comuns (como tags de parcelas e atalhos de período), contêm inconsistências de comportamento (remoção de chips recolhidos que não atualiza o relatório, `<input type="date">` vs `DatePicker`, cálculo de data local em UTC) e falhas de acessibilidade no cabeçalho expansível. Otimizar e unificar essa experiência agora reduz cliques, melhora a previsibilidade e cria uma base composicional limpa para futuros filtros sem adicionar novos critérios neste momento.

## What Changes

- Introduzir uma camada compartilhada de componentes de filtro (`FilterPanel`, `FilterChipGroup`, `FilterEntityField`, `FilterDateRangeField`, `FilterToggleChip` e hook `useStagedFilters`) em `frontend/src/shared/components/filters/`, mantendo a composição de filtros individual em cada tela.
- Exibir sempre os chips de filtros ativos com seus nomes reais fora da área recolhível (`Collapse`), com remoção individual em 1 clique e ação de limpar tudo.
- Suportar dois modos de aplicação explícitos no `FilterPanel`:
  - **Imediato (`instant`)** para Contas a Pagar, Contas a Receber e Pagamentos, preservando resposta rápida nas listagens operacionais.
  - **Em lote (`staged`)** para os Relatórios, mantendo o botão `"Aplicar Filtros"` (sem animação pulsante), adicionando feedback de alterações pendentes e botão `"Descartar"`, e garantindo que remover um chip já aplicado reflita imediatamente no relatório.
- Refatorar `AccountFilters` (Contas a Pagar e Contas a Receber) para promover `Tags de Parcelas` do accordion aninhado para o mesmo nível dos demais filtros, transformar `"Apenas contas com parcelas vencidas"` em controle compacto de acesso rápido, sincronizar filtros aplicados na URL (`useSearchParams`) preservando deep-links existentes e corrigir o cálculo local de data de ontem (`getYesterdayDate`).
- Refatorar `PaymentFilters` (Pagamentos) para exibir resumo de chips ativos, corrigir o estado `"Todos"` no `ToggleButtonGroup` (`""` vs `null`), padronizar datas com `@mui/x-date-pickers` e sincronizar filtros na URL.
- Refatorar `ReportFilters` (`PaymentsReportPage`) e alinhar os demais relatórios (`PendingAccountsReportPage`, `AccountRankingReportPage`, `InstallmentItemsReportPage`) ao mesmo padrão visual, com atalhos de período acessíveis no 1º nível, remoção do emoji `📅` e eliminação de duplicação de `Autocomplete`.
- Adequar todos os painéis de filtro às práticas WCAG 2.1 AA (cabeçalho acessível por teclado com `aria-expanded`/`aria-controls`, `Esc` para recolher, remoção de animações `scale` desnecessárias em superfície operacional).
- **Fora de escopo:** criação de novos filtros de negócio (como busca textual ou views salvas) e alterações na API backend.

## Capabilities

### New Capabilities

- `web-financial-filters`: Padronização da arquitetura composicional, comportamento (imediato nas listagens e em lote nos relatórios), visibilidade de filtros ativos, sincronização via URL e acessibilidade dos filtros nas telas financeiras web.

### Modified Capabilities

<!-- Nenhuma spec existente tem requisitos alterados por esta mudança. -->

## Impact

- **Frontend compartilhado:** novos componentes em `frontend/src/shared/components/filters/`; substituição ou evolução de `CollapsibleFilterPanel.tsx` e refatoração de `AccountFilters.tsx`.
- **Módulos de domínio (frontend):** `frontend/src/features/payables/` (`PayablesPage.tsx`, `PayableFilters.tsx`), `frontend/src/features/receivables/` (`ReceivablesPage.tsx`, `ReceivableFilters.tsx`), `frontend/src/features/payments/` (`PaymentsPage.tsx`, `PaymentFilters.tsx`) e `frontend/src/features/reports/` (`ReportFilters.tsx`, `PaymentsReportPage.tsx`, `PendingAccountsReportPage.tsx`, `AccountRankingReportPage.tsx`, `InstallmentItemsReportPage.tsx`).
- **Testes E2E:** revisão/atualização de seletores e cenários em `frontend/e2e/specs/` (`reports.spec.ts`, `payables.spec.ts`, `receivables.spec.ts`, `payments.spec.ts`) para refletir os novos controles acessíveis e comportamentos de chip/URL.
- **Backend / Banco de dados:** sem alterações de endpoints, DTOs ou schema Prisma.
