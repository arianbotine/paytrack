# Tasks

## 1. Backend — Consulta multi-dia de próximos horários disponíveis

- [x] 1.1 Adicionar `findNextAvailableSlots` em `backend/src/modules/appointments/utils/availability.utils.ts` reaproveitando `computeAvailableSlots` com filtro estrito de horários passados (`> anchorUtc`) e horizonte máximo de dias; validar com novos casos em `availability.utils.spec.ts` cobrindo dia corrente, pulo de dias bloqueados/lotados, fuso horário e retorno vazio sem expediente ou no fim do horizonte.
- [x] 1.2 Adicionar `NextAvailabilityQueryDto` em `backend/src/modules/appointments/dto/appointment.dto.ts` (com `durationMinutes`, `limit`, `from`, `horizonDays`, `excludeAppointmentId`), implementar `getNextAvailableSlots` em `appointments.service.ts` com query única para o horizonte e filtro por `organizationId` (e `id != excludeAppointmentId` quando informado), e expor `GET /appointments/availability/next` em `appointments.controller.ts` antes de rotas parametrizadas; verificar com testes em `appointments.service.spec.ts`.
- [x] 1.3 Executar `cd backend && npm test -- appointments && npm run build` e confirmar compilação e aprovação de todos os testes unitários do módulo.

## 2. Frontend — Tipos, serviço e hook de próximos horários

- [x] 2.1 Atualizar `frontend/src/features/appointments/types.ts`, `services/appointmentsService.ts` e `hooks/useAppointments.ts` com `NextAvailableSlot`, `NextAvailabilitySlotsResponse`, `getNextAvailableSlots` e `useNextAvailableSlots` (com `enabled` sob demanda); validar que o build TypeScript reconhece os novos contratos.

## 3. Frontend — Componentes de UX (desktop e mobile web)

- [x] 3.1 Ler `.agents/skills/impeccable/reference/craft-floor.md` antes das edições de UI e criar `frontend/src/features/appointments/components/PeriodDatePicker.tsx` substituindo o `periodLabel` estático por trigger explícito com `DateCalendar` em `Popover` (desktop) e `Dialog` (mobile web), destaque da semana ativa quando `activeView === 'week'`, navegação por mês/ano e atalhos `Hoje`, `+7 dias`, `+30 dias` e `Próximo mês`.
- [x] 3.2 Criar `frontend/src/features/appointments/components/NextAvailableSlotsPopover.tsx` exibindo os próximos horários livres agrupados por dia com rótulos relativos (`Hoje`, `Amanhã`, data formatada) em `Popover` (desktop) e `Dialog` adaptado (mobile web), cobrindo estados de loading, erro com retry, sem expediente (com atalho para `Disponibilidade`) e horizonte vazio.
- [x] 3.3 Integrar `PeriodDatePicker` e a ação `Próximo horário` (visível apenas para `OWNER`/`ADMIN`, abrindo `AppointmentFormDialog` pré-preenchido ao selecionar um slot) em `frontend/src/features/appointments/pages/AppointmentsPage.tsx`, garantindo paridade no mobile web e ausência de overflow horizontal.
- [x] 3.4 Integrar a busca sob demanda de próximos horários disponíveis em `frontend/src/features/appointments/components/AppointmentFormDialog.tsx` **exclusivamente** nos fluxos de remarcação (`isEditing || isReschedulingAsNew`), respeitando a duração atual e `excludeAppointmentId` (na edição de ativo), atualizando `Data`, `Início` e `Término` ao clicar em um slot e mantendo o bloco omitido na criação comum.

## 4. Verificação integrada

- [x] 4.1 Executar `cd frontend && npm run build && npm run lint:check` e confirmar build limpo sem erros de tipo ou lint nos arquivos alterados.
- [ ] 4.2 Verificar visualmente os fluxos em desktop e viewport mobile (ou testes/inspeção de tela com a skill `impeccable`): salto de data por calendário/atalhos, destaque da semana, overlay `Próximo horário` pré-preenchendo cadastro, remarcação com próximos horários livres preservando duração e ausência do bloco na criação comum.

## Workflow follow-up

- Arquivar a change após validação e revisão concluídas.
