# Design

## Context

Veja [proposal.md](./proposal.md) para motivação e escopo, e as especificações em [specs/web-self-registration/spec.md](./specs/web-self-registration/spec.md) e [specs/organization-invite-codes/spec.md](./specs/organization-invite-codes/spec.md) para os contratos comportamentais.

O estado atual do PayTrack favorece diretamente essa evolução:
- `AuthService` (`backend/src/modules/auth/auth.service.ts`) já emite JWTs válidos sem `organizationId` quando o usuário possui `0` organizações, e o decorator `@SkipOrganizationCheck()` já protege endpoints autenticados que operam fora do contexto de um tenant (como `/auth/me` e `/auth/select-organization`).
- A camada de dados centralizada (`backend/src/infrastructure/database/repositories/` + `TransactionManager`) já concentra o acesso ao Prisma para `UsersRepository`, `OrganizationsRepository` e `UserOrganizationsRepository`.
- O frontend web (`frontend/src/`) usa React + Vite + MUI + React Hook Form + Zod + TanStack Query + Zustand, e redireciona usuários sem organização para `/select-organization`.

## Goals / Non-Goals

**Goals:**
- Permitir criação de conta própria na web (e-mail/senha e Google OAuth) sem atrito e sem expor privilégios ou dados de organizações antes do resgate de código.
- Garantir geração, gestão e resgate seguros e atômicos de códigos amigáveis de 6 caracteres (uso único, papel configurável, validade até 24h) para `OWNER` e `SystemAdmin`.
- Entregar experiência web coesa com o modo **Operate + Onboard** (clareza operacional, zero becos sem saída, time-to-value mínimo e acessibilidade WCAG 2.1 AA).

**Non-Goals:**
- Não alterar `mobile/` nem `bff-mobile/`.
- Não implementar envio automático de e-mails/SMS ou verificação de e-mail por token nesta entrega (o compartilhamento do código ocorre pelo canal já usado pelo responsável, facilitado por cópia rápida).
- Não suportar códigos multiuso ou validade superior a 24 horas.
- Não criar fluxo de auto-criação de organização por usuários comuns.

## Decisions

### 1. Modelo de dados e repositório dedicado (`OrganizationInviteCode`)
- **Decisão:** Adicionar o modelo `OrganizationInviteCode` mapeado para `organization_invite_codes` no `backend/prisma/schema.prisma` com migração Prisma versionada, contendo:
  - `id` (UUID), `organizationId` (`organization_id`, FK `onDelete: Cascade`), `code` (`VARCHAR(6)`, `@unique`), `role` (`UserRole`), `expiresAt` (`expires_at`, UTC), `createdById` (`created_by_id`, FK `User` opcional com `onDelete: SetNull`), `usedAt` (`used_at`), `usedById` (`used_by_id`, FK `User` opcional com `onDelete: SetNull`), `revokedAt` (`revoked_at`), `createdAt` (`created_at`).
  - Índices: `[organizationId, createdAt]`, `[organizationId, expiresAt]`, e unique em `[code]`.
  - Criar `OrganizationInviteCodesRepository` em `backend/src/infrastructure/database/repositories/` e registrá-lo no `DatabaseModule`, seguindo o contrato de `backend-data-access-layer`.
- **Alternativas consideradas:**
  - *Tokens JWT stateless como código:* inviável para códigos curtos de 6 caracteres e não permite revogação nem uso único garantido.
  - *Armazenar apenas hash do código:* impediria `OWNER` e `SystemAdmin` de consultar/copiar códigos ainda ativos na listagem. Como o código expira em no máximo 24h, é de uso único e protegido por rate limit, armazenar o código curto com restrição de visualização apenas a `OWNER` da organização e `SystemAdmin` oferece melhor UX com risco controlado.

### 2. Alfabeto amigável e geração criptograficamente segura
- **Decisão:** Gerar códigos de 6 caracteres usando `crypto.randomInt` sobre o alfabeto `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (32 caracteres, removendo `0/O`, `1/I/L`), oferecendo $32^6 = 1.073.741.824$ combinações possíveis. Em caso raro de colisão de chave única (`P2002`), realizar até 5 tentativas de regeneração antes de falhar.
- **Normalização na entrada:** Ao resgatar, remover espaços e hífens (`/[\s-]+/g`) e converter para maiúsculas antes da busca. Isso permite formatar visualmente como `ABC-DEF` na exibição/cópia sem penalizar quem digita `abcdef` ou cola com hífen.
- **Validade:** Aceitar `expiresInMinutes` (inteiro entre `1` e `1440`, padrão sugerido na UI `120` min ou `60` min) e calcular `expiresAt = new Date(Date.now() + expiresInMinutes * 60_000)` em UTC.

### 3. Resgate atômico e sem desperdício de código
- **Decisão:** No `POST /auth/redeem-invite-code` (`@SkipOrganizationCheck()`, `@Throttle`), executar dentro de `TransactionManager.run`:
  1. Buscar o código normalizado com dados da organização (`organization.isActive`).
  2. Se inexistente, organização inativa, `usedAt !== null`, `revokedAt !== null` ou `expiresAt <= now`, lançar `BadRequestException('Código de acesso inválido, expirado ou já utilizado')`.
  3. Verificar se já existe vínculo em `user_organizations` para `(userId, invite.organizationId)`. Se existir, lançar `ConflictException('Você já faz parte desta organização')` **sem** consumir o código.
  4. Executar `updateMany` condicional (`where: { id: invite.id, usedAt: null, revokedAt: null, expiresAt: { gt: now } }`, `data: { usedAt: now, usedById: userId }`). Se `count !== 1`, lançar `BadRequestException('Código de acesso inválido, expirado ou já utilizado')`.
  5. Criar registro em `user_organizations` com `role: invite.role`, `isActive: true`.
  6. Fora da transação (ou após commit), gerar nova sessão autenticada já com `organizationId = invite.organizationId` e `role = invite.role` (mesmo formato de `selectOrganization`), atualizando o cookie `refreshToken` e retornando `{ user, accessToken }`.
- **Alternativas consideradas:**
  - *Consumo não-atômico (check-then-update):* vulnerável a race condition de uso duplo simultâneo.

### 4. Self-signup (`POST /auth/register`) e Google OAuth auto-provision
- **Decisão:**
  - `POST /auth/register` (`@Public()`, `@SkipOrganizationCheck()`, `@Throttle` equivalente ao login): valida `name` (trim, não vazio, máx. 100), `email` (trim, lowercase, formato válido), `password` (mín. 6 caracteres), verifica duplicidade de e-mail (`409 Conflict`), cria hash com `bcryptjs`, persiste `User` com `isActive: true` e `isSystemAdmin: false`, e reutiliza `buildAuthSessionResponse` para retornar `{ user, accessToken }` + cookie `refreshToken`.
  - `AuthService.loginWithGoogle(email, name?)`: normaliza e-mail; se usuário existir e `!user.isActive`, mantém `UnauthorizedException('Usuário não encontrado ou inativo')`; se usuário não existir, cria `User` (`email`, `name: name?.trim() || email.split('@')[0]`, `password: null`, `isActive: true`, `isSystemAdmin: false`) e retorna `buildAuthSessionResponse`.
- **Alternativas consideradas:**
  - *Exigir novo login após cadastro:* adiciona atrito desnecessário no onboarding.

### 5. Separação de endpoints e autorização (`OWNER` vs `SystemAdmin`)
- **Decisão:** Criar um `InviteCodesService` (no módulo `users` ou módulo dedicado `invite-codes` importado por `auth` e `users`) exposto por dois conjuntos de rotas:
  - **Tenant-scoped (`OWNER` apenas):** `/users/invite-codes` com `@Roles(UserRole.OWNER)` (sem `ADMIN`), derivando `organizationId` e `createdById` exclusivamente de `@CurrentUser()`.
  - **Global (`SystemAdmin` apenas):** `/admin/invite-codes` com `@UseGuards(SystemAdminGuard)`, exigindo `organizationId` no payload de criação e validando que a organização existe e está ativa; aceita filtro `?organizationId=` na listagem.
- **Status derivado na listagem:** Retornar `status` calculado (`ACTIVE`, `USED`, `EXPIRED`, `REVOKED`) + metadados (`code`, `role`, `expiresAt`, `createdAt`, `usedAt`, `revokedAt`, `createdBy`, `usedBy`, `organization`) para simplificar a renderização e filtros na UI.

### 6. Arquitetura UX/UI na aplicação web (Impeccable — `Operate` + `Onboard`)
- **`/register` (`RegisterPage.tsx`):** segue a mesma geometria limpa de card centralizado da `LoginPage`, com campos Nome, E-mail, Senha, Confirmar senha, botão principal `"Criar conta"`, divisor `"ou"` + `"Continuar com Google"` e link de volta para `"Já tem conta? Entrar"`.
- **`/select-organization` (`SelectOrganizationPage.tsx`):**
  - Quando `availableOrganizations.length === 0 && !user.isSystemAdmin`: exibe saudação (`Olá, {primeiroNome}`), subtítulo explicando o ingresso via código, campo único estilizado de 6 caracteres (fonte monoespaçada, `letter-spacing`, auto-uppercase, aceita colar com hífen/espaço, suporte a `Enter`), botão `"Entrar na organização"` com estado de loading e alertas claros inline.
  - Quando `availableOrganizations.length > 0`: preserva a lista de seleção e adiciona botão discreto `"Entrar em outra organização com código"` que expande o mesmo formulário de resgate.
- **Componente compartilhado `GenerateInviteCodeDialog`:**
  - Usado tanto em `UsersPage.tsx` (org fixa do contexto) quanto no painel `/admin` (com seletor de organização ativa ou organização pré-selecionada a partir da linha em `AdminOrganizationsPage.tsx`).
  - Seleção de papel com legenda curta de permissão para cada opção.
  - Seleção de validade com chips/botões de preset (`30 min`, `2 horas`, `8 horas`, `24 horas`) + campo opcional personalizado (em horas ou minutos) com teto validado de `24h`.
  - **Estado pós-geração (momento focal):** substitui o formulário no próprio diálogo pelo código em destaque (`ABC-DEF`), botão principal **Copiar código** (feedback `"Copiado!"`), botão secundário **Copiar convite** (texto pronto com link da aplicação, código e validade) e horário exato de expiração formatado no fuso local.
- **Gestão de códigos em `/users` e `/admin`:**
  - Em `UsersPage.tsx`: para `OWNER`, exibir abas **Usuários** e **Códigos de acesso** + botão `"Gerar código"` no `PageHeader`. Para `ADMIN`, manter apenas a visão atual de usuários sem exibir abas ou botões de código.
  - Em `/admin`: adicionar ação rápida `"Gerar código"` na linha de cada organização em `AdminOrganizationsPage.tsx` e uma seção/página **Códigos de acesso** no `AdminLayout` (`/admin/invite-codes`) com filtro por organização, criação rápida, cópia de códigos ativos e revogação com confirmação.

## Risks / Trade-offs

- **[Força bruta em códigos de 6 caracteres]** → Mitigado por alfabeto de 32 caracteres ($>10^9$ combinações), validade curta ($\le 24\text{h}$), uso único, `@Throttle` estrito em `POST /auth/redeem-invite-code` e mensagem de erro genérica sem vazar se o código existe.
- **[Cadastro em massa (spam de contas sem organização)]** → Mitigado por `@Throttle` em `POST /auth/register`, validação estrita de DTO e visibilidade dessas contas no painel `/admin/users` (que já possui ordenação por último acesso, inativação e exclusão permanente).
- **[Divergência de fuso horário na expiração]** → Mitigado trafegando `expiresAt` em UTC/ISO pela API e exibindo no frontend formatado no fuso local do navegador junto com indicação relativa ("Expira em 2h").
- **[Exposição acidental de códigos entre tenants]** → Mitigado derivando `organizationId` do JWT em `/users/invite-codes`, filtrando toda leitura e revogação por `{ id, organizationId }` e restringindo a `@Roles(UserRole.OWNER)`.

## Migration Plan

1. Adicionar o modelo `OrganizationInviteCode` e relações em `backend/prisma/schema.prisma`.
2. Gerar migração versionada via `npx prisma migrate dev --name add_organization_invite_codes` (sem uso de `db push`).
3. Implantar backend (totalmente retrocompatível com sessões e clientes mobile existentes) e em seguida frontend web.
4. **Rollback:** caso necessário reverter, basta remover a rota/botões no frontend e desativar os novos endpoints; a tabela `organization_invite_codes` é aditiva e não altera tabelas financeiras nem contratos existentes.
