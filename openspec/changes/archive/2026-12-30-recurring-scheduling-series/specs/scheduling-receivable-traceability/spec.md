## ADDED Requirements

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
