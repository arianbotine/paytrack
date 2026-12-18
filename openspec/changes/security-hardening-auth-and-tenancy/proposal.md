# Proposal

## Why

Uma auditoria defensiva na infraestrutura de produção (Vercel + Render free + Neon PostgreSQL), no backend e no frontend do PayTrack identificou vulnerabilidades críticas e altas de autorização, isolamento multi-tenant, CORS e ciclo de vida de sessão — incluindo tomada de conta cross-tenant via `PATCH /users/:id`, escalada de privilégio `ADMIN -> OWNER`, escrita/exclusão liberada para `VIEWER`, IDOR via chaves estrangeiras em lançamentos financeiros, bypass de verificação de senha atual, tokens JWT com TTL de 7 dias persistidos em `localStorage`, refresh tokens stateless sem revogação real e ausência de headers de segurança (CSP, HSTS, Helmet). Precisamos eliminar esses riscos graves imediatamente e elevar a postura de segurança da aplicação sem alterar a stack de infraestrutura gratuita atual nem quebrar a compatibilidade com o `bff-mobile` e o app mobile.

## What Changes

### Fase 1 — Onda 1 (Correções Críticas e Altas de Autorização, Multi-Tenancy e Infra)
- **Escopo estrito de `PATCH /users/:id` por organização:** restringir mutações via endpoint organizacional aos dados de vínculo (`UserOrganization.role` e `UserOrganization.isActive`), impedindo que administradores de uma organização alterem `password`, `email` ou `isActive` globais de usuários `SystemAdmin` ou pertencentes a múltiplas organizações. **BREAKING** para clientes que enviavam alterações globais de credenciais de terceiros via `PATCH /users/:id`.
- **Hierarquia de papéis em gestão de usuários:** impedir que `ADMIN` crie, promova, rebaixe ou remova usuários com papel `OWNER` (incluindo autopromoção).
- **Separação de alteração de senha no próprio perfil:** remover `password` de `UpdateProfileDto` e de `PATCH /users/me`, exigindo uso exclusivo de `PATCH /users/me/password` (com validação de `currentPassword`).
- **RBAC completo nos cadastros base:** aplicar `@Roles` em todos os endpoints `POST`, `PATCH` e `DELETE` de `categories`, `customers`, `vendors` e `tags`, impedindo mutação/exclusão por `VIEWER`.
- **Validação multi-tenant de chaves estrangeiras:** validar que `vendorId`, `customerId`, `categoryId` e `tagIds` pertencem à `organizationId` autenticada antes de criar/atualizar payables, receivables, parcelas e itens de parcela.
- **Hardening de rede e CORS no backend:** parsear `CORS_ORIGINS` como lista separada por vírgula, tornar o CORS fail-closed em produção quando a variável estiver ausente, remover origens `localhost` do `render.yaml` de produção e habilitar `trust proxy` para que o `ThrottlerGuard` identifique o IP real do cliente atrás do Render.

### Fase 2 — Onda 2 (Sessão Stateful, Tokens Efêmeros e Security Headers)
- **Sessões de refresh persistidas e rotacionadas:** criar tabela `RefreshSession` via migração Prisma versionada armazenando hash SHA-256 do refresh token e `familyId`, implementando rotação a cada `/auth/refresh`, detecção de reuso (revogando toda a família) e revogação server-side em `logout`, troca de senha e desativação de usuário.
- **Endurecimento de cookies, JWT e `/auth/refresh`:** reduzir `JWT_EXPIRES_IN` em produção de `7d` para `15m`, restringir o cookie `refreshToken` para `Path=/api/auth` (mantendo o nome `refreshToken` para compatibilidade com o `bff-mobile`), validar o header `Origin` quando presente em `POST /api/auth/refresh` e adicionar `helmet()` + desativação de `x-powered-by` no backend.
- **Access token somente em memória no frontend:** remover `accessToken` da persistência em `localStorage` (`authStore`), inicializar sessão autenticada no carregamento da SPA via refresh silencioso (`POST /auth/refresh`) e isentar `/auth/google` e `/auth/register` do hard-redirect de 401 no interceptor.
- **Headers de segurança no frontend (Vercel):** adicionar `Content-Security-Policy` (com `script-src 'self' https://accounts.google.com` sem `'unsafe-inline'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` e `Strict-Transport-Security` em `frontend/vercel.json`.

## Capabilities

### New Capabilities
- `tenant-rbac-and-isolation`: Regras duráveis de isolamento multi-tenant na gestão de usuários, hierarquia de papéis (`OWNER` vs `ADMIN`), proteção RBAC nos cadastros base, validação de propriedade de chaves estrangeiras em lançamentos financeiros e separação de fluxo de alteração de senha.
- `session-lifecycle-and-http-security`: Regras duráveis de ciclo de vida de sessão stateful com rotação e detecção de reuso de refresh tokens, access tokens efêmeros somente em memória no web, validação de origem em refresh, CORS fail-closed, `trust proxy` e headers de segurança HTTP no backend.

### Modified Capabilities
- `frontend-build-and-deploy`: Acrescenta requisitos de headers HTTP de segurança (CSP, proteção contra clickjacking, MIME sniffing, referrer, permissions e HSTS) na configuração de deploy do frontend na Vercel (`frontend/vercel.json`).

## Impact

- **Backend (`backend/`):** `main.ts`, `users` (`users.controller.ts`, `users.service.ts`, `dto/user.dto.ts`), `categories`, `customers`, `vendors`, `tags`, `payables/use-cases/*`, `receivables/use-cases/*`, `auth` (`auth.controller.ts`, `auth.service.ts`), `shared/utils/cookie.util.ts`, nova dependência `helmet`, novo repositório de sessões e migração Prisma em `backend/prisma/`.
- **Frontend (`frontend/`):** `src/lib/stores/authStore.ts`, `src/lib/api/interceptors.ts`, bootstrap de autenticação em `src/App.tsx` / `src/main.tsx`, `frontend/vercel.json` e ajuste de UI/fluxos de edição de usuário caso necessário.
- **Infraestrutura (`render.yaml`):** remoção de `localhost` de `CORS_ORIGINS` e alteração de `JWT_EXPIRES_IN` para `15m` (sem alteração de provedores, planos free ou domínios).
- **Compatibilidade (`bff-mobile/` e `mobile/`):** preservada — o cookie mantém nome `refreshToken`, `POST /auth/refresh` aceita chamadas server-to-server sem `Origin` do `bff-mobile` e o app mobile já renova access tokens de curta duração via `secureStorage`.
