# Proposal

## Why

O uso cotidiano da Agenda evidenciou três oportunidades diretas de melhoria na usabilidade dos fluxos de criação, edição e gestão de status dos agendamentos: (1) a ação `Cancelar` fica separada no rodapé do Drawer enquanto `Confirmar`, `Concluir` e `Faltou` estão no bloco de status, fragmentando a descoberta das transições; (2) o formulário restringe a duração a uma lista fixa (`15` a `120` min) com o campo `Término` travado, dificultando atendimentos com durações específicas e sobrescrevendo durações fora da lista ao editar; e (3) criar agendamentos em horários anteriores ao momento atual não exibe qualquer sinalização, aumentando o risco de erros acidentais de data/hora.

## What Changes

- **Agrupamento de `Cancelar` no bloco de status (`AppointmentDetailDrawer`)**: mover o botão `Cancelar` do rodapé para a seção **Atualizar status**, posicionado junto com `Concluir` e `Faltou` (quando exibido), com estilo contido (`outlined`, `error` e ícone discreto) e mantendo o diálogo de confirmação de cancelamento. O rodapé passa a concentrar apenas a ação estrutural (`Editar / Remarcar` ou `Remarcar em novo horário`).
- **Duração com atalhos rápidos + entrada livre e `Término` editável (`AppointmentFormDialog` e `AvailabilityQueryDto`)**: substituir o seletor fixo de duração por um campo numérico `Duração (min)` (`5` a `480` min) acompanhado de chips de atalho rápido (`15 min`, `30 min`, `45 min`, `1h`, `1h30`, `2h`) e destravar o campo `Término` com sincronização bidirecional entre `Início`, `Duração` e `Término`. Ajustar o limite mínimo de `durationMinutes` na consulta de horários livres (`GET /appointments/available-slots`) de `15` para `5` minutos.
- **Sinalização inline para agendamentos em horário passado (`AppointmentFormDialog`)**: exibir um `Alert` (`severity="warning"`) objetivo e de fácil leitura logo abaixo dos campos de data/horário sempre que o início escolhido for anterior ao momento atual, orientando o usuário sem exigir checkbox adicional e sem bloquear a confirmação. Na edição, o aviso é exibido apenas se o usuário alterar a data/hora para um horário passado diferente do original.

## Capabilities

### New Capabilities

_(Nenhuma nova capacidade — a mudança refina a experiência operacional de uma capacidade existente.)_

### Modified Capabilities

- `customer-scheduling`: suportar seleção de duração por atalhos rápidos ou valor livre (com `Término` editável e sincronizado) e consulta de horários livres a partir de `5` minutos; exibir aviso inline objetivo (sem bloqueio nem checkbox) ao agendar em horário anterior ao momento atual; e agrupar a ação `Cancelar` no bloco de transições de status junto com `Concluir` e `Faltou` no Drawer de detalhes.

## Impact

- **Frontend**:
  - `frontend/src/features/appointments/components/AppointmentDetailDrawer.tsx` (mover `Cancelar` para o bloco **Atualizar status** com paridade visual junto a `Concluir`/`Faltou`, mantendo o diálogo de confirmação e simplificando o rodapé).
  - `frontend/src/features/appointments/components/AppointmentFormDialog.tsx` (campo numérico `Duração (min)` + chips de atalho rápido, campo `Término` editável bidirecional com validação, debounce na consulta de slots livres para duração personalizada e `Alert` inline de aviso para horário anterior ao momento atual).
- **Backend**:
  - `backend/src/modules/appointments/dto/appointment.dto.ts` (reduzir `@Min(15)` para `@Min(5)` em `AvailabilityQueryDto.durationMinutes`, mantendo `@Max(480)`).
  - Testes unitários correspondentes em `backend/src/modules/appointments/appointments.service.spec.ts` ou validação de DTO se aplicável.
- **Banco de dados**: nenhuma alteração no `schema.prisma` nem migração necessária.
