# Design

## Context

Veja [proposal.md](./proposal.md) para a motivação e [specs/support-tickets/spec.md](./specs/support-tickets/spec.md) para o contrato comportamental completo.

No PayTrack:
- O backend NestJS + Prisma centraliza o acesso a dados em repositórios em `backend/src/infrastructure/database/repositories/` e protege endpoints administrativos globais com `SystemAdminGuard` (como em `AdminSystemSettingsController` e `AdminUsersController`).
- O modelo `User` possui `isSystemAdmin` e vínculos N:N com `Organization` via `UserOrganization`. Na exclusão permanente de usuários (`admin-user-lifecycle`), referências de histórico utilizam `onDelete: SetNull` para preservar integridade referencial sem bloquear a exclusão.
- O frontend web (React + Vite + MUI + TanStack Query) já implementa `MainLayout` (com casca `mobile-web-shell` abaixo de `900px`: barra inferior fixa com 4 destinos financeiros + `Mais` abrindo o Drawer) e `AdminLayout` + `AdminDashboardPage` em `/admin`.

## Goals / Non-Goals

**Goals:**
- Garantir na camada de banco e de domínio o teto rígido de 4 peças (`OPENING` -> `ADMIN_RESPONSE` -> `USER_REPLY` -> `ADMIN_FINAL_RESPONSE`) e o encerramento imediato após decisão administrativa.
- Manter isolamento de privacidade por autor (`createdByUserId`) para usuários comuns, preservando a organização de contexto (`organizationId`) derivada exclusivamente do token/sessão autenticada.
- Entregar uma interface operacional limpa (modo `Operate` + `Adapt` da skill `impeccable`), totalmente responsiva para desktop e mobile web, sem estética de chat.

**Non-Goals:**
- Upload/armazenamento de anexos ou imagens (v1 é exclusivamente texto).
- Suporte no aplicativo nativo (`mobile/` e `bff-mobile/`).
- Envio de e-mails, push notifications ou WebSockets em tempo real (consultas via TanStack Query atendem o fluxo assíncrono de protocolo).
- Compartilhamento de tickets entre membros da mesma organização.

## Decisions

### 1. Modelagem relacional com garantia de unicidade por etapa (`SupportTicket` + `SupportTicketEntry`)
- **Decisão:** Criar duas tabelas em `backend/prisma/schema.prisma` com migração versionada:
  - `support_tickets` (`SupportTicket`):
    - `id` (`String @id @default(uuid())`)
    - `protocolNumber` (`Int @unique @default(autoincrement())` -> formatado na API/UI como `TK-0001` via padStart de 4 dígitos)
    - `type` (`SupportTicketType`: `BUG`, `IMPROVEMENT`, `FEEDBACK`)
    - `status` (`SupportTicketStatus`: `OPEN`, `WAITING_USER_REPLY`, `WAITING_ADMIN_FINAL`, `CLOSED`)
    - `subject` (`String @db.VarChar(160)`)
    - `relatedMenus` (`String[] @default([])` — 0, 1 ou N menus/áreas opcionais selecionados pelo usuário na abertura)
    - `decision` (`SupportTicketDecision?`: `ACCEPTED`, `REJECTED`)
    - `decisionReason` (`SupportTicketDecisionReason?`)
    - `createdByUserId` (`String?`, relação `User`, `onDelete: SetNull`)
    - `organizationId` (`String?`, relação `Organization`, `onDelete: SetNull`)
    - `respondedByAdminId` (`String?`, relação `User`, `onDelete: SetNull`)
    - `closedAt` (`DateTime?`)
    - `createdAt`, `updatedAt`
  - `support_ticket_entries` (`SupportTicketEntry`):
    - `id` (`String @id @default(uuid())`)
    - `ticketId` (`String`, relação `SupportTicket`, `onDelete: Cascade`)
    - `stage` (`SupportTicketStage`: `OPENING`, `ADMIN_RESPONSE`, `USER_REPLY`, `ADMIN_FINAL_RESPONSE`)
    - `authorRole` (`SupportTicketAuthorRole`: `USER`, `ADMIN`)
    - `authorUserId` (`String?`, relação `User`, `onDelete: SetNull`)
    - `content` (`String @db.Text`)
    - `createdAt` (`DateTime @default(now())`)
    - `@@unique([ticketId, stage])`
- **Racional:** A constraint `@@unique([ticketId, stage])` garante no próprio PostgreSQL que nunca existam duas aberturas, duas réplicas ou duas tréplicas mesmo sob requisições concorrentes. Usar `autoincrement()` para `protocolNumber` evita condições de corrida na geração do código legível (`TK-0001`). Usar `onDelete: SetNull` nas chaves de `User` e `Organization` preserva compatibilidade com `admin-user-lifecycle` (exclusão permanente de usuário).
- **Alternativa considerada:** Salvar os 4 textos diretamente em colunas da tabela `support_tickets` (`openingText`, `adminResponseText`, `userReplyText`, `adminFinalResponseText`). Descartada porque dificulta registrar autoria/timestamp individual de cada peça (especialmente quando dois admins diferentes atuam na Resposta e na Tréplica).

### 2. Taxonomia fechada de motivos compatíveis com a decisão
- **Decisão:** Definir `SupportTicketDecisionReason` com mapeamento explícito por decisão validado no serviço de domínio:
  - Para `ACCEPTED`: `BUG_CONFIRMED`, `IMPROVEMENT_PLANNED`, `FEEDBACK_RECORDED`, `ALREADY_AVAILABLE`.
  - Para `REJECTED`: `EXPECTED_BEHAVIOR`, `OUT_OF_SCOPE`, `DUPLICATE`, `INSUFFICIENT_INFO`, `NOT_FEASIBLE_NOW`.
- **Racional:** Evita recusas sem justificativa, impede combinações incoerentes (ex.: `ACCEPTED` com `OUT_OF_SCOPE`) e prepara a base para futura agregação/filtro por motivo no painel `/admin`.
- **Alternativa considerada:** Campo livre de motivo. Descartada por fragmentar a triagem administrativa e dificultar filtros no painel.

### 3. Transições atômicas e proteção contra concorrência
- **Decisão:** Toda transição de estado (`respond`, `reply`, `finalResponse`) executa dentro de uma transação Prisma verificando o status esperado (`updateMany` com `where: { id, status: expectedStatus }` ou verificação + criação da entry na mesma transação). Caso `count === 0` ou ocorra violação de `@@unique([ticketId, stage])`, retornar `ConflictException` (`409`) em português.
- **Racional:** Impede que cliques duplos ou dois admins respondendo simultaneamente criem estados inválidos ou sobrescrevam decisões.

### 4. Superfície de API REST separada por ator
- **Decisão:** Criar módulo `backend/src/modules/tickets/` com dois controllers:
  - `TicketsController` (`@Controller('tickets')`, autenticação JWT padrão):
    - `POST /tickets` — cria ticket (`type`, `subject`, `description`, `relatedMenus?`; `organizationId` e `userId` vêm do `@CurrentUser()`).
    - `GET /tickets` — lista tickets do usuário autenticado (filtros `status`, `type`, `page`, `limit`).
    - `GET /tickets/summary` — retorna contagens por agrupamento do usuário (incluindo `waitingUserReplyCount` para badge na navegação).
    - `GET /tickets/:id` — detalhe completo do protocolo (somente se `createdByUserId === currentUser.id`).
    - `POST /tickets/:id/reply` — envia réplica única (`content`), válido apenas em `WAITING_USER_REPLY`.
  - `AdminTicketsController` (`@Controller('admin/tickets')`, `@UseGuards(SystemAdminGuard)`):
    - `GET /admin/tickets` — lista global com filtros (`queue`: `PENDING_ADMIN` | `WAITING_USER` | `CLOSED` | `ALL`, `type`, `decision`, `organizationId`, `search`, `page`, `limit`).
    - `GET /admin/tickets/summary` — contagens globais (`pendingAdminCount`, `openCount`, `waitingAdminFinalCount`, `waitingUserCount`, `closedCount`).
    - `GET /admin/tickets/:id` — detalhe completo com metadados de autor e organização.
    - `POST /admin/tickets/:id/respond` — 1ª resposta (`action`: `REQUEST_CLARIFICATION` | `ACCEPT` | `REJECT`, `content`, `decisionReason?`).
    - `POST /admin/tickets/:id/final-response` — tréplica final (`action`: `ACCEPT` | `REJECT`, `content`, `decisionReason`).
- **Racional:** Segue exatamente o padrão já adotado em `system-settings.controller.ts` e `users` / `admin/users`, mantendo separação clara entre permissões de usuário comum e `SystemAdminGuard`.

### 5. Arquitetura de UX/UI (Desktop + Mobile Web — `impeccable` Operate + Adapt)
- **Decisão:**
  - **Navegação do usuário:** Item **Meus Tickets** no menu lateral de `MainLayout` (seção secundária de suporte) — que no mobile web (`< 900px`) é acessado naturalmente pelo Drawer `Mais`, preservando os 4 atalhos financeiros da barra inferior. Um badge discreto exibe `waitingUserReplyCount` quando `> 0`.
  - **Abertura de ticket:** Botão **Novo Ticket** abre diálogo responsivo (`fullScreen` em `< 900px` seguindo `mobile-web-shell`: cabeçalho fixo com `X`, inputs com `fontSize >= 16px`, rodapé fixo com `safe-area`). Inclui seletor opcional multi-escolha agrupado (`Autocomplete` com checkboxes e chips) para o usuário marcar 0, 1 ou N menus/áreas relacionadas ao relato.
  - **Listas (Usuário e Admin):** Tabela semântica no desktop (`>= 900px`) e lista de cards empilhados no mobile web (`< 900px`), sem overflow horizontal e com filtros horizontais roláveis/quebráveis em chips tocáveis (`>= 44px`).
  - **Detalhe do ticket (Protocolo, não chat):**
    - Cabeçalho com protocolo (`#TK-0001`), tipo, chip de turno/status e stepper compacto de 4 etapas (`Abertura` -> `Resposta` -> `Réplica` -> `Tréplica`).
    - Banner de decisão (`Acatado` em `success.lighter` ou `Recusado` em `error.lighter`) exibindo decisão + rótulo do motivo quando `CLOSED`.
    - Desktop (`>= 1024px`): layout 2 colunas (linha do tempo + painel de ação à esquerda; card de contexto/metadados à direita).
    - Mobile (`< 900px`): pilha única com acordeão colapsável de contexto no topo e botão de envio fixo respeitando `safe-area` quando houver formulário de turno ativo.
    - O formulário de resposta/réplica/tréplica **só é renderizado quando o usuário atual detém o turno**. Na 1ª resposta do admin, oferece 3 cartões/opções (`Pedir esclarecimento`, `Acatar`, `Recusar`); na tréplica, apenas 2 (`Acatar`, `Recusar`) com aviso explícito de encerramento definitivo.
  - **Painel Admin (`/admin`):** Adicionar 5º card **Tickets** em `AdminDashboardPage` (com contador de `pendingAdminCount`) e item correspondente em `AdminLayout` apontando para `/admin/tickets`.

## Risks / Trade-offs

- **[Troca de organização limpa cache do cliente]** → No PayTrack, trocar de organização limpa o cache do TanStack Query, o que apenas recarrega `GET /tickets` de forma transparente; como o backend filtra por `createdByUserId` (não pela organização ativa), o usuário continua vendo todos os seus tickets sem perda de visibilidade.
- **[Exclusão permanente de usuário com tickets abertos]** → Ao definir `onDelete: SetNull` em `createdByUserId`, o ticket permanece auditável no painel admin exibindo "Usuário removido" como fallback na UI; se o ticket ainda estiver aberto, o admin pode encerrá-lo normalmente.
- **[Ticket aberto em `WAITING_USER_REPLY` sem réplica do usuário]** → Como não há encerramento automático por inatividade na v1, tickets em que o usuário nunca envia réplica ficam na aba `Aguardando usuário` (fora da fila `Pendentes de ação` do admin), evitando poluir a triagem diária.
- **[Divergência visual entre desktop e mobile web]** → Mitigada com testes E2E Playwright dedicados em viewport desktop e mobile (`390x844` / `360x800`), validando fonte `>= 16px`, ausência de overflow horizontal e fluxo completo de turnos.

## Migration Plan

1. Adicionar enums e modelos `SupportTicket` e `SupportTicketEntry` em `backend/prisma/schema.prisma` (com relações inversas em `User` e `Organization`).
2. Gerar migração Prisma versionada em `backend/prisma/migrations/` (sem usar `prisma db push`).
3. Implementar repositório, módulo NestJS e testes unitários/E2E no backend.
4. Implementar feature `frontend/src/features/tickets/`, rotas, navegação e testes E2E Playwright.
5. Rollback (se necessário antes de uso em produção): reverter código e aplicar migração reversa removendo `support_ticket_entries`, `support_tickets` e os enums criados.
