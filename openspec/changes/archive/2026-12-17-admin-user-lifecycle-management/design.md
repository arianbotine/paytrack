# Design

## Context

Ver `proposal.md` para motivação e escopo.

Estado atual relevante no repositório:
- **Banco (`backend/prisma/schema.prisma`):** `User` já possui `isActive`, `isSystemAdmin` e `lastLoginAt`. `UserOrganization` tem `onDelete: Cascade` para `User` e `Organization`. `AuditLog` tem `userId` opcional com `onDelete: SetNull`. Nenhuma entidade financeira (`Payable`, `Receivable`, `Payment`, etc.) referencia `User` diretamente. As tabelas do `better-auth` (`BaUser`, `BaSession`, `BaAccount`, `BaVerification`) não têm FK para `User` e se correlacionam por `email`.
- **Guards (`backend/src/modules/auth/auth.module.ts`):** Os guards globais executam na ordem `JwtAuthGuard` → `RolesGuard` → `OrganizationGuard`. Atualmente `JwtAuthGuard` verifica apenas a assinatura do JWT sem consultar o banco. `DatabaseModule` é global, disponibilizando `UsersRepository` e `UserOrganizationsRepository` para injeção.
- **Auth (`backend/src/modules/auth/auth.service.ts`):** `login`, `loginWithGoogle`, `selectOrganization` e `refreshTokens` já checam `user.isActive`, mas `getProfile` (`/auth/me`) não checa `user.isActive`, e `refreshTokens` mantém `payload.organizationId` mesmo quando o vínculo não existe mais.
- **Users (`backend/src/modules/users/`):** `AdminUsersController` já expõe `DELETE /admin/users/:userId/organizations/:organizationId`, mas não expõe `DELETE /admin/users/:userId` nem `isActive` em `UpdateSystemUserDto`. `USER_PUBLIC_SELECT` em `UsersRepository` omite `lastLoginAt`.
- **Frontend (`frontend/src/features/admin/pages/AdminUsersPage.tsx`):** Tabela simples de 4 colunas (`Nome`, `Email`, `Organizações`, `Ações`) sem status, sem datas, sem ordenação, sem remoção de organização e sem inativação/exclusão. O componente compartilhado `ConfirmDialog` (`frontend/src/shared/components/ConfirmDialog.tsx`) e o store `useUIStore` (`showNotification`) já existem no projeto.

## Goals / Non-Goals

**Goals:**
- Garantir bloqueio imediato na próxima requisição após inativação, exclusão ou desassociação de organização, mantendo o custo de consulta no guard mínimo (1 query enxuta por requisição autenticada).
- Garantir atomicidade na exclusão permanente de usuário, incluindo limpeza de contas/sessões `better-auth`.
- Proibir absolutamente a exclusão de qualquer usuário `isSystemAdmin: true` tanto no backend quanto na UI.
- Entregar uma `AdminUsersPage` limpa, escaneável e alinhada ao modo *Operate* (MUI nativo, ações inline nos chips de organização, menu contextual portalizado, ordenação por datas com `lastLoginAt DESC NULLS LAST` como padrão).

**Non-Goals:**
- Alterar schema Prisma ou criar novas migrações (não há necessidade estrutural).
- Introduzir Redis/blacklist distribuída de JWT neste momento.
- Alterar a tela de usuários por organização (`frontend/src/features/users/pages/UsersPage.tsx`) ou fluxos do `bff-mobile` / `mobile`.
- Alterar o comportamento de `AdminOrganizationsPage` ou criar `PRODUCT.md`/`DESIGN.md` globais.

## Decisions

### 1. Validação imediata de sessão no `JwtAuthGuard` + `OrganizationGuard`
- **Decisão:** Injetar `UsersRepository` no `JwtAuthGuard` (usando um novo método enxuto `findAuthSessionState(userId, organizationId?)`) para verificar em **uma única query** (`select: { id, isActive, isSystemAdmin, organizations: ... }`):
  1. Se `!user || !user.isActive` → lançar `UnauthorizedException('Usuário inativo ou não encontrado')` (`401`). O interceptor de refresh do frontend (`frontend/src/lib/api.ts`) tentará `/auth/refresh`, receberá `401` e encerrará a sessão imediatamente.
  2. Atualizar `request['user'].isSystemAdmin` com o valor atual do banco e, quando o token possui `payload.organizationId` e o usuário não é `isSystemAdmin`, anexar o resultado da validação do vínculo (`organizationMembershipActive`) ou validar no `OrganizationGuard`:
     - Em rotas com `@SkipOrganizationCheck()` (como `/auth/me`, `/auth/select-organization`, `/auth/logout`), o usuário continua podendo operar para trocar de organização.
     - Em rotas protegidas por organização (`OrganizationGuard`), se o vínculo `UserOrganization` não existe/está inativo ou a `Organization` está inativa → lançar `ForbiddenException('Acesso à organização revogado')` (`403`).
- **Alternativas consideradas:**
  - *Blacklist de JWT em memória/Redis:* não sobrevive a múltiplas réplicas sem Redis (não há Redis no stack atual) e adiciona infraestrutura extra.
  - *Cache TTL curto (ex.: 30s):* violaria o requisito confirmado de bloqueio imediato na próxima requisição.
- **Justificativa:** 1 query por PK (`users.id`) + índice composto (`user_organizations(user_id, organization_id)`) tem latência sub-milissegundo no PostgreSQL e garante consistência forte sem novas dependências.

### 2. Correção do `AuthService.refreshTokens` e `getProfile`
- **Decisão:**
  - Em `AuthService.refreshTokens`, só repassar `organizationId` para `generateTokens` quando `currentOrganization` for efetivamente resolvido (ou quando `user.isSystemAdmin` e a organização continuar ativa); caso contrário, emitir o novo token com `organizationId: undefined` e `role: undefined`.
  - Em `AuthService.getProfile`, rejeitar com `UnauthorizedException` quando `!user || !user.isActive`.
- **Justificativa:** Evita que um refresh token perpetue um `organizationId` já revogado e fecha a brecha em `/auth/me`.

### 3. Exclusão total atômica (`DELETE /admin/users/:userId`) com limpeza `better-auth`
- **Decisão:**
  - `AdminUsersController` recebe `@Delete(':userId')` injetando `@CurrentUser('sub') currentUserId: string`.
  - `UsersService.deleteSystemUser(userId, currentUserId)`:
    1. Se `userId === currentUserId` → `ConflictException('Você não pode excluir seu próprio usuário')`.
    2. Busca o usuário; se não existir → `NotFoundException('Usuário não encontrado')`.
    3. Se `user.isSystemAdmin` → `ForbiddenException('Usuários administradores do sistema não podem ser excluídos')`.
    4. Executa em `transactionManager.run(async tx => ...)`:
       - Remove `ba_user` por `email` (se existir; `onDelete: Cascade` remove `ba_session` e `ba_account`).
       - Remove `ba_verification` por `identifier = email`.
       - Remove `user` por `id` (`onDelete: Cascade` remove `user_organizations`; `onDelete: SetNull` zera `audit_logs.user_id`).
- **Alternativa considerada:** Soft delete com coluna `deletedAt`. Rejeitada porque o usuário pediu explicitamente exclusão total definitiva separada da opção de inativação (`isActive: false`), além de `email` único precisar ser liberado para eventual recadastro limpo.

### 4. Regras de inativação administrativa (`PATCH /admin/users/:userId`)
- **Decisão:**
  - Estender `UpdateSystemUserDto` com `@IsBoolean() @IsOptional() isActive?: boolean`.
  - Passar `currentUserId` para `updateSystemUser(userId, updateDto, currentUserId)`.
  - Quando `updateDto.isActive === false`:
    - Se `userId === currentUserId` → `ConflictException('Você não pode inativar seu próprio usuário')`.
    - Se `user.isSystemAdmin` e a contagem de administradores ativos (`isSystemAdmin: true, isActive: true`) for `<= 1` → `ConflictException('Não é possível inativar o último administrador do sistema ativo')`.

### 5. Listagem com `lastLoginAt` e ordenação padrão
- **Decisão:**
  - Incluir `lastLoginAt: true` em `USER_PUBLIC_SELECT` no `UsersRepository` e no mapeamento de `UsersService.getAllUsers()`.
  - Alterar o `orderBy` de `findAllWithOrganizations()` para `[{ lastLoginAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }]`.
  - No frontend, inicializar estado de ordenação em `{ field: 'lastLoginAt', direction: 'desc' }` e ordenar com `useMemo` mantendo `lastLoginAt === null` sempre ao final da lista em ambas as direções (com desempate por `createdAt`).
- **Alternativa considerada:** Query params `sortBy`/`sortOrder` no backend. Como a tela carrega todos os usuários sem paginação, ordenar inicialmente no backend (padrão) e permitir alternância client-side via `TableSortLabel` oferece resposta instantânea sem roundtrip extra e mantém a API simples.

### 6. Arquitetura de UI da `AdminUsersPage` (Modo *Operate*)
- **Decisão:**
  - **Tabela (7 colunas):** `Nome` (com badge sutil `Admin` quando `isSystemAdmin`), `Email`, `Status` (Chip `Ativo` verde suave / `Inativo` neutro sem saturação), `Organizações` (Chips com `onDelete` inline + tooltip `"Remover de <Org>"`), `Cadastro` (`TableSortLabel`, `tabular-nums`), `Último acesso` (`TableSortLabel`, `tabular-nums`, `"Nunca acessou"` em `text.secondary` quando nulo), `Ações` (`IconButton` com `MoreVertIcon` abrindo `Menu` portalizado do MUI).
  - **Menu contextual por linha:**
    - `Editar`
    - `Associar organização`
    - `Inativar usuário` / `Reativar usuário` (desabilitado com tooltip ou oculto para o próprio usuário logado)
    - `Divider` + `Excluir permanentemente` (cor `error.main`) — **renderizado apenas quando `!user.isSystemAdmin`**.
  - **Confirmações:** Reutilizar `ConfirmDialog` para:
    1. Remover organização do usuário (confirmar desassociação de `<Org>`).
    2. Inativar usuário (confirmar bloqueio imediato de acesso, destacando que é reversível).
    3. Excluir permanentemente (severity `error`, explicando que remove conta, vínculos e acesso OAuth de forma irreversível e que para bloqueio temporário deve-se usar *Inativar*).
  - **Estados:** `Skeleton` por linha durante `isLoading`, empty state claro quando `users.length === 0`, e feedback via `useUIStore().showNotification` em sucesso/erro.

## Risks / Trade-offs

- **[Custo de 1 query por requisição no `JwtAuthGuard`]** → Consulta é pontual por PK (`users.id`) com `select` mínimo e índice único em `user_organizations(user_id, organization_id)`. Em caso de crescimento futuro de tráfego, pode ser otimizada com cache invalidado por evento sem alterar contratos.
- **[Impacto em testes unitários/E2E existentes que mockam `JwtAuthGuard` ou criam JWT sintético]** → Revisar e atualizar mocks de `UsersRepository` nos specs de `auth`/`guards` e garantir que testes E2E usem usuários reais criados no banco de teste.
- **[Aumento de largura da tabela com 7 colunas em telas menores]** → Manter `TableContainer` com scroll horizontal seguro, textos compactos (`whiteSpace: 'nowrap'` nas datas) e menu contextual único na coluna de ações em vez de múltiplos botões.

## Migration Plan

- Não há migração de banco de dados.
- Deploy padrão do backend seguido do frontend; como o novo campo `lastLoginAt` em `GET /admin/users` e o endpoint `DELETE /admin/users/:userId` são aditivos, a transição é retrocompatível.
- Rollback: reversão direta do commit/deploy sem impacto em dados persistidos.
