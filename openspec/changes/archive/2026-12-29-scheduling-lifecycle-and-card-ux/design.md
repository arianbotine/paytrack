# Design

## Context

O módulo de agendamentos (`backend/src/modules/appointments/`, `backend/src/modules/receivables/` e `frontend/src/features/appointments/`) já implementa o ciclo de vida básico, cálculo de horários livres e vínculo 1:1 com Contas a Receber (ver `proposal.md` para motivação).

Duas particularidades do estado atual guiam este design:
1. O backend já define `ACTIVE_APPOINTMENT_STATUSES = [SCHEDULED, CONFIRMED, COMPLETED]`, logo `CANCELLED` e `NO_SHOW` já não bloqueiam conflitos de horário na API. Porém, as visões de calendário (`WeekGridView` e `DayTimelineView`) bloqueiam o clique de criação quando `cellAppointments.length > 0`, impedindo agendar em horários que só têm cards inativos.
2. O caso de uso `CreateReceivableUseCase` rejeita `appointment.status === AppointmentStatus.CANCELLED`, impedindo cobranças de cancelamento fora do prazo.

## Goals / Non-Goals

**Goals:**
- Garantir integridade temporal de `NO_SHOW` (`agora >= startsAt`) no backend e na UI.
- Permitir remarcação a partir de `CANCELLED` e `NO_SHOW` criando um novo agendamento independente sem alterar o registro original e mantendo o horário original utilizável na agenda.
- Viabilizar cobrança opcional (Conta a Receber 1:1) também em agendamentos `CANCELLED`, sem poluir cards cancelados sem cobrança.
- Elevar a escaneabilidade dos cards nas visões `Semana`, `Dia` e `Lista` seguindo os princípios `impeccable` para superfícies em modo **Operate** (precisão, contenção cromática e consistência).

**Non-Goals:**
- Não introduzir campo de vínculo lógico (`rescheduledFromId`) nem alterar o `schema.prisma` ou criar migrações de banco de dados.
- Não alterar a semântica de edição in-place de agendamentos ativos (`SCHEDULED`, `CONFIRMED`).
- Não introduzir regras automáticas de multa ou política de prazo de cancelamento (o usuário decide manualmente se gera a Conta a Receber).

## Decisions

### 1. Validação temporal de `NO_SHOW` com `Date.now()` em UTC
- **Decisão**: Em `AppointmentsService.updateStatus`, quando `dto.status === AppointmentStatus.NO_SHOW` e `existing.startsAt.getTime() > Date.now()`, lançar `BadRequestException` com mensagem em português (`"Não é possível marcar falta para um agendamento futuro. Utilize o cancelamento."`). No `AppointmentDetailDrawer`, calcular `hasStarted = new Date(appointment.startsAt).getTime() <= Date.now()` e exibir o botão `Faltou` somente quando `hasStarted` for verdadeiro (e status diferente de `NO_SHOW` e `CANCELLED`).
- **Alternativa considerada**: Permitir `NO_SHOW` para qualquer horário no mesmo dia (`data <= hoje`). Descartada por permitir registrar falta horas antes de o atendimento sequer começar, confundindo desistência antecipada com não comparecimento.

### 2. Remarcação de `CANCELLED` e `NO_SHOW` como fluxo de criação pré-preenchida
- **Decisão**: Em vez de criar um novo endpoint no backend, estender `AppointmentFormDialog` para aceitar um estado `rescheduleSource` (ou `prefill` contendo `customerId`, `durationMinutes` e `notes`) distinto de `editingAppointment`.
  - No `AppointmentDetailDrawer`, agendamentos `CANCELLED` ou `NO_SHOW` exibem o botão **`Remarcar em novo horário`** (no lugar de `Editar / Remarcar`), com texto auxiliar no formulário indicando que o agendamento anterior será preservado no histórico.
  - Ao submeter, o frontend chama o `POST /api/appointments` já existente, criando um novo registro `SCHEDULED` independente.
- **Alternativa considerada**: Criar um endpoint `POST /api/appointments/:id/reschedule` e adicionar `rescheduledFromId` no banco. Descartada porque o usuário confirmou que o vínculo lógico não é necessário (o cliente no card já permite identificação visual imediata) e evita migração desnecessária.

### 3. Liberação interativa de slots com cards inativos na UI
- **Decisão**: Introduzir um helper compartilhado `isActiveAppointmentStatus(status)` (`SCHEDULED`, `CONFIRMED`, `COMPLETED`) no frontend.
  - `WeekGridView`: uma célula é clicável para criar agendamento quando `!hasActiveAppointment` (mesmo que existam cards `CANCELLED`/`NO_SHOW`), exibindo um atalho discreto `+ Agendar` no hover ou no rodapé da célula quando há apenas cards inativos.
  - `DayTimelineView`: exibir os cards existentes da hora e, se `!hasActiveAppointment` (ou seja, só há `CANCELLED`/`NO_SHOW` naquela faixa), renderizar abaixo deles o slot clicável `+ Agendar` (respeitando se está dentro do expediente ou bloqueado).
- **Alternativa considerada**: Ocultar cards `CANCELLED`/`NO_SHOW` da grade. Descartada porque o requisito principal é manter o card visível no horário original para histórico e conferência de cobranças.

### 4. Cobrança em agendamentos `CANCELLED`
- **Decisão**: Remover a condição `if (appointment.status === AppointmentStatus.CANCELLED)` em `CreateReceivableUseCase`, mantendo intactas as validações de pertencimento à organização, correspondência de `customerId` e unicidade 1:1 (`appointment.receivable`). No `AppointmentDetailDrawer`, liberar o botão `Gerar conta a receber` sempre que `canCreateReceivable && !appointment.receivable`. Nos cards (`WeekGridView`, `DayTimelineView`, `AppointmentListView`), mostrar o chip financeiro em `CANCELLED` apenas quando `Boolean(appt.receivable)`.
- **Alternativa considerada**: Bloquear cobrança em `CANCELLED` e exigir mudança para `NO_SHOW`. Descartada porque cancelamentos fora do prazo ocorrem antes do horário de início (quando `NO_SHOW` não se aplica).

### 5. Anatomia visual dos cards (`impeccable` — modo Operate)
- **Decisão**: Criar um mapeamento centralizado de cores da barra lateral esquerda em `frontend/src/features/appointments/types.ts` (ex.: `APPOINTMENT_STATUS_ACCENT_COLOR`) usando tokens da paleta MUI para garantir contraste automático em tema claro e escuro:
  - `SCHEDULED` → `info.main`
  - `CONFIRMED` → `primary.main`
  - `COMPLETED` → `success.main`
  - `NO_SHOW` → `warning.main`
  - `CANCELLED` → `text.disabled` (neutro discreto, evitando vermelho agressivo que competiria com erros críticos)
- Aplicar borda esquerda de `3px` (na `WeekGridView` compacta) e `4px` (na `DayTimelineView` e `AppointmentListView`) integrada ao `borderRadius` do card (`borderLeftWidth`, `borderLeftColor`), mantendo o contorno de seleção (`primary.main` / `primary.lighter`) legível sem sobrepor a cor de status na lateral esquerda.
- Cards `CANCELLED` e `NO_SHOW` recebem superfície visual mais contida (fundo `action.hover` suave ou opacidade reduzida apenas no conteúdo secundário), garantindo que um novo card ativo no mesmo horário lidere a hierarquia visual.

## Risks / Trade-offs

- **Desvio de relógio cliente vs servidor na fronteira de `startsAt`** → A UI usa o relógio local para ocultar/mostrar o botão `Faltou`, mas o backend valida com `Date.now()` em UTC como fonte de verdade e devolve mensagem clara caso haja diferença de segundos.
- **Densidade vertical em células da `WeekGridView` com card inativo + novo card ativo** → Manter cards inativos mais compactos e ordenados abaixo dos ativos (ou com espaçamento reduzido) para preservar a leitura da semana sem estourar a altura da grade.
- **Regressão em testes existentes de `receivables`** → `receivable-tenant-isolation.spec.ts` atualmente testa a rejeição de `CANCELLED`; atualizar o teste explicitamente para validar que `CANCELLED` é aceito quando pertence ao mesmo tenant/cliente e não possui conta vinculada, preservando os testes de isolamento multi-tenant e duplicidade 1:1.
