# Design

## Context

Veja `proposal.md` para motivação e escopo. Hoje, no backend NestJS + Prisma:
- `Organization` não possui limite de usuários/convites.
- `OrganizationInviteCode` exige `organizationId` obrigatório (`String`) e sempre representa ingresso em organização existente.
- `InviteCodesService` gera códigos em `POST /users/invite-codes` (para `OWNER`, derivando `organizationId` do JWT) e `POST /admin/invite-codes` (para `SystemAdmin`).
- `AuthService.redeemInviteCode` consome o código atomicamente e vincula o usuário em `user_organizations`.
- No frontend React + MUI, o fluxo está distribuído em `AdminOrganizationsPage`, `AdminInviteCodesPage`, `GenerateInviteCodeDialog`, `InviteCodesTable`, `UsersPage` e `SelectOrganizationPage`.

## Goals / Non-Goals

**Goals:**
- Garantir integridade transacional na verificação de cota de capacidade (`maxUsers`) ao gerar códigos de ingresso, evitando ultrapassagem por requisições concorrentes.
- Permitir que o mesmo mecanismo de código amigável de 6 caracteres suporte tanto `JOIN_ORGANIZATION` quanto `CREATE_ORGANIZATION` sem duplicar tabelas ou fragmentar a tela de entrada do usuário.
- Manter compatibilidade retroativa com organizações existentes (`maxUsers = null` = ilimitado) e códigos existentes (`purpose = JOIN_ORGANIZATION`).
- Entregar uma UX operacional limpa e sem atrito em todas as 4 superfícies web (alinhada ao modo Operate da skill `impeccable`).

**Non-Goals:**
- Não implementar cobrança/planos/billing acoplados ao `maxUsers`.
- Não alterar o cadastro de conta (`RegisterPage`, OAuth Google) nem fluxos do `mobile/` ou `bff-mobile/`.
- Não revogar códigos ou desativar usuários automaticamente quando o `SystemAdmin` diminuir `maxUsers`.

## Decisions

### 1. Modelo de dados: `maxUsers` em `Organization` e `purpose` em `OrganizationInviteCode`
- **Escolha:**
  - Adicionar `maxUsers Int? @map("max_users")` em `Organization` (`null` = ilimitado).
  - Criar `enum InviteCodePurpose { JOIN_ORGANIZATION CREATE_ORGANIZATION }`.
  - Evoluir `OrganizationInviteCode` com:
    - `purpose InviteCodePurpose @default(JOIN_ORGANIZATION)`
    - `organizationId String? @map("organization_id")` (opcional no banco; obrigatório em regra de negócio para `JOIN_ORGANIZATION`, inicialmente `null` para `CREATE_ORGANIZATION` e preenchido com o `id` da organização criada ao ser consumido).
    - `initialMaxUsers Int? @map("initial_max_users")` (aplicado como `maxUsers` da organização criada no resgate).
- **Alternativas consideradas:**
  - *Tabela separada `OrganizationCreationCode`*: evitaria `organizationId` opcional, mas duplicaria geração de código único de 6 caracteres, validação de unicidade global entre os dois conjuntos, listagem unificada no painel admin, revogação e resgate em `SelectOrganizationPage`. Manter em uma tabela com `purpose` preserva unicidade nativa do `code @unique` e simplifica auditoria.
  - *Contar apenas códigos gerados (sem usuários vinculados)*: deixaria de refletir o objetivo real de controlar quantos usuários a organização pode receber (usuários removidos ou códigos expirados distorceriam a cota). A fórmula `usuários ativos + códigos ativos` representa fielmente a capacidade efetiva.

### 2. Definição de "usuário ativo" e "código ativo" + controle de concorrência na cota
- **Escolha:**
  - `activeUsersCount`: contagem em `user_organizations` onde `organizationId = orgId`, `isActive = true` e `user.isActive = true`.
  - `activeCodesCount`: contagem em `organization_invite_codes` onde `organizationId = orgId`, `purpose = JOIN_ORGANIZATION`, `usedAt = null`, `revokedAt = null` e `expiresAt > now`.
  - Na geração de código `JOIN_ORGANIZATION` (`InviteCodesService.createForOrganization`), executar a verificação de cota e a inserção dentro de `TransactionManager.run` adquirindo lock na linha da organização (`SELECT id FROM organizations WHERE id = $1 FOR UPDATE` ou atualização/lock equivalente via Prisma `$queryRaw`) quando `maxUsers !== null`.
- **Alternativas consideradas:**
  - *Checagem sem lock fora da transação*: vulnerável a race condition se dois cliques/requisições simultâneas passarem pela checagem antes de qualquer inserção. O row lock na organização serializa apenas gerações concorrentes da mesma organização sem impactar outras organizações.

### 3. Fluxo de resgate em 2 passos com `POST /auth/inspect-invite-code` + `POST /auth/redeem-invite-code`
- **Escolha:**
  - Adicionar `POST /auth/inspect-invite-code` (autenticado, `@SkipOrganizationCheck()`, mesmo `@Throttle` do resgate) que normaliza o código, valida estado ativo/organização ativa e retorna `{ purpose, role, organizationName }`, sem consumir o código.
  - Evoluir `RedeemInviteCodeDto` para aceitar opcionalmente `organizationName?: string` e `document?: string`.
  - No `AuthService.redeemInviteCode`:
    - Se `purpose === JOIN_ORGANIZATION`: mantém exatamente o fluxo atômico atual.
    - Se `purpose === CREATE_ORGANIZATION`: exige `organizationName` não vazio; dentro da transação atômica, valida CNPJ único (se informado), cria a organização com `maxUsers: invite.initialMaxUsers ?? null`, chama `consumeAtomically(invite.id, userId, now, tx, createdOrg.id)` (que atualiza `usedAt`, `usedById` e `organizationId = createdOrg.id` condicionalmente onde `usedAt IS NULL AND revokedAt IS NULL AND expiresAt > now`), e cria `user_organizations` com `role: UserRole.OWNER`. Se `consumeAtomically` retornar `false` (concorrência), lança `BadRequestException` revertendo toda a transação (inclusive a organização criada).
- **Alternativas consideradas:**
  - *Endpoint separado `POST /auth/redeem-create-org-code`*: obrigaria o frontend ou o usuário a saber previamente o tipo de código. Com `inspect-invite-code` + `redeem-invite-code` unificado, o usuário sempre digita apenas o código de 6 caracteres e a UI adapta o passo seguinte automaticamente.

### 4. Contratos de resposta de listagem (retrocompatibilidade)
- **Escolha:**
  - `GET /users/invite-codes`: para não quebrar consumidores existentes nem complicar o cliente, retornar objeto estruturado `{ codes: InviteCodeResponse[], capacity: OrganizationCapacitySummary }` (ou expor `GET /users/invite-codes/capacity` mantendo `GET /users/invite-codes` como array). **Decisão:** manter `GET /users/invite-codes` retornando `InviteCodeResponse[]` e adicionar `GET /users/invite-codes/capacity` (ou retornar `{ codes, capacity }` atualizando `inviteCodesApi` e testes). Optamos por **`GET /users/invite-codes` retornar `{ codes, capacity }`? Não — manter `GET /users/invite-codes` estável e expor `GET /users/invite-codes/capacity`** evita qualquer quebra de contrato em testes/consumidores existentes e permite invalidar/consultar a cota independentemente (inclusive ao excluir/desativar um usuário na aba de Usuários!).
  - `GET /admin/organizations`: enriquecer cada item com `maxUsers`, `activeUsersCount` e `activeCodesCount` (aditivo, sem quebrar `_count`).
  - `InviteCodeResponse`: adicionar `purpose`, `initialMaxUsers` e tornar `organization` nullable (`{ id, name, isActive } | null`).

### 5. Direção de UX (`impeccable` — Modo Operate)
- **Princípio:** contenção visual, zero jargão técnico, foco automático e feedback imediato em português.
- **Superfícies:**
  - `AdminOrganizationsPage`: coluna **Capacidade** (`activeUsers + activeCodes / maxUsers` ou `Ilimitado`, com chip de atenção quando `used >= maxUsers`); campo numérico opcional **Limite de usuários** no modal de criar/editar com alerta informativo inline se `novoLimite < usoAtual`.
  - `GenerateInviteCodeDialog` (modo admin): `ToggleButtonGroup` no topo ("Ingressar em organização" | "Criar nova organização"). No modo criação: oculta select de org, mostra chip informativo `Proprietário (OWNER)`, exibe campo opcional **Limite inicial de usuários**; na tela de código gerado, adapta o texto de `Copiar convite` para orientar a criação da nova organização.
  - `InviteCodesTable`: coluna Organização exibe chip **"Nova organização"** quando `purpose === CREATE_ORGANIZATION` e `organization === null`, ou nome da org + tag sutil **"Criada via código"** após o resgate.
  - `UsersPage` (aba Códigos de Acesso): faixa compacta de capacidade com `LinearProgress` discreto e breakdown (`A usuários ativos · B códigos ativos`), botão **Gerar código** desabilitado quando `remainingSlots === 0` com alerta claro explicando como liberar vaga (revogar código ativo ou contatar o administrador).
  - `SelectOrganizationPage`: entrada única de código de 6 caracteres. Ao submeter: chama `inspectCode`; se `JOIN_ORGANIZATION`, já chama `redeemCode` em sequência sem etapa extra; se `CREATE_ORGANIZATION`, transiciona no mesmo card para o passo **"Configure sua organização"** (badge do código validado + chip `Proprietário`, input **Nome da organização** com autofocus, input **CNPJ** opcional, CTA **Criar organização e entrar** e link/botão secundário **Usar outro código**).

## Risks / Trade-offs

- **[Race condition na checagem de `maxUsers`]** → Mitigado com `SELECT ... FOR UPDATE` na linha da `Organization` dentro da transação de criação de código `JOIN_ORGANIZATION`.
- **[Código `CREATE_ORGANIZATION` expira entre Passo 1 (inspect) e Passo 2 (redeem)]** → Mitigado revalidando atomicamente no `redeem` e exibindo na UI erro claro com botão direto para retornar ao Passo 1 e informar outro código.
- **[Enumeração de códigos via `POST /auth/inspect-invite-code`]** → Mitigado aplicando o mesmo `@Throttle` do `redeem-invite-code`, exigindo autenticação JWT e retornando sempre a mesma mensagem genérica para códigos inexistentes, expirados, revogados ou já utilizados.
- **[Conflito de CNPJ no Passo 2 consumindo o código por engano]** → Mitigado executando criação da organização e consumo do código na mesma transação Prisma; qualquer `ConflictException` faz rollback automático preservando o código ativo.

## Migration Plan

1. Gerar migração Prisma versionada em `backend/prisma/migrations/` via `prisma migrate dev --create-only` (ou `migrate dev` em ambiente seguro) contendo:
   - `ALTER TABLE "organizations" ADD COLUMN "max_users" INTEGER;`
   - `CREATE TYPE "InviteCodePurpose" AS ENUM ('JOIN_ORGANIZATION', 'CREATE_ORGANIZATION');`
   - `ALTER TABLE "organization_invite_codes" ADD COLUMN "purpose" "InviteCodePurpose" NOT NULL DEFAULT 'JOIN_ORGANIZATION';`
   - `ALTER TABLE "organization_invite_codes" ADD COLUMN "initial_max_users" INTEGER;`
   - `ALTER TABLE "organization_invite_codes" ALTER COLUMN "organization_id" DROP NOT NULL;`
   - Índice auxiliar para contagem rápida de códigos ativos por organização se benéfico (`@@index([organizationId, purpose, usedAt, revokedAt, expiresAt])`).
2. Regenerar Prisma Client (`npx prisma generate`).
3. Rollback (se necessário antes de códigos `CREATE_ORGANIZATION` existirem): remover colunas e enum; a migração é estritamente aditiva/relaxadora de NOT NULL, portanto segura para deploy sem downtime.
