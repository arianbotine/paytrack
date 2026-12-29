## ADDED Requirements

### Requirement: Consulta multi-dia dos próximos horários disponíveis
O sistema SHALL disponibilizar uma consulta que retorne os próximos horários livres futuros da organização ativa dentro de um horizonte máximo de busca, respeitando expediente semanal, fuso horário da organização, bloqueios, agendamentos ativos e duração informada.

#### Scenario: Buscar próximos horários livres com duração padrão
- **WHEN** um usuário autenticado consulta os próximos horários disponíveis sem informar duração
- **THEN** a API utiliza a duração padrão da organização, ignora horários já iniciados ou passados e retorna até o limite solicitado (padrão `5`) de intervalos livres ordenados cronologicamente

#### Scenario: Desconsiderar o próprio agendamento durante remarcação
- **WHEN** um usuário autenticado consulta os próximos horários disponíveis informando `excludeAppointmentId` de um agendamento ativo da mesma organização
- **THEN** o intervalo ocupado por esse agendamento não bloqueia as sugestões retornadas pela consulta

#### Scenario: Retorno vazio quando não há expediente ou agenda está lotada no horizonte
- **WHEN** a organização não possui regras de expediente configuradas ou não existe nenhum horário livre dentro do horizonte máximo de busca (padrão `60` dias)
- **THEN** a API retorna lista vazia com o horizonte efetivamente pesquisado, sem falha nem varredura ilimitada

#### Scenario: Isolamento multi-tenant na consulta de próximos horários
- **WHEN** um usuário consulta os próximos horários disponíveis
- **THEN** o cálculo considera exclusivamente regras de expediente, bloqueios e agendamentos pertencentes ao `organizationId` autenticado

### Requirement: Ação Próximo horário na Agenda com seleção em overlay
A página da Agenda SHALL exibir para usuários `OWNER` e `ADMIN`, no desktop e no mobile web, uma ação `Próximo horário` que apresenta os próximos horários livres agrupados por dia em overlay responsivo, permite ajustar a duração desejada antes da consulta e abre o formulário de novo agendamento pré-preenchido com data, hora inicial e duração escolhida.

#### Scenario: Visualizar próximos horários livres e abrir cadastro pré-preenchido
- **WHEN** um `OWNER` ou `ADMIN` aciona `Próximo horário` na Agenda e seleciona um dos horários exibidos (agrupados por dia com rótulos relativos como `Hoje` ou `Amanhã`)
- **THEN** o overlay fecha e o formulário de novo agendamento abre preenchido com a data, a hora inicial e a duração selecionada no overlay

#### Scenario: Ajustar duração desejada no overlay de próximos horários
- **WHEN** um `OWNER` ou `ADMIN` seleciona um atalho de duração (ex.: `30 min`, `1h30`) ou digita um valor válido (`5` a `480` min) dentro do overlay `Próximo horário`
- **THEN** o sistema recalcula os próximos horários livres com a nova duração e preserva essa duração ao abrir o formulário de agendamento

#### Scenario: Feedback quando não há expediente configurado ou horários no horizonte
- **WHEN** um `OWNER` ou `ADMIN` aciona `Próximo horário` sem grade semanal configurada ou sem horários livres nos próximos `60` dias
- **THEN** o overlay exibe orientação clara em português indicando o motivo e, quando não houver expediente, oferece atalho para abrir `Disponibilidade`

#### Scenario: Adaptação ergonômica no mobile web
- **WHEN** um `OWNER` ou `ADMIN` acessa a Agenda pelo mobile web e aciona `Próximo horário`
- **THEN** os próximos horários são exibidos em diálogo adaptado ao viewport móvel com alvos de toque confortáveis, preservando a mesma funcionalidade do desktop

### Requirement: Sugestão de próximos horários no fluxo de remarcação
O formulário de agendamento SHALL exibir a ação para buscar os próximos horários disponíveis exclusivamente nos fluxos de remarcação (edição de agendamento ativo e `Remarcar em novo horário`), aplicando o horário escolhido diretamente no formulário sem aparecer na criação comum.

#### Scenario: Remarcar agendamento ativo usando próximo horário disponível
- **WHEN** um `OWNER` ou `ADMIN` edita um agendamento existente e seleciona um horário na sugestão de próximos horários livres
- **THEN** os campos `Data`, `Início` e `Término` são atualizados preservando a duração atual do agendamento e a busca desconsidera o próprio intervalo atual do agendamento

#### Scenario: Remarcar agendamento cancelado ou com falta em novo horário
- **WHEN** um `OWNER` ou `ADMIN` aciona `Remarcar em novo horário` e escolhe um dos próximos horários sugeridos
- **THEN** os campos `Data`, `Início` e `Término` são atualizados com a duração preservada do agendamento original

#### Scenario: Omissão na criação comum de novo agendamento
- **WHEN** um `OWNER` ou `ADMIN` abre `Novo agendamento` pela ação padrão da Agenda (sem remarcação)
- **THEN** o formulário não exibe o bloco de busca de próximos horários disponíveis

### Requirement: Seleção direta de data na Agenda via calendário interativo
A barra de navegação da Agenda SHALL transformar o indicador de período em um seletor clicável que abre um calendário interativo com navegação por mês/ano e atalhos rápidos (`Hoje`, `+7 dias`, `+30 dias`, `Próximo mês`) tanto no desktop quanto no mobile web.

#### Scenario: Saltar diretamente para uma data futura no desktop
- **WHEN** o usuário clica no seletor de período na Agenda desktop, navega para outro mês ou ano no calendário e seleciona uma data
- **THEN** o calendário fecha e a visão ativa é reposicionada imediatamente para o dia (em `Dia`), semana que contém a data (em `Semana`), mês (em `Mês`) ou início da janela de 30 dias (em `Lista`)

#### Scenario: Usar atalho de salto rápido de período
- **WHEN** o usuário abre o seletor de período e clica em `Hoje`, `+7 dias`, `+30 dias` ou `Próximo mês`
- **THEN** a data ativa da Agenda é atualizada imediatamente conforme o atalho selecionado

#### Scenario: Destaque da semana ativa no calendário
- **WHEN** o usuário abre o seletor de período estando na visão `Semana`
- **THEN** o calendário destaca visualmente todo o intervalo da semana atualmente exibida

#### Scenario: Paridade no mobile web
- **WHEN** o usuário acessa a Agenda pelo mobile web e toca no seletor de período
- **THEN** o calendário interativo e os atalhos de salto são exibidos em diálogo adaptado à tela menor, permitindo navegar diretamente para qualquer data
