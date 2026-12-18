# Design

## Context

Veja `proposal.md` para a motivação e o escopo funcional. No estado atual do monorepo:

- **Notificações de vencimento (`frontend/`):** `useDueAlerts` usa a query key `['notifications', 'due-alerts', organizationId]` com polling (padrão 60s). Apenas `usePayments.ts` e `OrganizationSettingsPage.tsx` invalidam `['notifications']`; as mutações genéricas de contas/parcelas (`useAccounts.ts`) e de itens de parcela (`usePayables.ts`) invalidam somente `keys.all` e `['dashboard']`. Além disso, `NotificationCenter.tsx` armazena `selectedAlert` como snapshot em `useState` e não dispara `refetch()` ao abrir o popover.
- **Baixa e ajuste de parcela (`backend/`, `bff-mobile/`, `frontend/`, `mobile/`):** `CreatePaymentDto` e `QuickPaymentDto` aceitam apenas `confirmOverpayment?: boolean`. `PaymentAllocationsValidator` dispara `422 OVERPAYMENT_CONFIRMATION_REQUIRED` quando `allocation.amount > remainingAmount` e `confirmOverpayment === false`. `InstallmentBalanceManager` só altera `installment.amount` para cima (`nextPaidAmount > nextInstallmentAmount`). No `mobile/`, `PaymentModal.tsx` bloqueia no cliente qualquer valor maior que `effectiveMaxAmount` e `BaseQuickSettlementDto` no `bff-mobile/` não repassa flags de ajuste.

## Goals / Non-Goals

**Goals:**
- Garantir consistência imediata entre edições de contas/parcelas/itens e os valores exibidos/usados no `NotificationCenter`.
- Introduzir o ajuste explícito bidirecional (aumento ou redução) do valor da parcela na transação de pagamento/recebimento, preservando precisão em `Decimal(15,2)`, isolamento multi-tenant (`organizationId`) e integridade dos itens detalhados de contas a pagar.
- Manter compatibilidade retroativa com `confirmOverpayment` e alinhar o comportamento entre Web, BFF Mobile e App Mobile.

**Non-Goals:**
- Alterar o schema do banco de dados ou criar migrações Prisma.
- Introduzir WebSockets/SSE ou cache server-side para notificações de vencimento.
- Alterar a regra de reversão ao excluir pagamentos (`reversePayableInstallmentBalance` / `reverseReceivableInstallmentBalance` continuam revertendo apenas `paidAmount`/`receivedAmount`, mantendo o valor ajustado da parcela).

## Decisions

### 1. Invalidação centralizada + refetch na abertura + seleção por ID no `NotificationCenter`
- **Decisão:** Invalidar `['notifications']` em todas as mutações de `useAccounts.ts` (`useCreateAccount`, `useUpdateAccount`, `useDeleteAccount`, `useDeleteInstallment`, `useAppendInstallments`, `useUpdateInstallment`) e em `invalidateItemQueries` de `usePayables.ts`. Em `NotificationCenter.tsx`, chamar `refetch()` ao abrir o popover e armazenar apenas `selectedNotificationId` (derivando `selectedAlert` de `alerts.find(...)`, com fallback para o snapshot apenas caso o item desapareça enquanto o modal fecha).
- **Alternativa considerada:** Reduzir o intervalo de polling para poucos segundos. Descartada por gerar tráfego desnecessário e ainda deixar janela de corrida imediatamente após salvar uma edição.

### 2. Flag explícita `adjustInstallmentAmount?: boolean` coexistindo com `confirmOverpayment?: boolean`
- **Decisão:** Adicionar `adjustInstallmentAmount?: boolean` (padrão `false`) em `CreatePaymentDto`, `QuickPaymentDto` (`backend/`) e `BaseQuickSettlementDto` (`bff-mobile/`). No backend, `allowOverpayment = confirmOverpayment || adjustInstallmentAmount`:
  - `validateOverpaymentAndGetIssues` não lança `OVERPAYMENT_CONFIRMATION_REQUIRED` quando `confirmOverpayment || adjustInstallmentAmount` for `true`.
  - `InstallmentBalanceManager` recebe `{ allowOverpaymentAdjustment: confirmOverpayment, adjustInstallmentAmount }`.
- **Alternativa considerada:** Substituir `confirmOverpayment` por um enum de modo. Descartada por quebrar contratos existentes e adicionar complexidade desnecessária quando os dois casos (ajuste explícito no formulário vs. confirmação reativa de overpayment) são claros e compatíveis.

### 3. Cálculo do novo valor da parcela com suporte a baixas parciais prévias
- **Decisão:** Quando `adjustInstallmentAmount === true`, calcular:
  - `nextPaidOrReceived = roundCurrency(currentPaidOrReceived + amountToAdd)`
  - `nextInstallmentAmount = nextPaidOrReceived`
  - Para parcela sem baixas anteriores (`currentPaidOrReceived === 0`), `nextInstallmentAmount` equivale exatamente ao valor informado. Para parcela com baixa parcial prévia, equivale ao total efetivamente pago/recebido, garantindo consistência (`paidAmount === amount` e status `PAID`) e impedindo que `amount` fique menor que `paidAmount`.
  - Em seguida, `updatePayableAccountStatus` / `updateReceivableAccountStatus` recalculam `amount`, `paidAmount`/`receivedAmount` e `status` da conta-pai dentro da mesma transação.

### 4. Validação de soma de itens detalhados na redução de parcela a pagar
- **Decisão:** Quando `adjustInstallmentAmount === true` reduzir o valor de uma `PayableInstallment` (`nextInstallmentAmount < currentAmount`), consultar `PayableInstallmentItemsRepository.sumAmountByInstallment(installmentId, organizationId, undefined, tx)` dentro da transação (recebendo `organizationId` em `InstallmentBalanceManager` ou validando antes da atualização no `CreatePaymentUseCase` / `InstallmentBalanceManager`). Se `itemsTotal - nextInstallmentAmount > MONEY_COMPARISON_THRESHOLD`, lançar `BadRequestException('O valor da parcela não pode ser menor que a soma dos itens detalhados')`.
- **Alternativa considerada:** Permitir redução ignorando os itens detalhados. Descartada porque violaria o invariante já imposto por `UpdatePayableInstallmentUseCase` e corromperia relatórios de itens detalhados.

### 5. UX alinhada entre Web (`QuickPaymentDialog`) e Mobile (`PaymentModal`)
- **Decisão:**
  - **Web:** Em `QuickPaymentDialog.tsx`, exibir um `FormControlLabel` com `Checkbox` (ou `Switch`) desmarcado por padrão somente quando `amount > 0` e `Math.abs(amount - pendingAmount) >= 0.01`. Sempre resetar para `false` ao abrir o diálogo ou quando o valor voltar a ser igual ao saldo pendente. Mostrar alerta contextual indicando pagamento/recebimento parcial (quando desmarcado e menor) ou o novo valor total da parcela com quitação (quando marcado).
  - **Mobile:** Em `PaymentModal.tsx`, exibir o mesmo controle (`Switch` nativo) quando `parsed > 0` e `toCents(parsed) !== toCents(defaultAmount)`, resetando ao abrir. Quando ativado, remover o bloqueio de `parsed > effectiveMaxAmount` e enviar `adjustInstallmentAmount: true`. Quando desativado e `parsed > effectiveMaxAmount`, exibir `Alert.alert` de confirmação oferecendo "Confirmar e Ajustar" (que chama `onConfirm` com `adjustInstallmentAmount: true`), mantendo paridade de rede de segurança com a web.
  - Em `mobile/src/shared/components/AccountListScreen.tsx`, `app/(tabs)/payables/index.tsx`, `app/(tabs)/payables/[id].tsx` e `app/(tabs)/receivables.tsx`, propagar `adjustInstallmentAmount` até `usePayInstallment` e `useReceiveInstallment`.

## Risks / Trade-offs

- **[Risco] Usuário marcar ajuste sem perceber em um pagamento parcial legítimo** → Mitigação: manter a opção sempre desmarcada por padrão, visível apenas quando o valor difere do pendente, e exibir aviso explícito com o novo valor total da parcela e indicação de quitação (`PAGO`).
- **[Risco] `InstallmentBalanceManager` hoje não recebe `organizationId` nos métodos de atualização de saldo** → Mitigação: passar `organizationId` explicitamente a partir de `CreatePaymentUseCase` (que já deriva do contexto autenticado) para a consulta de `PayableInstallmentItemsRepository.sumAmountByInstallment`, garantindo isolamento multi-tenant.
- **[Risco] Excluir um pagamento que ajustou o valor da parcela não restaura o valor original anterior da parcela** → Trade-off aceito (mesmo comportamento já existente no fluxo de `confirmOverpayment`); caso necessário no futuro, pode ser tratado em uma change separada de histórico de ajustes.
