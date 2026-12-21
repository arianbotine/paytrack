# Payments Operational Ledger Specification

## Purpose

Define o contrato operacional da listagem de pagamentos e recebimentos (`GET /payments` e tela `/payments`), permitindo conferência diária de caixa realizado, busca rápida por comprovante ou contraparte, ordenação por data de pagamento ou criação, navegação direta para a conta de origem, edição e estorno contextuais seguros, alinhamento de permissões RBAC e acessibilidade WCAG 2.1 AA.

## ADDED Requirements

### Requirement: Consulta de extrato com busca textual, ordenação e resumo agregado
O endpoint `GET /payments` SHALL suportar busca textual (`search`), ordenação configurável (`sortBy` entre `paymentDate`, `createdAt` e `amount`; `sortOrder` entre `asc` e `desc`) e retornar, junto aos registros paginados e ao `total`, um objeto `summary` agregado sobre todo o recorte filtrado (`totalPayables`, `totalReceivables`, `netBalance`, `payableCount`, `receivableCount`), preservando precisão decimal (`Decimal(15,2)`) e isolamento estrito por `organizationId`.

#### Scenario: Busca textual combinada com filtros de tipo e entidade
- **WHEN** um usuário autenticado consulta `GET /payments` informando `search` (trecho de referência/comprovante, observação, nome do credor ou nome do devedor) em conjunto com filtros como `type`, `vendorId`, `customerId`, `paymentMethod` ou intervalo de datas
- **THEN** a API aplica todos os critérios em conjunto (sem que um sobrescreva outro), restritos à organização autenticada, e retorna apenas movimentações correspondentes

#### Scenario: Ordenação por lançados recentemente
- **WHEN** o usuário seleciona ordenação por `sortBy=createdAt` e `sortOrder=desc`
- **THEN** a listagem retorna os registros ordenados da criação mais recente para a mais antiga, permitindo localizar imediatamente uma baixa lançada por engano mesmo quando registrada com data de pagamento retroativa

#### Scenario: Resumo agregado do recorte filtrado
- **WHEN** `GET /payments` retorna resultados para qualquer conjunto de filtros (incluindo paginação com `skip` e `take`)
- **THEN** o campo `summary` reflete os totais consolidados de todas as movimentações que satisfazem os filtros na organização ativa (não apenas os itens da página atual), com `netBalance` igual a `totalReceivables - totalPayables`

#### Scenario: Contexto da conta nas alocações retornadas
- **WHEN** `GET /payments` retorna movimentações com alocações em contas a pagar ou a receber
- **THEN** cada alocação inclui o identificador da contraparte (`vendor.id` ou `customer.id`), o identificador da conta (`payable.id` ou `receivable.id`), o identificador da parcela, além de categoria e observação da conta quando existentes

### Requirement: Faixa de resumo, atualização explícita e exportação do extrato
A tela `/payments` SHALL exibir uma faixa compacta de resumo do recorte filtrado (Total Pago, Total Recebido, Saldo Líquido e contagem `"Mostrando X de Y"`), oferecer botão explícito de atualização sem polling automático em segundo plano e permitir exportar o recorte filtrado em CSV.

#### Scenario: Visualização dos totais do recorte
- **WHEN** o usuário acessa `/payments` ou altera qualquer filtro
- **THEN** a faixa de resumo exibe os valores monetários formatados em Real brasileiro (`BRL`) com alinhamento numérico tabular (`tabular-nums`) e o total de movimentações encontradas

#### Scenario: Atualização controlada pelo usuário sem descarte imediato de cache
- **WHEN** o usuário alterna de aba ou retorna à tela `/payments` dentro da janela de cache recente
- **THEN** a interface preserva os dados sem recarregar automaticamente a cada 30 segundos e permite atualização sob demanda por meio de ação explícita

#### Scenario: Exportação CSV do recorte filtrado
- **WHEN** o usuário aciona "Exportar CSV" na tela `/payments` com ou sem filtros aplicados
- **THEN** o sistema gera e baixa um arquivo CSV contendo as movimentações correspondentes aos filtros ativos (data/hora, tipo, contraparte, parcela, forma de pagamento, valor, referência e observações)

### Requirement: Leitura financeira precisa e navegação contextual para a conta de origem
A listagem de movimentações (desktop e mobile) SHALL apresentar data e hora exatas como dado primário, valores monetários com dígitos tabulares, referência/comprovante visível com ação rápida de cópia, representação segura para alocações múltiplas ou ausentes e navegação direta `"Ver conta"` para `/payables` ou `/receivables`.

#### Scenario: Exibição de data exata e valores tabulares na tabela desktop
- **WHEN** o usuário visualiza movimentações na tabela desktop de `/payments`
- **THEN** cada linha exibe data e hora exatas (`dd/MM/yyyy HH:mm`) diretamente na célula (com tempo relativo opcional como informação secundária) e valores alinhados com `tabular-nums`

#### Scenario: Navegação "Ver conta" a partir de uma movimentação
- **WHEN** o usuário aciona `"Ver conta"` em uma linha, cartão mobile ou item de alocação expandida
- **THEN** a aplicação navega para `/payables` (quando pagamento) ou `/receivables` (quando recebimento) com os parâmetros de URL de foco (`vendorId` ou `customerId`, `accountId` e `installmentId`), expandindo e destacando a conta e parcela correspondentes

#### Scenario: Cópia rápida de comprovante/referência
- **WHEN** uma movimentação possui `reference` preenchida e o usuário aciona o controle de cópia
- **THEN** o texto da referência é copiado para a área de transferência e um feedback de confirmação é exibido

#### Scenario: Representação segura de alocações múltiplas e lista vazia de alocações
- **WHEN** uma movimentação possui múltiplas alocações ou nenhuma alocação associada
- **THEN** para múltiplas alocações a linha exibe resumo indicando a quantidade de parcelas/contas alocadas (com detalhes na expansão), e para lista vazia exibe estado neutro `"Sem alocação"` sem classificá-la erroneamente como recebimento positivo

### Requirement: Estorno contextual seguro e edição informativa
A exclusão (estorno) de uma movimentação SHALL exigir confirmação em um diálogo contextual que identifique o lançamento, e a edição SHALL exibir o contexto financeiro imutável da movimentação.

#### Scenario: Confirmação contextual de estorno/exclusão
- **WHEN** um usuário autorizado aciona excluir/estornar uma movimentação
- **THEN** o diálogo apresenta título coerente com o tipo (Pagamento ou Recebimento), exibe contraparte, valor, data/hora, forma de pagamento, referência (se houver) e a lista de parcelas cujo saldo será restaurado (com destaque adicional quando houver múltiplas alocações), impedindo o fechamento do diálogo enquanto a exclusão estiver em andamento

#### Scenario: Atalho pós-estorno para a conta de origem
- **WHEN** o estorno de uma movimentação é concluído com sucesso e há conta vinculada
- **THEN** a confirmação oferece ação direta para abrir a conta correspondente em `/payables` ou `/receivables` para eventual novo lançamento

#### Scenario: Contexto financeiro no diálogo de edição
- **WHEN** o usuário abre o diálogo de edição de uma movimentação
- **THEN** o modal exibe título dinâmico (Editar Pagamento ou Editar Recebimento), mostra valor e parcela(s) vinculada(s) em modo leitura com aviso conciso de que alterações de valor exigem estorno e nova baixa, e conclui a transição de fechamento antes de limpar o estado selecionado

### Requirement: Alinhamento de permissões RBAC e resiliência de estados
A interface de `/payments` SHALL refletir as permissões do papel do usuário na organização ativa, propagar mensagens de erro reais da API e diferenciar claramente erro de carregamento, estado vazio filtrado e estado vazio inicial.

#### Scenario: Visibilidade de ações conforme papel (RBAC)
- **WHEN** um usuário acessa `/payments` com papel `VIEWER`, `ACCOUNTANT`, `ADMIN` ou `OWNER`
- **THEN** `VIEWER` não visualiza ações de edição ou exclusão; `ACCOUNTANT` visualiza edição mas não visualiza exclusão (ou vê bloqueio explicativo); e apenas `OWNER` e `ADMIN` podem acionar exclusão

#### Scenario: Tratamento explícito de erro ao carregar movimentações
- **WHEN** a consulta `GET /payments` falha por erro de rede ou servidor
- **THEN** a interface exibe um estado de erro em português com ação `"Recarregar"`, sem mascarar a falha como `"Nenhum pagamento"`

#### Scenario: Propagação de mensagens de erro em edição e exclusão
- **WHEN** uma requisição `PATCH /payments/:id` ou `DELETE /payments/:id` retorna erro com mensagem da API
- **THEN** a notificação exibe a mensagem retornada pelo backend em português em vez de uma mensagem genérica fixa

#### Scenario: Distinção entre estado vazio filtrado e histórico sem movimentações
- **WHEN** a listagem retorna zero itens com filtros ativos versus sem filtros ativos
- **THEN** com filtros ativos exibe mensagem informando ausência de resultados para os critérios e botão `"Limpar filtros"`; sem filtros ativos explica que baixas registradas aparecem ali e oferece atalhos para Contas a Pagar e Contas a Receber

### Requirement: Consistência visual e acessibilidade WCAG 2.1 AA
A tela `/payments` SHALL manter vocabulário e iconografia consistentes com o restante do módulo financeiro e garantir operação completa por teclado e leitores de tela.

#### Scenario: Operação por teclado e leitores de tela na tabela desktop
- **WHEN** um usuário navega pela tabela usando apenas teclado ou leitor de tela
- **THEN** o botão de expandir alocações possui `aria-label` e `aria-expanded`, detalhes de referência/observações são acessíveis via foco de teclado (não dependentes apenas de hover), e os botões de Editar, Excluir e Ver conta possuem `aria-label` contextualizado com contraparte e valor

#### Scenario: Consistência de ícones entre Pagamentos e Relatórios
- **WHEN** o usuário alterna entre `/payments` e `/reports/payments`
- **THEN** pagamentos (saídas) e recebimentos (entradas) utilizam o mesmo mapeamento de ícones e cores semânticas em ambas as telas

#### Scenario: Ergonomia de toque no mobile
- **WHEN** o usuário opera `/payments` em viewport mobile
- **THEN** os controles interativos nos cartões (incluindo expansão de alocações e ações) mantêm alvo mínimo de toque de 44×44px e não dependem de animações escalonadas por índice que atrasem a rolagem infinita
