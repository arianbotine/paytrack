# support-tickets Specification

## Purpose

Definir o contrato comportamental do sistema de tickets de suporte do PayTrack, oferecendo um canal estruturado de comunicação entre usuários autenticados e administradores do sistema para registro de bugs, sugestões de melhoria e feedback, com limite máximo de quatro peças (Abertura, Resposta, Réplica e Tréplica), encerramento imediato após decisão administrativa fundamentada e experiência web responsiva para desktop e mobile web.

## Requirements

### Requirement: Abertura de ticket de suporte por usuário autenticado
O sistema SHALL permitir que qualquer usuário autenticado abra um ticket textual (sem anexos) com tipo (`BUG`, `IMPROVEMENT` ou `FEEDBACK`), assunto, descrição e seleção opcional de um ou mais menus/áreas relacionadas (`relatedMenus`). Ao criar o ticket, o sistema MUST gerar um código de protocolo legível, vincular o autor autenticado, registrar a organização ativa do contexto autenticado e iniciar com status `OPEN`.

#### Scenario: Abertura bem-sucedida de ticket de bug
- **WHEN** um usuário autenticado envia `POST /tickets` com tipo `BUG`, assunto válido, descrição textual válida e lista opcional de menus relacionados (`relatedMenus`)
- **THEN** o sistema cria o ticket com status `OPEN`, código de protocolo sequencial legível (ex.: `TK-0001`), vínculo ao usuário autenticado, `organizationId` derivado exclusivamente do contexto autenticado, `relatedMenus` persistidos e peça inicial `OPENING` contendo a descrição informada

#### Scenario: Rejeição de abertura com dados inválidos
- **WHEN** um usuário autenticado tenta abrir um ticket com tipo inválido, assunto vazio ou descrição vazia
- **THEN** o sistema rejeita a requisição com status HTTP `400` e mensagem de validação em português

#### Scenario: Tentativa de forjar organização de contexto no payload
- **WHEN** o cliente envia um `organizationId` arbitrário no corpo da requisição de criação
- **THEN** o sistema ignora ou rejeita o campo não permitido e deriva a organização de contexto exclusivamente do contexto autenticado

### Requirement: Privacidade pessoal e acompanhamento de tickets pelo autor
Um ticket SHALL ser pessoal do usuário que o abriu. O sistema MUST restringir a listagem (`GET /tickets`), o resumo de pendências (`GET /tickets/summary`) e a consulta de detalhe (`GET /tickets/:id`) aos tickets cujo autor seja o usuário autenticado, exibindo-os independentemente da organização atualmente selecionada no seletor de organização e apresentando a organização de contexto em que cada ticket foi aberto.

#### Scenario: Autor acompanha seus tickets após trocar de organização ativa
- **WHEN** um usuário que pertence a múltiplas organizações abre um ticket na Organização A, troca sua sessão ativa para a Organização B e consulta `GET /tickets`
- **THEN** o sistema retorna o ticket criado na Organização A com indicação da organização de contexto correspondente

#### Scenario: Bloqueio de acesso a ticket de outro usuário
- **WHEN** um usuário autenticado tenta acessar `GET /tickets/:id` ou enviar réplica em um ticket criado por outro usuário (mesmo da mesma organização)
- **THEN** o sistema bloqueia o acesso com status HTTP `403` ou `404` sem expor os dados do ticket

### Requirement: Primeira resposta administrativa com esclarecimento ou decisão imediata
O sistema SHALL restringir `POST /admin/tickets/:id/respond` a `SystemAdmin` exclusivamente para tickets em `OPEN`. O administrador MUST escolher entre solicitar esclarecimento (`REQUEST_CLARIFICATION` com texto obrigatório, mudando para `WAITING_USER_REPLY`) ou decidir imediatamente (`ACCEPT` ou `REJECT` com motivo estruturado compatível e justificativa obrigatória, encerrando imediatamente como `CLOSED`).

#### Scenario: Administrador solicita esclarecimento na primeira resposta
- **WHEN** um `SystemAdmin` envia a primeira resposta de um ticket `OPEN` com ação `REQUEST_CLARIFICATION` e mensagem textual válida
- **THEN** o sistema registra a peça `ADMIN_RESPONSE`, altera o status para `WAITING_USER_REPLY`, mantém a decisão nula e devolve o turno ao autor do ticket

#### Scenario: Administrador acata ou recusa já na primeira resposta
- **WHEN** um `SystemAdmin` envia a primeira resposta de um ticket `OPEN` com ação `ACCEPT` ou `REJECT`, motivo estruturado compatível e justificativa textual válida
- **THEN** o sistema registra a peça `ADMIN_RESPONSE`, grava a decisão (`ACCEPTED` ou `REJECTED`), o motivo estruturado, a data de encerramento e altera o status imediatamente para `CLOSED`, impedindo novas interações

#### Scenario: Motivo incompatível com a decisão administrativa
- **WHEN** um `SystemAdmin` tenta enviar decisão `ACCEPT` usando um motivo pertencente a `REJECT` (ou vice-versa), ou omite o motivo ou a justificativa textual
- **THEN** o sistema rejeita a operação com status HTTP `400` e mensagem explicativa em português

#### Scenario: Usuário comum tenta responder como administrador
- **WHEN** um usuário autenticado sem `isSystemAdmin` chama qualquer endpoint `/admin/tickets/*`
- **THEN** o sistema rejeita a requisição com status HTTP `403`

### Requirement: Réplica única do autor mediante solicitação de esclarecimento
O sistema SHALL permitir que o autor do ticket envie uma única réplica textual (`POST /tickets/:id/reply`) exclusivamente quando o ticket estiver com status `WAITING_USER_REPLY`. Ao receber a réplica, o sistema MUST registrar a peça `USER_REPLY` e transicionar o status para `WAITING_ADMIN_FINAL`, devolvendo o turno ao administrador.

#### Scenario: Envio bem-sucedido de réplica pelo autor
- **WHEN** o autor envia uma réplica textual válida para um ticket em `WAITING_USER_REPLY`
- **THEN** o sistema registra a peça `USER_REPLY` e altera o status do ticket para `WAITING_ADMIN_FINAL`

#### Scenario: Bloqueio de múltiplas mensagens ou réplica fora do turno
- **WHEN** o autor tenta enviar uma réplica para um ticket em `OPEN`, `WAITING_ADMIN_FINAL` ou `CLOSED`
- **THEN** o sistema rejeita a requisição com status HTTP `409` ou `400` e mensagem em português informando que não é possível enviar réplica neste estado

### Requirement: Tréplica final administrativa com decisão obrigatória e encerramento definitivo
O sistema SHALL permitir que um `SystemAdmin` envie a tréplica final (`POST /admin/tickets/:id/final-response`) exclusivamente quando o ticket estiver com status `WAITING_ADMIN_FINAL`. Na tréplica final, o administrador MUST escolher `ACCEPT` ou `REJECT`, informar um motivo estruturado compatível e uma justificativa textual obrigatória. Ao registrar a tréplica, o sistema MUST encerrar definitivamente o ticket com status `CLOSED`, impedindo qualquer interação adicional de ambas as partes.

#### Scenario: Administrador encerra o ticket na tréplica final
- **WHEN** um `SystemAdmin` envia a tréplica final de um ticket em `WAITING_ADMIN_FINAL` com decisão `ACCEPT` ou `REJECT`, motivo estruturado compatível e justificativa textual válida
- **THEN** o sistema registra a peça `ADMIN_FINAL_RESPONSE`, grava a decisão, o motivo e a data de encerramento, e altera o status para `CLOSED`

#### Scenario: Tentativa de nova interação em ticket encerrado
- **WHEN** o autor ou um `SystemAdmin` tenta enviar qualquer resposta, réplica ou tréplica em um ticket com status `CLOSED`
- **THEN** o sistema rejeita a operação com status HTTP `409` e mensagem em português informando que o ticket já está encerrado

### Requirement: Triagem administrativa de tickets no painel global
O sistema SHALL disponibilizar listagem administrativa (`GET /admin/tickets`), resumo de fila (`GET /admin/tickets/summary`) e visualização completa do protocolo (`GET /admin/tickets/:id`) sob `SystemAdminGuard`, permitindo filtrar por fila/status (incluindo visão padrão de pendentes de ação administrativa: `OPEN` e `WAITING_ADMIN_FINAL`), tipo, decisão, organização de contexto e busca textual por protocolo, assunto ou autor.

#### Scenario: Administrador visualiza fila padrão de pendentes
- **WHEN** um `SystemAdmin` acessa a listagem administrativa de tickets com o filtro de fila pendente
- **THEN** o sistema retorna os tickets em `OPEN` e `WAITING_ADMIN_FINAL` ordenados por prioridade operacional de atualização/abertura, acompanhados dos dados do autor e da organização de contexto

#### Scenario: Consulta de contagem para o painel administrativo
- **WHEN** um `SystemAdmin` acessa o painel `/admin`
- **THEN** o sistema exibe o card **Tickets** com indicador da quantidade de tickets pendentes de ação administrativa (`OPEN` + `WAITING_ADMIN_FINAL`)

### Requirement: Experiência web responsiva para desktop e mobile web
A interface web SHALL apresentar o ticket como protocolo formal de 4 etapas (sem estética de chat), exibindo o formulário de envio apenas no turno ativo. No mobile web (`< 900px`), o acesso do usuário MUST ficar no Drawer `Mais` com badge de pendência, a abertura MUST usar diálogo `fullScreen` com inputs `>= 16px` e rodapé fixo em `safe-area`, e as listas MUST renderizar em cards sem overflow horizontal, com estados completos de carregamento, vazio e erro.

#### Scenario: Usuário abre e acompanha ticket no mobile web sem fricção
- **WHEN** um usuário acessa a aplicação web em viewport mobile (`390x844`), abre o Drawer `Mais`, navega até **Meus Tickets** e aciona **Novo Ticket**
- **THEN** o formulário abre em modo `fullScreen` com inputs `>= 16px`, sem overflow horizontal, permitindo selecionar tipo, preencher assunto e descrição e enviar o ticket visualizando a linha do tempo de protocolo logo em seguida

#### Scenario: Interface impede comportamento de chat fora do turno
- **WHEN** um usuário abre o detalhe de um ticket em status `OPEN` ou `CLOSED`
- **THEN** a interface exibe a linha do tempo das peças registradas e um indicador claro do estado atual, sem renderizar campo de envio de mensagem
