# Proposal: Múltiplos Clientes por Agendamento e Série na Agenda

## Why

Negócios de serviços como estúdios de Pilates, fisioterapia em grupo e clínicas frequentemente atendem mais de um paciente no mesmo horário (turmas ou duplas). Hoje a Agenda do PayTrack assume relação rígida 1:1 entre agendamento e cliente, impedindo registrar vários clientes no mesmo horário sem perder controle individual de presença/falta e rastreabilidade financeira por devedor.

## What Changes

- **Modelo de participantes por agendamento e série:**
  - Introduzir `AppointmentParticipant` (1..N clientes por `Appointment`) e `AppointmentSeriesCustomer` (1..N clientes por `AppointmentSeries`) via migração Prisma versionada com backfill automático dos agendamentos e séries existentes, preservando isolamento multi-tenant (`organizationId`) em todas as validações.
  - Permitir que cada participante de um agendamento possua status individual de presença (`SCHEDULED`, `CONFIRMED`, `COMPLETED`, `NO_SHOW`, `CANCELLED`) e vínculo financeiro próprio (`Receivable` individual por participante), mantendo sincronização transparente quando o agendamento tiver apenas 1 cliente.
- **Formulário, calendário e Drawer adaptados para 1 ou N clientes:**
  - Atualizar `AppointmentFormDialog` para seleção múltipla de clientes (`Clientes`, mínimo 1), preservando a agilidade do fluxo com 1 único cliente e permitindo adicionar ou remover participantes ao editar `"Apenas esta sessão"` ou `"Esta e as próximas"`.
  - Adaptar cards em `Semana`, `Dia`, `Mês` e `Lista` para exibir o nome único quando houver 1 cliente e formato condensado escaneável (ex.: `Ana Silva +2` / contagem de clientes) quando houver 2+ clientes.
  - Adaptar `AppointmentDetailDrawer` para exibir lista de participantes com controles rápidos de presença individual e bloco **Financeiro** por participante (com ação `"Gerar conta a receber"` e selo de status por cliente) quando houver 2+ clientes, preservando o layout enxuto atual para agendamentos individuais.
- **Rastreabilidade financeira preservada:**
  - **BREAKING (contrato interno de vínculo financeiro):** evoluir a vinculação entre `Receivable` e `Appointment` para suportar múltiplas contas a receber no mesmo agendamento (no máximo 1 `Receivable` por participante/cliente do agendamento), mantendo rastreabilidade bidirecional e proteção contra exclusão em cancelamentos.

## Capabilities

### New Capabilities

### Modified Capabilities
- `customer-scheduling`: estende o ciclo de vida de agendamentos, séries recorrentes, formulário, cards de calendário e Drawer de detalhes para suportar 1 ou mais clientes por agendamento com status individual de presença.
- `scheduling-receivable-traceability`: evolui a vinculação financeira para suportar 1 Conta a Receber por participante em agendamentos multi-cliente, selo financeiro consolidado no card, ações financeiras individuais no Drawer e regras de cobrança para séries multi-cliente.

## Impact

- **Banco de dados (`backend/prisma/`):** novas tabelas `appointment_participants` e `appointment_series_customers`, coluna `appointment_participant_id` (unique) em `receivables`, migração com backfill dos dados existentes e remoção/relaxamento da unicidade 1:1 de `appointment_id` em `receivables` onde aplicável.
- **Backend (`backend/src/modules/appointments/`, `backend/src/modules/receivables/`):** DTOs, serviços de agendamento/série, caso de uso de criação de conta a receber, validação multi-tenant de listas de clientes e testes unitários/E2E.
- **Frontend (`frontend/src/features/appointments/`, `frontend/src/features/receivables/`):** `AppointmentFormDialog.tsx`, `CalendarViews.tsx`, `AppointmentDetailDrawer.tsx`, `ReceivableFormDialog` (pré-preenchimento com participante), `types/index.ts` e serviços HTTP.
