# Proposal

## Why

Organizações prestadoras de serviços que já utilizam o PayTrack para controlar contas a receber precisam gerenciar seus agendamentos em ferramentas externas desconectadas do financeiro, perdendo rastreabilidade entre atendimentos realizados e cobranças geradas. Introduzir um fluxo de agendamento integrado ao cadastro de clientes e ao fluxo atual de Contas a Receber — ativável por organização sob controle exclusivo do `OWNER` — entrega controle operacional de ponta a ponta na web (desktop e mobile web) sem impor complexidade de ERP a organizações que não utilizam agenda.

## What Changes

- **Feature toggle por organização (`OWNER`-only):**
  - Adiciona a configuração `schedulingEnabled` (padrão `false`) e o fuso horário/duração padrão de agenda na entidade `Organization`.
  - Restringe a alteração de `schedulingEnabled` exclusivamente ao papel `OWNER` no backend (`PATCH /api/organization`) e na página `/organization-settings`, mantendo `ADMIN` apto a editar apenas configurações de notificação.
  - Oculta navegação, bloqueia rotas de agenda no frontend e protege todos os endpoints `/api/appointments/**` quando a funcionalidade estiver desativada, preservando intactas quaisquer contas a receber já geradas.
- **Gestão de disponibilidade, bloqueios e agendamentos de clientes:**
  - Introduz agenda única por organização vinculada a clientes cadastrados (`Customer`), com ciclo de vida completo (`SCHEDULED`, `CONFIRMED`, `COMPLETED`, `CANCELLED` com motivo opcional e liberação imediata do horário, e `NO_SHOW`).
  - Introduz grade semanal de atendimento com suporte a múltiplas faixas por dia (ex.: manhã/tarde), duração padrão de atendimento e bloqueios de não atendimento (faixa de horário, dia inteiro ou período de dias).
  - Calcula horários disponíveis cruzando expediente semanal, bloqueios e agendamentos ativos; bloqueia sempre sobreposição entre agendamentos ativos e permite **encaixe explícito** (`allowOutsideAvailability`) por `OWNER`/`ADMIN` quando fora do expediente ou sobre bloqueio.
- **Visão de calendário responsiva (Desktop e Mobile Web):**
  - Entrega a rota `/appointments` na aplicação web (`frontend/`), com visão **Semana** (padrão desktop), **Dia**, **Mês** e **Lista**, além de Drawer lateral de detalhes e gestão de disponibilidade/bloqueios.
  - Adapta a experiência para acesso mobile via navegador (`< 900px`) seguindo `mobile-web-shell`: visão padrão de **Dia** (fita horizontal de 7 dias + linha do tempo vertical com slots livres clicáveis), alternância para **Lista**, diálogos `fullScreen` e entrada da **Agenda** no menu `Mais`.
  - O aplicativo nativo Expo (`mobile/` e `bff-mobile/`) fica explicitamente fora de escopo nesta entrega.
- **Integração 1:1 e rastreabilidade com Contas a Receber:**
  - Adiciona vínculo opcional único `Receivable.appointmentId` (`onDelete: SetNull`) para rastreabilidade bidirecional 1:1 entre agendamento e conta a receber.
  - Permite que `OWNER`, `ADMIN` e `ACCOUNTANT` acionem **"Gerar conta a receber"** direto do agendamento, reutilizando o `ReceivableFormDialog` existente pré-preenchido (cliente, vencimento, observações e `appointmentId`), com suporte integral a parcelamento, baixa imediata e lembrete no Google Calendar.
  - Exibe selo financeiro no agendamento (`Sem cobrança`, `A receber`, `Parcial`, `Pago`), selo clicável de origem na listagem/detalhe de Contas a Receber e alerta explícito sem exclusão automática da conta caso o agendamento seja cancelado.

## Capabilities

### New Capabilities
- `organization-scheduling-toggle`: Ativação e desativação do módulo de agendamentos por organização restrita ao papel `OWNER`, com proteção de API, navegação e preservação de lançamentos financeiros históricos.
- `customer-scheduling`: Agenda única por organização com clientes cadastrados, grade semanal de disponibilidade, bloqueios de não atendimento, cálculo de horários livres, encaixe explícito, ciclo de vida de agendamentos e interface web responsiva (desktop e mobile web).
- `scheduling-receivable-traceability`: Criação de Conta a Receber 1:1 a partir de um agendamento reutilizando o fluxo web atual, com rastreabilidade bidirecional e proteção da integridade financeira em cancelamentos.

### Modified Capabilities
<!-- Nenhum requisito de capability existente precisa ser alterado; as capabilities existentes (`accounts-web-creation-ux`, `mobile-web-shell`, `tenant-rbac-and-isolation`) são preservadas e estendidas por composição. -->

## Impact

- **Banco de dados (`backend/prisma/`):** Nova migração Prisma versionada adicionando campos de agendamento em `Organization`, novas tabelas `scheduling_availability_rules`, `scheduling_blocks` e `appointments`, enum `AppointmentStatus`, e coluna opcional única `appointment_id` em `receivables`.
- **Backend (`backend/src/`):** Novo módulo `appointments` (controller, service/use-cases, DTOs, guard de feature toggle por organização), ajuste de autorização granular em `organizations` (`schedulingEnabled` restrito a `OWNER`) e extensão não disruptiva no módulo `receivables` para aceitar e retornar `appointmentId` + resumo do agendamento vinculado.
- **Frontend (`frontend/src/`):** Nova feature `frontend/src/features/appointments/` (calendário desktop/mobile web, drawer/diálogos, gestão de disponibilidade e bloqueios), ajuste em `OrganizationSettingsPage.tsx`, `MainLayout.tsx`, `App.tsx`, `ReceivableFormDialog.tsx` e `ReceivablesTable.tsx`.
- **Testes:** Testes unitários/E2E de backend (isolamento multi-tenant, RBAC `OWNER`-only, cálculo de disponibilidade, conflitos/encaixes e vínculo 1:1) e testes Playwright E2E no frontend (desktop e viewport mobile web).
- **Fora de escopo:** Aplicativo mobile Expo (`mobile/`), `bff-mobile/`, múltiplos profissionais/salas por organização, cobrança/pagamento online pelo cliente final e sincronização bidirecional de agendamentos com Google Calendar.
