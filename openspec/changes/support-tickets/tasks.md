# Tasks

## 1. Schema Prisma e Migração Versionada

- [x] 1.1 Adicionar os enums (`SupportTicketType`, `SupportTicketStatus`, `SupportTicketDecision`, `SupportTicketDecisionReason`, `SupportTicketStage`, `SupportTicketAuthorRole`) e os modelos `SupportTicket` e `SupportTicketEntry` (com `@@unique([ticketId, stage])` e `onDelete: SetNull` nas chaves de `User` e `Organization`) em `backend/prisma/schema.prisma`, gerando a migração Prisma versionada em `backend/prisma/migrations/` e verificando `npx prisma validate` e `npx prisma generate` sem erros.

## 2. Repositório e Módulo Backend de Tickets

- [x] 2.1 Implementar `SupportTicketsRepository` em `backend/src/infrastructure/database/repositories/support-tickets.repository.ts` (exportado em `index.ts` e registrado no módulo de banco) com operações de criação com peça `OPENING`, listagem filtrável do autor e administrativa, resumo de contagens e transições atômicas em transação Prisma, validando com `cd backend && npm run build`.
- [x] 2.2 Implementar DTOs, mapa de validação de motivos por decisão (`ACCEPTED` vs `REJECTED`) e `TicketsService` em `backend/src/modules/tickets/` aplicando privacidade por `createdByUserId`, derivação exclusiva de `organizationId` do contexto autenticado, máquina de estados de 4 etapas e encerramento imediato após decisão, verificando via testes unitários (`tickets.service.spec.ts`) que cobrem abertura, privacidade, esclarecimento -> réplica -> tréplica, decisão imediata, rejeição de motivo incompatível e bloqueio de interações fora do turno/encerradas (`cd backend && npm test -- tickets`).
- [x] 2.3 Implementar `TicketsController` (`/tickets`) e `AdminTicketsController` (`/admin/tickets` com `@UseGuards(SystemAdminGuard)`), registrar `TicketsModule` no `AppModule` e adicionar testes E2E em `backend/test/` cobrindo isolamento de privacidade entre usuários, permissão `SystemAdminGuard`, troca de organização do autor e ambos os fluxos de encerramento (2 etapas e 4 etapas), verificando com `cd backend && npm run build && npm test`.

## 3. Frontend — Camada de Dados, Tipos e Componentes de Protocolo

- [x] 3.1 Criar a feature `frontend/src/features/tickets/` com tipos, rótulos em português para tipos/status/decisões/motivos, cliente HTTP (`ticketsApi`) e hooks TanStack Query para usuário (`/tickets`, `/tickets/summary`, detalhe e réplica) e administrador (`/admin/tickets`, `/admin/tickets/summary`, detalhe, 1ª resposta e tréplica), verificando tipagem com `cd frontend && npm run build`.
- [x] 3.2 Ler `.agents/skills/impeccable/reference/craft-floor.md` e construir os componentes compartilhados de protocolo (`TicketProtocolStepper`, `TicketTimeline`, `TicketDecisionBanner`, `TicketContextCard` com acordeão colapsável no mobile e `CreateTicketDialog` em modo `fullScreen` abaixo de `900px` com inputs `>= 16px` e rodapé fixo respeitando `safe-area`), verificando com `cd frontend && npm run build`.

## 4. Frontend — Fluxo do Usuário (Desktop e Mobile Web)

- [x] 4.1 Implementar as páginas `TicketsListPage` (filtros por turno/status e tipo, tabela no desktop, cards empilhados no mobile web sem overflow horizontal, skeleton e estado vazio educativo) e `TicketDetailPage` (linha do tempo de protocolo, banner de decisão + motivo e formulário de réplica exibido exclusivamente em `WAITING_USER_REPLY`), verificando com `cd frontend && npm run build`.
- [x] 4.2 Integrar as rotas `/tickets` e `/tickets/:id` na aplicação e adicionar o item **Meus Tickets** em `MainLayout` (acessível na sidebar desktop e no Drawer `Mais` no mobile web, sem alterar os 4 atalhos financeiros da barra inferior, com badge discreto de `waitingUserReplyCount` quando `> 0`), verificando com `cd frontend && npm run build`.

## 5. Frontend — Triagem no Painel Administrativo (`/admin/tickets`)

- [x] 5.1 Implementar `AdminTicketsListPage` (fila padrão de pendentes `OPEN` + `WAITING_ADMIN_FINAL`, abas `Pendentes`, `Aguardando usuário`, `Encerrados`, `Todos`, filtros por tipo, decisão e busca, tabela desktop / cards mobile) e `AdminTicketDetailPage` (painel de ação adaptativo: 3 opções na 1ª resposta e 2 opções obrigatórias na tréplica com aviso de encerramento definitivo e seleção de motivo compatível), verificando com `cd frontend && npm run build`.
- [x] 5.2 Adicionar o 5º card **Tickets** em `AdminDashboardPage` (com contador de `pendingAdminCount`), o item de navegação em `AdminLayout` e as rotas `/admin/tickets` e `/admin/tickets/:id`, verificando com `cd frontend && npm run build`.

## 6. Validação E2E (Desktop e Mobile Web)

- [x] 6.1 Adicionar cenários E2E Playwright em `frontend/e2e/specs/mocked/` validando o fluxo completo de protocolo (abertura, pedido de esclarecimento, réplica do usuário, tréplica final com decisão e bloqueio pós-encerramento), decisão imediata na 1ª resposta e ergonomia mobile web (`390x844` e `360x800`: Drawer `Mais` -> Meus Tickets, diálogo `fullScreen`, inputs `>= 16px`, ausência de overflow horizontal e ausência de campo de chat fora do turno), executando a suíte Playwright afetada até passar.
- [x] 6.2 Executar validação final integrada (`cd backend && npm run build && npm test` e `cd frontend && npm run build`) e confirmar que todos os artefatos atendem `openspec validate --change "support-tickets"`.

## Workflow follow-up

- Após a implementação e revisão das tarefas, arquivar a change `support-tickets` no OpenSpec e validar as specs sincronizadas.
