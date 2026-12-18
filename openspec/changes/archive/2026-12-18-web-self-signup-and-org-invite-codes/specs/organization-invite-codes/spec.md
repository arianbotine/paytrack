# organization-invite-codes Specification

## Purpose

Definir o contrato comportamental para geração, listagem, revogação e resgate de códigos amigáveis de acesso (até 6 caracteres alfanuméricos, uso único, papel configurável e validade máxima de 24 horas) que vinculam usuários autenticados a organizações no PayTrack Web.

## ADDED Requirements

### Requirement: Formato, validade e uso único dos códigos de acesso
Cada código de acesso SHALL ter 6 caracteres alfanuméricos maiúsculos de um alfabeto sem ambiguidade (`0`, `O`, `1`, `I`, `L` excluídos), vincular-se a uma organização ativa e a um papel (`OWNER`, `ADMIN`, `ACCOUNTANT` ou `VIEWER`), ter validade entre `1` minuto e `24` horas (`1440` minutos) em UTC e ser de uso único.

#### Scenario: Validade acima do limite máximo de 1 dia é rejeitada
- **WHEN** um `OWNER` ou `SystemAdmin` solicita a geração de um código informando validade superior a 24 horas (`1440` minutos) ou inferior a `1` minuto
- **THEN** a API rejeita a requisição com status `400 Bad Request` e mensagem de validação em português

#### Scenario: Código gerado segue formato amigável e único
- **WHEN** um código de acesso é gerado para uma organização ativa
- **THEN** o sistema persiste um código de exatamente 6 caracteres pertencentes ao alfabeto sem ambiguidade, único entre códigos existentes
- **AND** retorna o código, o papel configurado e a data/hora de expiração em UTC/ISO

---

### Requirement: Geração, listagem e revogação de códigos pelo OWNER da organização
O sistema SHALL permitir que apenas usuários com papel `OWNER` na organização ativa gerem (`POST /users/invite-codes`), listem (`GET /users/invite-codes`) e revoguem (`DELETE /users/invite-codes/:id`) códigos de acesso para a própria organização. O identificador da organização MUST ser derivado exclusivamente do contexto autenticado (`organizationId`). Usuários com papéis `ADMIN`, `ACCOUNTANT` ou `VIEWER` MUST ser impedidos de gerar, listar ou revogar códigos.

#### Scenario: OWNER gera código na tela de usuários da organização
- **WHEN** um `OWNER` acessa `/users`, abre o diálogo de geração de código, seleciona qualquer papel permitido (`VIEWER`, `ACCOUNTANT`, `ADMIN` ou `OWNER`) e escolhe uma validade de até 24 horas
- **THEN** a API cria o código vinculado exclusivamente à organização ativa do `OWNER`
- **AND** a interface apresenta o código gerado em destaque tipográfico com ação de cópia em um clique, opção de copiar mensagem de convite e horário de expiração no fuso local

#### Scenario: ADMIN da organização não tem permissão para códigos de acesso
- **WHEN** um usuário com papel `ADMIN` tenta chamar os endpoints de códigos de acesso da organização ou acessa a tela `/users`
- **THEN** a API rejeita com status `403 Forbidden`
- **AND** a interface não exibe os controles de geração ou gestão de códigos para esse papel

#### Scenario: OWNER revoga um código ativo da própria organização
- **WHEN** um `OWNER` revoga um código ainda ativo na listagem de códigos de `/users`
- **THEN** o código é marcado como revogado e não pode mais ser resgatado
- **AND** a tentativa de revogar código pertencente a outra organização é rejeitada sem vazar sua existência

---

### Requirement: Geração, listagem e revogação de códigos pelo SystemAdmin
O sistema SHALL permitir que administradores do sistema (`isSystemAdmin: true`) gerem (`POST /admin/invite-codes`), listem (`GET /admin/invite-codes`, com filtro opcional por organização) e revoguem (`DELETE /admin/invite-codes/:id`) códigos de acesso para qualquer organização ativa no painel administrativo (`/admin`), definindo organização alvo, papel (`OWNER`, `ADMIN`, `ACCOUNTANT` ou `VIEWER`) e validade de até 24 horas.

#### Scenario: SystemAdmin gera código para uma organização ativa pelo painel admin
- **WHEN** um `SystemAdmin` aciona a geração de código no painel administrativo selecionando uma organização ativa, um papel e uma validade até 24 horas
- **THEN** a API cria o código vinculado à organização selecionada
- **AND** a interface exibe o código gerado com ação de cópia rápida, indicação da organização, papel e validade no fuso local

#### Scenario: Tentativa de gerar código para organização inativa
- **WHEN** um `SystemAdmin` tenta gerar um código para uma organização inativa ou inexistente
- **THEN** a API rejeita a operação com erro adequado (`400` ou `404`) e mensagem em português

---

### Requirement: Resgate atômico de código de acesso por usuário autenticado
O sistema SHALL disponibilizar o endpoint autenticado `POST /auth/redeem-invite-code` (acessível sem organização selecionada) para vincular o usuário autenticado à organização do código com o papel configurado. A entrada MUST normalizar o código informado (removendo espaços e hífens e convertendo para maiúsculas). O resgate MUST executar de forma atômica para impedir múltiplos usos concorrentes e MUST aplicar limite de taxa contra tentativas em força bruta.

#### Scenario: Resgate bem-sucedido vincula usuário e ativa a organização na sessão
- **WHEN** um usuário autenticado informa um código ativo, não expirado, não revogado e ainda não utilizado (mesmo digitado em minúsculas ou com hífen/espaços)
- **THEN** o sistema cria o vínculo em `user_organizations` com o papel definido no código e marca o código como utilizado pelo usuário
- **AND** a API retorna novos `accessToken` e `refreshToken` (cookie) já escopados na organização recém-vinculada com `currentOrganization` preenchido
- **AND** a aplicação web atualiza o estado autenticado, exibe confirmação com nome da organização e papel, e redireciona imediatamente para `/dashboard`

#### Scenario: Código inválido, expirado, revogado ou já utilizado
- **WHEN** um usuário autenticado tenta resgatar um código inexistente, expirado, revogado ou já utilizado por outra pessoa
- **THEN** a API rejeita a requisição com status `400 Bad Request` e mensagem genérica clara em português ("Código de acesso inválido, expirado ou já utilizado")
- **AND** nenhum vínculo organizacional é criado

#### Scenario: Usuário já vinculado à organização do código
- **WHEN** um usuário autenticado tenta resgatar um código válido pertencente a uma organização da qual ele já é membro
- **THEN** a API rejeita a requisição com status `409 Conflict` e mensagem em português ("Você já faz parte desta organização")
- **AND** o código permanece não consumido para que possa ser utilizado por outro convidado ou revogado pelo responsável

#### Scenario: Resgate concorrente do mesmo código por dois usuários
- **WHEN** dois usuários submetem simultaneamente o mesmo código de uso único válido
- **THEN** apenas uma das transações conclui o resgate e cria o vínculo organizacional
- **AND** a segunda requisição falha com mensagem de código inválido/expirado/já utilizado sem criar vínculo duplicado

#### Scenario: Limite de tentativas no resgate de código
- **WHEN** um usuário excede o limite de tentativas configurado em `POST /auth/redeem-invite-code`
- **THEN** a API responde com status `429 Too Many Requests` e mensagem em português orientando aguardar antes de tentar novamente
