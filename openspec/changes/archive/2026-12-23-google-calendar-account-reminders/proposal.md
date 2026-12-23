# Proposal

## Why

Atualmente, no PayTrack, apenas o usuário que cria uma conta a pagar ou a receber consegue registrar lembretes de vencimento no Google Calendar, e o indicador visual de sincronização só aparece ao expandir as parcelas individualmente. Em equipes financeiras multi-usuário, outros membros da organização (incluindo contadores e visualizadores) também precisam acompanhar vencimentos de contas existentes — individualmente ou em lote — em suas próprias agendas sem recriar lançamentos, sem agendar parcelas já vencidas e com feedback visual imediato no nível da conta para evitar lembretes duplicados.

## What Changes

- **Adesão a lembretes por conta existente e em lote (backend):** adicionar endpoints autenticados para que qualquer usuário membro da organização ativa (`OWNER`, `ADMIN`, `ACCOUNTANT` ou `VIEWER`) com Google Calendar ativo registre lembretes para uma conta ou para múltiplas contas a pagar/receber selecionadas em sua agenda dedicada `"PayTrack — Vencimentos"`.
- **Filtro de parcelas futuras em aberto e idempotência:** agendar eventos apenas para parcelas da conta que ainda não venceram (`!isOverdue(dueDate)`, ou seja, vencimento hoje ou futuro), não estão quitadas (`status !== 'PAID'`) e ainda não possuem vínculo de lembrete para o usuário solicitante — ignorando parcelas vencidas, quitadas ou já vinculadas.
- **Processamento resiliente em lote:** ao processar múltiplas contas de uma só vez, falhas em uma conta (ex.: erro da Google Calendar API ou falha parcial em parcelas) não interrompem nem revertem as demais contas bem-sucedidas; a resposta reporta o resultado por conta para sinalizar exatamente quais falharam e permitir nova tentativa apenas para as contas com erro.
- **Replicação para seguidores ao acrescentar parcelas:** estender o acréscimo de parcelas em contas existentes para gerar lembretes das novas parcelas futuras não apenas para o autor da edição, mas para todos os usuários da organização que já acompanham aquela conta no Google Calendar.
- **Feedback visual no nível da conta (frontend web):** exibir indicador claro na linha desktop e no card mobile web de contas a pagar e a receber mostrando se a conta já está integrada ao Google Calendar do usuário logado (integrada, parcial, erro/reconexão necessária ou disponível para adicionar), sem exigir expandir as parcelas.
- **Fluxo de configuração individual e em lote (frontend web):** disponibilizar ação **"Adicionar ao Google Calendar"** tanto por conta quanto na barra flutuante de seleção múltipla (`BatchSelectionBar`, acessível também para `VIEWER` com integração ativa), abrindo diálogo compacto pré-preenchido com as preferências padrão (`/integrations`), exibindo resumo de parcelas futuras elegíveis vs. ignoradas, permitindo confirmar em 1 clique ou personalizar horário/antecedências/canal e oferecendo reenvio direcionado apenas para contas que falharem no lote.

### Fora de escopo

- Remoção manual de lembretes por conta (a remoção de eventos continua ocorrendo apenas na exclusão da conta/parcela ou ao desconectar a integração em `/integrations`).
- Aplicativo mobile (`mobile/` e `bff-mobile/`).
- Alterações de schema/migração de banco de dados (a modelagem atual de `user_google_calendar_connections` e `calendar_reminder_events` já suporta múltiplos usuários por conta e parcela).

## Capabilities

### New Capabilities

<!-- Nenhuma nova capability: o comportamento amplia diretamente a capability existente `google-calendar-reminders`. -->

### Modified Capabilities

- `google-calendar-reminders`: adicionar requisitos de adesão a lembretes em contas existentes (individual e em lote com processamento resiliente por conta) por qualquer membro da organização, feedback visual no nível da conta na listagem web e propagação de novas parcelas acrescentadas para todos os seguidores ativos da conta.

## Impact

- **Backend (`backend/`):**
  - `src/modules/integrations/google-calendar/` (`GoogleCalendarController`, `CalendarReminderSyncService`, DTOs de adesão individual e em lote e testes unitários).
  - `src/infrastructure/database/repositories/calendar-reminder-events.repository.ts` (consulta de seguidores ativos por conta para acréscimo de parcelas).
  - `src/modules/payables/payables.service.ts` e `src/modules/receivables/receivables.service.ts` (chamada de propagação para seguidores ao acrescentar parcelas).
- **Frontend Web (`frontend/`):**
  - `src/features/integrations/` (`integrationsService.ts`, `useGoogleCalendarIntegration.ts`, utilitário de estado da conta, componente de badge no nível da conta e diálogo compacto de agendamento individual/em lote com tratamento resiliente de falhas parciais).
  - `src/shared/components/AccountsTable.tsx`, `src/shared/components/BatchSelectionBar.tsx`, `src/shared/components/MobileAccountCardActions.tsx`, `src/features/payables/pages/PayablesPage.tsx` e `src/features/receivables/pages/ReceivablesPage.tsx` (status visual na linha/card, seleção múltipla acessível também para `VIEWER` com Google Calendar conectado e ação em lote na barra flutuante).
