# Tasks

## 1. Infraestrutura transacional e tradução de erros (`P2028`)

- [x] 1.1 Atualizar `TransactionManager` (`backend/src/infrastructure/database/transaction.manager.ts`) com defaults configuráveis via env (`DB_TX_MAX_WAIT_MS=5000`, `DB_TX_TIMEOUT_MS=10000`, `DB_BATCH_TX_MAX_WAIT_MS=8000`, `DB_BATCH_TX_TIMEOUT_MS=20000`), método `runBatch` e cobertura em `transaction.manager.spec.ts` (verificar com `cd backend && npx vitest run src/infrastructure/database/transaction.manager.spec.ts`)
- [x] 1.2 Criar e registrar um exception filter global para `PrismaClientKnownRequestError` com `code === 'P2028'`, retornando HTTP `503` com `{ statusCode: 503, code: 'TRANSACTION_TIMEOUT', message }` em português e log estruturado; adicionar teste unitário do filter e verificar com vitest
- [x] 1.3 Adicionar validação em lote de clientes (`countByIdsInOrganization` em `CustomersRepository` e `ensureCustomersBelongToOrg` em `TenantOwnershipValidator`) e verificar com testes unitários

## 2. Séries recorrentes da Agenda em lote e atômicas

- [x] 2.1 Permitir participação em transação existente (`tx?: TransactionContext` / `executeInTransaction`) em `CreateReceivableUseCase` e `CreateRecurrenceUseCase`, garantindo que não abram transação aninhada quando chamados dentro de `runBatch`; verificar com testes unitários existentes de receivables/recurrences
- [x] 2.2 Refatorar `createAppointmentSeries` e `extendAppointmentSeries` em `backend/src/modules/appointments/appointments.service.ts` para usar `transactionManager.runBatch`, UUIDs pré-gerados, `createMany` (`appointment`, `appointmentParticipant`, `appointmentSeriesCustomer`) e leitura final única com `findMany`; mover `createSeriesBilling` (incluindo criação em lote para `PER_APPOINTMENT`) para dentro da mesma transação e atualizar `appointments.service.spec.ts` (incluindo cenário de rollback quando cobrança falha)
- [x] 2.3 Atualizar `updateAppointment` (`THIS_AND_FOLLOWING`) para usar `transactionManager.runBatch` e a validação de clientes em lote; verificar com `cd backend && npx vitest run src/modules/appointments/appointments.service.spec.ts`

## 3. Recorrências financeiras em lote

- [x] 3.1 Implementar `createMaterializedOccurrencesBatch` em `backend/src/infrastructure/database/repositories/account-recurrences.repository.ts` usando UUIDs pré-gerados e `createMany({ skipDuplicates: true })` para contas, parcelas e tags, preservando idempotência sob concorrência e precisão `Decimal(15,2)`
- [x] 3.2 Atualizar `CreateRecurrenceUseCase` e `RecurrenceMaterializationService` para usar `transactionManager.runBatch` e `createMaterializedOccurrencesBatch`; adicionar/atualizar testes unitários cobrindo lote e idempotência concorrente e verificar com vitest em `src/modules/recurrences/`

## 4. Invalidação da prévia no formulário web

- [x] 4.1 Em `frontend/src/features/appointments/components/AppointmentFormDialog.tsx`, chamar `setSeriesPreview(null)` em `handleStartTimeChange`, `handleDurationInputChange`, `handlePresetSelect` e `handleEndTimeChange`, e verificar build do frontend (`cd frontend && npm run build`)

## 5. Validação integrada e documentação de env

- [x] 5.1 Documentar `DB_TX_MAX_WAIT_MS`, `DB_TX_TIMEOUT_MS` e `DB_BATCH_TX_TIMEOUT_MS` em `backend/.env.example` (se existir) e rodar `cd backend && npm run build && npm test`
- [x] 5.2 Executar `openspec validate batch-transaction-resilience --strict` e confirmar ausência de erros ou warnings
