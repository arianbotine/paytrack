# backend-data-access-layer Specification

## Purpose

Define os contratos e invariantes da camada de acesso a dados do backend, garantindo que toda aquisição e manipulação de dados de entidades de domínio ocorra exclusivamente por meio de repositories dedicados, mantendo isolamento multi-tenant, atomicidade transacional e compatibilidade integral com os contratos HTTP existentes.

## Requirements

### Requirement: Isolamento completo do ORM fora da camada de repositories
A camada de aplicação e domínio dos módulos de negócio do backend SHALL acessar e manipular dados persistidos exclusivamente por meio de repositories dedicados, sem injetar o serviço de ORM nem executar operações diretas em tabelas ou clientes de transação do ORM.

#### Scenario: Serviço de negócio executa leitura ou escrita de entidade
- **WHEN** um serviço, caso de uso ou serviço de domínio de qualquer módulo de negócio executa leitura, criação, atualização, exclusão ou contagem de registros
- **THEN** a operação é delegada exclusivamente aos repositories correspondentes às entidades de domínio envolvidas
- **AND** nenhum arquivo de serviço, caso de uso ou domínio nos módulos de negócio importa ou invoca diretamente o cliente do ORM

#### Scenario: Consultas analíticas multi-tabela em módulos de relatório e dashboard
- **WHEN** um módulo analítico (`dashboard` ou `reports`) executa agregações complexas ou consultas consolidadas entre múltiplas tabelas
- **THEN** o acesso ao banco permanece restrito aos read-repositories analíticos do próprio módulo
- **AND** os serviços, casos de uso e calculadores desses módulos não acessam diretamente o ORM

### Requirement: Separação de repositories por entidade de domínio
A camada centralizada de persistência do backend SHALL expor um repository dedicado para cada entidade de domínio utilizada pela aplicação, encapsulando suas consultas, filtros e operações sobre tabelas auxiliares de vínculo de tags.

#### Scenario: Operação em entidade principal e seus vínculos de tags
- **WHEN** uma operação cria, consulta, atualiza ou substitui tags associadas a uma entidade de domínio (como conta a pagar, parcela, item de parcela ou conta a receber)
- **THEN** a manipulação da tabela principal e de sua tabela de junção de tags ocorre por meio de métodos semânticos do repository da entidade dona
- **AND** os chamadores não montam cláusulas de filtro, inclusão ou mutação específicas do ORM

#### Scenario: Consulta cruzada entre entidades de domínios distintos
- **WHEN** um módulo precisa validar ou limpar dados em outra entidade de domínio (por exemplo, verificar uso de categoria/fornecedor/devedor/tag ou remover pagamentos órfãos ao excluir uma conta)
- **THEN** o serviço ou caso de uso injeta o repository da entidade correspondente a partir da camada centralizada de persistência
- **AND** a composição ocorre sem criar dependências circulares entre módulos de negócio

### Requirement: Coordenação transacional opaca entre múltiplos repositories
A camada de persistência do backend SHALL fornecer um mecanismo centralizado de transação que permita executar operações atômicas envolvendo múltiplos repositories sem expor a interface interna do cliente do ORM aos chamadores.

#### Scenario: Operação multi-entidade com sucesso
- **WHEN** um fluxo de negócio executa múltiplas escritas coordenadas (como criar conta com parcelas e pagamento inicial, registrar pagamento com alocações e atualização de saldos, ou associar usuário a organização) dentro de um escopo transacional
- **THEN** todas as chamadas aos repositories recebem o mesmo contexto transacional opaco e são confirmadas atomicamente no banco de dados

#### Scenario: Falha no meio de uma transação multi-entidade
- **WHEN** qualquer validação ou escrita falha durante o escopo transacional
- **THEN** todas as alterações executadas pelos repositories naquele escopo são integralmente revertidas
- **AND** o erro de negócio ou de persistência traduzido é propagado ao chamador

### Requirement: Encapsulamento de tradução de erros de persistência
Os repositories SHALL encapsular o tratamento de erros específicos do banco de dados e do ORM, convertendo violações conhecidas (como unicidade ou registro ausente) em exceções de domínio ou HTTP em português sem expor tipos internos do ORM às services, independentemente do formato de metadados retornado pelo driver de conexão.

#### Scenario: Violação de restrição de unicidade em operação de escrita
- **WHEN** uma criação ou atualização viola uma restrição única no banco de dados (por exemplo, CNPJ duplicado em organização, e-mail duplicado em usuário ou nome duplicado em categoria/tag), seja com campos reportados no metadado padrão do ORM ou no metadado encapsulado do adaptador de driver
- **THEN** a camada de persistência identifica os campos violados e lança a exceção de conflito específica adequada em português
- **AND** a service chamadora não precisa inspecionar códigos ou classes de erro do ORM

### Requirement: Centralização da conexão de banco no fluxo de autenticação social
A integração de autenticação social do backend SHALL reutilizar a camada de infraestrutura de banco de dados e o mesmo pool de conexões compartilhado da aplicação para persistência e sincronização de usuários, sem instanciar conexões ou pools avulsos dentro de `modules/auth/`.

#### Scenario: Primeiro login social cria usuário sincronizado na aplicação
- **WHEN** um novo usuário conclui autenticação social e o hook de criação sincroniza o registro na tabela de usuários da aplicação
- **THEN** a verificação e criação do usuário reutilizam a infraestrutura centralizada de dados e o pool de conexões compartilhado da aplicação, sem criar instância ou pool independente no módulo de autenticação
- **AND** as tabelas técnicas gerenciadas pelo adaptador de autenticação social permanecem íntegras

### Requirement: Preservação de isolamento multi-tenant e contratos externos
A refatoração para a camada de repositories SHALL preservar rigorosamente o isolamento por organização (`organizationId`), a precisão financeira (`Decimal(15,2)`), o padrão de datas UTC/ISO e todos os contratos HTTP existentes da API.

#### Scenario: Operações tenant-scoped via repositories
- **WHEN** qualquer endpoint autenticado executa leitura, atualização, exclusão ou agregação em entidades pertencentes a uma organização
- **THEN** o `organizationId` derivado do contexto autenticado é obrigatoriamente aplicado pelo repository em toda consulta e mutação
- **AND** nenhum dado de outra organização é retornado ou alterado

#### Scenario: Compatibilidade integral com clientes e suíte E2E
- **WHEN** a suíte de testes unitários e E2E do backend é executada após a migração completa para repositories
- **THEN** todos os endpoints mantêm rotas, payloads, códigos HTTP, mensagens em português e valores monetários idênticos aos contratos anteriores

### Requirement: Resiliência do pool de conexões em infraestrutura de baixa memória e scale-to-zero
A camada de acesso a dados SHALL operar com um pool de conexões compartilhado de tamanho limitado e configurável, liberando conexões ociosas em janela curta, tolerando latência de reativação do banco após suspensão por inatividade, tratando erros de conexões ociosas sem derrubar o processo e encerrando o pool no desligamento da aplicação.

#### Scenario: Suspensão do banco remoto por inatividade enquanto a aplicação permanece ativa
- **WHEN** o banco de dados remoto suspende conexões ociosas após inatividade enquanto o servidor de aplicação continua em execução
- **THEN** eventuais encerramentos ou erros de socket em conexões ociosas são registrados em log sem derrubar o processo da aplicação
- **AND** a requisição seguinte obtém uma nova conexão válida de forma transparente

#### Scenario: Liberação proativa de conexões ociosas para permitir auto-suspend
- **WHEN** a aplicação permanece sem tráfego de banco além da janela configurada de ociosidade do pool
- **THEN** as conexões ociosas são fechadas proativamente pelo pool
- **AND** o banco de dados pode suspender por inatividade sem conexões mantidas artificialmente abertas

#### Scenario: Reativação simultânea da aplicação e do banco após inatividade
- **WHEN** a primeira requisição chega enquanto o banco de dados está suspenso (scale-to-zero)
- **THEN** a tentativa de aquisição de conexão aguarda dentro do tempo limite configurado para absorver a reativação do banco antes de falhar por timeout

#### Scenario: Encerramento gracioso da aplicação
- **WHEN** a aplicação recebe sinal de encerramento
- **THEN** o cliente de banco e o pool de conexões compartilhado são encerrados de forma ordenada sem deixar conexões abertas pendentes

### Requirement: Perfis configuráveis de timeout transacional para operações padrão e em lote
A camada de persistência do backend SHALL aplicar valores configuráveis de `maxWait` e `timeout` às transações interativas, distinguindo transações padrão de transações em lote por variáveis de ambiente e garantindo que os limites permaneçam inferiores ao timeout HTTP da API.

#### Scenario: Transação em lote executada em ambiente de alta latência
- **WHEN** uma operação de criação ou atualização em lote inicia uma transação usando o perfil de lote sem opções explícitas
- **THEN** o `TransactionManager` aplica o timeout de lote configurado via ambiente (com default seguro acima do limite padrão de 5.000 ms do ORM e abaixo de `REQUEST_TIMEOUT_MS`)

#### Scenario: Transação padrão sem override explícito
- **WHEN** uma operação comum inicia uma transação sem informar `options`
- **THEN** o `TransactionManager` aplica os limites padrão configuráveis (`DB_TX_MAX_WAIT_MS` e `DB_TX_TIMEOUT_MS`) em vez dos defaults rígidos do ORM

### Requirement: Tradução de timeouts transitórios de transação para erro HTTP 503
O backend SHALL traduzir erros de expiração ou indisponibilidade ao iniciar transações interativas (`P2028`) em resposta HTTP `503 Service Unavailable` com mensagem clara em português informando que nenhum dado parcial foi persistido.

#### Scenario: Transação expira sob pico de latência do banco
- **WHEN** uma operação transacional sofre erro `P2028` do ORM antes de concluir o commit
- **THEN** a API responde com status HTTP `503`, mensagem amigável em português orientando nova tentativa e confirmação de que nenhum dado parcial foi salvo
