# frontend-e2e-coverage Specification

## Purpose

Define a cobertura funcional mínima esperada da suíte E2E do frontend nos fluxos críticos de negócio executados em modo `full-stack` e nos fluxos de resiliência de interface e módulos secundários executados inicialmente em modo `mocked`.

## ADDED Requirements

### Requirement: Cobertura full-stack de autenticação e isolamento multi-tenant
A suíte `full-stack` SHALL validar o ciclo completo de autenticação, proteção de rotas privadas, troca de organização e limpeza de cache entre tenants.

#### Scenario: Login, proteção de rota e logout
- **WHEN** um usuário não autenticado tenta acessar `/dashboard`
- **THEN** é redirecionado para `/login`; após autenticar com credenciais válidas, acessa `/dashboard` e, ao realizar logout, perde o acesso às rotas protegidas

#### Scenario: Troca de organização sem vazamento de dados
- **WHEN** um usuário vinculado a duas organizações distintas visualiza registros financeiros na Organização A e troca para a Organização B
- **THEN** a interface limpa os caches anteriores e exibe exclusivamente os registros pertencentes à Organização B

### Requirement: Cobertura full-stack de cadastros base
A suíte `full-stack` SHALL validar a criação e listagem dos cadastros operacionais que alimentam os lançamentos financeiros (fornecedores, clientes e categorias).

#### Scenario: Criação e exibição de fornecedor, cliente e categoria
- **WHEN** o usuário autenticado cria um fornecedor, um cliente e uma categoria pelos respectivos formulários
- **THEN** cada registro é persistido via API real e aparece listado corretamente na respectiva tela

### Requirement: Cobertura full-stack de contas a pagar e contas a receber
A suíte `full-stack` SHALL validar a criação, listagem com filtros, edição e remoção/cancelamento de contas a pagar e contas a receber, incluindo cenários à vista e parcelados com validação de valores monetários e datas.

#### Scenario: Ciclo de vida de conta a pagar parcelada
- **WHEN** o usuário cria uma conta a pagar parcelada vinculada a um fornecedor e categoria reais, aplica filtros na listagem e edita seus dados
- **THEN** as parcelas e valores monetários são persistidos e exibidos com precisão e a atualização reflete imediatamente na listagem

#### Scenario: Ciclo de vida de conta a receber
- **WHEN** o usuário cria uma conta a receber vinculada a um cliente real, filtra a listagem e atualiza o lançamento
- **THEN** o recebível é persistido e exibido corretamente com status e valores esperados

### Requirement: Cobertura full-stack de pagamentos e estorno
A suíte `full-stack` SHALL validar o registro de baixa total e parcial de parcelas e o estorno de pagamentos, garantindo consistência de saldo e status nas telas financeiras.

#### Scenario: Baixa parcial e quitação de parcela
- **WHEN** o usuário registra um pagamento parcial em uma conta a pagar ou receber e, em seguida, quita o saldo restante
- **THEN** o status da conta evolui de pendente para parcialmente pago e posteriormente para pago, com saldos atualizados corretamente na interface

#### Scenario: Estorno de pagamento
- **WHEN** o usuário estorna um pagamento previamente registrado na tela de pagamentos
- **THEN** o estorno é refletido na listagem e o saldo pendente da conta de origem é restaurado

### Requirement: Cobertura full-stack do dashboard financeiro
A suíte `full-stack` SHALL validar o carregamento do dashboard com dados reais produzidos pelos lançamentos financeiros da organização autenticada.

#### Scenario: Consistência dos indicadores do dashboard
- **WHEN** a organização possui contas a pagar, contas a receber e pagamentos registrados no banco efêmero e o usuário acessa `/dashboard`
- **THEN** o dashboard renderiza sem erros e exibe os indicadores coerentes com os lançamentos da organização ativa

### Requirement: Cobertura mocked de resiliência de interface e interceptores
A suíte `mocked` SHALL validar comportamentos de resiliência e tratamento global de erros da camada HTTP sem depender de falhas artificiais no backend real.

#### Scenario: Exibição do diálogo de servidor acordando em cold start
- **WHEN** uma requisição da aplicação falha com status 503 e o endpoint `/api/health` também falha
- **THEN** o `ServerWakeupDialog` é exibido ao usuário e se fecha automaticamente quando `/api/health` volta a responder com sucesso

#### Scenario: Notificação global de erro e expiração de sessão
- **WHEN** a API retorna erro de negócio (400/500) em uma ação do usuário
- **THEN** a notificação global exibe a mensagem de erro em português; e quando a sessão expira (401 sem renovação válida), o usuário é redirecionado para `/login`

### Requirement: Cobertura mocked de módulos secundários
A suíte `mocked` SHALL cobrir carregamento, renderização principal e interações essenciais dos módulos secundários (relatórios, importação em lote, tags, usuários/configurações da organização, notificações e painel admin) com handlers organizados por módulo para facilitar promoção futura para `full-stack`.

#### Scenario: Navegação e interações essenciais nos módulos secundários
- **WHEN** o usuário navega pelas telas de relatórios, importação em lote, tags, usuários, configurações da organização, notificações e painel administrativo no projeto `mocked`
- **THEN** cada tela carrega sem erros de console ou exceções não tratadas, exibe os dados retornados pelos handlers do módulo e responde às interações principais de filtro ou formulário
