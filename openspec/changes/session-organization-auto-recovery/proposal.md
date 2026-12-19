# Proposal

## Why

Ao acessar diretamente uma rota autenticada do aplicativo web (como `/dashboard`) com uma sessão válida porém sem organização selecionada no token — por exemplo, após um refresh sem `organizationId`, troca de ambiente ou desativação/revogação da organização anterior — o `PrivateRoute` permite a renderização imediata da tela, que dispara requisições multi-tenant e exibe erro `403 Forbidden` ("Selecione uma organização antes de continuar"), travando o usuário até que ele recarregue a página e selecione uma empresa manualmente. Além disso, usuários com múltiplas organizações precisam escolher manualmente a empresa a cada novo login por não existir persistência da última organização acessada.

## What Changes

- Persistir a última organização acessada pelo usuário no backend (`User.lastOrganizationId`, chave estrangeira opcional para `organizations` com `ON DELETE SET NULL`, via migração Prisma versionada).
- Atualizar `lastOrganizationId` sempre que uma organização for selecionada ou ativada na sessão (`selectOrganization`, `redeemInviteCode` e resoluções automáticas no login/refresh).
- Centralizar no `AuthService` a resolução automática da organização ativa tanto em `refreshTokens()` quanto em `buildAuthSessionResponse()` (login com e-mail/senha e login federado Google), seguindo ordem determinística:
  1. `organizationId` presente no refresh token (se ainda ativa e acessível pelo usuário);
  2. `user.lastOrganizationId` (se ainda ativa e acessível pelo usuário);
  3. Única organização ativa disponível (quando o usuário possuir exatamente 1 organização ativa);
  4. `undefined` quando não houver organização elegível ou houver múltiplas sem histórico válido.
- Blindar o roteamento autenticado no frontend (`PrivateRoute`) para nunca renderizar `MainLayout` nem páginas multi-tenant quando `user.currentOrganization` estiver ausente, redirecionando automaticamente para o mesmo destino do fluxo normal de login (`/select-organization` ou `/admin` para `isSystemAdmin` sem organizações) e preservando a rota pretendida para retorno após seleção.
- Centralizar a lógica de destino pós-autenticação em um helper compartilhado usado por `LoginPage`, `GoogleSignInButton`, `RegisterPage` e `PrivateRoute`.
- Corrigir `SelectOrganizationPage` para aguardar o término de `isBootstrapping` e validar `isAuthenticated` antes de redirecionar para `/login`, evitando redirecionamentos indevidos em reloads diretos.

## Capabilities

### New Capabilities
- `session-organization-context`: Persistência da última organização acessada por usuário, resolução automática determinística de contexto organizacional em login/refresh no backend e guarda de rotas multi-tenant com redirecionamento fluido no frontend.

### Modified Capabilities
<!-- Nenhuma spec existente tem seus requisitos alterados. -->

## Impact

- **Banco de dados (`backend/prisma/`)**: Nova coluna nullable `last_organization_id` em `users` com FK para `organizations(id)` (`ON DELETE SET NULL`) e migração Prisma versionada.
- **Backend (`backend/src/`)**: `UsersRepository` (atualização de `lastOrganizationId` e seleção do campo nos métodos de autenticação) e `AuthService` (resolução automática em `buildAuthSessionResponse` e `refreshTokens`, atualização em `selectOrganization` e `redeemInviteCode`, testes unitários).
- **Frontend (`frontend/src/`)**: Novo helper de resolução de rota pós-auth, atualização de `PrivateRoute` em `App.tsx`, `SelectOrganizationPage.tsx`, `LoginPage.tsx`, `GoogleSignInButton.tsx`, `RegisterPage.tsx` e cobertura de testes E2E mockados.
- **Mobile / BFF (`mobile/`, `bff-mobile/`)**: Sem alterações quebradoras; o mobile passa a receber automaticamente `currentOrganization` pré-selecionada pelo backend em login/refresh quando houver `lastOrganizationId` válido.
