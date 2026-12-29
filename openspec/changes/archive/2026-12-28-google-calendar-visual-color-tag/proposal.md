# Proposal

## Why

A agenda dedicada criada pelo PayTrack no Google Calendar (`calendar.app.created`) recebe uma cor definida pelo próprio usuário dentro do Google Calendar, mas sincronizar essa cor via API exigiria ampliar o consentimento OAuth para escopos sensíveis (`calendar.calendarlist` / `calendar`). Permitir que o usuário selecione manualmente uma cor da paleta oficial de agendas do Google Calendar como etiqueta visual no PayTrack cria identidade visual consistente entre os eventos no Google Calendar e as contas/parcelas sincronizadas no PayTrack — além de desassociar o indicador "Na agenda" do verde genérico já usado para status financeiro "Pago" — sem alterar o escopo OAuth nem comprometer a privacidade.

## What Changes

- **Persistência da etiqueta visual de cor no backend**: adicionar campo opcional `calendarColor` em `UserGoogleCalendarConnection` via migração Prisma versionada, validado contra a paleta canônica das 24 cores de agenda do Google Calendar (ou `null` para o padrão do sistema), exposto em `GET /integrations/google-calendar/status` e atualizado em `PATCH /integrations/google-calendar/preferences` sem chamadas adicionais à Google Calendar API.
- **Seletor da paleta do Google Calendar em `/integrations`**: evoluir o bloco de identidade da agenda no card conectado do Google Calendar (desktop e mobile web) com seletor inline/expansível das 24 cores oficiais de agenda do Google Calendar (nomes em português) + opção "Padrão do sistema", microcopy transparente deixando explícito que a configuração é apenas visual no PayTrack (não altera a cor no Google Calendar) e prévia ao vivo dos indicadores desktop e mobile.
- **Espelhamento visual nas contas, parcelas e fluxos de lembrete (Web Desktop + Mobile Web)**: refletir a cor escolhida nos indicadores de contas e parcelas sincronizadas (`AccountCalendarBadge`, `InstallmentCalendarBadge`), nos diálogos de adição individual/lote e recorrência (`AddAccountCalendarReminderDialog`, `SubscribeRecurrenceCalendarDialog`) e na seção de lembrete da criação de conta (`CalendarReminderSection`), garantindo contraste acessível (WCAG AA) e preservando integralmente a semântica âmbar/vermelha para estados de erro e reconexão (`REAUTH_REQUIRED`, `FAILED`).
- **Fora de escopo**: nenhuma alteração no aplicativo nativo `mobile/`, nenhuma mudança nos escopos OAuth (`calendar.app.created`) e nenhuma escrita ou leitura remota de cor na Google Calendar API.

## Capabilities

### New Capabilities

_(Nenhuma — o comportamento evolui a capacidade já existente de lembretes no Google Calendar.)_

### Modified Capabilities

- `google-calendar-reminders`: adicionar configuração manual de etiqueta visual de cor da agenda (paleta de 24 cores do Google Calendar) nas preferências pessoais em `/integrations` e refletir essa identidade visual nos indicadores e diálogos web (desktop e mobile web) de contas, parcelas e recorrências sincronizadas.

## Impact

- **Banco de dados (`backend/prisma/`)**: nova coluna opcional `calendar_color` (`VARCHAR(7)`) em `user_google_calendar_connections` com migração versionada.
- **Backend (`backend/src/modules/integrations/google-calendar/` e `backend/src/infrastructure/database/repositories/`)**: constante/validador da paleta de 24 cores, DTO `UpdateGoogleCalendarPreferencesDto`, contrato `GoogleCalendarStatusResponse`, `GoogleCalendarOAuthService` e `GoogleCalendarConnectionsRepository`.
- **Frontend Web (`frontend/src/features/integrations/` e superfícies consumidoras)**: constante compartilhada da paleta de 24 cores com nomes em português, novo componente seletor da paleta do Google Calendar, ajustes em `GoogleCalendarCard`, `AccountCalendarBadge`, `InstallmentCalendarBadge`, `CalendarReminderSection`, `AddAccountCalendarReminderDialog`, `SubscribeRecurrenceCalendarDialog`, `integrationsService` e testes unitários.
- **Segurança / OAuth / Multi-tenancy**: escopo OAuth permanece estritamente `https://www.googleapis.com/auth/calendar.app.created`; a cor é preferência pessoal vinculada a `userId` em `UserGoogleCalendarConnection`.
