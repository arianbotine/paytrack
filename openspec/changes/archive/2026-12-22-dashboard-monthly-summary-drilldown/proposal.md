# Proposal

## Why

No Dashboard, os cards **A Receber** e **A Pagar** da seção *Resumo do Mês Vigente* exibem apenas o valor em aberto e uma contagem estática (que hoje inclusive soma parcelas já quitadas, divergindo do valor exibido). Permitir que o usuário clique especificamente nessa contagem para inspecionar de forma rápida e objetiva as parcelas que compõem o valor — com atalho direto para a conta correspondente, no mesmo padrão já existente nas notificações de vencimento — elimina a necessidade de sair do Dashboard e filtrar manualmente as telas de Contas a Pagar/Receber para entender o que compõe o saldo do mês.

## What Changes

- **Reconciliação da contagem do mês vigente (`backend` + `frontend`)**: expor a contagem exata de parcelas em aberto (`PENDING` e `PARTIAL`) do mês vigente nos totais do resumo do dashboard (`openCount`), mantendo `totals.count` intacto para retrocompatibilidade com outros consumidores (como `bff-mobile`), e exibir no card o rótulo correto em parcelas (`1 parcela` / `N parcelas`).
- **Endpoint sob demanda para detalhamento mensal (`backend`)**: adicionar endpoint somente leitura `GET /dashboard/monthly-installments` filtrado por `type` (`PAYABLE` | `RECEIVABLE`) e estritamente isolado pelo `organizationId` autenticado, retornando as parcelas em aberto do mês vigente com metadados da contraparte, categoria, tags, valores em aberto/parcial e identificadores necessários para navegação contextual.
- **Gatilho clicável específico no `SummaryCard` (`frontend`)**: tornar clicável apenas o botão/chip da contagem nos cards **A Receber** e **A Pagar** (mantendo `Recebido` e `Pago` inalterados), com affordance clara, estado desabilitado quando a contagem for zero e remoção do efeito de elevação (`hover`) em cards não interativos.
- **Painel de visualização rápida (`frontend`)**: abrir um Drawer lateral no desktop (`460px`) / Bottom Sheet no mobile (`92dvh`) seguindo o mesmo vocabulário visual de `NotificationCenter`, somente leitura (sem ações de baixa/pagamento), com resumo reconciliado no cabeçalho, busca rápida local, agrupamento por urgência no mês (`Vencidas`, `Vence hoje`, `A vencer`) e atalho **`Ver conta`** que reutiliza a navegação contextual existente (`/payables?vendorId=...&accountId=...&installmentId=...` e `/receivables?customerId=...&accountId=...&installmentId=...`).

## Capabilities

### New Capabilities
- `dashboard-monthly-summary-drilldown`: Inspeção rápida das parcelas em aberto que compõem os cards **A Receber** e **A Pagar** do *Resumo do Mês Vigente* no Dashboard, com contagem reconciliada, visualização responsiva somente leitura e atalho contextual para a conta/parcela correspondente.

### Modified Capabilities

<!-- Nenhuma capacidade existente tem seus requisitos alterados; o atalho "Ver conta" reutiliza o contrato já estabelecido em due-alert-account-navigation. -->

## Impact

- **Backend (`backend/src/modules/dashboard/`)**: `DashboardCalculator`, `DashboardRepository`, `GetDashboardSummaryUseCase` (ou novo use case dedicado para o detalhamento mensal), `DashboardService`, `DashboardController` e testes unitários.
- **Frontend (`frontend/src/features/dashboard/`)**: `SummaryCard`, `DashboardPage`, novo componente de Drawer/Bottom Sheet de detalhamento mensal, hook de consulta sob demanda com TanStack Query e testes/mocks afetados.
- **APIs**: adição não-breaking de `openCount` no payload de `GET /dashboard` e novo endpoint `GET /dashboard/monthly-installments?type=PAYABLE|RECEIVABLE`.
- **Banco de dados**: nenhuma alteração de schema ou migração necessária.
