# organization-invite-codes Specification

## Purpose

Definir o contrato comportamental para geração, listagem, revogação e resgate de códigos amigáveis de acesso (até 6 caracteres alfanuméricos, uso único, papel configurável e validade máxima de 24 horas) que vinculam usuários autenticados a organizações no PayTrack Web.

## Requirements

### Requirement: Formato, validade e uso único dos códigos de acesso
Cada código de acesso SHALL ter 6 caracteres alfanuméricos maiúsculos sem ambiguidade (`0`, `O`, `1`, `I`, `L` excluídos), finalidade explícita (`JOIN_ORGANIZATION` ou `CREATE_ORGANIZATION`), papel configurado (`OWNER` obrigatório para `CREATE_ORGANIZATION`), validade entre `1` minuto e `24` horas (`1440` minutos) em UTC e uso único. Códigos `JOIN_ORGANIZATION` vinculam-se a uma organização ativa; códigos `CREATE_ORGANIZATION` iniciam sem organização, aceitam `initialMaxUsers` opcional e vinculam-se à organização criada no resgate.

#### Scenario: Validade acima do limite máximo de 1 dia é rejeitada
- **WHEN** um `OWNER` ou `SystemAdmin` solicita a geração de um código informando validade superior a 24 horas (`1440` minutos) ou inferior a `1` minuto
- **THEN** a API rejeita a requisição com status `400 Bad Request` e mensagem de validação em português

#### Scenario: Código gerado segue formato amigável e único
- **WHEN** um código de acesso `JOIN_ORGANIZATION` é gerado para uma organização ativa
- **THEN** o sistema persiste um código de exatamente 6 caracteres pertencentes ao alfabeto sem ambiguidade, único entre códigos existentes, com finalidade `JOIN_ORGANIZATION`
- **AND** retorna o código, a finalidade, o papel configurado e a data/hora de expiração em UTC/ISO

#### Scenario: Código de criação de organização é gerado sem organização prévia
- **WHEN** um `SystemAdmin` gera um código de acesso com finalidade `CREATE_ORGANIZATION` e opcionalmente informa `initialMaxUsers`
- **THEN** o sistema persiste o código de 6 caracteres com `purpose = CREATE_ORGANIZATION`, `role = OWNER`, `organizationId = null` e `initialMaxUsers` configurado (ou nulo para ilimitado)
- **AND** retorna o código, a finalidade, o papel `OWNER`, `initialMaxUsers` e a data/hora de expiração em UTC/ISO

---

### Requirement: Geração, listagem e revogação de códigos pelo OWNER da organização
O sistema SHALL permitir que apenas `OWNER` da organização ativa gere (`POST /users/invite-codes`), liste (`GET /users/invite-codes`), consulte a capacidade (`GET /users/invite-codes/capacity`) e revogue (`DELETE /users/invite-codes/:id`) códigos `JOIN_ORGANIZATION` da própria organização, derivando `organizationId` exclusivamente do contexto autenticado. A geração MUST validar atomicamente `usuários ativos + códigos ativos < maxUsers` quando `maxUsers` estiver definido. Demais papéis MUST ser bloqueados.

#### Scenario: OWNER gera código na tela de usuários da organização
- **WHEN** um `OWNER` acessa `/users`, abre o diálogo de geração de código, seleciona qualquer papel permitido (`VIEWER`, `ACCOUNTANT`, `ADMIN` ou `OWNER`) e escolhe uma validade de até 24 horas para uma organização ilimitada ou com vagas disponíveis
- **THEN** a API cria o código vinculado exclusivamente à organização ativa do `OWNER`
- **AND** a interface apresenta o código gerado em destaque tipográfico com ação de cópia em um clique, opção de copiar mensagem de convite e horário de expiração no fuso local
- **AND** o indicador de capacidade em `/users` é atualizado imediatamente

#### Scenario: OWNER tenta gerar código quando a organização atingiu ou excedeu o limite de vagas
- **WHEN** um `OWNER` tenta gerar um código via `POST /users/invite-codes` para uma organização cujo `maxUsers` está definido e `usuários ativos + códigos ativos >= maxUsers`
- **THEN** a API rejeita a requisição com status `409 Conflict` e mensagem clara em português informando que o limite de usuários da organização foi atingido
- **AND** nenhum código é persistido

#### Scenario: ADMIN da organização não tem permissão para códigos de acesso
- **WHEN** um usuário com papel `ADMIN` tenta chamar os endpoints de códigos de acesso da organização ou acessa a tela `/users`
- **THEN** a API rejeita com status `403 Forbidden`
- **AND** a interface não exibe os controles de geração ou gestão de códigos para esse papel

#### Scenario: OWNER revoga um código ativo da própria organização
- **WHEN** um `OWNER` revoga um código ainda ativo na listagem de códigos de `/users`
- **THEN** o código é marcado como revogado e não pode mais ser resgatado
- **AND** a vaga antes reservada pelo código volta a ficar disponível imediatamente para nova geração
- **AND** a tentativa de revogar código pertencente a outra organização é rejeitada sem vazar sua existência

---

### Requirement: Geração, listagem e revogação de códigos pelo SystemAdmin
O sistema SHALL permitir que `SystemAdmin` gere (`POST /admin/invite-codes`), liste (`GET /admin/invite-codes`, filtrável por organização e finalidade) e revogue (`DELETE /admin/invite-codes/:id`) códigos no painel `/admin`, tanto `JOIN_ORGANIZATION` (para qualquer organização ativa, respeitando seu `maxUsers` quando definido) quanto `CREATE_ORGANIZATION` (sem organização alvo, papel fixado em `OWNER`, `initialMaxUsers` opcional e validade de até 24 horas).

#### Scenario: SystemAdmin gera código para uma organização ativa pelo painel admin
- **WHEN** um `SystemAdmin` aciona a geração de código `JOIN_ORGANIZATION` no painel administrativo selecionando uma organização ativa com vagas disponíveis (ou ilimitada), um papel e uma validade até 24 horas
- **THEN** a API cria o código vinculado à organização selecionada
- **AND** a interface exibe o código gerado com ação de cópia rápida, indicação da organização, papel e validade no fuso local

#### Scenario: SystemAdmin tenta gerar código de ingresso para organização no limite de capacidade
- **WHEN** um `SystemAdmin` tenta gerar um código `JOIN_ORGANIZATION` para uma organização cujo `maxUsers` já foi atingido ou excedido por usuários ativos e códigos ativos
- **THEN** a API rejeita a operação com status `409 Conflict` e mensagem em português orientando ampliar o limite da organização ou revogar códigos ativos

#### Scenario: SystemAdmin gera código de criação de nova organização
- **WHEN** um `SystemAdmin` seleciona o tipo "Criar nova organização" no diálogo de geração em `/admin/invite-codes`, define opcionalmente o limite inicial de usuários (`initialMaxUsers`) e escolhe uma validade de até 24 horas
- **THEN** a API cria um código com `purpose = CREATE_ORGANIZATION`, `role = OWNER`, `organizationId = null` e `initialMaxUsers` configurado
- **AND** a interface exibe o código em destaque com ações de cópia do código e da mensagem de convite adaptada para criação de organização

#### Scenario: Tentativa de gerar código para organização inativa
- **WHEN** um `SystemAdmin` tenta gerar um código `JOIN_ORGANIZATION` para uma organização inativa ou inexistente
- **THEN** a API rejeita a operação com erro adequado (`400` ou `404`) e mensagem em português

---

### Requirement: Resgate atômico de código de acesso por usuário autenticado
O sistema SHALL disponibilizar o endpoint autenticado `POST /auth/redeem-invite-code` (acessível sem organização selecionada) para resgatar códigos `JOIN_ORGANIZATION` e `CREATE_ORGANIZATION`. A entrada MUST normalizar o código informado (removendo espaços e hífens e convertendo para maiúsculas). O resgate MUST executar atomicamente contra múltiplos usos concorrentes e MUST aplicar limite de taxa contra força bruta.

#### Scenario: Resgate bem-sucedido vincula usuário e ativa a organização na sessão
- **WHEN** um usuário autenticado informa um código `JOIN_ORGANIZATION` ativo, não expirado, não revogado e ainda não utilizado (mesmo digitado em minúsculas ou com hífen/espaços)
- **THEN** o sistema cria o vínculo em `user_organizations` com o papel definido no código e marca o código como utilizado pelo usuário
- **AND** a API retorna novos `accessToken` e `refreshToken` (cookie) já escopados na organização recém-vinculada com `currentOrganization` preenchido
- **AND** a aplicação web atualiza o estado autenticado, exibe confirmação com nome da organização e papel, e redireciona imediatamente para `/dashboard`

#### Scenario: Resgate bem-sucedido de código CREATE_ORGANIZATION cria a organização e vincula o usuário como OWNER
- **WHEN** um usuário autenticado informa um código `CREATE_ORGANIZATION` ativo acompanhado de `organizationName` (obrigatório) e `document` (opcional)
- **THEN** em uma única transação atômica o sistema consome o código, cria a nova organização ativa com `maxUsers = invite.initialMaxUsers`, associa `organizationId` da organização criada ao registro do código e cria o vínculo em `user_organizations` com papel `OWNER` para o usuário autenticado
- **AND** a API retorna novos `accessToken` e `refreshToken` (cookie) já escopados na organização recém-criada com `currentOrganization` e `role = OWNER`
- **AND** a aplicação web atualiza o estado autenticado, exibe confirmação em português e redireciona imediatamente para `/dashboard`

#### Scenario: Resgate de código CREATE_ORGANIZATION com CNPJ já cadastrado não consome o código
- **WHEN** um usuário autenticado submete um código `CREATE_ORGANIZATION` válido com um `document` (CNPJ) já cadastrado em outra organização
- **THEN** a API rejeita a requisição com status `409 Conflict` e mensagem em português ("CNPJ já cadastrado")
- **AND** a transação é revertida mantendo o código intacto e disponível para nova tentativa

#### Scenario: Resgate de código CREATE_ORGANIZATION sem nome da organização é rejeitado
- **WHEN** um usuário autenticado envia `POST /auth/redeem-invite-code` com um código `CREATE_ORGANIZATION` válido sem informar `organizationName` não vazio
- **THEN** a API rejeita com status `400 Bad Request` e mensagem de validação em português sem consumir o código

#### Scenario: Código inválido, expirado, revogado ou já utilizado
- **WHEN** um usuário autenticado tenta resgatar um código inexistente, expirado, revogado ou já utilizado por outra pessoa
- **THEN** a API rejeita a requisição com status `400 Bad Request` e mensagem genérica clara em português ("Código de acesso inválido, expirado ou já utilizado")
- **AND** nenhuma organização ou vínculo organizacional é criado

#### Scenario: Usuário já vinculado à organização do código
- **WHEN** um usuário autenticado tenta resgatar um código `JOIN_ORGANIZATION` válido pertencente a uma organização da qual ele já é membro
- **THEN** a API rejeita a requisição com status `409 Conflict` e mensagem em português ("Você já faz parte desta organização")
- **AND** o código permanece não consumido para que possa ser utilizado por outro convidado ou revogado pelo responsável

#### Scenario: Resgate concorrente do mesmo código por dois usuários
- **WHEN** dois usuários submetem simultaneamente o mesmo código de uso único válido (seja `JOIN_ORGANIZATION` ou `CREATE_ORGANIZATION`)
- **THEN** apenas uma das transações conclui o resgate (criando o vínculo ou a organização)
- **AND** a segunda requisição falha com mensagem de código inválido/expirado/já utilizado sem criar vínculo ou organização duplicada

#### Scenario: Limite de tentativas no resgate de código
- **WHEN** um usuário excede o limite de tentativas configurado em `POST /auth/redeem-invite-code`
- **THEN** a API responde com status `429 Too Many Requests` e mensagem em português orientando aguardar antes de tentar novamente

---

### Requirement: Limite configurável de capacidade por organização
O sistema SHALL permitir que o `SystemAdmin` configure `maxUsers` (inteiro positivo `>= 1`, ou `null` para ilimitado) ao criar (`POST /admin/organizations`) ou editar (`PATCH /admin/organizations/:id`) qualquer organização no portal `/admin/organizations`. A consulta `GET /admin/organizations` SHALL retornar também a contagem de usuários ativos e de códigos ativos por organização.

#### Scenario: SystemAdmin define ou aumenta o limite de usuários de uma organização
- **WHEN** o `SystemAdmin` edita uma organização em `/admin/organizations` informando um valor inteiro positivo em "Limite de usuários" (ou deixa em branco para ilimitado)
- **THEN** a API persiste `maxUsers` (ou `null` quando em branco)
- **AND** a tabela de organizações passa a refletir a nova capacidade imediatamente

#### Scenario: SystemAdmin reduz o limite abaixo do uso atual sem remover acessos existentes
- **WHEN** o `SystemAdmin` reduz `maxUsers` de uma organização para um valor inferior à soma atual de usuários ativos e códigos ativos
- **THEN** a API aceita e persiste o novo valor sem desativar usuários nem revogar códigos existentes
- **AND** o formulário exibe aviso informativo claro indicando que novas gerações de código ficarão bloqueadas até que o uso fique abaixo do novo teto

#### Scenario: Valor inválido de limite é rejeitado
- **WHEN** o `SystemAdmin` informa `maxUsers` menor que `1` ou não inteiro
- **THEN** a API rejeita a requisição com status `400 Bad Request` e mensagem de validação em português

---

### Requirement: Inspeção não destrutiva de código de acesso
O sistema SHALL disponibilizar o endpoint autenticado `POST /auth/inspect-invite-code` (acessível sem organização selecionada e protegido por limite de taxa) que valida o código normalizado sem consumi-lo e retorna sua finalidade (`purpose`), o papel (`role`) e o nome da organização alvo (`organizationName`, quando aplicável).

#### Scenario: Inspeção de código CREATE_ORGANIZATION ativo
- **WHEN** um usuário autenticado submete um código `CREATE_ORGANIZATION` ativo em `POST /auth/inspect-invite-code`
- **THEN** a API retorna status `200 OK` com `{ purpose: 'CREATE_ORGANIZATION', role: 'OWNER', organizationName: null }`
- **AND** o código permanece ativo e não consumido

#### Scenario: Inspeção de código inválido, expirado, revogado ou já utilizado
- **WHEN** um usuário autenticado submete um código inexistente, expirado, revogado ou já utilizado em `POST /auth/inspect-invite-code`
- **THEN** a API rejeita com status `400 Bad Request` e a mensagem genérica ("Código de acesso inválido, expirado ou já utilizado")

---

### Requirement: Experiência de usuário para cota de vagas e criação de organização por código
A interface web SHALL apresentar com clareza operacional (modo Operate, textos em português e estados completos) a capacidade configurável em `/admin/organizations` e `/users`, a distinção entre códigos de ingresso e de criação em `/admin/invite-codes`, e um fluxo contínuo em dois passos no mesmo card em `SelectOrganizationPage` para criação de organização via código.

#### Scenario: OWNER visualiza capacidade e bloqueio ao atingir o limite em /users
- **WHEN** um `OWNER` acessa a aba de Códigos de Acesso em `/users`
- **THEN** a interface exibe a faixa compacta de capacidade discriminando usuários ativos e códigos ativos em relação ao limite (ou "Ilimitado")
- **AND** quando não houver vagas restantes, o botão "Gerar código" permanece desabilitado com orientação clara sobre revogar um código ativo ou solicitar ampliação ao administrador

#### Scenario: Usuário sem organizações cria sua organização via código em fluxo contínuo
- **WHEN** um usuário autenticado sem organizações acessa `SelectOrganizationPage`, insere um código `CREATE_ORGANIZATION` válido e aciona "Continuar"
- **THEN** a interface transiciona no mesmo card para o passo "Configure sua organização" exibindo o código validado e o papel `Proprietário`
- **AND** ao preencher o nome da organização (e opcionalmente o CNPJ) e confirmar, o usuário entra diretamente no `/dashboard` como `OWNER` da nova organização

#### Scenario: Usuário já membro de outra organização cria uma nova organização via código
- **WHEN** um usuário autenticado que já possui uma ou mais organizações expande a seção "Usar código de acesso" em `SelectOrganizationPage` e informa um código `CREATE_ORGANIZATION` válido
- **THEN** a interface transiciona para o formulário enxuto de criação da organização dentro da mesma superfície, permitindo concluir a criação e alternar imediatamente para a nova organização como `OWNER`
