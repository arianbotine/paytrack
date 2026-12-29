# Proposal

## Why

No fluxo de agenda atual, atender um cliente que pede "o próximo horário disponível" obriga o operador a navegar dia a dia e abrir datas manualmente até encontrar um intervalo livre. Além disso, no desktop (e também no mobile web), não há seleção direta de data: o rótulo do período é estático e exige avançar ou retroceder um dia, semana ou mês por vez para alcançar uma data específica.

## What Changes

- Adicionar consulta multi-dia de próximos horários disponíveis na API (`GET /appointments/availability/next`), reaproveitando o cálculo de expediente, bloqueios e agendamentos ativos no fuso da organização, filtrando horários passados e respeitando um horizonte máximo de busca.
- Adicionar ação **Próximo horário** na página da Agenda (desktop e mobile web) para usuários `OWNER` e `ADMIN`, apresentando os próximos horários livres agrupados por dia em overlay responsivo (popover no desktop / diálogo adaptado no mobile web) com abertura imediata do formulário de agendamento pré-preenchido ao selecionar um horário.
- Adicionar busca de próximos horários livres **dentro do fluxo de remarcação** no `AppointmentFormDialog` (tanto na edição de agendamento ativo quanto em `Remarcar em novo horário`), preservando a duração do atendimento e aplicando `Data`, `Início` e `Término` diretamente no formulário. A criação comum de novo agendamento permanece sem esse bloco extra.
- Transformar o indicador de período da Agenda em seletor interativo de data (`DateCalendar` de `@mui/x-date-pickers`, já configurado com `AdapterDateFnsV3` e `ptBR`), com destaque da semana ativa na visão `Semana`, navegação rápida por mês/ano e atalhos de salto (`Hoje`, `+7 dias`, `+30 dias`, `Próximo mês`) no desktop e no mobile web.

## Capabilities

### New Capabilities

_(nenhuma)_

### Modified Capabilities

- `customer-scheduling`: adiciona requisitos para consulta e seleção rápida dos próximos horários disponíveis (na Agenda e no fluxo de remarcação) e para salto direto de data via calendário interativo responsivo (desktop e mobile web).

## Impact

- **Backend (`backend/src/modules/appointments/`):** novo DTO de query, método em `AppointmentsService`, endpoint `GET /appointments/availability/next` em `AppointmentsController` e reaproveitamento/helper sobre `availability.utils.ts` com testes unitários.
- **Frontend (`frontend/src/features/appointments/`):** atualização de `types.ts`, `appointmentsService.ts`, `useAppointments.ts`, `AppointmentsPage.tsx`, `AppointmentFormDialog.tsx` e novos componentes focados para o popover/diálogo de próximos horários e seletor de data.
- **Banco de dados:** nenhuma alteração de schema ou migração Prisma.
- **Dependências:** nenhuma nova dependência; reutiliza `@mui/x-date-pickers`, `date-fns` e MUI já instalados.
- **Compatibilidade:** nenhuma mudança quebrando contrato existente; `GET /appointments/availability` permanece inalterado.
