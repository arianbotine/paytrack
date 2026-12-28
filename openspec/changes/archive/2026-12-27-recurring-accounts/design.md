# Design

## Context

Veja [proposal.md](proposal.md) para a motivação e escopo.

Restrições reais do sistema que moldam esta solução:
- **Infraestrutura de produção (Render Free Tier + Neon PostgreSQL + Vercel):** o backend NestJS hiberna após 15 minutos de inatividade e não possui workers 24/7, filas (Redis/BullMQ) nem cron externo. O usuário definiu que o processamento deve ser **100% interno**, com feedback visual claro em toda operação.
- **Arquitetura atual do banco (`backend/prisma/schema.prisma`):** `Payable` e `Receivable` possuem cada um sua tabela de parcelas (`PayableInstallment` e `ReceivableInstallment`). Todo o restante do domínio (pagamentos com `PaymentAllocation`, dashboard, relatórios, notificações de vencimento e lembretes no Google Calendar) opera sobre parcelas vinculadas a `Payable`/`Receivable`.
- **Módulos refatorados no backend:** `payables`, `receivables`, `payments` e `reports` seguem organização por `use-cases/`, `services/`, `domain/` e `dto/` com repositórios em `infrastructure/database/`.
- **Superfície web (Modo Operate — `impeccable`):** `AccountFormDialog` e `AccountsTable` são compartilhados entre Contas a Pagar e Contas a Receber, com foco em escaneabilidade, dígitos tabulares, familiaridade operacional e acessibilidade WCAG 2.1 AA.

## Goals / Non-Goals

**Goals:**
- Modelar séries recorrentes multi-tenant com paridade total entre Contas a Pagar e Contas a Receber, onde cada ocorrência gerada é um `Payable`/`Receivable` padrão de parcela única (`totalInstallments = 1`), reaproveitando integralmente baixas, relatórios, dashboard, notificações e mobile.
- Garantir materialização interna confiável e idempotente para recorrências contínuas (`INDEFINITE`) sem cron externo, tolerante a hibernação do Render Free Tier e a requisições concorrentes.
- Entregar listagem agrupada expansível na web (desktop + mobile) que elimine poluição visual sem quebrar paginação, filtros ou precisão do `summary`.
- Garantir cancelamento irreversível seguro (com limpeza de pendentes futuras) e proteção na exclusão geral contra perda de rastreabilidade de contas já pagas.
- Exibir feedback visual explícito de carregamento e conclusão em todos os fluxos assíncronos.

**Non-Goals:**
- Criar workflows externos (GitHub Actions, Vercel Cron, Render Cron Job) ou infraestrutura de fila/worker.
- Permitir edição em lote das regras de uma série recorrente já criada.
- Alterar o app mobile (`mobile/` e `bff-mobile/`) além da compatibilidade natural com as contas de parcela única já persistidas.

## Decisions

### 1. Modelagem de Dados: Entidade `AccountRecurrence` + Vínculo em `Payable` e `Receivable`

**Decisão:** Criar uma tabela unificada `account_recurrences` (model `AccountRecurrence`) com `accountType: PAYABLE | RECEIVABLE`, `organizationId`, contraparte (`vendorId` ou `customerId`), `categoryId`, `tagIds` (ou tabela de junção `account_recurrence_tags`), `amount: Decimal(15,2)`, `notes`, configuração da recorrência (`frequency`, `endType`, `endMonth`, `endYear`, `maxOccurrences`, `anchorDay`, `startDueDate`), estado (`status: ACTIVE | CANCELLED`, `cancelledAt`) e ponteiros de geração (`generatedCount`, `lastGeneratedDueDate`, `nextOccurrenceDate`). Em `Payable` e `Receivable`, adicionar colunas opcionais:
- `recurrenceId String? @map("recurrence_id")` (FK com `onDelete: SetNull` ou `Cascade` controlada em transação)
- `recurrenceOccurrenceIndex Int? @map("recurrence_occurrence_index")`
- Constraint única: `@@unique([recurrenceId, recurrenceOccurrenceIndex])` em `payables` e em `receivables`.

**Alternativas consideradas:**
- *Duas tabelas separadas (`PayableRecurrence` e `ReceivableRecurrence`):* duplicaria quase toda a lógica de cálculo de datas, catch-up, cancelamento e exclusão. Uma entidade `AccountRecurrence` com `accountType` e relações opcionais para `Vendor`/`Customer` centraliza o motor de recorrência mantendo integridade referencial.
- *Usar `PayableInstallment` como se fossem ocorrências recorrentes:* rejeitado porque viola o domínio (parcelamento divide um valor total; recorrência cria contas independentes de parcela única `1x` com notas, categorias, tags e exclusão independentes).

### 2. Cálculo de Datas com Dia Âncora (UTC/ISO)

**Decisão:** Implementar um serviço puro de domínio (`RecurrenceScheduleCalculator`) que calcula datas em UTC (`YYYY-MM-DD`) preservando o `anchorDay` (dia do 1º vencimento):
- `WEEKLY`: +7 dias corridos.
- `BIWEEKLY`: +14 dias corridos.
- `MONTHLY` / `BIMONTHLY` (+2m) / `QUARTERLY` (+3m) / `SEMIANNUAL` (+6m) / `ANNUAL` (+12m): avança N meses e aplica `Math.min(anchorDay, lastDayOfTargetMonth)`.
- Regras de término:
  - `END_OF_YEAR`: gera todas as datas até `31/12` do ano do `startDueDate` (se o 1º vencimento já não permitir mais nenhuma ocorrência no ano além dele mesmo, ainda gera o próprio 1º vencimento; na UI exibe claramente a data final calculada, ex.: `Dez/2027`).
  - `UNTIL_MONTH`: gera até o último dia do `endMonth/endYear` escolhido.
  - `OCCURRENCE_COUNT`: gera exatamente `maxOccurrences` datas (limite de segurança na API, ex.: 1 a 120 ocorrências).
  - `INDEFINITE`: sem data final; gera até o horizonte da janela móvel.

### 3. Materialização Interna (Lazy Catch-up) Compatível com Render Free Tier

**Decisão:** Criar `RecurrenceMaterializationService` com método `ensureUpToDate(organizationId: string, options?: { accountType?: 'PAYABLE' | 'RECEIVABLE'; targetEndDate?: Date }): Promise<{ generatedCount: number; updatedSeriesCount: number }>`:
1. **Horizonte alvo:** `max(today + 6 months, min(targetEndDate ?? today, today + 12 months))`.
2. **Fast-path indexado:** consulta em `account_recurrences` usando índice composto `(organization_id, status, end_type, next_occurrence_date)` buscando séries `ACTIVE` e `INDEFINITE` com `nextOccurrenceDate <= horizonDate`. Quando vazio (caso comum), retorna `{ generatedCount: 0, updatedSeriesCount: 0 }` em ~2ms.
3. **Materialização transacional e idempotente:** para cada série defasada, calcula as datas pendentes até `horizonDate` e cria cada `Payable` + 1 `PayableInstallment` (ou `Receivable` + 1 `ReceivableInstallment`) + tags em transação. Caso haja corrida entre requisições simultâneas, o `@@unique([recurrenceId, recurrenceOccurrenceIndex])` (ou `skipDuplicates` / lock transacional na linha da série via `SELECT ... FOR UPDATE`) impede duplicidades sem falhar a requisição do usuário.
4. **Pontos de acionamento internos:**
   - `GET /payables` e `GET /receivables` (retornam `recurrenceSync` no JSON quando `generatedCount > 0`).
   - `GET /dashboard/*` (summary e monthly installments).
   - `GET /reports/*` (pending accounts e account rankings).
   - `GET /notifications/due-alerts`.

**Alternativa considerada:** `@nestjs/schedule` interno — descartado porque o Render Free Tier desliga o container após 15 min de inatividade.

### 4. Endpoints e Contratos de API

- **Criação:** reutilizar `POST /payables` e `POST /receivables` aceitando campo opcional `recurrence?: { frequency, endType, endMonth?, endYear?, maxOccurrences? }` (ou endpoint dedicado `POST /recurrences` — **decisão:** manter em `POST /payables` e `POST /receivables` para manter simetria com o formulário único e RBAC existente, validando no DTO/use-case que `installmentCount` não é `> 1` e `payment` não é enviado quando `recurrence` está presente).
- **Cancelamento irreversível:** `POST /recurrences/:id/cancel` (escopado por `organizationId` autenticado e RBAC de edição/gerenciamento de contas):
  - Valida que a série existe na organização e está `ACTIVE` (retorna `409 Conflict` se já `CANCELLED`).
  - Em transação: atualiza `status = CANCELLED`, `cancelledAt = now()`, `nextOccurrenceDate = null`; exclui apenas contas vinculadas à série cujo vencimento da parcela única é **futuro (`dueDate > todayUTC`)** e status é `PENDING` sem `PaymentAllocation`; retorna `{ recurrence, removedFutureCount }`.
- **Exclusão geral da série:** `DELETE /recurrences/:id` (escopado por `organizationId` e RBAC de exclusão):
  - Verifica se existe qualquer conta vinculada à série com `status !== 'PENDING'` ou com alguma `PaymentAllocation`.
  - Se houver, retorna `409 Conflict` com mensagem em português informando a contagem exata de contas com pagamento/recebimento e orientando a cancelar a recorrência ou estornar os pagamentos primeiro.
  - Se todas estiverem `PENDING` sem alocações, exclui todas as contas vinculadas e a série em transação, retornando `{ deletedAccountsCount }`.
- **Exclusão individual:** continua usando `DELETE /payables/:id` e `DELETE /receivables/:id` exatamente como hoje.

### 5. Agrupamento Visual e Paginação na Listagem Web

**Decisão de UX (`impeccable` — Modo Operate):**
- Nas respostas de `GET /payables` e `GET /receivables`, cada item retornado inclui `recurrence?: { id, frequency, endType, status, anchorDay, endMonth, endYear, maxOccurrences, lastGeneratedDueDate, totalGeneratedCount, paidCount, pendingCount, cancelledAt }` e `recurrenceOccurrenceIndex?: number`.
- Na UI (`AccountsTable` e cards mobile), as contas retornadas que compartilham o mesmo `recurrence.id` são agrupadas visualmente em um único bloco expansível mantendo a ordenação pela próxima ocorrência relevante do grupo:
  - **Cabeçalho recolhido:** ícone `EventRepeat`, contraparte + categoria/tags, badge discreto (`Recorrente • Mensal` ou `Cancelada`), valor da próxima ocorrência em dígitos tabulares, próximo vencimento e subtítulo de progresso (`2/12 pagas` ou `Contínua até Jun/2027`).
  - **Conteúdo expandido:** barra superior da série com resumo da regra e ações da série (`Cancelar recorrência` se `ACTIVE`, `Excluir série`) + linhas individuais das ocorrências do recorte com ações diretas (`Pagar`/`Receber`, `Ver pagamentos`, `Editar`, `Excluir`).
- **Atenção à paginação:** se uma página de 20 registros vier com 6 contas da mesma série, o agrupamento visual reduzirá a poluição na tela, mas para evitar que uma série longa "coma" toda a página de 20 itens ou apareça quebrada entre página 1 e página 2, a query paginada deve agrupar/ordenar de forma previsível ou usar `groupByRecurrence=true` na listagem web retornando grupos recorrentes + contas avulsas como unidades de paginação.
  - **Decisão:** suportar agrupamento nativo no retorno de `GET /payables` e `GET /receivables` (ou manter `data` plano para retrocompatibilidade com mobile/BFF e agrupar por `recurrenceId` no frontend com busca de todas as ocorrências do recorte para as séries presentes na página). Para não quebrar o contrato existente do `bff-mobile` nem duplicar endpoints, **manter `data` retrocompatível** e incluir um parâmetro opcional `groupByRecurrence=true` (usado pela web) ou hidratar as ocorrências das séries da página de modo que nenhuma série fique cortada ao meio entre páginas, mantendo `summary` sempre calculado sobre todas as contas individuais filtradas.

### 6. Feedback Visual Contínuo (Loading & Completion)

- **Criação (`AccountFormDialog`):** durante `isSubmitting`, botão principal exibe spinner + `"Gerando contas recorrentes..."`, bloqueia fechamento do modal e ao concluir dispara `GlobalNotification` com o resumo (`"Recorrência mensal criada com X contas geradas"`).
- **Sincronização interna (Lazy Catch-up):** `usePayables` / `useReceivables` leem `response.recurrenceSync`; quando `generatedCount > 0`, exibem notificação `info`/`success` via `GlobalNotification` (`"X novas contas recorrentes foram geradas automaticamente para o período"`). Durante qualquer refetch/filtro, `AccountSummaryBar` exibe `"Atualizando..."` e a tabela exibe `LinearProgress` no topo.
- **Cancelamento e Exclusão:** `ConfirmDialog` mantém estado `isLoading` com texto específico (`"Cancelando recorrência..."` / `"Excluindo série recorrente..."`) e dispara feedback final com contagem exata ou alerta de bloqueio (em caso de `409 Conflict` na exclusão geral).

## Risks / Trade-offs

- **[Concorrência no Lazy Catch-up]** Duas abas abertas simultaneamente podem tentar materializar a mesma série contínua ao mesmo tempo → **Mitigação:** lock de linha (`FOR UPDATE` na `account_recurrences`) + constraint única `@@unique([recurrenceId, recurrenceOccurrenceIndex])` no PostgreSQL, tratando conflito de forma idempotente.
- **[Cold Start do Render + Materialização]** Na primeira requisição após hibernação, somar cold start com geração de muitas contas pode aumentar latência → **Mitigação:** janela móvel padrão enxuta (6 meses, teto 12 meses), geração em batch dentro de uma única transação e feedback visual explícito de carregamento na UI.
- **[Diferença entre "hoje" UTC e fuso local no cancelamento]** Uma conta que vence "hoje" no fuso do Brasil (`UTC-3`) não deve ser apagada por engano como "futura" ao cancelar à noite → **Mitigação:** comparar `dueDate` (`@db.Date`) estritamente como `dueDate > todayDate` usando a data civil de referência (`America/Sao_Paulo` ou data civil atual consistente com `dateUtils` do projeto), preservando contas vencendo hoje ou já vencidas.
- **[Paginação com séries agrupadas]** Paginar contas avulsas misturadas com 12 ocorrências de uma série pode reduzir demais os itens distintos por página → **Mitigação:** na listagem web (`groupByRecurrence=true`), paginar por unidades de exibição (1 conta avulsa/parcelada = 1 unidade; 1 série recorrente = 1 unidade agrupada com suas ocorrências do recorte).

## Migration Plan

1. Criar migração Prisma versionada (`npx prisma migrate dev --name add_account_recurrences`) adicionando `account_recurrences`, `account_recurrence_tags`, enums (`RecurrenceFrequency`, `RecurrenceEndType`, `RecurrenceStatus`) e colunas opcionais `recurrence_id` e `recurrence_occurrence_index` em `payables` e `receivables` com índices e constraints únicas.
2. Nenhuma migração de dados retroativa é necessária: contas existentes permanecem com `recurrence_id = NULL`.
3. Em produção (Neon), aplicar manualmente via `npx prisma migrate deploy` antes do deploy do backend (conforme `render.yaml`).
4. Rollback seguro: por ser puramente aditiva, o rollback do código anterior continua funcionando sem quebra de schema.
