# Database Schema

## Prisma Setup

- ORM: Prisma 7 (`prisma-client` em `backend/src/generated/prisma`, `@prisma/adapter-pg` + `pg.Pool`) with PostgreSQL 16.
- Config CLI: `backend/prisma.config.ts` (`DIRECT_DATABASE_URL || DATABASE_URL`).
- Schema: `backend/prisma/schema.prisma`.
- Migrations: `backend/prisma/migrations/`.

## Key Models

- `Organization`: Root tenant.
- `User`: Unique email per org, roles (OWNER/ADMIN/ACCOUNTANT/VIEWER), lastLoginAt.
- `UserOrganization`: Junction for user-org relations.
- `Customer`, `Vendor`: Entities.
- `Category`: Typed (PAYABLE/RECEIVABLE).
- `Tag`: Labels.
- `Payable`/`Receivable`: Main transactions with installments (and optional `recurrenceId` / `recurrenceOccurrenceIndex` for recurring single-installment accounts).
- `AccountRecurrence` / `AccountRecurrenceTag`: Recurring series definitions (multi-tenant, frequency, end rule, status `ACTIVE`/`CANCELLED`, lazy catch-up pointers).
- `PayableInstallment`/`ReceivableInstallment`: Breakdowns with tags.
- `Payment`: Transactions with reference field.
- `PaymentAllocation`: Links payments to installments.
- `AuditLog`: Change tracking.

## Enums

- `UserRole`: OWNER, ADMIN, ACCOUNTANT, VIEWER.
- `AccountStatus`: PENDING, PARTIAL, PAID. ⚠️ OVERDUE e CANCELLED foram removidos — não existem mais.
- `PaymentMethod`: CASH, CREDIT_CARD, DEBIT_CARD, BANK_TRANSFER, PIX, BOLETO, CHECK, OTHER, ACCOUNT_DEBIT.
- `CategoryType`: PAYABLE, RECEIVABLE.
- `AuditAction`: CREATE, UPDATE, DELETE.
- `RecurrenceAccountType`: PAYABLE, RECEIVABLE.
- `RecurrenceFrequency`: WEEKLY, BIWEEKLY, MONTHLY, BIMONTHLY, QUARTERLY, SEMIANNUAL, ANNUAL.
- `RecurrenceEndType`: INDEFINITE, END_OF_YEAR, UNTIL_MONTH, OCCURRENCE_COUNT.
- `RecurrenceStatus`: ACTIVE, CANCELLED.

## Nomes reais das tabelas no banco (snake_case)

O Prisma mapeia os modelos para snake_case plural no PostgreSQL. Sempre usar esses nomes em queries SQL diretas:

| Modelo Prisma           | Tabela SQL                |
| ----------------------- | ------------------------- |
| `Payable`               | `payables`                |
| `PayableInstallment`    | `payable_installments`    |
| `Receivable`            | `receivables`             |
| `ReceivableInstallment` | `receivable_installments` |
| `Payment`               | `payments`                |
| `PaymentAllocation`     | `payment_allocations`     |
| `Category`              | `categories`              |
| `Vendor`                | `vendors`                 |
| `Customer`              | `customers`               |
| `Tag`                   | `tags`                    |
| `Organization`          | `organizations`           |
| `User`                  | `users`                   |
| `UserOrganization`      | `user_organizations`      |
| `AuditLog`              | `audit_logs`              |
| `AccountRecurrence`     | `account_recurrences`     |
| `AccountRecurrenceTag`  | `account_recurrence_tags` |

Colunas também seguem snake_case: `organization_id`, `due_date`, `paid_amount`, `payment_date`, etc.

## Relations

- Organization cascades to all children.
- Multi-level tagging on installments via junction tables (PayableInstallmentTag, ReceivableInstallmentTag).
- Payments allocated across multiple installments.

## Multi-Tenancy

All tenant-scoped entities have `organizationId`. Queries always filter by it.

## Data Types

- Monetary: Decimal(15,2) in DB, number in DTOs.
- Dates: UTC ISO strings in DTOs, Date in services.
- Indexing: Added for payment reports (e.g., on organizationId, date fields).

## Migrations

Recent changes: Removed document numbers, added lastLoginAt, installment tags/notes, payment reference, removed overdue/cancelled statuses.</content>
<parameter name="filePath">/home/arian/workspace/paytrack/.github/database-schema.md
