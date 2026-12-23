# Design

## Context

Veja [proposal.md](proposal.md) para a motivação e escopo de produto.

No estado atual do PayTrack:
- O backend (`backend/`) é um monólito NestJS + Prisma (PostgreSQL) sem fila externa (Redis/BullMQ). Os módulos `payables`, `receivables` e `payments` seguem arquitetura orientada a `use-cases` (ex.: `create-payable.use-case.ts`, `update-payable-installment.use-case.ts`, `create-payment.use-case.ts`, `delete-payment.use-case.ts`).
- Já existe `google-auth-library` em `backend/package.json` usada para login federado via Google Identity Services (`POST /api/auth/google`), que valida apenas `idToken` (sem tokens OAuth de APIs Google).
- As parcelas (`PayableInstallment` e `ReceivableInstallment`) armazenam `dueDate` como `@db.Date` (sem hora).
- O frontend web (`frontend/`) compartilha um único formulário de criação (`AccountFormDialog.tsx`) para Contas a Pagar e Contas a Receber, com `OrganizationSettingsPage.tsx` restrita a `OWNER`/`ADMIN` e menu de perfil em `MainLayout.tsx`.

## Goals / Non-Goals

**Goals:**
- Conectar o Google Calendar por usuário via OAuth 2.0 Authorization Code + PKCE com escopo mínimo (`calendar.app.created`) e agenda secundária dedicada `"PayTrack — Vencimentos"`.
- Proteger tokens OAuth em repouso com criptografia autenticada (AES-256-GCM) e nunca bloqueando operações financeiras em falhas externas.
- Garantir lembretes em horário comercial configurável (evitando disparos à meia-noite de eventos *all-day*) com até 5 `reminders.overrides`.
- Manter sincronização fiel do ciclo de vida das parcelas (incluindo ações feitas por outros membros da mesma organização) com suporte a reenvio manual.
- Integrar a UX no modo **Operate** (`impeccable`): progressiva, compacta e sem atrito no `AccountFormDialog` e em `/integrations`.

**Non-Goals:**
- Sincronização bidirecional (alterações feitas pelo usuário manualmente no Google Calendar não modificam vencimentos ou valores no PayTrack).
- Suporte a `bff-mobile/` e `mobile/` nesta entrega.
- Adoção de infraestrutura nova de filas (Redis/BullMQ); a resiliência será gerenciada no próprio PostgreSQL com status explícito e reenvio manual.

## Decisions

### 1. Escopo OAuth `calendar.app.created` + Agenda Secundária Dedicada
- **Decisão:** Usar `https://www.googleapis.com/auth/calendar.app.created` (junto a `openid email` apenas para exibir o e-mail conectado) e criar uma agenda secundária `"PayTrack — Vencimentos"` via `POST /calendar/v3/calendars`.
- **Alternativas consideradas:**
  - `calendar.events` / `calendar.events.owned` na agenda principal (`primary`): exige verificação OAuth mais pesada e solicita permissão de leitura/escrita sobre compromissos pessoais do usuário.
- **Justificativa:** Menor privilégio real, maior confiança do usuário no onboarding, possibilidade de ocultar/colorir a agenda PayTrack com 1 clique no Google Calendar e menor superfície de auditoria na verificação OAuth.

### 2. Eventos com Horário Configurável (`start.dateTime`) em vez de Dia Inteiro (`start.date`)
- **Decisão:** Criar eventos com `start.dateTime` no horário preferido do usuário (padrão `09:00`) e `end.dateTime` 30 minutos depois, com `timeZone` explícito da conexão, usando `reminders: { useDefault: false, overrides: [...] }`.
- **Alternativas consideradas:**
  - Evento *all-day* (`start.date`): na Google Calendar API v3, `reminders.overrides[].minutes` conta para trás a partir de `00:00` (meia-noite), fazendo `1440` min disparar à meia-noite e impossibilitando lembretes no próprio dia às 09:00.
- **Justificativa:** Garante comportamento previsível e natural para todos os presets (`0` min = 09:00 do dia, `60` min = 08:00 do dia, `1440` min = 09:00 do dia anterior, `4320` min = 3 dias antes às 09:00, etc.).

### 3. Fluxo OAuth Desacoplado do Login GIS + Criptografia AES-256-GCM
- **Decisão:** Implementar o fluxo OAuth 2.0 Authorization Code + PKCE em um módulo dedicado `backend/src/modules/integrations/google-calendar/`, separado de `AuthModule`/`FederatedAuthService`. O `state` será um token JWT/HMAC curto (10 min) contendo `{ userId, codeVerifierHash/nonce, returnTo }` ou armazenado de forma stateless assinada + cookie `httpOnly` de curta duração para o `codeVerifier` PKCE. Os tokens (`accessToken` e `refreshToken`) serão criptografados com AES-256-GCM (IV aleatório de 12 bytes + authTag) via `GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY` (32 bytes base64/hex).
- **Alternativas consideradas:** Reutilizar `UserIdentity` e acoplar no login GIS. Descartado porque `federated-auth` proíbe redirecionamentos OAuth no login e nem todo usuário entra com Google (usuários de e-mail/senha também podem conectar o Google Calendar).

### 4. Modelo de Dados (Prisma)
Duas novas tabelas em migração versionada:
- `user_google_calendar_connections` (`UserGoogleCalendarConnection`):
  - `id`, `userId` (`@unique`, FK `User` Cascade), `googleEmail`, `encryptedAccessToken`, `encryptedRefreshToken`, `tokenExpiresAt`, `calendarId`, `timeZone` (default `"America/Sao_Paulo"`), `defaultReminderHour` (default `"09:00"`), `defaultOffsetsMinutes` (`Int[]`, default `[1440]`), `defaultMethod` (`CalendarReminderMethod`: `POPUP | EMAIL | BOTH`, default `POPUP`), `autoEnableOnCreate` (`Boolean`, default `false`), `status` (`GoogleCalendarConnectionStatus`: `ACTIVE | REAUTH_REQUIRED`), `lastError`, `createdAt`, `updatedAt`.
- `calendar_reminder_events` (`CalendarReminderEvent`):
  - `id`, `organizationId` (FK `Organization` Cascade), `userId` (FK `User` Cascade), `accountType` (`PAYABLE | RECEIVABLE`), `payableInstallmentId?` (FK `PayableInstallment` Cascade), `receivableInstallmentId?` (FK `ReceivableInstallment` Cascade), `googleEventId?`, `reminderHour`, `offsetsMinutes` (`Int[]`), `method` (`CalendarReminderMethod`), `syncStatus` (`CalendarSyncStatus`: `PENDING | SYNCED | FAILED | REAUTH_REQUIRED`), `lastError?`, `lastSyncedAt?`, `createdAt`, `updatedAt`.
  - Índices: `@@unique([userId, payableInstallmentId])`, `@@unique([userId, receivableInstallmentId])`, `@@index([organizationId, userId, syncStatus])`, `@@index([payableInstallmentId])`, `@@index([receivableInstallmentId])`.

### 5. Criação Atômica com Lembrete (Saga Compensatória) vs. Ciclo de Vida Não Bloqueante
- **Criação com lembrete ativado (`calendarReminder.enabled === true`):** comportamento **fail-closed / tudo-ou-nada** para eliminar falso entendimento de que o lembrete foi criado:
  1. **Pré-validação antes de gravar no banco:** quando há parcelas pendentes, valida se a conexão existe, está `ACTIVE` e obtém um `access_token` válido (`ensureValidAccessToken`). Se falhar (`DISCONNECTED` ou `REAUTH_REQUIRED`), rejeita imediatamente antes de qualquer escrita no PostgreSQL (`422` com `code: 'GOOGLE_CALENDAR_REAUTH_REQUIRED'`).
  2. **Execução com compensação:** cria a conta no PostgreSQL e agenda todos os eventos no Google Calendar. Se **qualquer** evento falhar (ou ocorrer erro inesperado), executa compensação imediata: remove no Google Calendar os eventos parciais já criados nessa tentativa (best-effort) e remove a conta recém-criada (incluindo eventual pagamento criado na mesma operação) no PostgreSQL, retornando erro estruturado (`502` com `code: 'GOOGLE_CALENDAR_REMINDER_FAILED'` ou `422` com `code: 'GOOGLE_CALENDAR_REAUTH_REQUIRED'`). O formulário web permanece aberto com os dados intactos e oferece botão de 1 clique `"Desmarcar lembrete"` para o usuário prosseguir sem ele se desejar.
- **Operações posteriores do ciclo de vida (`update`, `updateInstallment`, `appendInstallments`, `createPayment`, `deletePayment`, `delete`, `deleteInstallment`):** permanecem **não bloqueantes** (concluem a transação no PostgreSQL primeiro e sincronizam em `try/catch`), pois falhas externas posteriores ou tokens expirados de outro membro não devem impedir o registro de pagamentos ou ajustes financeiros; vínculos com falha ficam marcados como `FAILED`/`REAUTH_REQUIRED` com botão `"Reenviar lembrete"`.
- **Cross-member:** Ao alterar/quitar/estornar/excluir uma parcela, `CalendarReminderSyncService` busca todos os `CalendarReminderEvent` vinculados àquela parcela dentro do mesmo `organizationId` e sincroniza cada um usando o token do respectivo `userId` titular. Nenhum dado da conexão Google do titular é exposto ao usuário que executou a ação.
- **Quitação (`PAID`):** Atualiza o evento com título prefixado por `[PAGO] ` e `reminders: { useDefault: false, overrides: [] }`. Em estorno (`delete-payment`), restaura título sem `[PAGO] `, saldo atualizado e `overrides` originais.
- **Falha externa / `invalid_grant`:** Marca o vínculo como `FAILED` (ou `REAUTH_REQUIRED` + atualiza `connection.status = REAUTH_REQUIRED`) e retorna metadata opcional na resposta de criação (`calendarReminderSummary`) para o frontend exibir toast informativo sem falhar a mutation principal.

### 6. Contratos HTTP Backend
Sob `/api/integrations/google-calendar` (todos autenticados com JWT, exceto `GET /callback` que valida `state` assinado):
- `GET /status`: retorna estado da conexão, `googleEmail`, `calendarName` e preferências padrão (sem tokens).
- `POST /connect-url`: gera URL de autorização OAuth 2.0 + PKCE (recebe `timeZone` opcional do navegador).
- `GET /callback`: processa retorno do Google, cria/garante agenda dedicada, persiste tokens criptografados e redireciona para `${FRONTEND_URL}/integrations?status=connected|error`.
- `PATCH /preferences`: atualiza `timeZone`, `defaultReminderHour`, `defaultOffsetsMinutes`, `defaultMethod`, `autoEnableOnCreate`.
- `DELETE /disconnect`: recebe `{ removeFutureEvents?: boolean }`, remove eventos futuros se solicitado, revoga token no Google (best-effort) e remove a conexão.
- `POST /reminders/:id/retry`: reenvia manualmente um `CalendarReminderEvent` com `FAILED` (validando `organizationId` do contexto + `userId` autenticado).

Payload opcional nos DTOs `CreatePayableDto` e `CreateReceivableDto`:
```ts
calendarReminder?: {
  enabled: boolean;
  reminderHour?: string;      // "HH:mm", fallback para preferência do usuário
  offsetsMinutes?: number[];  // 1..5 itens, cada um 0..40320
  method?: 'POPUP' | 'EMAIL' | 'BOTH';
}
```
E nas consultas de parcelas (`query-payables`, `query-receivables`), projetar um campo leve `calendarReminder?: { id, syncStatus, reminderHour, offsetsMinutes, lastError }` filtrado pelo `userId` autenticado + `organizationId`.

### 7. Arquitetura Web (`frontend/`, Modo `Operate`)
- **Feature `frontend/src/features/integrations/`**: `IntegrationsPage.tsx`, `GoogleCalendarCard.tsx`, `ReminderOffsetsSelector.tsx`, `useGoogleCalendarIntegration.ts`, `integrationsService.ts`.
- **Navegação**: entrada `"Integrações"` no menu do usuário em `MainLayout.tsx` (acessível a todos os papéis).
- **`AccountFormDialog.tsx`**:
  - Usa `useGoogleCalendarIntegration()` (com `refetchOnWindowFocus: true`).
  - Seção compacta `CalendarReminderSection` logo após parcelamento e antes de `Observações` / baixa inline.
  - Desabilitada automaticamente quando todas as parcelas estão selecionadas na baixa imediata.
  - Link `"Conectar Google Calendar"` abre `/integrations` em nova aba (`target="_blank" rel="noopener noreferrer"`) preservando o formulário e `isDirty`.
- **Listagem de parcelas**: ícone discreto (`EventAvailable` / `EventBusy`) com tooltip e botão `"Reenviar lembrete"` quando `syncStatus === 'FAILED'`.

## Risks / Trade-offs

- **[Modo Testing no Google Cloud Console expira refresh tokens em 7 dias]** → Documentar na configuração de ambiente a necessidade de publicar o app OAuth em modo Production e tratar `invalid_grant` graciosamente via estado `REAUTH_REQUIRED` + fluxo rápido de reconexão.
- **[Latência ao criar contas com muitas parcelas (ex.: 12x–24x)]** → Executar chamadas `events.insert` com concorrência limitada (ex.: 4 paralelas) e timeout total controlado; caso exceda o limite ou ocorra `429`, parcelas restantes ficam como `FAILED` com reenvio manual em 1 clique sem travar o salvamento da conta.
- **[Exclusão manual da agenda dedicada pelo usuário no Google]** → Interceptar `404` no `calendarId`, recriar automaticamente `"PayTrack — Vencimentos"` e reexecutar a inserção uma vez.
- **[Chave de criptografia ausente em ambiente local/CI]** → Quando `GOOGLE_OAUTH_CLIENT_ID` não estiver configurado, o endpoint `/status` retorna `configured: false` e a UI exibe estado informativo sem quebrar o boot da aplicação nem testes E2E existentes.

## Migration Plan

1. Adicionar migração Prisma versionada criando os enums (`GoogleCalendarConnectionStatus`, `CalendarReminderMethod`, `CalendarSyncStatus`, `CalendarAccountType`) e tabelas (`user_google_calendar_connections`, `calendar_reminder_events`).
2. Configurar variáveis de ambiente no backend (`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_CALENDAR_OAUTH_REDIRECT_URI`, `GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY`) e registrar a URI de callback no Google Cloud Console.
3. Rollback seguro: como a integração é aditiva e não altera o fluxo principal de contas/pagamentos, desativar as variáveis de ambiente ou reverter o deploy mantém todas as operações financeiras intactas.
