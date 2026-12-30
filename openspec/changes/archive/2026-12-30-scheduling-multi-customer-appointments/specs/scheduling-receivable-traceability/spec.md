## ADDED Requirements

### Requirement: Vinculação financeira individual por participante em agendamentos multi-cliente
Em agendamentos com dois ou mais clientes, o sistema SHALL permitir gerar no máximo uma Conta a Receber (`Receivable`) por participante vinculado ao respectivo cliente (`customerId`) e à organização ativa, preservando rastreabilidade bidirecional e impedindo cobrança duplicada para o mesmo participante.

#### Scenario: Gerar conta a receber individual para um cliente de aula em grupo
- **WHEN** um `OWNER`, `ADMIN` ou `ACCOUNTANT` aciona `"Gerar conta a receber"` ao lado de um participante específico no Drawer de um agendamento multi-cliente
- **THEN** o `ReceivableFormDialog` abre pré-preenchido com aquele cliente, data de vencimento igual à data do agendamento, observação contextual e vínculo ao participante do agendamento, sem interferir na cobrança dos demais participantes

#### Scenario: Impedir cobrança duplicada para o mesmo participante
- **WHEN** uma requisição tenta criar uma segunda `Receivable` para o mesmo participante de um agendamento
- **THEN** a API rejeita a criação com `409 Conflict` e mensagem clara em português

#### Scenario: Selo financeiro consolidado no card de agendamento multi-cliente
- **WHEN** o usuário visualiza na Agenda um card de agendamento com 2 ou mais clientes
- **THEN** o card exibe o resumo financeiro consolidado dos participantes (ex.: `2/3 cobrados`, `Pago` quando todos pagos, ou `Sem cobrança` quando nenhum cobrado), enquanto o Drawer detalha o status e atalho financeiro individual de cada cliente

#### Scenario: Cobrança na criação de série recorrente com múltiplos clientes
- **WHEN** um `OWNER` ou `ADMIN` cria uma série recorrente com dois ou mais clientes
- **THEN** o fluxo mantém `"Sem cobrança agora"` como padrão e permite gerar cobranças individuais por participante posteriormente no Drawer (ou 1 conta por sessão/participante), bloqueando modos de conta única compartilhada (`SINGLE_PACKAGE` / `PERIODIC_RECURRENCE`) para evitar misturar múltiplos devedores em uma única conta a receber
