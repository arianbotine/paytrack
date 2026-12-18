# Design

## Context

Veja `proposal.md` para a motivação completa. Hoje o PayTrack possui um módulo `auth` em NestJS que emite seus próprios tokens (`accessToken` JWT + `refreshToken` em cookie `httpOnly`), mas delega o login com Google a uma instância paralela do `better-auth` montada antes dos body-parsers do Express (`social-auth.middleware.ts`), usando 4 tabelas `ba_*` desconectadas de `users` (sem FK) e um workaround de query string (`?session=TOKEN`) para contornar supressão de `Set-Cookie` em redirects cross-origin no CDN.

O roadmap do PayTrack prevê a adição de novos provedores externos (ex.: Microsoft, Apple) com unificação automática de contas por e-mail e isolamento técnico por provedor, permitindo adotar a biblioteca oficial e as boas práticas recomendadas por cada provedor.

## Goals / Non-Goals

**Goals:**
- Estabelecer um núcleo reutilizável de autenticação federada (`FederatedAuthService` + `UserIdentitiesRepository` + tabela `user_identities`) desacoplado das particularidades de cada provedor.
- Isolar cada provedor em seu próprio adaptador e endpoint dedicado (`POST /api/auth/google`), iniciando pelo padrão moderno recomendado pelo Google: **Google Identity Services (GIS)** no frontend + **`google-auth-library`** no backend.
- Garantir unificação segura de contas por e-mail verificado (`emailVerified === true`) mantendo `users.password` intacta, além de identificação primária por `(provider, providerAccountId)` (`sub`).
- Remover 100% do código morto, dependências, tabelas `ba_*`, rotas, páginas, variáveis e documentação do antigo fluxo `better-auth`.

**Non-Goals:**
- Implementar outros provedores além do Google nesta mudança (apenas deixar o contrato e o modelo de dados prontos).
- Habilitar Google One Tap automático no frontend.
- Implementar login com Google no aplicativo mobile (`mobile/` / `bff-mobile/`) nesta mudança (embora o endpoint `POST /api/auth/google` com `{ idToken }` já nasça compatível).
- Implementar fluxo de "Definir senha" para usuários criados exclusivamente via provedor externo.

## Decisions

### 1. Arquitetura "Adaptadores Isolados + Core Padronizado"
- **Decisão:** Criar uma interface/contrato `VerifiedExternalIdentity` (`provider`, `providerAccountId`, `email`, `emailVerified`, `name`) consumida por um serviço central `FederatedAuthService`. Cada provedor implementa seu próprio adaptador isolado (ex.: `GoogleIdentityAdapter` em `backend/src/modules/auth/providers/google-identity.adapter.ts`) usando sua SDK oficial.
- **Alternativa descartada:** Manter `better-auth` como camada única para futuros provedores. Embora reduza boilerplate inicial de OAuth genérico, acopla o sistema a 4 tabelas paralelas sem FK para `users`, exige middleware Express fora do pipeline NestJS e impede extrair o fluxo GIS nativo (popup + ID Token) sem workarounds de cookie cross-origin.

### 2. Endpoint dedicado por provedor (`POST /api/auth/google`)
- **Decisão:** Expor `POST /api/auth/google` com DTO dedicado (`GoogleLoginDto` contendo apenas `idToken: string`) em `AuthController`, em vez de um endpoint genérico `POST /api/auth/providers/:provider`.
- **Motivo:** Provedores futuros possuem payloads heterogêneos (ex.: Apple envia `{ idToken, user?: { name } }` apenas no primeiro consentimento; provedores OAuth puros podem enviar `{ code, redirectUri }`). Endpoints e DTOs dedicados preservam validação estrita (`ValidationPipe` com `whitelist: true` e `forbidNonWhitelisted: true`) e documentação Swagger precisa.

### 3. Verificação Google com `google-auth-library` (`OAuth2Client.verifyIdToken`)
- **Decisão:** Usar `OAuth2Client` da biblioteca oficial `google-auth-library` no `GoogleIdentityAdapter` com `audience: configService.get('GOOGLE_CLIENT_ID')`.
- **Detalhes:** O `verifyIdToken` valida automaticamente assinatura RS256 (com cache das chaves JWKS do Google), `iss` (`accounts.google.com` / `https://accounts.google.com`), `aud` e `exp`. O adaptador adicionalmente extrai `sub`, `email`, `email_verified` e `name`, rejeitando com `UnauthorizedException` caso `sub` ou `email` estejam ausentes ou `email_verified !== true`.
- **Credenciais:** Como o fluxo GIS de autenticação utiliza apenas ID Token, o backend precisa apenas de `GOOGLE_CLIENT_ID` (não requer `GOOGLE_CLIENT_SECRET` nem `BETTER_AUTH_SECRET`).

### 4. Tabela `user_identities` e regra de unificação atômica
- **Decisão:** Introduzir enum `AuthProvider { GOOGLE }` e model `UserIdentity` (`@@map("user_identities")`):
  - `id` (UUID PK)
  - `userId` (UUID FK -> `users.id`, `onDelete: Cascade`)
  - `provider` (`AuthProvider`)
  - `providerAccountId` (`String`, mapeado para `provider_account_id`)
  - `providerEmail` (`String?`, mapeado para `provider_email`)
  - `createdAt`, `updatedAt`
  - `@@unique([provider, providerAccountId])` e `@@index([userId])`
- **Algoritmo do `FederatedAuthService.authenticate(identity)` (em transação quando há escrita):**
  1. Exige `identity.emailVerified === true`; caso contrário, lança `UnauthorizedException`.
  2. Busca `UserIdentity` por `(provider, providerAccountId)` com `user` e organizações ativas.
     - Se encontrada: valida `user.isActive`, atualiza `providerEmail` se mudou e emite sessão via `AuthService.createSessionForUser(user)`.
  3. Se não encontrada: normaliza `email = identity.email.trim().toLowerCase()` e busca `User` por `email`.
     - Se `User` existir: valida `user.isActive`; cria `UserIdentity` vinculada a `user.id` (preservando `user.password` e organizações existentes) e emite sessão.
     - Se `User` não existir: cria `User` (`password: null`, `isActive: true`, `isSystemAdmin: false`) + `UserIdentity` atomicamente na mesma transação e emite sessão.
- **Concorrência:** Tratar eventual race condition de unique constraint (`P2002`) reconsultando a identidade/usuário ou deixando o banco garantir unicidade sem duplicatas.

### 5. Frontend com `@react-oauth/google` (GIS oficial) sem One Tap
- **Decisão:** Adicionar `@react-oauth/google` em `frontend/`, envolver a aplicação com `<GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>` (com fallback seguro quando a variável não estiver definida em ambientes de teste/dev sem Google) e criar um componente reutilizável `GoogleSignInButton` usando `<GoogleLogin>` em modo popup (sem `useOneTap`), respeitando as diretrizes oficiais de marca do Google.
- **Integração:** Usado em `LoginPage` e `RegisterPage`. No `onSuccess(credentialResponse)`, envia `POST /api/auth/google` com `{ idToken: credentialResponse.credential }`, atualiza `useAuthStore` e `lastUserStorage` (opcional/alinhado ao fluxo de login) e navega conforme as organizações do usuário. Remove integralmente `GoogleCallbackPage.tsx` e a rota `/auth/google/callback`.

### 6. Eliminação completa de código morto
- Remover arquivos: `better-auth.config.ts`, `social-auth.middleware.ts`, `social-auth.service.ts`, `better-auth-database.adapter.ts`, `GoogleCallbackPage.tsx`.
- Remover `app.use(socialAuthMiddleware)` em `main.ts` e avaliar se `bootstrap-env.ts` segue necessário (mantê-lo apenas se outros imports top-level dependerem dele; caso contrário, remover).
- Remover dependência `better-auth` (e `cors` / `@types/cors` se sem nenhum outro uso no backend).
- Simplificar `UsersRepository.deleteWithSocialAuth` -> `UsersRepository.delete(userId, tx)` aproveitando o `ON DELETE CASCADE` de `user_identities`, atualizando `UsersService` e testes unitários.
- Remover `POST /api/auth/google/token`, `GoogleTokenDto`, `AuthService.loginWithGoogle` e chamada `socialAuthService.signOut` no `logout`.
- Atualizar `backend/.env.example`, `frontend/.env.example`, `render.yaml`, `README.md` e `.github/instructions/backend-architecture.md`.

## Risks / Trade-offs

- **Configuração de Authorized JavaScript Origins no Google Cloud Console** → Com GIS em modo popup, o Google exige que a origem do frontend (ex.: `http://localhost:5173` e a URL de produção) esteja cadastrada em *Authorized JavaScript origins* do OAuth Client ID (em vez de *Authorized redirect URIs* do backend). Documentar claramente no `README.md` e validar no deploy.
- **Cabeçalho COOP (`Cross-Origin-Opener-Policy`) em servidores/proxies do frontend** → `frontend/vercel.json` envia explicitamente `Cross-Origin-Opener-Policy: same-origin-allow-popups` em `/(.*)` para garantir a comunicação do popup GIS no host da Vercel; no componente `GoogleSignInButton`, os callbacks são estabilizados (`useRef`/`useCallback`) e o `<GoogleLogin>` permanece montado durante o envio para evitar reinicializações duplicadas de `google.accounts.id.initialize()`.
- **Backfill de usuários existentes na migração Prisma** → Se houver usuários em produção que já logaram com Google via `better-auth`, a migração SQL executa `INSERT INTO "user_identities" ... SELECT ... FROM "ba_account" JOIN "ba_user" JOIN "users" ON LOWER(TRIM(ba_user.email)) = LOWER(TRIM(users.email)) WHERE ba_account.provider_id = 'google'` antes de executar `DROP TABLE` das tabelas `ba_*`. Mesmo para contas não presentes em `ba_account`, o próximo login com Google com `email_verified: true` fará a unificação automática sem atrito.
- **Variável `VITE_GOOGLE_CLIENT_ID` ausente em ambientes locais/CI/E2E** → Tratar graciosamente no frontend (não quebrar a renderização de `LoginPage`/`RegisterPage` se `VITE_GOOGLE_CLIENT_ID` estiver vazia, ocultando ou desabilitando o botão GIS).

## Migration Plan

1. Configurar *Authorized JavaScript origins* no Google Cloud Console para as origens do frontend (dev e produção) usando o mesmo `GOOGLE_CLIENT_ID`.
2. Adicionar `VITE_GOOGLE_CLIENT_ID` nas variáveis de ambiente do frontend (local e produção).
3. Aplicar a migração Prisma versionada (`prisma migrate deploy`), que cria `user_identities`, migra vínculos Google de `ba_account`/`ba_user` e remove `ba_user`, `ba_session`, `ba_account` e `ba_verification`.
4. Fazer deploy do backend e frontend atualizados e remover as variáveis obsoletas `GOOGLE_CLIENT_SECRET` e `BETTER_AUTH_SECRET` do ambiente de produção.
