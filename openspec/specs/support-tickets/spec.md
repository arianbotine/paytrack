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
O sistema SHALL disponibilizar listagem (`GET /admin/tickets`), resumo (`GET /admin/tickets/summary`) e detalhe (`GET /admin/tickets/:id`) sob `SystemAdminGuard`, com filtros por fila/status (padrão pendente: `OPEN` e `WAITING_ADMIN_FINAL`), tipo, decisão (`ACCEPTED`, `REJECTED` e `CANCELLED`), organização e busca textual. Tickets encerrados pelo autor MUST sair imediatamente da fila `PENDING_ADMIN` e do contador de pendências.

#### Scenario: Administrador visualiza fila padrão de pendentes
- **WHEN** um `SystemAdmin` acessa a listagem administrativa de tickets com o filtro de fila pendente
- **THEN** o sistema retorna os tickets em `OPEN` e `WAITING_ADMIN_FINAL` ordenados por prioridade operacional de atualização/abertura, acompanhados dos dados do autor e da organização de contexto, excluindo tickets encerrados pelo autor

#### Scenario: Administrador filtra tickets encerrados pelo autor
- **WHEN** um `SystemAdmin` acessa as abas `Encerrados` ou `Todos` e seleciona o filtro de decisão `Cancelados` (`CANCELLED`)
- **THEN** o sistema retorna os tickets encerrados voluntariamente pelos autores com identificação visual distinta de `Acatado` e `Recusado`

#### Scenario: Consulta de contagem para o painel administrativo
- **WHEN** um `SystemAdmin` acessa o painel `/admin`
- **THEN** o sistema exibe o card **Tickets** com indicador da quantidade de tickets pendentes de ação administrativa (`OPEN` + `WAITING_ADMIN_FINAL`), decrementado imediatamente quando um autor encerra seu próprio ticket

### Requirement: Experiência web responsiva para desktop e mobile web
A interface web SHALL apresentar o ticket como protocolo formal de até 4 etapas, exibindo formulários apenas no turno ativo e oferecendo ao autor a ação secundária **Encerrar ticket** enquanto o status não for `CLOSED`, com diálogo de confirmação, sugestões rápidas de um toque para a justificativa obrigatória, stepper e banner neutros para `CANCELLED`. No mobile web (`< 900px`), o acesso MUST ficar no Drawer `Mais` com badge, abertura `fullScreen`, inputs `>= 16px`, rodapé em `safe-area` e listas em cards sem overflow.

#### Scenario: Usuário abre e acompanha ticket no mobile web sem fricção
- **WHEN** um usuário acessa a aplicação web em viewport mobile (`390x844`), abre o Drawer `Mais`, navega até **Meus Tickets** e aciona **Novo Ticket**
- **THEN** o formulário abre em modo `fullScreen` com inputs `>= 16px`, sem overflow horizontal, permitindo selecionar tipo, preencher assunto e descrição e enviar o ticket visualizando a linha do tempo de protocolo logo em seguida

#### Scenario: Usuário encerra o próprio ticket usando sugestão rápida de justificativa
- **WHEN** o autor abre o detalhe de um ticket em `OPEN`, `WAITING_USER_REPLY` ou `WAITING_ADMIN_FINAL`, aciona **Encerrar ticket**, seleciona um chip de sugestão rápida (ou digita sua própria justificativa) e confirma
- **THEN** o sistema envia o encerramento, atualiza o detalhe exibindo o banner neutro de encerramento pelo autor, o stepper finalizado em **Encerrado pelo autor** e a peça de justificativa na linha do tempo, removendo o botão de encerrar e eventual formulário de réplica

#### Scenario: Interface impede comportamento de chat fora do turno
- **WHEN** um usuário abre o detalhe de um ticket em status `OPEN` ou `CLOSED`
- **THEN** a interface exibe a linha do tempo das peças registradas e um indicador claro do estado atual, sem renderizar campo de envio de mensagem

### Requirement: Encerramento voluntário do ticket pelo autor antes da decisão administrativa
O sistema SHALL permitir que o autor autenticado encerre definitivamente o próprio ticket (`POST /tickets/:id/close`) em qualquer status ativo (`OPEN`, `WAITING_USER_REPLY` ou `WAITING_ADMIN_FINAL`) e de qualquer tipo, mediante justificativa textual obrigatória não vazia. Ao encerrar, o sistema MUST registrar a peça `USER_CANCELLATION`, gravar `decision = CANCELLED`, `decisionReason = CANCELLED_BY_USER` e `closedAt`, e transicionar atomicamente para `CLOSED`.

#### Scenario: Autor encerra ticket em aberto com justificativa válida
- **WHEN** o autor envia `POST /tickets/:id/close` para um ticket próprio com status `OPEN` e justificativa textual não vazia
- **THEN** o sistema registra a peça `USER_CANCELLATION` na linha do tempo, grava `decision = CANCELLED`, `decisionReason = CANCELLED_BY_USER`, preenche `closedAt`, altera o status para `CLOSED` e retira o ticket da fila pendente administrativa

#### Scenario: Autor encerra ticket que aguarda réplica ou tréplica final
- **WHEN** o autor envia `POST /tickets/:id/close` com justificativa textual não vazia para um ticket próprio com status `WAITING_USER_REPLY` ou `WAITING_ADMIN_FINAL`
- **THEN** o sistema registra a peça `USER_CANCELLATION`, grava `decision = CANCELLED`, `decisionReason = CANCELLED_BY_USER`, preenche `closedAt` e altera o status para `CLOSED`

#### Scenario: Rejeição de encerramento sem justificativa
- **WHEN** o autor envia `POST /tickets/:id/close` com justificativa ausente, vazia ou contendo apenas espaços
- **THEN** o sistema rejeita a requisição com status HTTP `400` e mensagem de validação em português

#### Scenario: Bloqueio de encerramento por outro usuário
- **WHEN** um usuário autenticado tenta chamar `POST /tickets/:id/close` em um ticket criado por outro usuário (mesmo pertencendo à mesma organização)
- **THEN** o sistema rejeita a requisição com status HTTP `403` sem alterar o estado do ticket

#### Scenario: Conflito ao tentar encerrar ticket já fechado
- **WHEN** o autor envia `POST /tickets/:id/close` para um ticket que já está em status `CLOSED` (decidido pelo administrador ou encerrado anteriormente pelo autor)
- **THEN** o sistema rejeita a operação com status HTTP `409` e mensagem em português informando que o ticket já está encerrado
