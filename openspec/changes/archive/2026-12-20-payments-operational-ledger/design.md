# Design

## Context

Veja [proposal.md](./proposal.md) para a motivação e o escopo. O módulo de pagamentos já segue a arquitetura refatorada do backend (`controller` -> `service` -> `use-cases` -> `PaymentsRepository`) e no frontend vive isolado em `frontend/src/features/payments/` usando TanStack Query, React Router (`useSearchParams`) e o `FilterPanel` compartilhado.

Restrições técnicas observadas no código atual:
- `PaymentsRepository.buildWhereClause` hoje sobrescreve `where.allocations` quando `type`, `vendorId` ou `customerId` são combinados; adicionar `search` exige composição segura com `where.AND`.
- `PAYMENT_SUMMARY_INCLUDE` seleciona apenas `vendor.name` e `customer.name`, omitindo `vendor.id`, `customer.id`, `category` e `notes` da conta.
- `/payables` e `/receivables` já implementam navegação contextual via URL (`vendorId`/`customerId`, `accountId`, `installmentId` — ver spec `due-alert-account-navigation`), portanto o link `"Ver conta"` em `/payments` não exige alterações nessas duas telas.
- `FilterPanel` já aceita a prop `primaryContent` para controles sempre visíveis acima da área expansível.
- Toda leitura e agregação deve derivar `organizationId` do contexto autenticado e manter precisão `Decimal(15,2)` com datas em UTC/ISO no backend e fuso local na UI.

## Goals / Non-Goals

**Goals:**
- Estender `GET /payments` de forma retrocompatível com `search`, `sortBy`, `sortOrder`, `summary` agregado no banco e metadados mínimos da conta nas alocações.
- Reposicionar `/payments` como Extrato Operacional de Movimentações com baixa carga cognitiva, conferência rápida, estorno seguro e conformidade WCAG 2.1 AA.
- Alinhar a UI às regras de RBAC já aplicadas no `PaymentsController` e eliminar divergências de ícones/terminologia com `PaymentsReportDetailsTable`.

**Non-Goals:**
- Não alterar o schema Prisma nem criar migrações de banco de dados.
- Não introduzir fluxo de criação/baixa multi-alocação direto em `/payments` nesta entrega (mantido fora do escopo escolhido).
- Não remover ou simplificar `/reports/payments` nem sua aba de detalhes.
- Não alterar o app `mobile/` ou `bff-mobile/` nesta change.

## Decisions

### 1. Composição de `where` com `AND` e cálculo de `summary` no banco (`PaymentsRepository`)
- **Decisão:** Refatorar `PaymentsRepository.buildWhereClause` para acumular predicados de `allocations` e `search` em `where.AND: Prisma.PaymentWhereInput[]`, sempre ancorado em `{ organizationId }`. Calcular `summary` em paralelo a `findMany` e `count` dentro de `findPaginated` (usando agregações sobre `PaymentAllocation` vinculadas ao mesmo `where` de `Payment`, ou queries agregadas por `payableInstallmentId IS NOT NULL` vs `receivableInstallmentId IS NOT NULL` com `Prisma.Decimal`), convertendo para `number` na fronteira do `ListPaymentsUseCase` via `MoneyUtils` (mantendo precisão em centavos).
- **Alternativa considerada:** Somar `payments` no frontend a partir da lista carregada. Rejeitada porque `usePayments` usa paginação infinita (`take = 20`) — somar no cliente daria totais incorretos sempre que `total > 20` e violaria a precisão financeira.

### 2. Ordenação configurável com tie-breaker determinístico
- **Decisão:** Aceitar `sortBy?: 'paymentDate' | 'createdAt' | 'amount'` (padrão `'paymentDate'`) e `sortOrder?: 'asc' | 'desc'` (padrão `'desc'`) no `PaymentFilterDto`, aplicando tie-breaker secundário `{ createdAt: 'desc' }` (ou `{ id: 'desc' }` quando `sortBy === 'createdAt'`) para garantir paginação estável com `skip`/`take`.
- **Alternativa considerada:** Ordenação apenas no cliente. Rejeitada porque quebra a paginação infinita e não permite localizar um lançamento retroativo que esteja fora da primeira página.

### 3. Enriquecimento do `PAYMENT_SUMMARY_INCLUDE` para deep-link `"Ver conta"`
- **Decisão:** Incluir `vendor: { select: { id: true, name: true } }`, `customer: { select: { id: true, name: true } }`, `category: { select: { id: true, name: true, color: true } }` e `notes: true` em `payable` e `receivable` no `PAYMENT_SUMMARY_INCLUDE`. No frontend, montar a rota `/payables?vendorId=<id>&accountId=<payableId>&installmentId=<instId>` (ou equivalente em `/receivables`), reaproveitando 100% do mecanismo já existente em `due-alert-account-navigation`.
- **Alternativa considerada:** Criar nova rota de detalhe de pagamento ou modal de detalhe da conta. Rejeitada para evitar duplicação de telas e manter o fluxo enxuto.

### 4. Ergonomia dos filtros via `FilterPanel.primaryContent` + debounce na busca
- **Decisão:** Usar `primaryContent` do `FilterPanel` para exibir sempre: campo de busca (`search` com debounce de ~300ms antes de atualizar query/URL), `ToggleButtonGroup` de Tipo (`Todos`/`Pagamentos`/`Recebimentos`), chips de atalho de período (`Hoje`, `7 dias`, `Este mês`, `Mês passado`, `Todo o período` — calculados com data local sem deslocamento UTC) e seletor de ordenação. Na área expansível ficam Credor, Devedor, Forma de pagamento em `Autocomplete` multi-select (substituindo os 11 chips) e intervalo de datas personalizado.
- **Alternativa considerada:** Manter todos os filtros dentro do painel recolhido ou trocar para modo `staged`. Rejeitada porque o modo `instant` já é o padrão das listagens operacionais na spec `web-financial-filters`, e deixar os 4 controles diários visíveis elimina o clique repetitivo.

### 5. `DeletePaymentDialog` contextual + retorno pós-estorno e correção de `EditPaymentDialog`
- **Decisão:** Criar `DeletePaymentDialog.tsx` dedicado em `frontend/src/features/payments/components/`, exibindo título dinâmico (`Excluir Pagamento` / `Excluir Recebimento`), card resumo (contraparte, valor `tabular-nums`, data/hora, forma de pagamento, referência), lista de parcelas afetadas com alerta destacado quando `allocations.length > 1`, e bloqueio de fechamento enquanto `isDeleting`. Após sucesso, exibir feedback com ação opcional para abrir a conta de origem (`/payables` ou `/receivables`) quando houver conta vinculada. Em `EditPaymentDialog.tsx`, exibir cabeçalho read-only com valor e parcelas + aviso de imutabilidade do valor e limpar `selectedPayment` via `TransitionProps.onExited`.
- **Alternativa considerada:** Estender o `ConfirmDialog` genérico com props específicas de pagamento. Rejeitada para não acoplar lógica de domínio financeiro a um componente compartilhado genérico.

### 6. Cache previsível, exportação CSV e ícones compartilhados
- **Decisão:** Em `usePayments.ts`, remover `refetchInterval: 30000`, ajustar `staleTime: 30_000` e `gcTime: 300_000` e expor `refetch` para botão explícito `"Atualizar"` na página. Implementar exportação CSV em utilitário dedicado (`frontend/src/features/payments/utils/exportPaymentsCsv.ts`) buscando os registros do recorte atual via API (com limite seguro e feedback de progresso). Extrair constantes/helper compartilhado de ícone e cor para `payable` vs `receivable` utilizado tanto em `PaymentsTable`/`MobilePaymentCard` quanto em `PaymentsReportDetailsTable`.

## Risks / Trade-offs

- **[Performance em `search` com `contains` case-insensitive em múltiplas relações]** → Limitar busca a campos curtos indexáveis/relevantes (`reference`, `notes`, `vendor.name`, `customer.name`), aplicar debounce de 300ms no frontend e sempre filtrar primeiro por `organizationId` (e datas quando presentes).
- **[Paginação + `summary` executando consulta adicional no `GET /payments`]** → Executar `findMany`, `count` e agregação de `summary` em `Promise.all` dentro de `findPaginated`; para páginas seguintes da paginação infinita (`skip > 0`), o frontend pode continuar exibindo o `summary` da primeira página ou manter consistência sem bloquear a UI.
- **[Exportação CSV de recortes muito grandes]** → Paginar em lotes controlados (ou impor teto claro com aviso ao usuário em português) para evitar travar o navegador ou sobrecarregar a API.
- **[Quebra de testes E2E existentes de filtros em `/payments`]** → Atualizar e expandir os testes em `frontend/e2e/` acompanhando a promoção dos controles para `primaryContent` e o novo `DeletePaymentDialog`.

## Migration Plan

- Nenhuma migração de banco de dados necessária.
- A resposta de `GET /payments` permanece retrocompatível (mantém `{ data, total }` e apenas adiciona `summary` e campos opcionais `id`/`category`/`notes` nas alocações).
- Rollback trivial via reversão do deploy/commit, sem impacto em dados persistidos.
