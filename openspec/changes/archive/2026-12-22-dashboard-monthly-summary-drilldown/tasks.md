# Tasks

## 1. Backend — Contagem reconciliada e endpoint mensal sob demanda

- [x] 1.1 Adicionar `openCount` em `Totals` no `DashboardCalculator` (`backend/src/modules/dashboard/domain/dashboard-calculator.service.ts`), somando apenas parcelas `PENDING` e `PARTIAL` e preservando `count`, e verificar com testes unitários do módulo `dashboard` (`cd backend && npm test -- dashboard`) que `openCount` exclui parcelas `PAID` enquanto `count` permanece retrocompatível.
- [x] 1.2 Implementar consulta de parcelas em aberto do mês vigente no `DashboardRepository` (`backend/src/modules/dashboard/repositories/dashboard.repository.ts`) para `PAYABLE` e `RECEIVABLE`, filtrando estritamente por `organizationId`, `status IN ('PENDING', 'PARTIAL')` e `dueDate` no mês vigente, retornando contraparte (`id` e `name`), conta (`accountId`), categoria, tags combinadas sem duplicatas e valores em `Decimal`, e criar `GetMonthlyInstallmentsUseCase` com cálculo preciso de `pendingAmount` e `daysUntilDue`; verificar com testes unitários (`cd backend && npm test -- dashboard`) cobrindo ordenação crescente por vencimento, reconciliação de soma e isolamento multi-tenant.
- [x] 1.3 Expor `GET /dashboard/monthly-installments` no `DashboardController` e `DashboardService` com validação do query param obrigatório `type` (`PAYABLE` | `RECEIVABLE`) retornando HTTP `400` em português quando inválido ou ausente, registrar o novo use case no `DashboardModule` e verificar build e testes do backend (`cd backend && npm run build && npm test -- dashboard`).

## 2. Frontend — Gatilho específico no SummaryCard e consulta sob demanda

- [x] 2.1 Evoluir `SummaryCard` (`frontend/src/features/dashboard/components/SummaryCard.tsx`) para aceitar `countAction` opcional renderizado como botão acessível e específico para a contagem (com estado desabilitado/neutro quando `0` e foco visível), removendo o efeito de elevação (`whileHover`) de cards não interativos, e verificar tipagem e renderização via build do frontend (`cd frontend && npm run build`).
- [x] 2.2 Criar tipos, utilitários de agrupamento/filtragem (reaproveitando ou compartilhando `buildAccountNavigationUrl` para o contrato `/payables` e `/receivables`) e hook `useMonthlyInstallments` (`frontend/src/features/dashboard/`) com carregamento sob demanda via TanStack Query (`enabled: open && Boolean(type)`), e verificar com testes unitários ou checagem de tipos (`cd frontend && npm run build`).

## 3. Frontend — Painel responsivo de visualização rápida e integração no Dashboard

- [x] 3.1 Implementar `MonthlySummaryDrawer` e item compacto somente leitura (`frontend/src/features/dashboard/components/`) no padrão responsivo de `NotificationCenter` (Drawer lateral `460px` no desktop e Bottom Sheet `92dvh` no mobile), com cabeçalho reconciliado, busca rápida local, agrupamento `Vencidas` / `Vence hoje` / `A vencer` com subtotais em `tabular-nums`, skeletons de carregamento, estado de erro com *Tentar novamente*, estado vazio e atalho único **`Ver conta`** (sem ações de pagamento/recebimento); verificar compilação sem erros (`cd frontend && npm run build`).
- [x] 3.2 Integrar `MonthlySummaryDrawer` e o botão `countAction` nos cards **A Receber** e **A Pagar** em `DashboardPage.tsx` usando `totals.openCount ?? totals.count` e rótulo singular/plural (`1 parcela` / `N parcelas` / `Nenhuma parcela`), mantendo **Recebido** e **Pago** não interativos, e verificar com `cd frontend && npm run build` que não há erros de tipo nem regressões de compilação.

## 4. Verificação integrada

- [x] 4.1 Executar validação final de builds e testes relevantes (`cd backend && npm run build && npm test -- dashboard` e `cd frontend && npm run build`) e validar o fluxo completo no navegador (clique específico na contagem, reconciliação de valores, busca, responsividade desktop/mobile e redirecionamento **`Ver conta`** com expansão e destaque da parcela na tela de destino).
