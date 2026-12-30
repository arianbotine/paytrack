# Design: Múltiplos Clientes por Agendamento e Série na Agenda

## Context

Veja `proposal.md` para motivação e escopo. Hoje no PayTrack (`backend/prisma/schema.prisma`), `Appointment.customerId` e `AppointmentSeries.customerId` são FKs simples obrigatórias, e `Receivable.appointmentId` possui restrição `@unique` (1:1). Além disso, no domínio contábil do PayTrack (`PRODUCT.md`), toda `Receivable` pertence estritamente a um único `customerId` com precisão `Decimal(15,2)`.

## Goals / Non-Goals

**Goals:**
- Permitir 1..N clientes em um mesmo `Appointment` e `AppointmentSeries` mantendo 1 card limpo na grade da Agenda.
- Suportar presença individual (`AppointmentStatus`) e faturamento individual (`Receivable`) por participante em agendamentos multi-cliente.
- Garantir migração sem perda de dados (backfill automático de todos os agendamentos, séries e contas vinculadas existentes) e zero regressão de UX para agendamentos com 1 cliente.

**Non-Goals:**
- Gestão de salas, equipamentos ou limite numérico de capacidade por recurso/sala (peso de ERP).
- Divisão automática de uma única `Receivable` entre vários clientes/devedores (uma `Receivable` continua pertencendo a 1 único `customerId`).
- Alteração de módulos mobile/BFF neste ciclo (escopo focado na Agenda web e backend).

## Decisions

### 1. Modelagem relacional com `AppointmentParticipant` e `AppointmentSeriesCustomer`
- **Decisão:**
  - Criar `AppointmentParticipant`: `(id, organizationId, appointmentId, customerId, status AppointmentStatus @default(SCHEDULED), cancelledAt, cancelReason, createdAt, updatedAt)` com `@@unique([appointmentId, customerId])` e índices por `(organizationId, appointmentId)` e `(organizationId, customerId)`.
  - Criar `AppointmentSeriesCustomer`: `(id, organizationId, seriesId, customerId, createdAt)` com `@@unique([seriesId, customerId])`.
  - Em `Receivable`: adicionar `appointmentParticipantId String? @unique @map("appointment_participant_id")` referenciando `AppointmentParticipant(id)` (`onDelete: SetNull`) e remover a constraint `@unique` de `Receivable.appointmentId` (mantendo o índice não-único em `appointmentId` para rastreabilidade e consultas rápidas por agendamento).
  - Manter `Appointment.customerId` e `AppointmentSeries.customerId` inicialmente como cliente primário (primeiro da lista) durante a transição ou torná-los opcionais/sincronizados com o primeiro participante para preservar retrocompatibilidade de leituras/filtros existentes até completa migração dos consumidores.
- **Alternativa considerada:** Permitir múltiplos `Appointment` sobrepostos no mesmo horário (Modelo B — capacidade > 1). Rejeitada porque degrada a legibilidade da `WeekGridView`, duplica esforço de cadastro para aulas em grupo e exige configuração de capacidade por horário.

### 2. Sincronização de status (1 cliente vs 2+ clientes)
- **Decisão:**
  - Quando o agendamento possui **1 participante**: atualizar o status do agendamento atualiza automaticamente o status do único participante (e vice-versa), mantendo o contrato atual sem ruído de UI.
  - Quando o agendamento possui **2+ participantes**:
    - O endpoint `PATCH /api/appointments/:id/participants/:participantId/status` atualiza a presença individual (aplicando a mesma regra de `NO_SHOW` apenas quando `agora >= startsAt`).
    - Cancelar o agendamento inteiro (`PATCH /api/appointments/:id/status` com `CANCELLED`) marca o agendamento e os participantes ainda não concluídos como `CANCELLED`, liberando o horário e preservando integralmente quaisquer `Receivable` já vinculadas aos participantes.
    - O agendamento só deixa de ocupar o horário na detecção de conflitos quando o próprio agendamento estiver `CANCELLED` ou `NO_SHOW` (ou quando todos os participantes estiverem `CANCELLED`/`NO_SHOW`).

### 3. Contratos de API e retrocompatibilidade
- **Decisão:**
  - `CreateAppointmentDto`, `UpdateAppointmentDto`, `PreviewAppointmentSeriesDto` e `CreateAppointmentSeriesDto` passam a aceitar `customerIds: string[]` (`ArrayMinSize(1)`), aceitando opcionalmente `customerId` legado como fallback normalizado para `[customerId]` para não quebrar clientes/testes existentes imediatamente.
  - `CreateReceivableDto` passa a aceitar `appointmentParticipantId?: string` (além de `appointmentId`, que em agendamentos de 1 cliente resolve automaticamente o único participante).
  - Todas as consultas filtradas por `customerId` (`GET /api/appointments?customerId=...`) passam a consultar via `participants: { some: { customerId } }` dentro do `organizationId` autenticado.

### 4. UX na Agenda (`impeccable` — modo Operate)
- **Formulário (`AppointmentFormDialog`):** substituir o `Autocomplete` simples por `Autocomplete` com `multiple` (`Clientes`, mínimo 1), mantendo a altura compacta quando há 1 cliente e exibindo chips removíveis quando há 2+. No modo série com 2+ clientes, manter `NONE` como padrão e desabilitar `SINGLE_PACKAGE` e `PERIODIC_RECURRENCE` com explicação curta em português (pois cada conta a receber pertence a 1 único cliente).
- **Cards (`CalendarViews.tsx`):**
  - 1 cliente: exibe `customer.name` exatamente como hoje.
  - 2 clientes: exibe `Ana Silva, Bruno Costa` (com `noWrap`/ellipsis).
  - 3+ clientes: exibe `Ana Silva +2` e chip/subtítulo discreto `3 clientes` na `DayTimelineView` e `AppointmentListView`.
  - Selo financeiro consolidado para 2+ clientes: `Pago` (todos os participantes com conta paga), `X/N cobrados` (cobrança parcial entre participantes) ou `Sem cobrança` (nenhum cobrado, omitido se cancelado).
- **Drawer (`AppointmentDetailDrawer.tsx`):**
  - 1 cliente: layout atual preservado.
  - 2+ clientes: seção **Participantes (N)** com cada cliente em linha limpa exibindo contato discreto, chip de status individual, ações rápidas de presença (`Confirmar`, `Concluir`, `Faltou`, `Cancelar`) e estado/botão financeiro individual (`Gerar conta` ou `Abrir conta` com valor).

## Risks / Trade-offs

- **[Migração de dados existentes com `Receivable.appointmentId` único]** → A migração SQL deve criar os registros em `appointment_participants` para todos os `appointments` existentes, criar `appointment_series_customers` para todas as `appointment_series` existentes, preencher `receivables.appointment_participant_id` com o participante correspondente de cada `receivable.appointment_id` existente e só então remover o índice único antigo de `receivables.appointment_id`.
- **[Edição de participantes com escopo `THIS_AND_FOLLOWING` quando já há `Receivable` vinculada]** → Ao remover um cliente de sessões futuras de uma série, nunca excluir participantes que já possuam `Receivable` vinculada (marcar o participante como `CANCELLED` ou alertar o usuário), preservando 100% da integridade financeira.
- **[Aumento de densidade no Drawer em mobile web]** → Agrupar ações de presença e botão financeiro em linhas compactas por participante com alvos de toque confortáveis, sem exigir modais aninhados desnecessários.

## Migration Plan

1. Criar migração Prisma versionada em `backend/prisma/migrations/` com:
   - Criação de `appointment_participants` e `appointment_series_customers`.
   - Backfill SQL determinístico a partir de `appointments.customer_id` e `appointment_series.customer_id`.
   - Adição de `receivables.appointment_participant_id`, backfill via join com `appointment_participants` por `(appointment_id, customer_id)`, adição do índice único em `appointment_participant_id` e substituição do índice único de `receivables.appointment_id` por índice simples.
2. Validar migração em banco local de desenvolvimento e executar testes unitários + E2E de agendamentos e contas a receber.
