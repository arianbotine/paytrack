# Design

## Context

Veja [proposal.md](./proposal.md) para motivação e escopo.

Estado atual verificado no código:
- **Backend:** `GET /appointments/availability` (`backend/src/modules/appointments/appointments.controller.ts`) consulta apenas uma única data via `computeAvailableSlots` (`availability.utils.ts`) e não filtra horários já passados quando a data é hoje. Regras de expediente (`schedulingAvailabilityRule`), bloqueios (`schedulingBlock`) e agendamentos ativos (`SCHEDULED`, `CONFIRMED`, `COMPLETED`) já são consultados no contexto de `organizationId` e `schedulingTimeZone`.
- **Frontend:** `AppointmentsPage.tsx` exibe `periodLabel` como `<Typography>` estático, com navegação apenas por `<`, `Hoje` e `>`. `WeekGridView` possui `minWidth: 980px` dentro do layout com sidebar. `@mui/x-date-pickers` (`^7.13.0`) com `AdapterDateFnsV3` e `ptBR` já está configurado globalmente em `frontend/src/main.tsx`.

## Goals / Non-Goals

**Goals:**
- Reaproveitar integralmente `computeAvailableSlots` e `getDayRangeUtc`/`zonedLocalToUtc` para buscar horários livres multi-dia com uma única query de bloqueios e agendamentos no horizonte.
- Manter toda a largura horizontal disponível para a `WeekGridView` no desktop.
- Entregar paridade funcional total entre desktop e mobile web com overlays ergonômicos (`Popover` no desktop, `Dialog` adaptado no mobile web).
- Isolar a busca de próximos horários na página da Agenda e no fluxo de remarcação do `AppointmentFormDialog`, sem poluir o formulário de criação comum.

**Non-Goals:**
- Alterar schema do banco de dados ou migrações Prisma.
- Alterar o comportamento atual de `GET /appointments/availability`.
- Adicionar mini-calendário fixo lateral no desktop (reduziria largura da grade semanal em viewports 1280–1440px).
- Permitir que o botão `Próximo horário` altere automaticamente a duração padrão da organização ou ignore bloqueios/expediente.

## Decisions

### 1. Endpoint `GET /appointments/availability/next` com busca em query única
- **Decisão:** Adicionar `NextAvailabilityQueryDto` e método `getNextAvailableSlots(organizationId, query)` em `AppointmentsService`, exposto em `GET /appointments/availability/next` sob `SchedulingEnabledGuard`.
- **Parâmetros:**
  - `durationMinutes?`: inteiro `5..480` (padrão = `organization.schedulingDefaultDurationMinutes`)
  - `limit?`: inteiro `1..10` (padrão = `5`)
  - `from?`: data/hora ISO opcional (padrão = `new Date()`)
  - `horizonDays?`: inteiro `1..90` (padrão = `60`)
  - `excludeAppointmentId?`: UUID v4 opcional (usado na edição/remarcação de agendamento ativo para não se auto-bloquear)
- **Algoritmo (`findNextAvailableSlots` em `availability.utils.ts`):**
  1. Determina `anchorUtc = max(from, now)` e converte para a data local inicial no `timeZone` da organização.
  2. Calcula `[rangeStartUtc, rangeEndUtc)` cobrindo `horizonDays` dias a partir da data local inicial.
  3. Busca `rules`, `blocks` e `activeAppointments` (com `id != excludeAppointmentId` quando informado) em **uma única rodada** `Promise.all`.
  4. Itera dia a dia usando `computeAvailableSlots`, descartando slots com `new Date(slot.startsAt).getTime() <= anchorUtc.getTime()`, até coletar `limit` slots ou esgotar `horizonDays`.
  5. Retorna `{ timeZone, durationMinutes, horizonDays, searchedFrom, slots: Array<{ date, startsAt, endsAt }> }`.
- **Alternativa descartada:** Chamar `GET /appointments/availability` em loop pelo frontend até achar horários. Descartada por gerar dezenas de round-trips HTTP quando dias consecutivos estão bloqueados ou lotados.

### 2. Seletor de data via `Popover` (desktop) / `Dialog` (mobile) com `DateCalendar`
- **Decisão (via `impeccable` — modo Operate):** Substituir o `periodLabel` estático por um botão acessível (`role`/foco/hover claro) com `CalendarMonthIcon` + rótulo do período + `KeyboardArrowDownIcon`.
  - No desktop (`md+`): abre `Popover` com `DateCalendar` (`@mui/x-date-pickers/DateCalendar`), destaque visual sutil da semana ativa quando `activeView === 'week'` via `slotProps.day`, e barra inferior de atalhos (`Hoje`, `+7 dias`, `+30 dias`, `Próximo mês`).
  - No mobile web (`< md`): abre `Dialog` compacto com o mesmo `DateCalendar` e atalhos, garantindo alvos de toque confortáveis e sem overflow horizontal.
- **Alternativa descartada:** Mini-calendário fixo lateral (estilo Google Calendar). Descartada porque `WeekGridView` exige `980px` mínimos e já divide o viewport com a sidebar do PayTrack, causando scroll horizontal frequente em notebooks.

### 3. Overlay de `Próximo horário` como componente reutilizável
- **Decisão:** Criar `NextAvailableSlotsPopover` (em `frontend/src/features/appointments/components/`) que:
  - Consome `useNextAvailableSlots` apenas quando aberto (`enabled: open`), evitando requests desnecessários no carregamento inicial da Agenda.
  - Agrupa os slots por data local com rótulos relativos amigáveis (`Hoje • ter, 29 dez`, `Amanhã • qua, 30 dez`, ou `qui, 31 dez`).
  - Renderiza em `Popover` no desktop e em `Dialog` no mobile web.
  - Trata estados: `loading` (skeleton/indicador discreto), sem expediente (`rules.length === 0`, com atalho para abrir `Disponibilidade`), agenda sem slots no horizonte (`slots.length === 0`), e erro com retry simples.
- **Por que `enabled: open`:** Garante resposta fresca no exato momento em que o cliente pede atendimento, sem disparar queries em background para quem só está consultando a grade.

### 4. Fluxo de remarcação dentro de `AppointmentFormDialog`
- **Decisão:** Exibir uma seção compacta `Próximos horários disponíveis` somente quando `isEditing || isReschedulingAsNew`:
  - Usa a duração atual válida do formulário (`debouncedDurationMinutes`).
  - Passa `excludeAppointmentId: appointment?.id` apenas quando `isEditing` (agendamento ativo).
  - Ao clicar em um chip de horário, preenche `date`, `startTime` e recalcula `endTime` sincronizados com a duração atual, limpando avisos de encaixe/erro.
  - Busca sob demanda ao clicar em `Buscar próximos horários` (ou ao expandir a seção), evitando polling ou carga extra ao abrir a edição apenas para alterar observações.
- **Alternativa descartada:** Exibir o bloco em todo `Novo agendamento`. Descartada por decisão explícita de produto para manter o modal de criação enxuto e concentrar a descoberta rápida na barra da Agenda.

## Risks / Trade-offs

- **Horários do dia corrente no limite do minuto (`now`):** Se o horário calculado estiver exatamente igual a `now`, o filtro estrito `>` pode pular um slot atual em andamento; isso é desejável para evitar sugerir horários atrasados.
- **Consistência de fuso horário entre `date` retornado e exibição:** A API retorna `startsAt` e `endsAt` em UTC ISO e `date` (`YYYY-MM-DD`) calculado no `schedulingTimeZone` da organização. No frontend, usar `slot.date` para agrupamento e `format(new Date(slot.startsAt), 'HH:mm')` seguindo o mesmo padrão já usado em `AppointmentFormDialog`.
- **Risco de `WeekGridView` + botões na toolbar em larguras intermediárias (`md`):** Garantir `flexWrap="wrap"` e labels concisos no mobile (`Próximo` no `xs`, `Próximo horário` em `sm+`) para evitar quebra desordenada ou overflow horizontal.
