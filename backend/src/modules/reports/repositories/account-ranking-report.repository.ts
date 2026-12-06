import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import {
  AccountRankingReportFilterDto,
  AccountRankingSortOrder,
  AccountRankingTypeFilter,
  AccountRankingType,
} from '../dto';

interface AccountRankingRawRow {
  type: AccountRankingType;
  account_id: string;
  counterparty_name: string;
  category_name: string | null;
  account_notes: string | null;
  installment_count: bigint;
  total_amount: unknown;
}

interface AccountRankingCountRaw {
  total: bigint;
}

@Injectable()
export class AccountRankingReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByFilters(
    organizationId: string,
    filters: AccountRankingReportFilterDto
  ): Promise<{ data: AccountRankingRawRow[]; total: bigint }> {
    const startDate = new Date(
      Date.UTC(
        filters.year,
        filters.periodType === 'MONTH' ? (filters.month ?? 1) - 1 : 0,
        1
      )
    );
    const endDate = new Date(
      Date.UTC(
        filters.year,
        filters.periodType === 'MONTH' ? (filters.month ?? 1) : 12,
        1
      )
    );
    const accountInstallments = this.buildAccountInstallmentsQuery(
      organizationId,
      startDate,
      endDate
    );
    const sortOrder =
      filters.sortOrder === AccountRankingSortOrder.ASC
        ? Prisma.sql`ASC`
        : Prisma.sql`DESC`;
    const typeFilter =
      filters.type === AccountRankingTypeFilter.ALL
        ? Prisma.empty
        : Prisma.sql`WHERE type = ${filters.type}`;

    const [data, countRows] = await this.prisma.$transaction([
      this.prisma.$queryRaw<AccountRankingRawRow[]>`${accountInstallments},
        ranked_accounts AS (
          SELECT
            type,
            account_id,
            counterparty_name,
            category_name,
            account_notes,
            COUNT(*)::bigint AS installment_count,
            SUM(amount)::numeric AS total_amount
          FROM account_installments
          ${typeFilter}
          GROUP BY type, account_id, counterparty_name, category_name, account_notes
        )
        SELECT * FROM ranked_accounts
        ORDER BY total_amount ${sortOrder}, counterparty_name ASC, account_id ASC
        LIMIT ${filters.take} OFFSET ${filters.skip}`,
      this.prisma.$queryRaw<AccountRankingCountRaw[]>`${accountInstallments},
        ranked_accounts AS (
          SELECT account_id
          FROM account_installments
          ${typeFilter}
          GROUP BY type, account_id, counterparty_name, category_name, account_notes
        )
        SELECT COUNT(*)::bigint AS total FROM ranked_accounts`,
    ]);

    return { data, total: countRows[0].total };
  }

  private buildAccountInstallmentsQuery(
    organizationId: string,
    startDate: Date,
    endDate: Date
  ): Prisma.Sql {
    return Prisma.sql`WITH account_installments AS (
      SELECT
        'PAYABLE'::text AS type,
        p.id AS account_id,
        v.name AS counterparty_name,
        c.name AS category_name,
        p.notes AS account_notes,
        pi.amount
      FROM payable_installments pi
      JOIN payables p ON p.id = pi.payable_id
      JOIN vendors v ON v.id = p.vendor_id
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE pi.organization_id = ${organizationId}
        AND p.organization_id = ${organizationId}
        AND pi.due_date >= ${startDate}::date
        AND pi.due_date < ${endDate}::date

      UNION ALL

      SELECT
        'RECEIVABLE'::text AS type,
        r.id AS account_id,
        cu.name AS counterparty_name,
        c.name AS category_name,
        r.notes AS account_notes,
        ri.amount
      FROM receivable_installments ri
      JOIN receivables r ON r.id = ri.receivable_id
      JOIN customers cu ON cu.id = r.customer_id
      LEFT JOIN categories c ON c.id = r.category_id
      WHERE ri.organization_id = ${organizationId}
        AND r.organization_id = ${organizationId}
        AND ri.due_date >= ${startDate}::date
        AND ri.due_date < ${endDate}::date
    )`;
  }
}
