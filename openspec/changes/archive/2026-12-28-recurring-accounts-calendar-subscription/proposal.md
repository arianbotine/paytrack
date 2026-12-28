# Proposal

## Why

Atualmente o fluxo de contas recorrentes está desconectado da integração com o Google Calendar: usuários conectados não conseguem acompanhar vencimentos de séries recorrentes na sua agenda dedicada, novas ocorrências geradas por Lazy Catch-up não recebem lembretes e, ao cancelar ou excluir uma série, eventuais eventos vinculados ficam órfãos no Google Calendar. Introduzir um modelo de inscrição explícita por série recorrente — posterior à criação — permite oferecer lembretes contínuos e resilientes sem acoplar a criação da recorrência a falhas ou limites de taxa da API externa do Google.

## What Changes

- **Inscrição explícita em séries recorrentes (posterior à criação):** qualquer usuário autenticado da organização ativa (incluindo `VIEWER`) com Google Calendar ativo passa a poder se inscrever em uma série recorrente `ACTIVE` a partir da listagem web, configurando horário, antecedências e canal de alerta para gerar eventos nas ocorrências futuras em aberto.
- **Criação de recorrência mantida desacoplada:** criar uma conta recorrente continua sem disparar chamadas ao Google Calendar; no formulário de criação (`AccountFormDialog`), quando o usuário tiver Google Calendar conectado e selecionar o modo recorrente, é exibida apenas uma orientação discreta indicando que os lembretes podem ser ativados na listagem após criar a série.
- **Sincronização proativa e resiliente:** novas ocorrências materializadas pelo Lazy Catch-up (`INDEFINITE`), interações de leitura/edição/estorno em séries assinadas e a validação bilateral em `/integrations` passam a garantir proativamente a criação/atualização dos eventos no Google Calendar de forma não-bloqueante, mantendo ações manuais ("Sincronizar pendentes" na série e "Reenviar" na ocorrência) como fallback explícito para falhas.
- **Cancelamento de inscrição sem perder histórico:** ao cancelar a inscrição em uma série, o sistema remove a assinatura e exclui (best-effort) apenas os eventos no Google Calendar das ocorrências futuras em aberto (`dueDate >= hoje` e `status != PAID`), preservando eventos já pagos (`[PAGO]`) ou passados.
- **Limpeza de eventos no ciclo de vida da série e da conexão:** cancelar uma recorrência, excluir uma série inteira ou desconectar o Google Calendar passam a limpar as assinaturas correspondentes e remover (best-effort) os eventos associados no Google Calendar, eliminando alarmes órfãos.
- **Experiência agrupada desktop e mobile (`RecurrenceGroupRow`):** a linha/card de série recorrente e a lista expandida de ocorrências passam a exibir o status de inscrição/sincronização do Google Calendar e ações acessíveis (inclusive para `VIEWER`) para inscrever, sincronizar pendentes em caso de falha e cancelar inscrição.

## Capabilities

### New Capabilities
<!-- Nenhuma nova capability raiz; os requisitos estendem as capabilities existentes de lembretes do Google Calendar e contas recorrentes. -->

### Modified Capabilities
- `google-calendar-reminders`: adicionar requisitos de inscrição e cancelamento de inscrição por usuário em séries recorrentes `ACTIVE`, sincronização proativa (Lazy Catch-up, interações em séries assinadas e reconciliação bilateral em `/integrations`), fallback manual para falhas e limpeza de assinaturas na desconexão; complementar feedback visual e ações no agrupamento de séries recorrentes.
- `recurring-accounts`: atualizar o ciclo de vida de séries recorrentes (Lazy Catch-up, cancelamento irreversível, exclusão geral e visualização agrupada na web) para propagar lembretes a assinantes ativos sem bloquear operações financeiras, limpar eventos do Google Calendar ao remover contas futuras ou excluir a série e expor status/ações de lembrete na linha/card da série e ocorrências expandidas.

## Impact

- **Banco de dados (`backend/prisma/`):** nova tabela `recurrence_calendar_subscriptions` (`RecurrenceCalendarSubscription`) com migração Prisma versionada e isolamento por `organization_id`.
- **Backend (`backend/src/modules/integrations/google-calendar/` e `backend/src/modules/recurrences/`):** novos endpoints de inscrição, cancelamento de inscrição e sincronização manual de pendentes por série; repositório de assinaturas; gancho não-bloqueante no `RecurrenceMaterializationService`; captura e remoção best-effort de eventos no `CancelRecurrenceUseCase` e `DeleteRecurrenceUseCase`; extensão da reconciliação bilateral e desconexão; retorno do estado de assinatura na listagem de contas (`PayablesService` / `ReceivablesService`).
- **Frontend (`frontend/src/features/integrations/` e `frontend/src/shared/components/`):** diálogo de inscrição em série recorrente (reaproveitando o padrão responsivo e `fullScreen` mobile), dica discreta no `AccountFormDialog`, badges e ações de série/ocorrência no `RecurrenceGroupRow` (desktop e mobile) e hooks TanStack Query com invalidação das listagens.
