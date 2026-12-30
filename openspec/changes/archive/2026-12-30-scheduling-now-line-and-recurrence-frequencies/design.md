# Design: Linha de Momento Atual e Frequências de Recorrência na Agenda

## Context

Veja `proposal.md` para motivação e escopo. Hoje a Agenda web (`frontend/src/features/appointments/components/CalendarViews.tsx`) renderiza `WeekGridView` e `DayTimelineView` com faixas de 1 hora (`07:00` a `20:00`) de altura variável conforme o conteúdo da célula. No backend (`backend/prisma/schema.prisma` e `backend/src/modules/appointments/utils/series.utils.ts`), `AppointmentSeries` armazena apenas `weekdays: Int[]` e varre dias consecutivos com limite fixo `MAX_SERIES_SCAN_DAYS = 730`, gerando apenas séries semanais.

## Goals / Non-Goals

**Goals:**
- Entregar o indicador visual de momento atual aderente ao modo **Operate** (`impeccable`), com alta legibilidade nos temas claro/escuro e sem interferir na interação de cards ou slots.
- Suportar `WEEKLY`, `BIWEEKLY` e `MONTHLY` (`DAY_OF_MONTH` e `NTH_WEEKDAY_OF_MONTH`) em `AppointmentSeries` com retrocompatibilidade total para séries existentes (default `WEEKLY`).
- Garantir precisão de fuso horário da organização (`organization.timeZone`, fallback `America/Sao_Paulo`) tanto no relógio da linha "Agora" quanto na geração/extensão de séries.

**Non-Goals:**
- Reescrever a grade semanal/diária para um canvas absoluto de altura fixa em pixels por minuto.
- Alterar o modelo de 1 cliente por agendamento (tratado na change independente `scheduling-multi-customer-appointments`).
- Adicionar recorrência customizada arbitrária ("a cada N dias/semanas") além de Semanal, Quinzenal e Mensal.

## Decisions

### 1. Renderização da linha "Agora" em linhas de altura variável
- **Decisão:** Criar um hook leve `useCurrentTime(timeZone, intervalMs = 60_000)` que devolve `{ hour, minute, formattedTime, dateKey }` no fuso da organização. Na `WeekGridView` e `DayTimelineView`, a célula correspondente à `(hoje, horaAtual)` recebe `position: 'relative'` e renderiza um overlay absoluto (`pointerEvents: 'none'`, `top: `${(minute / 60) * 100}%``) com linha de `2px` em `error.main`, halo sutil (`0 0 0 1px` na cor de fundo da superfície) e ponto circular de `7px` à esquerda; na régua lateral de horas da linha atual, exibe-se uma pílula compacta `HH:mm` em `tabular-nums`. Na `AppointmentListView`, insere-se um divisor discreto `Agora • HH:mm` antes do primeiro agendamento com `startsAt >= now` (ou ao final se todos os do dia atual já passaram e houver agendamentos de hoje).
- **Alternativa considerada:** Converter a grade inteira para posicionamento absoluto em pixels por minuto. Rejeitada por alto risco de regressão visual nos cards com chips financeiros e empilhamento de cancelados/ativos.

### 2. Modelagem de frequência em `AppointmentSeries`
- **Decisão:** Adicionar os enums Prisma `AppointmentSeriesFrequency` (`WEEKLY`, `BIWEEKLY`, `MONTHLY`) com `@default(WEEKLY)` e `AppointmentSeriesMonthlyMode` (`DAY_OF_MONTH`, `NTH_WEEKDAY_OF_MONTH`, opcional/nullable quando não `MONTHLY`) em `AppointmentSeries`. Para `MONTHLY`, `weekdays` pode ficar vazio (`[]`) no banco ou manter opcionalidade validada no DTO conforme `frequency`.
- **Cálculo de paridade quinzenal (`BIWEEKLY`):** Anchor na semana de segunda-feira (ISO) da `startDate`. Uma data candidata `cursor` pertence a uma semana ativa quando `Math.floor(diffDaysFromAnchorWeekStart / 7) % 2 === 0` e `weekdaySet.has(cursor.getUTCDay())`. Para extensão de série (`extendSeries`), mantém-se a `startDate` original da série como âncora de paridade da semana, começando a varredura no dia seguinte à última ocorrência existente — evitando deslocamento de semana ao estender.
- **Cálculo mensal (`MONTHLY`):**
  - `DAY_OF_MONTH`: usa `startDate.day` como alvo; em meses com menos dias, faz clamp para o último dia do mês (`Math.min(targetDay, daysInMonth)`), alinhado ao padrão já consolidado em `AccountRecurrence`.
  - `NTH_WEEKDAY_OF_MONTH`: deriva `weekday` e `nth` (`1..4` ou `5` tratado como última ocorrência do dia da semana no mês) diretamente da `startDate`, aplicando mês a mês.
- **Janela de varredura (`MAX_SERIES_SCAN_DAYS`):** substituir o limite fixo de `730` dias por função dependente da frequência (`WEEKLY`: `730`, `BIWEEKLY`: `1500`, `MONTHLY`: `3700` dias — cobrindo até 100 sessões mensais com margem para compensação de conflitos).

### 3. UX do seletor de frequência no `AppointmentFormDialog`
- **Decisão:** Exibir um `ToggleButtonGroup` compacto (`Semanal`, `Quinzenal`, `Mensal`) logo no topo do bloco de recorrência.
  - Em `Semanal` e `Quinzenal`, mantém os chips de dias da semana (`Dom..Sáb`), com microcopy auxiliar em `Quinzenal` (`"Repete semana sim, semana não a partir da data inicial"`).
  - Em `Mensal`, oculta os chips semanais e apresenta um `RadioGroup` dinâmico derivado da `startDate` selecionada (ex.: `"Todo dia 15 do mês"` vs `"Toda 3ª terça-feira do mês"`), eliminando conta mental e estados inválidos.

## Risks / Trade-offs

- **[Linha "Agora" sobrepondo texto de card em célula cheia]** → Usar `pointer-events: none`, espessura contida (`2px`) com halo da cor de superfície e `z-index` moderado para preservar contraste e legibilidade sem bloquear cliques.
- **[Paridade quinzenal na extensão da série]** → Se a extensão ancorasse na data da última sessão em vez da `startDate` original da série, datas compensadas ou puladas poderiam inverter a semana par/ímpar. Mitigação: sempre ancorar a paridade na `series.startDate` persistida.
- **[Consultas amplas no modo mensal]** → Janela de até ~10 anos na consulta de bloqueios/conflitos. Mitigação: a consulta usa índice existente `(organizationId, status, startsAt)` e o cálculo só busca o horizonte real necessário para `occurrenceCount` ou `endDate`.

## Migration Plan

1. Criar migração Prisma aditiva em `backend/prisma/migrations/` adicionando `AppointmentSeriesFrequency`, `AppointmentSeriesMonthlyMode` e colunas `frequency` (`DEFAULT 'WEEKLY' NOT NULL`) e `monthly_mode` (`NULL`) em `appointment_series`.
2. Deploy compatível sem downtime: registros antigos assumem automaticamente `frequency = 'WEEKLY'` e `monthly_mode = NULL`.
3. Rollback simples via remoção das colunas/enums caso necessário antes de criar séries quinzenais/mensais.
