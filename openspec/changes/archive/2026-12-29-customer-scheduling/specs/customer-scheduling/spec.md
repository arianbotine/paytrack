# Spec Delta

## Purpose

Fornece gestão operacional de agendamentos de clientes cadastrados em uma agenda única por organização, incluindo grade semanal de disponibilidade, bloqueios de não atendimento, cálculo de horários livres, encaixes explícitos, ciclo de vida completo e experiência web responsiva para desktop e mobile web.

## ADDED Requirements

### Requirement: Configuração de expediente semanal e duração padrão por organização
O sistema SHALL permitir que usuários `OWNER` e `ADMIN` configurem a grade semanal de atendimento da organização ativa com suporte a múltiplas faixas horárias por dia da semana, duração padrão de atendimento (em minutos) e fuso horário da organização (padrão `America/Sao_Paulo`).

#### Scenario: Configurar expediente com intervalo de almoço
- **WHEN** um `OWNER` ou `ADMIN` salva regras de segunda a sexta com faixas `08:00–12:00` e `14:00–18:00` e duração padrão de `60` minutos
- **THEN** a API persiste as faixas isoladas por `organizationId` e rejeita faixas inválidas (`startTime >= endTime` ou faixas sobrepostas no mesmo dia) com mensagem em português

#### Scenario: Papel sem permissão tenta alterar disponibilidade
- **WHEN** um usuário `ACCOUNTANT` ou `VIEWER` tenta atualizar a grade semanal ou criar bloqueios
- **THEN** a API rejeita a operação com status `403 Forbidden`

### Requirement: Bloqueios de não atendimento por horário, dia inteiro ou período
O sistema SHALL permitir que `OWNER` e `ADMIN` criem, listem e removam bloqueios de não atendimento cobrindo faixa horária específica, dia inteiro ou período contínuo de dias, com motivo opcional.

#### Scenario: Cadastrar bloqueio de feriado ou férias
- **WHEN** um `OWNER` ou `ADMIN` registra um bloqueio de dia inteiro ou período de datas com motivo (ex.: `"Feriado - Ano Novo"` ou `"Férias coletivas"`)
- **THEN** o bloqueio é persistido na organização ativa, exibido visualmente no calendário e descontado do cálculo de horários disponíveis

### Requirement: Cálculo de horários disponíveis e prevenção de conflitos com encaixe explícito
O sistema SHALL calcular horários disponíveis cruzando expediente semanal, bloqueios de não atendimento e agendamentos ativos (`SCHEDULED`, `CONFIRMED`, `COMPLETED`), impedindo sempre sobreposição entre dois agendamentos ativos e permitindo agendamento fora do expediente ou sobre bloqueio somente mediante confirmação explícita de encaixe (`allowOutsideAvailability = true`).

#### Scenario: Consultar horários livres para uma data
- **WHEN** um usuário autenticado consulta os horários disponíveis para uma data e duração informadas
- **THEN** o sistema retorna apenas os intervalos que cabem no expediente semanal configurado no fuso da organização, excluindo faixas cobertas por bloqueios e agendamentos ativos

#### Scenario: Impedir sobreposição entre dois agendamentos ativos
- **WHEN** um `OWNER` ou `ADMIN` tenta agendar ou remarcar um cliente em horário que se sobrepõe a outro agendamento ativo (`SCHEDULED`, `CONFIRMED` ou `COMPLETED`) da mesma organização
- **THEN** a API rejeita a operação com status `409 Conflict` e mensagem em português indicando o conflito de horário, mesmo que `allowOutsideAvailability` seja `true`

#### Scenario: Agendar encaixe fora do expediente ou sobre bloqueio
- **WHEN** um `OWNER` ou `ADMIN` tenta criar ou remarcar um agendamento fora do expediente semanal ou sobre um bloqueio sem `allowOutsideAvailability = true`
- **THEN** a API rejeita com erro claro indicando que o horário está fora da disponibilidade; ao reenviar com confirmação explícita de encaixe (`allowOutsideAvailability = true`), o agendamento é salvo marcado como encaixe (`isOverbook = true`)

### Requirement: Ciclo de vida de agendamentos vinculado a clientes cadastrados
O sistema SHALL permitir criar, editar, remarcar e transicionar agendamentos vinculados a clientes (`Customer`) pertencentes à organização ativa, suportando os estados `SCHEDULED`, `CONFIRMED`, `COMPLETED`, `CANCELLED` (com motivo opcional e liberação imediata do horário) e `NO_SHOW`.

#### Scenario: Cancelar agendamento libera o horário imediatamente
- **WHEN** um `OWNER` ou `ADMIN` cancela um agendamento informando ou omitindo o motivo
- **THEN** o status muda para `CANCELLED`, o timestamp e motivo de cancelamento são registrados, o registro permanece no histórico e o intervalo volta a aparecer como disponível para novos agendamentos

#### Scenario: Isolamento multi-tenant do cliente no agendamento
- **WHEN** uma requisição tenta criar ou atualizar um agendamento referenciando um `customerId` inexistente ou pertencente a outra organização
- **THEN** a API rejeita a operação sem vazar dados de outros tenants

#### Scenario: Permissões de leitura para ACCOUNTANT e VIEWER
- **WHEN** um usuário com papel `ACCOUNTANT` ou `VIEWER` acessa a Agenda
- **THEN** pode visualizar calendário, detalhes de agendamentos e horários livres, sem exibir ações de criação/edição/cancelamento de agendamentos ou gestão de disponibilidade

### Requirement: Experiência de calendário web responsiva (Desktop e Mobile Web)
A aplicação web SHALL disponibilizar a rota `/appointments` com layout operacional adaptado ao viewport: visão padrão semanal no desktop (`>= 900px`) com alternância para `Dia`, `Mês`, `Lista` e Drawer lateral de detalhes; e visão padrão diária no mobile web (`< 900px`) com fita horizontal de 7 dias, linha do tempo vertical com slots livres clicáveis, alternância para `Lista`, diálogos `fullScreen` e entrada no menu `Mais` da casca `mobile-web-shell`.

#### Scenario: Operação no desktop com empty state orientado
- **WHEN** um `OWNER` acessa `/appointments` pela primeira vez sem expediente configurado
- **THEN** a tela apresenta um estado inicial claro convidando a configurar o horário de atendimento antes ou durante o primeiro agendamento, sem bloquear a compreensão da grade

#### Scenario: Acesso pelo navegador mobile sem overflow horizontal
- **WHEN** o usuário acessa `/appointments` em viewport mobile (`390x844` ou `360x800`)
- **THEN** a tela exibe a visão de Dia com fita de 7 dias, inputs com fonte mínima de `16px`, diálogos em modo `fullScreen` com rodapé fixo, sem overflow horizontal e preservando a barra de navegação inferior do `mobile-web-shell`
