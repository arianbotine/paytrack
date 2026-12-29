# scheduling-receivable-traceability Specification

## Purpose

Estabelece a integração 1:1 e a rastreabilidade bidirecional entre agendamentos de clientes e Contas a Receber no PayTrack, reutilizando o fluxo web existente de criação de contas e protegendo a integridade financeira em cancelamentos.

## Requirements

### Requirement: Criação de Conta a Receber 1:1 a partir do agendamento
O sistema SHALL permitir que `OWNER`, `ADMIN` e `ACCOUNTANT` criem no máximo uma Conta a Receber vinculada a qualquer agendamento da organização ativa sem conta vinculada (`SCHEDULED`, `CONFIRMED`, `COMPLETED`, `NO_SHOW` ou `CANCELLED`), reutilizando o fluxo web de criação com pré-preenchimento contextual.

#### Scenario: Gerar conta a receber pelo detalhe do agendamento
- **WHEN** um `OWNER`, `ADMIN` ou `ACCOUNTANT` aciona `"Gerar conta a receber"` em um agendamento sem conta vinculada (inclusive com status `NO_SHOW` ou `CANCELLED`)
- **THEN** a aplicação web abre o `ReceivableFormDialog` pré-preenchido com o cliente do agendamento, data de vencimento sugerida igual à data do agendamento, observação contextual com data/hora do atendimento e vínculo `appointmentId`, permitindo parcelamento, baixa imediata e lembrete no Google Calendar

#### Scenario: Impedir duplicação de conta a receber no mesmo agendamento
- **WHEN** uma requisição `POST /api/receivables` informa um `appointmentId` que já possui uma conta a receber vinculada ou pertence a outro cliente/organização
- **THEN** a API rejeita a criação com erro claro em português (`409 Conflict` ou `400 Bad Request`) e não cria conta duplicada

### Requirement: Rastreabilidade bidirecional entre agendamento e Conta a Receber
O sistema SHALL expor o estado financeiro resumido da conta vinculada no agendamento e o vínculo de origem do agendamento na Conta a Receber.

#### Scenario: Visualizar selo financeiro no calendário e no detalhe do agendamento
- **WHEN** um agendamento possui conta a receber vinculada (independentemente do status, inclusive `CANCELLED` ou `NO_SHOW`)
- **THEN** o cartão na agenda e o detalhe do agendamento exibem o status financeiro (`A receber`, `Parcial` ou `Pago`), valor e atalho direto para abrir a conta a receber correspondente; quando não houver conta vinculada, agendamentos não cancelados exibem indicação discreta `"Sem cobrança"` e cards `CANCELLED` omitem o selo `"Sem cobrança"` para reduzir ruído visual

#### Scenario: Identificar origem de agendamento em Contas a Receber
- **WHEN** o usuário visualiza na listagem ou detalhe de Contas a Receber uma conta criada a partir de um agendamento
- **THEN** a interface exibe um selo identificando a origem do agendamento (com data/hora) e permite navegar diretamente para o agendamento na Agenda (quando o módulo estiver ativo)

### Requirement: Proteção da integridade financeira ao cancelar agendamento vinculado
Cancelar um agendamento que já possui Conta a Receber vinculada SHALL preservar integralmente a conta a receber, suas parcelas e eventuais baixas registradas, alertando explicitamente o usuário antes da confirmação.

#### Scenario: Cancelar agendamento com conta a receber já gerada
- **WHEN** um `OWNER` ou `ADMIN` inicia o cancelamento de um agendamento que possui conta a receber vinculada
- **THEN** o diálogo de cancelamento exibe um aviso destacado informando o status atual da conta vinculada e que o cancelamento não excluirá nem alterará o lançamento financeiro, oferecendo link direto para abrir a conta; após confirmar, apenas o agendamento muda para `CANCELLED`
