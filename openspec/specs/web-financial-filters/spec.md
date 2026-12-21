# Web Financial Filters Specification

## Purpose

Define o contrato de comportamento, visibilidade de estado, modos de aplicação, sincronização de URL e acessibilidade dos filtros nas telas financeiras da aplicação web (Contas a Pagar, Contas a Receber, Pagamentos e Relatórios), mantendo componentes visuais consistentes enquanto cada tela compõe apenas seus filtros específicos.

## Requirements

### Requirement: Visibilidade permanente de filtros ativos
O painel de filtros das telas financeiras web SHALL exibir um resumo dos filtros atualmente aplicados sempre visível ao usuário, mesmo quando o painel estiver recolhido, apresentando os rótulos reais dos valores selecionados (em vez de apenas contadores genéricos) e permitindo remover cada filtro individualmente ou limpar todos em um clique.

#### Scenario: Painel recolhido com filtros aplicados
- **WHEN** o usuário aplica um ou mais filtros e recolhe o painel de filtros em Contas a Pagar, Contas a Receber, Pagamentos ou Relatórios
- **THEN** o cabeçalho ou barra de resumo permanece visível exibindo chips identificando cada filtro aplicado por seu rótulo (por exemplo, nome do credor, categoria, tag, status ou período) e a ação de limpar todos os filtros

#### Scenario: Remoção individual de um filtro aplicado via chip
- **WHEN** o usuário aciona o botão de remoção (`X`) em um chip de filtro aplicado na barra de resumo (com o painel aberto ou recolhido)
- **THEN** o critério correspondente é removido e a listagem ou relatório é atualizado imediatamente sem exigir um clique adicional em aplicar

#### Scenario: Nenhum filtro ativo
- **WHEN** nenhum filtro opcional está aplicado em uma listagem
- **THEN** a barra de chips de filtros ativos e o botão de limpar tudo não são exibidos, mantendo a interface compacta

### Requirement: Modos de aplicação diferenciados por superfície
O sistema SHALL aplicar alterações de filtro imediatamente nas telas de listagem operacional (Contas a Pagar, Contas a Receber e Pagamentos) e em lote mediante confirmação explícita nos Relatórios, evitando requisições intermediárias durante a composição de múltiplos critérios analíticos.

#### Scenario: Alteração de filtro em listagem operacional
- **WHEN** o usuário seleciona ou altera qualquer filtro em Contas a Pagar, Contas a Receber ou Pagamentos
- **THEN** a consulta da listagem é atualizada imediatamente refletindo o novo critério

#### Scenario: Composição de filtros em lote nos Relatórios
- **WHEN** o usuário altera um ou mais critérios de filtro em um relatório (como período, agrupamento, categorias, tags, fornecedores ou clientes)
- **THEN** o relatório permanece exibindo os dados aplicados anteriormente até o usuário acionar "Aplicar Filtros", indicando visualmente quantas alterações estão pendentes e oferecendo a opção "Descartar"

#### Scenario: Descarte de alterações pendentes nos Relatórios
- **WHEN** o usuário possui alterações não aplicadas em um relatório e aciona "Descartar"
- **THEN** os campos voltam exatamente ao conjunto de filtros atualmente aplicado sem disparar nova consulta

#### Scenario: Relatório de Itens por Tag ou Categoria sem critério obrigatório
- **WHEN** nenhuma tag e nenhuma categoria estão selecionadas no relatório de Itens por Tag/Categoria
- **THEN** a ação de aplicar filtros permanece desabilitada até que ao menos uma tag ou categoria seja selecionada

### Requirement: Acesso direto a filtros frequentes e redução de profundidade
As telas financeiras SHALL eliminar níveis extras de aninhamento nos filtros existentes e manter atalhos frequentes acessíveis com no máximo um clique ou diretamente no primeiro nível do painel expandido; nas telas operacionais (`/payables`, `/receivables` e `/payments`), os controles mais frequentes SHALL permanecer sempre visíveis na área principal do painel de filtros (`primaryContent`), deixando os filtros secundários na área expansível.

#### Scenario: Acesso a tags de parcelas em Contas a Pagar e Contas a Receber
- **WHEN** o usuário abre o painel de filtros em Contas a Pagar ou Contas a Receber
- **THEN** o filtro "Tags de Parcelas" está visível diretamente no painel junto aos demais filtros secundários, sem exigir a abertura de um accordion adicional

#### Scenario: Filtro de contas vencidas em Contas a Pagar e Contas a Receber
- **WHEN** o usuário visualiza a barra de filtros de Contas a Pagar ou Contas a Receber (mesmo com o painel recolhido)
- **THEN** o controle de "Vencidas" é apresentado de forma compacta em `primaryContent` sem ocupar um bloco de alerta de largura inteira quando inativo, calcula a data limite usando a data local do usuário (sem deslocamento de fuso UTC) e limpa `nextDueMonth` ao ser ativado

#### Scenario: Controles frequentes e atalhos rápidos de vencimento sempre visíveis em Contas a Pagar e Contas a Receber
- **WHEN** o usuário acessa `/payables` ou `/receivables` com o painel de filtros recolhido
- **THEN** o campo de busca textual, o seletor de Tags, os chips de Status e os atalhos rápidos de vencimento ("Vencidas", "Hoje", "7 dias", "Este mês") estão imediatamente visíveis e operáveis em `primaryContent`, calculando datas a partir da data local do usuário sem deslocamento UTC e limpando `nextDueMonth` quando um preset de intervalo é ativado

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
As telas de Contas a Pagar, Contas a Receber e Pagamentos SHALL sincronizar os filtros aplicados com os parâmetros de consulta da URL, preservando o estado em recarregamentos e compatibilidade com links diretos existentes, incluindo busca (`search`), presets de vencimento e ordenação (`sortBy`, `sortOrder`).

#### Scenario: Recarregamento da página com filtros ativos
- **WHEN** o usuário aplica filtros (incluindo busca textual, período/preset de vencimento ou ordenação) em Contas a Pagar, Contas a Receber ou Pagamentos e recarrega a página
- **THEN** os filtros, a busca e a ordenação ativos são restaurados a partir da URL e a listagem carrega já filtrada e ordenada

#### Scenario: Navegação por deep-link de notificações ou outra tela
- **WHEN** o usuário chega em Contas a Pagar ou Contas a Receber por um link com parâmetros de foco (`vendorId`, `customerId`, `accountId` ou `installmentId`)
- **THEN** os parâmetros de foco e filtro da entidade continuam funcionando corretamente sem conflito com a sincronização de URL

### Requirement: Acessibilidade e ergonomia operacional (WCAG 2.1 AA)
Os painéis de filtro SHALL ser totalmente operáveis por teclado e leitores de tela, mantendo feedback visual contido e adequado a interfaces operacionais.

#### Scenario: Operação do cabeçalho expansível por teclado
- **WHEN** o usuário navega com `Tab` até o cabeçalho do painel de filtros e pressiona `Enter` ou `Space`
- **THEN** o painel alterna entre expandido e recolhido atualizando corretamente `aria-expanded` e `aria-controls`

#### Scenario: Fechamento rápido por teclado
- **WHEN** o foco está dentro de um painel de filtros expandido (sem um menu suspenso aberto) e o usuário pressiona `Escape`
- **THEN** o painel é recolhido mantendo os filtros atuais intactos

#### Scenario: Ausência de ruído visual em superfície operacional
- **WHEN** o usuário passa o cursor sobre chips de filtro ou possui alterações pendentes em relatórios
- **THEN** os elementos comunicam estado com contraste e bordas/cores semânticas sem animações contínuas (como pulsação infinita) ou ampliações de escala desnecessárias
