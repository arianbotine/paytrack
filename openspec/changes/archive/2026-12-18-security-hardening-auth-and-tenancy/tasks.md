# Tasks

## 1. Fase 1 (Onda 1) — Isolamento e Hierarquia na Gestão de Usuários

- [x] 1.1 Escopar `PATCH /api/users/:id` ao vínculo organizacional em `backend/src/modules/users/users.service.ts` e `user-organizations.repository.ts`, bloqueando mutação em usuários `isSystemAdmin` e impedindo alteração de `email`/`password`/`User.isActive` global para usuários multi-organização; verificar com testes unitários em `users.service.spec.ts` cobrindo bloqueio `403` para `SystemAdmin` e preservação de conta em outra organização.
- [x] 1.2 Aplicar hierarquia de papéis (`OWNER` vs `ADMIN`) em `POST /api/users`, `PATCH /api/users/:id` e `DELETE /api/users/:id` passando o papel do chamador de `users.controller.ts` para `users.service.ts`; verificar com testes unitários cobrindo bloqueio `403` quando `ADMIN` tenta criar, autopromover, alterar ou remover um `OWNER`.
- [x] 1.3 Remover `password` de `UpdateProfileDto` (`backend/src/modules/users/dto/user.dto.ts`) e de `UsersService.updateProfile()`; verificar via teste unitário/validação de DTO que `PATCH /api/users/me` rejeita `password` com `400` enquanto `PATCH /api/users/me/password` segue exigindo `currentPassword`.
- [x] 1.4 Alinhar o formulário de edição de membro em `frontend/src/features/users/pages/UsersPage.tsx` ao novo contrato organizacional de `PATCH /api/users/:id` (removendo campos globais não suportados na edição de terceiros); verificar com `cd frontend && npm run build`.

## 2. Fase 1 (Onda 1) — RBAC nos Cadastros Base e Validação Multi-Tenant de FKs

- [x] 2.1 Adicionar `@Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.ACCOUNTANT)` em `POST`/`PATCH` e `@Roles(UserRole.OWNER, UserRole.ADMIN)` em `DELETE` nos controllers `categories.controller.ts`, `customers.controller.ts`, `vendors.controller.ts` e `tags.controller.ts`; verificar com testes unitários/E2E que `VIEWER` recebe `403` em escrita/exclusão e `ACCOUNTANT` recebe `403` em exclusão.
- [x] 2.2 Validar propriedade por `organizationId` dentro da transação para `vendorId`, `categoryId` e `tagIds` em `create-payable.use-case.ts`, `update-payable.use-case.ts`, `update-payable-installment.use-case.ts`, `create-payable-installment-item.use-case.ts` e `update-payable-installment-item.use-case.ts` (incluindo o branch `isSplitGroup`); verificar com testes unitários rejeitando UUIDs pertencentes a outra organização.
- [x] 2.3 Validar propriedade por `organizationId` dentro da transação para `customerId`, `categoryId` e `tagIds` em `create-receivable.use-case.ts`, `update-receivable.use-case.ts` e `update-receivable-installment.use-case.ts`; verificar com testes unitários rejeitando UUIDs pertencentes a outra organização.

## 3. Fase 1 (Onda 1) — CORS Fail-Closed, Trust Proxy e Render Config

- [x] 3.1 Criar parser de `CORS_ORIGINS` (`.split(',').map(trim).filter(Boolean)`), tornar o CORS fail-closed em produção (`origin: false` + `logError` quando ausente) e habilitar `trust proxy` (`set('trust proxy', 1)`) em `backend/src/main.ts`; verificar com teste unitário do parser/configuração de CORS e `cd backend && npm run build`.
- [x] 3.2 Remover origens `localhost` de `CORS_ORIGINS` em `render.yaml` mantendo apenas as origens de produção; verificar revisão do diff em `render.yaml` e executar `cd backend && npm test`.

## 4. Fase 2 (Onda 2) — Sessões Persistidas de Refresh Token (Banco e Backend)

- [x] 4.1 Adicionar o model `RefreshSession` (`id`, `userId`, `familyId`, `tokenHash @unique`, `expiresAt`, `revokedAt`, `replacedBySessionId`, `createdAt`) em `backend/prisma/schema.prisma`, gerar migração Prisma versionada (`npx prisma migrate dev --name add_refresh_sessions`) e regenerar o Prisma Client; verificar que o SQL da migração cria índices em `userId`, `familyId` e `tokenHash` e que `cd backend && npm run build` passa.
- [x] 4.2 Implementar `RefreshSessionsRepository` em `backend/src/infrastructure/database/repositories/` com criação, busca por `tokenHash`, rotação atômica condicional (`revokedAt: null`), revogação por família (`familyId`) e revogação por `userId`; verificar com testes unitários do repositório.
- [x] 4.3 Integrar `RefreshSessionsRepository` em `AuthService` (`auth.service.ts`), `AuthController` (`auth.controller.ts`) e `UsersService` (`changePassword` e desativação de conta): incluir `jti` único no refresh JWT, persistir hash SHA-256 em login/register/google/selectOrganization/redeemInviteCode, rotacionar e detectar reuso em `refreshTokens()` (revogando a família inteira e limpando cookie), e revogar sessões em logout, troca de senha e desativação; verificar com testes unitários em `auth.service.spec.ts` cobrindo rotação normal, detecção de reuso e revogação pós-logout/troca de senha.

## 5. Fase 2 (Onda 2) — Cookies, Validação de Origem, TTL Curto e Helmet

- [x] 5.1 Atualizar `backend/src/shared/utils/cookie.util.ts` para definir `path: '/api/auth'` mantendo nome `refreshToken` (compatível com `bff-mobile`), adicionar validação de header `Origin` quando presente em `POST /api/auth/refresh` contra `CORS_ORIGINS` em produção, e atualizar `JWT_EXPIRES_IN` para `15m` em `render.yaml`; verificar com testes unitários cobrindo `Origin` bloqueado (`403`), `Origin` permitido (`200`) e chamada server-to-server sem `Origin` (`200`).
- [x] 5.2 Instalar `helmet` em `backend/package.json`, registrar `app.use(helmet())` e desabilitar `x-powered-by` em `backend/src/main.ts`; verificar com `cd backend && npm run build` e teste E2E checando ausência de `x-powered-by` e presença de `x-content-type-options: nosniff`.

## 6. Fase 2 (Onda 2) — Access Token em Memória e Security Headers no Frontend

- [x] 6.1 Remover `accessToken` da persistência em `localStorage` em `frontend/src/lib/stores/authStore.ts`, adicionar estado de bootstrap (`isBootstrapping`) e implementar restauração silenciosa de sessão via `POST /api/auth/refresh` na inicialização da aplicação (`App.tsx` / hook dedicado) compatível com `React.StrictMode` e com o detector de cold start; verificar via `cd frontend && npm run build` e inspeção que `localStorage` não armazena `accessToken`.
- [x] 6.2 Atualizar `frontend/src/lib/api/interceptors.ts` para isentar `/auth/google` e `/auth/register` do hard-redirect em respostas `401` e evitar loop de redirect durante o bootstrap silencioso; verificar com `cd frontend && npm run lint:check` e `cd frontend && npm run build`.
- [x] 6.3 Configurar `Content-Security-Policy` (com `script-src 'self' https://accounts.google.com` sem `'unsafe-inline'`, `connect-src` para API de produção e Google, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` e `Strict-Transport-Security` em `frontend/vercel.json`, preservando `Cross-Origin-Opener-Policy: same-origin-allow-popups` e o cache de `/assets/(.*)`; verificar validade JSON de `frontend/vercel.json` e `cd frontend && npm run build`.

## 7. Verificação Integrada (End-to-End e Compatibilidade)

- [x] 7.1 Executar suíte completa de backend (`cd backend && npm run build && npm test && npm run test:e2e`) incluindo cenários de segurança de RBAC, isolamento multi-tenant, rotação/reuso de refresh token e revogação no logout.
- [x] 7.2 Validar build e compatibilidade do `bff-mobile` (`cd bff-mobile && npm run build && npm run lint:check`) e do `frontend` (`cd frontend && npm run build && npm run lint:check`), confirmando que a extração de `refreshToken` no `bff-mobile` e o fluxo de autenticação web permanecem íntegros.

## Workflow follow-up

- Atualizar `CORS_ORIGINS` (removendo `localhost`) e `JWT_EXPIRES_IN=15m` manualmente nas Environment Variables do dashboard do Render e executar `npx prisma migrate deploy` no banco de produção antes do deploy da Fase 2.
- Arquivar a change após validação e revisão (`openspec archive`).
