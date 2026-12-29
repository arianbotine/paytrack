# Tasks

## 1. Regras de domínio no Backend (NO_SHOW temporal e cobrança em CANCELLED)

- [x] 1.1 Validar corte temporal de `NO_SHOW` (`agora >= startsAt`) em `backend/src/modules/appointments/appointments.service.ts` (rejeitando agendamentos futuros com `BadRequestException` em português) e cobrir os cenários de futuro e passado/presente em `appointments.service.spec.ts`; verificar com `cd backend && npm test -- appointments.service.spec.ts`
- [x] 1.2 Remover o bloqueio de status `CANCELLED` ao vincular `appointmentId` em `backend/src/modules/receivables/use-cases/create-receivable.use-case.ts` (mantendo validação de tenant, cliente e unicidade 1:1) e atualizar `receivable-tenant-isolation.spec.ts`; verificar com `cd backend && npm test -- receivable-tenant-isolation.spec.ts`

## 2. Fluxo de remarcação e ações no Drawer e Dialog (Frontend)

- [x] 2.1 Ler `.agents/skills/impeccable/reference/craft-floor.md`, ajustar `frontend/src/features/appointments/types.ts` com helper `isActiveAppointmentStatus` e mapeamento semântico `APPOINTMENT_STATUS_ACCENT_COLOR`, e atualizar `AppointmentDetailDrawer.tsx` para: (a) exibir `Faltou` apenas quando `agora >= startsAt`, (b) exibir `Remarcar em novo horário` em agendamentos `NO_SHOW` e `CANCELLED` em vez de `Editar / Remarcar`, e (c) liberar `Gerar conta a receber` também para `CANCELLED` sem conta vinculada; verificar com `cd frontend && npm run build`
- [x] 2.2 Estender `AppointmentFormDialog.tsx` e `AppointmentsPage.tsx` para suportar criação pré-preenchida a partir de um agendamento `NO_SHOW` ou `CANCELLED` (mantendo cliente, duração e observações, exibindo aviso contextual de que o registro original será preservado e criando um novo agendamento via `POST /api/appointments`); verificar com `cd frontend && npm run build`

## 3. Liberação de slots inativos e estilo visual dos cards (Frontend — `impeccable`)

- [x] 3.1 Atualizar `WeekGridView`, `DayTimelineView` e `AppointmentListView` em `frontend/src/features/appointments/components/CalendarViews.tsx` para: (a) renderizar barra lateral esquerda discreta (`3px`–`4px`) com a cor semântica do status nos temas claro e escuro, (b) aplicar tratamento visual mais contido para cards `CANCELLED` e `NO_SHOW`, (c) omitir `"Sem cobrança"` em cards `CANCELLED` mas exibir o selo financeiro quando houver conta vinculada, e (d) manter o horário clicável para criar novo agendamento em `WeekGridView` e `DayTimelineView` sempre que não houver agendamento ativo no slot; verificar com `cd frontend && npm run build`

## 4. Verificação integrada

- [x] 4.1 Executar validações finais de backend (`cd backend && npm run build && npm test -- appointments.service.spec.ts receivable-tenant-isolation.spec.ts`) e frontend (`cd frontend && npm run build`) e confirmar que não há erros de compilação ou regressões nos testes
