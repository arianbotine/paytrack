# Design

## Context

Veja [proposal.md](./proposal.md) para motivação e escopo.

Estado atual relevante no repositório:
- **Backend:** [NotificationsService](file:///home/arian/workspace/paytrack/backend/src/modules/notifications/notifications.service.ts) consulta parcelas pendentes/parciais por `organizationId` via `PayableInstallmentsRepository.findDueAlerts` e `ReceivableInstallmentsRepository.findDueAlerts`, já calculando `daysUntilDue` (em dias UTC), `isOverdue`, `pendingAmount`, `amount`, `paidAmount`/`receivedAmount`, `installmentNumber`, `totalInstallments` e `status`. Porém os repositórios selecionam apenas `vendor.name` / `customer.name` (sem `id`).
- **Frontend — Central:** [NotificationCenter.tsx](file:///home/arian/workspace/paytrack/frontend/src/features/notifications/components/NotificationCenter.tsx) renderiza um `<Popover>` único (desktop e mobile) montado em [MainLayout.tsx](file:///home/arian/workspace/paytrack/frontend/src/shared/components/Layout/MainLayout.tsx), gerencia `dismissedIds` em `localStorage`, aplica tokens inexistentes (`error.50` / `warning.50`) em relação a [theme.ts](file:///home/arian/workspace/paytrack/frontend/src/lib/theme.ts), e abre [QuickPaymentDialog.tsx](file:///home/arian/workspace/paytrack/frontend/src/features/payments/components/QuickPaymentDialog.tsx) mantendo a sincronização garantida por `due-alert-synchronization`.
- **Frontend — Listagem de Contas:** [PayablesPage.tsx](file:///home/arian/workspace/paytrack/frontend/src/features/payables/pages/PayablesPage.tsx) e [ReceivablesPage.tsx](file:///home/arian/workspace/paytrack/frontend/src/features/receivables/pages/ReceivablesPage.tsx) mantêm filtros (`vendorFilter` / `customerFilter`) apenas em `useState` local, e [AccountsTable.tsx](file:///home/arian/workspace/paytrack/frontend/src/shared/components/AccountsTable.tsx) controla linhas expandidas internamente (`expandedRows` no desktop e `<Accordion>` não controlado no mobile).

## Goals / Non-Goals

**Goals:**
- Entregar uma central de notificações com ergonomia nativa tanto em desktop (Drawer lateral de altura total) quanto em mobile web (Drawer inferior/tela cheia), suportando baixas sequenciais sem perda de contexto.
- Tornar cada card escaneável em menos de 1 segundo nos modos claro e escuro, aproveitando os dados já entregues pela API (`daysUntilDue`, parcela `N/Total`, `PARTIAL`, valores pendentes com `tabular-nums`).
- Conectar `Ver conta` diretamente à conta e parcela alvo nas telas de Contas a Pagar e Contas a Receber usando a infraestrutura de filtros já existente.
- Eliminar a ação `Dispensar` e garantir estados explícitos de carregamento, erro, vazio e permissão (`VIEWER`).

**Non-Goals:**
- Alterar o fluxo interno do `QuickPaymentDialog` para confirmação em 1 clique — a conferência explícita no modal continua obrigatória por ser operação financeira sensível.
- Implementar adiamento (`snooze`), notificações push do navegador ou alterações no app nativo (`mobile/` / `bff-mobile/`).
- Alterar schema Prisma ou criar novos endpoints de busca em `/payables` e `/receivables`.

## Decisions

### 1. Contêiner responsivo: `Drawer` lateral no desktop e `Drawer` inferior/fullscreen no mobile
- **Decisão:** Substituir `<Popover>` por `<Drawer>` do MUI com `anchor={isMobile ? 'bottom' : 'right'}`.
  - **Desktop (`md+`):** largura `460px` (`maxWidth: '100vw'`), `height: '100dvh'`, estrutura flex vertical com cabeçalho/filtros fixos no topo e lista com rolagem independente.
  - **Mobile (`< md`, alinhado ao breakpoint `900px` de `mobile-web-shell`):** `anchor="bottom"`, altura `92dvh`–`100dvh`, cantos superiores arredondados (ou tela cheia sem bordas em viewports muito baixas), barra/cabeçalho fixo com botão `X` (`>= 44px`), corpo rolável e `paddingBottom: 'max(16px, env(safe-area-inset-bottom))'`.
- **Continuidade nas baixas sequenciais:** Ao clicar em `Pagar` / `Receber`, o `QuickPaymentDialog` abre sobre o `Drawer` sem fechar a central. Ao concluir a baixa, a invalidação já existente em `usePayments` remove o item quitado e o usuário permanece exatamente na mesma posição e filtro para a próxima conta.
- **Alternativa descartada:** Manter `<Popover>` com `maxHeight` fixo — continua ruim no mobile, fica preso ao canto superior direito e compete por espaço com o cabeçalho e o teclado virtual durante busca.

### 2. Modularização dos componentes em `frontend/src/features/notifications/`
- **Decisão:** Extrair helpers puros e subcomponentes coesos para manter `NotificationCenter.tsx` legível e testável:
  - `utils/alertPresentation.ts`: agrupamento em `overdue` (`daysUntilDue < 0`), `dueToday` (`daysUntilDue === 0`) e `upcoming` (`daysUntilDue > 0`), formatação de urgência relativa em `pt-BR` (`Atrasada há 1 dia` / `Atrasada há 3d`, `Vence hoje`, `Vence amanhã`, `Em X dias`), cálculo de subtotais e cor semântica do badge (`error` > `warning` > `primary`).
  - `components/NotificationAlertCard.tsx`: card limpo com barra lateral semântica de `3px` (`error.main`, `warning.main`, `divider`/`primary.light`), fundo neutro (`background.paper`) com borda sutil (`divider`), destaque de valor pendente (`fontWeight: 700`, `fontVariantNumeric: 'tabular-nums'`), linha secundária de urgência + data + parcela (`Parc. 3/12` ou `Única`) + chip/indicação de `Parcial`, linha compacta de metadados (tipo, categoria e até 2 tags + `+N`) e barra de ações (`Pagar`/`Receber` + `Ver conta`, `minHeight: 44` no mobile).
  - `components/NotificationCenter.tsx`: orquestra o botão com badge semântico, `Drawer`, cabeçalho fixo (título, janela `notificationLeadDays`, botão atualizar, atalho de configurações para `OWNER`/`ADMIN`, botão fechar), resumo financeiro compacto, abas/filtros (`Todas` / `A pagar` / `A receber`), busca textual (exibida quando há alertas ativos e com `16px` no mobile anti-zoom), skeletons no carregamento, estado de erro com `Tentar novamente`, `QuickPaymentDialog` e `ConfirmDialog` de overpayment.
- **Correção de tema claro/escuro:** Remover totalmente `error.50` e `warning.50`; utilizar apenas tokens definidos em [theme.ts](file:///home/arian/workspace/paytrack/frontend/src/lib/theme.ts) (`background.paper`, `divider`, `error.lighter`, `warning.lighter`, `alpha(...)`).

### 3. Remoção total de `Dispensar` e `notifications:dismissed`
- **Decisão:** Remover `DISMISSED_STORAGE_KEY`, `dismissedIds`, efeitos de leitura/escrita em `organization-storage` e `secondaryAction` do card.
- **Justificativa:** Alinhado à regra de negócio confirmada: compromissos financeiros não devem desaparecer localmente; a lista e o badge devem refletir integralmente os alertas ativos da organização.

### 4. Exposição de `counterpartyId` e navegação contextual `Ver conta` via URL
- **Decisão (Backend):** Incluir `id: true` no `select` de `vendor` em `PayableInstallmentsRepository.findDueAlerts` e de `customer` em `ReceivableInstallmentsRepository.findDueAlerts` (junto com os respectivos tipos `PayableInstallmentDueAlert` e `ReceivableInstallmentDueAlert`), mapeando `counterpartyId` em `NotificationsService.getDueAlerts`.
  - Também corrige a montagem de `selectedInstallment` no frontend, que passará a usar `selectedAlert.counterpartyId` em vez de `selectedAlert.accountId` para `vendor.id` / `customer.id`.
- **Decisão (Frontend — URL + Foco):**
  - Ao clicar em `Ver conta`, `NotificationCenter` fecha o `Drawer` e chama `navigate('/payables?vendorId=<counterpartyId>&accountId=<accountId>&installmentId=<installmentId>')` (ou `/receivables?customerId=...`).
  - `PayablesPage` e `ReceivablesPage` leem `useSearchParams()` em um efeito sincronizado com `location.search`: quando os parâmetros estiverem presentes, aplicam `vendorFilter` / `customerFilter`, limpam filtros conflitantes que poderiam esconder a conta (ex.: `categoryFilter`, `tagFilters`, `installmentTagFilters`, `showOverdueOnly`, `nextDueMonth`, `statusFilter`) e guardam `focusedAccountId` / `focusedInstallmentId`.
  - Quando o usuário altera ou limpa manualmente o filtro de credor/devedor (ou aciona limpar filtros), os query params de navegação (`vendorId`/`customerId`, `accountId`, `installmentId`) são removidos via `setSearchParams({}, { replace: true })` para não reativar o foco involuntariamente.
  - `AccountsTable` passa a aceitar props opcionais `focusedAccountId?: string | null` e `focusedInstallmentId?: string | null`:
    - Quando `focusedAccountId` existe nos `accounts` carregados, expande automaticamente aquela conta tanto no desktop (`expandedRows`) quanto no mobile (tornando o `<Accordion>` da conta controlado pelo mesmo estado `expandedRows`).
    - A parcela cujo `id === focusedInstallmentId` recebe destaque visual sutil usando `primary.lighter` + borda `primary.main` (compatível com claro/escuro) e `scrollIntoView({ behavior: 'smooth', block: 'center' })` uma única vez por chave de foco.
- **Alternativa descartada:** Criar um novo filtro backend `?accountId=...` em `GET /payables` e `GET /receivables`. Filtrar pelo `vendorId`/`customerId` aproveita integralmente a barra de filtros existente (permitindo desfazer com 1 clique e visualizar outras contas do mesmo credor/devedor) sem ampliar a superfície da API de listagem.

### 5. RBAC e Resiliência de Rede
- **RBAC:** Derivar `canRegisterPayment = role !== 'VIEWER'` a partir de `useAuthStore(state => state.user?.currentOrganization?.role)` e `canOpenSettings = role === 'OWNER' || role === 'ADMIN'`.
- **Resiliência:** Usar `isError` e `isFetching` de `useDueAlerts`:
  - Em `isLoading` (sem dados em cache): renderizar 3 cards skeleton.
  - Em `isError` (sem dados utilizáveis): exibir bloco de erro claro com botão `Tentar novamente` chamando `refetch()`, sem exibir `"Nenhum alerta ativo."`.
  - Quando `total > data.length` (ex.: organização com mais de 100 alertas): exibir aviso discreto no rodapé indicando quantos alertas estão sendo exibidos do total.

## Risks / Trade-offs

- **[Risk] Credor/devedor com mais de 20 contas abertas na primeira página da listagem** → **Mitigation:** a listagem de contas ordena por próximo vencimento em aberto, de modo que contas vencidas/próximas aparecem no topo da página 1; caso o `accountId` ainda não esteja carregado na primeira página, o usuário continua com o filtro de credor/devedor aplicado e pode acionar "Carregar mais" normalmente (sem quebrar a tela).
- **[Risk] Diferença de fuso horário entre `daysUntilDue` (UTC no backend) e data local do usuário próximo da meia-noite** → **Mitigation:** manter consistência com `dueDate` (`YYYY-MM-DD`) e `daysUntilDue` calculados pelo backend, ou derivar a diferença local em dias a partir da string `YYYY-MM-DD` no frontend apenas se necessário; para preservar total aderência ao contrato atual (onde `isOverdue` e `daysUntilDue` vêm do backend), utilizar `daysUntilDue` da API de forma uniforme em todo o agrupamento (`< 0`, `=== 0`, `> 0`) e manter `formatLocalDate(alert.dueDate)` para exibição da data.
- **[Risk] Empilhamento de foco/teclado entre `Drawer` e `QuickPaymentDialog` no mobile** → **Mitigation:** no MUI, `<Dialog>` renderizado após `<Drawer>` utiliza portal com z-index de modal gerenciado e restaura o foco corretamente ao fechar; validar explicitamente esse fluxo (desktop e mobile `390x844` / `360x800`) na suíte Playwright.
- **[Risk] Mocks existentes em `frontend/e2e/fixtures/mocked.ts` retornam formato antigo `{ items: [] }` para `/api/notifications`** → **Mitigation:** manter proteção defensiva `query.data?.data || []` no hook `useDueAlerts` e atualizar o fixture mocked para o contrato real `{ data: [], total: 0, settings: ... }` ao adicionar a nova spec E2E de notificações.
