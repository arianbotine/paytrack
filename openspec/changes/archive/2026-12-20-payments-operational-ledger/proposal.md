# Proposal

## Why

A aba de Pagamentos (`/payments`) ocupa um espaço nobre na navegação principal (incluindo um dos 4 slots da barra inferior mobile), mas hoje opera apenas como uma lista cronológica crua sem busca, sem totais do recorte, sem link para a conta de origem e com um diálogo de exclusão genérico. Como resultado, a tela é subutilizada — servindo quase exclusivamente para localizar e estornar pagamentos lançados por engano, ainda com alto risco operacional e atrito de UX — enquanto sobrepõe parcialmente a aba de detalhes de Relatórios (`/reports/payments`).

Transformar `/payments` em um **Extrato Operacional de Movimentações** resolve esse vazio de propósito: dá ao gestor financeiro e ao contador uma superfície dedicada à conferência diária de caixa realizado, auditoria de comprovantes, localização rápida de lançamentos recentes/retroativos e estorno seguro com retorno imediato à conta de origem, mantendo `/reports/payments` focado em análise temporal e gerencial.

## What Changes

- **API `GET /payments` (`backend/src/modules/payments/` e `PaymentsRepository`)**:
  - Adicionar busca textual (`search`) por referência/comprovante, observações, nome do credor e nome do devedor, com composição segura via `AND` para não sobrescrever filtros simultâneos (`type`, `vendorId`, `customerId`).
  - Adicionar ordenação configurável (`sortBy`: `paymentDate` | `createdAt` | `amount`; `sortOrder`: `desc` | `asc`), permitindo listar movimentações por "Lançados recentemente" (`createdAt desc`) para encontrar rapidamente baixas com data retroativa errada.
  - Retornar objeto `summary` agregado para o recorte filtrado (`totalPayables`, `totalReceivables`, `netBalance`, `payableCount`, `receivableCount`), calculado no banco com precisão `Decimal(15,2)` e estritamente isolado por `organizationId`.
  - Enriquecer o payload de alocações em `findPaginated` com `vendor.id` / `customer.id`, `category` (`id`, `name`, `color`) e `notes` da conta vinculada para habilitar navegação contextual ("Ver conta") e contexto visual da conta.
- **Extrato Operacional em `/payments` (`frontend/src/features/payments/`)**:
  - Promover controles frequentes para a área sempre visível (`primaryContent`) do `FilterPanel`: busca textual, seletor de tipo (`Todos` / `Pagamentos` / `Recebimentos`), atalhos rápidos de período (`Hoje`, `7 dias`, `Este mês`, `Mês passado`, `Todo o período`) e seletor de ordenação; manter filtros avançados (Credor, Devedor, Forma de pagamento em multi-select compacto substituindo a parede de 11 chips, intervalo personalizado) na área expansível, sincronizados na URL.
  - Adicionar faixa compacta de KPIs do recorte filtrado (Total Pago, Total Recebido, Saldo Líquido e contador `"Mostrando X de Y"`), além de ação de atualização explícita (substituindo polling automático de 30s com `gcTime: 0`) e exportação CSV do recorte.
  - Exibir data/hora exata (`dd/MM/yyyy HH:mm`) como dado primário na tabela desktop, aplicar `fontVariantNumeric: 'tabular-nums'`, mostrar referência/comprovante visível com ação de copiar, adicionar link direto `"Ver conta"` para `/payables` ou `/receivables` (reaproveitando o deep-link já existente via `vendorId`/`customerId` + `accountId` + `installmentId`) e remover animação escalonada `index * 0.03s`.
  - Substituir o `ConfirmDialog` genérico por um `DeletePaymentDialog` contextual com resumo do valor, contraparte, data, método, lista de parcelas que terão o saldo restaurado, alerta para múltiplas alocações, bloqueio de fechamento durante `isDeleting` e atalho pós-estorno para abrir a conta e relançar.
  - Enriquecer `EditPaymentDialog` com resumo de valor/parcelas e aviso curto explicando que alterações de valor exigem estorno e nova baixa, corrigindo desmontagem abrupta no fechamento (`onExited`).
  - Alinhar a UI ao RBAC do backend (`DELETE` apenas `OWNER`/`ADMIN`; `PATCH` apenas `OWNER`/`ADMIN`/`ACCOUNTANT`; `VIEWER` somente leitura), propagar mensagens reais de erro da API nos toasts, tratar `isError` em `GET /payments` com estado de erro recuperável (nunca mascarado como estado vazio), diferenciar estado vazio filtrado de vazio real, tratar `allocations` vazio/múltiplo com segurança e corrigir acessibilidade WCAG 2.1 AA (detalhes focáveis por teclado, `aria-expanded`, `aria-label` contextuais e alvos de 44px no mobile).
  - Unificar terminologia (títulos dinâmicos Pagamento vs. Recebimento) e padronizar ícones compartilhados com `PaymentsReportDetailsTable`.

## Capabilities

### New Capabilities
- `payments-operational-ledger`: Extrato operacional de movimentações financeiras em `/payments` e `GET /payments`, cobrindo busca textual, ordenação (`paymentDate`/`createdAt`/`amount`), agregação de resumo financeiro do recorte (`summary`), navegação contextual para a conta de origem ("Ver conta"), estorno/edição contextuais seguros, alinhamento de RBAC na interface, resiliência de estados (erro/vazio/múltiplas alocações) e acessibilidade WCAG 2.1 AA.

### Modified Capabilities
- `web-financial-filters`: Estender os filtros operacionais da tela de Pagamentos para expor busca textual, atalhos rápidos de período, ordenação e seletor de tipo em área sempre visível (`primaryContent`), substituir a parede de chips de método por controle multi-select compacto e persistir os novos parâmetros (`search`, `sortBy`, `sortOrder`) na URL.

## Impact

- **Backend**: `backend/src/modules/payments/dto/payment.dto.ts`, `backend/src/modules/payments/use-cases/query-payments.use-case.ts`, `backend/src/infrastructure/database/repositories/payments.repository.ts` e testes unitários/E2E correspondentes. Nenhuma alteração de schema Prisma ou migração de banco de dados necessária.
- **Frontend**: `frontend/src/features/payments/` (`PaymentsPage.tsx`, `PaymentsTable.tsx`, `PaymentFilters.tsx`, `MobilePaymentCard.tsx`, `EditPaymentDialog.tsx`, novo `DeletePaymentDialog.tsx`, `hooks/usePayments.ts`, `types.ts`), `frontend/src/shared/utils/filterSearchParams.ts`, ajuste de consistência de ícones em `frontend/src/features/reports/components/PaymentsReportDetailsTable.tsx` e testes E2E em `frontend/e2e/`.
- **Fronteira de produto**: `/reports/payments` permanece inalterado em seu papel analítico (gráficos, tendências e comparativos mensais), sem remoção de funcionalidades existentes.
