# Tasks

## 1. Baixa em 1 Clique no Desktop e Menu Overflow (`⋯`)

- [x] 1.1 Habilitar o botão primário de pagamento/recebimento na linha pai de `frontend/src/shared/components/AccountsTable.tsx` para qualquer conta com parcela em aberto (inclusive parceladas), reutilizando `getNextOpenInstallment` com tooltip contextual (`"Pagar/Receber Xª parcela — vence DD/MM"`), e consolidar Editar, Histórico, Adicionar Parcelas, Duplicar e Excluir em um `<Menu>` overflow acessível por teclado respeitando RBAC; verificar em contas únicas e parceladas

## 2. Baixa em Lote (Batch Payment via `POST /payments`)

- [x] 2.1 Adicionar estado de seleção múltipla por checkbox na tabela desktop (`AccountsTable.tsx`) para contas/parcelas em aberto (oculto para usuários sem permissão de baixa), com limpeza automática da seleção quando filtros, busca, ordenação ou `organizationId` mudarem; verificar com teste unitário de estado/limpeza
- [x] 2.2 Criar `frontend/src/shared/components/BatchSelectionBar.tsx` (barra flutuante inferior exibindo contagem, soma em centavos inteiros formatada em BRL com `tabular-nums`, `"Limpar seleção"` e CTA de baixa em lote) e `frontend/src/shared/components/BatchPaymentDialog.tsx` enviando um único `POST /payments` idempotente com todas as alocações selecionadas e invalidando queries de contas, pagamentos e dashboard; verificar com teste de integração/E2E cobrindo quitação de múltiplas contas

## 3. Duplicação Rápida de Conta (+1 Mês)

- [x] 3.1 Criar utilitário determinístico de avanço mensal de datas (com clamp para dias 29–31 no último dia do mês destino, incluindo anos bissextos) com testes unitários, e estender `AccountFormDialog.tsx` com `initialDuplicateData` em modo criação pré-preenchida; conectar a ação `"Duplicar"` no menu overflow de `PayablesPage` e `ReceivablesPage` (respeitando `canCreate`) e verificar que cria novo registro sem alterar a conta original

## 4. Cadastro Rápido de Fornecedor/Cliente no `AccountFormDialog`

- [x] 4.1 Criar `frontend/src/shared/components/QuickCreateCounterparty.tsx` (reutilizando `POST /vendors` e `POST /customers`) espelhando `QuickCreateCategory`/`QuickCreateTag`, integrar o botão `"+"` ao lado do Autocomplete de Fornecedor/Cliente no `AccountFormDialog.tsx` respeitando RBAC e selecionar automaticamente o registro recém-criado após invalidar a lista; verificar criação inline em Contas a Pagar e Contas a Receber e rodar `cd frontend && npm run build`
