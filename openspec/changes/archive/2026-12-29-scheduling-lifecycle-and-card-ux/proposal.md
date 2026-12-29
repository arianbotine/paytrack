# Proposal

## Why

O uso operacional da Agenda revelou três atritos no ciclo de vida e na leitura visual dos agendamentos: (1) o sistema permite marcar `Faltou` (`NO_SHOW`) em agendamentos futuros que ainda nem chegaram; (2) remarcar um agendamento `CANCELLED` ou `NO_SHOW` não preserva o card original no horário anterior nem libera o slot na interface do calendário para novos agendamentos, dificultando fluxos onde há cobrança por falta ou cancelamento fora do prazo; e (3) os cards na agenda carecem de um indicador visual discreto de status na lateral esquerda para leitura rápida em alta densidade.

## What Changes

- **Regra temporal para `Faltou` (`NO_SHOW`)**: restringir a transição para `NO_SHOW` somente quando o horário de início do agendamento já tiver chegado (`agora >= startsAt`), validando no backend (erro claro em português) e ocultando a ação no Drawer para horários futuros.
- **Remarcação preservando histórico em `NO_SHOW` e `CANCELLED`**: oferecer no Drawer a ação explícita `Remarcar em novo horário` para agendamentos `NO_SHOW` e `CANCELLED`, abrindo o formulário de criação pré-preenchido (cliente, duração e observações) para gerar um novo agendamento independente sem alterar nem remover o card original. Agendamentos ativos (`SCHEDULED` e `CONFIRMED`) permanecem com edição/remarcação no próprio registro.
- **Liberação interativa de slots ocupados apenas por cards inativos**: ajustar a grade semanal (`WeekGridView`) e a linha do tempo diária (`DayTimelineView`) para tratar o horário como livre para novos agendamentos sempre que não houver agendamento ativo (`SCHEDULED`, `CONFIRMED`, `COMPLETED`) naquele slot, permitindo que um card `CANCELLED`/`NO_SHOW` conviva discretamente com um novo card ativo ou com o atalho de criação.
- **Cobrança opcional em agendamentos `CANCELLED`**: remover o bloqueio que impede criar Conta a Receber vinculada a agendamentos `CANCELLED` (backend e Drawer), viabilizando cobranças de cancelamento fora do prazo. Nos cards `CANCELLED`, exibir o selo financeiro apenas quando houver conta vinculada (sem ruído de `"Sem cobrança"`).
- **Refinamento visual dos cards (`impeccable` — modo Operate)**: adicionar barra lateral esquerda discreta (`3px`–`4px`) com a cor semântica do status em todas as visões de card (`Semana`, `Dia` e `Lista`), com tratamento mais contido para cards `CANCELLED`/`NO_SHOW` e contraste preservado nos temas claro e escuro.

## Capabilities

### New Capabilities

_(Nenhuma nova capacidade — a mudança refina capacidades existentes.)_

### Modified Capabilities

- `customer-scheduling`: restringir `NO_SHOW` a agendamentos cujo início já ocorreu (`agora >= startsAt`), suportar remarcação como novo agendamento a partir de `NO_SHOW` e `CANCELLED` preservando o card original e mantendo o horário clicável para novos agendamentos na UI, e incluir barra lateral esquerda semântica de status nos cards das visões Semana, Dia e Lista.
- `scheduling-receivable-traceability`: permitir vincular Conta a Receber 1:1 também a agendamentos `CANCELLED` (para cobranças de cancelamento fora do prazo), exibindo o selo financeiro no card `CANCELLED` apenas quando houver conta vinculada.

## Impact

- **Backend**:
  - `backend/src/modules/appointments/appointments.service.ts` (validação temporal de `NO_SHOW` em `updateStatus`).
  - `backend/src/modules/receivables/use-cases/create-receivable.use-case.ts` (permitir `appointmentId` em status `CANCELLED`, mantendo validação de unicidade 1:1, cliente e organização).
  - Testes unitários correspondentes em `appointments.service.spec.ts` e `receivable-tenant-isolation.spec.ts`.
- **Frontend**:
  - `frontend/src/features/appointments/components/AppointmentDetailDrawer.tsx` (regra temporal para `Faltou`, botão `Remarcar em novo horário` em `NO_SHOW`/`CANCELLED`, liberação de `Gerar conta a receber` em `CANCELLED`).
  - `frontend/src/features/appointments/components/AppointmentFormDialog.tsx` e `AppointmentsPage.tsx` (modo de criação pré-preenchido para remarcação de inativos sem alterar o registro original).
  - `frontend/src/features/appointments/components/CalendarViews.tsx` (slots clicáveis quando não há agendamento ativo, barra lateral esquerda semântica de status em Semana/Dia/Lista, tratamento visual contido de cards inativos e exibição condicional do selo financeiro em `CANCELLED`).
- **Banco de dados**: nenhuma alteração no `schema.prisma` nem migração necessária.
