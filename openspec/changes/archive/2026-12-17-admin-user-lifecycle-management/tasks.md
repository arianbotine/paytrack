# Tasks

## 1. Repositório e listagem administrativa com datas

- [x] 1.1 Atualizar `UsersRepository` (`backend/src/infrastructure/database/repositories/users.repository.ts`) para incluir `lastLoginAt` em `USER_PUBLIC_SELECT`, ordenar `findAllWithOrganizations()` por `lastLoginAt DESC NULLS LAST` e `createdAt DESC`, e adicionar métodos `countActiveSystemAdmins()`, `findAuthSessionState(userId, organizationId?)` e `deleteWithSocialAuth(userId, email, tx)` (removendo `ba_user`, `ba_verification` e `user`), verificando com `cd backend && npm run build`.
- [x] 1.2 Atualizar `UsersService.getAllUsers()` (`backend/src/modules/users/users.service.ts`) para retornar `lastLoginAt` em cada usuário da listagem administrativa e adicionar/atualizar teste unitário garantindo o mapeamento de `lastLoginAt` e `createdAt` (`cd backend && npm test -- users`).

## 2. Inativação, reativação e exclusão permanente no backend

- [x] 2.1 Estender `UpdateSystemUserDto` (`backend/src/modules/users/dto/user.dto.ts`) com `isActive?: boolean`, atualizar `AdminUsersController.updateUser` e `UsersService.updateSystemUser` para aceitar `isActive` com proteção contra auto-inativação e contra inativação do último `isSystemAdmin` ativo, verificando com testes unitários cobrindo inativação, reativação, auto-inativação e último admin (`cd backend && npm test -- users`).
- [x] 2.2 Adicionar endpoint `DELETE /admin/users/:userId` em `AdminUsersController` e método `UsersService.deleteSystemUser(userId, currentUserId)` com bloqueio absoluto para qualquer `isSystemAdmin: true`, bloqueio de auto-exclusão e transação atômica removendo `User` + `BaUser`/`BaVerification`, verificando com testes unitários cobrindo sucesso, proteção de system admin, auto-exclusão e usuário inexistente (`cd backend && npm test -- users`).

## 3. Bloqueio imediato na próxima requisição e correções de Auth

- [x] 3.1 Atualizar `AuthService` (`backend/src/modules/auth/auth.service.ts`) para rejeitar `!user.isActive` em `getProfile` (`/auth/me`) e para limpar `organizationId` e `role` em `refreshTokens` quando o vínculo organizacional não existir ou estiver inativo, verificando com testes unitários do módulo `auth` (`cd backend && npm test -- auth`).
- [x] 3.2 Atualizar `JwtAuthGuard` e `OrganizationGuard` (`backend/src/shared/guards/`) para validar em banco o estado atual do usuário (`401 Unauthorized` se excluído ou inativo) e do vínculo organizacional (`403 Forbidden` em rotas de organização se o vínculo foi removido ou a organização está inativa, preservando rotas `@SkipOrganizationCheck()`), verificando com testes unitários dos guards (`cd backend && npm test -- guard`).

## 4. Tela administrativa de usuários (`AdminUsersPage`)

- [x] 4.1 Reestruturar `AdminUsersPage` (`frontend/src/features/admin/pages/AdminUsersPage.tsx`) seguindo o modo *Operate* (`impeccable`): adicionar colunas `Status`, `Cadastro` e `Último acesso` (com `tabular-nums`, `"Nunca acessou"` para `null` e ordenação via `TableSortLabel` com padrão `lastLoginAt DESC NULLS LAST`), skeleton loading, empty state e notificações via `useUIStore().showNotification`, verificando com `cd frontend && npm run build`.
- [x] 4.2 Adicionar remoção inline de organização no `Chip` (`onDelete` com tooltip e `ConfirmDialog` acionando `DELETE /admin/users/:userId/organizations/:organizationId`) e menu contextual (`MoreVertIcon` + MUI `Menu` em portal) com `Editar`, `Associar organização`, `Inativar/Reativar` (bloqueado para o próprio usuário logado) e `Divider` + `Excluir permanentemente` em `error.main` (oculto para qualquer `isSystemAdmin: true`, com `ConfirmDialog` destrutivo explícito), verificando com `cd frontend && npm run build`.

## 5. Verificação integrada

- [x] 5.1 Executar suíte de build e testes do backend (`cd backend && npm run build && npm test`) e build do frontend (`cd frontend && npm run build`) e confirmar que não há regressões.
- [x] 5.2 Validar o fluxo ponta a ponta no painel admin (listagem ordenada por último acesso, alternância de ordenação, remoção de organização, inativação/reativação e exclusão permanente com bloqueio imediato de sessão ativa e proteção de `isSystemAdmin`), confirmando os cenários da spec `admin-user-lifecycle`.
