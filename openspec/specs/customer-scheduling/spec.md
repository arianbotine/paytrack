# customer-scheduling Specification

## Purpose

Fornece gestão operacional de agendamentos de clientes cadastrados em uma agenda única por organização, incluindo grade semanal de disponibilidade, bloqueios de não atendimento, cálculo de horários livres, encaixes explícitos, ciclo de vida completo e experiência web responsiva para desktop e mobile web.

## Requirements

### Requirement: Configuração de expediente semanal e duração padrão por organização
O sistema SHALL permitir que usuários `OWNER` e `ADMIN` configurem a grade semanal de atendimento da organização ativa com suporte a múltiplas faixas horárias por dia da semana, duração padrão de atendimento (em minutos) e fuso horário da organização (padrão `America/Sao_Paulo`).

#### Scenario: Configurar expediente com intervalo de almoço
- **WHEN** um `OWNER` ou `ADMIN` salva regras de segunda a sexta com faixas `08:00–12:00` e `14:00–18:00` e duração padrão de `60` minutos
- **THEN** a API persiste as faixas isoladas por `organizationId` e rejeita faixas inválidas (`startTime >= endTime` ou faixas sobrepostas no mesmo dia) com mensagem em português

#### Scenario: Papel sem permissão tenta alterar disponibilidade
- **WHEN** um usuário `ACCOUNTANT` ou `VIEWER` tenta atualizar a grade semanal ou criar bloqueios
- **THEN** a API rejeita a operação com status `403 Forbidden`

### Requirement: Bloqueios de não atendimento por horário, dia inteiro ou período
O sistema SHALL permitir que `OWNER` e `ADMIN` criem, listem e removam bloqueios de não atendimento cobrindo faixa horária específica, dia inteiro ou período contínuo de dias, com motivo opcional.

#### Scenario: Cadastrar bloqueio de feriado ou férias
- **WHEN** um `OWNER` ou `ADMIN` registra um bloqueio de dia inteiro ou período de datas com motivo (ex.: `"Feriado - Ano Novo"` ou `"Férias coletivas"`)
- **THEN** o bloqueio é persistido na organização ativa, exibido visualmente no calendário e descontado do cálculo de horários disponíveis

### Requirement: Cálculo de horários disponíveis e prevenção de conflitos com encaixe explícito
O sistema SHALL calcular horários disponíveis cruzando expediente semanal, bloqueios de não atendimento e agendamentos ativos (`SCHEDULED`, `CONFIRMED`, `COMPLETED`), impedindo sempre sobreposição entre dois agendamentos ativos e permitindo agendamento fora do expediente ou sobre bloqueio somente mediante confirmação explícita de encaixe (`allowOutsideAvailability = true`).

#### Scenario: Consultar horários livres para uma data
- **WHEN** um usuário autenticado consulta os horários disponíveis para uma data e duração informadas
- **THEN** o sistema retorna apenas os intervalos que cabem no expediente semanal configurado no fuso da organização, excluindo faixas cobertas por bloqueios e agendamentos ativos

#### Scenario: Impedir sobreposição entre dois agendamentos ativos
- **WHEN** um `OWNER` ou `ADMIN` tenta agendar ou remarcar um cliente em horário que se sobrepõe a outro agendamento ativo (`SCHEDULED`, `CONFIRMED` ou `COMPLETED`) da mesma organização
- **THEN** a API rejeita a operação com status `409 Conflict` e mensagem em português indicando o conflito de horário, mesmo que `allowOutsideAvailability` seja `true`

#### Scenario: Agendar encaixe fora do expediente ou sobre bloqueio
- **WHEN** um `OWNER` ou `ADMIN` tenta criar ou remarcar um agendamento fora do expediente semanal ou sobre um bloqueio sem `allowOutsideAvailability = true`
- **THEN** a API rejeita com erro claro indicando que o horário está fora da disponibilidade; ao reenviar com confirmação explícita de encaixe (`allowOutsideAvailability = true`), o agendamento é salvo marcado como encaixe (`isOverbook = true`)

### Requirement: Ciclo de vida de agendamentos vinculado a clientes cadastrados
O sistema SHALL gerenciar o ciclo de vida de agendamentos vinculados a clientes da organização ativa nos estados `SCHEDULED`, `CONFIRMED`, `COMPLETED`, `CANCELLED` (com motivo opcional e liberação imediata do horário) e `NO_SHOW` (permitido apenas quando `agora >= startsAt`). Ao remarcar a partir de `CANCELLED` ou `NO_SHOW`, o sistema SHALL preservar o registro original, manter o horário anterior livre e criar um novo agendamento independente.

#### Scenario: Cancelar agendamento libera o horário imediatamente
- **WHEN** um `OWNER` ou `ADMIN` cancela um agendamento informando ou omitindo o motivo
- **THEN** o status muda para `CANCELLED`, o timestamp e motivo de cancelamento são registrados, o registro permanece no histórico e o intervalo volta a aparecer como disponível para novos agendamentos

#### Scenario: Impedir marcar falta em agendamento futuro
- **WHEN** um `OWNER` ou `ADMIN` tenta atualizar o status de um agendamento cujo horário de início (`startsAt`) é posterior ao momento atual para `NO_SHOW`
- **THEN** a interface não oferece a ação `Faltou` para agendamentos futuros e a API rejeita a transição com `400 Bad Request` e mensagem clara em português orientando a utilizar o cancelamento

#### Scenario: Permitir marcar falta quando o horário de início já chegou
- **WHEN** um `OWNER` ou `ADMIN` marca `Faltou` (`NO_SHOW`) em um agendamento cujo `startsAt <= agora`
- **THEN** o status muda para `NO_SHOW`, o registro permanece no histórico e o horário fica liberado para novos agendamentos

#### Scenario: Remarcar a partir de agendamento cancelado ou com falta gera novo card
- **WHEN** um `OWNER` ou `ADMIN` aciona `"Remarcar em novo horário"` em um agendamento com status `CANCELLED` ou `NO_SHOW`
- **THEN** o formulário de criação abre pré-preenchido com o cliente, a duração e as observações do agendamento original; ao confirmar, um novo agendamento `SCHEDULED` é criado no novo horário enquanto o card original permanece intacto em seu horário de origem

#### Scenario: Isolamento multi-tenant do cliente no agendamento
- **WHEN** uma requisição tenta criar ou atualizar um agendamento referenciando um `customerId` inexistente ou pertencente a outra organização
- **THEN** a API rejeita a operação sem vazar dados de outros tenants

#### Scenario: Permissões de leitura para ACCOUNTANT e VIEWER
- **WHEN** um usuário com papel `ACCOUNTANT` ou `VIEWER` acessa a Agenda
- **THEN** pode visualizar calendário, detalhes de agendamentos e horários livres, sem exibir ações de criação/edição/cancelamento de agendamentos ou gestão de disponibilidade

### Requirement: Experiência de calendário web responsiva (Desktop e Mobile Web)
A aplicação web SHALL disponibilizar `/appointments` adaptado ao viewport (visão padrão semanal no desktop `>= 900px` com `Dia`, `Mês`, `Lista` e Drawer lateral; visão diária no mobile `< 900px` com fita de 7 dias, `Lista`, diálogos `fullScreen` e entrada no menu `Mais`). Os cards em `Semana`, `Dia` e `Lista` SHALL exibir barra lateral esquerda semântica por status, com estilo contido para inativos, mantendo slots sem agendamento ativo clicáveis para novos agendamentos.

#### Scenario: Operação no desktop com empty state orientado
- **WHEN** um `OWNER` acessa `/appointments` pela primeira vez sem expediente configurado
- **THEN** a tela apresenta um estado inicial claro convidando a configurar o horário de atendimento antes ou durante o primeiro agendamento, sem bloquear a compreensão da grade

#### Scenario: Acesso pelo navegador mobile sem overflow horizontal
- **WHEN** o usuário acessa `/appointments` em viewport mobile (`390x844` ou `360x800`)
- **THEN** a tela exibe a visão de Dia com fita de 7 dias, inputs com fonte mínima de `16px`, diálogos em modo `fullScreen` com rodapé fixo, sem overflow horizontal e preservando a barra de navegação inferior do `mobile-web-shell`

#### Scenario: Agendar novo atendimento em horário que contém card cancelado ou com falta
- **WHEN** um horário na visão `Semana` ou `Dia` contém apenas agendamentos `CANCELLED` ou `NO_SHOW` (nenhum agendamento ativo)
- **THEN** o usuário `OWNER` ou `ADMIN` consegue acionar a criação de um novo agendamento diretamente naquela célula/faixa, e o novo card ativo convive visualmente acima ou ao lado do registro inativo preservado

#### Scenario: Identificação rápida de status pela barra lateral esquerda do card
- **WHEN** o usuário visualiza agendamentos nas visões `Semana`, `Dia` ou `Lista` nos temas claro ou escuro
- **THEN** cada card apresenta uma barra lateral esquerda discreta na cor correspondente ao seu status, preservando legibilidade, contraste e destaque visual do item selecionado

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
