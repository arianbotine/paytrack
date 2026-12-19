# tenant-rbac-and-isolation Specification

## Purpose

Define os requisitos duráveis de isolamento multi-tenant na gestão organizacional de usuários, hierarquia de papéis, controle de acesso baseado em papel (RBAC) nos cadastros base, validação de propriedade de chaves estrangeiras em lançamentos financeiros e separação segura do fluxo de alteração de senha.

## Requirements

### Requirement: Isolamento multi-tenant na gestão organizacional de usuários
A atualização de usuários em endpoints escopados por organização (`PATCH /api/users/:id`) SHALL restringir mutações exclusivamente aos atributos do vínculo organizacional (`role` e status de vínculo na organização) e SHALL impedir a alteração de atributos globais de conta (`password`, `email` ou status global) de administradores do sistema (`isSystemAdmin`) ou de usuários vinculados a múltiplas organizações.

#### Scenario: Bloqueio de alteração de credenciais de administrador do sistema via endpoint organizacional
- **WHEN** um `OWNER` ou `ADMIN` de uma organização envia `PATCH /api/users/:id` direcionado a um usuário com `isSystemAdmin = true`
- **THEN** a API rejeita a operação com status `403` e mensagem em português informando que não é permitido alterar um administrador do sistema, sem modificar dados globais ou vínculo

#### Scenario: Bloqueio de mutação global em usuário multi-organização
- **WHEN** um `OWNER` ou `ADMIN` da Organização A envia `PATCH /api/users/:id` com campos globais (`password`, `email`, `isActive`) para um usuário que também pertence à Organização B
- **THEN** a API não altera a senha, o e-mail nem o status global do usuário na Organização B; a desativação via endpoint organizacional afeta exclusivamente o vínculo do usuário na Organização A

### Requirement: Hierarquia de papéis na gestão de usuários da organização
As operações de criação (`POST /api/users`), edição (`PATCH /api/users/:id`) e remoção (`DELETE /api/users/:id`) de usuários da organização SHALL respeitar a hierarquia de papéis, impedindo que um usuário com papel `ADMIN` crie, promova, rebaixe ou remova usuários com papel `OWNER` (incluindo autopromoção).

#### Scenario: ADMIN tenta criar ou promover usuário para OWNER
- **WHEN** um usuário autenticado com papel `ADMIN` tenta criar um usuário com `role: "OWNER"` ou alterar o papel de qualquer usuário (incluindo o próprio) para `OWNER`
- **THEN** a API rejeita a requisição com status `403` e mensagem em português informando que apenas proprietários podem gerenciar o papel `OWNER`

#### Scenario: ADMIN tenta alterar ou remover um OWNER existente
- **WHEN** um usuário autenticado com papel `ADMIN` envia `PATCH /api/users/:id` ou `DELETE /api/users/:id` tendo como alvo um membro com papel `OWNER`
- **THEN** a API rejeita a requisição com status `403` sem modificar nem desvincular o `OWNER`

#### Scenario: OWNER gerencia membros livremente dentro da organização
- **WHEN** um usuário autenticado com papel `OWNER` cria, promove, rebaixa ou remove membros não `SystemAdmin` na própria organização (exceto autoexclusão)
- **THEN** a API conclui a operação com sucesso respeitando o isolamento da organização

### Requirement: Separação obrigatória da alteração de senha do próprio perfil
O endpoint de atualização de perfil próprio (`PATCH /api/users/me`) SHALL aceitar apenas atualização de dados cadastrais de perfil e SHALL rejeitar o campo `password`; toda alteração de senha própria SHALL ocorrer exclusivamente por `PATCH /api/users/me/password` mediante validação da senha atual.

#### Scenario: Tentativa de enviar senha em PATCH /api/users/me
- **WHEN** um usuário autenticado envia `PATCH /api/users/me` contendo a propriedade `password`
- **THEN** a API rejeita o payload com status `400` (propriedade não permitida) e a senha da conta permanece inalterada

### Requirement: Controle de acesso por papel (RBAC) em cadastros base
Todos os endpoints de criação (`POST`), atualização (`PATCH`) e exclusão (`DELETE`) de categorias (`/api/categories`), clientes (`/api/customers`), fornecedores (`/api/vendors`) e tags (`/api/tags`) SHALL exigir papel autorizado na organização (`OWNER`, `ADMIN` ou `ACCOUNTANT` para escrita; `OWNER` ou `ADMIN` para exclusão), bloqueando mutações por usuários `VIEWER`.

#### Scenario: VIEWER tenta criar, editar ou excluir cadastro base
- **WHEN** um usuário autenticado com papel `VIEWER` envia `POST`, `PATCH` ou `DELETE` para `/api/categories`, `/api/customers`, `/api/vendors` ou `/api/tags`
- **THEN** a API responde com status `403` e não persiste qualquer alteração

#### Scenario: ACCOUNTANT cria e edita cadastros base mas não exclui
- **WHEN** um usuário autenticado com papel `ACCOUNTANT` envia `POST` ou `PATCH` em cadastros base
- **THEN** a API permite a operação; quando envia `DELETE`, a API responde com status `403`

### Requirement: Validação multi-tenant de chaves estrangeiras em lançamentos financeiros
Toda operação de criação ou atualização de contas a pagar, contas a receber, parcelas e itens de parcela SHALL validar dentro da mesma transação que todos os identificadores relacionados fornecidos pelo cliente (`vendorId`, `customerId`, `categoryId` e `tagIds`) pertencem à `organizationId` autenticada.

#### Scenario: Referência a fornecedor, cliente, categoria ou tag de outra organização
- **WHEN** um usuário autenticado na Organização A envia `POST` ou `PATCH` em contas a pagar, contas a receber, parcelas ou itens de parcela informando um `vendorId`, `customerId`, `categoryId` ou `tagIds` pertencente à Organização B
- **THEN** a API rejeita a requisição com status `400` ou `404` e mensagem em português, sem criar ou alterar o registro e sem vazar dados da Organização B
