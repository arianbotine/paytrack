# Spec Delta

## MODIFIED Requirements

### Requirement: Acesso direto a filtros frequentes e redução de profundidade
As telas financeiras SHALL eliminar níveis extras de aninhamento nos filtros existentes e manter atalhos frequentes acessíveis com no máximo um clique ou diretamente no primeiro nível do painel expandido; na tela de Pagamentos (`/payments`), busca textual, seletor de tipo, atalhos rápidos de período e ordenação SHALL permanecer sempre visíveis na área principal do painel de filtros (`primaryContent`), deixando os filtros secundários na área expansível.

#### Scenario: Acesso a tags de parcelas em Contas a Pagar e Contas a Receber
- **WHEN** o usuário abre o painel de filtros em Contas a Pagar ou Contas a Receber
- **THEN** o filtro "Tags de Parcelas" está visível diretamente no painel junto aos demais filtros, sem exigir a abertura de um accordion secundário

#### Scenario: Filtro de contas vencidas em Contas a Pagar e Contas a Receber
- **WHEN** o usuário visualiza a barra de filtros de Contas a Pagar ou Contas a Receber
- **THEN** o controle de "Apenas vencidas" é apresentado de forma compacta sem ocupar um bloco de alerta de largura inteira quando inativo, e calcula a data limite usando a data local do usuário (sem deslocamento de fuso UTC)

#### Scenario: Atalhos de período nos Relatórios
- **WHEN** o usuário acessa o Relatório de Pagamentos Realizados ou o Relatório de Contas Pendentes
- **THEN** os atalhos de período rápido estão disponíveis diretamente na área principal de período (sem precisar expandir uma seção oculta para encontrá-los) e atualizam os campos de data início e fim de forma consistente

#### Scenario: Controles frequentes sempre visíveis em Pagamentos
- **WHEN** o usuário acessa `/payments` com o painel de filtros recolhido
- **THEN** o campo de busca textual, o seletor de tipo ("Todos", "Pagamentos", "Recebimentos"), os atalhos rápidos de período ("Hoje", "7 dias", "Este mês", "Mês passado", "Todo o período") e o seletor de ordenação estão imediatamente visíveis e operáveis sem precisar expandir o painel

### Requirement: Consistência de controles de entrada e correção de estados
Os filtros existentes SHALL usar controles padronizados para o mesmo tipo de dado em todas as telas, evitando sobrecarga cognitiva em seleções com muitas opções e preservando os critérios específicos de cada domínio.

#### Scenario: Seleção de tipo em Pagamentos
- **WHEN** o usuário interage com o seletor de tipo ("Todos", "Pagamentos", "Recebimentos") na tela de Pagamentos, inclusive clicando novamente na opção já selecionada ou limpando todos os filtros
- **THEN** o estado "Todos" permanece visualmente selecionado quando nenhum tipo específico está ativo, sem ficar sem seleção

#### Scenario: Seleção compacta de forma de pagamento em Pagamentos
- **WHEN** o usuário expande os filtros avançados em `/payments` para filtrar por forma de pagamento
- **THEN** a seleção utiliza um controle multi-select compacto com busca/checkboxes (em vez de listar todos os métodos simultaneamente como parede de chips) e reflete cada método escolhido na barra de chips ativos

#### Scenario: Seleção de datas em Pagamentos e Relatórios
- **WHEN** o usuário seleciona intervalos de data em Pagamentos ou nos Relatórios com período
- **THEN** os campos utilizam o mesmo padrão de seletor de data localizado em português (`pt-BR`) e validam intervalos inválidos (data inicial maior que data final) com mensagem clara em português

#### Scenario: Preservação de escopo de filtros por tela
- **WHEN** o usuário navega entre Contas a Pagar, Contas a Receber, Pagamentos e cada um dos quatro Relatórios
- **THEN** cada tela expõe exatamente o conjunto de critérios suportados pelo seu domínio, compartilhando a mesma aparência, espaçamento e mecânica de interação

### Requirement: Persistência de filtros na URL das listagens operacionais
As telas de Contas a Pagar, Contas a Receber e Pagamentos SHALL sincronizar os filtros aplicados com os parâmetros de consulta da URL, preservando o estado em recarregamentos e compatibilidade com links diretos existentes, incluindo busca (`search`) e ordenação (`sortBy`, `sortOrder`) em Pagamentos.

#### Scenario: Recarregamento da página com filtros ativos
- **WHEN** o usuário aplica filtros (incluindo busca textual, período ou ordenação em Pagamentos) em Contas a Pagar, Contas a Receber ou Pagamentos e recarrega a página
- **THEN** os filtros e a ordenação ativos são restaurados a partir da URL e a listagem carrega já filtrada e ordenada

#### Scenario: Navegação por deep-link de notificações ou outra tela
- **WHEN** o usuário chega em Contas a Pagar ou Contas a Receber por um link com parâmetros de foco (`vendorId`, `customerId`, `accountId` ou `installmentId`)
- **THEN** os parâmetros de foco e filtro da entidade continuam funcionando corretamente sem conflito com a sincronização de URL
