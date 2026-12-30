# Proposal

## Why

Hoje um ticket de suporte só pode ser encerrado por um `SystemAdmin`. Quando o autor abre um ticket (por exemplo, um relato de bug) e percebe em seguida que entendeu o funcionamento, resolveu por conta própria ou abriu por engano, o protocolo permanece aberto na fila do administrador ou exige uma troca desnecessária de réplica e tréplica apenas para desconsiderar a demanda. Permitir que o autor encerre seu próprio ticket antes da decisão administrativa reduz ruído na triagem e dá autonomia ao usuário, mantendo rastreabilidade do motivo.

## What Changes

- Permitir que o autor encerre definitivamente seu próprio ticket de suporte em qualquer status ativo (`OPEN`, `WAITING_USER_REPLY` ou `WAITING_ADMIN_FINAL`), independentemente do tipo (`BUG`, `IMPROVEMENT` ou `FEEDBACK`), mediante justificativa textual obrigatória.
- Expandir os enums do domínio de tickets com:
  - `SupportTicketDecision.CANCELLED` ("Cancelado pelo autor");
  - `SupportTicketDecisionReason.CANCELLED_BY_USER` ("Encerrado pelo autor");
  - `SupportTicketStage.USER_CANCELLATION` ("Encerramento pelo autor").
- Adicionar o endpoint `POST /tickets/:id/close` protegido por autenticação e validação estrita de autoria (`createdByUserId === user.sub`), com transição atômica que impede encerrar tickets já fechados (`409 Conflict`) e remove imediatamente o ticket da fila pendente do administrador.
- Atualizar a interface web de detalhe do ticket do usuário para oferecer a ação secundária **Encerrar ticket** com diálogo de confirmação, sugestões rápidas de um toque para preenchimento da justificativa obrigatória e aviso de encerramento definitivo.
- Atualizar stepper de protocolo, banner de decisão, chips de decisão e filtros administrativos (`Cancelados` nas abas `Encerrados` e `Todos`) para representar claramente tickets encerrados pelo autor.

## Capabilities

### New Capabilities

_(Nenhuma nova capacidade; o comportamento estende o sistema de tickets existente.)_

### Modified Capabilities

- `support-tickets`: adicionar requisito de encerramento voluntário do ticket pelo autor antes da decisão administrativa (com justificativa obrigatória e peça na linha do tempo), atualizar o comportamento de bloqueio em tickets encerrados, triagem administrativa (filtro por decisão `CANCELLED`) e apresentação responsiva do protocolo na interface web.

## Impact

- **Banco de dados (`backend/prisma/`):** alteração dos enums `SupportTicketDecision`, `SupportTicketDecisionReason` e `SupportTicketStage` via migração Prisma versionada.
- **Backend (`backend/src/modules/tickets/`, `backend/src/infrastructure/database/repositories/support-tickets.repository.ts`):** novo DTO `CloseTicketDto`, novo endpoint `POST /tickets/:id/close`, lógica de encerramento atômico no serviço/repositório, compatibilidade nos mapas de decisão/motivo e testes unitários em `tickets.service.spec.ts`.
- **Frontend (`frontend/src/features/tickets/`):** tipos, cliente HTTP (`ticketsApi`), hook (`useCloseTicket`), novo diálogo de encerramento com chips de sugestão rápida, atualização de `TicketDetailPage`, `TicketProtocolStepper`, `TicketDecisionBanner`, `TicketBadges`, `AdminTicketsListPage` e cobertura E2E em `frontend/e2e/specs/mocked/support-tickets.spec.ts`.
- **Fora de escopo:** reabertura de tickets encerrados, deleção física de tickets ou alteração no aplicativo `mobile/` (o fluxo de tickets existe apenas na web e no backend).
