## ADDED Requirements

### Requirement: Persistência em lote e atomicidade na criação e extensão de séries recorrentes
O sistema SHALL persistir em lote as sessões e participantes de séries recorrentes na criação e extensão (sem round-trips individuais por sessão dentro da transação) e SHALL garantir que a cobrança opcional vinculada à série seja criada atomicamente na mesma transação das sessões.

#### Scenario: Criação de série recorrente com múltiplas sessões em alta latência
- **WHEN** um usuário cria uma série recorrente com até 100 sessões (com ou sem múltiplos participantes) em um ambiente de alta latência entre API e banco
- **THEN** as sessões e vínculos de participantes são inseridos em lote em quantidade constante de operações, sem disparar erro `P2028` por loop sequencial

#### Scenario: Falha ao criar cobrança da série recorrente
- **WHEN** ocorre erro ao persistir a cobrança vinculada (`SINGLE_PACKAGE`, `PERIODIC_RECURRENCE` ou `PER_APPOINTMENT`) durante `POST /api/appointments/series`
- **THEN** toda a transação é revertida e nenhuma `AppointmentSeries` ou sessão órfã permanece gravada sem a cobrança correspondente

#### Scenario: Extensão de série recorrente em lote
- **WHEN** um usuário estende uma série existente com novas sessões futuras
- **THEN** as novas sessões e participantes são persistidos em lote na mesma transação e os índices `seriesOccurrenceIndex` permanecem sequenciais e únicos

### Requirement: Invalidação da prévia de série ao alterar horário ou duração
O formulário web de agendamento recorrente SHALL invalidar automaticamente a prévia de datas carregada sempre que o usuário alterar horário de início, horário de término ou duração, exigindo nova pré-visualização antes do envio.

#### Scenario: Usuário altera horário de início após pré-visualizar datas
- **WHEN** o usuário já gerou uma prévia de datas da série e altera o campo `Início`, `Término` ou `Duração`
- **THEN** a prévia anterior é limpa imediatamente e o botão de criação permanece desabilitado até nova execução da prévia
