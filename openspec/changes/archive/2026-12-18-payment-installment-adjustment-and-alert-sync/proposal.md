# Proposal

## Why

Ao editar o valor de uma parcela e abrir em seguida as notificações de vencimento para registrar o pagamento, o alerta exibido continua com o valor antigo em cache até o próximo ciclo de polling, induzindo o usuário a erro ou confusão ao quitar a parcela. Além disso, no fluxo atual de registro de pagamento/recebimento, o sistema só permite ajustar o valor da parcela quando o valor informado é maior que o saldo pendente (via confirmação de overpayment), não oferecendo ao usuário a escolha explícita de modificar o valor da parcela para o valor efetivamente pago ou recebido (inclusive para baixo) como alternativa ao pagamento parcial.

## What Changes

- **Sincronização de notificações de vencimento (Frontend Web):**
  - Invalidar a query `['notifications']` nas mutações de contas, parcelas e itens de parcela (criação, edição, exclusão e adição de parcelas/itens).
  - Forçar atualização (`refetch`) dos alertas ao abrir o `NotificationCenter` e derivar o alerta selecionado a partir dos dados mais recentes da query (por `notificationId`), evitando snapshots desatualizados ao abrir o diálogo de pagamento rápido.
- **Ajuste opcional do valor da parcela no pagamento/recebimento (Backend):**
  - Adicionar o campo opcional `adjustInstallmentAmount?: boolean` em `CreatePaymentDto` e `QuickPaymentDto` (mantendo `confirmOverpayment?: boolean` compatível).
  - Quando `adjustInstallmentAmount = true`, ajustar o valor total da parcela (`installment.amount`) para `já pago/recebido + valor informado` (permitindo tanto aumento quanto redução), quitar a parcela (`PAID`), recalcular valor total e status da conta-pai e dispensar a confirmação extra `OVERPAYMENT_CONFIRMATION_REQUIRED`.
  - Em parcelas de contas a pagar com itens detalhados (`PayableInstallmentItem`), validar que o novo valor ajustado não seja inferior à soma dos itens detalhados, retornando erro claro em português.
  - Quando `adjustInstallmentAmount = false` (padrão), preservar o comportamento atual: valor menor registra pagamento/recebimento parcial (`PARTIAL`), valor igual quita (`PAID`) e valor maior mantém o fluxo `OVERPAYMENT_CONFIRMATION_REQUIRED`.
- **Opção de ajuste na UI Web (`frontend/`):**
  - Exibir no `QuickPaymentDialog` (usado em Contas a Pagar, Contas a Receber e Notificações) uma opção desmarcada por padrão para ajustar o valor da parcela ao valor informado quando este diferir do saldo pendente, com feedback contextual diferenciando pagamento/recebimento parcial de quitação com ajuste de parcela.
- **Alinhamento no BFF Mobile e App Mobile (`bff-mobile/` e `mobile/`):**
  - Aceitar e repassar `adjustInstallmentAmount?: boolean` em `BaseQuickSettlementDto`, `quickPay` e `quickReceive` no `bff-mobile`.
  - Exibir a mesma opção de ajuste no `PaymentModal` do app mobile quando o valor informado diferir do saldo pendente, permitindo reduzir ou aumentar a parcela ao marcar a opção (e mantendo confirmação explícita caso o usuário informe valor acima do saldo sem marcar a opção), repassando o campo nos hooks `usePayInstallment` e `useReceiveInstallment`.

## Capabilities

### New Capabilities

- `due-alert-synchronization`: Garante que os alertas de vencimento reflitam imediatamente alterações em contas, parcelas e itens detalhados, evitando uso de saldos desatualizados ao iniciar pagamentos pelas notificações.
- `payment-installment-adjustment`: Permite que o usuário escolha explicitamente ajustar o valor da parcela (para cima ou para baixo) ao valor efetivamente pago ou recebido no momento da baixa, preservando a opção de baixa parcial e a integridade de itens detalhados em todos os canais (backend, web, BFF mobile e app mobile).

### Modified Capabilities

<!-- Nenhum requisito de spec existente em openspec/specs/ sofre alteração de contrato. -->

## Impact

- **Backend (`backend/src/modules/payments/`):** DTOs (`payment.dto.ts`), `CreatePaymentUseCase`, `QuickPaymentUseCase`, `PaymentAllocationsValidator`, `InstallmentBalanceManager` e testes unitários/E2E correspondentes. Nenhuma alteração de schema Prisma ou migração de banco de dados é necessária.
- **Frontend Web (`frontend/src/`):** hooks de mutação (`useAccounts.ts`, `usePayables.ts`, `usePayments.ts`), `NotificationCenter.tsx`, `QuickPaymentDialog.tsx`, `payments/types.ts` e testes.
- **BFF Mobile (`bff-mobile/src/modules/`):** `BaseQuickSettlementDto` (`shared/account.dto.ts`), `payables.service.ts` e `receivables.service.ts`.
- **App Mobile (`mobile/`):** `PaymentModal.tsx`, `AccountListScreen.tsx`, `use-pay-installment.ts`, `use-receive-installment.ts` e telas que acionam pagamento/recebimento (`app/(tabs)/payables/index.tsx`, `app/(tabs)/payables/[id].tsx`, `app/(tabs)/receivables.tsx`).
