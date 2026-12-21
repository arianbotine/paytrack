# Tasks

## 1. Alinhamento RBAC na UI de Contas a Pagar e Contas a Receber

- [x] 1.1 Criar helper/hook `useAccountPermissions` em `frontend/src/shared/hooks/` lendo `role` de `useAuthStore` e expondo `canCreate`, `canEdit`, `canDelete`, `canRegisterPayment` e `canManageInstallments` conforme os decorators `@Roles` do backend; validar com teste unitário cobrindo `OWNER`, `ADMIN`, `ACCOUNTANT` e `VIEWER`
- [x] 1.2 Aplicar `useAccountPermissions` em `PayablesPage`, `ReceivablesPage`, `AccountsTable`, `MobileAccountCardActions`, `MobileInstallmentCard` e `PaymentHistoryDialog`, ocultando ações não permitidas para `VIEWER` e exclusão para `ACCOUNTANT`; verificar em build (`cd frontend && npm run build`) e teste E2E/unitário de papel `VIEWER`

## 2. Acessibilidade WCAG 2.1 AA e Edição Inline Resiliente

- [x] 2.1 Substituir `<Paper onClick>` por `ButtonBase` com `role="checkbox"`, `aria-checked`, foco visível e suporte a `Enter`/`Space` na seleção de parcelas em `frontend/src/shared/components/InlinePaymentForm.tsx`; verificar navegação completa por teclado
- [x] 2.2 Adicionar `aria-expanded` e `aria-label` descritivos no botão de expansão e nos `IconButton` de `frontend/src/shared/components/AccountsTable.tsx`, e tornar observações, tags de parcela e itens detalhados acessíveis por teclado/clique (popover focável ou detalhe) sem depender exclusivamente de hover; verificar com testes de acessibilidade/DOM
- [x] 2.3 Refatorar a edição inline de valor e data em `AccountsTable.tsx` para permitir apenas um editor ativo por vez, responder a `Enter`/`Escape`, validar valor `> 0` inline e aguardar `mutateAsync` com loading preservando o valor digitado em caso de erro; verificar com testes unitários cobrindo sucesso, valor inválido e erro de API

## 3. Confirmações Seguras, Estados Vazios e Recuperação de Erro

- [x] 3.1 Estender `frontend/src/shared/components/ConfirmDialog.tsx` com `confirmColor`, `details`, `requireAcknowledgeLabel` e feedback de carregamento (`isLoading`), e aplicar no fluxo de overpayment (exibindo saldo atual, valor informado e acréscimo em estilo `warning`/`primary`) e na exclusão de contas com baixas (resumo financeiro + checkbox de ciência) em `PayablesPage` e `ReceivablesPage`; verificar em ambos os fluxos
- [x] 3.2 Adicionar proteção de descarte de rascunho (`formState.isDirty`) ao fechar `AccountFormDialog` e `InstallmentEditDialog` sem salvar, verificando que o fechamento após submit bem-sucedido não dispara confirmação indevida
- [x] 3.3 Atualizar `AccountsTable`, `PayablesPage` e `ReceivablesPage` para distinguir `EmptyState` de filtro vazio (`no-results` + botão `"Limpar filtros"`) de base vazia (`empty` + CTA `"Nova Conta"` respeitando RBAC) e exibir botão `"Tentar novamente"` no alerta de erro; verificar todos os três estados

## 4. Padronização Terminológica Integral (`Fornecedor` / `Cliente` / `Recebimento`)

- [x] 4.1 Auditar todas as ocorrências visíveis ao usuário de `"Credor"`, `"Devedor"` e `"pagamento(s)"` em contextos de recebíveis por todo o `frontend/` (`PayableFilters`, `ReceivableFilters`, `AccountFilters`, `AccountFormDialog`, `AccountsTable`, `QuickPaymentDialog`, `ReceivablesPage`, tooltips, placeholders, mensagens de erro e testes) e padronizar integralmente para **Fornecedor**, **Cliente** e **recebimento(s)** preservando contratos de API (`vendorId`, `customerId`); verificar via busca no repositório que não restaram referências desalinhadas na UI
- [x] 4.2 Atualizar seletores e asserções em testes unitários e E2E (`frontend/e2e/`) impactados pela padronização terminológica e verificar execução dos testes afetados

## 5. Polimento Visual, Tipografia Tabular e Consistência Operacional

- [x] 5.1 Aplicar `fontVariantNumeric: 'tabular-nums'` em valores, datas e contadores da tabela desktop (`AccountsTable.tsx`) e prévias de parcelamento (`AccountFormDialog.tsx`, `AppendInstallmentsDialog.tsx`), remover `@keyframes pulse` dos chips `"Vencido"`, remover `delay: index * 0.03` em `MotionTableRow`, remover emojis decorativos (`🏁🎯📋`), exibir `"Única"` para contas `1/1` e usar `overflowX: 'auto'` no `TableContainer` em `md`; verificar visualmente e via build
- [x] 5.2 Exibir lista inicial no Autocomplete de Fornecedor/Cliente em `AccountFormDialog.tsx`, preservar o status real (`Parcial`/`Pendente`) no `StatusChip` mobile sem sobrescrever por `"Vencido"`, limpar `selectedReceivable` em `onExited` em `ReceivablesPage.tsx`, exibir todas as alocações em `PaymentHistoryTimeline.tsx`, separar Dados da Parcela e Itens Detalhados em abas no `EditInstallmentDialog` de payables e adicionar microcopy de 1 linha nos pontos de regra financeira sensível; verificar com `cd frontend && npm run build` e testes relevantes
