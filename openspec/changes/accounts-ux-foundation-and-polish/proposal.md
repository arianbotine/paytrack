# Proposal

## Why

A revisão de UX das telas de **Contas a Pagar** (`/payables`) e **Contas a Receber** (`/receivables`) identificou falhas críticas de confiabilidade operacional, governança RBAC e acessibilidade WCAG 2.1 AA, além de ruído visual e inconsistências terminológicas ("Fornecedor/Cliente" vs "Credor/Devedor" e "pagamentos" em recebíveis) que degradam a operação diária de gestores financeiros e contadores em relação ao padrão já alcançado em `/payments`.

## What Changes

- Alinhar a interface de Contas a Pagar e Contas a Receber às permissões RBAC do backend (`OWNER`, `ADMIN`, `ACCOUNTANT`, `VIEWER`), ocultando ou desabilitando ações de criação, edição, exclusão e baixa quando o papel autenticado não tiver permissão.
- Corrigir bloqueios críticos de acessibilidade WCAG 2.1 AA: tornar a seleção de parcelas em `InlinePaymentForm` operável por teclado/leitor de tela, adicionar `aria-expanded` e `aria-label` descritivos nos controles de `AccountsTable`, e tornar observações, tags de parcela e itens detalhados acessíveis sem depender apenas de hover em `<Tooltip>`.
- Tornar a edição inline de valor e data de vencimento resiliente: suporte a `Enter`/`Escape`, bloqueio de editores concorrentes, validação inline e feedback de carregamento preservando o valor digitado em caso de erro de API.
- Fortalecer confirmações em operações financeiras sensíveis: diálogo de overpayment com estilo não destrutivo (`warning`/`primary`), loading e resumo numérico do ajuste; exclusão de contas com baixas exibindo resumo de impacto financeiro e confirmação explícita; confirmação ao descartar formulários com alterações não salvas (`isDirty`).
- Diferenciar `EmptyState` de filtro sem resultados (com CTA `"Limpar filtros"`) de base realmente vazia (com CTA `"Nova Conta"` quando permitido pelo RBAC) e adicionar botão `"Tentar novamente"` em erros de carregamento.
- Padronizar integralmente a terminologia do frontend para **Fornecedor / Cliente** e **"recebimento(s)"** em Contas a Receber, auditando todas as referências visíveis ao usuário (tabelas, filtros, formulários, dialogs, tooltips, mensagens e testes) sem alterar contratos de API (`vendorId`, `customerId`).
- Aplicar polimento de modo Operate: `fontVariantNumeric: 'tabular-nums'` na tabela desktop e prévias de parcelamento, remoção de animação infinita (`pulse`) em chips `"Vencido"`, remoção de delay cumulativo em `MotionTableRow` e de emojis em UI contábil, rótulo `"Única"` para contas `1/1`, lista inicial no Autocomplete de fornecedor/cliente, `overflowX: 'auto'` em viewports `md`, preservação do status real (`Parcial`/`Pendente`) no `StatusChip` mobile, limpeza de estado em `onExited` em `ReceivablesPage`, exibição de todas as alocações no `PaymentHistoryTimeline`, separação em abas no `EditInstallmentDialog` de payables e microcopy contextual em regras financeiras sensíveis.

## Capabilities

### New Capabilities
- `accounts-web-reliability-and-polish`: Define os requisitos de RBAC na interface, acessibilidade WCAG 2.1 AA, edição inline resiliente, confirmações financeiras seguras, estados vazios/erro com recuperação, padronização terminológica integral (`Fornecedor`/`Cliente` e `recebimento(s)`) e polimento operacional das telas web de Contas a Pagar e Contas a Receber.

### Modified Capabilities
<!-- Nenhuma spec existente tem seus requisitos alterados por esta change. -->

## Impact

- **Frontend (`frontend/src/features/payables/`, `frontend/src/features/receivables/`, `frontend/src/features/payments/components/QuickPaymentDialog.tsx`, `frontend/src/shared/components/`):** alterações puramente de frontend, sem mudanças de API ou banco de dados.
- **Testes (`frontend/e2e/` e testes unitários do frontend):** atualização de seletores/textos afetados pela padronização terminológica (`Fornecedor`/`Cliente`) e cobertura de RBAC (`VIEWER`), acessibilidade e confirmações.
