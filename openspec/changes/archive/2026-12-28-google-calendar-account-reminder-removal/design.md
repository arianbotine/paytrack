# Design

## Context

Veja [proposal.md](./proposal.md) para a motivação. No estado atual, a integração do Google Calendar já implementa o cancelamento limpo para séries recorrentes (`DELETE /integrations/google-calendar/recurrences/:recurrenceId/subscription` via `unsubscribeFromRecurrence`), mas contas únicas e parceladas só possuem endpoints de criação (`POST .../accounts/:accountType/:accountId/reminders` e `.../batch`) e o menu `⋮` da conta fica desabilitado quando todas as parcelas futuras estão sincronizadas.

Não há alteração no schema Prisma: os vínculos de contas únicas e parceladas já vivem em `CalendarReminderEvent` com `organizationId`, `userId`, `payableInstallmentId` / `receivableInstallmentId`, `googleEventId` e `syncStatus`.

## Goals / Non-Goals

**Goals:**
- Permitir remover lembretes futuros em aberto de qualquer conta única ou parcelada do usuário autenticado na organização ativa, com paridade semântica e visual em relação ao cancelamento de séries recorrentes.
- Garantir ciclo livre de ida e volta (`Adicionar -> Remover -> Adicionar`) sem duplicatas e sem perda do histórico de eventos pagos (`[PAGO]`) ou de vencimentos passados.
- Evitar falsos positivos de estado no frontend quando restam apenas vínculos históricos (`PAID` ou vencidos) e evitar reativação automática indesejada ao acrescentar novas parcelas.

**Non-Goals:**
- Remoção granular por parcela individual dentro da sub-tabela expandida (fica no nível da conta, espelhando recorrências).
- Remoção em lote na barra flutuante (`BatchSelectionBar`), que permanece focada em baixa e adição em lote.
- Alterações no aplicativo mobile nativo (`mobile/`) ou no BFF (`bff-mobile/`), pois a integração com Google Calendar hoje vive exclusivamente no backend e frontend web (desktop e mobile web).

## Decisions

### 1. Endpoint REST e semântica de remoção espelhando recorrências
- **Decisão:** adicionar `DELETE /integrations/google-calendar/accounts/:accountType/:accountId/reminders` em `GoogleCalendarController`, delegando para `CalendarReminderSyncService.removeAccountReminders`.
- **Critério de seleção:** buscar vínculos em `CalendarReminderEventsRepository` filtrando por `organizationId`, `userId`, `accountId` (via `payableInstallment.payableId` ou `receivableInstallment.receivableId`), `dueDate >= getTodayWithoutTime()` e `status != AccountStatus.PAID`.
- **Persistência e exclusão remota:** validar primeiro que a conta pertence à `organizationId` ativa (`404 Not Found` caso contrário); remover os registros locais de `CalendarReminderEvent` (dentro de `transactionManager` quando disponível) e, em seguida, chamar `deleteCapturedEvents` (best-effort) para os que possuem `googleEventId`.
- **Resposta:** `{ removed: true, removedFutureReminders: number }` (`RemoveAccountCalendarRemindersResult`).
- **Alternativa considerada:** exigir conexão `ACTIVE` via `preflightForCreation` antes de remover. Rejeitada porque impediria o usuário de limpar vínculos locais quando a conexão estiver `REAUTH_REQUIRED` ou com falha externa; a abordagem adotada espelha exatamente `unsubscribeFromRecurrence`.

### 2. Propagação segura ao acrescentar novas parcelas
- **Decisão:** atualizar `findLatestTemplatesForPayableAllUsers` e `findLatestTemplatesForReceivableAllUsers` em `CalendarReminderEventsRepository` para filtrar `payableInstallment: { payableId, status: { not: AccountStatus.PAID } }` (e equivalente para `receivableInstallment`).
- **Racional:** se o usuário removeu seus lembretes futuros em aberto e restou apenas o evento histórico `[PAGO]` de uma parcela quitada, ele deixou de acompanhar a conta; não deve voltar a receber eventos automaticamente ao acrescentar novas parcelas.
- **Alternativa considerada:** criar uma tabela de "opt-out" por conta/usuário. Rejeitada por adicionar complexidade de schema sem necessidade real.

### 3. Separação entre vínculos futuros removíveis e histórico no estado do frontend
- **Decisão:** evoluir `AccountCalendarState` em `frontend/src/features/integrations/utils/accountCalendarState.ts` para rastrear:
  - `removableCount`: quantidade de parcelas futuras em aberto (`status !== 'PAID' && !isOverdue`) que possuem `calendarReminder` (em qualquer `syncStatus`: `SYNCED`, `PENDING`, `FAILED`, `REAUTH_REQUIRED`).
  - `futureSyncedCount` / `futureLinkedCount` separados de vínculos históricos (`PAID` ou `isOverdue`).
  - `canRemove: boolean` (`removableCount > 0`, inclusive em `reauth_required` e `error`, desde que `calendarStatus.configured && calendarStatus.status !== 'DISCONNECTED'`).
- **Comportamento dos estados derivados:**
  - Uma conta que só possui vínculos históricos (`PAID` ou vencidos) e possui parcelas futuras em aberto sem vínculo passa a derivar `kind: 'available'` (permitindo adicionar normalmente) e `canRemove: false`.
  - Uma conta que só possui vínculos históricos e nenhuma parcela futura elegível deriva `kind: 'ineligible'` e `canRemove: false` (em vez de parecer `synced` com remoção falsa).
  - Uma conta com `removableCount > 0` e `eligibleCount === 0` (sem erros) deriva `kind: 'synced'` e `canRemove: true`.
- **Mapeamento de ações de menu:**
  - Introduzir `getAccountCalendarRemoveAction(state, calendarStatus)` (ou retornar ação secundária/primária coordenada) para que:
    - No estado `synced` com `canRemove: true`: o menu exiba diretamente a ação ativa **"Remover do Google Calendar"** (ícone `EventBusyIcon`, subtítulo ex.: `"Remove 3 lembretes futuros da sua agenda"`), eliminando o item morto desabilitado.
    - Nos estados `partial`, `error` e `reauth_required` com `canRemove: true`: o menu exiba a ação principal (`Sincronizar parcelas restantes` / `Reconectar Google Calendar` / aviso de falha) **e** o item secundário ativo **"Remover do Google Calendar"**.
    - No mobile (`MobileAccountCardActions` e `MobileOverflowActionsMenu`): suportar a ação de remoção tanto no menu `⋮` quanto como ação primária para `VIEWER` quando `synced` (botão com altura mínima `44px`).

### 4. Confirmação e feedback visual (UX Operate)
- **Decisão:** reutilizar `ConfirmDialog` em `PayablesPage.tsx` e `ReceivablesPage.tsx` (idêntico ao cancelamento de inscrição em recorrência), com `confirmColor="warning"`, título `"Remover do Google Calendar"`, texto informando a contraparte, a quantidade exata de lembretes futuros em aberto que serão removidos e a garantia de preservação do histórico pago/passado.
- **Invalidação de cache:** nova mutation `useRemoveAccountCalendarReminders` em `useGoogleCalendarIntegration.ts` invalidando `['payables']`, `['receivables']` e `['google-calendar', 'status']`, com notificação clara em português via `useUIStore`.

## Risks / Trade-offs

- **[Falha temporária na exclusão remota no Google Calendar]** → Como os vínculos locais são removidos antes da exclusão remota best-effort, se a API do Google falhar momentaneamente pode sobrar um evento órfão no calendário do usuário. Mitigação: espelha o comportamento já aceito em `unsubscribeFromRecurrence` e `deleteCapturedEvents` (evita travar a UX do PayTrack por indisponibilidade externa) e registra log de aviso no backend.
- **[Mudança no comportamento visual de contas com apenas parcelas pagas/vencidas vinculadas]** → Contas que antes apareciam com badge `synced` apenas por terem parcelas já pagas ou vencidas vinculadas passarão a aparecer como `available` (se houver novas futuras) ou `ineligible` (sem badge de ativo). Mitigação: o histórico pago continua visível no `InstallmentCalendarBadge` ao expandir as parcelas e na agenda do Google, enquanto o indicador no nível da conta passa a refletir com fidelidade os lembretes futuros ativos.
