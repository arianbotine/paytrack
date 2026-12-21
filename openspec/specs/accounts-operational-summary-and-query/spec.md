# Accounts Operational Summary and Query Specification

## Purpose

Define o contrato de consulta operacional (`search`, `sortBy`, `sortOrder` e `summary` agregado) dos endpoints `GET /payables` e `GET /receivables` e a faixa de resumo financeiro (`AccountSummaryBar`) nas telas web de Contas a Pagar e Contas a Receber.

## Requirements

### Requirement: Consulta de contas com busca textual, ordenação e resumo agregado
Os endpoints `GET /payables` e `GET /receivables` SHALL suportar busca textual (`search`), ordenação configurável (`sortBy` e `sortOrder`) e retornar um objeto `summary` agregado sobre todo o recorte filtrado (`totalAmount`, `settledAmount`, `pendingAmount`, `overdueAmount`, `overdueCount`), preservando precisão `Decimal(15,2)` e isolamento estrito por `organizationId`.

#### Scenario: Listagem filtrada retorna resumo agregado completo
- **WHEN** um usuário autenticado consulta `GET /payables` ou `GET /receivables` com filtros e paginação (`skip`, `take`)
- **THEN** a resposta inclui o objeto `summary` calculado sobre todas as contas da organização que atendem aos filtros ativos (não apenas a página retornada), sem vazar registros de outras organizações

#### Scenario: Busca textual e ordenação na listagem
- **WHEN** a consulta informa `search` e/ou `sortBy` (`nextDueDate`, `amount`, `counterparty`, `status`, `createdAt`) com `sortOrder` (`asc` ou `desc`)
- **THEN** a API filtra de forma case-insensitive por nome do fornecedor/cliente, observações ou categoria e retorna os registros ordenados conforme solicitado

### Requirement: Faixa de resumo financeiro e atualização explícita nas listagens de contas
As telas `/payables` e `/receivables` SHALL exibir uma faixa compacta de resumo (`AccountSummaryBar`) acima da tabela apresentando a contagem `"Mostrando X de Y"`, os totais do recorte filtrado (Em aberto, Vencido e Pago/Recebido) com dígitos tabulares e um botão explícito de atualização manual, sem botão de exportação CSV.

#### Scenario: Visualização de totais do recorte filtrado
- **WHEN** o usuário abre `/payables` ou `/receivables` ou aplica qualquer filtro
- **THEN** a `AccountSummaryBar` exibe a contagem `"Mostrando X de Y"` e os valores monetários em BRL correspondentes ao `summary` retornado pela API, atualizando-se imediatamente quando o filtro muda

#### Scenario: Atualização manual sem polling automático
- **WHEN** o usuário aciona o botão `"Atualizar"` na `AccountSummaryBar`
- **THEN** a listagem e os totais são recarregados explicitamente com feedback visual de carregamento, sem polling automático em segundo plano

### Requirement: Ordenação interativa nas colunas da tabela de contas
A tabela desktop de Contas a Pagar e Contas a Receber SHALL oferecer ordenação clicável nas colunas principais (`Fornecedor`/`Cliente`, `Valor`, `Próximo vencimento` e `Status`) via `TableSortLabel`, sincronizada com os parâmetros `sortBy` e `sortOrder` da URL.

#### Scenario: Ordenação clicando no cabeçalho da coluna
- **WHEN** o usuário clica no cabeçalho de uma coluna ordenável em `AccountsTable`
- **THEN** a direção de ordenação é aplicada/alternada, refletida na URL (`sortBy`, `sortOrder`) e recarregada a partir da primeira página da consulta
