# Tasks

## 1. Backend — Busca Textual, Ordenação e `summary` Agregado

- [x] 1.1 Estender `BaseAccountFilterDto` em `backend/src/shared/dto/account.dto.ts` com `search`, `sortBy` (`nextDueDate`, `amount`, `counterparty`, `status`, `createdAt`) e `sortOrder` (`asc`, `desc`) com validação `class-validator`; verificar compilação (`cd backend && npm run build`)
- [x] 1.2 Implementar filtro `search`, ordenação configurável (`sortBy`/`sortOrder`) e cálculo agregado de `summary` (`totalAmount`, `settledAmount`, `pendingAmount`, `overdueAmount`, `overdueCount`) em `Decimal(15,2)` com isolamento por `organizationId` nos módulos `payables` e `receivables` (repositórios e serviços); adicionar testes unitários cobrindo precisão decimal, isolamento multi-tenant, busca e ordenação e executar `cd backend && npm test`
- [x] 1.3 Adicionar cobertura E2E backend verificando que `GET /payables` e `GET /receivables` retornam `summary` coerente sobre todo o recorte filtrado (independente da página), aplicam `search` e `sortBy`/`sortOrder` e respeitam isolamento entre organizações

## 2. Frontend — `AccountSummaryBar` e Atualização Explícita (sem CSV)

- [x] 2.1 Atualizar tipos e hook `useAccounts` (`usePayables`/`useReceivables`) em `frontend/src/shared/hooks/useAccounts.ts` para trafegar `search`, `sortBy`, `sortOrder` e expor `summary`, `total`, `refetch` e `isFetching`; verificar tipagem com `cd frontend && npm run build`
- [x] 2.2 Criar `frontend/src/shared/components/AccountSummaryBar.tsx` (espelhando a clareza de `PaymentSummaryBar`, sem exportação CSV) exibindo `"Mostrando X de Y"`, Em aberto, Vencido, Pago/Recebido com `tabular-nums` e botão explícito `"Atualizar"`, integrando-o em `PayablesPage` e `ReceivablesPage`; verificar estados de carregamento, vazio e recorte filtrado

## 3. Frontend — Filtros Primários Sempre Visíveis, Presets de Vencimento e Ordenação na URL

- [x] 3.1 Evoluir `frontend/src/shared/components/AccountFilters.tsx` (usando `primaryContent` do `FilterPanel`) para manter sempre visíveis a busca textual com debounce, chips de `Status` e presets rápidos de vencimento (`Vencidas`, `Hoje`, `7 dias`, `Este mês` calculados em data local sobre `installmentDueDateFrom`/`installmentDueDateTo`, limpando `nextDueMonth` ao ativar preset), deixando filtros secundários na área expansível; verificar em desktop e mobile
- [x] 3.2 Adicionar `TableSortLabel` nos cabeçalhos ordenáveis de `AccountsTable.tsx` (`Fornecedor`/`Cliente`, `Valor`, `Próximo vencimento`, `Status`) e sincronizar `search`, presets/datas de vencimento, `sortBy` e `sortOrder` com `searchParams` em `PayablesPage` e `ReceivablesPage` sem quebrar deep-links (`vendorId`, `customerId`, `accountId`, `installmentId`); verificar recarregamento de página e build (`cd frontend && npm run build`)
- [x] 3.3 Atualizar/adicionar testes E2E em `frontend/e2e/` cobrindo `AccountSummaryBar`, busca textual, presets rápidos de vencimento, ordenação e persistência na URL para Contas a Pagar e Contas a Receber
