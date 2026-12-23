# Design

## Context

No estado atual do módulo `dashboard` (ver `proposal.md` para motivação):
- **Backend** (`backend/src/modules/dashboard/`): `GetDashboardSummaryUseCase` agrega parcelas do mês vigente (`startOfCurrentMonth` a `endOfCurrentMonth` via `DateRangeCalculator`) com `groupBy(['status'])` e calcula `totals` em `DashboardCalculator`. O campo `totals.count` soma todos os status (`PENDING`, `PARTIAL`, `PAID`), enquanto `toPay` e `toReceive` somam apenas `PENDING` + `PARTIAL`. Além do frontend web, `bff-mobile` consome `GET /dashboard` e lê `totals.count`.
- **Frontend** (`frontend/src/features/dashboard/`): `SummaryCard` renderiza título, valor e `subtitle` estático, aplicando `whileHover={{ y: -4 }}` em todos os cards mesmo sem interação. Já existe na aplicação um padrão maduro de Drawer responsivo (`460px` à direita no desktop, bottom sheet `92dvh` no mobile) em `NotificationCenter.tsx` e um contrato estável de navegação contextual (`/payables?vendorId=...&accountId=...&installmentId=...` e `/receivables?customerId=...&accountId=...&installmentId=...`) já consumido pelas telas de Contas a Pagar e Contas a Receber.

## Goals / Non-Goals

**Goals:**
- Garantir reconciliação matemática exata entre a contagem exibida nos cards **A Receber** / **A Pagar**, o valor em aberto do card e a lista detalhada no painel.
- Manter `GET /dashboard` leve e retrocompatível, carregando a lista de parcelas sob demanda apenas quando o usuário abrir o detalhamento.
- Reutilizar o vocabulário visual e de interação do `NotificationCenter` (Drawer/Bottom Sheet, agrupamento por urgência, tipografia `tabular-nums`, skeletons) e o contrato de navegação contextual de `due-alert-account-navigation`.
- Preservar o Dashboard como superfície de visualização rápida (somente leitura) com affordance clara e acessível no botão da contagem.

**Non-Goals:**
- Ações de mutação no painel do Dashboard (registrar pagamento/recebimento, editar conta ou excluir parcela).
- Drill-down nos cards **Recebido** e **Pago** nesta etapa (escopo futuro, pois dependem de agregação por `Payment.paymentDate`, diferente das parcelas por `dueDate`).
- Alterações no `bff-mobile`, app `mobile` ou schema/migrações do banco de dados.

## Decisions

### 1. Reconciliação de contagem com `openCount` não-breaking
- **Decisão:** Adicionar `openCount: number` em `Totals` no `DashboardCalculator`, somando `group._count` apenas para `AccountStatus.PENDING` e `AccountStatus.PARTIAL`, mantendo `totals.count` intacto.
- **Alternativa considerada:** Alterar `totals.count` diretamente para contar só parcelas em aberto.
- **Racional:** Preservar `totals.count` evita risco de quebra em consumidores ou testes existentes (incluindo `bff-mobile` e fixtures E2E), enquanto o frontend web passa a ler `totals.openCount ?? totals.count`.

### 2. Carregamento sob demanda via `GET /dashboard/monthly-installments`
- **Decisão:** Criar um endpoint dedicado `GET /dashboard/monthly-installments?type=PAYABLE|RECEIVABLE` respaldado por um novo use case (`GetMonthlyInstallmentsUseCase`) e método específico no `DashboardRepository`, consumido via TanStack Query com `enabled: open && Boolean(type)`.
- **Alternativa considerada:** Embutir a lista completa de parcelas do mês dentro da resposta de `GET /dashboard`.
- **Racional:** Organizações com dezenas ou centenas de parcelas mensais não devem pagar o custo de serialização e tráfego no carregamento inicial do Dashboard quando o usuário não abre o detalhamento. O endpoint dedicado mantém `GET /dashboard` rápido e reaproveita exatamente a janela `[startOfCurrentMonth, endOfCurrentMonth]` e `todayUTC` do `DateRangeCalculator`.

### 3. Contrato de resposta e cálculo de `daysUntilDue` / `pendingAmount`
- **Decisão:** Retornar:
  ```ts
  {
    type: 'PAYABLE' | 'RECEIVABLE';
    totalPendingAmount: number;
    count: number;
    items: Array<{
      installmentId: string;
      accountId: string;
      accountType: 'PAYABLE' | 'RECEIVABLE';
      counterpartyId: string;
      counterpartyName: string;
      installmentNumber: number;
      totalInstallments: number;
      dueDate: string; // ISO date
      daysUntilDue: number;
      status: 'PENDING' | 'PARTIAL';
      amount: number;
      settledAmount: number;
      pendingAmount: number;
      categoryName: string | null;
      categoryColor: string | null;
      tags: Array<{ id: string; name: string; color: string | null }>;
    }>;
  }
  ```
- **Racional:**
  - `pendingAmount` é calculado em centavos (`Math.round((amount - settledAmount) * 100) / 100`) a partir dos valores `Decimal(15,2)` do Prisma, evitando ruído de ponto flutuante e batendo com `DashboardCalculator`.
  - `daysUntilDue` calculado em relação a `todayUTC` (date-only) permite agrupar de forma determinística em `Vencidas` (`< 0`), `Vence hoje` (`=== 0`) e `A vencer` (`> 0`), idêntico à semântica de `NotificationCenter`.
  - Tags combinam tags da conta e da parcela sem duplicatas (seguindo o mesmo padrão já adotado em `AccountsTable` e `Notifications`).

### 4. UX de `Operate mode`: gatilho específico no `SummaryCard` e Drawer somente leitura
- **Decisão:**
  - Evoluir `SummaryCard` para aceitar uma ação opcional na área de contagem (`countAction?: { label: string; onClick: () => void; disabled?: boolean; ariaLabel?: string }`), renderizada como um `<ButtonBase>`/`<Button>` compacto com chevron (`ChevronRightIcon`), área de toque confortável (`minHeight: 32` desktop / `36` mobile), foco visível (`:focus-visible`) e estado neutro desabilitado quando `disabled` (`openCount === 0`).
  - Remover `whileHover={{ y: -4 }}` do `SummaryCard` para eliminar falsa affordance em cards não clicáveis.
  - Criar `MonthlySummaryDrawer` (e card interno compacto `MonthlyInstallmentItemCard`) espelhando o layout responsivo de `NotificationCenter` (`anchor={isMobile ? 'bottom' : 'right'}`, largura `460px` desktop, `92dvh` mobile), mas sem ações de baixa — apenas o botão **`Ver conta`**.
  - Extrair ou reutilizar o helper de construção da URL de navegação contextual (`buildAccountNavigationUrl`) para garantir fonte única de verdade entre Notificações e Dashboard.
- **Alternativas consideradas:** Modal central (`Dialog`) ou Popover ancorado ao card; tornar o card inteiro clicável.
- **Racional:** O Drawer preserva o contexto visual dos cards do Dashboard no desktop, escala bem para listas longas e funciona naturalmente no mobile; limitar o clique ao botão da contagem atende ao pedido explícito do usuário e mantém o valor monetário selecionável.

## Risks / Trade-offs

- **[Consistência de fuso horário entre mês local e mês UTC]** → `GetDashboardSummaryUseCase` já usa `DateRangeCalculator.getStartOfCurrentMonth()` e `getEndOfCurrentMonth()` (UTC) para `toPay`, `toReceive` e `totals`. Usar exatamente a mesma dupla de limites em `GetMonthlyInstallmentsUseCase` garante reconciliação 100% entre o card e o drawer.
- **[Cache temporariamente defasado ao retornar ao Dashboard após pagar uma conta]** → Usar `staleTime: 0` / `refetchOnMount: 'always'` no hook da consulta mensal (alinhado ao `DashboardPage`) e disparar `refetch` ao abrir o drawer, garantindo dados frescos sempre que o usuário inspecionar a contagem.
- **[Mocks de testes E2E existentes sem `openCount`]** → O frontend usa fallback `totals.openCount ?? totals.count`, evitando regressões em fixtures antigas que só definem `totals.count`.
