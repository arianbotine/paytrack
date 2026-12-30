# Design

## Context

Veja `proposal.md` para a motivação de negócio. Atualmente o módulo `tickets` (`backend/src/modules/tickets/` e `frontend/src/features/tickets/`) modela o ciclo de vida com um único estado terminal (`SupportTicketStatus.CLOSED`) alcançável somente via decisão administrativa (`ACCEPTED` ou `REJECTED`), protegido por transições otimistas em `SupportTicketsRepository.transitionWithEntry`.

## Goals / Non-Goals

**Goals:**
- Permitir que o autor encerre qualquer ticket próprio antes da decisão administrativa (`status !== CLOSED`) com transição atômica e livre de race condition contra ações simultâneas do `SystemAdmin`.
- Manter um único estado terminal (`CLOSED`) e preservar a invariante de que todo ticket fechado possui `decision`, `decisionReason`, `closedAt` e registro auditável em `SupportTicketEntry`.
- Oferecer UX de baixa fricção em modo *Operate* (desktop e mobile web), combinando obrigatoriedade de justificativa com preenchimento em um toque via chips de sugestão rápida.

**Non-Goals:**
- Reabertura de tickets encerrados ou edição/exclusão física de tickets.
- Alteração de fluxos administrativos de resposta (`respond` / `final-response`), que continuam aceitando apenas `ACCEPT` e `REJECT` (nunca `CANCELLED`).
- Implementação no aplicativo `mobile/` (Expo/React Native).

## Decisions

### 1. Modelagem de estado terminal: `status = CLOSED` + `decision = CANCELLED`
- **Escolha:** Manter `SupportTicketStatus.CLOSED` como único estado terminal e estender:
  - `SupportTicketDecision` com `CANCELLED`
  - `SupportTicketDecisionReason` com `CANCELLED_BY_USER`
  - `SupportTicketStage` com `USER_CANCELLATION`
- **Racional:** Evita bifurcar estados terminais (`CLOSED` vs `CANCELLED`), preserva sem alterações os contadores `getUserSummary` e `getAdminSummary` e mantém a aba `Encerrados` coerente para ambos os perfis. No painel administrativo, `CANCELLED` entra naturalmente no filtro de decisão existente (`GET /admin/tickets?decision=CANCELLED`).
- **Alternativa descartada:** Criar um novo `SupportTicketStatus.CANCELLED` com `decision = null`. Exigiria duplicar checagens de estado terminal em serviços, consultas de resumo, abas e componentes, além de quebrar a invariante de que todo ticket encerrado possui decisão preenchida.

### 2. Endpoint dedicado e transição otimista em `status != CLOSED`
- **Escolha:** Expor `POST /tickets/:id/close` com `CloseTicketDto { content: string }` (obrigatório, `trim`, `maxLength: 5000`), validando `existing.createdByUserId === user.sub` (`403`) e `existing.status !== CLOSED` (`409`). No repositório, adicionar suporte a transição condicional com `expectedStatus` ou `excludeStatus: SupportTicketStatus.CLOSED` (via `updateMany` dentro de `$transaction`), gravando `status = CLOSED`, `decision = CANCELLED`, `decisionReason = CANCELLED_BY_USER`, `closedAt = new Date()` e criando a `SupportTicketEntry` (`stage = USER_CANCELLATION`, `authorRole = USER`).
- **Racional:** `updateMany` com `where: { id, status: { not: CLOSED } }` garante atomicidade em banco: se um administrador encerrar o ticket milissegundos antes, `count === 0` e o autor recebe `409 Conflict` sem sobrescrever a decisão administrativa.
- **Proteção no fluxo administrativo:** `DECISION_REASONS_BY_DECISION` em `tickets.constants.ts` continua validando compatibilidade para `ACCEPTED` e `REJECTED`; `AdminRespondTicketDto` e `AdminFinalResponseTicketDto` não aceitam `CANCELLED` nem `CANCELLED_BY_USER`.

### 3. UX de encerramento com justificativa obrigatória sem fricção
- **Ação na tela de detalhe (`TicketDetailPage`):** Botão secundário `outlined` neutro ("Encerrar ticket", altura mínima `44px`) exibido enquanto `ticket.status !== 'CLOSED'`. Fica posicionado no cabeçalho de ações do detalhe (ou ao lado do status no desktop e empilhado de forma limpa no mobile), sem competir visualmente com o formulário de réplica (`WAITING_USER_REPLY`).
- **Diálogo dedicado (`CloseTicketDialog`):**
  - Título claro com protocolo (`Encerrar ticket TK-XXXX`) e aviso breve de que o encerramento é definitivo e não permite reabertura.
  - 4 chips de sugestão rápida de um toque acima do campo de texto:
    - `"Já entendi como funciona"`
    - `"Resolvido por conta própria"`
    - `"Aberto por engano"`
    - `"Não é mais necessário"`
  - Ao tocar em um chip, o texto do campo `Justificativa` é preenchido imediatamente (permitindo confirmar em 2 toques ou editar livremente).
  - Campo multiline obrigatório (`fontSize >= 16px` no mobile, `maxLength: 5000`), validação inline e estado de envio (`Encerrando...`) desabilitando duplo clique.
- **Representação visual após encerramento pelo autor:**
  - `TicketProtocolStepper`: quando houver peça `USER_CANCELLATION`, monta dinamicamente apenas as etapas efetivamente registradas até o encerramento (ex.: `Abertura -> Encerrado pelo autor`, `Abertura -> Resposta -> Encerrado pelo autor` ou `Abertura -> Resposta -> Réplica -> Encerrado pelo autor`), todas marcadas como concluídas.
  - `TicketDecisionBanner`: ganha variante neutra (borda `divider`/`text.secondary`, ícone discreto de cancelamento) para `decision === 'CANCELLED'`, exibindo `"Ticket encerrado — Cancelado pelo autor"` e a data/hora de encerramento (omitindo a linha redundante `"Motivo: Encerrado pelo autor"` quando `decisionReason === 'CANCELLED_BY_USER'`, já que a justificativa completa aparece logo abaixo na timeline).
  - `TicketDecisionChip`: renderiza variante neutra (`color="default"`, `variant="outlined"`) para `CANCELLED`.
  - `AdminTicketsListPage`: adiciona chip de filtro `Cancelados` (`CANCELLED`) junto de `Acatados` e `Recusados` nas abas `Encerrados` e `Todos`.

## Risks / Trade-offs

- **[Alteração de enums PostgreSQL]** → Adicionar valores com `ALTER TYPE ... ADD VALUE` é uma operação segura e não destrutiva no PostgreSQL, mas não é facilmente reversível via `DROP VALUE`. Mitigação: gerar migração Prisma versionada revisada, sem uso de `db push`.
- **[Admin respondendo simultaneamente ao fechamento pelo autor]** → A condição otimista `where: { id, status: expectedStatus }` (no admin) e `status: { not: CLOSED }` (no autor) garante que apenas uma operação vença e a outra receba `409 Conflict` com mensagem clara em português, instruindo recarregar o estado atualizado.
- **[Redundância visual entre motivo estruturado e justificativa]** → Ocultar o rótulo redundante de `CANCELLED_BY_USER` no banner (mantendo-o disponível no contrato da API) evita repetir "Cancelado pelo autor / Motivo: Encerrado pelo autor" na mesma caixa.

## Migration Plan

1. Atualizar os enums em `backend/prisma/schema.prisma` (`SupportTicketDecision`, `SupportTicketDecisionReason`, `SupportTicketStage`).
2. Gerar migração Prisma versionada em `backend/prisma/migrations/` com `npx prisma migrate dev --name add_support_ticket_user_cancellation` (ou `--create-only` + revisão) e regenerar o Prisma Client.
3. Publicar backend (compatível retroativamente com tickets existentes, pois apenas adiciona valores aos enums e um novo endpoint) seguido do frontend.
