# Design

## Context

Veja `proposal.md` (seção *Why*) para o diagnóstico completo e as evidências dos logs do Render (`P2028`, `5088–5212 ms`).

Restrições técnicas do ambiente atual:
- Backend NestJS + Prisma v7 (`@prisma/adapter-pg` + `pg.Pool` com `max = 5`) rodando no Render (`oregon`) conectado ao Neon (`sa-east-1`).
- `TimeoutMiddleware` global configurado com `REQUEST_TIMEOUT_MS` padrão de `30_000 ms`.
- `TransactionManager.run` atualmente repassa `options` apenas quando fornecido; sem ele, o Prisma aplica `maxWait: 2_000 ms` e `timeout: 5_000 ms`.
- `appointments.service.ts` e `recurrences/` usam loops `for` sequenciais com `create` aninhado (e `include` completo em `appointments`) dentro de transações interativas.
- `CreateReceivableUseCase` e `CreateRecurrenceUseCase` hoje abrem suas próprias chamadas `transactionManager.run(...)`; para manter atomicidade quando chamados a partir de `createAppointmentSeries`, precisarão suportar execução participando de um `tx` existente (`executeInTransaction` ou parâmetro opcional `tx`).

## Goals / Non-Goals

**Goals:**
- Reduzir o número de round-trips dentro de transações em lote de `O(N)` para `O(1)` (independente do número de sessões/ocorrências).
- Garantir atomicidade completa entre `AppointmentSeries`, `Appointment`, `AppointmentParticipant` e cobrança da série (`Receivable` ou `AccountRecurrence`).
- Centralizar perfis de timeout transacional no `TransactionManager` com limites configuráveis via env e inferiores a `REQUEST_TIMEOUT_MS`.
- Traduzir `P2028` (expiração/início de transação) em HTTP `503` com mensagem em português.
- Corrigir a invalidação de `seriesPreview` no `AppointmentFormDialog` ao editar horário/duração.

**Non-Goals:**
- Não alterar schema Prisma, índices ou criar migrações.
- Não mudar região/tier de infraestrutura nem introduzir filas/workers externos.
- Não reescrever o restante de `appointments.service.ts` fora dos caminhos em lote e de validação de múltiplos clientes.

## Decisions

### 1. Inserção em lote com UUIDs pré-gerados (`randomUUID`) + `createMany` + leitura final única
- **Escolha:** pré-gerar `id` em memória com `node:crypto` (`randomUUID()`), executar `createMany` para `appointmentSeriesCustomer`, `appointment` e `appointmentParticipant`, e fazer **um único `findMany`** com `appointmentInclude` no final para montar o DTO de resposta.
- **Motivo:** `createMany` envia 1 único statement SQL `INSERT ... VALUES (...), (...)` por tabela. Como os IDs já são conhecidos, não precisamos de `createManyAndReturn` (que nem sempre simplifica relações filhas) nem de queries de correlação extras.
- **Alternativa descartada:** apenas aumentar o timeout da transação para 30s — não resolve escalabilidade (50–100 sessões ainda poderiam estourar o timeout HTTP) e mantém conexões do pool ocupadas por muito tempo (`max = 5`).

### 2. Batching em `AccountRecurrencesRepository` com `skipDuplicates: true`
- **Escolha:** adicionar `createMaterializedOccurrencesBatch` no `AccountRecurrencesRepository` que pré-gera os UUIDs das contas (`payable`/`receivable`), insere em lote com `createMany({ skipDuplicates: true })`, lê os registros efetivamente inseridos (ou existentes no caso de conflito parcial) e insere parcelas (`payableInstallment`/`receivableInstallment`) e tags (`payableTag`/`receivableTag`) também via `createMany({ skipDuplicates: true })`.
- **Motivo:** preserva a idempotência do lazy catch-up sob concorrência (protegida por `lockSeriesRow` + unique constraint `(recurrenceId, recurrenceOccurrenceIndex)`) e derruba de `~3N–5N` round-trips para `~3–4` round-trips totais.
- **Alternativa descartada:** manter loop `try/catch` de `P2002` item a item — é justamente o que causa `P2028` no free tier quando a janela gera dezenas de ocorrências.

### 3. Atomicidade de `createSeriesBilling` na mesma transação
- **Escolha:** permitir que `CreateReceivableUseCase` e `CreateRecurrenceUseCase` aceitem um `tx?: TransactionContext` opcional (ou método `executeInTransaction`), e mover a chamada de `createSeriesBilling` para dentro do `transactionManager.runBatch` de `createAppointmentSeries`. Para `PER_APPOINTMENT`, inserir as contas a receber, parcelas e tags em lote na mesma transação.
- **Motivo:** evita o estado inconsistente de `AppointmentSeries` salva com `billingMode = SINGLE_PACKAGE` ou `PERIODIC_RECURRENCE` sem nenhuma conta vinculada se ocorrer timeout/erro na etapa financeira.
- **Alternativa descartada:** rollback compensatório manual (`delete` da série em `catch`) — frágil se o próprio rollback sofrer timeout de rede.

### 4. Perfis de timeout configuráveis no `TransactionManager`
- **Escolha:** adicionar leitura centralizada de env no `TransactionManager`:
  - Padrão (`run`): `DB_TX_MAX_WAIT_MS` (default `5000`), `DB_TX_TIMEOUT_MS` (default `10000`).
  - Lote (`runBatch`): `DB_BATCH_TX_MAX_WAIT_MS` (default `8000`), `DB_BATCH_TX_TIMEOUT_MS` (default `20000`).
  - Opções explícitas passadas pelo chamador continuam prevalecendo.
- **Motivo:** `20s` dá folga confortável mesmo com cold start do Neon e permanece abaixo do `REQUEST_TIMEOUT_MS` (`30s`), evitando corrida com o HTTP `408`.

### 5. Filtro/tradução global de `P2028` para HTTP `503`
- **Escolha:** registrar um exception filter global leve (ou interceptor) para `PrismaClientKnownRequestError` com `code === 'P2028'`, retornando `503 Service Unavailable` com `{ statusCode: 503, code: 'TRANSACTION_TIMEOUT', message: 'A operação demorou mais que o esperado devido à lentidão momentânea do banco de dados. Nenhum dado parcial foi salvo; tente novamente em instantes.' }` e registrando o erro completo no logger do servidor.
- **Motivo:** garante UX coerente em português e evita expor `500 Internal server error` genérico quando houver oscilação transitória de rede.

### 6. Validação em lote de clientes e invalidação da prévia no frontend
- **Escolha:** adicionar `findByIds(ids, organizationId, tx)` em `CustomersRepository` (ou `countByIdsInOrganization`) e reutilizar em `ensureCustomersBelongToOrg` no `TenantOwnershipValidator`/`AppointmentsService`. Em `updateAppointment` (`THIS_AND_FOLLOWING`), usar `runBatch` e evitar queries redundantes.
- No `AppointmentFormDialog.tsx`, chamar `setSeriesPreview(null)` dentro de `handleStartTimeChange`, `handleDurationInputChange`, `handlePresetSelect` e `handleEndTimeChange`.

## Risks / Trade-offs

- **[Transação segurando conexão do pool por até 20s em casos extremos]** → Com `createMany`, a expectativa real cai para `< 1.5s` mesmo no free tier; o teto de 20s é apenas margem de segurança contra picos de rede/cold start.
- **[Divergência em `createMany` com `skipDuplicates` no lazy catch-up]** → Caso alguma ocorrência já exista (improvável sob `lockSeriesRow`, mas possível em cenários manuais), a consulta dos IDs efetivamente inseridos garante que parcelas/tags só sejam inseridas para as ocorrências criadas e que `createdInSeries` seja exato.
- **[Compatibilidade de mocks em testes unitários existentes]** → Os testes de `appointments.service.spec.ts` e `recurrences` que mockam `appointment.create` ou `createMaterializedOccurrence` precisarão ser atualizados para cobrir os métodos em lote (`createMany`/`findMany`).

## Migration Plan

- Nenhuma migração de banco é necessária.
- Deploy padrão do backend e frontend; rollback pode ser feito revertendo o deploy sem impacto em dados persistidos.
