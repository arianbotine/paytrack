# Design

## Context

Veja [proposal.md](proposal.md) para a motivação e o escopo funcional.

No estado atual do repositório:
- O schema Prisma já modela `user_google_calendar_connections` (1 por `userId`) e `calendar_reminder_events` com `organizationId`, `userId`, `payableInstallmentId` / `receivableInstallmentId` e índices únicos `(user_id, payable_installment_id)` e `(user_id, receivable_installment_id)`.
- `CalendarReminderSyncService` já sincroniza edições, baixas, estornos e exclusões para **todos** os usuários vinculados a uma conta/parcela na organização.
- `PayablesService` e `ReceivablesService` já enriquecem cada parcela retornada nas listagens com o campo `calendarReminder` filtrado por `(organizationId, userId)` do usuário autenticado.
- A verificação de atraso já é centralizada em `isOverdue(dueDate)` (`backend/src/shared/utils/date.utils.ts`), comparando dias em UTC (`dueDateUTC < todayUTC`), onde o dia atual e datas futuras retornam `false`.
- No frontend web:
  - `AccountsTable` e `MobileAccountCardActions` ocultam controles de ação quando `canEdit`, `canDelete` e `canRegisterPayment` são `false` (caso típico de `VIEWER`), e só exibem `InstallmentCalendarBadge` no nível da parcela expandida.
  - A seleção em lote já existe em `AccountsTable`, `useAccountWorkbenchFilters`, `BatchSelectionBar` e `batchSelection.ts` (`BatchSelectableItem` já carrega `accountId`), mas hoje a coluna de checkboxes só é exibida quando `canRegisterPayment` é `true` e `BatchSelectionBar` só oferece a ação de pagamento/recebimento em lote.

## Goals / Non-Goals

**Goals:**
- Permitir adesão a lembretes de contas existentes — individualmente ou em lote — por qualquer membro da organização (`OWNER`, `ADMIN`, `ACCOUNTANT`, `VIEWER`) com Google Calendar `ACTIVE`, de forma idempotente e sem alterar o schema do banco.
- Garantir resiliência por conta no processamento em lote: contas bem-sucedidas são persistidas e refletidas imediatamente; contas com falha são sinalizadas individualmente com ação de nova tentativa restrita apenas às que falharam.
- Garantir consistência entre o critério de elegibilidade ("não vencida" e "não quitada") no backend e o resumo prévio exibido no diálogo web.
- Propagar novas parcelas acrescentadas a uma conta para todos os usuários seguidores daquela conta.
- Fornecer feedback visual claro, acessível e de baixo ruído no nível da conta (desktop e mobile web), aderente ao modo operacional (*Operate*) do PayTrack.

**Non-Goals:**
- Migrações de banco de dados (nenhuma tabela ou coluna nova é necessária).
- Fluxo de remoção/desvinculação manual de lembretes por conta.
- Integração com `mobile/` ou `bff-mobile/`.
- Alteração de fluxos de criação de conta já existentes.

## Decisions

### 1. Endpoints unificados (individual e lote) em `GoogleCalendarController` sem restrição de papel financeiro
- **Decisão:** expor em `GoogleCalendarController`, protegidos apenas por JWT + organização ativa (sem `@Roles(...)` restritivo):
  - Individual: `POST /integrations/google-calendar/accounts/:accountType/:accountId/reminders`
  - Em lote: `POST /integrations/google-calendar/accounts/:accountType/reminders/batch` (recebendo `accountIds: string[]` com deduplicação e limite razoável por requisição, ex. 1 a 50 contas, mais `reminderHour?`, `offsetsMinutes?`, `method?`).
- **Alternativa considerada:** disparar N chamadas HTTP paralelas do frontend para o endpoint individual.
- **Racional:** centralizar o lote no backend permite executar um único preflight de token OAuth (`ensureValidAccessToken`), controlar a concorrência contra a Google Calendar API (evitando rajadas `429 Rate Limit`), manter isolamento por conta via `try/catch` individual e devolver um relatório estruturado por conta (`results[]`) em uma única resposta.

### 2. Critério de elegibilidade, idempotência e resiliência por conta
- **Decisão:** para cada conta solicitada:
  1. Valida a conexão do usuário (preflight uma vez no início; se `REAUTH_REQUIRED`, rejeita com `GOOGLE_CALENDAR_REAUTH_REQUIRED`).
  2. Carrega a conta e suas parcelas filtrando estritamente por `(accountId, organizationId)`. No endpoint individual retorna `404`; no lote registra `{ accountId, status: 'FAILED', error: 'Conta não encontrada na organização ativa' }` sem interromper as demais contas.
  3. Busca vínculos já existentes do usuário para as parcelas dessa conta (`findByUserAndPayableInstallments` / `findByUserAndReceivableInstallments`).
  4. Classifica cada parcela:
     - `skippedPaid`: `status === AccountStatus.PAID`
     - `skippedOverdue`: `status !== AccountStatus.PAID && isOverdue(dueDate)`
     - `alreadyLinked`: já possui `CalendarReminderEvent` para esse `userId`
     - `eligible`: `status !== AccountStatus.PAID && !isOverdue(dueDate)` e ainda sem vínculo para esse `userId`
  5. Para parcelas `eligible`, cria e sincroniza os eventos usando `reminderHour`, `offsetsMinutes` e `method` enviados (com fallback para as preferências padrão da conexão). Se a Google Calendar API retornar `invalid_grant` no meio de um lote, marca `reauthRequired = true` e sinaliza as contas pendentes como `REAUTH_REQUIRED` sem reverter as contas já sincronizadas.
  6. Cada conta no lote recebe status explícito:
     - `SYNCED` (todas as elegíveis sincronizadas)
     - `PARTIAL` (parte sincronizada, parte com erro)
     - `FAILED` (nenhuma elegível sincronizada por erro)
     - `SKIPPED` (0 parcelas futuras elegíveis — todas pagas, vencidas ou já vinculadas)
     - `REAUTH_REQUIRED` (autorização expirada/revogada)
- **Alternativa considerada:** falhar o lote inteiro se uma conta der erro.
- **Racional:** atende diretamente ao requisito de resiliência — contas bem-sucedidas não são revertidas e o usuário consegue retentar exclusivamente as contas com status `FAILED` ou `PARTIAL`.

### 3. Replicação de parcelas acrescentadas para todos os seguidores da conta
- **Decisão:** adicionar método no `CalendarReminderEventsRepository` para obter o template mais recente **por `userId` distinto** com vínculo ativo na conta (`findLatestTemplatesByAccountForAllUsers`), e iterar esses seguidores em `scheduleForAppendedInstallments` filtrando apenas parcelas novas com `status !== 'PAID' && !isOverdue(dueDate)`.
- **Alternativa considerada:** manter apenas o `userId` do autor do acréscimo de parcelas.
- **Racional:** garante que outros membros da organização que acompanham a conta continuem com suas agendas atualizadas quando novas parcelas futuras são adicionadas (execução best-effort sem bloquear a operação financeira).

### 4. Derivação do status visual no nível da conta no frontend (sem alterar contratos de listagem)
- **Decisão:** criar utilitário puro `deriveAccountCalendarState(installments, calendarStatus)` no frontend agregando `installment.calendarReminder` e `installment.isOverdue` já retornados pela API:
  - `hidden`: integração desabilitada ou usuário desconectado → sem badge/ruído na linha.
  - `error` / `reauth_required`: ao menos uma parcela do usuário na conta está em `FAILED` ou `REAUTH_REQUIRED` → ícone de alerta/erro na linha/card com tooltip orientativo.
  - `synced`: há parcelas sincronizadas e **zero** parcelas futuras em aberto (`status !== 'PAID' && !isOverdue`) sem lembrete → badge verde discreto (`EventAvailableIcon`, `success.main`) com tooltip `"No seu Google Calendar (X parcela(s))"` e sem ação duplicada de adicionar.
  - `partial`: há ao menos uma parcela sincronizada **e** ao menos uma parcela futura em aberto sem lembrete → indicador parcial e ação **"Sincronizar parcelas restantes"**.
  - `available`: nenhum lembrete do usuário na conta, conexão `ACTIVE` e ≥ 1 parcela futura em aberto → ação **"Adicionar ao Google Calendar"**.
  - `ineligible`: nenhum lembrete do usuário e 0 parcelas futuras em aberto → sem ação de adicionar.
- **Alternativa considerada:** adicionar campo agregado `calendarSummary` nos DTOs de listagem de `payables` e `receivables`.
- **Racional:** evita alterar contratos de listagem de dois módulos e mantém o badge sincronizado automaticamente com a invalidação das queries `['payables']` e `['receivables']`.

### 5. Reaproveitamento da seleção múltipla e UX operacional (alinhada à skill `impeccable`)
- **Seleção múltipla unificada:**
  - `AccountsTable` passa a exibir a coluna de checkbox quando `canRegisterPayment || canScheduleCalendarReminders` (liberando seleção múltipla também para `VIEWER` com Google Calendar `ACTIVE`).
  - `BatchSelectionBar` passa a aceitar uma ação opcional `onAddCalendarReminders` (além de `onConfirm` para pagamento em lote):
    - Quando o usuário pode pagar **e** tem Google Calendar `ACTIVE`: exibe o botão primário de pagamento/recebimento em lote e um botão secundário compacto (`outlined`) **"Google Calendar"** (com ícone `EventAvailableIcon`).
    - Quando o usuário é `VIEWER` com Google Calendar `ACTIVE` (`canRegisterPayment === false`): exibe a contagem de contas selecionadas e o botão primário **"Adicionar ao Google Calendar"**.
  - Ao acionar em lote, os `selectedBatchItems` são deduplicados por `accountId` e resolvidos contra as contas carregadas para alimentar o diálogo unificado `AddAccountCalendarReminderDialog`.
- **Diálogo unificado (`AddAccountCalendarReminderDialog`) para 1 ou N contas:**
  - **Antes do envio:** mostra contraparte (1 conta) ou quantidade de contas selecionadas (lote), contagem total de parcelas futuras elegíveis a criar e resumo discreto de contas/parcelas ignoradas (vencidas, pagas ou já integradas), além dos campos pré-preenchidos (horário, `ReminderOffsetsSelector` e canal).
  - **Em caso de sucesso total:** fecha o diálogo, limpa seleção em lote, invalida queries e exibe toast resumido.
  - **Em caso de falha parcial ou total no lote:** invalida imediatamente as queries (para que as contas bem-sucedidas já exibam o badge verde na lista), mantém o diálogo aberto exibindo resumo de sucessos + lista clara das contas com erro (nome da contraparte + mensagem em português) e botão **"Tentar novamente (X)"** que reenvia **apenas** os `accountId`s com falha (ou link para `/integrations` se `reauthRequired`).

## Risks / Trade-offs

- **[Divergência de fuso horário no limite de "hoje"]** → O backend usa `isOverdue(dueDate)` em UTC (`dueDateUTC < todayUTC`), já refletido no campo `isOverdue` de cada parcela retornada pela API. O frontend usa `installment.isOverdue` diretamente para que o resumo prévio do diálogo coincida exatamente com a filtragem do backend.
- **[Rate limit (`429`) da Google Calendar API em lotes grandes]** → O backend limita o tamanho do lote por requisição (máx. 50 contas) e executa as contas sequencialmente ou com concorrência controlada reutilizando `MAX_CONCURRENT_GOOGLE_CALLS`, preservando resultados parciais se alguma chamada falhar.
- **[Duplo clique / chamadas concorrentes]** → O botão entra em estado de loading durante a mutação e o backend verifica vínculos existentes + conta com a constraint única `(user_id, installment_id)` no PostgreSQL.
- **[Seleção de conta sem parcelas elegíveis para baixa, mas elegível para calendário (ou vice-versa)]** → Para `VIEWER` ou contas já selecionadas, o checkbox na linha pai continua disponível para qualquer conta com parcela em aberto (`hasOpenInstallment`); contas selecionadas sem parcelas futuras elegíveis para o Google Calendar são tratadas com segurança como `SKIPPED` no lote e sinalizadas previamente no resumo do diálogo.
- **[Injeção circular entre `GoogleCalendarModule` e `PayablesModule`/`ReceivablesModule`]** → `GoogleCalendarModule` injeta `PayablesRepository`, `ReceivablesRepository` e `OrganizationsRepository` diretamente via `DatabaseModule`, sem depender de `PayablesModule` ou `ReceivablesModule`.
