# Design

## Context

A Central de Notificações de Vencimento (`NotificationCenter` e `NotificationAlertCard`) opera hoje no nível de parcela (`installmentId`), enquanto o fluxo de adesão ao Google Calendar (`CalendarReminderSyncService`) opera no nível de conta (`accountId`), agendando todas as parcelas futuras em aberto (`dueDate >= hoje` e `status != PAID`). Ver `proposal.md` para a motivação e a simulação de personas que embasaram a experiência.

Restrições relevantes observadas no código atual:
- `GET /notifications/due-alerts` (`NotificationsController` / `NotificationsService`) hoje recebe apenas `organizationId` e `limit`, sem `userId` e sem dados de `CalendarReminderEvent`.
- `NotificationsModule` já importa `DatabaseModule`, que expõe `GoogleCalendarConnectionsRepository`, `CalendarReminderEventsRepository`, `PayableInstallmentsRepository` e `ReceivableInstallmentsRepository`.
- Os endpoints de escrita em `GoogleCalendarController` já suportam:
  - `POST /integrations/google-calendar/accounts/:accountType/:accountId/reminders`
  - `POST /integrations/google-calendar/accounts/:accountType/reminders/batch` (por tipo `payable` ou `receivable`)
  - `POST /integrations/google-calendar/reminders/:id/retry`
- A Central de Notificações mistura contas `PAYABLE` e `RECEIVABLE` na mesma lista e roda em `Drawer` lateral (`460px` desktop) e bottom sheet (`92dvh` mobile web).

## Goals / Non-Goals

**Goals:**
- Entregar visibilidade imediata do estado de sincronização (na agenda, pendente, erro, vencida) e sincronização individual/em lote com esforço mínimo na Central de Notificações, seguindo os princípios de Operate Mode do `impeccable`.
- Garantir omissão completa de qualquer elemento do Google Calendar para usuários não conectados (`DISCONNECTED` ou `configured: false`).
- Garantir transparência exata antes da sincronização quando uma conta possuir parcelas futuras adicionais além da parcela exibida no card.
- Reaproveitar integralmente os endpoints de escrita e componentes visuais já existentes do Google Calendar sem introduzir migrações de banco.

**Non-Goals:**
- Criar agendamento granular por parcela isolada (fora do contrato atual por conta).
- Adicionar fluxos de conexão OAuth, edição de preferências globais, escolha de cor ou remoção em massa dentro da Central de Notificações (permanecem em `/integrations` e nas listagens de contas).
- Alterar o app mobile nativo (`mobile/`) ou o `bff-mobile/` nesta mudança (escopo exclusivo web desktop/mobile web e backend API).

## Decisions

### 1. Enriquecimento condicional em lote no `GET /notifications/due-alerts`
- **Decisão:** Passar `@CurrentUser('sub') userId` do `NotificationsController` para `NotificationsService.getDueAlerts(organizationId, userId, requestedLimit)`. Consultar primeiro a conexão pessoal do usuário via `GoogleCalendarConnectionsRepository.findByUserId(userId)`. Se não existir conexão (ou `status === 'DISCONNECTED'`), retornar os alertas sem consultas extras. Quando houver conexão (`ACTIVE` ou `REAUTH_REQUIRED`), executar consultas em lote:
  1. Vínculos das parcelas retornadas (`findByUserAndPayableInstallments` e `findByUserAndReceivableInstallments`), mapeados para `calendarReminder?: { id, syncStatus, reminderHour, offsetsMinutes, lastError }`.
  2. Contagem em lote de parcelas futuras em aberto (`dueDate >= today`, `status IN (PENDING, PARTIAL)`) **ainda sem vínculo** do usuário para os `accountId`s distintos presentes nos alertas (`accountEligibleFutureInstallmentsCount: number`).
- **Alternativa considerada:** Fazer chamadas por conta no frontend ou criar um endpoint separado `GET /notifications/due-alerts/calendar-status`. Rejeitada por gerar waterfalls, risco de dessincronização entre listas e complexidade extra no polling de 60s.
- **Isolamento multi-tenant:** Toda consulta de vínculos e contagem filtra estritamente por `organizationId` do token ativo e `userId` autenticado.

### 2. Gating estrito na UI por status da integração
- **Decisão:** `NotificationCenter` consulta `useGoogleCalendarIntegration(open)` (habilitado quando o Drawer está aberto, com `staleTime: 30_000`, evitando requisições extras em background enquanto o usuário não abre o sino).
  - `configured !== true` ou `status === 'DISCONNECTED'` ou sem dados carregados: nenhum elemento de Google Calendar é renderizado.
  - `status === 'REAUTH_REQUIRED'`: renderiza apenas uma faixa discreta com CTA `"Reconectar"` navegando para `/integrations` na mesma aba; ações de sincronização nos cards ficam ocultas.
  - `status === 'ACTIVE'`: renderiza a faixa contextual completa, status nos cards e ações individual/em lote.
- **Alternativa considerada:** Exibir ícones desabilitados ou banner de convite para quem está desconectado. Rejeitada por violar explicitamente o requisito de não expor funções inalcançáveis e por adicionar ruído à triagem financeira.

### 3. Sincronização individual: 1 clique para 1 parcela vs. revisão compacta para múltiplas parcelas
- **Decisão:** Ao acionar `+ Agenda` em um card elegível:
  - Se `accountEligibleFutureInstallmentsCount === 1`: dispara diretamente `useScheduleAccountCalendarReminders` com as preferências padrão da conexão (`defaultReminderHour`, `defaultOffsetsMinutes`, `defaultMethod`), exibindo estado de carregamento inline no botão do card e toast de confirmação com resumo do aviso.
  - Se `accountEligibleFutureInstallmentsCount > 1`: abre o diálogo de revisão (`NotificationCalendarSyncDialog`) já pré-selecionado para aquela conta, deixando explícito que a operação criará `N` lembretes futuros (e permitindo confirmar em 1 clique ou ajustar o aviso em `"Alterar aviso"`).
- **Alternativa considerada:** Sempre abrir modal para cada clique individual (gera atrito excessivo no dia a dia) ou sempre sincronizar silenciosamente múltiplas parcelas (quebra a transparência quando o usuário espera criar apenas 1 evento).

### 4. Revisão em lote deduplicada por conta e execução mista resiliente
- **Decisão:** Criar um componente dedicado `NotificationCalendarSyncDialog` em `frontend/src/features/notifications/components/` (reutilizando `CalendarColorDot`, `ReminderOffsetsSelector`, `ReminderChannelToggle` e hooks de `useGoogleCalendarIntegration.ts`), em vez de sobrecarregar `AddAccountCalendarReminderDialog` (que assume um único `accountType` e não possui checklist de seleção por conta).
  - **Deduplicação:** Agrupa os alertas elegíveis visíveis (respeitando `typeFilter` e `searchQuery`) por chave `${accountType}:${accountId}` mantendo o resumo do próximo vencimento, o nome da contraparte, o valor pendente e `accountEligibleFutureInstallmentsCount`.
  - **Execução mista (`PAYABLE` + `RECEIVABLE`):** Separa os `accountIds` selecionados por tipo e executa `scheduleAccountCalendarRemindersBatch` em paralelo (`Promise.allSettled`) para os tipos presentes, consolidando sucessos, ignorados e falhas em uma única lista de resultado resiliente com botão `"Tentar novamente"` restrito às contas que falharam (reexecutando apenas os tipos que ainda tiverem falhas).
  - **Ergonomia (`impeccable`):** Preferências padrão exibidas em 1 linha resumida (`"Padrão: 1 dia antes às 09:00 • Notificação"`) com toggle recolhido `"Alterar aviso"`; `fullScreen` no mobile web com botões `>= 44px` e `env(safe-area-inset-bottom)`.

### 5. Sincronização de cache entre Central e listagens
- **Decisão:** Adicionar `queryClient.invalidateQueries({ queryKey: ['notifications'] })` nas mutations de `useGoogleCalendarIntegration.ts` (`useScheduleAccountCalendarReminders`, `useScheduleAccountCalendarRemindersBatch`, `useRemoveAccountCalendarReminders`, `useRetryCalendarReminder`, `useDisconnectGoogleCalendar`, `useValidateGoogleCalendarConnection`, `useSubscribeRecurrenceCalendar`, `useUnsubscribeRecurrenceCalendar`, `useSyncRecurrenceCalendarPending`).

## Risks / Trade-offs

- **[Latência no `GET /notifications/due-alerts` para usuários conectados]** -> Mitigação: executar apenas 2 consultas agregadas/em lote (`IN (...)`) somente quando `userId` possuir conexão ativa/reauth e houver alertas retornados; zero impacto para usuários desconectados.
- **[Contagem de parcelas futuras ficar brevemente defasada se outro membro adicionar/quitar parcelas entre o polling e o clique]** -> Mitigação: o backend já é idempotente ao agendar (`scheduleForExistingAccount` agenda apenas parcelas futuras em aberto ainda sem vínculo) e retorna a contagem real sincronizada no toast/resumo; ao concluir, a query `['notifications']` é invalidada imediatamente.
- **[Lote misto onde um tipo falha por rede e o outro conclui]** -> Mitigação: usar `Promise.allSettled` por tipo (`payable` e `receivable`) para que sucessos de um tipo nunca sejam descartados se o outro falhar, listando todas as contas falhas para nova tentativa isolada.
- **[Densidade visual no Drawer de 460px / mobile]** -> Mitigação: manter a faixa contextual compacta (máximo 2 linhas), exibir badge de agenda no card apenas quando houver status relevante (`Na agenda` / `Erro agenda`) e manter `+ Agenda` como ação discreta secundária ao lado de `Pagar`/`Receber` e `Ver conta`.
