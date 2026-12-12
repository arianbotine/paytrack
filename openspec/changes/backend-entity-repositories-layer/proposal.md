# Proposal

## Why

Atualmente, a manipulação de dados no `backend/` está fragmentada e acoplada ao Prisma em camadas de aplicação e domínio: dez módulos ainda injetam `PrismaService` diretamente em seus serviços (inclusive via `BaseEntityService`), módulos refatorados mantêm vazamentos pontuais de `PrismaService` em use-cases e calculadores, e os repositories existentes atuam como wrappers finos que expõem `Prisma.*WhereInput`, `Prisma.*Include` e `Prisma.TransactionClient` (`tx`) para 14 arquivos de `use-cases/`, `domain/` e `services/`. Isolar toda a aquisição e manipulação de dados em repositories dedicados por entidade de domínio elimina esse acoplamento ao ORM, remove o risco de ciclos entre módulos com consultas cruzadas e estabelece uma fronteira clara e testável de persistência exclusivamente no `backend/`.

## What Changes

- Reorganizar a camada de persistência em `backend/src/infrastructure/database/` com um modelo híbrido:
  - Criar `backend/src/infrastructure/database/repositories/` contendo 15 repositories dedicados por entidade/tabela de domínio (`organizations`, `users`, `user_organizations`, `system_settings`, `customers`, `vendors`, `categories`, `tags`, `payables`, `payable_installments`, `payable_installment_items`, `receivables`, `receivable_installments`, `payments`, `payment_allocations`), além de uma base compartilhada `base-tenant.repository.ts` para entidades multi-tenant comuns.
  - Introduzir `TransactionManager` e tipo opaco `TransactionContext` em `backend/src/infrastructure/database/` para coordenar transações entre múltiplos repositories sem expor `Prisma.TransactionClient` às services, use-cases ou serviços de domínio.
  - Manter os read-repositories analíticos especializados (`modules/dashboard/repositories/` e `modules/reports/repositories/`) em seus respectivos módulos para consultas agregadas e SQL bruto multi-tabela.
- Migrar todos os módulos do `backend/` para consumir exclusivamente os repositories centralizados e o `TransactionManager`:
  - Remover `PrismaService` de `auth`, `users`, `organizations`, `customers`, `vendors`, `categories`, `tags`, `notifications`, `system-settings`, `BaseEntityService` e dos vazamentos em `payables` e `receivables` (`DeletePayableUseCase`, `DeleteReceivableUseCase`, `PayableInstallmentCalculator`, `ReceivableInstallmentCalculator`).
  - Absorver os construtores de cláusulas Prisma (`PayableQueryFilterBuilder`, `ReceivableQueryFilterBuilder`) e o uso direto de `tx.<model>.*` em `payables`, `receivables`, `payments` e `users` para métodos semânticos nos repositories correspondentes.
  - Remover os repositories antigos duplicados dentro de `modules/payables/repositories/`, `modules/receivables/repositories/` e `modules/payments/repositories/`.
  - Encapsular as 5 tabelas de junção de tags (`payable_tags`, `receivable_tags`, `payable_installment_tags`, `payable_installment_item_tags`, `receivable_installment_tags`) como operações semânticas nos repositories das entidades donas.
  - Centralizar o acesso ao banco usado na sincronização de usuário do `better-auth` (`backend/src/modules/auth/better-auth.config.ts`) para eliminar a instância avulsa `new PrismaClient()` dentro de `modules/auth/`, mantendo as tabelas `ba_*` sob gestão interna do `prismaAdapter`.
  - Encapsular o tratamento de erros específicos do Prisma (`PrismaErrorHandler`, códigos como `P2002`) dentro da camada de repositories.
- Atualizar a documentação arquitetural do backend (`.agents/rules/backend-architecture.md` e `.github/instructions/backend-architecture.md`) para refletir a nova disposição de pastas e contratos de camada.

### Non-Goals

- Nenhuma alteração em `frontend/`, `mobile/`, `bff-mobile/` ou no schema/migrações do PostgreSQL (`backend/prisma/`).
- Nenhuma alteração nos contratos HTTP (rotas, payloads, status codes, formato de erro ou serialização).
- Não criar repository para `audit_logs` enquanto não houver uso na aplicação.
- Não criar camada de mappers 1:1 com entidades de domínio duplicadas nem substituir os enums compartilhados ou `Decimal` (Nível 1: isolamento operacional, de queries, transações e erros do ORM).
- Não converter módulos CRUD simples (`customers`, `vendors`, `categories`, `tags`, `users`, `organizations`, `notifications`, `system-settings`, `auth`) para o padrão de múltiplos `use-cases/`.

## Capabilities

### New Capabilities
- `backend-data-access-layer`: Define a arquitetura e os invariantes da camada de acesso a dados do backend — isolamento do ORM (Prisma) em repositories dedicados por entidade sob `infrastructure/database/repositories/`, read-repositories analíticos especializados, execução transacional opaca via `TransactionManager`, encapsulamento de erros de persistência e preservação estrita de isolamento multi-tenant.

### Modified Capabilities
<!-- Nenhuma capability existente em openspec/specs/ sofre alteração de requisitos externos; todos os endpoints e contratos existentes permanecem preservados. -->

## Impact

- **Código afetado (`backend/src/` apenas):**
  - `backend/src/infrastructure/database/` (`database.module.ts`, `prisma.service.ts`, `transaction.manager.ts`, `types/`, `repositories/*`).
  - `backend/src/modules/shared/base-entity.service.ts`.
  - Módulos migrados: `auth`, `users`, `organizations`, `customers`, `vendors`, `categories`, `tags`, `notifications`, `system-settings`, `payables`, `receivables`, `payments`.
  - Módulos analíticos preservados com fronteira explícita: `dashboard`, `reports`.
  - Documentação interna: `.agents/rules/backend-architecture.md`, `.github/instructions/backend-architecture.md`.
- **APIs e banco de dados:** sem breaking changes em APIs públicas/internas e sem alterações de schema ou migrações.
- **Testes:** validação integral pela compilação TypeScript, testes unitários (`npm test -- --runInBand`) e suíte E2E existente (`npm run test:e2e`), além de testes unitários focados nos novos componentes críticos de infraestrutura/repositories quando aplicável.
