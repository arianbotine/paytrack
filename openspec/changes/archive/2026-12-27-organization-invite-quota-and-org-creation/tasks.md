# Tasks

## 1. Schema Prisma e Migração Versionada

- [x] 1.1 Atualizar `backend/prisma/schema.prisma` adicionando `maxUsers Int? @map("max_users")` em `Organization`, o enum `InviteCodePurpose` (`JOIN_ORGANIZATION`, `CREATE_ORGANIZATION`) e os campos `purpose`, `initialMaxUsers` e `organizationId` opcional em `OrganizationInviteCode`, criando a migração versionada correspondente em `backend/prisma/migrations/` e regenerando o Prisma Client; verificar com `cd backend && npx prisma validate && npx prisma generate`.

## 2. Repositórios e Gestão de Capacidade de Organizações (Backend)

- [x] 2.1 Evoluir `OrganizationsRepository` e `OrganizationInviteCodesRepository` para suportar `maxUsers`, `purpose`, `initialMaxUsers`, `organizationId` opcional, lock transacional de linha da organização (`FOR UPDATE`), contagem de usuários ativos + códigos ativos por organização e atualização condicional de `organizationId` em `consumeAtomically`; verificar compilação com `cd backend && npm run build`.
- [x] 2.2 Atualizar `OrganizationsService`, `OrganizationsController` (`POST /admin/organizations`, `PATCH /admin/organizations/:id`, `GET /admin/organizations`) e seus DTOs para validar/persistir `maxUsers` (`>= 1` ou `null`) e retornar ocupação (`activeUsersCount`, `activeCodesCount`, `maxUsers`), adicionando/atualizando testes unitários e verificando com `cd backend && npm test -- organizations`.

## 3. Geração, Cota e Listagem de Códigos de Acesso (Backend)

- [x] 3.1 Evoluir `InviteCodesService`, `InviteCodesController` (`/users/invite-codes` e `/admin/invite-codes`) e DTOs para: (a) validar atomicamente `activeUsersCount + activeCodesCount < maxUsers` em gerações `JOIN_ORGANIZATION` retornando `409 Conflict` ao atingir o teto, (b) expor `GET /users/invite-codes/capacity` para o `OWNER`, (c) permitir ao `SystemAdmin` gerar códigos `CREATE_ORGANIZATION` com `role = OWNER` fixo e `initialMaxUsers` opcional e filtrar por `purpose`/organização; cobrir todos os cenários em `invite-codes.service.spec.ts` e verificar com `cd backend && npm test -- invite-codes`.

## 4. Inspeção e Resgate Atômico Unificado (Backend)

- [x] 4.1 Implementar `POST /auth/inspect-invite-code` (autenticado, `@SkipOrganizationCheck()`, com `@Throttle`) e evoluir `POST /auth/redeem-invite-code` (`AuthController`, `AuthService` e `auth.dto.ts`) para suportar resgate atômico de `CREATE_ORGANIZATION` (exigindo `organizationName`, validando `document` único sem consumir o código em caso de erro, criando a organização com `initialMaxUsers`, gravando `organizationId` no código e vinculando o usuário como `OWNER` com novos tokens escopados); cobrir em `auth.service.spec.ts` e `auth.controller.spec.ts` e verificar com `cd backend && npm test -- auth`.

## 5. UX/UI — Painel Admin e Gestão de Cota do OWNER (Frontend)

- [x] 5.1 Consultar `.agents/skills/impeccable/reference/craft-floor.md` antes das edições de UI e atualizar `frontend/src/features/invite-codes/inviteCodesApi.ts` e `inviteCodeUtils.ts` com os novos tipos (`purpose`, `initialMaxUsers`, `organization` opcional, resumo de capacidade), endpoint `inspectCode`, `getOrgCapacity` e texto de compartilhamento adaptado para criação de organização; verificar com `cd frontend && npm run build`.
- [x] 5.2 Atualizar `AdminOrganizationsPage.tsx` para exibir a coluna de capacidade (`X / Y` ou `Ilimitado`, com destaque visual quando em ou acima do teto) e o campo configurável "Limite de usuários" no diálogo de criar/editar organização com aviso informativo não bloqueante ao reduzir abaixo do uso atual; verificar com `cd frontend && npm run build`.
- [x] 5.3 Atualizar `AdminInviteCodesPage.tsx`, `GenerateInviteCodeDialog.tsx` e `InviteCodesTable.tsx` para suportar seleção explícita entre "Ingressar em organização" e "Criar nova organização" (papel `Proprietário (OWNER)` travado e campo opcional de limite inicial no modo criação), filtro por tipo e indicação visual clara na tabela (exibindo a organização criada após o resgate); verificar com `cd frontend && npm run build`.
- [x] 5.4 Atualizar `UsersPage.tsx` (aba Códigos de Acesso do `OWNER`) com a faixa compacta de capacidade (barra discreta + breakdown de usuários ativos e códigos ativos), atualização automática após gerar/revogar/gerenciar usuários e bloqueio explicativo do botão "Gerar código" ao atingir o limite; verificar com `cd frontend && npm run build`.

## 6. UX/UI — Fluxo Contínuo de Criação de Organização por Código (Frontend)

- [x] 6.1 Evoluir `SelectOrganizationPage.tsx` seguindo as diretrizes da skill `impeccable` (modo Operate) para manter a entrada única de código de 6 caracteres (tanto no onboarding sem organizações quanto em "Usar código de acesso" para usuários já membros de outras orgs), chamando `inspectCode` e transicionando suavemente no mesmo card para o passo "Configure sua organização" (badge do código validado + chip `Proprietário`, Nome da organização com foco automático, CNPJ opcional, botão "Criar organização e entrar", tratamento inline de CNPJ duplicado/expiração e ação "Usar outro código"); verificar com `cd frontend && npm run build`.

## 7. Validação Integrada e Revisão Final

- [x] 7.1 Executar a suíte de validação completa das áreas alteradas (`cd backend && npm run build && npm test` e `cd frontend && npm run build`) e revisar os fluxos visuais no navegador (admin organizações, admin códigos, `/users` do `OWNER` e `SelectOrganizationPage` em desktop e mobile) confirmando conformidade com todos os cenários da spec.
