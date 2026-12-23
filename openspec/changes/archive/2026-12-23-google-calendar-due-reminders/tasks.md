# Tasks

## 1. Banco de Dados e Configuração de Ambiente

- [x] 1.1 Adicionar os enums (`GoogleCalendarConnectionStatus`, `CalendarReminderMethod`, `CalendarSyncStatus`, `CalendarAccountType`) e os modelos `UserGoogleCalendarConnection` e `CalendarReminderEvent` (com índices, chaves únicas por `(userId, installmentId)` e `organizationId`) em `backend/prisma/schema.prisma`, gerar migração Prisma versionada e verificar com `npx prisma validate` e `npx prisma generate` em `backend/`.
- [x] 1.2 Documentar as novas variáveis de ambiente (`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_CALENDAR_OAUTH_REDIRECT_URI`, `GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY`) em `backend/.env.example` e nos guias aplicáveis, garantindo fallback gracioso (`configured: false`) quando ausentes; verificar que `cd backend && npm run build` compila sem erros.

## 2. Backend — Módulo de Integração Google Calendar (OAuth, Criptografia e API v3)

- [x] 2.1 Implementar o utilitário de criptografia autenticada AES-256-GCM para tokens OAuth (encrypt/decrypt com IV aleatório e validação de chave) e verificar com testes unitários em Vitest cobrindo criptografia, descriptografia e rejeição de payload adulterado.
- [x] 2.2 Implementar o cliente da Google Calendar API v3 (criação da agenda dedicada `"PayTrack — Vencimentos"`, `events.insert`, `events.patch`, `events.delete`, renovação automática de `access_token`, recriação transparente em `404` da agenda e detecção de `invalid_grant`) e verificar com testes unitários simulando respostas da API do Google.
- [x] 2.3 Implementar `GoogleCalendarOAuthService` (geração de URL OAuth 2.0 com escopo `https://www.googleapis.com/auth/calendar.app.created`, `access_type=offline`, `prompt=consent`, PKCE e `state` assinado; callback; revogação/desconexão com remoção opcional de eventos futuros) e `GoogleCalendarController` sob `/api/integrations/google-calendar` (`GET /status`, `POST /connect-url`, `GET /callback`, `PATCH /preferences`, `DELETE /disconnect`, `POST /reminders/:id/retry`) com DTOs validados (`0..40320` min, `1..5` overrides, `HH:mm`, fuso IANA), registrando o módulo em `AppModule`; verificar com testes unitários do controller e service (incluindo isolamento multi-tenant no retry e ausência de tokens nas respostas).

## 3. Backend — Sincronização do Ciclo de Vida em Contas e Pagamentos

- [x] 3.1 Implementar `CalendarReminderSyncService` para formatar eventos com horário configurável (`start.dateTime`/`end.dateTime` de 30 min, `reminders.useDefault: false`, `extendedProperties.private`, identificação da organização e valor em `R$`), executar criação/atualização/quitação (`[PAGO] ` + `overrides: []`)/estorno/exclusão de forma não bloqueante com concorrência limitada e suporte a atualizações cross-member na mesma organização; verificar com testes unitários cobrindo cada transição de status e falha externa (`FAILED` e `REAUTH_REQUIRED`).
- [x] 3.2 Estender `CreatePayableDto` e `CreateReceivableDto` com o campo opcional `calendarReminder` e conectar `CalendarReminderSyncService` nos use-cases de `payables` e `receivables` (`create`, `update`, `update-installment`, `append-installments`, `delete`, `delete-installment`), ignorando parcelas nascidas `PAID` via baixa imediata e projetando `calendarReminder` filtrado por `(organizationId, userId)` nas consultas de listagem; verificar com testes unitários dos use-cases alterados.
- [x] 3.3 Conectar `CalendarReminderSyncService` nos use-cases de `payments` (`create-payment` para baixa parcial/total e `delete-payment` para estorno), garantindo sincronização cross-member e preservação total da transação financeira em caso de erro no Google; verificar com testes unitários de `payments` e testes E2E em `backend` (`npm test` e `npm run test:e2e` nos specs afetados).

## 4. Frontend Web — Página Pessoal `/integrations` e Navegação

- [x] 4.1 Criar a feature `frontend/src/features/integrations/` (`integrationsService.ts`, `useGoogleCalendarIntegration.ts` com `refetchOnWindowFocus: true`, `ReminderOffsetsSelector.tsx`, `GoogleCalendarCard.tsx`, `IntegrationsPage.tsx`) cobrindo estados `DISCONNECTED` (onboarding transparente de privacidade), `ACTIVE` (preferências padrão: horário, fuso detectado, 1–5 antecedências, canal e `autoEnableOnCreate`), `REAUTH_REQUIRED` (botão `"Reconectar"`), `configured: false` e diálogo de desconexão com opção sobre eventos futuros; verificar com `cd frontend && npm run build`.
- [x] 4.2 Registrar a rota protegida `/integrations` no roteador web e adicionar a entrada `"Integrações"` no menu do perfil em `frontend/src/shared/components/Layout/MainLayout.tsx` acessível a todos os papéis, tratando parâmetros de retorno `?status=connected|error` com feedback via `GlobalNotification`; verificar renderização, acessibilidade de controles e fluxo completo sem erros de TypeScript.

## 5. Frontend Web — Lembrete Inline no `AccountFormDialog` e Indicador nas Parcelas

- [x] 5.1 Criar a seção inline compacta `CalendarReminderSection` e integrá-la em `frontend/src/shared/components/AccountFormDialog.tsx` (e tipos/payloads de `PayableFormDialog` e `ReceivableFormDialog`), respeitando `autoEnableOnCreate`, presets e personalização inline (1–5 overrides), contagem tabular de eventos a criar, abertura de `/integrations` em nova aba sem perder `isDirty` quando desconectado, aviso não bloqueante em `REAUTH_REQUIRED`, desabilitação explicativa quando todas as parcelas forem baixadas na criação e reset correto em `"Criar e nova"`; verificar com testes de componente/build do frontend.
- [x] 5.2 Exibir indicador discreto de status do lembrete nas listagens/cards de parcelas (ícone + tooltip com horário/antecedência ou erro) com ação direta `"Reenviar lembrete"` (`POST /api/integrations/google-calendar/reminders/:id/retry`) para vínculos `FAILED`, além de toast informativo quando a conta for salva com falha parcial no Google Calendar; verificar com `cd frontend && npm run build`.

## 6. Validação Integrada Final

- [x] 6.1 Executar validação completa dos pacotes afetados (`cd backend && npm run build && npm test` e `cd frontend && npm run build`) e revisar conformidade com `openspec validate google-calendar-due-reminders`, garantindo zero regressões nos fluxos existentes de contas e pagamentos.

## 7. Robustez Atômica na Criação com Lembrete (Fail-Closed)

- [x] 7.1 Implementar pré-validação de autorização (`preflightForCreation`) e modo estrito/compensatório em `CalendarReminderSyncService`, `PayablesService.create` e `ReceivablesService.create` (limpando eventos parciais no Google e revertendo a conta/pagamento recém-criados no PostgreSQL em caso de qualquer falha quando `calendarReminder.enabled === true`, retornando códigos estruturados `GOOGLE_CALENDAR_REAUTH_REQUIRED` / `GOOGLE_CALENDAR_REMINDER_FAILED`) e verificar com testes unitários cobrindo pré-validação, falha parcial com compensação e rollback.
- [x] 7.2 Exibir alerta inline explícito de erro em `AccountFormDialog` / `CalendarReminderSection` quando a criação falhar por motivo do Google Calendar (mantendo o modal aberto e os dados preenchidos, deixando claro que a conta não foi salva, e oferecendo ação direta `"Desmarcar lembrete"` e link `"Reconectar"` quando aplicável) e verificar com `cd backend && npm run build && npm test`, `cd frontend && npm run build` e `openspec validate google-calendar-due-reminders`.
