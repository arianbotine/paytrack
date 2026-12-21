import { BadRequestException, Injectable } from '@nestjs/common';
import { Payment, PaymentMethod, Prisma } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
import { parseDateOnly } from '../../../shared/utils/date.utils';

const PAYMENT_SUMMARY_INCLUDE = {
  allocations: {
    include: {
      payableInstallment: {
        select: {
          id: true,
          installmentNumber: true,
          totalInstallments: true,
          payable: {
            select: {
              id: true,
              notes: true,
              category: { select: { id: true, name: true, color: true } },
              vendor: { select: { id: true, name: true } },
            },
          },
        },
      },
      receivableInstallment: {
        select: {
          id: true,
          installmentNumber: true,
          totalInstallments: true,
          receivable: {
            select: {
              id: true,
              notes: true,
              category: { select: { id: true, name: true, color: true } },
              customer: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.PaymentInclude;

const PAYMENT_DETAIL_INCLUDE = {
  allocations: {
    include: {
      payableInstallment: {
        select: {
          id: true,
          installmentNumber: true,
          totalInstallments: true,
          amount: true,
          payable: {
            select: {
              id: true,
              vendor: { select: { name: true } },
            },
          },
        },
      },
      receivableInstallment: {
        select: {
          id: true,
          installmentNumber: true,
          totalInstallments: true,
          amount: true,
          receivable: {
            select: {
              id: true,
              customer: { select: { name: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.PaymentInclude;

const PAYMENT_FULL_INCLUDE = {
  allocations: {
    include: {
      payableInstallment: {
        include: {
          payable: {
            include: {
              vendor: true,
            },
          },
        },
      },
      receivableInstallment: {
        include: {
          receivable: {
            include: {
              customer: true,
            },
          },
        },
      },
    },
  },
} satisfies Prisma.PaymentInclude;

export type PaymentWithSummaryAllocations = Prisma.PaymentGetPayload<{
  include: typeof PAYMENT_SUMMARY_INCLUDE;
}>;

export type PaymentWithDetailAllocations = Prisma.PaymentGetPayload<{
  include: typeof PAYMENT_DETAIL_INCLUDE;
}>;

export type PaymentWithFullAllocations = Prisma.PaymentGetPayload<{
  include: typeof PAYMENT_FULL_INCLUDE;
}>;

export type PaymentWithRawAllocations = Prisma.PaymentGetPayload<{
  include: {
    allocations: true;
  };
}>;

export type PayableHistoryPayment = Prisma.PaymentGetPayload<{
  include: {
    allocations: {
      include: {
        payableInstallment: true;
      };
    };
  };
}>;

export type ReceivableHistoryPayment = Prisma.PaymentGetPayload<{
  include: {
    allocations: {
      include: {
        receivableInstallment: true;
      };
    };
  };
}>;

export type PaymentSortBy = 'paymentDate' | 'createdAt' | 'amount';
export type PaymentSortOrder = 'asc' | 'desc';

export interface PaymentSummaryMetrics {
  totalPayables: Prisma.Decimal;
  totalReceivables: Prisma.Decimal;
  netBalance: Prisma.Decimal;
  payableCount: number;
  receivableCount: number;
}

export interface PaymentQueryFilters {
  paymentMethod?: PaymentMethod[];
  type?: 'payable' | 'receivable';
  vendorId?: string;
  customerId?: string;
  paymentDateFrom?: string;
  paymentDateTo?: string;
  search?: string;
  sortBy?: PaymentSortBy;
  sortOrder?: PaymentSortOrder;
  skip?: number;
  take?: number;
}

export interface CreatePaymentAllocationInput {
  payableInstallmentId?: string;
  receivableInstallmentId?: string;
  amount: Prisma.Decimal;
}

export interface CreatePaymentWithAllocationsData {
  organizationId: string;
  amount: Prisma.Decimal;
  paymentDate: Date;
  paymentMethod: PaymentMethod;
  reference?: string | null;
  notes?: string | null;
  allocations: CreatePaymentAllocationInput[];
}

export interface UpdatePaymentData {
  paymentDate?: Date | string;
  paymentMethod?: PaymentMethod;
  reference?: string | null;
  notes?: string | null;
}

@Injectable()
export class PaymentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPaginated(
    organizationId: string,
    filters: PaymentQueryFilters,
    tx?: TransactionContext
  ): Promise<{
    data: PaymentWithSummaryAllocations[];
    total: number;
    summary: PaymentSummaryMetrics;
  }> {
    const db = resolveDbClient(this.prisma, tx);
    const where = this.buildWhereClause(organizationId, filters);
    const orderBy = this.buildOrderBy(filters.sortBy, filters.sortOrder);

    const [
      data,
      total,
      payableAggregate,
      receivableAggregate,
      payableCount,
      receivableCount,
    ] = await Promise.all([
      db.payment.findMany({
        where,
        include: PAYMENT_SUMMARY_INCLUDE,
        orderBy,
        skip: filters.skip,
        take: filters.take,
      }),
      db.payment.count({ where }),
      db.paymentAllocation.aggregate({
        where: {
          payment: where,
          payableInstallmentId: { not: null },
        },
        _sum: { amount: true },
      }),
      db.paymentAllocation.aggregate({
        where: {
          payment: where,
          receivableInstallmentId: { not: null },
        },
        _sum: { amount: true },
      }),
      db.payment.count({
        where: {
          AND: [
            where,
            {
              allocations: {
                some: { payableInstallmentId: { not: null } },
              },
            },
          ],
        },
      }),
      db.payment.count({
        where: {
          AND: [
            where,
            {
              allocations: {
                some: { receivableInstallmentId: { not: null } },
              },
            },
          ],
        },
      }),
    ]);

    const totalPayables = payableAggregate._sum.amount ?? new Prisma.Decimal(0);
    const totalReceivables =
      receivableAggregate._sum.amount ?? new Prisma.Decimal(0);

    return {
      data,
      total,
      summary: {
        totalPayables,
        totalReceivables,
        netBalance: totalReceivables.minus(totalPayables),
        payableCount,
        receivableCount,
      },
    };
  }

  async findById(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<Payment | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payment.findFirst({ where: { id, organizationId } });
  }

  async findByIdForDetail(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PaymentWithDetailAllocations | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payment.findFirst({
      where: { id, organizationId },
      include: PAYMENT_DETAIL_INCLUDE,
    });
  }

  async findByIdWithAllocations(
    id: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PaymentWithRawAllocations | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payment.findFirst({
      where: { id, organizationId },
      include: { allocations: true },
    });
  }

  async findByPayableId(
    payableId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PayableHistoryPayment[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payment.findMany({
      where: {
        organizationId,
        allocations: {
          some: {
            payableInstallment: {
              payableId,
            },
          },
        },
      },
      include: {
        allocations: {
          where: {
            payableInstallment: {
              payableId,
            },
          },
          include: {
            payableInstallment: true,
          },
        },
      },
      orderBy: {
        paymentDate: 'desc',
      },
    });
  }

  async findByReceivableId(
    receivableId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<ReceivableHistoryPayment[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payment.findMany({
      where: {
        organizationId,
        allocations: {
          some: {
            receivableInstallment: {
              receivableId,
            },
          },
        },
      },
      include: {
        allocations: {
          where: {
            receivableInstallment: {
              receivableId,
            },
          },
          include: {
            receivableInstallment: true,
          },
        },
      },
      orderBy: {
        paymentDate: 'desc',
      },
    });
  }

  async createWithSummaryAllocations(
    data: CreatePaymentWithAllocationsData,
    tx?: TransactionContext
  ): Promise<PaymentWithSummaryAllocations> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.payment.create({
        data: {
          organizationId: data.organizationId,
          amount: data.amount,
          paymentDate: data.paymentDate,
          paymentMethod: data.paymentMethod,
          reference: data.reference,
          notes: data.notes,
          allocations: {
            create: data.allocations.map(allocation => ({
              payableInstallmentId: allocation.payableInstallmentId,
              receivableInstallmentId: allocation.receivableInstallmentId,
              amount: allocation.amount,
            })),
          },
        },
        include: PAYMENT_SUMMARY_INCLUDE,
      });
    } catch (error) {
      this.handleWriteError(error);
    }
  }

  async createWithAllocations(
    data: CreatePaymentWithAllocationsData,
    tx?: TransactionContext
  ): Promise<Payment> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.payment.create({
        data: {
          organizationId: data.organizationId,
          amount: data.amount,
          paymentDate: data.paymentDate,
          paymentMethod: data.paymentMethod,
          reference: data.reference,
          notes: data.notes,
          allocations: {
            create: data.allocations.map(allocation => ({
              payableInstallmentId: allocation.payableInstallmentId,
              receivableInstallmentId: allocation.receivableInstallmentId,
              amount: allocation.amount,
            })),
          },
        },
      });
    } catch (error) {
      this.handleWriteError(error);
    }
  }

  async updateWithFullRelations(
    id: string,
    data: UpdatePaymentData,
    tx?: TransactionContext
  ): Promise<PaymentWithFullAllocations> {
    const db = resolveDbClient(this.prisma, tx);
    try {
      return await db.payment.update({
        where: { id },
        data: {
          ...(data.paymentDate !== undefined && {
            paymentDate: data.paymentDate,
          }),
          ...(data.paymentMethod && { paymentMethod: data.paymentMethod }),
          ...(data.reference !== undefined && { reference: data.reference }),
          ...(data.notes !== undefined && { notes: data.notes }),
        },
        include: PAYMENT_FULL_INCLUDE,
      });
    } catch (error) {
      this.handleWriteError(error);
    }
  }

  async delete(id: string, tx?: TransactionContext): Promise<Payment> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payment.delete({ where: { id } });
  }

  private buildOrderBy(
    sortBy: PaymentSortBy = 'paymentDate',
    sortOrder: PaymentSortOrder = 'desc'
  ): Prisma.PaymentOrderByWithRelationInput[] {
    const tieBreaker: Prisma.PaymentOrderByWithRelationInput =
      sortBy === 'createdAt' ? { id: 'desc' } : { createdAt: 'desc' };

    return [{ [sortBy]: sortOrder }, tieBreaker];
  }

  private buildWhereClause(
    organizationId: string,
    filters: PaymentQueryFilters
  ): Prisma.PaymentWhereInput {
    const where: Prisma.PaymentWhereInput = { organizationId };
    const andConditions: Prisma.PaymentWhereInput[] = [];

    if (filters.paymentMethod && filters.paymentMethod.length > 0) {
      where.paymentMethod = { in: filters.paymentMethod };
    }

    if (filters.type) {
      if (filters.type === 'payable') {
        andConditions.push({
          allocations: {
            some: {
              payableInstallmentId: { not: null },
            },
          },
        });
      } else {
        andConditions.push({
          allocations: {
            some: {
              receivableInstallmentId: { not: null },
            },
          },
        });
      }
    }

    if (filters.vendorId) {
      andConditions.push({
        allocations: {
          some: {
            payableInstallment: {
              payable: {
                vendorId: filters.vendorId,
              },
            },
          },
        },
      });
    }

    if (filters.customerId) {
      andConditions.push({
        allocations: {
          some: {
            receivableInstallment: {
              receivable: {
                customerId: filters.customerId,
              },
            },
          },
        },
      });
    }

    const trimmedSearch = filters.search?.trim();
    if (trimmedSearch) {
      andConditions.push({
        OR: [
          { reference: { contains: trimmedSearch, mode: 'insensitive' } },
          { notes: { contains: trimmedSearch, mode: 'insensitive' } },
          {
            allocations: {
              some: {
                payableInstallment: {
                  payable: {
                    vendor: {
                      name: { contains: trimmedSearch, mode: 'insensitive' },
                    },
                  },
                },
              },
            },
          },
          {
            allocations: {
              some: {
                receivableInstallment: {
                  receivable: {
                    customer: {
                      name: { contains: trimmedSearch, mode: 'insensitive' },
                    },
                  },
                },
              },
            },
          },
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    if (filters.paymentDateFrom || filters.paymentDateTo) {
      where.paymentDate = {};
      if (filters.paymentDateFrom) {
        where.paymentDate.gte = parseDateOnly(filters.paymentDateFrom);
      }
      if (filters.paymentDateTo) {
        const toDate = parseDateOnly(filters.paymentDateTo);
        toDate.setHours(23, 59, 59, 999);
        where.paymentDate.lte = toDate;
      }
    }

    return where;
  }

  private handleWriteError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      const errorMessages: Record<string, string> = {
        P2002: 'Já existe um pagamento com estes dados',
        P2003: 'Parcela informada não existe ou não pertence à organização',
        P2025: 'Registro não encontrado para atualização',
      };
      const message =
        errorMessages[error.code] ||
        `Erro ao processar pagamento: ${error.code}`;
      throw new BadRequestException(message);
    }

    if (error instanceof Prisma.PrismaClientValidationError) {
      throw new BadRequestException(
        'Erro de validação: verifique os dados do pagamento (valores, datas, método)'
      );
    }

    throw error;
  }
}
