# Tasks

## 1. Backend — Suporte a durações curtas na consulta de horários livres

- [x] 1.1 Atualizar `AvailabilityQueryDto.durationMinutes` em `backend/src/modules/appointments/dto/appointment.dto.ts` de `@Min(15)` para `@Min(5)` (mantendo `@Max(480)` e documentação Swagger correspondente) e adicionar/atualizar cobertura em `backend/src/modules/appointments/appointments.service.spec.ts` para consulta de slots com duração curta personalizada; verificar com `cd backend && npm test -- appointments.service.spec.ts`

## 2. Frontend — Agrupamento da ação `Cancelar` no Drawer de detalhes (`impeccable`)

- [x] 2.1 Ler `.agents/skills/impeccable/reference/craft-floor.md` e atualizar `frontend/src/features/appointments/components/AppointmentDetailDrawer.tsx` para mover o botão `Cancelar` do rodapé para o bloco **Atualizar status** ao lado de `Confirmar`, `Concluir` e `Faltou` (com `variant="outlined"`, `color="error"`, ícone `CancelOutlinedIcon` e `size="small"`), mantendo o diálogo de confirmação de cancelamento e deixando o rodapé dedicado apenas a `Editar / Remarcar` ou `Remarcar em novo horário`; verificar com `cd frontend && npm run build`

## 3. Frontend — Duração flexível e aviso de horário passado no formulário (`impeccable`)

- [x] 3.1 Atualizar `frontend/src/features/appointments/components/AppointmentFormDialog.tsx` para substituir o seletor fixo de duração por campo numérico `Duração (min)` (`5` a `480` min) + chips de atalho rápido (`15 min`, `30 min`, `45 min`, `1h`, `1h30`, `2h`) + campo `Término` editável com sincronização bidirecional (`Início` <-> `Duração` <-> `Término`), preservação de durações personalizadas ao editar, validação clara em português (incluindo limite do mesmo dia `<= 23:59` e faixa `5`–`480` min) e debounce na consulta de `useAvailableSlots`; verificar com `cd frontend && npm run build`
- [x] 3.2 Adicionar em `frontend/src/features/appointments/components/AppointmentFormDialog.tsx` o `Alert` inline (`severity="warning"`) objetivo e sem checkbox quando o horário de início selecionado for anterior ao momento atual (exibido na criação/remarcação como novo e na edição apenas quando o usuário alterar a data/hora para um horário passado diferente do original), preservando ergonomia mobile (`16px`, sem overflow horizontal); verificar com `cd frontend && npm run build`

## 4. Verificação integrada

- [x] 4.1 Executar validações finais de backend (`cd backend && npm run build && npm test -- appointments.service.spec.ts`) e frontend (`cd frontend && npm run build`) e confirmar que não há erros de compilação nem regressões nos testes
