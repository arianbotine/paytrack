# Design

## Context

`PaymentsPage` (`/payments`) já opera como uma estação financeira completa (`payments-operational-ledger`), com `summary` agregado no backend, faixa `PaymentSummaryBar`, busca textual, ordenação configurável e controles frequentes sempre visíveis em `primaryContent` do `FilterPanel`. Já `PayablesPage` e `ReceivablesPage` descartam o `total` retornado por `useAccounts`, não possuem resumo financeiro, busca textual nem ordenação, e iniciam com o `FilterPanel` recolhido ocultando até `Status`. Veja `proposal.md` para a motivação completa.

No backend, `BaseAccountFilterDto` (`backend/src/shared/dto/account.dto.ts`) já aceita `installmentDueDateFrom` e `installmentDueDateTo`, permitindo implementar presets rápidos de vencimento sem criar novos parâmetros de data na API.

## Goals / Non-Goals

**Goals:**
- Estender `GET /payables` e `GET /receivables` de forma retrocompatível com `search`, `sortBy`, `sortOrder` e objeto `summary` agregado sobre todo o recorte filtrado.
- Garantir precisão `Decimal(15,2)` e isolamento estrito por `organizationId` nas consultas e agregações.
- Exibir `AccountSummaryBar` acima das listagens com contagem `"Mostrando X de Y"`, totais (Em aberto, Vencido, Pago/Recebido) e atualização explícita.
- Promover busca textual, chips de Status e presets de vencimento (`Vencidas`, `Hoje`, `7 dias`, `Este mês`) para `primaryContent` do `FilterPanel`, sincronizando filtros, busca e ordenação com a URL.

**Non-Goals:**
- Exportação CSV nas telas de Contas a Pagar e Contas a Receber (explicitamente excluída neste momento).
- Alteração de schema Prisma ou criação de migrações de banco.
- Baixa em 1 clique no desktop, baixa em lote, duplicação ou cadastro rápido de contraparte (escopo de `accounts-daily-productivity`).

## Decisions

### 1. Contrato de resposta `summary` em `GET /payables` e `GET /receivables`
- **Decisão:** Adicionar o campo `summary` ao payload de listagem de ambos os endpoints, seguindo o padrão de `GET /payments`:
  ```ts
  summary: {
    totalAmount: number;
    settledAmount: number;
    pendingAmount: number;
    overdueAmount: number;
    overdueCount: number;
  }
  ```
  Calculado no repositório/serviço sobre o mesmo `where` filtrado (com `organizationId` obrigatório), agregando em decimal no banco/serviço e convertendo para número com 2 casas decimais apenas na fronteira da resposta.
- **Alternativa considerada:** Somar apenas os itens carregados no cliente (página atual do infinite scroll). Rejeitada porque exibiria totais incorretos quando o recorte tem mais de 20 contas.

### 2. Busca textual (`search`) e ordenação (`sortBy`, `sortOrder`) em `BaseAccountFilterDto`
- **Decisão:** Adicionar em `BaseAccountFilterDto`:
  - `search?: string` (trimmed; busca case-insensitive em nome do fornecedor/cliente, observações da conta e categoria).
  - `sortBy?: 'nextDueDate' | 'amount' | 'counterparty' | 'status' | 'createdAt'` (padrão atual preservado quando omitido).
  - `sortOrder?: 'asc' | 'desc'` (padrão `'asc'` para `nextDueDate`, `'desc'` para `createdAt`).
- **Alternativa considerada:** Filtrar e ordenar no frontend. Rejeitada porque quebra com paginação/infinite scroll.

### 3. Presets rápidos de vencimento sobre parâmetros já existentes
- **Decisão:** Mapear os presets em `AccountFilters.tsx` usando a data local do usuário (`YYYY-MM-DD`, sem deslocamento UTC):
  - `Vencidas`: comportamento já existente (`onlyOverdue` / `installmentDueDateTo = ontem` + status pendente/parcial).
  - `Hoje`: `installmentDueDateFrom = hoje`, `installmentDueDateTo = hoje`.
  - `7 dias`: `installmentDueDateFrom = hoje`, `installmentDueDateTo = hoje + 7 dias`.
  - `Este mês`: `installmentDueDateFrom = primeiro dia do mês`, `installmentDueDateTo = último dia do mês`.
- **Alternativa considerada:** Criar um enum de preset no backend. Rejeitada para manter o backend desacoplado do fuso horário local do navegador.

### 4. Reutilização de `primaryContent` no `FilterPanel`
- **Decisão:** Passar busca textual com debounce (300ms), seletor de Tags, chips de Status e presets de vencimento via `primaryContent` do `FilterPanel` (padrão já adotado em `PaymentFilters.tsx`), mantendo filtros secundários (`Fornecedor`/`Cliente`, `Categoria`, `Tags de Parcelas`, `Mês do próximo vencimento`) no conteúdo expansível.
- **Alternativa considerada:** Deixar o painel aberto por padrão (`defaultExpanded = true`). Rejeitada porque empurra a tabela para baixo em telas menores e expõe 6+ controles de uma vez.

## Risks / Trade-offs

- **[Custo de agregação `summary` em recortes grandes]** → Executar a consulta de agregação em paralelo (`Promise.all`) com a listagem paginada e a contagem `total`, aproveitando os índices existentes por `organizationId` e status/vencimento.
- **[Divergência de fuso horário nos presets "Hoje" / "7 dias"]** → Calcular sempre as datas-limite a partir da data local do navegador no formato `YYYY-MM-DD` (mesmo contrato já validado em `web-financial-filters`).
- **[Conflito entre `nextDueMonth` e presets de intervalo de vencimento]** → Ao selecionar um preset (`Hoje`, `7 dias`, `Este mês`, `Vencidas`), limpar `nextDueMonth` automaticamente (e vice-versa) para evitar filtros mutuamente excludentes que zeram a lista sem explicação.
