## ADDED Requirements

### Requirement: Múltiplos clientes (participantes) por agendamento e série recorrente
O sistema SHALL permitir que usuários `OWNER` e `ADMIN` vinculem um ou mais clientes cadastrados da organização ativa a um mesmo agendamento ou série recorrente, mantendo validação estrita de isolamento multi-tenant (`organizationId`) para toda a lista de clientes e preservando o comportamento simplificado quando houver apenas um cliente.

#### Scenario: Criar agendamento com múltiplos clientes (ex.: aula de Pilates)
- **WHEN** um `OWNER` ou `ADMIN` cria um agendamento selecionando dois ou mais clientes da organização ativa no mesmo horário
- **THEN** o sistema cria um único agendamento na grade com todos os clientes registrados como participantes, exibindo um único card consolidado no calendário (ex.: `Ana Silva +2`)

#### Scenario: Rejeitar lista de clientes com tenant inválido ou vazia
- **WHEN** uma requisição tenta criar ou atualizar um agendamento ou série sem clientes ou incluindo um `customerId` inexistente ou de outra organização
- **THEN** a API rejeita a operação com erro de validação em português sem vazar dados de outros tenants

#### Scenario: Editar participantes de uma sessão individual ou futura em série recorrente
- **WHEN** um `OWNER` ou `ADMIN` adiciona ou remove um cliente em um agendamento pertencente a uma série escolhendo `"Apenas esta sessão"` ou `"Esta e as próximas"`
- **THEN** apenas os agendamentos do escopo escolhido têm sua lista de participantes atualizada, preservando sessões anteriores, sessões já concluídas e contas a receber já geradas

### Requirement: Controle individual de presença por participante em agendamentos multi-cliente
Em agendamentos com dois ou mais clientes, o sistema SHALL permitir atualizar individualmente o status de presença de cada participante (`SCHEDULED`, `CONFIRMED`, `COMPLETED`, `NO_SHOW` apenas quando `agora >= startsAt`, e `CANCELLED`), mantendo sincronização automática quando o agendamento possuir apenas um cliente.

#### Scenario: Marcar falta de um paciente sem cancelar a aula em grupo
- **WHEN** um `OWNER` ou `ADMIN` marca `Faltou` (`NO_SHOW`) para um participante específico após o início de um agendamento com 3 clientes
- **THEN** apenas o status daquele participante muda para `NO_SHOW`, enquanto os demais participantes podem ser marcados como `Concluído` (`COMPLETED`) e o agendamento permanece ativo na agenda

#### Scenario: Impedir marcar falta individual antes do horário de início
- **WHEN** um `OWNER` ou `ADMIN` tenta marcar `NO_SHOW` para um participante de um agendamento futuro (`startsAt > agora`)
- **THEN** a interface omite a ação `Faltou` para agendamentos futuros e a API rejeita a transição com `400 Bad Request` em português

#### Scenario: Layout enxuto preservado para agendamento com cliente único
- **WHEN** um usuário abre o Drawer de detalhes de um agendamento com apenas 1 cliente
- **THEN** a interface exibe o fluxo direto de status sem duplicar lista de participantes, sincronizando internamente o status do agendamento e do único participante
