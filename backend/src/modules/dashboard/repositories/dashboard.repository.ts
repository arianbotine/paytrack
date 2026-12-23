import { Injectable } from '@nestjs/common';
import {
  AccountStatus,
  Prisma,
} from '../../../infrastructure/database/prisma-client';
import { PrismaService } from '../../../infrastructure/database/prisma.service';

/**
 * Repository: Dashboard
 * Responsabilidade: Isolar acesso aos dados do dashboard
 */
@Injectable()
export class DashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getProjectionYears(organizationId: string): Promise<number[]> {
    const rows = await this.prisma.$queryRaw<Array<{ year: number }>>(
      Prisma.sql`
        SELECT account_year AS year
        FROM (
          SELECT EXTRACT(YEAR FROM due_date)::int AS account_year
          FROM payable_installments
          WHERE organization_id = ${organizationId}
          UNION
          SELECT EXTRACT(YEAR FROM due_date)::int AS account_year
          FROM receivable_installments
          WHERE organization_id = ${organizationId}
        ) AS installment_years
        ORDER BY account_year DESC
      `
    );

    return rows.map(({ year }) => year);
  }

  /**
   * Agrupa installments de payables por status no período especificado
   */
  async getPayableInstallmentsSummary(
    organizationId: string,
    startDate: Date,
    endDate: Date
  ) {
    return this.prisma.payableInstallment.groupBy({
      by: ['status'],
      where: {
        organizationId,
        dueDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      _sum: { amount: true, paidAmount: true },
      _count: true,
    });
  }

  /**
   * Agrupa installments de receivables por status no período especificado
   */
  async getReceivableInstallmentsSummary(
    organizationId: string,
    startDate: Date,
    endDate: Date
  ) {
    return this.prisma.receivableInstallment.groupBy({
      by: ['status'],
      where: {
        organizationId,
        dueDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      _sum: { amount: true, receivedAmount: true },
      _count: true,
    });
  }

  /**
   * Agrupa todos os installments de payables por status (sem filtro de data)
   */
  async getAllPayableInstallmentsSummary(
    organizationId: string,
    startDate?: Date,
    endDate?: Date
  ) {
    return this.prisma.payableInstallment.groupBy({
      by: ['status'],
      where: {
        organizationId,
        ...(startDate && endDate
          ? { dueDate: { gte: startDate, lte: endDate } }
          : {}),
      },
      _sum: { amount: true, paidAmount: true },
      _count: true,
    });
  }

  /**
   * Agrupa todos os installments de receivables por status (sem filtro de data)
   */
  async getAllReceivableInstallmentsSummary(
    organizationId: string,
    startDate?: Date,
    endDate?: Date
  ) {
    return this.prisma.receivableInstallment.groupBy({
      by: ['status'],
      where: {
        organizationId,
        ...(startDate && endDate
          ? { dueDate: { gte: startDate, lte: endDate } }
          : {}),
      },
      _sum: { amount: true, receivedAmount: true },
      _count: true,
    });
  }

  /**
   * Busca payables vencidos (com installments em aberto e vencimento anterior à data de referência)
   */
  async getOverduePayableInstallments(
    organizationId: string,
    _startDate: Date,
    referenceDate: Date,
    limit = 1000
  ) {
    const referenceDateStr = referenceDate.toISOString().split('T')[0];

    // Primeiro buscar os payables que têm installments vencidos (dueDate < hoje, date-only)
    const payableIds = await this.prisma.$queryRaw<
      Array<{ payableId: string }>
    >(
      Prisma.sql`
        SELECT DISTINCT payable_id as "payableId"
        FROM payable_installments
        WHERE organization_id = ${organizationId}
          AND status IN ('PENDING', 'PARTIAL')
          AND due_date::date < ${referenceDateStr}::date
        LIMIT ${limit}
      `
    );

    const ids = payableIds.map(row => row.payableId);
    if (ids.length === 0) {
      return [];
    }

    return this.fetchPayablesWithNextDue(organizationId, ids);
  }

  /**
   * Busca receivables vencidos (com installments em aberto e vencimento anterior à data de referência)
   */
  async getOverdueReceivableInstallments(
    organizationId: string,
    _startDate: Date,
    referenceDate: Date,
    limit = 1000
  ) {
    const referenceDateStr = referenceDate.toISOString().split('T')[0];

    const receivableIds = await this.prisma.$queryRaw<
      Array<{ receivableId: string }>
    >(
      Prisma.sql`
        SELECT DISTINCT receivable_id as "receivableId"
        FROM receivable_installments
        WHERE organization_id = ${organizationId}
          AND status IN ('PENDING', 'PARTIAL')
          AND due_date::date < ${referenceDateStr}::date
        LIMIT ${limit}
      `
    );

    const ids = receivableIds.map(row => row.receivableId);
    if (ids.length === 0) {
      return [];
    }

    return this.fetchReceivablesWithNextDue(organizationId, ids);
  }

  /**
   * Busca payables próximos (com installments pending/partial) no período
   */
  async getUpcomingPayableInstallments(
    organizationId: string,
    startDate: Date,
    endDate: Date,
    limit = 1000
  ) {
    const payableIds = await this.prisma.payableInstallment.findMany({
      where: {
        organizationId,
        status: {
          in: [AccountStatus.PENDING, AccountStatus.PARTIAL],
        },
        dueDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      select: { payableId: true },
      distinct: ['payableId'],
      take: limit,
    });

    const ids = payableIds.map(p => p.payableId);
    if (ids.length === 0) {
      return [];
    }

    return this.fetchPayablesWithNextDue(organizationId, ids);
  }

  /**
   * Busca receivables próximos (com installments pending/partial) no período
   */
  async getUpcomingReceivableInstallments(
    organizationId: string,
    startDate: Date,
    endDate: Date,
    limit = 1000
  ) {
    const receivableIds = await this.prisma.receivableInstallment.findMany({
      where: {
        organizationId,
        status: {
          in: [AccountStatus.PENDING, AccountStatus.PARTIAL],
        },
        dueDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      select: { receivableId: true },
      distinct: ['receivableId'],
      take: limit,
    });

    const ids = receivableIds.map(r => r.receivableId);
    if (ids.length === 0) {
      return [];
    }

    return this.fetchReceivablesWithNextDue(organizationId, ids);
  }

  private async fetchPayablesWithNextDue(
    organizationId: string,
    ids: string[]
  ) {
    const payables = await this.prisma.payable.findMany({
      where: {
        id: { in: ids },
        organizationId,
      },
      select: {
        id: true,
        amount: true,
        paidAmount: true,
        vendor: { select: { id: true, name: true } },
        category: { select: { id: true, name: true, color: true } },
        tags: {
          select: {
            tag: { select: { id: true, name: true, color: true } },
          },
        },
        installments: {
          orderBy: { dueDate: 'asc' },
          take: 1,
          select: {
            id: true,
            installmentNumber: true,
            totalInstallments: true,
            dueDate: true,
            amount: true,
            paidAmount: true,
            tags: {
              select: {
                tag: { select: { id: true, name: true, color: true } },
              },
            },
          },
        },
      },
    });

    const nextDueDatesRaw = await this.prisma.$queryRaw<
      Array<{
        account_id: string;
        installment_id: string;
        next_due_date: Date;
        next_due_amount: unknown;
      }>
    >`
      SELECT DISTINCT ON (payable_id)
        payable_id as account_id,
        id as installment_id,
        due_date::date as next_due_date,
        (amount - COALESCE(paid_amount, 0)) as next_due_amount
      FROM payable_installments
      WHERE payable_id IN (${Prisma.join(ids)})
        AND status IN ('PENDING', 'PARTIAL')
      ORDER BY payable_id, due_date ASC
    `;

    return this.attachNextDueAndSort(payables, nextDueDatesRaw);
  }

  private async fetchReceivablesWithNextDue(
    organizationId: string,
    ids: string[]
  ) {
    const receivables = await this.prisma.receivable.findMany({
      where: {
        id: { in: ids },
        organizationId,
      },
      select: {
        id: true,
        amount: true,
        receivedAmount: true,
        customer: { select: { id: true, name: true } },
        category: { select: { id: true, name: true, color: true } },
        tags: {
          select: {
            tag: { select: { id: true, name: true, color: true } },
          },
        },
        installments: {
          orderBy: { dueDate: 'asc' },
          take: 1,
          select: {
            id: true,
            installmentNumber: true,
            totalInstallments: true,
            dueDate: true,
            amount: true,
            receivedAmount: true,
            tags: {
              select: {
                tag: { select: { id: true, name: true, color: true } },
              },
            },
          },
        },
      },
    });

    const nextDueDatesRaw = await this.prisma.$queryRaw<
      Array<{
        account_id: string;
        installment_id: string;
        next_due_date: Date;
        next_due_amount: unknown;
      }>
    >`
      SELECT DISTINCT ON (receivable_id)
        receivable_id as account_id,
        id as installment_id,
        due_date::date as next_due_date,
        (amount - COALESCE(received_amount, 0)) as next_due_amount
      FROM receivable_installments
      WHERE receivable_id IN (${Prisma.join(ids)})
        AND status IN ('PENDING', 'PARTIAL')
      ORDER BY receivable_id, due_date ASC
    `;

    return this.attachNextDueAndSort(receivables, nextDueDatesRaw);
  }

  private attachNextDueAndSort<T extends { id: string }>(
    accounts: T[],
    nextDueDatesRaw: Array<{
      account_id: string;
      installment_id: string;
      next_due_date: Date;
      next_due_amount: unknown;
    }>
  ) {
    const dueInfoMap = new Map<
      string,
      { dueDate: string; amount: string; installmentId: string }
    >();
    for (const row of nextDueDatesRaw) {
      dueInfoMap.set(row.account_id, {
        dueDate: row.next_due_date.toISOString().split('T')[0],
        amount: String(row.next_due_amount),
        installmentId: row.installment_id,
      });
    }

    const result = accounts.map(account => ({
      ...account,
      nextUnpaidDueDate: dueInfoMap.get(account.id)?.dueDate || null,
      nextUnpaidAmount: dueInfoMap.get(account.id)?.amount || null,
      nextUnpaidInstallmentId:
        dueInfoMap.get(account.id)?.installmentId || null,
    }));

    return result.sort((a, b) => {
      if (!a.nextUnpaidDueDate && !b.nextUnpaidDueDate) return 0;
      if (!a.nextUnpaidDueDate) return 1;
      if (!b.nextUnpaidDueDate) return -1;
      return a.nextUnpaidDueDate.localeCompare(b.nextUnpaidDueDate);
    });
  }

  /**
   * Retorna o total efetivamente pago/recebido no período, baseado nos registros
   * de Payment filtrados por paymentDate (não por dueDate das parcelas).
   * Segue a mesma lógica do relatório de pagamentos.
   */
  async getPaidAmountsByPeriod(
    organizationId: string,
    startDate: Date,
    endDate: Date
  ): Promise<{ paid: number; received: number }> {
    const result = await this.prisma.$queryRaw<
      Array<{ paid_amount: unknown; received_amount: unknown }>
    >`
      SELECT
        COALESCE(SUM(CASE WHEN pa.payable_installment_id IS NOT NULL THEN pa.amount ELSE 0 END), 0)::DECIMAL as paid_amount,
        COALESCE(SUM(CASE WHEN pa.receivable_installment_id IS NOT NULL THEN pa.amount ELSE 0 END), 0)::DECIMAL as received_amount
      FROM payments p
      JOIN payment_allocations pa ON p.id = pa.payment_id
      WHERE p.organization_id = ${organizationId}
        AND p.payment_date >= ${startDate}
        AND p.payment_date <= ${endDate}
    `;

    return {
      paid: Number(result[0]?.paid_amount || 0),
      received: Number(result[0]?.received_amount || 0),
    };
  }

  /**
   * Busca parcelas a pagar em aberto (PENDING ou PARTIAL) com vencimento no período.
   */
  async getOpenPayableInstallmentsByPeriod(
    organizationId: string,
    startDate: Date,
    endDate: Date
  ) {
    return this.prisma.payableInstallment.findMany({
      where: {
        organizationId,
        status: {
          in: [AccountStatus.PENDING, AccountStatus.PARTIAL],
        },
        dueDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      orderBy: [{ dueDate: 'asc' }, { installmentNumber: 'asc' }],
      select: {
        id: true,
        installmentNumber: true,
        totalInstallments: true,
        dueDate: true,
        amount: true,
        paidAmount: true,
        status: true,
        tags: {
          select: {
            tag: {
              select: { id: true, name: true, color: true },
            },
          },
        },
        payable: {
          select: {
            id: true,
            vendor: {
              select: { id: true, name: true },
            },
            category: {
              select: { id: true, name: true, color: true },
            },
            tags: {
              select: {
                tag: {
                  select: { id: true, name: true, color: true },
                },
              },
            },
          },
        },
      },
    });
  }

  /**
   * Busca parcelas a receber em aberto (PENDING ou PARTIAL) com vencimento no período.
   */
  async getOpenReceivableInstallmentsByPeriod(
    organizationId: string,
    startDate: Date,
    endDate: Date
  ) {
    return this.prisma.receivableInstallment.findMany({
      where: {
        organizationId,
        status: {
          in: [AccountStatus.PENDING, AccountStatus.PARTIAL],
        },
        dueDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      orderBy: [{ dueDate: 'asc' }, { installmentNumber: 'asc' }],
      select: {
        id: true,
        installmentNumber: true,
        totalInstallments: true,
        dueDate: true,
        amount: true,
        receivedAmount: true,
        status: true,
        tags: {
          select: {
            tag: {
              select: { id: true, name: true, color: true },
            },
          },
        },
        receivable: {
          select: {
            id: true,
            customer: {
              select: { id: true, name: true },
            },
            category: {
              select: { id: true, name: true, color: true },
            },
            tags: {
              select: {
                tag: {
                  select: { id: true, name: true, color: true },
                },
              },
            },
          },
        },
      },
    });
  }
}
