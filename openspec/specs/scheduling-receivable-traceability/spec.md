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

### Requirement: Cobrança desacoplada para séries recorrentes de agendamentos
O sistema SHALL suportar quatro modos de vinculação financeira para uma série recorrente de agendamentos (`NONE` — definir depois como padrão, `PER_APPOINTMENT` — 1 Conta a Receber por sessão, `PERIODIC_RECURRENCE` — cobrança periódica independente via `AccountRecurrence`, e `SINGLE_PACKAGE` — 1 Conta a Receber única ou parcelada cobrindo toda a série), respeitando isolamento multi-tenant (`organizationId`) e precisão monetária `Decimal(15,2)`.

#### Scenario: Criar série recorrente sem gerar cobrança imediata
- **WHEN** um `OWNER` ou `ADMIN` cria uma série recorrente mantendo o modo padrão `"Sem cobrança agora"`
- **THEN** apenas a série e seus agendamentos são criados, permitindo posteriormente gerar cobrança no nível da série (periódica ou única/pacote) pelo Drawer ou gerar contas 1:1 por sessão individual

#### Scenario: Vincular cobrança periódica independente a uma série recorrente
- **WHEN** um `OWNER`, `ADMIN` ou `ACCOUNTANT` escolhe cobrança periódica para uma série (por exemplo, agenda `Seg/Qua/Sex` com cobrança semanal toda sexta-feira, quinzenal ou mensal) informando valor, primeiro vencimento, espaçamento e término
- **THEN** o sistema cria uma `AccountRecurrence` do tipo `RECEIVABLE` vinculada ao `appointmentSeriesId` e ao mesmo cliente/organização, materializando suas contas a receber conforme as regras de contas recorrentes

#### Scenario: Vincular cobrança única ou parcelada (pacote fechado) a uma série recorrente
- **WHEN** um `OWNER`, `ADMIN` ou `ACCOUNTANT` escolhe cobrança única/pacote para uma série informando valor total, vencimento e quantidade de parcelas
- **THEN** o sistema cria uma `Receivable` vinculada ao `appointmentSeriesId` e ao mesmo cliente/organização, reutilizando o fluxo de parcelamento e baixa imediata existente

#### Scenario: Gerar 1 conta a receber por sessão (1:1) em uma série
- **WHEN** um `OWNER`, `ADMIN` ou `ACCOUNTANT` seleciona o modo `"1 conta por sessão"` para uma série com `N` sessões
- **THEN** o sistema gera `N` registros `Receivable` vinculados individualmente (`appointmentId`) a cada sessão criada, mantendo o comportamento 1:1 padrão do PayTrack

#### Scenario: Impedir cobrança 1:1 duplicada em sessão já coberta por cobrança da série
- **WHEN** um usuário tenta gerar uma Conta a Receber 1:1 (`appointmentId`) para um agendamento cuja série já possui cobrança vinculada no modo `SINGLE_PACKAGE` ou `PERIODIC_RECURRENCE`
- **THEN** a API rejeita a criação com `409 Conflict` e mensagem clara em português informando que a sessão já está coberta pela cobrança da série, evitando cobrança em duplicidade

### Requirement: Rastreabilidade bidirecional entre série de agendamentos e financeiro
O sistema SHALL expor o estado financeiro da série nos agendamentos da Agenda e o selo de origem da série na listagem e detalhe de Contas a Receber e séries financeiras recorrentes, permitindo navegação direta nos dois sentidos.

#### Scenario: Selo financeiro limpo no card do calendário para série com pacote fechado
- **WHEN** o usuário visualiza na Agenda um agendamento pertencente a uma série com cobrança `SINGLE_PACKAGE`
- **THEN** o card exibe o selo financeiro refletindo o status da conta vinculada à série (`A receber`, `Parcial` ou `Pago`) e o Drawer exibe valor total, parcelas e atalho direto para abrir a Conta a Receber

#### Scenario: Selo financeiro no card e detalhe no Drawer para série com cobrança periódica
- **WHEN** o usuário visualiza na Agenda um agendamento pertencente a uma série com cobrança `PERIODIC_RECURRENCE`
- **THEN** o card exibe um selo discreto indicando cobrança periódica (ex.: `Cobrança • Semanal`) e o Drawer exibe o resumo da recorrência financeira (frequência, status, próximo vencimento/valor) com link direto para a série em Contas a Receber

#### Scenario: Identificar origem de série de agendamentos em Contas a Receber
- **WHEN** o usuário visualiza em Contas a Receber uma conta única/pacote ou uma série recorrente financeira criada a partir de uma `AppointmentSeries`
- **THEN** a interface exibe um selo identificando a origem na Agenda (ex.: resumo da série e quantidade de sessões) com atalho para navegar até a Agenda (quando o módulo estiver habilitado)

### Requirement: Proteção da integridade financeira ao cancelar ou remarcar sessões de uma série
Cancelar ou remarcar uma ou múltiplas sessões (`"Apenas esta sessão"` ou `"Esta e as próximas"`) de uma série que possua cobrança vinculada (`SINGLE_PACKAGE`, `PERIODIC_RECURRENCE` ou contas `1:1`) SHALL preservar integralmente todas as contas a receber, parcelas, recorrências financeiras e baixas existentes, alertando explicitamente o usuário antes da confirmação.

#### Scenario: Cancelar sessão ou futuras sessões de série com cobrança vinculada
- **WHEN** um `OWNER` ou `ADMIN` inicia o cancelamento (`"Apenas esta sessão"` ou `"Esta e as próximas"`) em uma série com `Receivable` ou `AccountRecurrence` vinculada
- **THEN** o diálogo de confirmação exibe um aviso destacado informando que o cancelamento na Agenda não alterará nem excluirá os lançamentos ou recorrências financeiras vinculadas e oferece link direto para abrir o financeiro correspondente; após confirmar, apenas os agendamentos do escopo escolhido mudam para `CANCELLED`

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
