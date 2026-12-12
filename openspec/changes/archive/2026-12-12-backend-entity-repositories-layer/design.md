# Design

## Context

Veja [proposal.md](./proposal.md) para motivação e escopo.

No estado atual de `backend/src/`, o acesso ao PostgreSQL via Prisma está dividido entre três padrões conflitantes:
1. Dez módulos legados (`auth`, `users`, `organizations`, `customers`, `vendors`, `categories`, `tags`, `notifications`, `system-settings`) e `modules/shared/base-entity.service.ts` injetam `PrismaService` diretamente.
2. Módulos parcialmente refatorados (`payables`, `receivables`, `payments`) possuem repositories locais que atuam como pass-through de tipos do Prisma (`Prisma.*WhereInput`, `Prisma.*Include`, `Prisma.TransactionClient`), mantendo vazamentos diretos de `PrismaService` em `DeletePayableUseCase`, `DeleteReceivableUseCase`, `PayableInstallmentCalculator` e `ReceivableInstallmentCalculator`, além de 14 arquivos executando `tx.<model>.*` diretamente.
3. `dashboard` e `reports` possuem read-repositories analíticos especializados (`$queryRaw`, `groupBy` multi-tabela), e `modules/auth/better-auth.config.ts` instancia um `new PrismaClient()` independente fora do container NestJS.

Além disso, consultas cruzadas entre entidades são a regra no domínio financeiro (ex.: `categories`/`tags`/`vendors`/`customers` verificam uso em `payables`/`receivables`; `notifications` consulta `organizations` + `payable_installments` + `receivable_installments`; exclusão de contas limpa `payments` órfãos via `payment_allocations`).

## Goals / Non-Goals

**Goals:**
- Estabelecer uma camada única de persistência por entidade em `backend/src/infrastructure/database/repositories/`, exportada pelo `DatabaseModule` global.
- Eliminar 100% das referências a `PrismaService`, `new PrismaClient()`, `tx.<model>.*` e construção de cláusulas `Prisma.*WhereInput`/`Include`/`CreateInput` em `services/`, `use-cases/` e `domain/` dos módulos de negócio.
- Fornecer coordenação transacional atômica e opaca (`TransactionManager` + `TransactionContext`) reutilizável por qualquer combinação de repositories.
- Encapsular tratamento de erros específicos do Prisma (`PrismaErrorHandler`, códigos `P2002`/`P2025`/etc.) nos repositories.
- Preservar integralmente isolamento por `organizationId`, precisão `Decimal(15,2)`, datas UTC/ISO e todos os contratos HTTP cobertos pelos ~60 testes E2E.

**Non-Goals:**
- Introduzir mappers manuais 1:1 para entidades de domínio paralelas ou remover o uso de `Decimal` e enums compartilhados em DTOs/utilitários (Nível 1 de isolamento).
- Reestruturar módulos CRUD simples (`customers`, `vendors`, `categories`, `tags`, `users`, `organizations`, `notifications`, `system-settings`, `auth`) para múltiplos `use-cases/`.
- Alterar schema Prisma, migrações ou comportamento observável de qualquer endpoint.

## Decisions

### 1. Topologia Híbrida de Pastas (Entidades centralizadas + Read-Repositories analíticos)

**Decisão:** Centralizar os 15 entity repositories em `backend/src/infrastructure/database/repositories/` (registrados e exportados pelo `DatabaseModule` `@Global()`), removendo `modules/{payables,receivables,payments}/repositories/`, e manter `modules/dashboard/repositories/` e `modules/reports/repositories/` como read-repositories analíticos especializados.

```text
backend/src/
+-- infrastructure/
|   +-- database/
|       +-- database.module.ts
|       +-- index.ts
|       +-- prisma.service.ts
|       +-- transaction.manager.ts
|       +-- types/
|       |   +-- index.ts
|       |   +-- transaction.types.ts
|       |   +-- base-repository.types.ts
|       +-- repositories/
|           +-- index.ts
|           +-- base-tenant.repository.ts
|           +-- organizations.repository.ts             (organizations)
|           +-- users.repository.ts                     (users)
|           +-- user-organizations.repository.ts        (user_organizations)
|           +-- system-settings.repository.ts           (system_settings)
|           +-- customers.repository.ts                 (customers)
|           +-- vendors.repository.ts                   (vendors)
|           +-- categories.repository.ts                (categories)
|           +-- tags.repository.ts                      (tags)
|           +-- payables.repository.ts                  (payables + payable_tags)
|           +-- payable-installments.repository.ts      (payable_installments + payable_installment_tags)
|           +-- payable-installment-items.repository.ts (payable_installment_items + payable_installment_item_tags)
|           +-- receivables.repository.ts               (receivables + receivable_tags)
|           +-- receivable-installments.repository.ts   (receivable_installments + receivable_installment_tags)
|           +-- payments.repository.ts                  (payments)
|           +-- payment-allocations.repository.ts       (payment_allocations)
+-- modules/
    +-- dashboard/repositories/   (read-repository analitico preservado)
    +-- reports/repositories/     (read-repositories analiticos preservados)
    +-- <outros modulos>/         (zero PrismaService; consomem infrastructure/database/repositories)
```

**Alternativas consideradas:**
- *Repositories dentro de cada módulo (`modules/<x>/repositories/`)*: rejeitada pelo alto risco de dependências circulares (`PayablesModule` <-> `PaymentsModule`, `CategoriesModule` <-> `PayablesModule`/`ReceivablesModule`, `AuthModule` <-> `UsersModule` <-> `OrganizationsModule`), que forçaria `forwardRef()` e dispersaria tabelas auxiliares como `user_organizations` e `payment_allocations`.
- *Mover também `dashboard` e `reports` para `infrastructure/database/`*: rejeitada para não misturar repositories CRUD/transacionais orientados a entidade com consultas analíticas multi-tabela (`$queryRaw`, `groupBy`, rankings) fortemente acopladas aos DTOs de relatório.

### 2. Isolamento Operacional e de Queries (Nível 1) com `TransactionContext` Opaco

**Decisão:** Criar `TransactionManager` em `backend/src/infrastructure/database/transaction.manager.ts` com assinatura `run<T>(callback: (tx: TransactionContext) => Promise<T>): Promise<T>`.
- `TransactionContext` é um tipo opaco (branded type ou interface vazia/simbólica exportada em `infrastructure/database/types/transaction.types.ts`) que oculta os métodos do `Prisma.TransactionClient` para quem está fora de `infrastructure/database/`.
- Internamente em `infrastructure/database/`, uma função auxiliar (`resolveDbClient(prisma, tx)`) converte `TransactionContext | undefined` no client executável (`PrismaService | Prisma.TransactionClient`).
- Todo método de repository que possa participar de transações aceita um parâmetro opcional `tx?: TransactionContext`.
- Consultas filtradas (ex.: listagem paginada de `payables`, `receivables` e `payments`) recebem interfaces de filtro de domínio próprias do repository em vez de `Prisma.*WhereInput`/`Prisma.*Include`. A lógica de montagem de `where` hoje em `PayableQueryFilterBuilder` e `ReceivableQueryFilterBuilder` migra para dentro de `PayablesRepository` e `ReceivablesRepository` (ou helpers internos privados em `infrastructure/database/repositories/`).
- Enums de domínio (`AccountStatus`, `UserRole`, `CategoryType`, `PaymentMethod`) e `Decimal` mantêm compatibilidade com `MoneyUtils`, DTOs e `SerializationInterceptor`, sem camada redundante de mappers 1:1.

**Alternativas consideradas:**
- *Desacoplamento total (Nível 2 — zero `@prisma/client` em todo `modules/` e `shared/`)*: rejeitada neste ciclo por exigir 15+ conjuntos de classes/mappers de entidade e reescrita de `MoneyUtils`/serialização sem ganho proporcional imediato e com risco maior de regressão financeira.
- *Manter `Prisma.TransactionClient` exposto nos use-cases*: rejeitada porque manteria as services/use-cases/domain manipulando diretamente o ORM (`tx.payable.create(...)`), violando o objetivo central da mudança.

### 3. Granularidade por Tabela e Casos de Borda

- **Tabelas de junção de tags (`payable_tags`, `receivable_tags`, `payable_installment_tags`, `payable_installment_item_tags`, `receivable_installment_tags`):** encapsuladas como métodos semânticos nos repositories das entidades donas (ex.: `replaceTags(entityId, tagIds, tx)` e `attachTags(entityId, tagIds, tx)`), evitando 5 repositories triviais sem ciclo de vida independente.
- **`user_organizations` e `payment_allocations`:** recebem repositories dedicados (`UserOrganizationsRepository` e `PaymentAllocationsRepository`) por possuírem atributos de negócio (`role`, `isActive`, `amount`) e consultas diretas independentes em múltiplos fluxos.
- **`audit_logs`:** não recebe repository enquanto não houver consumidores em `backend/src/`.
- **Tabelas `ba_*` e `better-auth.config.ts`:** as tabelas `ba_user`, `ba_session`, `ba_account`, `ba_verification` permanecem sob responsabilidade do `prismaAdapter` do `better-auth`. Para remover `new PrismaClient()` de `modules/auth/better-auth.config.ts`, centralizamos o factory/cliente compartilhado de banco do `better-auth` e o sincronizador de `users` em `backend/src/infrastructure/database/` (ou injetamos a infraestrutura de banco no bootstrap da configuração do `better-auth`), garantindo que `modules/auth/` não crie nem manipule instâncias do Prisma diretamente.

### 4. Evolução de `BaseEntityService` para `BaseTenantRepository`

**Decisão:** Criar `BaseTenantRepository<TModel, TCreateInput, TUpdateInput>` em `backend/src/infrastructure/database/repositories/base-tenant.repository.ts` com operações padrão multi-tenant (`findAll`, `findById`, `create`, `update`, `softDelete`/`delete`) e tratamento centralizado de `PrismaErrorHandler`.
- `CustomersRepository`, `VendorsRepository`, `CategoriesRepository` e `TagsRepository` estendem (ou implementam o contrato de) `BaseTenantRepository` adicionando seus métodos específicos (`findAllWithUsageCount`, `findByName`, `findByDocument`, etc.).
- `BaseEntityService` em `backend/src/modules/shared/base-entity.service.ts` deixa de receber `PrismaService` e `modelDelegate`, passando a depender apenas do contrato do `BaseTenantRepository`.
- Cada service (`CustomersService`, `VendorsService`, `CategoriesService`, `TagsService`) implementa `checkIfInUse` usando os repositories das entidades dependentes (`PayablesRepository` e/ou `ReceivablesRepository`) e `checkUniqueConstraints` usando seu próprio repository.

### 5. Serviços Auxiliares de Domínio/Aplicação em `payables`, `receivables` e `payments`

- `PayableInstallmentCalculator` e `ReceivableInstallmentCalculator`: removem `PrismaService` e passam a injetar `PayableInstallmentsRepository` e `ReceivableInstallmentsRepository`.
- `DeletePayableUseCase` e `DeleteReceivableUseCase`: removem `PrismaService` e passam a injetar `PaymentAllocationsRepository` e `PaymentsRepository` para limpar pagamentos órfãos.
- `InstallmentItemHelpersService`: remove `Prisma.TransactionClient` e injeta `PayableInstallmentsRepository`, `TagsRepository` e `PayableInstallmentItemsRepository`, aceitando `tx?: TransactionContext`.
- `InstallmentBalanceManager` e `PaymentAllocationsValidator` (`modules/payments/domain/`): removem `Prisma.TransactionClient` e injetam `PayablesRepository`, `PayableInstallmentsRepository`, `ReceivablesRepository` e `ReceivableInstallmentsRepository`, operando sobre `tx?: TransactionContext`.
- `PayableQueryService`, `ReceivableQueryService`, `PayableQueryFilterBuilder` e `ReceivableQueryFilterBuilder`: removem tipos `Prisma.*WhereInput`/`Include`; a montagem de critérios Prisma é encapsulada nos repositories (`PayablesRepository.findPaginated`, `ReceivablesRepository.findPaginated`) e os builders redundantes são removidos ou reduzidos a normalização de filtros de domínio sem dependência do Prisma.

## Risks / Trade-offs

- **[Risco] Regressão sutil em filtros complexos de `payables`, `receivables` e `payments` (datas UTC, `nextDueMonth`, tags de conta vs parcela, paginação)** → Mitigação: portar integralmente a semântica das cláusulas `where`/`include`/`orderBy` para os novos repositories mantendo assinaturas tipadas de filtro e validar contra toda a suíte E2E existente (`payables-*.e2e-spec.ts`, `receivables-*.e2e-spec.ts`, `payments-*.e2e-spec.ts`).
- **[Risco] Quebra de atomicidade em fluxos multi-tabela se algum repository ignorar o parâmetro `tx`** → Mitigação: padronizar `resolveDbClient(this.prisma, tx)` em todos os métodos dos repositories e exigir revisão/teste específico para todos os fluxos que usam `TransactionManager.run(...)` (`CreatePayable`, `UpdatePayable`, `AppendPayableInstallments`, `CreatePayableInstallmentItem`, `UpdatePayableInstallmentItem`, `DeletePayableInstallmentItem`, `CreateReceivable`, `UpdateReceivable`, `AppendReceivableInstallments`, `CreatePayment`, `UpdatePayment`, `DeletePayment`, `UsersService`).
- **[Risco] Regressão em tratamento de erros (ex.: `P2002` retornando 500 em vez de 409 com mensagem em português)** → Mitigação: preservar todas as mensagens de erro existentes em português ao encapsular `PrismaErrorHandler` e checagens de conflito nos repositories, conferindo via testes E2E de conflito/duplicidade.
- **[Risco] `better-auth.config.ts` é inicializado em tempo de importação de módulo antes do ciclo `OnModuleInit` do NestJS** → Mitigação: isolar a criação do adaptador/instância Prisma do `better-auth` em `backend/src/infrastructure/database/` (ex.: `better-auth-database.adapter.ts`) reutilizando a mesma configuração de conexão e lógica de sincronização de usuário via infra, evitando que `modules/auth/` importe `@prisma/client` ou instancie `PrismaClient`.
- **[Trade-off] `DatabaseModule` continua exportando `PrismaService` para os read-repositories analíticos de `dashboard` e `reports`** → Mitigação: manter regra arquitetural explícita (documentada em `.agents/rules/backend-architecture.md` e verificada por busca estática na validação) restringindo o uso de `PrismaService` apenas a `infrastructure/database/` e `modules/{dashboard,reports}/repositories/`.

## Migration Plan

A migração será executada em ondas incrementais dentro do `backend/`, mantendo o projeto compilável ao final de cada bloco:

1. **Fundação em `infrastructure/database/`**: criar `TransactionContext`, `TransactionManager`, `BaseTenantRepository` e os 15 entity repositories + `better-auth` database helper; exportar tudo no `DatabaseModule`.
2. **Módulos simples e `BaseEntityService`**: migrar `BaseEntityService`, `customers`, `vendors`, `categories`, `tags`, `system-settings`, `organizations`, `notifications`, `users` e `auth` (incluindo `better-auth.config.ts`).
3. **Módulo `payments`**: migrar `InstallmentBalanceManager`, `PaymentAllocationsValidator` e os 4 use-cases (`create`, `update`, `delete`, `query`), removendo `modules/payments/repositories/`.
4. **Módulo `payables`**: migrar calculador, helpers de itens, query/filtros e todos os 11 use-cases, removendo `modules/payables/repositories/`.
5. **Módulo `receivables`**: migrar calculador, query/filtros e todos os 8 use-cases, removendo `modules/receivables/repositories/`.
6. **Auditoria estática, validação e documentação**: verificar zero `PrismaService`, zero `PrismaClient` e zero `tx.<model>.*` fora de `infrastructure/database/` e `modules/{dashboard,reports}/repositories/`; executar build, testes unitários e suíte E2E completa; atualizar `.agents/rules/backend-architecture.md` e `.github/instructions/backend-architecture.md`.

**Rollback:** como não há alteração de schema nem de contratos HTTP, o rollback consiste simplesmente em reverter os commits da refatoração no Git sem impacto em banco de dados ou clientes.
