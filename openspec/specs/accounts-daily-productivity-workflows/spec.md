# Accounts Daily Productivity Workflows Specification

## Purpose

Define os fluxos de produtividade diária nas telas web de Contas a Pagar e Contas a Receber: baixa em 1 clique na linha pai no desktop com menu overflow, baixa em lote via `POST /payments`, duplicação rápida de conta e cadastro inline de Fornecedor/Cliente.

## Requirements

### Requirement: Baixa em 1 clique na linha pai no desktop e menu overflow de ações
A tabela desktop de Contas a Pagar e Contas a Receber SHALL oferecer uma ação primária direta de pagamento/recebimento na linha pai para qualquer conta com parcela em aberto (incluindo contas parceladas) e agrupar ações secundárias em um menu overflow, respeitando RBAC.

#### Scenario: Baixa rápida da próxima parcela aberta em conta parcelada no desktop
- **WHEN** um usuário com permissão de baixa visualiza uma conta parcelada com parcelas em aberto na tabela desktop
- **THEN** o botão primário de pagamento/recebimento está habilitado na linha pai com tooltip identificando a próxima parcela aberta e seu vencimento, e ao clicar abre `QuickPaymentDialog` já preenchido para essa parcela

#### Scenario: Agrupamento de ações secundárias no menu overflow
- **WHEN** o usuário aciona o botão de menu (`⋯`) na linha da conta na tabela desktop
- **THEN** um menu acessível por teclado exibe as ações permitidas pelo papel do usuário (Editar, Histórico, Adicionar Parcelas, Duplicar e Excluir) com separação visual antes da ação destrutiva

### Requirement: Baixa em lote de múltiplas contas ou parcelas em aberto
As telas web de Contas a Pagar e Contas a Receber SHALL permitir selecionar múltiplas contas/parcelas em aberto na tabela desktop e quitá-las em uma única operação de pagamento/recebimento via `POST /payments`, respeitando RBAC.

#### Scenario: Seleção múltipla exibe barra flutuante com total em tempo real
- **WHEN** um usuário com permissão de baixa marca checkboxes de uma ou mais contas/parcelas em aberto na tabela desktop
- **THEN** uma barra flutuante inferior exibe a quantidade selecionada, a soma exata dos saldos pendentes em BRL com dígitos tabulares, o botão `"Limpar seleção"` e o botão de registrar pagamento/recebimento em lote

#### Scenario: Confirmação e envio de baixa em lote
- **WHEN** o usuário abre e confirma o diálogo de baixa em lote informando data/hora, forma de pagamento/recebimento e dados opcionais
- **THEN** a barra flutuante de seleção fica oculta enquanto o diálogo estiver aberto (sem sobrepor os botões do modal), e ao confirmar o frontend envia uma única requisição idempotente `POST /payments` contendo todas as alocações selecionadas, fecha o diálogo, limpa a seleção, atualiza a listagem e exibe confirmação de sucesso

#### Scenario: Limpeza automática de seleção ao trocar contexto
- **WHEN** o usuário limpa a seleção, altera filtros, busca, ordenação ou troca de organização ativa enquanto possui itens selecionados (inclusive com o diálogo de baixa em lote aberto)
- **THEN** a seleção em lote é limpa e o diálogo de baixa em lote é fechado automaticamente para evitar baixas fora do recorte visível ou exibição de modal vazio

### Requirement: Duplicação rápida de conta para lançamentos recorrentes
As telas web de Contas a Pagar e Contas a Receber SHALL oferecer a ação `"Duplicar"` para usuários com permissão de criação, abrindo o formulário de nova conta pré-preenchido com os dados da conta de origem e vencimento avançado em um mês.

#### Scenario: Duplicar conta existente
- **WHEN** um usuário autorizado seleciona `"Duplicar"` no menu de uma conta
- **THEN** `AccountFormDialog` abre em modo de criação preenchido com o mesmo fornecedor/cliente, categoria, tags, valor, quantidade de parcelas e observações, com o primeiro vencimento avançado em `+1 mês` (ajustando dias 29–31 ao último dia do mês destino quando necessário), criando um novo registro ao salvar sem alterar a conta original

### Requirement: Cadastro rápido de Fornecedor ou Cliente no formulário de conta
O `AccountFormDialog` SHALL permitir cadastrar um novo Fornecedor (em Contas a Pagar) ou Cliente (em Contas a Receber) sem abandonar o formulário, selecionando-o automaticamente após a criação.

#### Scenario: Criação inline de Fornecedor ou Cliente durante o lançamento
- **WHEN** um usuário com permissão de criação aciona o botão de cadastro rápido ao lado do campo Fornecedor/Cliente no `AccountFormDialog` e conclui o cadastro
- **THEN** o novo registro é criado via API de `vendors` ou `customers`, a lista de opções é atualizada e o novo Fornecedor/Cliente fica selecionado automaticamente no formulário sem perder os demais campos preenchidos
