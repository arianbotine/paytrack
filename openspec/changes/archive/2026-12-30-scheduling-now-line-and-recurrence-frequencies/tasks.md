# Tasks

## 1. Schema e Migração Prisma (Frequências de Série)

- [x] 1.1 Adicionar os enums `AppointmentSeriesFrequency` (`WEEKLY`, `BIWEEKLY`, `MONTHLY`) e `AppointmentSeriesMonthlyMode` (`DAY_OF_MONTH`, `NTH_WEEKDAY_OF_MONTH`) e as colunas `frequency` (`@default(WEEKLY)`) e `monthlyMode` (opcional) em `AppointmentSeries` no `backend/prisma/schema.prisma`, criando a migração Prisma versionada e verificando `npx prisma validate` e `npx prisma generate`.

## 2. Backend — Cálculo e API de Recorrência Quinzenal e Mensal

- [x] 2.1 Evoluir `backend/src/modules/appointments/utils/series.utils.ts` (`validateSeriesRule`, `computeSeriesSearchWindow`, `evaluateSeriesOccurrences`) para suportar `WEEKLY`, `BIWEEKLY` (com paridade ancorada na semana de `startDate`), `MONTHLY` (`DAY_OF_MONTH` com clamp de fim de mês e `NTH_WEEKDAY_OF_MONTH`) e janela de varredura dinâmica por frequência, verificando com testes unitários cobrindo semanas alternadas, meses curtos (28/29/30/31), 5ª ocorrência do dia da semana e compensação de conflitos.
- [x] 2.2 Atualizar DTOs em `backend/src/modules/appointments/dto/appointment.dto.ts` (`PreviewAppointmentSeriesDto`, `CreateAppointmentSeriesDto`) e `backend/src/modules/appointments/appointments.service.ts` (criação, prévia, extensão mantendo a âncora `series.startDate`, e `seriesSummarySelect`), verificando com `cd backend && npm test -- appointments` e `npm run build`.

## 3. Frontend — Linha de Momento Atual ("Agora") na Agenda

- [x] 3.1 Criar hook `useCurrentTime` no fuso horário da organização (atualização a cada 60s) e utilitários de formatação/posicionamento, verificando com testes unitários de fuso horário e janela visível (`07:00–20:59`).
- [x] 3.2 Implementar o indicador visual de momento atual em `frontend/src/features/appointments/components/CalendarViews.tsx` nas visões `WeekGridView` (restrito à coluna de hoje + pílula `HH:mm` na régua), `DayTimelineView` (desktop e mobile web + scroll inicial opcional até a hora atual) e `AppointmentListView` (divisor `Agora • HH:mm`), seguindo os critérios de contraste WCAG 2.1 AA e modo Operate da skill `impeccable`, verificando visualmente nos temas claro/escuro e sem bloquear cliques.

## 4. Frontend — Seleção e Exibição de Frequências Quinzenal e Mensal

- [x] 4.1 Atualizar `frontend/src/features/appointments/types/index.ts`, `services/appointmentsService.ts`, `AppointmentFormDialog.tsx` (seletor `Semanal` / `Quinzenal` / `Mensal`, microcopy para quinzenal e opções dinâmicas derivadas da `startDate` para mensal) e `AppointmentDetailDrawer.tsx` (resumo legível da frequência/regra da série), verificando `cd frontend && npm run build`.

## 5. Verificação Integrada

- [x] 5.1 Executar build e testes relevantes de backend e frontend (`cd backend && npm run build && npm test -- appointments` e `cd frontend && npm run build`) e validar fluxos de linha "Agora" e criação/extensão de séries quinzenais e mensais.
