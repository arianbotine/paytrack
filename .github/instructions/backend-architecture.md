# Backend Architecture

## NestJS Setup

- Framework: NestJS 11 with TypeScript (`strict: true`) and Prisma ORM (PostgreSQL).
- Structure:
  - `backend/src/infrastructure/database/`: camada centralizada de acesso a dados (`PrismaService`, `TransactionManager`, tipos opacos de transação, `better-auth-database.adapter.ts` e os 15 entity repositories).
  - `backend/src/modules/{feature}/`: módulos de negócio e módulos analíticos.
  - `backend/src/shared/`: utilitários, decorators, guards, interceptors, validators e constantes compartilhadas.
- Main entry: `main.ts` configura prefixo `/api`, CORS, cookies e pipes globais.

## Camada de Acesso a Dados (Modelo Híbrido)

### Entity Repositories Centralizados (`infrastructure/database/`)

Todos os entity repositories vivem em `backend/src/infrastructure/database/repositories/` e são registrados e exportados pelo `DatabaseModule` (`@Global()`), evitando ciclos entre módulos quando há consultas cruzadas (ex.: checagem de uso em `payables`/`receivables` ao excluir categorias, credores, devedores ou tags).

```text
backend/src/infrastructure/database/
├── database.module.ts                  # Módulo global que exporta PrismaService, TransactionManager e os 15 repositories
├── index.ts                            # Barrel público (não re-exporta better-auth-database.adapter.ts)
├── prisma.service.ts                   # Conexão e pool Prisma
├── transaction.manager.ts              # Coordenação transacional (TransactionManager + resolveDbClient interno)
├── better-auth-database.adapter.ts     # Adaptador Prisma e sincronização de usuários para o better-auth
├── types/
│   ├── index.ts
│   ├── transaction.types.ts            # Tipo opaco TransactionContext e TransactionOptions
│   └── base-repository.types.ts        # Contrato TenantEntityRepository e ordenação
└── repositories/
    ├── index.ts
    ├── base-tenant.repository.ts       # Base CRUD multi-tenant + PrismaErrorHandler
    ├── organizations.repository.ts
    ├── users.repository.ts
    ├── user-organizations.repository.ts
    ├── system-settings.repository.ts
    ├── customers.repository.ts
    ├── vendors.repository.ts
    ├── categories.repository.ts
    ├── tags.repository.ts
    ├── payables.repository.ts          # Encapsula payables + payable_tags + filtros paginados
    ├── payable-installments.repository.ts
    ├── payable-installment-items.repository.ts
    ├── receivables.repository.ts       # Encapsula receivables + receivable_tags + filtros paginados
    ├── receivable-installments.repository.ts
    ├── payments.repository.ts          # Encapsula payments + filtros paginados + tradução de erros Prisma
    └── payment-allocations.repository.ts
```

#### Invariantes da Camada de Persistência

- **Zero ORM nos módulos de negócio:** services, use-cases e domain services não injetam `PrismaService`, não instanciam `PrismaClient`, não acessam `tx.<model>.*` e não constroem cláusulas `Prisma.*WhereInput`/`Include`/`CreateInput`.
- **Coordenação transacional opaca:** fluxos multi-entidade usam `TransactionManager.run(async tx => ...)` e passam `tx: TransactionContext` aos repositories. Internamente, os repositories resolvem o cliente executável via `resolveDbClient(this.prisma, tx)`.
- **Tabelas de junção de tags:** as 5 tabelas `*_tags` são encapsuladas como métodos semânticos (`attachTags`, `replaceTags`) nos repositories das entidades donas.
- **Tratamento de erros Prisma:** erros de persistência (`PrismaErrorHandler`, códigos como `P2002`, `P2003`, `P2025`) são interceptados e traduzidos para exceções HTTP em português dentro dos repositories.
- **Integração `better-auth`:** `modules/auth/better-auth.config.ts` delega a criação do adaptador Prisma e o hook de sincronização de `users` para `infrastructure/database/better-auth-database.adapter.ts`.

### Read-Repositories Analíticos (`dashboard` e `reports`)

Os módulos analíticos mantêm read-repositories especializados próprios para consultas agregadas multi-tabela e SQL bruto (`$queryRaw`, `groupBy`, rankings):

- `backend/src/modules/dashboard/repositories/`
- `backend/src/modules/reports/repositories/`

Esses diretórios (além de `backend/src/infrastructure/database/`) são os únicos locais em `backend/src/` autorizados a injetar `PrismaService` diretamente.

## Module Structures

### Clean Architecture (Módulos Refatorados)

Utilizado em `payables`, `payments`, `receivables` e `reports`:

```text
{feature}/
├── domain/                   # Regras de negócio (cálculos, validações, gestão de saldos)
├── use-cases/                # Orquestração de operações e coordenação transacional via TransactionManager
├── services/                 # Serviços auxiliares (ex.: transformação de dados, queries, helpers)
├── repositories/             # Apenas em módulos analíticos (dashboard e reports)
├── {feature}.service.ts      # Application Service fino que delega para use-cases
├── {feature}.controller.ts   # REST endpoints
├── {feature}.module.ts       # NestJS module
└── dto/
    ├── {feature}.dto.ts
    └── index.ts
```

### Módulos CRUD Simples

Utilizado em `customers`, `vendors`, `categories`, `tags`, `users`, `organizations`, `notifications`, `system-settings` e `auth`:

- `{feature}.module.ts`
- `{feature}.controller.ts` — REST com Swagger.
- `{feature}.service.ts` — Regras de aplicação consumindo os entity repositories de `infrastructure/database/` (entidades tenant CRUD padrão estendem `BaseEntityService` em `modules/shared/base-entity.service.ts` sobre `TenantEntityRepository`).
- `dto/{feature}.dto.ts` — DTOs validados com `class-validator`.

## Key Patterns

### Controllers

```typescript
@ApiTags('Contas a Pagar')
@ApiBearerAuth()
@Controller('payables')
export class PayablesController {
  @Post()
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.ACCOUNTANT)
  async create(@CurrentUser('organizationId') orgId: string, @Body() dto: CreateDto) {}
}
```

### Multi-Tenancy

Derive sempre `organizationId` do contexto autenticado e aplique-o explicitamente nos repositories em toda leitura, escrita, atualização, exclusão e agregação:

```typescript
async findAll(@CurrentUser('organizationId') organizationId: string) {
  return this.service.findAll(organizationId);
}
```

### Authentication & Authorization

- JWT com refresh via `@nestjs/jwt` e OAuth social via `better-auth`.
- `@Public()` dispensa autenticação, `@Roles()` restringe por papel.
- Papéis: `OWNER`, `ADMIN`, `ACCOUNTANT`, `VIEWER`.

### Error Handling

- Exceções NestJS (`NotFoundException`, `BadRequestException`, `ConflictException`, `UnprocessableEntityException`) com mensagens em português.
- Tradução de erros Prisma encapsulada nos repositories.

### Architecture Best Practices

- **Separation of Concerns:** responsabilidade única por classe.
- **Dependency Direction:** Controllers → Services → Use Cases → Domain → Infrastructure Repositories.
- **Transactions:** use `TransactionManager.run(...)` para operações multi-entidade e propague `TransactionContext` a todas as chamadas de repository no escopo.
