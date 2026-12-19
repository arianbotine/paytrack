# Design

## Context

Veja `proposal.md` para a motivação do problema. No estado atual do PayTrack:

- `backend/prisma/schema.prisma`: `User` possui `lastLoginAt`, mas não armazena qual foi a última organização acessada pelo usuário.
- `backend/src/modules/auth/auth.service.ts`:
  - `buildAuthSessionResponse()` só auto-seleciona uma organização quando `activeOrgs.length === 1`.
  - `refreshTokens()` só restaura `currentOrganization` quando `payload.organizationId` já está presente no refresh token e continua ativo/acessível; não há fallback para última organização nem para organização única.
  - `selectOrganization()` emite novos tokens escopados na organização escolhida, mas não persiste essa escolha no registro do usuário.
- `frontend/src/App.tsx`: `PrivateRoute` valida apenas `isAuthenticated` (`!!accessToken`) e monta `MainLayout` (que inclui `NotificationCenter`) e a página solicitada mesmo com `user.currentOrganization === undefined`.
- `frontend/src/features/auth/pages/LoginPage.tsx`, `GoogleSignInButton.tsx` e `RegisterPage.tsx` duplicam a regra de redirecionamento pós-autenticação.
- `frontend/src/features/auth/pages/SelectOrganizationPage.tsx` verifica `if (!user)` imediatamente sem aguardar `isBootstrapping` nem verificar `isAuthenticated`.

## Goals / Non-Goals

**Goals:**
- Garantir que o backend resolva automaticamente o contexto organizacional de forma consistente em login, login federado e refresh, reduzindo ao máximo sessões autenticadas sem organização quando existe uma escolha segura e determinística.
- Persistir `lastOrganizationId` no usuário no PostgreSQL via migração Prisma versionada.
- Garantir que nenhuma rota multi-tenant do frontend dispare requisições sem `currentOrganization`, redirecionando de forma fluida para o mesmo destino do fluxo de login e preservando a rota pretendida.
- Unificar a regra de redirecionamento pós-autenticação no frontend em um único ponto.

**Non-Goals:**
- Não alterar as regras de segurança do `OrganizationGuard` nem relaxar a exigência de `organizationId` em endpoints multi-tenant.
- Não alterar fluxos específicos do `mobile/` ou `bff-mobile/` além do ganho automático vindo da resposta de autenticação do backend.
- Não introduzir preferências no `localStorage` como fonte primária de última organização (a fonte de verdade fica no backend).
- Não redirecionar automaticamente usuários autenticados que visitem explicitamente `/select-organization` para trocar de empresa, exceto quando o usuário já tiver `currentOrganization` após um reload? **Atenção:** o usuário pode acessar `/select-organization` intencionalmente (ex.: vindo de `AdminLayout` ou de um link) mesmo sem org ou para trocar; portanto `/select-organization` deve permanecer acessível para usuários autenticados, exibindo a lista de organizações ou onboarding sem redirecionar forçadamente quem já está autenticado.

## Decisions

### 1. Persistência de `lastOrganizationId` na tabela `users`

- **Decisão:** Adicionar coluna opcional `last_organization_id` (`lastOrganizationId String? @map("last_organization_id")`) no model `User` em `backend/prisma/schema.prisma`, com relação opcional `lastOrganization Organization? @relation("UserLastOrganization", fields: [lastOrganizationId], references: [id], onDelete: SetNull)` e índice `@@index([lastOrganizationId])`.
- **Por quê:** Garante consistência entre dispositivos, navegadores e clientes (Web e Mobile), permite que `POST /auth/refresh` já devolva o JWT escopado na organização em uma única requisição (sem roundtrip extra de `POST /auth/select-organization` no bootstrap) e mantém integridade referencial automática com `ON DELETE SET NULL`.
- **Alternativas consideradas:**
  - *Apenas `localStorage` no frontend*: rejeitado porque não funciona entre dispositivos/abas limpas, exige 2 requisições sequenciais no bootstrap (`refresh` + `select-organization`) e não melhora o login normal nem o app mobile.
  - *Guardar apenas no `RefreshSession`*: rejeitado porque se perde ao fazer logout/novo login ou quando a sessão expira.

### 2. Helper determinístico de resolução de organização no `AuthService`

- **Decisão:** Extrair um método privado `resolveSessionOrganization(user, availableOrganizations, preferredOrganizationId?)` no `AuthService` usado por `refreshTokens()` e `buildAuthSessionResponse()`.
- **Ordem de prioridade:**
  1. `preferredOrganizationId` (passado apenas em `refreshTokens()` a partir de `payload.organizationId`), validando se existe em `availableOrganizations` (para `isSystemAdmin`) ou em `user.organizations` com `organization.isActive === true`.
  2. `user.lastOrganizationId`, aplicando exatamente a mesma validação de elegibilidade e atividade.
  3. Fallback de organização única: se `!user.isSystemAdmin` e `availableOrganizations.length === 1`, seleciona essa única organização ativa. (Para `isSystemAdmin`, manter o comportamento atual: só auto-seleciona se tiver `preferredOrganizationId` ou `lastOrganizationId` válido, ou se tiver exatamente 1 organização vinculada em `user.organizations` ativa — evitando escolher arbitrariamente a única empresa do sistema quando um SystemAdmin quer operar no `/admin`.)
  4. Caso contrário, retorna `undefined`.
- **Atualização de `lastOrganizationId`:**
  - `selectOrganization()` sempre persiste `lastOrganizationId = organizationId` (incluindo quando chamada via `redeemInviteCode()`).
  - Em `buildAuthSessionResponse()` e `refreshTokens()`, se a organização resolvida for diferente de `user.lastOrganizationId`, atualiza `lastOrganizationId` no banco (no caso de `buildAuthSessionResponse()`, pode atualizar junto com `lastLoginAt` em uma única operação `updateLastLogin`).
  - Se `user.lastOrganizationId` apontar para uma organização que não é mais válida/acessível e nenhuma outra for resolvida, limpa `lastOrganizationId = null` para evitar revalidações desnecessárias em sessões futuras.

### 3. Guarda de rotas multi-tenant e helper único de destino pós-auth no frontend

- **Decisão:** Criar um helper puro `resolvePostAuthRoute(user, fallbackPath = '/dashboard')` em `frontend/src/features/auth/utils/resolvePostAuthRoute.ts`:
  - Se `user.currentOrganization` existe → retorna `fallbackPath` (ex.: `/dashboard` ou rota pretendida sanitizada).
  - Senão, se `user.availableOrganizations.length > 0` → retorna `'/select-organization'`.
  - Senão, se `user.isSystemAdmin` → retorna `'/admin'`.
  - Senão → retorna `'/select-organization'` (onboarding com código de convite).
- **Aplicação em `PrivateRoute` (`frontend/src/App.tsx`):**
  - Se `isBootstrapping` → `<LoadingOverlay open />`.
  - Se `!authenticated || !user` → `<Navigate to="/login" replace />`.
  - Se `!user.currentOrganization`:
    - Se a rota for `/change-password` e `user.isSystemAdmin`? Observação: `MainLayout` monta `NotificationCenter` (que faz queries multi-tenant). Portanto, toda rota dentro de `MainLayout` requer `currentOrganization`. `PrivateRoute` redireciona via `<Navigate to={resolvePostAuthRoute(user)} replace state={{ from: intendedPath }} />`, onde `intendedPath = location.pathname + location.search` (quando não for `/`, `/login`, `/register` ou `/select-organization`).
  - Em `SelectOrganizationPage`:
    - Aguarda `isBootstrapping` exibindo `<LoadingOverlay open />`.
    - Se `!authenticated || !user` → `<Navigate to="/login" replace />`.
    - Após `handleSelectOrganization` ou `handleRedeemSubmit`, lê `location.state?.from` (validando que é um path interno seguro começando com `/` e não começa com `//`, nem é rota de auth) e navega para esse destino (ou `/dashboard` por padrão).
  - Em `useOrganizationChangeHandler`:
    - Manter o comportamento de limpeza de caches quando `previousOrgIdRef.current` **já existia** e muda para outro `organizationId` (troca real entre empresas). Quando `previousOrgIdRef.current` era `undefined` e passa a ter `organizationId` (seleção inicial a partir de `/select-organization`), o hook já entra no `if (!previousOrgIdRef.current)` e não sobrescreve a navegação de retorno para `location.state.from`!

### 4. Sincronização do `api.ts` / `setupRefreshInterceptor`

- **Observação:** Em `frontend/src/lib/api/interceptors.ts` (linha 122), quando ocorre um refresh reativo por `401` durante o uso da aplicação, o código atualmente faz apenas `useAuthStore.getState().setAccessToken(accessToken)` sem atualizar `user` (que pode ter mudado de `currentOrganization` caso a org anterior tenha sido desativada/revogada).
- **Decisão:** Quando a resposta de `/auth/refresh` no interceptor trouxer `user` além de `accessToken`, atualizar com `setAuth(user, accessToken)` para manter `user.currentOrganization` e `user.availableOrganizations` sincronizados com o novo token.

## Risks / Trade-offs

- **[Risk] Usuário multi-organização que esperava sempre escolher a empresa ao fazer login** → Mitigação: o `OrganizationSwitcher` permanece sempre acessível no topo do `MainLayout` para troca em 1 clique, e o ganho de fluidez evita telas intermediárias repetitivas.
- **[Risk] `AdminLayout` possui atalho para `/change-password` enquanto SystemAdmin está sem organização** → Mitigação: no escopo atual, se um SystemAdmin sem organização acessar `/change-password` sob `MainLayout`, ele seria redirecionado para `/select-organization` ou `/admin` em vez de receber 403 no `NotificationCenter`; como `AdminLayout` já permite selecionar organização no topo, esse comportamento é seguro e evita erros 403. (Pode ser evoluído futuramente para uma rota de perfil fora do `MainLayout` se necessário.)
- **[Risk] Loop de redirecionamento entre `PrivateRoute` e `/select-organization` ou `/admin`** → Mitigação: `/select-organization` e `/admin` ficam fora do `PrivateRoute` (`MainLayout`), e `resolvePostAuthRoute` nunca devolve uma rota dentro de `MainLayout` quando `currentOrganization` está ausente.
- **[Risk] Migração em produção com usuários existentes** → Mitigação: coluna `last_organization_id` é nullable (`NULL` por padrão), operação DDL rápida sem lock prolongado nem backfill obrigatório; usuários existentes passam a popular o campo naturalmente na próxima seleção/login/refresh.

## Migration Plan

1. Adicionar `lastOrganizationId` e relação `UserLastOrganization` em `backend/prisma/schema.prisma`.
2. Gerar migração Prisma versionada em `backend/prisma/migrations/<timestamp>_add_user_last_organization_id/migration.sql` (sem usar `db push`).
3. Aplicar backend (repositório + `AuthService` + testes unitários) e validar build/testes.
4. Aplicar frontend (`resolvePostAuthRoute`, `PrivateRoute`, `SelectOrganizationPage`, `LoginPage`, `GoogleSignInButton`, `RegisterPage`, `interceptors.ts`) e validar build + testes E2E mockados.
5. Rollback (se necessário): reverter código e, opcionalmente, remover coluna `last_organization_id` (como é nullable, o código antigo ignora a coluna sem quebrar).
