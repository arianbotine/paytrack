# Tasks

## 1. Backend — Ajuste explícito do valor da parcela no pagamento/recebimento

- [x] 1.1 Adicionar o campo opcional `adjustInstallmentAmount?: boolean` em `CreatePaymentDto` e `QuickPaymentDto` (`backend/src/modules/payments/dto/payment.dto.ts`) e propagá-lo em `QuickPaymentUseCase` e `CreatePaymentUseCase` (`backend/src/modules/payments/use-cases/create-payment.use-case.ts`), verificando que a compilação (`cd backend && npm run build`) passa sem erros.
- [x] 1.2 Atualizar `PaymentAllocationsValidator` (`backend/src/modules/payments/domain/payment-allocations-validator.service.ts`) e `InstallmentBalanceManager` (`backend/src/modules/payments/domain/installment-balance-manager.service.ts`) para: (a) dispensar `OVERPAYMENT_CONFIRMATION_REQUIRED` quando `confirmOverpayment || adjustInstallmentAmount` for verdadeiro; (b) quando `adjustInstallmentAmount === true`, atualizar `installment.amount` para `arredondar(jáPagoOuRecebido + amountToAdd)` (para cima ou para baixo), marcar a parcela como `PAID` e recalcular a conta-pai; e (c) validar via `PayableInstallmentItemsRepository.sumAmountByInstallment` com `organizationId` que parcelas a pagar não sejam reduzidas abaixo da soma dos itens detalhados. Verificar que os testes unitários do módulo `payments` passam (`cd backend && npm test`).
- [x] 1.3 Adicionar testes unitários no backend cobrindo: redução e aumento de parcela pendente com `adjustInstallmentAmount = true`, ajuste em parcela com baixa parcial prévia (`paidAmount > 0` / `receivedAmount > 0`), rejeição ao tentar reduzir parcela a pagar abaixo da soma dos itens detalhados, preservação de `PARTIAL` quando `adjustInstallmentAmount = false` com valor menor e preservação de `OVERPAYMENT_CONFIRMATION_REQUIRED` quando `adjustInstallmentAmount = false` e `confirmOverpayment = false` com valor maior. Verificar que `cd backend && npm test` passa integralmente.

## 2. Frontend Web — Sincronização das notificações de vencimento

- [x] 2.1 Invalidar `['notifications']` nas mutações de contas e parcelas em `frontend/src/shared/hooks/useAccounts.ts` (`useCreateAccount`, `useUpdateAccount`, `useDeleteAccount`, `useDeleteInstallment`, `useAppendInstallments`, `useUpdateInstallment`) e nas mutações de itens de parcela em `frontend/src/features/payables/hooks/usePayables.ts` (`invalidateItemQueries`), verificando via build (`cd frontend && npm run build`) que não há regressões de tipo.
- [x] 2.2 Atualizar `frontend/src/features/notifications/components/NotificationCenter.tsx` para acionar `refetch()` ao abrir o popover e derivar o alerta selecionado a partir dos dados mais recentes de `useDueAlerts` pelo `notificationId` (evitando snapshot obsoleto ao abrir o `QuickPaymentDialog`), verificando com teste automatizado ou build (`cd frontend && npm run build`) que o valor atualizado da parcela é refletido imediatamente.

## 3. Frontend Web — Opção de ajuste do valor da parcela no diálogo rápido

- [x] 3.1 Adicionar `adjustInstallmentAmount?: boolean` em `paymentSchema`, `getDefaultFormValues` (`frontend/src/features/payments/types.ts`) e no payload de `useCreatePayment` (`frontend/src/features/payments/hooks/usePayments.ts`), verificando que `cd frontend && npm run build` passa.
- [x] 3.2 Atualizar `frontend/src/features/payments/components/QuickPaymentDialog.tsx` para exibir o controle de ajuste do valor da parcela (desmarcado por padrão) sempre que o valor informado for positivo e diferente do saldo pendente, resetá-lo ao abrir o diálogo ou quando o valor igualar o saldo pendente, e alternar o feedback contextual entre pagamento/recebimento parcial e quitação com novo valor total da parcela. Verificar com `cd frontend && npm run build` e testes de frontend aplicáveis.

## 4. BFF Mobile — Suporte a `adjustInstallmentAmount`

- [x] 4.1 Adicionar `adjustInstallmentAmount?: boolean` em `BaseQuickSettlementDto` (`bff-mobile/src/modules/shared/account.dto.ts`) e repassá-lo no payload enviado para `/payments/quick` em `bff-mobile/src/modules/payables/payables.service.ts` (`quickPay`) e `bff-mobile/src/modules/receivables/receivables.service.ts` (`quickReceive`), verificando com `cd bff-mobile && npm run build && npm run lint:check`.

## 5. App Mobile — Paridade da opção de ajuste no `PaymentModal`

- [x] 5.1 Atualizar `mobile/src/shared/components/PaymentModal.tsx` para exibir o toggle de ajuste do valor da parcela (desmarcado por padrão) quando o valor informado diferir do saldo pendente, permitindo confirmar valores menores ou maiores quando ativado e exibindo confirmação explícita via `Alert.alert` quando o valor exceder o saldo com o toggle desativado.
- [x] 5.2 Propagar `adjustInstallmentAmount?: boolean` na assinatura de `onConfirm` e nas chamadas em `mobile/src/shared/components/AccountListScreen.tsx`, `mobile/app/(tabs)/payables/index.tsx`, `mobile/app/(tabs)/payables/[id].tsx`, `mobile/app/(tabs)/receivables.tsx`, `mobile/src/features/payables/use-pay-installment.ts` e `mobile/src/features/receivables/use-receive-installment.ts`, verificando com `cd mobile && npm run ts:check && npm run lint`.
