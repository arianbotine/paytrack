## ADDED Requirements

### Requirement: Agrupamento de ações de transição de status no Drawer de detalhes
O Drawer de detalhes do agendamento SHALL agrupar a ação `Cancelar` na mesma seção de transições de status junto com `Confirmar`, `Concluir` e `Faltou` (quando aplicável), mantendo o diálogo de confirmação de cancelamento e reservando o rodapé do Drawer para a ação estrutural de edição ou remarcação.

#### Scenario: Visualizar ação de cancelamento ao lado das demais transições de status
- **WHEN** um `OWNER` ou `ADMIN` abre o Drawer de detalhes de um agendamento cujo status não é `CANCELLED`
- **THEN** o botão `Cancelar` é exibido na seção de atualização de status ao lado de `Concluir` (e de `Faltou`, quando o horário de início já chegou), com confirmação via diálogo antes de concluir o cancelamento, sem duplicar o botão no rodapé

#### Scenario: Rodapé focado em edição ou remarcação
- **WHEN** um `OWNER` ou `ADMIN` visualiza o rodapé do Drawer de detalhes
- **THEN** o rodapé apresenta apenas a ação estrutural correspondente ao estado do agendamento (`Editar / Remarcar` para agendamentos ativos ou `Remarcar em novo horário` para agendamentos `CANCELLED` ou `NO_SHOW`)

### Requirement: Seleção flexível de duração com atalhos rápidos e horário de término editável
O formulário de criação e edição de agendamentos SHALL combinar atalhos rápidos de duração pré-selecionada com entrada livre de duração em minutos (`5` a `480` minutos) e edição direta do horário de término, mantendo `Início`, `Duração` e `Término` sincronizados bidirecionalmente e consultando horários livres a partir de `5` minutos.

#### Scenario: Selecionar duração por atalho rápido
- **WHEN** um `OWNER` ou `ADMIN` clica em um atalho de duração pré-selecionada (ex.: `15 min`, `30 min`, `45 min`, `1h`, `1h30`, `2h`)
- **THEN** o campo `Duração (min)` é preenchido com o valor correspondente, o campo `Término` é recalculado automaticamente e os horários disponíveis refletem essa duração

#### Scenario: Informar duração personalizada livre ou editar o horário de término
- **WHEN** um `OWNER` ou `ADMIN` digita uma duração personalizada em minutos (ex.: `50`) ou altera diretamente o campo `Término` (ex.: `09:00` até `09:50`)
- **THEN** os campos `Duração (min)` e `Término` permanecem sincronizados, o formulário aceita o envio desde que `Término` seja posterior a `Início` dentro da faixa válida (`5` a `480` min) e a edição posterior preserva a duração personalizada original

#### Scenario: Consultar horários livres com duração curta personalizada
- **WHEN** um usuário autenticado consulta os horários disponíveis informando uma duração entre `5` e `480` minutos
- **THEN** a API aceita o parâmetro e retorna os intervalos disponíveis compatíveis com essa duração

### Requirement: Aviso objetivo ao agendar em horário anterior ao momento atual
O formulário de agendamento SHALL sinalizar de forma clara e objetiva quando o horário de início selecionado for anterior ao momento atual, permitindo que o usuário prossiga com a ação sem exigir confirmação por checkbox nem bloquear o envio.

#### Scenario: Criar agendamento em horário passado com aviso inline
- **WHEN** um `OWNER` ou `ADMIN` cria um novo agendamento (ou aciona `Remarcar em novo horário`) selecionando data e hora de início anteriores ao momento atual
- **THEN** o formulário exibe um aviso inline em destaque (`warning`) informando objetivamente que o horário selecionado já passou e que a ação pode continuar para registrar um atendimento retroativo, mantendo o botão de envio habilitado sem exigir checkbox adicional

#### Scenario: Editar observações de agendamento passado sem ruído desnecessário
- **WHEN** um `OWNER` ou `ADMIN` abre a edição de um agendamento que já estava no passado e altera apenas observações ou cliente sem modificar data/horário
- **THEN** o formulário não exibe o aviso de horário passado, disparando-o apenas se o usuário alterar a data ou o horário para outro momento anterior ao atual
