# Proposal

## Why

O painel administrativo de usuários (`AdminUsersPage`) atualmente permite apenas criar, editar dados básicos e associar organizações — não oferece meios para desassociar organizações, inativar/reativar contas, excluir permanentemente um usuário do sistema ou auditar datas de cadastro e último acesso. Além disso, o `JwtAuthGuard` valida apenas a assinatura do JWT de forma stateless, permitindo que usuários inativados, excluídos ou removidos de uma organização continuem operando até a expiração do access token.

## What Changes

- **Inativação e reativação de usuários (Admin):**
  - Expor `isActive` no fluxo administrativo de atualização (`PATCH /admin/users/:userId`), impedindo auto-inativação e a inativação do último administrador do sistema ativo.
  - Garantir que `GET /auth/me` também rejeite usuários inativos.
- **Exclusão total permanente de usuários (Admin):**
  - Adicionar endpoint `DELETE /admin/users/:userId` para deleção definitiva do usuário em transação atômica, removendo também registros correspondentes do `better-auth` (`ba_user` por e-mail, com cascade em `ba_session` e `ba_account`, além de `ba_verification`) para evitar estado zumbi no login social com Google.
  - Preservar histórico financeiro (entidades financeiras pertencem à `Organization`) e registros de auditoria (`AuditLog.userId` passa a `null` via `onDelete: SetNull`).
  - Bloquear de forma absoluta a exclusão de qualquer usuário com `isSystemAdmin: true` (além de auto-exclusão).
- **Remoção de organização vinculada ao usuário (Admin):**
  - Integrar na tela administrativa o endpoint existente `DELETE /admin/users/:userId/organizations/:organizationId`.
  - Corrigir `AuthService.refreshTokens` para limpar `organizationId` e `role` no novo token quando o vínculo com a organização selecionada não existir mais.
- **Bloqueio imediato na próxima requisição:**
  - Atualizar a validação de autenticação/autorização para verificar o estado atual do usuário no banco (`User` existente e `isActive: true`) e, quando aplicável, a validade do vínculo ativo com a organização do token (`UserOrganization.isActive` e `Organization.isActive`), revogando acesso imediatamente na próxima requisição.
- **Evolução da tela `AdminUsersPage` (modo *Operate*):**
  - Retornar `lastLoginAt` em `GET /admin/users` com ordenação padrão por `lastLoginAt DESC NULLS LAST, createdAt DESC`.
  - Exibir colunas **Status**, **Cadastro** e **Último acesso** com ordenação interativa por data de cadastro e último acesso (padrão: último acesso do mais recente ao mais antigo, com usuários sem acesso ao final).
  - Permitir remoção inline de organização no `Chip` (com confirmação via `ConfirmDialog`), menu contextual de ações por linha (Editar, Associar, Inativar/Reativar, Excluir permanentemente oculto para `isSystemAdmin`), skeleton loading, empty state e notificações toast.

## Capabilities

### New Capabilities
- `admin-user-lifecycle`: Gestão completa do ciclo de vida de usuários pelo painel administrativo (listagem com datas e ordenação, desassociação de organizações, inativação/reativação, exclusão permanente com limpeza de contas OAuth `better-auth`, proteção absoluta de administradores do sistema e bloqueio imediato de requisições após revogação).

### Modified Capabilities
<!-- Nenhuma capability existente em openspec/specs/ tem requisitos alterados por esta mudança. -->

## Impact

- **Backend (`backend/`):**
  - `src/modules/users/` (`users.controller.ts`, `users.service.ts`, `dto/user.dto.ts`)
  - `src/infrastructure/database/repositories/` (`users.repository.ts`, possivelmente suporte à limpeza de `ba_user`/`ba_verification` na transação)
  - `src/modules/auth/` (`auth.service.ts`)
  - `src/shared/guards/` (`jwt-auth.guard.ts` e/ou `organization.guard.ts`)
  - Testes unitários e E2E de `users`, `auth` e guards.
  - **Banco de dados:** nenhuma alteração de schema ou migração necessária (`User.isActive`, `User.lastLoginAt`, `UserOrganization` com `onDelete: Cascade` e `AuditLog` com `onDelete: SetNull` já existem no `schema.prisma`).
- **Frontend (`frontend/`):**
  - `src/features/admin/pages/AdminUsersPage.tsx` (e componentes auxiliares se necessário, reutilizando `ConfirmDialog` e `useUIStore`).
  - Testes de UI / E2E da tela administrativa de usuários, se aplicável.
