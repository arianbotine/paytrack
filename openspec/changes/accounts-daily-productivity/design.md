# Design

## Context

Com a base de confiabilidade/RBAC (`accounts-ux-foundation-and-polish`) e a estação operacional (`accounts-operational-workbench`) estabelecidas, restam quatro atritos de alta frequência no dia a dia de gestores financeiros: (1) baixa bloqueada na linha pai de contas parceladas no desktop, (2) quitação individual uma a uma de contas do dia, (3) recadastro manual de contas mensais recorrentes e (4) saída do modal de conta quando o fornecedor/cliente ainda não existe. Veja `proposal.md` para a motivação completa.

O backend já oferece `POST /payments` (`CreatePaymentDto` com múltiplas alocações e `@Idempotent()`), `POST /vendors` e `POST /customers`, permitindo implementar toda esta change no `frontend/` sem novos endpoints.

## Goals / Non-Goals

**Goals:**
- Trazer para o desktop a mesma clareza de ações já alcançada no mobile: 1 CTA primário (`Pagar`/`Receber` mirando a próxima parcela aberta) + menu overflow `⋯`.
- Permitir seleção múltipla e baixa em lote de parcelas/contas em aberto usando `POST /payments` com barra flutuante de total em tempo real.
- Acelerar lançamentos recorrentes com a ação `"Duplicar"` (pré-preenchendo o `AccountFormDialog` com vencimento `+1 mês`).
- Permitir criar Fornecedor/Cliente sem sair do `AccountFormDialog` (`QuickCreateCounterparty`), espelhando `QuickCreateCategory` e `QuickCreateTag`.

**Non-Goals:**
- Alteração de endpoints do backend ou schema Prisma.
- Exportação CSV.
- Substituição dos modais atuais por um drawer lateral unificado (pode ser avaliado futuramente).

## Decisions

### 1. Ação primária + menu overflow na linha pai desktop (`AccountsTable`)
- **Decisão:** Reutilizar `getNextOpenInstallment(account.installments)` (já usado em `MobileAccountCardActions.tsx`) na linha pai da tabela desktop: exibir um botão primário claro de pagamento/recebimento sempre que houver parcela pendente/parcial, com tooltip explícito (`"Pagar 2ª parcela (vence 15/05)"`), e mover Editar, Histórico, Adicionar Parcelas, Duplicar e Excluir para um `<Menu>` overflow (`⋯`), filtrando opções conforme RBAC.
- **Alternativa considerada:** Manter os 4–5 `IconButton` lado a lado e apenas habilitar o botão de pagamento. Rejeitada porque mantém poluição visual e excesso de opções simultâneas na linha.

### 2. Baixa em lote sobre `POST /payments`
- **Decisão:** Adicionar seleção por checkbox nas linhas de contas que possuam ao menos uma parcela em aberto. Cada conta selecionada na linha pai mapeia para a sua próxima parcela aberta (com saldo pendente exato). Ao selecionar 1+ itens, exibir uma barra flutuante fixa na parte inferior (`zIndex: appBar`, oculta automaticamente enquanto `BatchPaymentDialog` estiver aberto) com contagem e soma total em `tabular-nums`, botão `"Limpar seleção"` e CTA `"Registrar pagamento/recebimento em lote"`. O modal `BatchPaymentDialog` fecha automaticamente caso a seleção seja zerada ou o contexto mude, coleta data/hora, forma de pagamento, referência e observações, lista o resumo das parcelas incluídas e envia um único `POST /payments` com todas as `allocations` e chave de idempotência, invalidando as queries de contas, pagamentos e dashboard ao concluir.
- **Alternativa considerada:** Disparar N chamadas `POST /payments/quick` em paralelo. Rejeitada porque cria N registros de pagamento separados, aumenta risco de falha parcial e perde a rastreabilidade de um lote único.

### 3. Ação "Duplicar" reutilizando `AccountFormDialog` em modo criação pré-preenchida
- **Decisão:** Estender `AccountFormDialog` com uma prop `initialDuplicateData` (distinta de `account` em modo edição) que pré-preenche fornecedor/cliente, categoria, tags, valor, quantidade de parcelas e observações, avançando a data do primeiro vencimento em `+1 mês` (preservando o dia do mês com clamp para o último dia quando o mês seguinte for mais curto, ex.: 31/01 -> 28/02) e criando uma nova conta (`POST`), nunca editando a original.
- **Alternativa considerada:** Criar um endpoint `POST /payables/:id/duplicate`. Rejeitada porque o usuário quase sempre quer revisar valor ou data antes de confirmar.

### 4. `QuickCreateCounterparty` no `AccountFormDialog`
- **Decisão:** Criar um componente leve `QuickCreateCounterparty` (diálogo compacto com nome obrigatório e campos opcionais básicos já suportados por `POST /vendors` / `POST /customers`), acionado por botão `"+"` ao lado do Autocomplete de Fornecedor/Cliente (respeitando RBAC de criação). Ao criar com sucesso, invalidar a lista de fornecedores/clientes e selecionar automaticamente o registro recém-criado no formulário.
- **Alternativa considerada:** Criar fornecedor/cliente inline apenas digitando texto livre e salvando no submit da conta. Rejeitada para evitar cadastros duplicados acidentais por erro de digitação.

## Risks / Trade-offs

- **[Seleção em lote desatualizada após troca de filtros ou organização]** → Limpar automaticamente o estado de seleção sempre que filtros, busca, ordenação ou `organizationId` mudarem.
- **[Diferença de arredondamento na soma do lote]** → Somar valores em centavos inteiros (`Math.round(amount * 100)`) na barra flutuante e no payload de `POST /payments` para evitar drift de ponto flutuante (`Decimal(15,2)`).
- **[Duplicação com datas no fim do mês (29, 30, 31)]** → Usar utilitário determinístico de avanço mensal com clamp no último dia do mês destino e testes unitários cobrindo anos bissextos.
