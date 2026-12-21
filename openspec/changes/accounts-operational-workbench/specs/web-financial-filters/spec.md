# Spec Delta

## MODIFIED Requirements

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

### Requirement: Persistência de filtros na URL das listagens operacionais
As telas de Contas a Pagar, Contas a Receber e Pagamentos SHALL sincronizar os filtros aplicados com os parâmetros de consulta da URL, preservando o estado em recarregamentos e compatibilidade com links diretos existentes, incluindo busca (`search`), presets de vencimento e ordenação (`sortBy`, `sortOrder`).

#### Scenario: Recarregamento da página com filtros ativos
- **WHEN** o usuário aplica filtros (incluindo busca textual, período/preset de vencimento ou ordenação) em Contas a Pagar, Contas a Receber ou Pagamentos e recarrega a página
- **THEN** os filtros, a busca e a ordenação ativos são restaurados a partir da URL e a listagem carrega já filtrada e ordenada

#### Scenario: Navegação por deep-link de notificações ou outra tela
- **WHEN** o usuário chega em Contas a Pagar ou Contas a Receber por um link com parâmetros de foco (`vendorId`, `customerId`, `accountId` ou `installmentId`)
- **THEN** os parâmetros de foco e filtro da entidade continuam funcionando corretamente sem conflito com a sincronização de URL
