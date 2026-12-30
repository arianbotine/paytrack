## ADDED Requirements

### Requirement: Materialização em lote de ocorrências de contas recorrentes
O sistema SHALL materializar em lote as ocorrências de contas recorrentes (contas a pagar ou a receber, parcelas únicas e vínculos de tags) tanto na criação quanto no lazy catch-up contínuo, preservando idempotência, isolamento por `organizationId` e precisão `Decimal(15,2)`.

#### Scenario: Criação de série recorrente com muitas ocorrências em alta latência
- **WHEN** um usuário cria uma conta recorrente com até 120 ocorrências em um ambiente com latência elevada entre API e banco
- **THEN** as contas, parcelas e vínculos de tags são inseridos em lote dentro de uma única transação com perfil de lote, sem timeout por loop sequencial

#### Scenario: Lazy catch-up concorrente preserva idempotência
- **WHEN** duas requisições financeiras concorrentes acionam a materialização da mesma série recorrente contínua
- **THEN** apenas uma ocorrência é criada por `occurrenceIndex` (sem duplicatas), o contador `generatedCount` reflete exatamente as ocorrências materializadas e a operação é concluída em lote sob o lock da série
