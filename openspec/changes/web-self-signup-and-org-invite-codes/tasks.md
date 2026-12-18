# Tasks

## 1. Schema Prisma, Migração e Camada de Dados

- [x] 1.1 Adicionar o modelo `OrganizationInviteCode` (`organization_invite_codes`) e relações em `Organization` e `User` no `backend/prisma/schema.prisma`, gerar a migração versionada via `prisma migrate dev --name add_organization_invite_codes` e regenerar o Prisma Client; verificar que o arquivo de migração existe em `backend/prisma/migrations/` e `cd backend && npm run build` compila sem erros.
- [x] 1.2 Criar `OrganizationInviteCodesRepository` em `backend/src/infrastructure/database/repositories/organization-invite-codes.repository.ts`, exportá-lo e registrá-lo no `DatabaseModule` com suporte a criação, listagem por organização/global, busca por código, revogação tenant-scoped/global e consumo atômico via `updateMany` condicional dentro de `TransactionClient`; verificar com testes unitários do repositório ou build limpo do backend.

## 2. Backend — Cadastro Próprio e Provisionamento via Google

- [x] 2.1 Adicionar `RegisterDto` e endpoint público `POST /auth/register` no `AuthController` (com `@Public()`, `@SkipOrganizationCheck()` e `@Throttle`) e método `register` no `AuthService` normalizando e-mail, rejeitando duplicidade com `409 Conflict`, criando usuário ativo sem organizações e retornando `{ user, accessToken }` + cookie `refreshToken`; verificar com testes unitários em `backend/src/modules/auth/auth.service.spec.ts` cobrindo sucesso, normalização de e-mail e conflito `409`.
- [x] 2.2 Atualizar `AuthController.googleToken` e `AuthService.loginWithGoogle(email, name?)` para provisionar automaticamente usuário ativo sem organizações quando o e-mail do Google ainda não existir, mantendo a rejeição `401` para usuários existentes com `isActive: false`; verificar com testes unitários em `backend/src/modules/auth/auth.service.spec.ts` cobrindo usuário inédito, usuário existente ativo e usuário inativado.

## 3. Backend — Códigos de Acesso (Geração, Gestão e Resgate Atômico)

- [x] 3.1 Implementar o serviço de códigos de acesso (`InviteCodesService`) com geração criptográfica de 6 caracteres no alfabeto sem ambiguidade (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`), retry em colisão, validação de `expiresInMinutes` entre `1` e `1440`, cálculo de status derivado (`ACTIVE`, `USED`, `EXPIRED`, `REVOKED`) e revogação; verificar com testes unitários cobrindo formato, limite de validade, status derivado e revogação.
- [x] 3.2 Expor os endpoints de gestão para `OWNER` (`POST /users/invite-codes`, `GET /users/invite-codes`, `DELETE /users/invite-codes/:id` com `@Roles(UserRole.OWNER)` derivando `organizationId` do JWT) e para `SystemAdmin` (`POST /admin/invite-codes`, `GET /admin/invite-codes`, `DELETE /admin/invite-codes/:id` com `@UseGuards(SystemAdminGuard)` e validação de organização ativa); verificar com testes unitários garantindo isolamento multi-tenant e bloqueio de `ADMIN`/`ACCOUNTANT`/`VIEWER`.
- [x] 3.3 Implementar `RedeemInviteCodeDto` e endpoint `POST /auth/redeem-invite-code` (`@SkipOrganizationCheck()`, `@Throttle`) executando resgate atômico via `TransactionManager`, normalizando entrada (espaços/hífens/maiúsculas), retornando `409 Conflict` sem consumir o código se o usuário já for membro, retornando `400 Bad Request` genérico para inválido/expirado/revogado/usado e emitindo nova sessão já escopada na organização; verificar com testes unitários cobrindo resgate com sucesso, normalização, expiração, revogação, membro existente e concorrência (uso único).

## 4. Frontend Web — Cadastro Próprio e Primeiro Acesso com Código

- [x] 4.1 Criar a página `frontend/src/features/auth/pages/RegisterPage.tsx` e registrar a rota `/register` em `frontend/src/App.tsx`, além de adicionar o link `"Criar conta"` em `frontend/src/features/auth/pages/LoginPage.tsx`, seguindo diretrizes Impeccable (`Operate` + `Onboard`) com validação Zod (nome, e-mail, senha e confirmação), opção `"Continuar com Google"` e redirecionamento imediato para `/select-organization`; verificar com `cd frontend && npm run build`.
- [x] 4.2 Evoluir `frontend/src/features/auth/pages/SelectOrganizationPage.tsx` para apresentar o empty state acionável quando `availableOrganizations.length === 0` (saudação com nome, campo amigável de 6 caracteres com auto-uppercase e suporte a colar com separadores, feedback inline por estado e redirecionamento imediato ao `/dashboard` após resgate) e adicionar seção recolhível `"Entrar em outra organização com código"` quando o usuário já possuir organizações; verificar com `cd frontend && npm run build`.

## 5. Frontend Web — Geração e Gestão de Códigos (`OWNER` e `SystemAdmin`)

- [x] 5.1 Criar o componente compartilhado `GenerateInviteCodeDialog` (e utilitários de formatação/cópia de código e validade local) com seleção de papel e descrição curta, presets de validade (`30 min`, `2 horas`, `8 horas`, `24 horas`) + ajuste personalizado até 24h e estado pós-geração com código em destaque monoespaçado (`ABC-DEF`), botão **Copiar código**, botão **Copiar convite** e horário exato de expiração no fuso local; verificar com `cd frontend && npm run build`.
- [x] 5.2 Integrar geração, listagem e revogação de códigos em `frontend/src/features/users/pages/UsersPage.tsx` visíveis exclusivamente para `OWNER` (botão `"Gerar código"` no cabeçalho + aba `"Códigos de acesso"` com chips de papel/status, cópia de códigos ativos e revogação com `ConfirmDialog`), mantendo a tela inalterada para `ADMIN`; verificar com `cd frontend && npm run build`.
- [x] 5.3 Integrar geração e gestão de códigos no painel administrativo (`AdminOrganizationsPage.tsx` com ação rápida `"Gerar código"` por organização ativa + nova rota `/admin/invite-codes` em `App.tsx` e item de menu em `AdminLayout.tsx` com filtro por organização, geração, cópia e revogação); verificar com `cd frontend && npm run build`.

## 6. Validação Integrada e Escopo Web

- [x] 6.1 Executar suíte de testes unitários e E2E relevantes no backend (`cd backend && npm test` e testes E2E cobrindo cadastro, Google auto-provision, geração por `OWNER`/`SystemAdmin`, resgate e isolamento multi-tenant) e build final do frontend (`cd frontend && npm run build`), confirmando que `mobile/` e `bff-mobile/` não possuem alterações (`git status`).
