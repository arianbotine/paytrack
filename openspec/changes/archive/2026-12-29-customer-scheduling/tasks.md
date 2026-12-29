# Tasks

## 1. Banco de dados e migração Prisma

- [x] 1.1 Atualizar `backend/prisma/schema.prisma` adicionando `schedulingEnabled`, `schedulingDefaultDurationMinutes` e `schedulingTimeZone` em `Organization`, o enum `AppointmentStatus`, os modelos `SchedulingAvailabilityRule`, `SchedulingBlock` e `Appointment`, e a coluna opcional única `Receivable.appointmentId` (`onDelete: SetNull`), validando o schema com `cd backend && npx prisma validate`.
- [x] 1.2 Gerar a migração Prisma versionada (`add_customer_scheduling`) em `backend/prisma/migrations/` e regenerar o Prisma Client (`cd backend && npx prisma generate`), verificando que `cd backend && npm run build` compila sem erros.

## 2. Feature toggle por organização (`OWNER`-only)

- [x] 2.1 Estender `OrganizationsController`, `OrganizationsService` e `UpdateOrganizationDto` para expor e atualizar `schedulingEnabled`, `schedulingDefaultDurationMinutes` e `schedulingTimeZone`, rejeitando com `403 Forbidden` em português qualquer tentativa de alterar `schedulingEnabled` por usuários sem papel `OWNER`, e cobrir os cenários (`OWNER` ativa/desativa, `ADMIN` bloqueado em `schedulingEnabled` mas livre para editar notificações) em `organizations.service.spec.ts` / testes unitários do controller executados via `cd backend && npm test -- organizations`.
- [x] 2.2 Criar o hook compartilhado de configurações da organização no frontend e atualizar `OrganizationSettingsPage.tsx`, `MainLayout.tsx` e `App.tsx` para exibir o controle de ativação da Agenda (editável apenas para `OWNER` e somente leitura informativo para `ADMIN`), ocultar o item `Agenda` (desktop e menu `Mais` do mobile web) e proteger a rota `/appointments` quando desativada, verificando com `cd frontend && npm run build`.

## 3. Módulo backend de agendamentos, disponibilidade e bloqueios

- [x] 3.1 Criar o módulo `backend/src/modules/appointments/` com `SchedulingEnabledGuard` (validando `organization.schedulingEnabled` por `organizationId` do token) e utilitário puro de conversão de fuso horário e cálculo de slots (`schedulingTimeZone` <-> UTC), cobrindo virada de dia UTC/local, múltiplas faixas por dia e bloqueios `allDay`/período com testes unitários executados via `cd backend && npm test -- appointments`.
- [x] 3.2 Implementar endpoints e serviços de configuração de grade semanal (`GET/PUT /api/appointments/availability-rules`), gestão de bloqueios de não atendimento (`GET/POST/DELETE /api/appointments/blocks`) e consulta de horários livres (`GET /api/appointments/availability`), respeitando RBAC (`OWNER`/`ADMIN` para escrita, todos os papéis da organização para leitura) e isolamento multi-tenant, validando com testes unitários em `cd backend && npm test -- appointments`.
- [x] 3.3 Implementar o CRUD e ciclo de vida de agendamentos (`GET/POST/PATCH /api/appointments`, transição de status `SCHEDULED`, `CONFIRMED`, `COMPLETED`, `CANCELLED` com `cancelReason` e `NO_SHOW`) dentro de `TransactionManager`, garantindo validação de `customerId` na organização, bloqueio estrito `409 Conflict` para sobreposição entre agendamentos ativos e fluxo de encaixe explícito (`allowOutsideAvailability` -> `isOverbook = true`), validando todos os casos de borda com `cd backend && npm test -- appointments`.

## 4. Integração 1:1 com Contas a Receber no backend

- [x] 4.1 Estender `CreateReceivableDto`, `CreateReceivableUseCase`, `ReceivablesRepository` e `ReceivableDataTransformerService` para aceitar `appointmentId` opcional, validar pertencimento à organização, correspondência com `customerId`, status diferente de `CANCELLED` e unicidade 1:1 (`409 Conflict`), além de retornar resumo do agendamento vinculado nas consultas de `receivables` e resumo financeiro (`id`, `amount`, `receivedAmount`, `status`) nas consultas de `appointments`, verificando com testes unitários em `cd backend && npm test -- receivables`.

## 5. Interface web de Agenda (Desktop e Mobile Web) e rastreabilidade financeira

- [x] 5.1 Construir a feature `frontend/src/features/appointments/` (API client, hooks TanStack Query, tipos e componentes seguindo `impeccable` modo `Operate`) com cabeçalho operacional, visões `Semana` (padrão desktop), `Dia`, `Mês` e `Lista`, empty state inicial orientado para configurar expediente, diferenciação visual de fora do expediente/bloqueios e selos de status operacional, `Encaixe` e status financeiro, verificando com `cd frontend && npm run build`.
- [x] 5.2 Implementar a experiência Mobile Web (`< 900px`) alinhada ao `mobile-web-shell`: visão padrão de `Dia` com fita horizontal de 7 dias, linha do tempo vertical com slots livres clicáveis, alternância para `Lista`, inputs com fonte mínima de `16px` e formulários/detalhes em `Dialog fullScreen` com rodapé fixo, verificando ausência de erros de tipo/build com `cd frontend && npm run build`.
- [x] 5.3 Implementar os fluxos de criação/edição/remarcação (com seletor de horários livres e confirmação explícita de encaixe quando fora da disponibilidade), cancelamento (com motivo opcional e alerta destacado sem exclusão automática quando houver conta a receber vinculada) e gestão de expediente semanal + bloqueios de não atendimento, verificando com `cd frontend && npm run build`.
- [x] 5.4 Integrar `ReceivableFormDialog` (prop `initialAppointment` pré-preenchendo cliente, vencimento, observação e `appointmentId`) acionado pelo botão `"Gerar conta a receber"` no detalhe do agendamento (`OWNER`, `ADMIN`, `ACCOUNTANT`) e exibir o selo clicável de origem de agendamento na listagem/detalhe de Contas a Receber (`ReceivablesTable.tsx`), verificando com `cd frontend && npm run build`.

## 6. Validação integrada e cobertura E2E

- [x] 6.1 Adicionar testes E2E de backend cobrindo feature toggle `OWNER`-only, isolamento multi-tenant, disponibilidade/bloqueios, conflito `409` vs. encaixe, criação 1:1 de Conta a Receber vinculada e preservação financeira no cancelamento, executando a suíte com `cd backend && npm run test:e2e`.
- [x] 6.2 Adicionar cenários Playwright E2E no frontend (`frontend/e2e/specs/mocked/`) cobrindo ativação da feature por `OWNER`, restrição para `ADMIN`, operação da Agenda no desktop, fluxo `"Gerar conta a receber"` com rastreabilidade bidirecional e responsividade mobile web (`390x844` e `360x800`, inputs `>= 16px`, sem overflow horizontal), executando os testes Playwright correspondentes e verificando `cd backend && npm run build && cd ../frontend && npm run build`.
