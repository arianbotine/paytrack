# Design

## Context

Veja `proposal.md` para motivação e escopo.

Hoje o frontend já deriva os estados de calendário em `frontend/src/features/integrations/utils/accountCalendarState.ts`:
- `deriveAccountCalendarState` retorna `hidden | synced | partial | error | reauth_required | available | ineligible`, junto com `skippedPaidCount`, `skippedOverdueCount`, `alreadyLinkedCount`, `eligibleCount`, `failedCount` e `reauthCount`.
- `deriveRecurrenceCalendarState` retorna `hidden | unsubscribed | synced | pending | error | reauth_required`.

Porém, `AccountsTable.tsx`, `MobileAccountCardActions.tsx`, `MobileOverflowActionsMenu.tsx` e `RecurrenceGroupRow.tsx` ocultam o item sempre que `canSchedule` / `canSubscribe` é `false`, e `PayablesPage.tsx` / `ReceivablesPage.tsx` só passam `onAddCalendarReminder` quando `isCalendarActive === true`.

## Goals / Non-Goals

**Goals:**
- Centralizar a lógica de apresentação (rótulo, subtítulo explicativo, habilitado/desabilitado e tipo de ação) em helpers puros testáveis em `accountCalendarState.ts`.
- Garantir que o menu `⋮` de contas comuns e séries recorrentes sempre exiba o item do Google Calendar quando `calendarStatus?.configured === true`, no desktop e no mobile web.
- Não depender de hover/tooltip para explicar por que a ação está indisponível.
- Preservar linhas e cards limpos (sem badges em toda linha quando `DISCONNECTED`).

**Non-Goals:**
- Não alterar endpoints de backend, BFF, schema Prisma ou app mobile nativo (`mobile/`).
- Não alterar a lógica de seleção em lote (`BatchSelectionBar.tsx`) nesta mudança.
- Não criar modais extras para explicar inelegibilidade.

## Decisions

### 1. Helpers puros de apresentação de ação no menu (`accountCalendarState.ts`)
Em vez de espalhar condicionais JSX por `AccountsTable`, `MobileOverflowActionsMenu` e `RecurrenceGroupRow`, criar duas funções puras:
- `getAccountCalendarMenuAction(state, calendarStatus)` → retorna `null` (quando `!calendarStatus?.configured`) ou `{ label, helperText?, disabled, action: 'schedule' | 'connect' | 'reconnect' | 'none', color?: 'primary' | 'warning' | 'action' }`.
- `getRecurrenceCalendarMenuAction(state, recurrenceStatus, calendarStatus)` → mesmo contrato para séries recorrentes (`action: 'subscribe' | 'connect' | 'reconnect' | 'none'`).

**Alternativa considerada:** duplicar `if/else` nos menus desktop e mobile. Rejeitada porque já causou divergências e dificulta testes unitários.

### 2. Matriz de estados para contas comuns

| Estado | `label` | `helperText` | `disabled` | `action` |
|---|---|---|---|---|
| `!configured` | *(oculto)* | — | — | — |
| `DISCONNECTED` | `Conectar Google Calendar` | `Conecte sua conta para receber lembretes` | `false` | `connect` (`/integrations`) |
| `REAUTH_REQUIRED` | `Reconectar Google Calendar` | `Sua conexão expirou; reconecte em Integrações` | `false` | `reconnect` (`/integrations`) |
| `available` | `Adicionar ao Google Calendar` | — | `false` | `schedule` |
| `partial` | `Sincronizar parcelas restantes` | `{synced} na agenda · {eligible} futura(s) elegível(is)` | `false` | `schedule` |
| `error` + elegíveis | `Sincronizar parcelas restantes` | `{failed} com falha · {eligible} futura(s) elegível(is)` | `false` | `schedule` |
| `error` sem elegíveis | `Google Calendar` | `{failed} lembrete(s) com falha. Expanda para reenviar` | `true` | `none` |
| `synced` | `Google Calendar` | `Todas as parcelas futuras já estão na sua agenda` | `true` | `none` |
| `ineligible` (só pagas) | `Adicionar ao Google Calendar` | `Todas as parcelas já estão quitadas` | `true` | `none` |
| `ineligible` (só vencidas) | `Adicionar ao Google Calendar` | `Apenas parcelas a vencer podem ser adicionadas` | `true` | `none` |
| `ineligible` (pagas + vencidas) | `Adicionar ao Google Calendar` | `Nenhuma parcela futura ({paid} paga(s), {overdue} vencida(s))` | `true` | `none` |

*(No singular/plural, formatar corretamente em português.)*

### 3. Matriz de estados para séries recorrentes

| Estado | `label` | `helperText` | `disabled` | `action` |
|---|---|---|---|---|
| `!configured` | *(oculto)* | — | — | — |
| `CANCELLED` (sem inscrição) | `Ativar lembretes no Google Calendar` | `Séries canceladas não aceitam novos lembretes` | `true` | `none` |
| `DISCONNECTED` (sem inscrição) | `Conectar Google Calendar` | `Conecte sua conta para receber lembretes` | `false` | `connect` |
| `REAUTH_REQUIRED` (sem inscrição) | `Reconectar Google Calendar` | `Sua conexão expirou; reconecte em Integrações` | `false` | `reconnect` |
| `unsubscribed` (`ACTIVE` + `ACTIVE`) | `Ativar lembretes no Google Calendar` | — | `false` | `subscribe` |
| `synced` / `pending` / `error` | Manter `Sincronizar pendentes` (quando aplicável) e `Cancelar inscrição no Calendar` | Indicação de status no próprio chip / subtítulo | `false` | existente |

### 4. `MenuItem` desabilitado com `ListItemText` (`primary` + `secondary`)
No MUI, `MenuItem disabled` continua renderizando `primary` e `secondary` de forma legível, mantendo área de toque `>= 44px` no mobile web e contraste adequado. Isso evita tooltips dependentes de hover e elimina modais intermediários.

### 5. Passagem de `onAddCalendarReminder` e `onNavigateToIntegrations`
Em `PayablesPage.tsx` e `ReceivablesPage.tsx`:
- `onAddCalendarReminder` pode continuar sendo passado quando `calendarStatus?.configured` for `true` **ou** podemos passar um callback `onOpenCalendarIntegrations` (usando `navigate('/integrations')`) e manter `onAddCalendarReminder` apenas para abrir o diálogo de agendamento.
- **Escolha:** manter `onAddCalendarReminder` focado em agendar (não muda o contrato semântico) e usar `useNavigate` dentro de `AccountsTable` / `RecurrenceGroupRow` (ou callback explícito `onNavigateToIntegrations`) para navegar para `/integrations` na mesma aba, preservando o fluxo no mobile web.

### 6. `MobileAccountCardActions` e `VIEWER`
- No mobile web, o botão primário do card (quando usuário não tem permissão de pagar/editar/histórico) só deve ser renderizado como ação primária se `!menuAction.disabled`.
- Quando estiver desabilitado (`ineligible` / `synced`), manter dentro do menu `⋮` (com `primary` + `secondary`), evitando um botão primário grande desabilitado dominando o card.

## Risks / Trade-offs

- **[Risco] Opção de desconectado poluir o menu `⋮` de usuários que não usam Google Calendar** → **Mitigação:** aparece apenas dentro do menu `⋮` (nunca como badge na linha/card) e só quando o backend informa `configured: true`.
- **[Risco] Contraste baixo de texto secundário dentro de `MenuItem disabled`** → **Mitigação:** ajustar `sx={{ opacity: 0.72 }}` ou estilo compatível com o tema MUI para garantir leitura confortável no desktop e no mobile web.
- **[Risco] Quebrar comportamento existente de testes de `AccountsTable` ou `accountCalendarState`** → **Mitigação:** manter `deriveAccountCalendarState` com contrato compatível e cobrir todos os novos casos nos testes unitários.
