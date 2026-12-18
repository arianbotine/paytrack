# Proposal

## Why

O fluxo atual de login com Google utiliza `better-auth` como camada intermediária de OAuth Redirect, o que introduziu 4 tabelas paralelas (`ba_*`), um middleware customizado para contornar supressão de cookies em CDN (expondo o token de sessão na query string `?session=...`), identificação de usuário apenas por e-mail (em vez do `sub` imutável do Google) e um botão fora das diretrizes oficiais de branding do Google. Refatorar agora para uma arquitetura de identidade federada com adaptadores isolados por provedor — começando pelo **Google Identity Services (GIS)** + **`google-auth-library`** — alinha o sistema às recomendações oficiais mais modernas do Google, elimina código e workarounds frágeis e prepara o terreno para novos provedores sociais (Microsoft, Apple, etc.) com unificação segura de contas por e-mail.

## What Changes

- **Arquitetura federada com adaptadores isolados por provedor:** introduzir um core padronizado (`FederatedAuthService` + contrato `VerifiedExternalIdentity`) e uma nova tabela `user_identities` (`user_id`, `provider`, `provider_account_id`, `provider_email`) com chave estrangeira `ON DELETE CASCADE` para `users`.
- **Unificação segura de contas por e-mail:** buscar identidades primariamente por `(provider, provider_account_id)` (`sub`); quando inédito, exigir `emailVerified === true` para vincular automaticamente a uma conta existente pelo e-mail normalizado preservando `users.password` (permitindo login tanto pelo provedor quanto por e-mail/senha) ou provisionar uma nova conta ativa sem organizações.
- **Adaptador Google moderno (GIS + `google-auth-library`):**
  - **BREAKING:** substituir o fluxo `GET /api/auth-social/*` + `POST /api/auth/google/token` por um endpoint dedicado `POST /api/auth/google` que recebe `{ idToken }`, valida criptograficamente via `OAuth2Client.verifyIdToken` (`aud`, `iss`, `exp`, assinatura RS256 e `email_verified`) e retorna a sessão JWT + `refreshToken` `httpOnly` da aplicação.
  - No frontend, renderizar o botão oficial **Sign in with Google** via Google Identity Services (GIS) em modo popup na `LoginPage` e `RegisterPage` (sem One Tap automático), eliminando a tela intermediária `/auth/google/callback` e o hotlink de `favicon.ico`.
- **Remoção total de código morto (zero resíduos):**
  - **BREAKING:** remover `better-auth` (dependência, configuração, adaptador Prisma, middleware Express, serviço de sessão social, endpoint `POST /api/auth/google/token`, `GoogleTokenDto`, método legado `loginWithGoogle` e limpeza manual `deleteWithSocialAuth`), `GoogleCallbackPage` e rota `/auth/google/callback`, variáveis obsoletas (`GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET`, `API_URL` se exclusiva do OAuth), além de migrar eventuais vínculos existentes de `ba_account`/`ba_user` para `user_identities` e executar `DROP TABLE` das 4 tabelas `ba_*` na migração Prisma versionada.
  - Atualizar documentação (`README.md`, `.github/instructions/backend-architecture.md`, `render.yaml`, `.env.example`) e specs afetadas.

## Capabilities

### New Capabilities

- `federated-auth`: Autenticação federada multi-provedor com adaptadores isolados por provedor, endpoints dedicados, validação criptográfica de credenciais externas, vínculo persistente por `(provider, provider_account_id)`, unificação segura de contas por e-mail verificado (preservando login por senha) e integração oficial Google Identity Services (GIS) no frontend e backend.

### Modified Capabilities

- `admin-user-lifecycle`: Atualizar o requisito de exclusão permanente de usuário (`DELETE /admin/users/:userId`) para refletir a remoção automática em cascata das identidades federadas em `user_identities` no lugar da limpeza manual das antigas tabelas `ba_*`.

## Impact

- **Banco de dados (`backend/prisma/`):** migração versionada criando enum `AuthProvider` e tabela `user_identities`, realizando backfill de eventuais vínculos Google de `ba_account`/`ba_user` e removendo `ba_user`, `ba_session`, `ba_account` e `ba_verification`.
- **Backend (`backend/`):** novos componentes `UserIdentitiesRepository`, `FederatedAuthService`, `GoogleIdentityAdapter` e `POST /api/auth/google`; remoção completa de `better-auth`, `social-auth.middleware.ts`, `better-auth.config.ts`, `social-auth.service.ts`, `better-auth-database.adapter.ts`, `deleteWithSocialAuth` e `cors` (se sem outro uso). Adição de `google-auth-library`.
- **Frontend (`frontend/`):** adição de `@react-oauth/google` (ou wrapper GIS oficial), componente reutilizável de botão oficial Google em `LoginPage` e `RegisterPage`, variável `VITE_GOOGLE_CLIENT_ID`, remoção de `GoogleCallbackPage.tsx` e da rota `/auth/google/callback`.
- **Infraestrutura e documentação:** atualização de `backend/.env.example`, `frontend/.env.example`, `render.yaml`, `README.md` e `.github/instructions/backend-architecture.md`.
