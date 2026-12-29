# Design

## Context

O PayTrack já possui isolamento multi-tenant baseado em `organizationId` derivado do token autenticado, configurações por organização em `organizations` (`GET/PATCH /api/organization` e `/organization-settings`), cadastro de clientes (`customers`), módulo refatorado de Contas a Receber (`backend/src/modules/receivables/` com use-cases e `TenantOwnershipValidator`) e formulário unificado de criação de contas (`AccountFormDialog` / `ReceivableFormDialog`) integrado à casca responsiva `mobile-web-shell`. Veja `proposal.md` para motivação e escopo.

## Goals / Non-Goals

**Goals:**
- Modelar agenda única por organização com suporte nativo a múltiplas faixas de expediente por dia, bloqueios de não atendimento (horário, dia ou período), cálculo determinístico de horários livres no fuso horário da organização e encaixe explícito (`isOverbook`).
- Garantir controle estrito da feature toggle `schedulingEnabled` exclusivamente por `OWNER` no backend e na UI, sem regredir o acesso de `ADMIN` às configurações de notificação.
- Reaproveitar `ReceivableFormDialog` e `CreateReceivableUseCase` com extensão mínima (`appointmentId`), preservando contratos financeiros (`Decimal(15,2)`, UTC/ISO) e regras de baixa/parcelamento existentes.
- Entregar UX coerente com o modo `Operate` (`impeccable`) tanto no desktop (`>= 900px`) quanto no mobile web (`< 900px`).

**Non-Goals:**
- Suporte a múltiplos profissionais, salas ou recursos concorrentes por organização (o modelo atual é agenda única por organização).
- Alterações em `mobile/` (Expo) ou `bff-mobile/`.
- Sincronização de agendamentos com Google Calendar (a integração existente continua focada em lembretes de vencimento de contas).
- Cancelamento ou estorno automático de Contas a Receber ao cancelar um agendamento.

## Decisions

### 1. Modelagem Prisma e migração versionada
- **Campos em `Organization`:**
  - `schedulingEnabled Boolean @default(false) @map("scheduling_enabled")`
  - `schedulingDefaultDurationMinutes Int @default(60) @map("scheduling_default_duration_minutes")`
  - `schedulingTimeZone String @default("America/Sao_Paulo") @map("scheduling_time_zone") @db.VarChar(64)`
  - *Alternativa considerada:* criar tabela `organization_scheduling_settings` separada. Rejeitada porque a flag precisa estar disponível no `GET /api/organization` e no contexto da sessão/layout sem joins extras; os três campos escalares em `organizations` mantêm o padrão já adotado para `notificationLeadDays` e `showOverdueNotifications`.
- **Novos modelos:**
  - `SchedulingAvailabilityRule` (`scheduling_availability_rules`): `id`, `organizationId`, `dayOfWeek Int` (`0=Dom .. 6=Sáb`), `startTime String @db.VarChar(5)` (`HH:mm`), `endTime String @db.VarChar(5)` (`HH:mm`), `createdAt`, `updatedAt`. Índice composto `[organizationId, dayOfWeek]`.
  - `SchedulingBlock` (`scheduling_blocks`): `id`, `organizationId`, `startsAt DateTime`, `endsAt DateTime`, `allDay Boolean @default(false)`, `reason String?`, `createdAt`, `updatedAt`. Índice `[organizationId, startsAt, endsAt]`.
  - `Appointment` (`appointments`) + enum `AppointmentStatus` (`SCHEDULED`, `CONFIRMED`, `COMPLETED`, `CANCELLED`, `NO_SHOW`): `id`, `organizationId`, `customerId`, `startsAt DateTime`, `endsAt DateTime`, `status AppointmentStatus @default(SCHEDULED)`, `notes String?`, `isOverbook Boolean @default(false) @map("is_overbook")`, `cancelledAt DateTime?`, `cancelReason String?`, `createdAt`, `updatedAt`. Índices `[organizationId, startsAt, endsAt]`, `[organizationId, status, startsAt]`, `[customerId]`.
- **Vínculo 1:1 em `Receivable`:**
  - `appointmentId String? @unique @map("appointment_id")` com relação `appointment Appointment? @relation(fields: [appointmentId], references: [id], onDelete: SetNull)` e índice `[organizationId, appointmentId]`.
  - *Por que a FK fica em `Receivable` e não em `Appointment`?* Porque `Receivable` é criado opcionalmente depois (ou nunca) e `onDelete: SetNull` garante que a remoção eventual de um agendamento nunca apaga dados financeiros; além disso, `@unique` no PostgreSQL permite múltiplos `NULL` e garante unicidade 1:1 em nível de banco.

### 2. Autorização granular para `schedulingEnabled` e Guard de módulo
- Em `OrganizationsController.update` (`PATCH /api/organization`), que permanece `@Roles(UserRole.OWNER, UserRole.ADMIN)` para não quebrar edição de notificações por `ADMIN`, o controller/service recebe o `role` do `@CurrentUser()` e valida: se `updateDto.schedulingEnabled !== undefined` e `role !== UserRole.OWNER`, lança `ForbiddenException('Apenas proprietários podem ativar ou desativar o módulo de agendamentos')`.
- Novo guard `SchedulingEnabledGuard` aplicado no `AppointmentsController`: consulta `organization.schedulingEnabled` para o `organizationId` do token e lança `ForbiddenException('O módulo de agendamentos não está ativado para esta organização')` quando `false`.
- No frontend, um hook compartilhado `useOrganizationSettings` (baseado em TanStack Query com chave `['organization', 'settings']`, já invalidada ao trocar de organização) alimenta `MainLayout` (exibição do item `Agenda`), o guard da rota `/appointments` e a `OrganizationSettingsPage`.

### 3. Motor de disponibilidade, fuso horário e validação de conflitos
- Todas as datas/horas de `Appointment` e `SchedulingBlock` são persistidas e trafegadas em **UTC/ISO** na API.
- As regras semanais (`startTime`/`endTime` em `HH:mm`) são interpretadas no `schedulingTimeZone` da organização (`Intl.DateTimeFormat` / utilitário dedicado sem dependência pesada, ou `date-fns-tz` caso já exista no projeto) para converter cada janela local do dia consultado em intervalos UTC `[startUtc, endUtc]`.
- **Algoritmo de cálculo de slots (`GET /api/appointments/availability`):**
  1. Carrega regras semanais do `dayOfWeek` da data consultada no fuso da organização.
  2. Carrega bloqueios (`SchedulingBlock`) e agendamentos ativos (`status IN (SCHEDULED, CONFIRMED, COMPLETED)`) que intersectam o dia em UTC.
  3. Subtrai bloqueios e agendamentos ativos das janelas de expediente.
  4. Fatiamento em slots de `durationMinutes` (padrão = `schedulingDefaultDurationMinutes`) alinhados ao passo de 30 min (ou `durationMinutes` quando menor).
- **Validação em criação/remarcação (dentro de transação):**
  1. Verifica sobreposição com qualquer agendamento ativo (`startsAt < newEnd && endsAt > newStart`, excluindo o próprio `id` na edição) -> sempre `409 Conflict`.
  2. Verifica se `[newStart, newEnd]` está integralmente contido em uma janela do expediente semanal e livre de `SchedulingBlock`. Se não estiver:
     - Se `allowOutsideAvailability !== true`, retorna `422 Unprocessable Entity` (ou `400` com código estruturado `OUTSIDE_AVAILABILITY`) informando o motivo (*fora do expediente* ou *bloqueio de não atendimento*).
     - Se `allowOutsideAvailability === true`, persiste com `isOverbook = true`.

### 4. Integração não disruptiva com `Receivables`
- `CreateReceivableDto` ganha `appointmentId?: string` (`@IsUUID()`, `@IsOptional()`).
- `CreateReceivableUseCase` valida dentro da mesma `TransactionManager.run`:
  - Se `appointmentId` foi informado: verifica que o agendamento pertence à `organizationId`, pertence ao mesmo `customerId` da conta, não está `CANCELLED` e ainda não possui `Receivable` vinculado (tratando também erro de unicidade `P2002` como `409 Conflict`).
- `ReceivableQueryService` e `ReceivableDataTransformerService` incluem um resumo leve de `appointment` (`id`, `startsAt`, `endsAt`, `status`) quando presente.
- No frontend, `ReceivableFormDialog` aceita uma prop opcional `initialAppointment?: { id: string; customerId: string; startsAt: string; endsAt: string; notes?: string | null }` que pré-preenche `AccountFormDialog` (cliente, primeiro vencimento = data local do agendamento, observação sugerida) e envia `appointmentId` no payload sem alterar o fluxo padrão de criação manual.

### 5. Arquitetura de UI (`frontend/src/features/appointments/`)
- Segue o modo `Operate` do `impeccable` e o design system MUI atual (`#2563eb`, `#f8fafc`, `#ffffff`, Inter):
  - **Desktop (`>= 900px`):** `CalendarToolbar` (`< Hoje >`, seletor `Dia | Semana | Mês | Lista`, `Disponibilidade`, `+ Novo agendamento`), grade horária própria em CSS Grid/MUI (evitando bibliotecas pesadas de calendário com estilos conflitantes com MUI e dark mode) e `AppointmentDetailDrawer` lateral (380px).
  - **Mobile Web (`< 900px`):** `MobileDayStrip` (7 dias com indicadores de ocupado/bloqueado) + `DayTimelineView` vertical com slots livres clicáveis e `ListView`; formulários e detalhes abrem em `Dialog fullScreen` com `fontSize >= 16px` nos inputs e rodapé fixo, conforme `mobile-web-shell`.
  - **Empty state inicial:** quando a organização ativa o módulo mas ainda não tem `SchedulingAvailabilityRule`, exibe um banner/estado inicial leve com botão direto para configurar expediente (com preset rápido *"Seg–Sex 08:00–12:00 e 14:00–18:00"* em 1 clique).

## Risks / Trade-offs

- **Conversão de fuso horário em regras semanais e horário de verão** → Centralizar toda conversão de `schedulingTimeZone` <-> UTC em um utilitário puro testado com casos de borda (virada de dia UTC vs. `America/Sao_Paulo`, bloqueios `allDay` e períodos multi-dia).
- **Condição de corrida em dois agendamentos simultâneos no mesmo horário** → Executar a checagem de conflito e o `create`/`update` dentro de `TransactionManager` com validação consistente; documentar índice em `[organizationId, startsAt, endsAt]` e tratar conflitos com `409 Conflict`.
- **Complexidade visual em grade de calendário customizada (especialmente dark mode e mobile)** → Construir a grade sobre tokens do tema MUI (`background.paper`, `divider`, `primary.lighter`, `success.lighter`, `warning.lighter`) e separar a renderização desktop (grade semanal) da renderização mobile web (timeline diária + lista).
- **Desativação da toggle após uso** → Bloquear apenas novas operações em `/api/appointments/**` e ocultar menu/rota, sem apagar dados históricos e mantendo a renderização resiliente do selo em Contas a Receber (exibe texto de origem sem link quebrado quando o módulo estiver desligado).

## Migration Plan

1. Criar e aplicar migração Prisma versionada (`npx prisma migrate dev --name add_customer_scheduling`) adicionando campos em `organizations`, novas tabelas de agendamento e `receivables.appointment_id` (todas colunas novas com default seguro ou nullable, 100% retrocompatível com dados existentes).
2. Publicar backend (`organizations`, `appointments`, extensão de `receivables`) com `schedulingEnabled` iniciando em `false` para todas as organizações existentes (zero impacto até o `OWNER` ativar).
3. Publicar frontend com a nova feature `appointments`, toggle em `/organization-settings` e integração em `ReceivableFormDialog`/`ReceivablesTable`.
4. **Rollback:** caso necessário desativar rapidamente, basta desligar `schedulingEnabled` na organização (sem perda de dados financeiros); rollback de código não quebra contas a receber já criadas.
