# Proposal

## Why

Hoje qualquer `OWNER` ou `SystemAdmin` pode gerar códigos de convite ilimitados para uma organização, sem controle sobre quantos usuários cada organização pode receber, e o cadastro de novas organizações depende inteiramente de criação manual pelo `SystemAdmin`. Evoluir o sistema de códigos de acesso para suportar limite configurável de capacidade por organização e códigos de criação de organização em autoatendimento (com o usuário ingressando diretamente como `OWNER`) dá governança de vagas ao administrador e destrava um onboarding autônomo e controlado para novos clientes.

## What Changes

- **Limite configurável de capacidade por organização (`maxUsers`):**
  - Adicionar campo opcional `maxUsers` (`null` = ilimitado, inteiro `>= 1` = limite de capacidade) no modelo `Organization` via migração Prisma versionada.
  - Permitir que o `SystemAdmin` configure, aumente, diminua ou remova o limite de uma organização pelo portal administrativo (`/admin/organizations`), exibindo a ocupação atual (`usuários ativos + códigos ativos / limite`).
  - Validar atomicamente a cota efetiva (`usuários ativos vinculados + códigos ativos não expirados e não revogados < maxUsers`) na geração de códigos de ingresso (`POST /users/invite-codes` e `POST /admin/invite-codes`), bloqueando novas gerações quando o teto for atingido ou excedido (sem remover usuários nem revogar códigos existentes quando o limite é reduzido).
  - Exibir na tela `/users` (aba de códigos do `OWNER`) um indicador claro de capacidade/vagas disponíveis e estado bloqueado explicativo quando o limite for atingido.

- **Códigos de acesso para criação de nova organização (`CREATE_ORGANIZATION`):**
  - Evoluir `OrganizationInviteCode` com finalidade (`purpose`: `JOIN_ORGANIZATION` ou `CREATE_ORGANIZATION`), `organizationId` opcional (preenchido após o resgate de criação para rastreabilidade) e `initialMaxUsers` opcional para pré-definir o limite inicial da organização criada.
  - Permitir que o `SystemAdmin` gere códigos do tipo "Criar nova organização" em `/admin/invite-codes`, com papel fixado em `OWNER`, limite inicial configurável e validade de até 24 horas.
  - Disponibilizar inspeção não destrutiva de código (`POST /auth/inspect-invite-code`) e evoluir `POST /auth/redeem-invite-code` para, quando o código for de criação, criar atomicamente a organização (nome obrigatório, CNPJ opcional), aplicar `initialMaxUsers`, vincular o usuário autenticado como `OWNER`, consumir o código registrando a organização criada e emitir novos tokens já escopados na nova organização.
  - Evoluir `SelectOrganizationPage` com UX projetada segundo a skill `impeccable` (modo Operate): entrada única de código de 6 caracteres que, ao identificar um código de criação, transiciona suavemente no mesmo card para o passo enxuto "Configure sua organização" (Nome + CNPJ opcional) sem atrito ou troca abrupta de rota.

## Capabilities

### New Capabilities

_(Nenhuma nova capability raiz; a evolução estende coesamente a capability existente de códigos de acesso.)_

### Modified Capabilities

- `organization-invite-codes`: adiciona limite configurável de capacidade por organização (`maxUsers`) contabilizando usuários ativos e códigos ativos, gestão do limite no painel admin, visibilidade de vagas para o `OWNER`, geração pelo `SystemAdmin` de códigos de criação de organização (`CREATE_ORGANIZATION`) com `initialMaxUsers` opcional, inspeção e resgate atômico unificado com criação da organização e ingresso automático como `OWNER`.

## Impact

- **Banco de dados (`backend/prisma/`):** migração versionada adicionando `max_users` em `organizations`, enum `InviteCodePurpose`, colunas `purpose` e `initial_max_users` e nulabilidade de `organization_id` em `organization_invite_codes`.
- **Backend (`backend/src/`):** módulos `organizations`, `users` (`InviteCodesService`, `InviteCodesController`), `admin` (controller de organizações e códigos de convite), `auth` (`AuthController`, `AuthService`, DTOs) e repositórios `OrganizationsRepository` / `OrganizationInviteCodesRepository`.
- **Frontend (`frontend/src/`):** `AdminOrganizationsPage`, `AdminInviteCodesPage`, `GenerateInviteCodeDialog`, `InviteCodesTable`, `UsersPage`, `SelectOrganizationPage`, `inviteCodesApi` e `inviteCodeUtils`.
- **Fora de escopo:** `mobile/`, `bff-mobile/` e o fluxo de criação de conta (`RegisterPage` / Google OAuth).
