# Proposal

## Why

Atualmente, nas listagens de Contas a Pagar e Contas a Receber (desktop e mobile web), a ação do Google Calendar simplesmente desaparece quando a conta não é elegível (todas as parcelas pagas ou vencidas), já está integrada, pertence a uma série recorrente cancelada ou quando a conexão do usuário está desconectada/expirada. Isso gera falta de isonomia no fluxo e deixa o usuário sem clareza sobre o motivo de não conseguir adicionar determinada conta ou recorrência ao Google Calendar.

## What Changes

- Garantir **isonomia de exibição no menu `⋮`** (desktop e mobile web) para contas comuns e séries recorrentes sempre que a integração do Google Calendar estiver configurada no ambiente (`calendarStatus.configured === true`).
- Exibir itens **desabilitados com texto secundário explicativo** (sem depender de hover/tooltip) quando a ação não puder ser executada:
  - Conta já totalmente integrada (`synced`).
  - Conta inelegível (`ineligible`), diferenciando parcelas quitadas, vencidas ou combinação de ambas.
  - Série recorrente cancelada (`CANCELLED`) sem inscrição ativa.
- Exibir **ações ativas com orientação clara** levando para `/integrations` quando a conexão exigir atenção:
  - `DISCONNECTED`: *"Conectar Google Calendar"* com subtítulo explicativo (mantendo linhas e cards sem badges de erro ou poluição visual).
  - `REAUTH_REQUIRED`: *"Reconectar Google Calendar"* com subtítulo explicativo.
- Manter inalterado o comportamento de `available`, `partial` e `error` (com resumo claro do que está pendente ou falhou).
- Garantir **paridade total entre desktop e mobile web**, inclusive para usuários com papel `VIEWER` sem permissões financeiras.

## Capabilities

### New Capabilities
<!-- Nenhuma nova capacidade; trata-se de evolução comportamental da especificação existente. -->

### Modified Capabilities
- `google-calendar-reminders`: Atualizar os requisitos e cenários de feedback visual e ações no nível da conta e de séries recorrentes para estabelecer isonomia no menu `⋮`, exibição explícita do motivo quando indisponível (sem depender de hover/tooltip) e acesso informativo a `/integrations` em estados `DISCONNECTED` e `REAUTH_REQUIRED` sem poluir linhas/cards com badges.

## Impact

- **Frontend (React + MUI):**
  - `frontend/src/features/integrations/utils/accountCalendarState.ts` (+ testes unitários)
  - `frontend/src/shared/components/AccountsTable.tsx`
  - `frontend/src/shared/components/MobileAccountCardActions.tsx`
  - `frontend/src/shared/components/MobileOverflowActionsMenu.tsx`
  - `frontend/src/shared/components/RecurrenceGroupRow.tsx`
  - `frontend/src/features/payables/pages/PayablesPage.tsx`
  - `frontend/src/features/receivables/pages/ReceivablesPage.tsx`
- **Backend / BFF / Banco de dados / Mobile nativo:** Nenhum impacto; não há alteração de API, schema ou migrações.
