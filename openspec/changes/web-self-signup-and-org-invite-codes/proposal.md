# Proposal

## Why

Hoje, novos usuários só conseguem acessar o PayTrack quando um administrador ou proprietário cadastra manualmente sua conta e senha, o que gera atrito operacional, compartilhamento inseguro de senhas iniciais e um beco sem saída quando uma conta autenticada ainda não possui organizações vinculadas. Permitir que qualquer pessoa com acesso ao link da aplicação web crie sua própria conta e ingresse em uma organização usando um código amigável de curta duração torna o onboarding mais ágil, moderno e seguro.

## What Changes

- **Cadastro próprio na aplicação web (e-mail/senha e Google):**
  - Novo endpoint público `POST /auth/register` com validação de dados, proteção contra abuso (`@Throttle`) e criação de conta ativa sem organizações vinculadas, retornando sessão autenticada imediatamente.
  - Evolução do login social com Google (`POST /auth/google/token` / `AuthService.loginWithGoogle`) para provisionar automaticamente uma conta ativa sem organização quando o e-mail ainda não existir no sistema, preservando o bloqueio de contas inativadas.
  - Nova página `/register` na aplicação web acessível a partir de `/login`, com criação de conta via e-mail/senha ou Google e redirecionamento direto ao fluxo de primeiro acesso.
- **Códigos amigáveis de ingresso em organização (até 6 caracteres, uso único, validade até 24h):**
  - Nova entidade persistida via migração Prisma versionada (`OrganizationInviteCode` / tabela `organization_invite_codes`) vinculada a `Organization` e `User`, com código alfanumérico de 6 caracteres de alfabeto sem ambiguidade, papel alvo (`OWNER`, `ADMIN`, `ACCOUNTANT` ou `VIEWER`), validade configurável de até 24 horas (`1440` minutos), controle de uso único e suporte a revogação.
  - Novo endpoint autenticado `POST /auth/redeem-invite-code` com transação atômica e rate limiting para vincular o usuário autenticado à organização com o papel configurado no código e retornar sessão já escopada nessa organização.
  - Endpoints tenant-scoped para `OWNER` (`POST /users/invite-codes`, `GET /users/invite-codes`, `DELETE /users/invite-codes/:id`) e globais para `SystemAdmin` (`POST /admin/invite-codes`, `GET /admin/invite-codes`, `DELETE /admin/invite-codes/:id`).
- **Experiência web orientada por boas práticas de UX (modo Operate + Onboard):**
  - Evolução da tela `/select-organization` para transformar o estado sem organização em um onboarding acionável com entrada amigável de código (auto-uppercase, suporte a colar com separadores, feedback claro por estado e entrada imediata no `/dashboard`), além de permitir que usuários já vinculados a organizações ingressem em novas organizações com código.
  - Experiência de geração e gestão de códigos na tela `/users` (visível apenas para `OWNER`) e no painel `/admin` (`SystemAdmin`), com presets de validade até 24h, momento focal pós-geração com cópia rápida do código/convite, exibição de expiração no fuso local e revogação de códigos ativos.
- **Escopo estritamente web:** `mobile/` e `bff-mobile/` não serão alterados por esta mudança.

## Capabilities

### New Capabilities

- `web-self-registration`: Fluxo de criação de conta própria na aplicação web (via e-mail/senha ou Google OAuth) com acesso inicial sem organização vinculada.
- `organization-invite-codes`: Geração, listagem, revogação e resgate atômico de códigos amigáveis de acesso (6 caracteres, uso único, papel configurável, validade máxima de 24 horas) por `OWNER` e `SystemAdmin`.

### Modified Capabilities

<!-- Nenhuma capability existente em openspec/specs/ tem seus requisitos alterados; as proteções de admin-user-lifecycle (como bloqueio de usuários inativados) permanecem intactas. -->

## Impact

- **Banco de dados (`backend/prisma/`):** novo modelo `OrganizationInviteCode`, relações em `Organization` e `User`, índices e migração Prisma versionada.
- **Backend (`backend/src/`):**
  - Camada de acesso a dados (`backend/src/infrastructure/database/repositories/`): novo repositório de códigos de convite registrado no `DatabaseModule`.
  - Módulo `auth`: `POST /auth/register`, `POST /auth/redeem-invite-code`, atualização de `loginWithGoogle` para aceitar nome e provisionar usuário novo.
  - Módulo `users` / `admin`: controllers, services e DTOs para geração, listagem e revogação de códigos por `OWNER` e `SystemAdmin`.
  - Testes unitários e E2E cobrindo cadastro, Google auto-provision, geração, expiração, revogação, uso único concorrente e isolamento multi-tenant.
- **Frontend (`frontend/src/`):**
  - Rotas e autenticação: `/register`, link em `LoginPage.tsx`, evolução de `SelectOrganizationPage.tsx`.
  - Gestão de códigos: nova aba/seção e diálogo de geração em `UsersPage.tsx` (apenas `OWNER`) e no painel `/admin` (`AdminOrganizationsPage.tsx` / visualização de códigos no `AdminLayout`).
- **Não impactado:** `mobile/`, `bff-mobile/` e endpoints financeiros de domínio (`payables`, `receivables`, `payments`, `reports`).
