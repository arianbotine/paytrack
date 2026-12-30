# Design: Séries Recorrentes de Agendamentos e Cobrança Desacoplada

## Context

Veja [proposal.md](./proposal.md) para a motivação e escopo de negócio.

Atualmente no PayTrack:
- `Appointment` (em `backend/prisma/schema.prisma`) representa um agendamento isolado com `organizationId`, `customerId`, `startsAt`, `endsAt`, `status`, `isOverbook` e relação opcional 1:1 com `Receivable` via `Receivable.appointmentId @unique`.
- `AppointmentsService` (`backend/src/modules/appointments/appointments.service.ts`) já calcula disponibilidade cruzando expediente semanal (`OrganizationAvailabilityRule`), bloqueios (`OrganizationAvailabilityBlock`) e agendamentos ativos (`SCHEDULED`, `CONFIRMED`, `COMPLETED`), impedindo sobreposição entre agendamentos ativos (`409 Conflict`).
- `AccountRecurrence` (`backend/src/modules/recurrences/`) já implementa séries financeiras recorrentes (`WEEKLY`, `BIWEEKLY`, `MONTHLY`, etc.) com *lazy catch-up*, cancelamento irreversível e exibição agrupada em Contas a Receber.
- O frontend em `frontend/src/features/appointments/` opera em modo web responsivo (Desktop + Mobile Web) com `AppointmentFormDialog`, `CalendarViews`, `AppointmentDetailDrawer` e integração com `ReceivableFormDialog`.

## Goals / Non-Goals

**Goals:**
- Modelar séries recorrentes na Agenda (`AppointmentSeries`) mantendo 100% de compatibilidade com agendamentos avulsos (`seriesId = null`).
- Reaproveitar integralmente `Receivable` (parcelamento e baixa) e `AccountRecurrence` (cobrança periódica) para desacoplar a cadência da Agenda da cadência financeira.
- Garantir validação atômica de conflitos e bloqueios com etapa explícita de prévia antes de persistir séries ou extensões.
- Manter a UX do fluxo avulso intacta (zero cliques extras) e apresentar indicadores discretos e escaneáveis para séries recorrentes no calendário e no Drawer.

**Non-Goals:**
- Não implementar *lazy catch-up* infinito na Agenda (séries na Agenda têm término definido + ação explícita de extensão).
- Não criar entidade de "Pacote de Créditos" sem datas marcadas (agendamentos avulsos consumindo saldo de crédito).
- Não alterar automaticamente valores, parcelas ou status no financeiro ao cancelar/remarcar sessões da Agenda.
- Não incluir suporte no aplicativo mobile nativo (`mobile/` e `bff-mobile/`) nesta entrega.

## Decisions

### 1. Modelagem de dados: `AppointmentSeries` + vínculos opcionais em `Appointment`, `Receivable` e `AccountRecurrence`

**Decisão:** Criar a tabela `appointment_series` e adicionar colunas opcionais nas entidades existentes via migração Prisma versionada:

```prisma
enum AppointmentSeriesBillingMode {
  NONE
  PER_APPOINTMENT
  PERIODIC_RECURRENCE
  SINGLE_PACKAGE
}

enum AppointmentSeriesEndType {
  OCCURRENCE_COUNT
  UNTIL_DATE
}

model AppointmentSeries {
  id                  String                       @id @default(uuid())
  organizationId      String                       @map("organization_id")
  customerId          String                       @map("customer_id")
  weekdays            Int[]                        // 0 (Dom) .. 6 (Sab)
  startTime           String                       @map("start_time") // "HH:mm" no fuso da org
  durationMinutes     Int                          @map("duration_minutes")
  timezone            String                       @default("America/Sao_Paulo")
  startDate           DateTime                     @map("start_date") @db.Date
  endType             AppointmentSeriesEndType     @map("end_type")
  endDate             DateTime?                    @map("end_date") @db.Date
  plannedOccurrences  Int                          @map("planned_occurrences")
  notes               String?
  billingMode         AppointmentSeriesBillingMode @default(NONE) @map("billing_mode")
  createdAt           DateTime                     @default(now()) @map("created_at")
  updatedAt           DateTime                     @updatedAt @map("updated_at")

  organization      Organization       @relation(...)
  customer          Customer           @relation(...)
  appointments      Appointment[]
  receivable        Receivable?
  accountRecurrence AccountRecurrence?
}
```

Campos adicionais:
- `Appointment`: `seriesId String? @map("series_id")` e `seriesOccurrenceIndex Int? @map("series_occurrence_index")`, com `@@unique([seriesId, seriesOccurrenceIndex])` e índice em `[organizationId, seriesId, startsAt]`.
- `Receivable`: `appointmentSeriesId String? @unique @map("appointment_series_id")` (mutuamente exclusivo com `appointmentId` na camada de validação de aplicação).
- `AccountRecurrence`: `appointmentSeriesId String? @unique @map("appointment_series_id")` (válido apenas quando `accountType = RECEIVABLE`).

**Alternativas consideradas:**
- *Tabela pivô N:N (`appointment_receivables`):* rejeitada por adicionar complexidade desnecessária de agregação e ambiguidade de ownership; como uma série tem no máximo 1 cobrança fechada (`Receivable`) ou 1 cobrança periódica (`AccountRecurrence`), FK única `appointmentSeriesId` em cada uma é simples, indexável e garante unicidade no banco.
- *Copiar regras de recorrência para dentro de `Appointment`:* rejeitada por dificultar extensão da série, resumo no Drawer e vínculo financeiro único.

### 2. Geração de datas em 2 etapas: Prévia stateless + Confirmação atômica

**Decisão:** Expor endpoints separados:
- `POST /api/appointments/series/preview` (e `POST /api/appointments/series/:id/extend/preview`): calcula todas as datas candidatas no fuso da organização (`timezone`), cruza com `OrganizationAvailabilityRule`, `OrganizationAvailabilityBlock` e `Appointment` ativos, e retorna lista estruturada com status de cada data (`AVAILABLE`, `CONFLICT`, `OUTSIDE_AVAILABILITY`) e metadados do conflito/bloqueio.
- `POST /api/appointments/series` (e `POST /api/appointments/series/:id/extend`): recebe a regra + decisões do usuário para exceções (ex.: `skipConflicts`, `compensateSkippedConflicts`, `overbookDates[]` ou `skippedDates[]`), revalida tudo dentro de `prisma.$transaction`, e cria a série + agendamentos + (opcionalmente) a cobrança vinculada de forma atômica.

**Racional:** Evita criação parcial silenciosa, respeita o teto máximo de `100` sessões por operação e garante que condições de corrida entre prévia e confirmação falhem limpo com `409 Conflict`.

### 3. Reaproveitamento dos casos de uso existentes para cobrança desacoplada

**Decisão:**
- **`NONE`:** cria apenas `AppointmentSeries` + `Appointment[]`. Posteriormente, o usuário pode vincular uma cobrança pelo Drawer da série (`SINGLE_PACKAGE` via `ReceivableFormDialog` com `appointmentSeriesId`, `PERIODIC_RECURRENCE` via fluxo de criação de `AccountRecurrence` com `appointmentSeriesId`, ou `1:1` por sessão).
- **`SINGLE_PACKAGE`:** invoca `CreateReceivableUseCase` (estendido para aceitar `appointmentSeriesId`, validando que pertence à mesma organização e mesmo `customerId`, e atualizando `series.billingMode = SINGLE_PACKAGE`).
- **`PERIODIC_RECURRENCE`:** invoca o serviço de criação de `AccountRecurrence` (estendido para aceitar `appointmentSeriesId`, validando organização/cliente e atualizando `series.billingMode = PERIODIC_RECURRENCE`).
- **`PER_APPOINTMENT`:** cria 1 `Receivable` por sessão gerada (com `appointmentId` e `totalInstallments = 1`), mantendo rastreabilidade 1:1 existente.

**Proteção contra duplicidade:** Quando `series.billingMode` for `SINGLE_PACKAGE` ou `PERIODIC_RECURRENCE`, `CreateReceivableUseCase` rejeita criação de `Receivable` com `appointmentId` pertencente àquela série (`409 Conflict`).

### 4. Escopo de edição e cancelamento (`SINGLE` vs `THIS_AND_FOLLOWING`)

**Decisão:**
- Os endpoints de atualização/cancelamento de agendamento aceitam parâmetro opcional `scope: 'SINGLE' | 'THIS_AND_FOLLOWING'` (padrão `'SINGLE'`).
- Para `'THIS_AND_FOLLOWING'`:
  - Afeta apenas agendamentos da mesma `seriesId` com `startsAt >= target.startsAt` e status em `['SCHEDULED', 'CONFIRMED']` (nunca altera `COMPLETED`, `CANCELLED` ou `NO_SHOW`).
  - No caso de remarcação de horário/duração, aplica o deslocamento (ou novo horário + duração) a todas as ocorrências elegíveis após validar ausência de conflito ativo para todo o conjunto em transação.
  - No caso de cancelamento, registra `status = CANCELLED`, `cancelledAt` e `cancelReason` em todas as ocorrências elegíveis, sem tocar em `Receivable` ou `AccountRecurrence`.

### 5. Direção de UX/UI (Modo Operate — `impeccable`)

- **Hierarquia e zero regressão para avulso:** `AppointmentFormDialog` abre em `Atendimento único` por padrão. Um controle segmentado compacto (`Único` | `Recorrente`) no topo alterna para os campos de recorrência (chips de dias da semana `Seg..Dom`, término por `Nº de sessões` ou `Até data`, e botão/etapa de prévia).
- **Prévia escaneável de exceções:** Quando todas as datas estão livres, exibe resumo compacto (`12 sessões livres entre 05/01 e 30/01`) sem exigir rolagem desnecessária; quando há conflitos ou bloqueios, destaca apenas as exceções no topo com ações claras (`Pular conflitos`, `Compensar no final`, `Permitir encaixe`).
- **Cards do calendário sem ruído visual:** Mantém a barra lateral semântica de status intacta. Agendamentos de série ganham um indicador compacto `3/12` (em dígitos tabulares) e o selo financeiro já existente reflete:
  - `SINGLE_PACKAGE`: status da conta da série (`A receber`, `Parcial`, `Pago`).
  - `PERIODIC_RECURRENCE`: chip discreto `Cobrança • <Frequência>` (ex.: `Cobrança • Semanal`), deixando próximo vencimento e histórico detalhado no `AppointmentDetailDrawer`.
- **Drawer de detalhes:** Exibe card compacto de contexto da série (dias, horário, progresso, link para financeiro da série, ação `Estender série`). Ao acionar `Editar / Remarcar` ou `Cancelar` em um agendamento de série, oferece seletor claro de escopo (`Apenas esta sessão` | `Esta e as próximas`), mantendo o aviso destacado de proteção financeira quando houver cobrança vinculada.
- **Responsividade Mobile Web:** Mantém diálogos em `fullScreen` com rodapé fixo, alvos de toque confortáveis nos chips de dias da semana e inputs com fonte mínima `16px`.

## Risks / Trade-offs

- **[Conflito concorrente entre prévia e confirmação]** → Revalidação completa dentro de `prisma.$transaction` no endpoint de criação/extensão, retornando `409 Conflict` com as datas conflitantes sem criar registros parciais.
- **[Remarcação em lote (`THIS_AND_FOLLOWING`) mudando dias da semana vs. apenas horário]** → Nesta entrega, `THIS_AND_FOLLOWING` ajusta horário/duração/observações preservando as datas das sessões futuras (ou deslocamento consistente); mudanças estruturais de dias da semana podem ser feitas cancelando futuras e criando/estendendo nova série, evitando lógica frágil de reencaixe de calendário.
- **[Sobrecarga de consultas na listagem da Agenda]** → Carregar resumo da série (`seriesId`, `seriesOccurrenceIndex`, `plannedOccurrences`, `billingMode`, resumo de `receivable`/`accountRecurrence`) via `include` enxuto na query de listagem de agendamentos, mantendo índices em `[organizationId, seriesId, startsAt]` e `[organizationId, startsAt, endsAt]`.
- **[Divergência de contagem `3/12` após cancelamentos ou extensões]** → Exibir `seriesOccurrenceIndex` sobre o total de ocorrências da série (`plannedOccurrences` atualizado na extensão), preservando o índice histórico de cada sessão mesmo que alguma intermediária seja cancelada.

## Migration Plan

1. Criar migração Prisma versionada (`prisma migrate dev --name add_appointment_series_and_billing_links`) adicionando os enums, tabela `appointment_series`, colunas nullable `series_id` e `series_occurrence_index` em `appointments`, e `appointment_series_id` nullable/unique em `receivables` e `account_recurrences`.
2. Como todas as novas colunas são opcionais (`NULL` por padrão), a migração é 100% retrocompatível com dados existentes e sem downtime para agendamentos avulsos.
3. Rollback, se necessário antes de uso em produção, consiste em remover as colunas nullable e a tabela `appointment_series`.
