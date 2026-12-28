# Design

## Context

Veja `proposal.md` para a motivação e o escopo funcional.

No estado atual do repositório:
- **Contas recorrentes** (`backend/src/modules/recurrences/`) criam uma `AccountRecurrence` e materializam contas de parcela única (`Payable` / `Receivable` com `totalInstallments = 1`, vinculadas por `recurrenceId` e `recurrenceOccurrenceIndex`). Para séries `INDEFINITE`, o `RecurrenceMaterializationService` executa Lazy Catch-up em consultas financeiras (`GET /payables`, `/receivables`, `/dashboard`, `/reports`, alertas).
- **Google Calendar** (`backend/src/modules/integrations/google-calendar/`) mantém conexões pessoais em `UserGoogleCalendarConnection` e vínculos por parcela em `CalendarReminderEvent` (com `onDelete: Cascade` nas parcelas). Como cada ocorrência recorrente já é um `Payable`/`Receivable` 1x, operações individuais (edição, baixa parcial, quitação `[PAGO]`, estorno e exclusão individual) já disparam `CalendarReminderSyncService` automaticamente.
- **Gaps estruturais identificados:**
  1. Não existe entidade que represente a intenção do usuário de acompanhar uma série recorrente (necessária para propagação em Lazy Catch-up e adesão/cancelamento no nível da série).
  2. `CancelRecurrenceUseCase` e `DeleteRecurrenceUseCase` executam `deleteMany` direto em `AccountRecurrencesRepository`, deixando `CalendarReminderEvent` ser apagado por cascade no banco sem capturar `googleEventId` nem chamar `deleteCapturedEvents`.
  3. `RecurrenceGroupRow.tsx` (desktop e mobile) não exibe estado nem ações do Google Calendar.

## Goals / Non-Goals

**Goals:**
- Permitir inscrição e cancelamento de inscrição por usuário em séries recorrentes `ACTIVE` (posteriormente à criação), mantendo a criação de recorrência 100% desacoplada da API externa do Google.
- Garantir sincronização proativa e não-bloqueante em Lazy Catch-up, listagens/interações com séries assinadas, edições/estornos e reconciliação bilateral em `/integrations`, preservando ações manuais como fallback explícito para falhas.
- Eliminar eventos órfãos no Google Calendar ao cancelar inscrição, cancelar série, excluir série ou desconectar o Google Calendar.
- Entregar UX limpa e acessível (superfície **Operate** em desktop e mobile web) seguindo o padrão existente de `AddAccountCalendarReminderDialog`, `AccountCalendarBadge`, `InstallmentCalendarBadge` e `RecurrenceGroupRow`.

**Non-Goals:**
- Não habilitar criação de eventos do Google Calendar durante a criação inicial de uma conta recorrente.
- Não criar workers/filas externas (Redis/BullMQ) nem cron jobs externos para sincronização de calendário; todo processamento permanece interno ao backend NestJS.
- Não implementar seleção em lote multi-série nesta mudança (a inscrição atua sobre uma série por vez, cobrindo todas as suas ocorrências futuras em aberto).
- Não alterar o aplicativo nativo `mobile/` nem o `bff-mobile/` nesta entrega (escopo focado em `backend/` e `frontend/` web/mobile web).

## Decisions

### 1. Modelo de Dados: Nova tabela `recurrence_calendar_subscriptions`

Criaremos o model Prisma `RecurrenceCalendarSubscription` mapeado para `recurrence_calendar_subscriptions` via migração Prisma versionada:

```prisma
model RecurrenceCalendarSubscription {
  id             String                 @id @default(uuid())
  organizationId String                 @map("organization_id")
  recurrenceId   String                 @map("recurrence_id")
  userId         String                 @map("user_id")
  reminderHour   String                 @default("09:00") @map("reminder_hour") @db.VarChar(5)
  offsetsMinutes Int[]                  @default([1440]) @map("offsets_minutes")
  method         CalendarReminderMethod @default(POPUP)
  createdAt      DateTime               @default(now()) @map("created_at")
  updatedAt      DateTime               @updatedAt @map("updated_at")

  organization Organization      @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  recurrence   AccountRecurrence @relation(fields: [recurrenceId], references: [id], onDelete: Cascade)
  user         User              @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([recurrenceId, userId])
  @@index([organizationId, userId])
  @@index([recurrenceId])
  @@map("recurrence_calendar_subscriptions")
}
```

- **Por que uma tabela explícita em vez de derivar das ocorrências existentes?**
  Derivar de `CalendarReminderEvent` falha quando todas as ocorrências anteriores já foram quitadas/removidas ou quando um usuário adicionou lembrete a uma única ocorrência avulsa. A assinatura explícita guarda as preferências escolhidas para a série (`reminderHour`, `offsetsMinutes`, `method`), preserva o isolamento multi-tenant (`organizationId`) e dá uma fonte de verdade clara para Lazy Catch-up, reconciliação bilateral e UI.
- **Limpeza em cascata:** `onDelete: Cascade` em `organization`, `recurrence` e `user`. Na desconexão do Google Calendar (`/integrations/google-calendar/disconnect`), `GoogleCalendarOAuthService.disconnect()` também executará `deleteByUserId(userId)` no repositório de assinaturas.

### 2. Contratos de API sob `/integrations/google-calendar/recurrences/:recurrenceId`

Mantemos todos os endpoints no `GoogleCalendarController`, disponíveis para qualquer membro autenticado da organização ativa (incluindo `VIEWER`), derivando `organizationId` e `userId` exclusivamente do token JWT:

1. `POST /integrations/google-calendar/recurrences/:recurrenceId/subscription`
   - Body: `ScheduleAccountCalendarRemindersDto` (reaproveitado: `reminderHour?`, `offsetsMinutes?`, `method?`, com validações já existentes de 1 a 5 overrides e 0–40320 min).
   - Valida: série existe na `organizationId` ativa (`404`), série não está `CANCELLED` (`409` com mensagem clara em português), conexão do usuário está ativa (preflight → `GOOGLE_CALENDAR_REAUTH_REQUIRED` se revogada/ausente).
   - Faz upsert em `RecurrenceCalendarSubscription` com as preferências resolvidas (input ou defaults da conexão).
   - Busca todas as ocorrências futuras em aberto (`dueDate >= hoje UTC`, `status != PAID`) já materializadas da série que ainda não possuem `CalendarReminderEvent` `SYNCED` para o usuário, cria os registros e sincroniza com concorrência limitada (`MAX_CONCURRENT_GOOGLE_CALLS = 4`).
   - Retorno: `{ subscription, totalEligible, synced, failed, skipped, reauthRequired }` — processamento resiliente (sucessos permanecem `SYNCED`; falhas ficam `FAILED` com `lastError`).

2. `DELETE /integrations/google-calendar/recurrences/:recurrenceId/subscription`
   - Valida pertencimento da série à `organizationId` ativa (`404`).
   - Busca os `CalendarReminderEvent` do usuário vinculados a ocorrências **futuras em aberto** (`dueDate >= hoje UTC` e `status != PAID`) dessa série.
   - Em transação: remove a assinatura (`RecurrenceCalendarSubscription`) e os `CalendarReminderEvent` dessas ocorrências futuras em aberto, preservando intactos os vínculos de ocorrências `PAID` ou passadas (`dueDate < hoje`).
   - Pós-transação: remove os `googleEventId` capturados no Google Calendar (best-effort via `deleteCapturedEvents`).
   - Retorno: `{ unsubscribed: true, removedFutureReminders }`.

3. `POST /integrations/google-calendar/recurrences/:recurrenceId/sync`
   - Fallback manual explícito para o usuário autenticado: verifica que possui assinatura ativa na série e conexão ativa, busca ocorrências futuras em aberto sem vínculo ou com `syncStatus` em `PENDING`/`FAILED`/`REAUTH_REQUIRED`, e reprocessa apenas essas ocorrências.
   - Retorno: `{ totalProcessed, synced, failed, reauthRequired }`.

### 3. Sincronização Proativa Não-Bloqueante e Controle de Carga

Para entregar uma experiência fluida sem atrasar requisições `GET` nem causar tempestades de retries (`429` na API do Google):

- **Gatilho 1 — Lazy Catch-up (`RecurrenceMaterializationService`):**
  `materializeSingleSeries` passa a retornar os IDs (ou snapshots) das ocorrências recém-criadas. Após o commit da transação, se houver ocorrências criadas e `CalendarReminderSyncService` estiver disponível (`@Optional()`), chama `calendarReminderSync.propagateNewRecurrenceOccurrences(organizationId, recurrenceId, createdOccurrences)` sem `await` bloqueante na resposta (encapsulado com `void ...catch(logger.warn)`), criando `CalendarReminderEvent` (`PENDING`) para cada assinante e sincronizando com o Google Calendar em background.
- **Gatilho 2 — Interação/listagem em `PayablesService.findAll` e `ReceivablesService.findAll`:**
  Ao anexar os dados de calendário para o `userId` autenticado:
  - Além de anexar `calendarReminder` por parcela (já existente), anexa `calendarSubscription` no resumo de `recurrence` das contas retornadas (indicando se o usuário está inscrito e suas preferências).
  - Se o usuário tem conexão `ACTIVE` e possui séries assinadas no resultado com ocorrências futuras em aberto **sem vínculo ou em `PENDING`** (não inclui `FAILED`, evitando loop contínuo), dispara em segundo plano `calendarReminderSync.triggerProactiveRecurrenceCatchUp(organizationId, userId, recurrenceIds)` protegido por um **cooldown/dedupe em memória** (`Map<string, number>` com TTL de 60s por `userId:recurrenceId`).
- **Gatilho 3 — Edição e estorno de ocorrência individual:**
  Em `syncPayable` / `syncReceivable` / `syncPayableInstallments` / `syncReceivableInstallments`, além de atualizar/reativar vínculos existentes, se a conta pertencer a uma `recurrenceId` ativa e a parcela estiver futura em aberto (`dueDate >= hoje`, `status != PAID`), garante criação não-bloqueante de vínculo para assinantes da série que ainda não possuam `CalendarReminderEvent` naquela parcela.
- **Gatilho 4 — Validação e reconciliação bilateral em `/integrations`:**
  `reconcileUserReminders()` passa a consultar também as `RecurrenceCalendarSubscription` do usuário (respeitando `organizationId` de cada assinatura) e materializar/sincronizar quaisquer ocorrências futuras em aberto de séries `ACTIVE` que estejam ausentes, `PENDING`, `FAILED` ou `REAUTH_REQUIRED`.

### 4. Limpeza de Eventos Órfãos em Cancelamento e Exclusão de Série

- **`CancelRecurrenceUseCase`:**
  Antes de executar `markCancelledAndRemoveFuturePending`, consulta os IDs das parcelas futuras `PENDING` (sem alocações) que serão excluídas e captura seus `{ userId, googleEventId }` de **todos os usuários** via `CalendarReminderEventsRepository`. Dentro da transação, remove também todas as `RecurrenceCalendarSubscription` da série. Após o commit da transação, chama `calendarReminderSync.deleteCapturedEvents(captured)` (best-effort, não-bloqueante em caso de falha externa).
- **`DeleteRecurrenceUseCase`:**
  Após confirmar que `settledCount === 0`, captura todos os `{ userId, googleEventId }` das parcelas vinculadas à série antes do `deleteSeriesAndAccounts`. Após o commit da transação, chama `calendarReminderSync.deleteCapturedEvents(captured)` (best-effort).
- **Dependência modular:** injetar `CalendarReminderSyncService` e `CalendarReminderEventsRepository` com `@Optional()` (ou via `forwardRef` / import de módulo sem ciclo) em `RecurrencesModule` para manter baixo acoplamento e testes unitários simples.

### 5. UX / UI (Superfície `Operate` — diretrizes `impeccable`)

O PayTrack é uma superfície **Operate** (gestão financeira cotidiana): prioridade total a escaneabilidade, hierarquia calma, zero poluição visual para usuários desconectados e ergonomia mobile consistente.

- **`AccountFormDialog.tsx` (`isRecurring = true`):**
  Mantém `<CalendarReminderSection>` oculto. Quando `googleCalendarStatus?.connected` for `true`, exibe apenas uma linha discreta (`Typography variant="caption"` com ícone `EventAvailableOutlined` em `text.secondary`) logo abaixo da seção de recorrência: *"Lembretes no Google Calendar podem ser ativados na listagem após criar a recorrência."* — sem caixas pesadas nem alertas coloridos.
- **Estado derivado da série (`deriveRecurrenceCalendarState`):**
  Novo helper puro em `frontend/src/features/integrations/utils/accountCalendarState.ts` que combina `googleCalendarStatus`, `recurrence.calendarSubscription` e os `calendarReminder` das ocorrências futuras em aberto da série:
  - `disconnected`: usuário sem Google Calendar conectado → nada renderizado (zero ruído).
  - `unsubscribed`: conectado, série `ACTIVE`, não inscrito → ação disponível para inscrever.
  - `synced`: inscrito e todas as ocorrências futuras em aberto sincronizadas → badge discreto `Google Calendar` (verde/primário suave).
  - `pending`: inscrito e há ocorrências futuras em `PENDING` ou ainda sem vínculo (enquanto o proativo sincroniza) → badge informativo discreto + ação opcional **"Sincronizar pendentes"**.
  - `attention`: inscrito (ou com vínculos) e há ocorrência futura em `FAILED` ou `REAUTH_REQUIRED` → badge de alerta (`warning`/`error`) + ação clara **"Sincronizar pendentes"** (ou link para `/integrations` se `REAUTH_REQUIRED`).
- **`RecurrenceGroupRow.tsx` (desktop e mobile):**
  - Na linha/card principal da série: renderizar badge compacto (sem depender de hover no mobile) quando o estado for `synced`, `pending` ou `attention`.
  - No menu `⋮` da linha/card E no cabeçalho do painel expandido: exibir ações do Google Calendar conforme estado (disponíveis também para `VIEWER` quando conectado):
    - Não inscrito em série `ACTIVE`: **"Ativar lembretes no Google Calendar"**.
    - Inscrito com falha/pendência: **"Sincronizar pendentes"** (com spinner/estado desabilitado durante execução).
    - Inscrito: **"Cancelar inscrição no Calendar"** (com diálogo de confirmação conciso explicando que apenas os eventos futuros em aberto serão removidos, preservando os já pagos).
  - Na tabela/lista de ocorrências expandidas: exibir `<InstallmentCalendarBadge />` por ocorrência (já possui botão de reenvio manual em caso de `FAILED` e link de reconexão em `REAUTH_REQUIRED`).
- **Diálogo de inscrição (`SubscribeRecurrenceCalendarDialog.tsx`):**
  Reaproveita o padrão visual, validação e responsividade de `AddAccountCalendarReminderDialog.tsx`: `fullScreen` no mobile sem cantos arredondados, cabeçalho fixo com botão `X`, pré-preenchido com as preferências padrão do usuário (`/integrations`), resumo claro de quantas ocorrências futuras em aberto serão agendadas imediatamente e explicação em 1 linha de que futuras ocorrências (em séries contínuas) serão sincronizadas automaticamente, campos `>= 16px` e rodapé fixo com botões `>= 44px` + `env(safe-area-inset-bottom)`.

## Risks / Trade-offs

- **[Sincronização em segundo plano interrompida por hibernação/restart do servidor]** → Os registros `CalendarReminderEvent` são gravados como `PENDING` antes da chamada externa; na próxima listagem (gatilho proativo com cooldown) ou ao acessar `/integrations` (reconciliação bilateral), os eventos pendentes são concluídos automaticamente.
- **[Rate limit (`429`) da Google Calendar API em séries longas (ex.: semanal por 1 ano = 52 eventos)]** → Concorrência limitada a `MAX_CONCURRENT_GOOGLE_CALLS = 4` e processamento resiliente por ocorrência; eventuais falhas ficam marcadas como `FAILED` com `lastError` sem desfazer as ocorrências já sincronizadas, podendo ser reenviadas pelo botão **"Sincronizar pendentes"** ou pela ocorrência individual.
- **[Possível ciclo de dependência entre `RecurrencesModule` e `GoogleCalendarModule`]** → `GoogleCalendarModule` já exporta `CalendarReminderSyncService`; `RecurrencesModule` pode importar `GoogleCalendarModule` (ou injetar via `forwardRef` se necessário) sem acoplar `GoogleCalendarModule` a `RecurrencesModule`, pois a consulta de séries no `CalendarReminderSyncService` pode usar diretamente `AccountRecurrencesRepository` (do `DatabaseModule` global).
- **[Consistência de data limite "hoje" entre fuso UTC e fuso da conexão]** → Reutilizar a mesma regra `isOverdue(dueDate)` / `getTodayWithoutTime()` já adotada no `CalendarReminderSyncService` e `CancelRecurrenceUseCase`, mantendo paridade exata entre contas normais e recorrentes.

## Migration Plan

1. Criar migração Prisma versionada (`npx prisma migrate dev --name add_recurrence_calendar_subscriptions` ou SQL versionado equivalente em `backend/prisma/migrations/`) adicionando a tabela `recurrence_calendar_subscriptions`, índices e FKs com `ON DELETE CASCADE`.
2. Deploy sem downtime (tabela estritamente aditiva; nenhuma coluna existente é removida ou alterada).
3. Rollback seguro: reverter o código desativa os endpoints e ganchos proativos; a tabela aditiva pode ser removida com `DROP TABLE recurrence_calendar_subscriptions` sem afetar `account_recurrences` nem `calendar_reminder_events`.
