# Proposal

## Why

Atualmente, usuários conectados ao Google Calendar conseguem ativar e cancelar livremente os lembretes de séries recorrentes, mas para contas únicas e parceladas a integração é mão única: após adicionar os eventos à agenda, o menu da conta fica desabilitado sem opção de remoção. Permitir remover e re-adicionar livremente os lembretes futuros em aberto dessas contas traz paridade com o fluxo de recorrências, dá autonomia para o usuário gerenciar sua agenda pessoal e viabiliza ajustes rápidos (como remover e re-adicionar com novo horário ou antecedência).

## What Changes

- **Novo endpoint de remoção de lembretes por conta no backend:** adicionar `DELETE /integrations/google-calendar/accounts/:accountType/:accountId/reminders` para remover os vínculos locais e excluir (best-effort) no Google Calendar apenas os eventos de parcelas futuras em aberto (`dueDate >= hoje` e `status != PAID`) do usuário autenticado na organização ativa, preservando intactos os eventos já quitados (`[PAGO]`) e de vencimentos passados.
- **Propagação segura no acréscimo de parcelas:** ajustar `scheduleForAppendedInstallments` para propagar lembretes para novas parcelas apenas para usuários que ainda possuam ao menos um vínculo em aberto na conta, evitando reativar lembretes automaticamente quando só restar histórico de parcelas já quitadas.
- **Derivação de estado separando vínculos futuros removíveis de histórico:** atualizar `deriveAccountCalendarState` e o mapeamento de ações de menu em `accountCalendarState.ts` para distinguir vínculos futuros em aberto removíveis de registros históricos (pagos ou vencidos), habilitando a remoção e a re-adição livre sem falsos positivos.
- **Ação de remoção no menu `⋮` e diálogo de confirmação (desktop e mobile web):** substituir o item morto/desabilitado no estado `synced` pela ação ativa **"Remover do Google Calendar"** e exibi-la também junto às ações existentes nos estados `partial`, `error` e `reauth_required` sempre que houver lembretes futuros em aberto vinculados, com confirmação via `ConfirmDialog` no mesmo padrão das séries recorrentes.

## Capabilities

### New Capabilities

_(Nenhuma — a mudança estende a capacidade existente de lembretes do Google Calendar.)_

### Modified Capabilities

- `google-calendar-reminders`: adicionar requisito de remoção livre de lembretes futuros em aberto em contas únicas e parceladas (com preservação de histórico pago/passado e possibilidade de re-adição imediata), ajustar o requisito de feedback visual no nível da conta para refletir a ação ativa de remoção no menu `⋮` (desktop e mobile web) e refinar o comportamento de propagação ao acrescentar novas parcelas.

## Impact

- **Backend:** `backend/src/modules/integrations/google-calendar/` (`google-calendar.controller.ts`, `calendar-reminder-sync.service.ts`, `dto/google-calendar.dto.ts` e testes unitários) e `backend/src/infrastructure/database/repositories/calendar-reminder-events.repository.ts`. Sem alterações no schema Prisma nem migrações de banco.
- **Frontend (Web desktop e mobile web):** `frontend/src/features/integrations/` (`services/integrationsService.ts`, `hooks/useGoogleCalendarIntegration.ts`, `utils/accountCalendarState.ts` e testes), `frontend/src/shared/components/` (`AccountsTable.tsx`, `MobileAccountCardActions.tsx`, `MobileOverflowActionsMenu.tsx`) e páginas `PayablesPage.tsx` e `ReceivablesPage.tsx`.
- **Multi-tenancy e permissões:** operação estritamente isolada por `organizationId` e `userId` derivados do token autenticado, disponível para qualquer membro da organização (incluindo `VIEWER`), espelhando a adesão e o cancelamento em recorrências.
