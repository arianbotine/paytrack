# Tasks

## 1. Camada Compartilhada de Filtros (`shared/components/filters/` e hooks)

- [x] 1.1 Criar `frontend/src/shared/hooks/useStagedFilters.ts` gerenciando `draft`, `hasPendingChanges`, `pendingCount`, `updateDraft`, `apply`, `discard` e `applyImmediate`, verificando compilação com `cd frontend && npm run build`.
- [x] 1.2 Criar `frontend/src/shared/utils/filterSearchParams.ts` para serializar/desserializar filtros de listagens operacionais preservando parâmetros de foco (`accountId`, `installmentId`) e calcular a data local de ontem via `date-fns` (`format(subDays(new Date(), 1), 'yyyy-MM-dd')`), verificando tipagem com `cd frontend && npm run build`.
- [x] 1.3 Criar `FilterPanel.tsx` em `frontend/src/shared/components/filters/` com cabeçalho acessível por teclado (`ButtonBase`/`button` separado das ações, `aria-expanded`, `aria-controls`, fechamento por `Escape`), slot `primaryContent`, barra de chips ativos (`activeChips`) sempre renderizada fora do `<Collapse>`, suporte a `collapsible={false}` e suporte aos modos `instant` e `staged` (botões `"Descartar"` e `"Aplicar Filtros"` com contagem de pendências e sem animação pulsante), verificando build e lint (`cd frontend && npm run lint:check`).
- [x] 1.4 Criar os primitivos reutilizáveis em `frontend/src/shared/components/filters/` (`FilterChipGroup.tsx`, `FilterEntityField.tsx`, `FilterDateRangeField.tsx`, `FilterToggleChip.tsx` e `index.ts`) com suporte a contraste WCAG 2.1 AA para chips coloridos, sem `whileHover scale` e com datas em `@mui/x-date-pickers` (`pt-BR`), verificando `cd frontend && npm run build && npm run lint:check`.

## 2. Contas a Pagar e Contas a Receber (`AccountFilters`)

- [x] 2.1 Refatorar `frontend/src/shared/components/AccountFilters.tsx` para compor `FilterPanel` (`mode="instant"`), `FilterToggleChip` ("Apenas vencidas" acessível diretamente), `FilterChipGroup` (status), `FilterEntityField` (credor/devedor, categoria, tags da conta e tags de parcelas promovidas ao 2º nível sem accordion aninhado) e chips ativos com nomes reais fora do `<Collapse>`, verificando renderização e build (`cd frontend && npm run build`).
- [x] 2.2 Atualizar `frontend/src/features/payables/pages/PayablesPage.tsx` e `frontend/src/features/receivables/pages/ReceivablesPage.tsx` para sincronizar filtros aplicados via `filterSearchParams.ts` (`useSearchParams` com `replace: true`), manter compatibilidade com deep-links de foco (`vendorId`, `customerId`, `accountId`, `installmentId`) e usar a função de data local de ontem no filtro de vencidas, verificando `cd frontend && npm run build` e os cenários de notificações/deep-link em `frontend/e2e/specs/mocked/due-notifications-center.spec.ts`.

## 3. Pagamentos (`PaymentFilters`)

- [x] 3.1 Refatorar `frontend/src/features/payments/components/PaymentFilters.tsx` para compor `FilterPanel` (`mode="instant"`), corrigir o seletor de tipo (`'ALL' | 'payable' | 'receivable'` sem estado vazio), usar `FilterChipGroup` (métodos), `FilterEntityField` (credor/devedor), `FilterDateRangeField` (substituindo `<input type="date">`) e exibir chips ativos com nomes reais fora do `<Collapse>`, verificando `cd frontend && npm run build`.
- [x] 3.2 Atualizar `frontend/src/features/payments/pages/PaymentsPage.tsx` para normalizar `'ALL' -> null` na query `usePayments` e sincronizar filtros aplicados na URL via `filterSearchParams.ts`, verificando `cd frontend && npm run build && npm run lint:check`.

## 4. Relatórios (`ReportFilters` e demais páginas de relatório)

- [x] 4.1 Refatorar `frontend/src/features/reports/components/ReportFilters.tsx` (`PaymentsReportPage`) usando `FilterPanel` (`mode="staged"`), `useStagedFilters`, `FilterDateRangeField` com atalhos de período compactos no 1º nível (removendo emoji `📅` e os 7 botões empilhados), `FilterEntityField` para categorias/tags/fornecedores/clientes (eliminando blocos duplicados), chips ativos com nomes reais fora do `<Collapse>` e remoção imediata ao clicar no `X` do chip aplicado, verificando `cd frontend && npm run build`.
- [x] 4.2 Alinhar `frontend/src/features/reports/pages/PendingAccountsReportPage.tsx` ao `FilterPanel` (`mode="staged"`, `collapsible={false}`) e `FilterDateRangeField` com presets rápidos no 1º nível e validação de intervalo inválido, mantendo carregamento inicial automático dos defaults, verificando `cd frontend && npm run build`.
- [x] 4.3 Alinhar `frontend/src/features/reports/pages/AccountRankingReportPage.tsx` e `frontend/src/features/reports/pages/InstallmentItemsReportPage.tsx` ao `FilterPanel` (`mode="staged"`, `collapsible={false}`) e `FilterEntityField` (em Itens por Tag/Categoria, preservando a obrigatoriedade de ao menos 1 tag ou categoria para habilitar `"Aplicar Filtros"`), verificando `cd frontend && npm run build`.
- [x] 4.4 Atualizar e executar os testes E2E mocked de relatórios (`frontend/e2e/specs/mocked/reports.spec.ts`) cobrindo composição em lote, `"Descartar"`, remoção imediata via `X` do chip recolhido e atalhos de período.

## 5. Limpeza e Verificação Final Integrada

- [x] 5.1 Remover `frontend/src/shared/components/CollapsibleFilterPanel.tsx` (ou código morto equivalente sem referências restantes) após confirmar via busca que nenhum arquivo o importa, verificando `cd frontend && npm run build && npm run lint:check`.
- [ ] 5.2 Executar a suíte E2E mocked do frontend (`cd frontend && npm run test:e2e:mocked`) e validar ausência de regressões nos fluxos de filtros, acessibilidade por teclado e deep-links. *(Pendente: `reports.spec.ts` e `due-notifications-center.spec.ts` passaram 100%, mas specs não relacionadas como `admin`, `batch-import` e `mobile-web-ux` falham no login por causa do mock preexistente `seedMockAuthSession` sem interceptar `/api/auth/refresh`; a execução completa também foi interrompida por restart do servidor.)*
