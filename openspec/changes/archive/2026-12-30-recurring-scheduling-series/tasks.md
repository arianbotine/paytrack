# Tasks

## 1. Modelo de Dados e Migração Prisma

- [x] 1.1 Adicionar enums `AppointmentSeriesBillingMode` e `AppointmentSeriesEndType`, modelo `AppointmentSeries`, campos opcionais `seriesId` / `seriesOccurrenceIndex` em `Appointment` e `appointmentSeriesId` (`@unique`) em `Receivable` e `AccountRecurrence` em `backend/prisma/schema.prisma`, verificando validade com `cd backend && npx prisma validate`.
- [x] 1.2 Gerar migração Prisma versionada (`add_appointment_series_and_billing_links`) e regenerar o Prisma Client, verificando sucesso com `cd backend && npx prisma generate && npm run build`.

## 2. Backend — Séries Recorrentes na Agenda (`appointments`)

- [x] 2.1 Implementar utilitário de cálculo de ocorrências recorrentes no fuso da organização (dias da semana, término por quantidade ou data limite, teto de `100` sessões, compensação de conflitos pulados e classificação `AVAILABLE` / `CONFLICT` / `OUTSIDE_AVAILABILITY`), cobrindo casos de borda e fuso horário com testes unitários em `backend/src/modules/appointments/utils/` (`cd backend && npm test -- availability`).
- [x] 2.2 Criar DTOs e endpoints `POST /api/appointments/series/preview` e `POST /api/appointments/series` no módulo `appointments` com revalidação atômica de conflitos em transação, proteção RBAC (`OWNER`/`ADMIN`) e isolamento por `organizationId`, verificando com testes unitários em `appointments.service.spec.ts`.
- [x] 2.3 Implementar endpoints `POST /api/appointments/series/:id/extend/preview` e `POST /api/appointments/series/:id/extend` mantendo numeração sequencial e limite de `100` novas sessões, cobrindo extensão válida e conflitos em `appointments.service.spec.ts`.
- [x] 2.4 Estender atualização e cancelamento de agendamentos para suportar `scope: 'SINGLE' | 'THIS_AND_FOLLOWING'` (preservando sessões anteriores e `COMPLETED`, validando sobreposição de todo o lote em remarcação e preservando lançamentos financeiros), verificando com testes unitários em `appointments.service.spec.ts`.
- [x] 2.5 Enriquecer as respostas de listagem e detalhe de agendamentos com metadados resumidos da série (`seriesId`, `seriesOccurrenceIndex`, `plannedOccurrences`, `weekdays`, `billingMode` e resumo financeiro da série), verificando com `cd backend && npm test -- appointments && npm run build`.

## 3. Backend — Cobrança Desacoplada e Rastreabilidade (`receivables` e `recurrences`)

- [x] 3.1 Estender `CreateReceivableUseCase` e DTOs de `receivables` para aceitar `appointmentSeriesId` (validando `organizationId`, mesmo `customerId`, exclusividade mútua com `appointmentId` e bloqueio `409 Conflict` de cobrança 1:1 em sessão de série já coberta por `SINGLE_PACKAGE` ou `PERIODIC_RECURRENCE`), verificando com testes unitários em `backend/src/modules/receivables/`.
- [x] 3.2 Estender criação e consulta de `AccountRecurrence` no módulo `recurrences` para aceitar `appointmentSeriesId` (somente `RECEIVABLE`, validando `organizationId` e `customerId`) e atualizar `AppointmentSeries.billingMode = PERIODIC_RECURRENCE`, verificando com testes unitários no módulo `recurrences`.
- [x] 3.3 Integrar criação opcional de cobrança (`NONE`, `PER_APPOINTMENT`, `SINGLE_PACKAGE`, `PERIODIC_RECURRENCE`) na criação de série de agendamentos dentro de transação segura e expor dados de origem da série nas consultas de Contas a Receber e Recorrências, verificando com `cd backend && npm test && npm run build`.

## 4. Frontend — Agenda Recorrente e Prévia de Conflitos (`frontend/src/features/appointments`)

- [x] 4.1 Atualizar tipos, serviços e hooks (`types.ts`, `appointmentsService.ts`, `useAppointments.ts`) para suportar prévia, criação, extensão e edição/cancelamento com escopo de séries recorrentes, verificando compilação com `cd frontend && npm run build`.
- [x] 4.2 Evoluir `AppointmentFormDialog` (seguindo `impeccable` em modo Operate) mantendo `Atendimento único` como padrão e adicionando seletor `Único | Recorrente`, seleção de dias da semana, término definido, etapa de prévia/resolução de exceções (pular/compensar conflitos e confirmar encaixe em bloqueios) e seleção opcional do modo de cobrança da série, verificando responsividade desktop/mobile web e `cd frontend && npm run build`.
- [x] 4.3 Atualizar `CalendarViews` para exibir indicador discreto de série/progresso (ex.: `3/12` em dígitos tabulares) e selo financeiro limpo para `SINGLE_PACKAGE` e `PERIODIC_RECURRENCE` sem poluir cards avulsos ou quebrar tema claro/escuro, verificando com `cd frontend && npm run build`.
- [x] 4.4 Evoluir `AppointmentDetailDrawer` para exibir resumo da série, links para o financeiro da série, ação `Estender série` (com prévia), ações de vinculação financeira posterior (`Pacote único` ou `Cobrança periódica`), seletor de escopo (`Apenas esta sessão` | `Esta e as próximas`) na edição/cancelamento e aviso destacado de proteção financeira, verificando com `cd frontend && npm run build`.

## 5. Frontend — Rastreabilidade em Contas a Receber (`frontend/src/features/receivables`)

- [x] 5.1 Estender `ReceivableFormDialog` e o fluxo de criação de recorrência financeira para aceitar pré-preenchimento com `appointmentSeriesId` a partir da Agenda (cliente, observação contextual da série e bloqueio de troca de cliente), verificando com `cd frontend && npm run build`.
- [x] 5.2 Exibir selo de origem de série da Agenda nas listagens/detalhes de Contas a Receber (tanto conta única/pacote quanto linha agrupada de série recorrente) com navegação direta para `/appointments`, verificando com `cd frontend && npm run build`.

## 6. Verificação Integrada

- [x] 6.1 Validar fluxo ponta a ponta (criação avulsa preservada, criação de série `Seg/Qua/Sex` com conflito pulado/compensado, vinculação de cobrança periódica toda sexta e de pacote fechado, cancelamento com escopo preservando o financeiro e extensão de série) executando `cd backend && npm test && npm run build` e `cd frontend && npm run build`.
