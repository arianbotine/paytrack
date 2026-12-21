# Proposal

## Why

Ao abrir **Contas a Pagar** (`/payables`) ou **Contas a Receber** (`/receivables`) na rotina diária, gestores financeiros e contadores não têm visibilidade imediata dos totais do recorte filtrado (em aberto, vencido e quitado), não conseguem buscar por texto livre nem ordenar colunas, e precisam expandir o painel de filtros até para selecionar `Status` ou períodos comuns de vencimento — ficando atrás da experiência operacional já estabelecida em `/payments`.

## What Changes

- Estender `GET /payables` e `GET /receivables` no backend para suportar busca textual (`search`), ordenação configurável (`sortBy` e `sortOrder`) e retornar um objeto `summary` agregado sobre todo o recorte filtrado (`totalAmount`, `settledAmount`, `pendingAmount`, `overdueAmount`, `overdueCount`) com precisão `Decimal(15,2)` e isolamento estrito por `organizationId`.
- Introduzir o componente `AccountSummaryBar` acima das listagens de Contas a Pagar e Contas a Receber exibindo contagem `"Mostrando X de Y"`, totais financeiros do recorte (Em aberto, Vencido, Pago/Recebido) e botão explícito de atualização manual (sem exportação CSV neste momento).
- Promover os filtros mais frequentes — campo de busca textual com debounce, chips de `Status` e atalhos rápidos de vencimento (`Vencidas`, `Hoje`, `7 dias`, `Este mês`) — para a área sempre visível (`primaryContent`) do `FilterPanel`, mantendo filtros secundários (Fornecedor/Cliente, Categoria, Tags, Tags de Parcelas e Mês específico) na área expansível.
- Adicionar ordenação clicável (`TableSortLabel`) nos cabeçalhos das colunas principais de `AccountsTable` (`Próximo vencimento`, `Valor`, `Fornecedor`/`Cliente`, `Status`), sincronizando busca, filtros, presets de vencimento e ordenação com a URL.

## Capabilities

### New Capabilities
- `accounts-operational-summary-and-query`: Define o contrato de consulta operacional de `GET /payables` e `GET /receivables` (busca textual, ordenação configurável e objeto `summary` agregado) e a faixa de resumo financeiro (`AccountSummaryBar`) com atualização explícita nas telas web, excluindo exportação CSV.

### Modified Capabilities
- `web-financial-filters`: Estender os requisitos de acesso direto a filtros frequentes e sincronização de URL para promover busca textual, chips de Status e atalhos rápidos de vencimento (`Vencidas`, `Hoje`, `7 dias`, `Este mês`) para `primaryContent` em Contas a Pagar e Contas a Receber, sincronizando `search`, `sortBy` e `sortOrder` na URL.

## Impact

- **Backend (`backend/src/shared/dto/account.dto.ts`, `backend/src/modules/payables/`, `backend/src/modules/receivables/`):** evolução retrocompatível nos DTOs de filtro, repositórios e serviços de listagem; nenhuma alteração de schema Prisma necessária.
- **Frontend (`frontend/src/shared/hooks/useAccounts.ts`, `frontend/src/shared/components/AccountFilters.tsx`, `frontend/src/shared/components/AccountsTable.tsx`, `frontend/src/shared/components/AccountSummaryBar.tsx`, `frontend/src/features/payables/`, `frontend/src/features/receivables/`):** novos parâmetros de consulta, componente de resumo e controles de busca/ordenação/presets.
- **Fora de escopo:** exportação CSV nas listagens de Contas a Pagar e Contas a Receber.
