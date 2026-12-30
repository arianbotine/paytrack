# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
