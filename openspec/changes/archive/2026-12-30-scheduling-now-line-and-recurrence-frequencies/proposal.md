# Proposal: Linha de Momento Atual e Frequências de Recorrência na Agenda

## Why

Na operação diária da Agenda, profissionais e recepcionistas precisam identificar instantaneamente onde estão no fluxo do dia (qual atendimento está em curso ou próximo) sem comparar mentalmente o relógio com a grade de horários. Além disso, o fluxo atual de séries recorrentes suporta apenas recorrência semanal, impossibilitando configurar acompanhamentos quinzenais ("semana sim, semana não") e mensais muito comuns em clínicas, estúdios e consultórios.

## What Changes

- **Indicador de momento atual ("Agora") na Agenda:**
  - Exibir linha horizontal semântica (`error.main`, `2px` com marcador circular e pílula `HH:mm` na régua de horários) na visão `Semana` (restrita à coluna do dia atual) e na visão `Dia` (desktop e mobile web), atualizada automaticamente a cada 60 segundos no fuso horário da organização.
  - Exibir divisor discreto `Agora • HH:mm` na visão `Lista` separando atendimentos passados dos próximos quando o dia atual estiver no período exibido.
  - Ocultar o indicador de forma limpa fora da faixa visível (`07:00–20:59`), com opção de rolagem suave inicial até a hora atual ao abrir o dia de hoje.
- **Frequências de recorrência quinzenal e mensal em séries de agendamentos:**
  - Estender `AppointmentSeries` no banco de dados (com migração Prisma versionada) e nos contratos de API para suportar frequência (`WEEKLY` padrão, `BIWEEKLY` e `MONTHLY`) e modo de regra mensal (`DAY_OF_MONTH` padrão ou `NTH_WEEKDAY_OF_MONTH`).
  - Atualizar a prévia, criação e extensão de séries (`evaluateSeriesOccurrences` e `computeSeriesSearchWindow`) para calcular ocorrências semanais, quinzenais (semana sim, semana não a partir da semana da `startDate`, mantendo os dias da semana escolhidos) e mensais (por dia fixo do mês com ajuste para fim de mês ou por posição do dia da semana no mês), ampliando a janela de varredura mantendo o teto de 100 sessões por operação.
  - Atualizar o `AppointmentFormDialog` e o `AppointmentDetailDrawer` para selecionar e exibir a frequência configurada de forma clara e sem atrito.

## Capabilities

### New Capabilities

### Modified Capabilities
- `customer-scheduling`: adiciona o indicador visual de momento atual nas visões `Semana`, `Dia` e `Lista` (desktop e mobile web) e expande os requisitos de criação, prévia, extensão e exibição de séries recorrentes para suportar frequências semanal, quinzenal e mensal.

## Impact

- **Banco de dados (`backend/prisma/`):** novos enums `AppointmentSeriesFrequency` e `AppointmentSeriesMonthlyMode` e colunas opcionais/com default seguro (`WEEKLY`) em `appointment_series`, mantendo retrocompatibilidade total com séries existentes.
- **Backend (`backend/src/modules/appointments/`):** DTOs, `series.utils.ts`, `appointments.service.ts` e testes unitários/E2E.
- **Frontend (`frontend/src/features/appointments/`):** `CalendarViews.tsx`, `AppointmentFormDialog.tsx`, `AppointmentDetailDrawer.tsx`, `types/index.ts`, `services/appointmentsService.ts` e testes.
