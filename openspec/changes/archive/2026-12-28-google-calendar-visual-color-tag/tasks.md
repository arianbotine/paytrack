# Tasks

## 1. Persistência e API Backend

- [x] 1.1 Adicionar coluna opcional `calendarColor String? @map("calendar_color") @db.VarChar(7)` ao modelo `UserGoogleCalendarConnection` em `backend/prisma/schema.prisma`, criar a migração Prisma versionada em `backend/prisma/migrations/` e regenerar o Prisma Client, verificando que `cd backend && npx prisma validate` e `npm run build` concluem sem erros.
- [x] 1.2 Definir a paleta canônica das 24 cores de agenda do Google Calendar e atualizar `UpdateGoogleCalendarPreferencesDto` (validação contra a paleta aceitando `null` e normalizando hex maiúsculo, com erro `400` em português para valores inválidos), `GoogleCalendarStatusResponse`, `GoogleCalendarConnectionsRepository` e `GoogleCalendarOAuthService` (`getStatus` e `updatePreferences`, sem chamadas à Google Calendar API), verificando com testes unitários em `google-calendar-oauth.service.spec.ts` (e validação de DTO) via `cd backend && npm test -- google-calendar`.

## 2. Paleta e Seletor Visual em `/integrations` (Web Desktop + Mobile Web)

- [x] 2.1 Atualizar o contrato de `GoogleCalendarStatusResponse` e `UpdateGoogleCalendarPreferencesPayload` em `frontend/src/features/integrations/services/integrationsService.ts` e criar `frontend/src/features/integrations/utils/googleCalendarColors.ts` com as 24 cores oficiais de agenda do Google Calendar (hexes normalizados, nomes em português e utilitário de contraste para ícone de seleção), verificando com testes unitários em `googleCalendarColors.test.ts` via `cd frontend && npx vitest run src/features/integrations/utils/googleCalendarColors.test.ts`.
- [x] 2.2 Criar os componentes reutilizáveis `CalendarColorDot` e `GoogleCalendarColorPicker` em `frontend/src/features/integrations/components/` (grade de 24 cores com `aria-label`/`aria-pressed`, opção "Padrão do sistema", microcopy honesta informando que não altera a agenda no Google, alvos táteis `>= 44px` no mobile web e prévia ao vivo dos badges desktop e mobile), aplicando `impeccable` (`reference/craft-floor.md`) antes da implementação e verificando via `cd frontend && npm run build`.
- [x] 2.3 Integrar o bloco de identidade da agenda (dot colorido + nome da agenda + nome da cor + seletor inline expansível `GoogleCalendarColorPicker`) em `frontend/src/features/integrations/components/GoogleCalendarCard.tsx` no estado conectado, conectado ao estado `isDirty` e ao fluxo de `Salvar alterações`, verificando via `cd frontend && npm run build`.

## 3. Identidade Visual nos Indicadores de Contas, Parcelas e Diálogos

- [x] 3.1 Atualizar `AccountCalendarBadge.tsx` e `InstallmentCalendarBadge.tsx` para refletir `calendarColor` e `calendarName` (lidos do cache de `useGoogleCalendarIntegration()` com suporte a props opcionais para prévia/testes) nos estados saudáveis (`synced`, `partial`, `SYNCED`) em desktop e mobile web com contraste WCAG AA garantido (dot sólido + recipiente neutro/tinte suave), preservando inalterados os estados de erro/reconexão (`REAUTH_REQUIRED`, `FAILED`, `PENDING`) e o visual padrão quando `calendarColor` for `null`, verificando com testes unitários e `cd frontend && npm run build`.
- [x] 3.2 Atualizar `CalendarReminderSection.tsx`, `AddAccountCalendarReminderDialog.tsx` e `SubscribeRecurrenceCalendarDialog.tsx` para exibir `CalendarColorDot` ao lado do nome da agenda de destino quando `calendarColor` estiver configurada, verificando via `cd frontend && npm run build`.

## 4. Verificação Integrada

- [ ] 4.1 Executar as validações de build e testes afetados (`cd backend && npm run build && npm test -- google-calendar` e `cd frontend && npm run build && npx vitest run src/features/integrations`) e validar visualmente em desktop e mobile web (em `/integrations` e nas listagens de contas) que a seleção de cor, prévia ao vivo, contraste em tons claros (ex.: Banana/Cidra) e preservação dos alertas de erro funcionam sem regressões.
