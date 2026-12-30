# Tasks

## 1. Banco de Dados e Schema Prisma

- [x] 1.1 Atualizar os enums `SupportTicketDecision` (`+ CANCELLED`), `SupportTicketDecisionReason` (`+ CANCELLED_BY_USER`) e `SupportTicketStage` (`+ USER_CANCELLATION`) em `backend/prisma/schema.prisma`, gerar a migração versionada correspondente em `backend/prisma/migrations/` (sem usar `prisma db push`) e regenerar o Prisma Client; verificar que `cd backend && npx prisma validate` e a geração do client concluem sem erros.

## 2. Backend — Encerramento Voluntário pelo Autor

- [x] 2.1 Atualizar `backend/src/modules/tickets/tickets.constants.ts` (incluindo `CANCELLED: [CANCELLED_BY_USER]` sem permitir seleção pelo fluxo administrativo) e adicionar `CloseTicketDto` em `backend/src/modules/tickets/dto/ticket.dto.ts` validando `content` obrigatório (`trim`, não vazio, máximo 5000 caracteres); verificar compilação com `cd backend && npm run build`.
- [x] 2.2 Estender `SupportTicketsRepository` em `backend/src/infrastructure/database/repositories/support-tickets.repository.ts` com transição atômica condicionada a `status !== CLOSED` (criando `SupportTicketEntry` com `stage = USER_CANCELLATION` e `authorRole = USER`) e implementar `closeTicket` em `TicketsService` + rota `POST /tickets/:id/close` em `TicketsController` (validando autoria `403`, ticket inexistente `404` e ticket já fechado `409`); verificar com `cd backend && npm run build`.
- [x] 2.3 Cobrir `closeTicket` e a restrição administrativa contra `CANCELLED`/`CANCELLED_BY_USER` em `backend/src/modules/tickets/tickets.service.spec.ts` (encerramento em `OPEN`, `WAITING_USER_REPLY` e `WAITING_ADMIN_FINAL`, bloqueio de não-autor `403`, conflito em ticket `CLOSED` `409` e proteção contra corrida); verificar que `cd backend && npm test -- tickets.service.spec.ts` passa integralmente.

## 3. Frontend — Fluxo do Autor e Triagem Administrativa

- [x] 3.1 Atualizar tipos, rótulos e cliente de API em `frontend/src/features/tickets/types.ts`, `frontend/src/features/tickets/api/ticketsApi.ts` (`closeTicket`) e `frontend/src/features/tickets/hooks/useTickets.ts` (`useCloseTicket` invalidando `ticketKeys.all`); verificar que a checagem de tipos (`cd frontend && npm run build`) passa sem erros.
- [x] 3.2 Criar `frontend/src/features/tickets/components/CloseTicketDialog.tsx` com aviso de encerramento definitivo, 4 chips de sugestão rápida de um toque preenchendo o campo `Justificativa` obrigatório (`fontSize >= 16px` no mobile, `minHeight >= 44px` nos botões), validação inline e estado de carregamento, e integrá-lo como ação secundária **Encerrar ticket** em `frontend/src/features/tickets/pages/TicketDetailPage.tsx` (visível enquanto `status !== 'CLOSED'`); verificar build com `cd frontend && npm run build`.
- [x] 3.3 Atualizar `TicketProtocolStepper.tsx` (etapas dinâmicas terminando em **Encerrado pelo autor** quando houver peça `USER_CANCELLATION`), `TicketDecisionBanner.tsx` (variante neutra para `CANCELLED` sem repetir motivo redundante), `TicketBadges.tsx` (chip neutro para `CANCELLED`) e `AdminTicketsListPage.tsx` (chip de filtro `Cancelados` nas abas `Encerrados` e `Todos`); verificar build com `cd frontend && npm run build`.
- [x] 3.4 Atualizar os testes E2E mockados em `frontend/e2e/specs/mocked/support-tickets.spec.ts` cobrindo encerramento pelo autor com sugestão rápida (desktop e mobile web), exibição do banner/stepper/timeline encerrados e filtro `Cancelados` na lista administrativa; verificar que a execução da spec passa (`cd frontend && npx playwright test e2e/specs/mocked/support-tickets.spec.ts`).

## 4. Verificação Integrada

- [x] 4.1 Executar a validação completa das áreas afetadas (`cd backend && npm run build && npm test -- tickets.service.spec.ts` e `cd frontend && npm run build`) e confirmar que não há regressões no fluxo de abertura, resposta, réplica, tréplica e encerramento pelo autor.
