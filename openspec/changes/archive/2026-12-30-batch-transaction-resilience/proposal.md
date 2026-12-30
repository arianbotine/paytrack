# Proposal

## Why

Em produção (Render `oregon` ↔ Neon `sa-east-1`, free tier), a latência de cada round-trip SQL fica em torno de 100–250 ms. Operações que executam loops sequenciais de `create`/`update` dentro de transações interativas do Prisma com o timeout padrão de `5.000 ms` estão estourando `P2028` (`Transaction already closed / expired`), devolvendo `500 Internal server error` ao usuário.

Esse erro foi confirmado nos logs do `paytrack-backend` em 2026-12-30 às `20:12 BRT` (3 falhas consecutivas em `POST /api/appointments/series`, com `timeTaken` de `5088 ms` a `5212 ms` para apenas 8 sessões, precedidas de um aviso `SLOW: POST /api/appointments/series - 3108ms` às `20:04 BRT`). O mesmo antipadrão está presente em extensão/edição em lote de séries de agenda e na criação/materialização de contas recorrentes financeiras.

## What Changes

- **Eliminação de N+1 em transações de agenda:** substituir os loops sequenciais de `appointment.create(..., include)` em `createAppointmentSeries` e `extendAppointmentSeries` por inserções em lote (`createMany` com UUIDs pré-gerados em memória) seguidas de leitura única com `findMany`, reduzindo dezenas de round-trips para um número constante independente da quantidade de sessões (até 100).
- **Eliminação de N+1 em transações de recorrências financeiras:** substituir os loops sequenciais de `createMaterializedOccurrence` em `CreateRecurrenceUseCase` e `RecurrenceMaterializationService` por inserções em lote (`createMany` para contas, parcelas e tags), preservando a idempotência (`skipDuplicates: true`), o `lockSeriesRow` e a precisão `Decimal(15,2)`.
- **Atomicidade entre agenda e cobrança da série:** executar a criação da cobrança (`createSeriesBilling`) dentro da mesma transação de `createAppointmentSeries` (incluindo criação em lote para `PER_APPOINTMENT`), impedindo que uma falha/timeout deixe séries salvas com `billingMode` definido mas sem conta a receber vinculada.
- **Perfis explícitos de transação no `TransactionManager`:** tornar `maxWait` e `timeout` configuráveis via variáveis de ambiente (`DB_TX_MAX_WAIT_MS`, `DB_TX_TIMEOUT_MS`, `DB_BATCH_TX_TIMEOUT_MS`) com defaults seguros para infraestrutura free tier e sempre inferiores ao `REQUEST_TIMEOUT_MS` (30 s).
- **Tratamento resiliente de timeouts de transação (`P2028`):** traduzir falhas de expiração/início de transação e timeout de pool em resposta HTTP `503 Service Unavailable` com mensagem clara em português informando que nenhum dado parcial foi salvo, em vez de `500 Internal server error`.
- **Otimização de validações em lote:** validar múltiplos clientes (`ensureCustomersBelongToOrg`) com uma única consulta em lote por `organizationId` e reduzir round-trips em `updateAppointment` (`THIS_AND_FOLLOWING`).
- **Correção de estado na prévia de série recorrente (frontend):** invalidar `seriesPreview` em `AppointmentFormDialog` sempre que `startTime`, `endTime` ou `durationInput` forem alterados, evitando envio de `overbookDates` desatualizadas.

### Non-goals

- Não alterar região de hospedagem (Render/Neon) nem exigir upgrade de plano.
- Não introduzir filas assíncronas, Redis ou workers externos (a operação deve continuar síncrona e atômica).
- Não alterar schema Prisma nem criar migrações de banco.

## Capabilities

### New Capabilities

_(nenhuma — todos os requisitos pertencem às capabilities já existentes)_

### Modified Capabilities

- `backend-data-access-layer`: adicionar perfis configuráveis de timeout/maxWait no `TransactionManager` para operações padrão e em lote, e tradução de erros transitórios de transação (`P2028`) em HTTP `503` com mensagem em português.
- `customer-scheduling`: exigir persistência em lote sem N+1 na criação/extensão de séries recorrentes, atomicidade entre criação da série e cobrança vinculada (`SINGLE_PACKAGE`, `PERIODIC_RECURRENCE` e `PER_APPOINTMENT`), e invalidação da prévia ao alterar horário/duração no formulário web.
- `recurring-accounts`: exigir materialização em lote sem N+1 na criação e no lazy catch-up de contas recorrentes, preservando idempotência e atomicidade mesmo em ambientes de alta latência.

## Impact

- `backend/src/infrastructure/database/transaction.manager.ts` (e testes)
- `backend/src/infrastructure/database/repositories/account-recurrences.repository.ts`
- `backend/src/infrastructure/database/repositories/customers.repository.ts` / `tenant-ownership.validator.ts`
- `backend/src/shared/filters/` (ou filtro global registrado em `main.ts` / `app.module.ts`) para tradução de erros `P2028` / timeout transitório
- `backend/src/modules/appointments/appointments.service.ts` (e testes)
- `backend/src/modules/recurrences/use-cases/create-recurrence.use-case.ts` (e testes)
- `backend/src/modules/recurrences/services/recurrence-materialization.service.ts` (e testes)
- `frontend/src/features/appointments/components/AppointmentFormDialog.tsx`
- Variáveis de ambiente opcionais documentadas: `DB_TX_MAX_WAIT_MS`, `DB_TX_TIMEOUT_MS`, `DB_BATCH_TX_TIMEOUT_MS`
