# dashboard-monthly-summary-drilldown Specification

## Purpose

Define o detalhamento rápido (drill-down) das parcelas em aberto que compõem os cards **A Receber** e **A Pagar** do *Resumo do Mês Vigente* no Dashboard, garantindo reconciliação entre contagem e valor, visualização responsiva somente leitura e atalho contextual direto para a conta e parcela correspondentes.

## Requirements

### Requirement: Contagem reconciliada de parcelas em aberto no resumo mensal do Dashboard

O endpoint `GET /dashboard` SHALL expor, nos totais de `payableInstallments.totals` e `receivableInstallments.totals`, o campo `openCount` representando exclusivamente a quantidade de parcelas com status `PENDING` ou `PARTIAL` cujo vencimento (`dueDate`) esteja dentro do mês vigente, preservando o campo existente `count` para retrocompatibilidade.

#### Scenario: Mês vigente possui parcelas pagas e em aberto
- **WHEN** a organização possui 3 parcelas pagas (`PAID`), 2 pendentes (`PENDING`) e 1 parcial (`PARTIAL`) com vencimento no mês vigente
- **THEN** o resumo retorna `openCount` igual a `3`, compatível com o valor em aberto (`toPay` ou `toReceive`), enquanto `count` continua refletindo o total histórico do mês (`6`)

#### Scenario: Mês vigente sem parcelas em aberto
- **WHEN** todas as parcelas do mês vigente estão pagas ou não há parcelas cadastradas no mês
- **THEN** o resumo retorna `openCount` igual a `0` e o valor em aberto igual a `0`

### Requirement: Consulta sob demanda das parcelas em aberto do mês vigente

O backend SHALL disponibilizar o endpoint autenticado e somente leitura `GET /dashboard/monthly-installments` aceitando o parâmetro obrigatório `type` (`PAYABLE` ou `RECEIVABLE`). A resposta SHALL retornar exclusivamente as parcelas com status `PENDING` ou `PARTIAL` da organização autenticada (`organizationId`) com `dueDate` no mês vigente, ordenadas por vencimento crescente, contendo o total em aberto consolidado e os metadados de cada parcela (identificadores da parcela/conta/contraparte, vencimento, valores, categoria e tags).

#### Scenario: Listagem de parcelas a pagar em aberto do mês vigente
- **WHEN** um usuário autenticado consulta `GET /dashboard/monthly-installments?type=PAYABLE`
- **THEN** a API retorna apenas parcelas a pagar com status `PENDING` ou `PARTIAL` pertencentes à organização do usuário com vencimento no mês vigente, cuja soma de `pendingAmount` corresponde ao valor `toPay` do card **A Pagar** e cuja quantidade de itens corresponde a `openCount`

#### Scenario: Isolamento multi-tenant na consulta mensal
- **WHEN** um usuário autenticado na Organização A consulta `GET /dashboard/monthly-installments?type=RECEIVABLE`
- **THEN** nenhum registro pertencente à Organização B é retornado na resposta

#### Scenario: Parâmetro type inválido ou ausente
- **WHEN** um cliente consulta `GET /dashboard/monthly-installments` sem `type` ou com valor diferente de `PAYABLE` ou `RECEIVABLE`
- **THEN** a API responde com erro HTTP `400` e mensagem clara em português

### Requirement: Gatilho clicável específico na contagem dos cards A Receber e A Pagar

Na seção *Resumo do Mês Vigente* do Dashboard web, os cards **A Receber** e **A Pagar** SHALL exibir a contagem de parcelas em aberto em um controle de botão explícito e acessível (ex.: `1 parcela` ou `N parcelas`), sendo **apenas esse controle** o alvo de clique para abrir o painel de visualização rápida. Os cards **Recebido** e **Pago** SHALL permanecer não interativos, e cards sem interação SHALL NOT apresentar efeito visual de elevação ao passar o mouse.

#### Scenario: Acionamento do botão de contagem com parcelas em aberto
- **WHEN** o card **A Pagar** exibe `openCount` maior que zero e o usuário clica no botão da contagem (ou o aciona via teclado)
- **THEN** o painel de visualização rápida é aberto para o tipo `PAYABLE`, mantendo o texto do valor monetário selecionável sem disparar a abertura ao clicar no restante do card

#### Scenario: Card sem parcelas em aberto
- **WHEN** o card **A Receber** ou **A Pagar** possui `openCount` igual a `0`
- **THEN** o indicador de contagem é exibido em estado neutro/desabilitado (ex.: `Nenhuma parcela`) e não abre o painel ao ser clicado

### Requirement: Painel responsivo somente leitura de visualização rápida

Ao abrir o detalhamento a partir de **A Receber** ou **A Pagar**, a aplicação web SHALL exibir um painel lateral à direita no desktop e um bottom sheet no mobile, em modo somente leitura (sem ações de registro de pagamento ou recebimento). O painel SHALL apresentar cabeçalho reconciliado com total e contagem, busca rápida local, agrupamento em `Vencidas`, `Vence hoje` e `A vencer` com subtotais, resumo objetivo de cada parcela com atalho **`Ver conta`**, além de estados de carregamento por skeletons, erro com retry e lista vazia.

#### Scenario: Carregamento e exibição agrupada das parcelas no painel
- **WHEN** o usuário aciona a contagem do card **A Pagar**
- **THEN** o painel abre imediatamente exibindo skeletons enquanto carrega `GET /dashboard/monthly-installments?type=PAYABLE` sob demanda e, ao concluir, renderiza as parcelas agrupadas por urgência com subtotais e sem exibir ações de pagamento

#### Scenario: Filtragem rápida dentro do painel
- **WHEN** o usuário digita o nome de um fornecedor, categoria ou tag no campo de busca do painel
- **THEN** a lista exibida é filtrada instantaneamente no cliente e, caso nenhum item corresponda, exibe estado vazio com botão para limpar a busca

#### Scenario: Falha ao carregar os itens do mês
- **WHEN** a requisição `GET /dashboard/monthly-installments` falha
- **THEN** o painel exibe mensagem de erro em português e um botão `Tentar novamente` que refaz a consulta

### Requirement: Atalho contextual "Ver conta" a partir da visualização rápida

Ao acionar **`Ver conta`** em qualquer parcela listada no painel de visualização rápida, a aplicação web SHALL fechar o painel e navegar para `/payables` (quando `PAYABLE`) ou `/receivables` (quando `RECEIVABLE`) utilizando o mesmo contrato de parâmetros de URL da navegação de alertas de vencimento (`vendorId` ou `customerId`, `accountId` e `installmentId`), levando o usuário diretamente à conta expandida e à parcela destacada.

#### Scenario: Redirecionamento de uma parcela a pagar para a tela de Contas a Pagar
- **WHEN** o usuário clica em `Ver conta` em uma parcela listada no painel de **A Pagar**
- **THEN** o painel fecha e a aplicação navega para `/payables?vendorId=<counterpartyId>&accountId=<accountId>&installmentId=<installmentId>`

#### Scenario: Redirecionamento de uma parcela a receber para a tela de Contas a Receber
- **WHEN** o usuário clica em `Ver conta` em uma parcela listada no painel de **A Receber**
- **THEN** o painel fecha e a aplicação navega para `/receivables?customerId=<counterpartyId>&accountId=<accountId>&installmentId=<installmentId>`
