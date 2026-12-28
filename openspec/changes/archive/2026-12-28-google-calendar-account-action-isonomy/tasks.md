# Tasks

## 1. Helpers puros de apresentação do menu (`accountCalendarState.ts`)

- [x] 1.1 Criar `getAccountCalendarMenuAction` e `getRecurrenceCalendarMenuAction` em `frontend/src/features/integrations/utils/accountCalendarState.ts` cobrindo todos os estados da matriz de `design.md` (`!configured`, `DISCONNECTED`, `REAUTH_REQUIRED`, `available`, `partial`, `error`, `synced`, `ineligible` com singular/plural e `CANCELLED` em séries recorrentes). Verificar com testes unitários cobrindo cada estado.
- [x] 1.2 Expandir `frontend/src/features/integrations/utils/accountCalendarState.test.ts` com casos para `getAccountCalendarMenuAction` e `getRecurrenceCalendarMenuAction` e confirmar execução verde via `cd frontend && npm test -- accountCalendarState`.

## 2. Isonomia nos menus de contas comuns (desktop e mobile web)

- [x] 2.1 Atualizar `frontend/src/shared/components/MobileOverflowActionsMenu.tsx` e `frontend/src/shared/components/MobileAccountCardActions.tsx` para suportar `calendarHelperText`, `calendarDisabled` e ícone/cor conforme ação (`schedule`, `connect`, `reconnect`, `none`), evitando exibir item desabilitado como botão primário no card mobile. Verificar visualmente e por checagem de tipos/build.
- [x] 2.2 Atualizar `frontend/src/shared/components/AccountsTable.tsx` para usar `getAccountCalendarMenuAction` tanto no menu `⋮` desktop quanto nos cards mobile, garantindo que o botão `⋮` apareça sempre que houver ação do Google Calendar (`configured: true`), mantendo `primary` + `secondary` legível sem tooltip e navegando para `/integrations` na mesma aba para `connect`/`reconnect`. Verificar que contas `ineligible`, `synced`, `DISCONNECTED` e `REAUTH_REQUIRED` exibem o motivo claro no menu.

## 3. Isonomia nos menus de séries recorrentes

- [x] 3.1 Atualizar `frontend/src/shared/components/RecurrenceGroupRow.tsx` (desktop e mobile web) para usar `getRecurrenceCalendarMenuAction`, exibindo item desabilitado com `"Séries canceladas não aceitam novos lembretes"` para séries `CANCELLED` sem inscrição e ações `"Conectar Google Calendar"` / `"Reconectar Google Calendar"` quando a conexão não estiver ativa (mantendo `Sincronizar pendentes` e `Cancelar inscrição` quando inscrito). Verificar em ambos os viewports.

## 4. Integração nas páginas e validação final

- [x] 4.1 Revisar `frontend/src/features/payables/pages/PayablesPage.tsx` e `frontend/src/features/receivables/pages/ReceivablesPage.tsx` para garantir que `calendarStatus` seja sempre repassado à tabela e que a descoberta/reconexão funcione sem depender de `isCalendarActive` (mantendo seleção em lote inalterada). Verificar que o usuário `DISCONNECTED` vê o menu informativo sem badges na linha/card.
- [x] 4.2 Executar validação do frontend (`cd frontend && npm run build`) e checar contraste/ergonomia mobile web dos novos `MenuItem` desabilitados seguindo `.agents/skills/impeccable/reference/craft-floor.md` antes de concluir a implementação.

## Workflow follow-up

- Implementar as tarefas após sair do modo explore (`/openspec-apply-change`).
- Arquivar o change após revisão e validação (`/openspec-archive-change`).
