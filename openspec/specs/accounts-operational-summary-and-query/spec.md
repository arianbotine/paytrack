# Accounts Operational Summary and Query Specification

## Purpose

Define o contrato de consulta operacional (`search`, `sortBy`, `sortOrder` e `summary` agregado) dos endpoints `GET /payables` e `GET /receivables` e a faixa de resumo financeiro (`AccountSummaryBar`) nas telas web de Contas a Pagar e Contas a Receber.

## Requirements

### Requirement: Consulta de contas com busca textual, ordenação e resumo agregado
Os endpoints `GET /payables` e `GET /receivables` SHALL acionar a materialização interna sob demanda de séries recorrentes contínuas da organização antes da consulta, suportar `search`, `sortBy` e `sortOrder`, incluir metadados de série recorrente nas contas vinculadas, retornar `recurrenceSync` quando novas contas forem geradas e calcular o `summary` agregado sobre todo o recorte filtrado com precisão `Decimal(15,2)` e isolamento por `organizationId`.

#### Scenario: Listagem filtrada retorna resumo agregado completo
- **WHEN** um usuário autenticado consulta `GET /payables` ou `GET /receivables` com filtros e paginação (`skip`, `take`)
- **THEN** a resposta inclui os metadados da série recorrente nas contas originadas de recorrência, inclui o objeto `summary` calculado sobre todas as contas da organização que atendem aos filtros ativos (não apenas a página retornada e sem dupla contagem entre contas agrupadas), sem vazar registros de outras organizações

#### Scenario: Listagem informa quando novas contas recorrentes foram materializadas internamente
- **WHEN** a consulta a `GET /payables` ou `GET /receivables` dispara o Lazy Catch-up interno e gera uma ou mais novas contas recorrentes para a organização
- **THEN** as contas recém-geradas já aparecem na resposta (quando compatíveis com os filtros) e no cálculo de `summary`, e a resposta inclui `recurrenceSync` com `generatedCount` e `updatedSeriesCount` para feedback visual ao usuário

#### Scenario: Busca textual e ordenação na listagem
- **WHEN** a consulta informa `search` e/ou `sortBy` (`nextDueDate`, `amount`, `counterparty`, `status`, `createdAt`) com `sortOrder` (`asc` ou `desc`)
- **THEN** a API filtra de forma case-insensitive por nome do fornecedor/cliente, observações ou categoria e retorna os registros ordenados conforme solicitado

### Requirement: Faixa de resumo financeiro e atualização explícita nas listagens de contas
As telas `/payables` e `/receivables` SHALL exibir uma faixa compacta de resumo (`AccountSummaryBar`) acima da tabela apresentando a contagem `"Mostrando X de Y"`, os totais do recorte filtrado (Em aberto, Vencido e Pago/Recebido) com dígitos tabulares, um botão explícito de atualização manual e feedback visual claro durante a carga/sincronização de contas (incluindo notificação quando novas ocorrências recorrentes forem geradas automaticamente), sem botão de exportação CSV.

#### Scenario: Visualização de totais do recorte filtrado
- **WHEN** o usuário abre `/payables` ou `/receivables` ou aplica qualquer filtro
- **THEN** a `AccountSummaryBar` exibe a contagem `"Mostrando X de Y"` e os valores monetários em BRL correspondentes ao `summary` retornado pela API, atualizando-se imediatamente quando o filtro muda

#### Scenario: Atualização manual sem polling automático
- **WHEN** o usuário aciona o botão `"Atualizar"` na `AccountSummaryBar`
- **THEN** a listagem e os totais são recarregados explicitamente com feedback visual de carregamento (`"Atualizando..."` e indicador de progresso), sem polling automático em segundo plano, e caso o backend informe `recurrenceSync.generatedCount > 0`, uma notificação clara informa quantas novas contas recorrentes foram geradas

### Requirement: Ordenação interativa nas colunas da tabela de contas
A tabela desktop de Contas a Pagar e Contas a Receber SHALL oferecer ordenação clicável nas colunas principais (`Fornecedor`/`Cliente`, `Valor`, `Próximo vencimento` e `Status`) via `TableSortLabel`, sincronizada com os parâmetros `sortBy` e `sortOrder` da URL.

#### Scenario: Ordenação clicando no cabeçalho da coluna
- **WHEN** o usuário clica no cabeçalho de uma coluna ordenável em `AccountsTable`
- **THEN** a direção de ordenação é aplicada/alternada, refletida na URL (`sortBy`, `sortOrder`) e recarregada a partir da primeira página da consulta
