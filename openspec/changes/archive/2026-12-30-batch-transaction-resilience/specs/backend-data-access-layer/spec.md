## ADDED Requirements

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
