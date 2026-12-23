# Proposal

## Why

Atualmente, desconectar a integração pessoal do Google Calendar remove apenas os vínculos locais e (opcionalmente) eventos futuros, deixando a agenda secundária criada no Google intacta — o que gera agendas duplicadas a cada nova conexão. Além disso, a tela `/integrations` apenas consulta o estado salvo no banco sem validar se o token e a agenda continuam saudáveis no Google, e o nome da agenda dedicada é fixo (`PayTrack — Vencimentos`), sem permitir personalização nem sinalização clara do nome escolhido pelo usuário.

## What Changes

- **Nome personalizável e sinalizado da agenda dedicada**:
  - Persistir `calendar_name` na conexão do usuário (`UserGoogleCalendarConnection`) via migração Prisma versionada, mantendo `"PayTrack — Vencimentos"` como valor padrão sugerido.
  - Permitir que o usuário edite o nome sugerido antes de iniciar o OAuth em `/integrations` e também renomeie a agenda nas preferências enquanto conectado (atualizando no Google via `PATCH /calendars/{calendarId}`).
  - Destacar claramente o nome da agenda gerenciada no card de `/integrations`, no aviso pós-conexão e no diálogo de desconexão.
  - Reutilizar o `calendarName` salvo ao recriar a agenda automaticamente e sincronizar alterações de nome feitas diretamente no Google Calendar.
- **Desconexão limpa com exclusão da agenda dedicada**:
  - **BREAKING (comportamento da desconexão)**: ao desconectar em `/integrations`, o diálogo deixa de oferecer a opção de manter a agenda e informa explicitamente que a agenda gerenciada e todos os eventos nela (futuros e histórico) serão removidos no Google para evitar duplicações futuras.
  - O backend exclui a agenda dedicada (`DELETE /calendars/{calendarId}`) antes de revogar o `refresh_token`, com fallback best-effort para remoção de eventos futuros em caso de falha inesperada e feedback claro na UI caso a remoção remota não tenha sido possível (ex.: acesso já revogado).
- **Validação ativa, auto-recuperação e consistência bilateral ao acessar `/integrations`**:
  - Introduzir endpoint dedicado `POST /integrations/google-calendar/validate` acionado automaticamente ao entrar em `/integrations` (e manualmente via botão **"Verificar conexão"**), mantendo `GET /integrations/google-calendar/status` leve para as telas de Contas a Pagar/Receber.
  - Validar de fato as credenciais e a existência da agenda no Google (`GET /calendars/{calendarId}`), forçando uma tentativa de renovação do `refresh_token` caso o `access_token` em cache retorne `401`.
  - Auto-recuperar estados recuperáveis: renovar token silenciosamente, restaurar `REAUTH_REQUIRED` para `ACTIVE` se o token voltar a responder, recriar a agenda com o `calendarName` salvo em `404/410` e sincronizar o nome da agenda se alterado no Google.
  - Reconciliar consistência bilateral: reenviar lembretes em `PENDING`/`FAILED`/`REAUTH_REQUIRED`, detectar via listagem da agenda dedicada eventos de parcelas em aberto (`PENDING`/`PARTIAL`) removidos manualmente no Google e recriá-los automaticamente, e limpar vínculos órfãos de parcelas já quitadas (`PAID`) sem recriar eventos passados.
  - Exibir na UI de `/integrations` feedback claro e diferenciado por causa: estado discreto de validação, resumo informativo quando houver auto-recuperação/reconciliação, alerta de autorização expirada/revogada com CTA **"Reconectar Google Calendar"** e alerta separado de indisponibilidade transitória com **"Tentar validar novamente"** sem corromper o status `ACTIVE`.

## Capabilities

### New Capabilities

_(Nenhuma — todas as mudanças estendem e refinam a capacidade existente `google-calendar-reminders`.)_

### Modified Capabilities

- `google-calendar-reminders`: adiciona personalização e persistência do nome da agenda dedicada (pré-conexão, renomeação e sincronização bilateral do nome), altera o fluxo de desconexão para excluir a agenda dedicada e todos os seus eventos no Google, e adiciona validação ativa com auto-recuperação e reconciliação bilateral de lembretes em aberto ao acessar `/integrations`.

## Impact

- **Banco de dados (`backend/prisma/`)**: nova coluna `calendar_name` (`VarChar(120)`, default `'PayTrack — Vencimentos'`) em `user_google_calendar_connections` com migração Prisma versionada.
- **Backend (`backend/src/modules/integrations/google-calendar/` e `backend/src/infrastructure/database/repositories/`)**:
  - `GoogleCalendarApiClient`: novos métodos `getCalendar`, `updateCalendar`, `deleteCalendar` e `listCalendarEventIds`.
  - `GoogleCalendarOAuthService`: suporte a `calendarName` no `OAuthStatePayload`, criação/recriação/renomeação da agenda, `disconnect` com exclusão da agenda antes da revogação, e `validateConnection` com retry de refresh forçado.
  - `CalendarReminderSyncService` e `CalendarReminderEventsRepository`: método de reconciliação bilateral por usuário (ressincronização de lembretes `PENDING`/`FAILED`/`REAUTH_REQUIRED`, recriação de eventos em aberto ausentes no Google e limpeza de vínculos órfãos `PAID`).
  - `GoogleCalendarController` e DTOs: novo `POST /integrations/google-calendar/validate`, `calendarName` em `CreateConnectUrlDto`, `UpdateGoogleCalendarPreferencesDto` e `GoogleCalendarStatusResponse`, além de resposta enriquecida em `DELETE /disconnect`.
- **Frontend (`frontend/src/features/integrations/`)**:
  - `GoogleCalendarCard.tsx`, `IntegrationsPage.tsx`, `useGoogleCalendarIntegration.ts` e `integrationsService.ts`: campo de nome da agenda pré-preenchido antes da conexão e editável nas preferências, destaque visual da agenda gerenciada, diálogo de desconexão atualizado, validação automática ao montar `/integrations`, botão **"Verificar conexão"** e alertas diferenciados por resultado de validação/recuperação.
- **Testes**: atualização e ampliação dos testes unitários do backend (`google-calendar-oauth.service.spec.ts`, `google-calendar-api.client.spec.ts`, `calendar-reminder-sync.service.spec.ts`) e verificação de build do backend e frontend.
