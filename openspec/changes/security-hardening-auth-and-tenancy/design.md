# Design

## Context

Ver `proposal.md` para motivação e escopo. O PayTrack opera em infraestrutura gratuita fixa composta por:
- **Frontend SPA (React + Vite + MUI):** hospedado na Vercel (`paytrack-five.vercel.app`), consumindo a API diretamente via `VITE_API_URL`.
- **Backend API (NestJS + Prisma):** hospedado no Render (`paytrack-backend.onrender.com`) atrás de proxy reverso, sujeito a cold starts no plano free (o frontend possui detecção e retry dedicados em `frontend/src/lib/api/interceptors.ts`).
- **Banco de Dados:** Neon PostgreSQL.
- **BFF Mobile (`bff-mobile`):** proxy NestJS que extrai `refreshToken=<valor>` do header `Set-Cookie` da API e o reencaminha como `Cookie: refreshToken=...` em chamadas server-to-server sem header `Origin`.

## Goals / Non-Goals

**Goals:**
- Eliminar todas as vulnerabilidades P0 de autorização, multi-tenancy e rede (Fase 1) antes de alterar o modelo de sessão (Fase 2), garantindo entregas incrementais verificáveis.
- Implementar sessão stateful de refresh token com rotação e detecção de reuso no PostgreSQL (Neon), sem introduzir Redis ou novos serviços pagos.
- Manter 100% de compatibilidade com `bff-mobile`, `mobile` e o detector de cold start do Render free.
- Aplicar defesa em profundidade de headers HTTP tanto no Render (`helmet`) quanto na Vercel (`vercel.json`).

**Non-Goals:**
- Trocar provedores de hospedagem, adicionar domínio customizado ou introduzir proxy reverso na Vercel (`/api/* -> Render`), pois o cold start do Render free pode exceder o timeout de rewrite da Vercel.
- Implementar itens das Ondas 3 e 4 (anti-formula CSV, `IdempotencyInterceptor` distribuído, gravação de `AuditLog`, hash de invite codes, upgrade do `zod`), que ficarão para changes posteriores.
- Refatorar módulos legados (`categories`, `customers`, `vendors`, `tags`, `users`) para a arquitetura Clean/DDD dos módulos refatorados.

## Decisions

### 1. Escopo organizacional de `PATCH /users/:id` e hierarquia de papéis (Fase 1)
- **Decisão:** Em `UsersService.update()`, carregar o usuário alvo com suas organizações e `isSystemAdmin`. Bloquear qualquer alteração se o alvo for `isSystemAdmin`. Escopar a mutação ao vínculo `UserOrganization` (`role`, `isActive` do vínculo via `UserOrganizationsRepository`) e impedir alteração de `email`/`password`/`User.isActive` global para usuários multi-organização. Passar `currentUserRole` do controller para `UsersService.create/update/remove` e rejeitar qualquer operação de `ADMIN` que crie, promova para, altere ou remova um `OWNER`.
- **Alternativa considerada:** Permitir que `OWNER` redefina senha de qualquer usuário da org. Rejeitada porque o modelo de identidade é global (`User` único por e-mail entre tenants), logo reset de senha por admin de um tenant permite tomada de conta em outros tenants.
- **Separação de senha própria:** Omitir `'password'` de `UpdateProfileDto` (`OmitType(PartialType(CreateUserDto), ['role', 'password'])`) e remover o bloco de hash em `UsersService.updateProfile()`.

### 2. Validação de chaves estrangeiras multi-tenant (Fase 1)
- **Decisão:** Reutilizar/centralizar helpers de validação de propriedade (`ensureVendorBelongsToOrg`, `ensureCustomerBelongsToOrg`, `ensureCategoryBelongsToOrg`, `ensureTagsBelongToOrg`) executados dentro da mesma transação Prisma antes de qualquer `create`/`update` em `payables` e `receivables` (incluindo parcelas e itens de parcela, inclusive o branch `isSplitGroup` em `update-payable-installment-item.use-case.ts`).
- **Alternativa considerada:** Chaves estrangeiras compostas `(id, organizationId)` no banco. Rejeitada para esta change por exigir migração estrutural invasiva em todas as tabelas financeiras; a validação explícita transacional segue o padrão já adotado em `PaymentAllocationsValidator` e `InstallmentItemHelpersService`.

### 3. CORS fail-closed + `trust proxy` + `helmet` (Fases 1 e 2)
- **Decisão:** Criar helper de parse de `CORS_ORIGINS` (`split(',').map(trim).filter(Boolean)`). Em produção (`NODE_ENV === 'production'`), usar exatamente a lista parseada (ou `origin: false` se vazia, emitindo log de erro no boot — nunca `origin: true`). Habilitar `app.getHttpAdapter().getInstance().set('trust proxy', 1)` e `app.disable('x-powered-by')` + `helmet()`.
- **Alternativa considerada:** Falhar o processo com `process.exit(1)` sem `CORS_ORIGINS`. Usar `origin: false` + `logError` evita crash-loop caso algum ambiente de staging/smoke suba sem a variável, mantendo postura estritamente fail-closed para navegadores.

### 4. Sessão stateful de refresh token em PostgreSQL (Fase 2)
- **Decisão:** Criar tabela `refresh_sessions` (`RefreshSession`) no Prisma com:
  - `id` (UUID PK)
  - `userId` (FK -> `users.id`, `onDelete: Cascade`)
  - `familyId` (UUID, indexado)
  - `tokenHash` (String `@unique`, SHA-256 hex do JWT de refresh)
  - `expiresAt` (DateTime)
  - `revokedAt` (DateTime?)
  - `replacedBySessionId` (String?)
  - `createdAt` (DateTime)
- **Fluxo de rotação e detecção de reuso:**
  1. Login / Register / Google / SelectOrganization / RedeemInviteCode geram um `jti` único no JWT de refresh (garantindo unicidade do hash mesmo em emissões no mesmo segundo), criam uma `RefreshSession` (nova `familyId` ou mesma família ao trocar org) e retornam o cookie `refreshToken` com `Path=/api/auth`.
  2. `POST /api/auth/refresh` valida `Origin` (se presente em produção, deve estar na allowlist de `CORS_ORIGINS`), verifica assinatura JWT do refresh token, calcula SHA-256 e busca a `RefreshSession`:
     - Não encontrada -> `401`.
     - Já revogada ou `replacedBySessionId != null` -> **reuso detectado**: revoga todas as sessões da `familyId`, limpa cookie e retorna `401`.
     - Válida -> dentro de transação atômica (`updateMany` condicional `revokedAt: null`), marca a sessão atual como revogada/substituída e grava a nova sessão na mesma `familyId`.
  3. `POST /api/auth/logout` revoga a sessão correspondente ao cookie `refreshToken` (se presente) e limpa o cookie.
  4. `PATCH /api/users/me/password` e desativação de usuário revogam todas as sessões ativas do `userId`.
- **Alternativa considerada:** Redis/Upstash para sessões. Rejeitada para manter zero serviços extras na stack free; o Neon PostgreSQL já é consultado em `JwtAuthGuard` e suporta transações atômicas para rotação.
- **Compatibilidade com `bff-mobile`:** O nome do cookie permanece `refreshToken`, `Path=/api/auth` continua compatível com `cookie.match(/^refreshToken=([^;]+)/)`, e chamadas sem header `Origin` continuam aceitas em `/auth/refresh`.

### 5. Access token somente em memória e bootstrap silencioso no Frontend (Fase 2)
- **Decisão:** Em `authStore.ts`, remover `accessToken` de `partialize` (manter apenas estado não-sensível ou nenhum estado de credencial em `localStorage`, com flag `isBootstrapping` em memória). Na inicialização da SPA (`App.tsx`), executar uma única chamada silenciosa a `POST /auth/refresh` (protegida contra duplicação em `React.StrictMode`) para hidratar `accessToken` e `user` em memória antes de liberar o `PrivateRoute`. Isentar `/auth/google` e `/auth/register` do hard-redirect de `401` em `interceptors.ts`.
- **Trade-off:** Ao abrir uma nova aba ou recarregar a página, há um round-trip inicial para `/auth/refresh` (coberto por um estado de loading discreto e compatível com o detector de cold start do Render). Em troca, nenhum JWT permanece legível via `localStorage` em caso de XSS.

### 6. CSP e Security Headers em `frontend/vercel.json` (Fase 2)
- **Decisão:** Configurar `Content-Security-Policy` com:
  - `default-src 'self'`
  - `script-src 'self' https://accounts.google.com` (sem `'unsafe-inline'` nem `'unsafe-eval'`)
  - `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com` (necessário para Emotion/MUI v5 e Framer Motion sem SSR nonce)
  - `font-src 'self' https://fonts.gstatic.com`
  - `img-src 'self' data: https://*.googleusercontent.com`
  - `connect-src 'self' https://paytrack-fhcf.onrender.com https://paytrack-backend.onrender.com https://accounts.google.com`
  - `frame-src https://accounts.google.com`
  - `object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests`
- Manter `Cross-Origin-Opener-Policy: same-origin-allow-popups` e `/assets/(.*)` com cache imutável.

## Risks / Trade-offs

- **[Cookies de terceiros em Safari ITP / Firefox ETP com `SameSite=None`]** → Sem domínio customizado, `SameSite=None` continua necessário entre `vercel.app` e `onrender.com`. A proteção contra CSRF em `/auth/refresh` é garantida pela validação explícita de `Origin` + CORS fail-closed; se futuramente adotarem domínio próprio, basta alterar `sameSite` para `'lax'` em `cookie.util.ts`.
- **[Cold start do Render durante bootstrap silencioso no frontend]** → O bootstrap inicial de `/auth/refresh` pode encontrar o Render dormindo. Mitigação: executar o refresh através da instância `api` (que já aciona o detector de cold start) tratando `401` silenciosamente como "não autenticado" sem disparar redirect em loop.
- **[Quebra de fluxos legados que editavam senha de terceiros em `PATCH /users/:id`]** → A UI de gestão de usuários (`frontend/src/features/users/pages/UsersPage.tsx`) pode exibir campos de senha/e-mail na edição de membros. Mitigação: alinhar o formulário de edição de membro na Fase 1 para editar apenas papel/status organizacional (ou restringir campos globais conforme contrato).
- **[Concorrência de refresh em múltiplas abas simultâneas]** → Duas abas fazendo `/auth/refresh` ao mesmo tempo podem disparar falso positivo de reuso se não houver pequena tolerância ou coordenação. Mitigação: no frontend, serializar refresh em memória por aba (já existe `refreshPromise`) e, no backend, manter rotação atômica com janela curta ou uso de `BroadcastChannel` se necessário no futuro.

## Migration Plan

1. **Fase 1 (sem migração de banco):** aplicar correções de autorização, multi-tenancy e CORS; rodar suíte unitária e E2E do backend; atualizar `CORS_ORIGINS` no dashboard do Render removendo `localhost`.
2. **Fase 2 (com migração Prisma):** criar migração versionada `add_refresh_sessions` (`npx prisma migrate dev`), aplicar em produção antes do deploy (`npx prisma migrate deploy`), atualizar `JWT_EXPIRES_IN=15m` no dashboard do Render e realizar deploy conjunto de backend e frontend.
3. **Rollback:** em caso de regressão na Fase 2, reverter deploy e restaurar `JWT_EXPIRES_IN` temporariamente; a tabela `refresh_sessions` é aditiva e não destrói dados existentes.
