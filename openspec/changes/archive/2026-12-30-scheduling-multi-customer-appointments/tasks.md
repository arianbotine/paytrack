# Tasks

## 1. Schema e Migração Prisma com Backfill

- [x] 1.1 Adicionar os modelos `AppointmentParticipant` e `AppointmentSeriesCustomer` e o campo `appointmentParticipantId` (`@unique`) em `Receivable` (substituindo a unicidade 1:1 de `appointmentId` por índice simples) no `backend/prisma/schema.prisma`, criando migração Prisma versionada com backfill SQL dos agendamentos, séries e contas vinculadas existentes e verificando `npx prisma validate` e `npx prisma generate`.

## 2. Backend — Agendamentos, Séries e Presença por Participante

- [x] 2.1 Atualizar DTOs em `backend/src/modules/appointments/dto/appointment.dto.ts` para aceitar `customerIds` (com fallback compatível para `customerId`) e adicionar DTO/endpoint `PATCH /api/appointments/:id/participants/:participantId/status` no `appointments.controller.ts`.
- [x] 2.2 Atualizar `backend/src/modules/appointments/appointments.service.ts` para validar isolamento multi-tenant de todos os clientes, criar/editar participantes em agendamentos avulsos e séries (`SINGLE` e `THIS_AND_FOLLOWING`, protegendo participantes com `Receivable` vinculada), sincronizar status em agendamentos de 1 cliente e validar `NO_SHOW` individual somente quando `agora >= startsAt`, verificando com testes unitários (`cd backend && npm test -- appointments`).

## 3. Backend — Rastreabilidade Financeira por Participante

- [x] 3.1 Atualizar o fluxo de criação/consulta de Contas a Receber (`backend/src/modules/receivables/`) para aceitar `appointmentParticipantId` (resolvendo automaticamente o único participante quando apenas `appointmentId` for informado em agendamentos individuais), impedir duplicidade por participante (`409 Conflict`), bloquear modos de conta única compartilhada (`SINGLE_PACKAGE` / `PERIODIC_RECURRENCE`) na criação de série com 2+ clientes e manter rastreabilidade bidirecional, verificando com `cd backend && npm test -- receivables` e `npm run build`.

## 4. Frontend — Formulário, Cards e Drawer Multi-Cliente

- [x] 4.1 Atualizar `frontend/src/features/appointments/types/index.ts`, `services/appointmentsService.ts` e `hooks/useAppointments.ts` para suportar `participants`, `customerIds` e mutação de status individual por participante.
- [x] 4.2 Atualizar `AppointmentFormDialog.tsx` para seleção múltipla de clientes (`Autocomplete multiple`, mínimo 1) preservando a fluidez de 1 cliente e ajustando opções de cobrança em séries multi-cliente, e atualizar `CalendarViews.tsx` para exibir nomes condensados (`Ana Silva +2`) e selo financeiro consolidado (`2/3 cobrados` / `Pago`), verificando `cd frontend && npm run build`.
- [x] 4.3 Atualizar `AppointmentDetailDrawer.tsx` e a integração com `ReceivableFormDialog` para manter o layout enxuto em agendamentos individuais e exibir a seção de participantes com controles rápidos de presença e ações financeiras individuais (`Gerar conta a receber` / `Abrir conta`) em agendamentos com 2+ clientes, seguindo as diretrizes da skill `impeccable` no modo Operate e verificando nos temas claro/escuro e mobile web.

## 5. Verificação Integrada

- [x] 5.1 Executar build e suíte de testes de backend e frontend (`cd backend && npm run build && npm test -- appointments receivables` e `cd frontend && npm run build`) garantindo ausência de regressões em agendamentos individuais, multi-cliente e contas a receber vinculadas.
