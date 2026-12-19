# Proposal

## Why

As notificações de vencimento são o principal ponto de rotina do usuário para acompanhar compromissos financeiros e realizar baixas sequenciais pelo atalho rápido, tanto no computador quanto no navegador do celular. Hoje a central usa um `<Popover>` estreito sem altura controlada, com hierarquia invertida (excesso de chips e valores/datas discretos), tokens de cor inexistentes no tema (`error.50` / `warning.50`), um botão `Dispensar` sem utilidade que oculta alertas reais em `localStorage` e ocupa espaço morto, ausência de agrupamento para contas que vencem hoje, ausência de filtros/totalizadores e um atalho `Ver conta` que apenas navega para a listagem sem filtrar nem destacar a conta selecionada.

## What Changes

- **Substituir o `<Popover>` por superfície operacional responsiva:** usar um `Drawer` lateral direito em desktop (mantendo rolagem, filtros e contexto estáveis durante várias baixas em sequência via `QuickPaymentDialog`) e um `Drawer` inferior/tela cheia no mobile web respeitando `safe-area` e alvos de toque mínimos (`>= 44px`).
- **Reestruturar hierarquia visual, agrupamento e triagem:**
  - Separar alertas em três grupos temporais com subtotais: **Vencidas**, **Vence hoje** e **Próximas**.
  - Exibir resumo financeiro compacto no topo, filtros rápidos por tipo (`Todas`, `A pagar`, `A receber`) e busca por credor/devedor, categoria ou tag.
  - Mostrar nos cards dados já fornecidos pela API e hoje omitidos: urgência relativa (`daysUntilDue`), identificação da parcela (`3/12` / `Única`), indicador de pagamento parcial (`PARTIAL` com valor já baixado) e valor pendente em destaque com `tabular-nums`.
  - Corrigir a semântica visual para tema claro e escuro (barra lateral semântica + tokens válidos do tema) e colorir o badge do sino conforme a maior urgência ativa (vermelho para vencidas, âmbar para hoje, primário para próximas).
  - Usar verbos explícitos nas ações primárias (`Pagar` / `Receber`), preservar o `QuickPaymentDialog` para conferência cuidadosa na baixa, respeitar RBAC (ocultar ação de baixa para `VIEWER`), exibir skeleton no carregamento, estado de erro com retentativa e atalho para configurações de notificação (`OWNER`/`ADMIN`).
- **Remover o fluxo de dispensar alertas:** eliminar o botão `Dispensar`, a coluna morta à direita e a persistência local `notifications:dismissed` em `localStorage`, garantindo que o alerta permaneça visível até que a parcela seja quitada, excluída ou reagendada.
- **Tornar o atalho `Ver conta` contextual e funcional:**
  - Expor `counterpartyId` (`vendor.id` / `customer.id`) no retorno de `GET /notifications/due-alerts`.
  - Navegar para `/payables` ou `/receivables` com query params (`vendorId`/`customerId`, `accountId`, `installmentId`), aplicando o filtro pelo credor/devedor na barra existente, expandindo automaticamente a conta alvo e destacando a parcela correspondente (desktop e mobile).

## Capabilities

### New Capabilities
- `due-notifications-center`: Central operacional responsiva de notificações de vencimento na aplicação web (desktop e mobile), cobrindo contêiner adaptativo, agrupamento temporal (`Vencidas`, `Vence hoje`, `Próximas`), resumo financeiro, filtros e busca, hierarquia visual financeira em claro/escuro sem ação de dispensar, semântica do badge, estados de erro/carregamento, RBAC e continuidade em baixas sequenciais via `QuickPaymentDialog`.
- `due-alert-account-navigation`: Navegação direta e contextual ("Ver conta") a partir de um alerta de vencimento até a tela de Contas a Pagar ou Contas a Receber com filtro pelo credor/devedor, expansão automática da conta e destaque da parcela alvo, suportada pela exposição de `counterpartyId` no contrato de alertas de vencimento.

### Modified Capabilities
<!-- Nenhuma capability existente tem seus requisitos alterados; due-alert-synchronization e mobile-web-shell permanecem integralmente preservadas. -->

## Impact

- **Backend (`backend/src/`):** ajuste mínimo nos repositórios [payable-installments.repository.ts](file:///home/arian/workspace/paytrack/backend/src/infrastructure/database/repositories/payable-installments.repository.ts) e [receivable-installments.repository.ts](file:///home/arian/workspace/paytrack/backend/src/infrastructure/database/repositories/receivable-installments.repository.ts) (selecionar `vendor.id` / `customer.id`) e em [notifications.service.ts](file:///home/arian/workspace/paytrack/backend/src/modules/notifications/notifications.service.ts) para incluir `counterpartyId` em `DueAlertItem` (compatível com clientes existentes, sem mudança de banco ou migração Prisma).
- **Frontend Web (`frontend/src/`):**
  - Refatoração completa de `frontend/src/features/notifications/` (`NotificationCenter.tsx`, subcomponentes de card/cabeçalho/filtros, `types/index.ts`, `hooks/useDueAlerts.ts`).
  - Integração de query params e destaque/expansão automática em [PayablesPage.tsx](file:///home/arian/workspace/paytrack/frontend/src/features/payables/pages/PayablesPage.tsx), [ReceivablesPage.tsx](file:///home/arian/workspace/paytrack/frontend/src/features/receivables/pages/ReceivablesPage.tsx) e [AccountsTable.tsx](file:///home/arian/workspace/paytrack/frontend/src/shared/components/AccountsTable.tsx).
- **Testes:** testes unitários backend para `NotificationsService` (`counterpartyId` e ordenação) e cobertura E2E Playwright (`mocked`) para desktop e mobile validando o novo painel, filtros, ausência de `Dispensar`, estado de erro, RBAC e navegação contextual `Ver conta`.
