# Proposal

## Why

Hoje os alertas de vencimento do PayTrack existem apenas na central interna da aplicação, exigindo que o usuário abra o sistema para acompanhar o que vence. Conectar o Google Calendar pessoal do usuário e permitir agendar lembretes configuráveis direto na criação de contas a pagar e a receber leva a previsibilidade financeira para a rotina diária do usuário — onde ele já recebe notificações no celular e computador — mantendo os compromissos sincronizados com baixas e alterações para evitar alarmes de contas já pagas.

## What Changes

- **Conexão OAuth 2.0 pessoal com Google Calendar (agenda dedicada):** novo módulo backend de integrações com fluxo OAuth 2.0 Authorization Code + PKCE usando o escopo mínimo `https://www.googleapis.com/auth/calendar.app.created`, criando e gerenciando automaticamente a agenda secundária dedicada **"PayTrack — Vencimentos"** sem acessar eventos pessoais do usuário.
- **Preferências pessoais de lembrete (`/integrations`):** nova página pessoal acessível no menu do usuário web para conectar/reconectar/desconectar o Google Calendar e configurar padrões pessoais (horário dos eventos, fuso horário, antecedências padrão até 5 alertas, canal `popup`/`email` e ativação automática ao criar contas).
- **Lembrete configurável na criação de contas (`AccountFormDialog`):** opção inline compacta para gerar lembretes de vencimento na criação de Contas a Pagar e Contas a Receber, pré-preenchida com as preferências do usuário, permitindo ajustar antecedência por conta, respeitando parcelas e ignorando parcelas já quitadas via baixa imediata.
- **Sincronização resiliente do ciclo de vida:** vínculo persistido por parcela (`CalendarReminderEvent`) com isolamento multi-tenant (`organizationId` + `userId`), atualizando eventos no Google Calendar ao editar vencimento/valor/notas, registrar baixa parcial, quitar totalmente (atualizando título para `[PAGO] ...` e removendo alarmes), estornar pagamento, excluir conta/parcela ou adicionar parcelas — inclusive quando outro membro da organização executar a ação — sem nunca bloquear a operação financeira em caso de falha externa, oferecendo status visual e ação manual de reenvio.
- **Fora de escopo nesta etapa:** alterações no `bff-mobile/` e no aplicativo `mobile/`.

## Capabilities

### New Capabilities
- `google-calendar-reminders`: conexão OAuth 2.0 pessoal com Google Calendar usando agenda dedicada (`calendar.app.created`), gestão de preferências de notificação, criação de eventos de vencimento com overrides configuráveis, sincronização resiliente do ciclo de vida das parcelas (incluindo atualizações cross-member na organização) e controles web de gestão/reenvio.

### Modified Capabilities
- `accounts-web-creation-ux`: adição do controle inline opcional de lembrete no Google Calendar no formulário web de criação de Contas a Pagar e Contas a Receber, preservando compactação, baixa imediata, proteção de rascunho (`isDirty`) e acessibilidade.

## Impact

- **Banco de dados (`backend/prisma/`):** nova migração Prisma versionada adicionando tabelas `user_google_calendar_connections` e `calendar_reminder_events` e seus enums de status/canal.
- **Backend (`backend/src/`):** novo módulo de integrações Google Calendar (OAuth, criptografia AES-256-GCM de tokens, cliente Google Calendar API v3, serviço de sincronização e endpoints REST sob `/api/integrations/google-calendar`), além de hooks não bloqueantes nos use-cases de `payables`, `receivables` e `payments`.
- **Variáveis de ambiente (`backend/`):** `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_CALENDAR_OAUTH_REDIRECT_URI` e `GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY`.
- **Frontend Web (`frontend/src/`):** nova feature `integrations` (`/integrations`), entrada no menu do perfil em `MainLayout.tsx`, seção inline no `AccountFormDialog.tsx` e indicador/ação de reenvio nas listagens de parcelas.
