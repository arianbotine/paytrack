# Tasks

## 1. Modelagem de Dados e Migração Prisma

- [x] 1.1 Adicionar enums (`RecurrenceFrequency`, `RecurrenceEndType`, `RecurrenceStatus`), modelos (`AccountRecurrence`, `AccountRecurrenceTag`) e colunas opcionais `recurrenceId` e `recurrenceOccurrenceIndex` com constraints únicas (`@@unique([recurrenceId, recurrenceOccurrenceIndex])`) e índices multi-tenant em `backend/prisma/schema.prisma`; verificar executando `cd backend && npx prisma validate`.
- [x] 1.2 Gerar a migração Prisma versionada (`add_account_recurrences`) e regenerar o Prisma Client (`cd backend && npx prisma generate`); verificar que a migração SQL preserva `snake_case`, `Decimal(15,2)` e chaves estrangeiras com `organization_id` e que `cd backend && npm run build` compila sem erros.

## 2. Motor de Domínio e Materialização Interna (Backend)

- [x] 2.1 Implementar o calculador puro `RecurrenceScheduleCalculator` suportando `WEEKLY`, `BIWEEKLY`, `MONTHLY`, `BIMONTHLY`, `QUARTERLY`, `SEMIANNUAL`, `ANNUAL`, regras `END_OF_YEAR`, `UNTIL_MONTH`, `OCCURRENCE_COUNT` e `INDEFINITE`, com preservação de `anchorDay` (ex.: dia 31 em fevereiro/abril) em UTC; verificar com testes unitários em `backend/src/modules/recurrences/` cobrindo todos os espaçamentos, anos bissextos e limites.
- [x] 2.2 Implementar o repositório e serviço `RecurrenceMaterializationService` com `ensureUpToDate(organizationId, options)` (janela móvel de 6 meses, extensível até 12 meses conforme filtro, lock transacional + idempotência por constraint única); verificar com testes unitários/integração simulando avanço de data, séries canceladas e execuções concorrentes sem duplicidade.
- [x] 2.3 Integrar `RecurrenceMaterializationService` nos fluxos de leitura internos (`GET /payables`, `GET /receivables`, `GET /dashboard/*`, `GET /reports/*` e `GET /notifications/due-alerts`) respeitando estritamente o `organizationId` autenticado e retornando `recurrenceSync` nas listagens de contas quando `generatedCount > 0`; verificar via testes unitários e `cd backend && npm test`.

## 3. Casos de Uso e Endpoints de Recorrência (Backend)

- [x] 3.1 Estender DTOs e casos de uso de criação (`CreatePayableUseCase` e `CreateReceivableUseCase`) para aceitar `recurrence`, rejeitar `installmentCount > 1` ou `payment` no fluxo recorrente com erro `400` em português, criar a série `ACTIVE` e materializar as contas de parcela única (`1x`); verificar com testes unitários cobrindo criação finita, contínua e validações de rejeição.
- [x] 3.2 Implementar endpoints `POST /recurrences/:id/cancel` (cancelamento irreversível com remoção apenas de contas futuras `PENDING` sem alocações e preservação de pagas/parciais/vencidas) e `DELETE /recurrences/:id` (exclusão geral permitida apenas quando não há baixas vinculadas, retornando `409 Conflict` explicativo em português caso contrário), com guardas RBAC e isolamento multi-tenant; verificar com testes de isolamento por `organizationId` e testes unitários/E2E de cancelamento e exclusão.
- [x] 3.3 Estender `ListPayablesUseCase`, `ListReceivablesUseCase` e seus serviços de consulta para retornar metadados da série recorrente em cada conta, suportar agrupamento por série (`groupByRecurrence=true`) sem quebrar retrocompatibilidade nem o cálculo exato de `summary`; verificar com testes unitários e `cd backend && npm run build && npm test`.

## 4. Formulário Web de Criação Recorrente (`AccountFormDialog`)

- [x] 4.1 Evoluir `frontend/src/shared/components/AccountFormDialog.tsx` e schemas compartilhados (seguindo `impeccable` — modo Operate e `reference/craft-floor.md`) para incluir a alternância `Única / Parcelada` vs `Recorrente`, ocultando parcelamento e baixa imediata (`InlinePaymentForm`) no modo recorrente, oferecendo presets de espaçamento e término (`Sem data de término`, `Até o final do ano`, `Até mês/ano`, `Após N ocorrências`) e prévia compacta expansível com dígitos tabulares; verificar build (`cd frontend && npm run build`) e comportamento de `isDirty`, atalhos de teclado e acessibilidade WCAG 2.1 AA.
- [x] 4.2 Integrar estado de carregamento explícito (`"Gerando contas recorrentes..."`), proteção contra fechamento durante envio e notificação de conclusão com contagem real gerada nos fluxos `Criar` e `Criar e nova` para Contas a Pagar e Contas a Receber; verificar via testes unitários do utilitário de prévia/schema e validação manual/E2E no fluxo web.

## 5. Listagem Agrupada, Cancelamento, Exclusão e Feedback Visual (Frontend Web)

- [x] 5.1 Evoluir `frontend/src/shared/components/AccountsTable.tsx` e os cards mobile para exibir séries recorrentes agrupadas em linha/card expansível com badge moderno (`Recorrente • <Espaçamento>`, `Ativa`/`Cancelada`), valor da próxima ocorrência em dígitos tabulares, próximo vencimento, progresso/horizonte e painel expandido com cabeçalho da série e ocorrências individuais operáveis; verificar responsividade (desktop e mobile) e `cd frontend && npm run build`.
- [x] 5.2 Implementar os diálogos e mutações de **Cancelar recorrência** (com aviso explícito de irreversibilidade, contagem de futuras pendentes a remover, loading `"Cancelando recorrência..."` e toast final) e **Excluir série recorrente** (loading `"Excluindo série recorrente..."`, feedback de conclusão e tratamento claro do bloqueio `409` quando houver contas pagas), mantendo a exclusão individual existente; verificar permissões RBAC (`canEdit`/`canDelete`) e acessibilidade dos diálogos.
- [x] 5.3 Integrar o feedback visual do Lazy Catch-up em `usePayables`, `useReceivables` e `AccountSummaryBar` (exibindo indicador claro durante carregamento/atualização e notificação via `GlobalNotification` quando `recurrenceSync.generatedCount > 0`, sem ruído quando `0`); verificar que filtros de período futuro e o botão `"Atualizar"` comunicam claramente início e fim do processamento.

## 6. Verificação Integrada e Documentação

- [x] 6.1 Executar suíte de testes backend (`cd backend && npm run build && npm test`) e build/typecheck/testes frontend (`cd frontend && npm run build && npm test`), além de cobrir o fluxo ponta a ponta (criação recorrente, exibição agrupada, cancelamento irreversível e exclusão geral/individual) em testes E2E Playwright (`frontend/e2e/`); verificar que todas as validações relevantes passam sem regressões.
- [x] 6.2 Atualizar os guias de domínio impactados (`.github/instructions/database-schema.md`, `module-guides/payables-guide.md`, `module-guides/receivables-guide.md`) refletindo a nova entidade `AccountRecurrence` e contratos de recorrência; verificar consistência entre documentação e código entregue.
