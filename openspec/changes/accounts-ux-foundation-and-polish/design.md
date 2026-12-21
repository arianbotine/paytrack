# Design

## Context

As telas web de Contas a Pagar (`frontend/src/features/payables/pages/PayablesPage.tsx`) e Contas a Receber (`frontend/src/features/receivables/pages/ReceivablesPage.tsx`) compartilham a maior parte dos componentes de listagem, filtros, formulários e histórico em `frontend/src/shared/components/` (`AccountsTable`, `AccountFilters`, `AccountFormDialog`, `InlinePaymentForm`, `InstallmentEditDialog`, `AppendInstallmentsDialog`, `MobileInstallmentCard`, `MobileAccountCardActions`, `PaymentHistoryDialog`, `PaymentHistoryTimeline`, `StatusChip`, `ConfirmDialog`). Veja `proposal.md` para a motivação completa.

Esta change atua exclusivamente no `frontend/`, sem alterações de API ou banco de dados, estabelecendo a base de confiabilidade, RBAC, acessibilidade e consistência visual/terminológica antes das evoluções funcionais das mudanças subsequentes.

## Goals / Non-Goals

**Goals:**
- Espelhar na UI de Contas a Pagar e Contas a Receber as permissões RBAC já aplicadas pelo backend (`OWNER`, `ADMIN`, `ACCOUNTANT`, `VIEWER`).
- Eliminar bloqueios WCAG 2.1 AA em seleção de parcelas, tabela expansível e conteúdos presos em `<Tooltip>`.
- Garantir edição inline atômica e recuperável, além de confirmações seguras em overpayment, exclusão com baixas e descarte de formulários sujos.
- Unificar 100% da terminologia visível ao usuário em `Fornecedor` / `Cliente` e `recebimento(s)` em recebíveis, sem quebrar contratos de API (`vendorId`, `customerId`).
- Remover ruído visual incompatível com modo Operate (`pulse` infinito, emojis decorativos, delay cumulativo em infinite scroll) e corrigir inconsistências entre desktop e mobile.

**Non-Goals:**
- Alterar endpoints do backend ou adicionar busca, ordenação ou `AccountSummaryBar` (escopo de `accounts-operational-workbench`).
- Implementar baixa em 1 clique na linha pai no desktop, baixa em lote, duplicação ou cadastro rápido de fornecedor/cliente (escopo de `accounts-daily-productivity`).
- Exportação CSV.

## Decisions

### 1. Hook ou helper centralizado de permissões de conta (`useAccountPermissions`)
- **Decisão:** Criar um helper/hook leve em `frontend/src/shared/hooks/` (ou reutilizar o padrão de `PaymentsPage.tsx` baseado em `useAuthStore((s) => s.user?.role)`) expondo `{ canCreate, canEdit, canDelete, canRegisterPayment, canManageInstallments }` alinhado aos decorators `@Roles(...)` de `PayablesController`, `ReceivablesController` e `PaymentsController`.
- **Alternativa considerada:** Checar `role` inline em cada componente. Rejeitada para evitar divergência entre `PayablesPage`, `ReceivablesPage`, `AccountsTable` e cards mobile.

### 2. Terminologia canônica `Fornecedor` / `Cliente` com auditoria global no `frontend/`
- **Decisão:** Padronizar todos os rótulos, placeholders, tooltips, chips de filtro, títulos de modais, mensagens de erro e seletores de testes no `frontend/` para **Fornecedor** (payables) e **Cliente** (receivables), e adaptar `QuickPaymentDialog` e `ReceivablesPage` para usar **recebimento(s)** quando `type === 'RECEIVABLE'`. Manter nomes de propriedades/rotas/DTOs (`vendorId`, `customerId`, `counterparty`) intactos.
- **Alternativa considerada:** Manter "Credor/Devedor" em formulários e "Fornecedor/Cliente" na tabela. Rejeitada por gerar atrito cognitivo e conflitar com `PRODUCT.md`.

### 3. Edição inline controlada por estado único e `mutateAsync`
- **Decisão:** Unificar o estado de edição inline em `AccountsTable` para permitir apenas um editor ativo por vez (`{ installmentId, field: 'amount' | 'dueDate' }`), aguardar a resolução de `mutateAsync` antes de fechar o editor, manter estado de `isSaving` no botão confirmar e suportar `Enter` / `Escape`.
- **Alternativa considerada:** Manter fechamento otimista imediato. Rejeitada porque descarta o valor digitado quando a API retorna erro de validação ou rede.

### 4. Evolução do `ConfirmDialog` e confirmação de impacto para contas com baixas
- **Decisão:** Estender `ConfirmDialog` com `confirmColor?: 'error' | 'warning' | 'primary'`, `requireAcknowledgeLabel?: string` (checkbox opcional que habilita o botão confirmar), `details?: ReactNode` e indicador de progresso visível quando `isLoading` é `true`.
- **Alternativa considerada:** Criar um novo modal separado para cada confirmação. Rejeitada para manter consistência visual e reutilização.

### 5. Separação por abas no `EditInstallmentDialog` de payables
- **Decisão:** Separar `Dados da Parcela` e `Itens Detalhados` em duas abas dentro de `frontend/src/features/payables/components/EditInstallmentDialog.tsx`, eliminando dois botões "Salvar" concorrentes na mesma visualização.
- **Alternativa considerada:** Manter formulário único com alerta bloqueante. Rejeitada pela confusão observada entre salvar um item vs salvar a parcela.

## Risks / Trade-offs

- **[Quebra de seletores em testes E2E/unitários pela troca de "Credor/Devedor" para "Fornecedor/Cliente"]** → Executar busca global por `Credor`/`Devedor` em `frontend/` (incluindo `frontend/e2e/`) e atualizar todos os testes e fixtures na mesma entrega.
- **[Substituição de `<Tooltip>` por popover/click em células densas da subtabela]** → Manter o gatilho compacto (`IconButton` ou `Chip` focável) e fechar o popover com `Escape` ou clique externo para não aumentar a altura das linhas.
- **[Confirmação de descarte (`isDirty`) interferindo em fluxos rápidos de fechamento]** → Exibir o diálogo de descarte apenas quando `formState.isDirty` for `true` e o fechamento não decorrer de um submit bem-sucedido.
