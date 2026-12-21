# Proposal

## Why

Tarefas rotineiras de alta frequência em Contas a Pagar e Contas a Receber ainda exigem cliques excessivos no desktop: contas parceladas bloqueiam o botão de pagamento na linha pai (forçando expansão manual), quitar múltiplas contas do dia exige repetir o fluxo uma a uma, lançar despesas/receitas recorrentes exige preencher tudo do zero e encontrar um fornecedor/cliente novo obriga o usuário a abandonar o modal de criação da conta.

## What Changes

- Habilitar baixa em 1 clique na linha pai no desktop mesmo para contas parceladas (reutilizando `getNextOpenInstallment`, em paridade com o mobile), com tooltip contextual identificando a parcela alvo e seu vencimento, e consolidar ações secundárias (Editar, Histórico, Adicionar Parcelas, Duplicar, Excluir) em um menu overflow `⋯`.
- Implementar **baixa em lote (Batch Payment)** na tabela desktop: seleção múltipla de contas/parcelas em aberto via checkboxes, barra flutuante inferior com contagem e soma em tempo real, e modal enxuto de confirmação enviando múltiplas alocações em uma única chamada idempotente ao endpoint existente `POST /payments`.
- Adicionar a ação **"Duplicar"** no menu de ações da conta, abrindo `AccountFormDialog` pré-preenchido com fornecedor/cliente, categoria, tags, valor e vencimento avançado em `+1 mês` para acelerar lançamentos recorrentes.
- Adicionar criação rápida inline de Fornecedor/Cliente (`QuickCreateCounterparty`) diretamente no `AccountFormDialog`, espelhando `QuickCreateCategory` e `QuickCreateTag` sobre os endpoints já existentes de `vendors` e `customers`.

## Capabilities

### New Capabilities
- `accounts-daily-productivity-workflows`: Define os fluxos de produtividade diária nas telas web de Contas a Pagar e Contas a Receber — baixa em 1 clique na linha pai no desktop com menu overflow, baixa em lote via `POST /payments`, duplicação rápida de conta e cadastro inline de Fornecedor/Cliente.

### Modified Capabilities
<!-- Nenhuma spec existente tem seus requisitos alterados por esta change. -->

## Impact

- **Frontend (`frontend/src/shared/components/AccountsTable.tsx`, `AccountFormDialog.tsx`, `QuickCreateCounterparty.tsx`, `BatchPaymentDialog.tsx`, `BatchSelectionBar.tsx`, `frontend/src/features/payables/`, `frontend/src/features/receivables/`):** alterações exclusivamente no frontend reutilizando endpoints existentes (`POST /payments`, `POST /vendors`, `POST /customers`).
- **RBAC:** todas as novas ações respeitam estritamente as permissões do papel autenticado (`OWNER`, `ADMIN`, `ACCOUNTANT` para escrita/baixa; ocultas para `VIEWER`).
- **Fora de escopo:** exportação CSV e migração de modais para drawer lateral unificado.
