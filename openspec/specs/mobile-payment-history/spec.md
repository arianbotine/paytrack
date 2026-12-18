# mobile-payment-history Specification

## Purpose

Define o comportamento mobile web da visualização e gestão do histórico de pagamentos e recebimentos, tanto na tela global `/payments` quanto no diálogo de histórico de uma conta específica, eliminando tabelas horizontais espremidas, informações presas em hover e duplicações visuais.

## Requirements

### Requirement: Listagem global de pagamentos em cards mobile

Em viewports mobile (largura inferior a 900px), a tela `/payments` SHALL renderizar os registros em cards verticais responsivos em vez de tabela desktop de 7 colunas, exibindo entidade, tipo, parcela(s), valor com sinal e cor semântica, método, data exata e relativa, referência e observações inline, com ações de editar e excluir em menu overflow de área tátil mínima de `44px`.

#### Scenario: Visualização de pagamento com referência e observações no mobile
- **WHEN** o usuário acessa `/payments` em viewport mobile e visualiza um registro que possui referência e/ou observações
- **THEN** a referência, as observações e a data exata são exibidas diretamente no card sem exigir hover ou scroll horizontal

#### Scenario: Edição e exclusão segura de um pagamento no mobile
- **WHEN** o usuário deseja editar ou excluir um pagamento na lista mobile de `/payments`
- **THEN** as ações estão agrupadas em um botão de menu overflow (`>= 44x44px`) com itens de menu rotulados (`>= 44px` de altura), evitando toque acidental em excluir

#### Scenario: Edição de pagamento em tela cheia no mobile
- **WHEN** o usuário seleciona editar um pagamento em viewport mobile
- **THEN** o diálogo de edição abre em modo `fullScreen` com cabeçalho fixo (incluindo botão fechar) e rodapé de ações fixo

#### Scenario: Filtros de tipo sem quebra horizontal em telas estreitas
- **WHEN** o usuário abre o painel de filtros em `/payments` em uma viewport de `360px`
- **THEN** o seletor de tipo (`Todos`, `Pagamentos`, `Recebimentos`) ajusta-se à largura disponível sem transbordar horizontalmente

### Requirement: Histórico por conta sem duplicação e sem dependências de hover

O diálogo de histórico de pagamentos/recebimentos de uma conta SHALL exibir um único resumo consolidado (status, barra de progresso, total, pago/recebido e pendente) que se adapta a telas de `360px` sem overflow horizontal, seguido diretamente pela lista cronológica de registros (sem `Accordion` colapsável redundante), exibindo data exata e referência inline e oferecendo ação direta para registrar novo pagamento quando houver saldo em aberto.

#### Scenario: Abertura do histórico de uma conta parcialmente paga no mobile
- **WHEN** o usuário abre o histórico de uma conta com pagamentos registrados em viewport mobile de `360px`
- **THEN** o resumo financeiro aparece uma única vez sem estourar a largura da tela, os registros aparecem imediatamente visíveis com data exata, método, valor, saldo acumulado, parcela e referência (quando houver), sem depender de tooltips hover

#### Scenario: Registro de novo pagamento a partir do histórico no mobile
- **WHEN** o usuário visualiza o histórico de uma conta que ainda possui saldo pendente
- **THEN** uma ação visível permite iniciar o registro de pagamento/recebimento diretamente a partir do diálogo de histórico

### Requirement: Cobertura E2E Playwright da listagem /payments e do histórico por conta no mobile

A suíte Playwright existente no projeto `mocked` (`frontend/e2e/specs/mocked/`) SHALL conter cenários automatizados em viewport mobile (`390x844` e `360x800`) validando `MobilePaymentCard`, `PaymentFilters`, `EditPaymentDialog` e `PaymentHistoryDialog`.

#### Scenario: Validação E2E de cards mobile, filtros e edição em /payments
- **WHEN** o teste Playwright acessa `/payments` em viewport `360x800` com pagamentos simples (com referência e observações) e com múltiplas alocações
- **THEN** a tabela desktop não é renderizada, os cards exibem entidade, valor com sinal, data exata, referência e observações inline, as múltiplas alocações expandem sob demanda, o `ToggleButtonGroup` de filtros não gera overflow horizontal e o menu overflow (`Mais ações`, `>= 44x44px`) abre o `EditPaymentDialog` em modo `fullScreen`

#### Scenario: Validação E2E do histórico por conta e atalho de novo pagamento
- **WHEN** o teste Playwright abre o `PaymentHistoryDialog` de uma conta parcialmente paga em viewport `360x800`
- **THEN** o resumo financeiro aparece uma única vez sem `Accordion` colapsável redundante e sem overflow horizontal, os registros mostram data exata e `reference` inline, e clicar em `"Adicionar Pagamento"` fecha o histórico e abre o `QuickPaymentDialog` para a parcela em aberto
