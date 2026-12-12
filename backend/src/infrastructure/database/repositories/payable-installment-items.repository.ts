import { Injectable } from '@nestjs/common';
import { PayableInstallmentItem, Prisma } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';

export type PayableInstallmentItemWithDetails =
  Prisma.PayableInstallmentItemGetPayload<{
    include: {
      category: {
        select: {
          id: true;
          name: true;
          color: true;
        };
      };
      tags: {
        include: {
          tag: {
            select: {
              id: true;
              name: true;
              color: true;
            };
          };
        };
      };
    };
  }>;

export type PayableInstallmentItemMetadata = {
  id: string;
  amount: Prisma.Decimal;
  splitGroupId: string | null;
  splitTotal: number | null;
};

export interface CreatePayableInstallmentItemData {
  organizationId: string;
  payableInstallmentId: string;
  description: string;
  amount: Prisma.Decimal;
  sortOrder: number;
  categoryId?: string | null;
  splitIndex?: number | null;
  splitTotal?: number | null;
  splitGroupId?: string | null;
}

export interface UpdatePayableInstallmentItemData {
  description?: string;
  amount?: Prisma.Decimal;
  sortOrder?: number;
  categoryId?: string | null;
}

@Injectable()
export class PayableInstallmentItemsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByInstallmentWithDetails(
    installmentId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PayableInstallmentItemWithDetails[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallmentItem.findMany({
      where: {
        payableInstallmentId: installmentId,
        organizationId,
      },
      include: {
        category: {
          select: {
            id: true,
            name: true,
            color: true,
          },
        },
        tags: {
          include: {
            tag: {
              select: {
                id: true,
                name: true,
                color: true,
              },
            },
          },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async findByIdInInstallment(
    itemId: string,
    installmentId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<PayableInstallmentItemMetadata | null> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallmentItem.findFirst({
      where: {
        id: itemId,
        payableInstallmentId: installmentId,
        organizationId,
      },
      select: {
        id: true,
        amount: true,
        splitGroupId: true,
        splitTotal: true,
      },
    });
  }

  async findSiblingsBySplitGroup(
    splitGroupId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<Array<{ id: string }>> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallmentItem.findMany({
      where: {
        splitGroupId,
        organizationId,
      },
      select: { id: true },
    });
  }

  async sumAmountByInstallment(
    installmentId: string,
    organizationId: string,
    excludeItemId?: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    const aggregate = await db.payableInstallmentItem.aggregate({
      where: {
        payableInstallmentId: installmentId,
        organizationId,
        ...(excludeItemId ? { id: { not: excludeItemId } } : {}),
      },
      _sum: { amount: true },
    });

    return Number(aggregate._sum.amount || 0);
  }

  async findLastSortOrder(
    installmentId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    const lastItem = await db.payableInstallmentItem.findFirst({
      where: {
        payableInstallmentId: installmentId,
        organizationId,
      },
      orderBy: [{ sortOrder: 'desc' }, { createdAt: 'desc' }],
      select: { sortOrder: true },
    });

    return lastItem?.sortOrder ?? 0;
  }

  async create(
    data: CreatePayableInstallmentItemData,
    tx?: TransactionContext
  ): Promise<PayableInstallmentItem> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallmentItem.create({
      data: {
        organizationId: data.organizationId,
        payableInstallmentId: data.payableInstallmentId,
        description: data.description,
        amount: data.amount,
        sortOrder: data.sortOrder,
        ...(data.categoryId != null && { categoryId: data.categoryId }),
        ...(data.splitIndex != null && { splitIndex: data.splitIndex }),
        ...(data.splitTotal != null && { splitTotal: data.splitTotal }),
        ...(data.splitGroupId != null && { splitGroupId: data.splitGroupId }),
      },
    });
  }

  async update(
    id: string,
    data: UpdatePayableInstallmentItemData,
    tx?: TransactionContext
  ): Promise<PayableInstallmentItem> {
    const db = resolveDbClient(this.prisma, tx);
    const updatePayload: Prisma.PayableInstallmentItemUpdateInput = {};

    if (data.description !== undefined) {
      updatePayload.description = data.description;
    }

    if (data.amount !== undefined) {
      updatePayload.amount = data.amount;
    }

    if (data.sortOrder !== undefined) {
      updatePayload.sortOrder = data.sortOrder;
    }

    if (data.categoryId !== undefined) {
      updatePayload.category = data.categoryId
        ? { connect: { id: data.categoryId } }
        : { disconnect: true };
    }

    return db.payableInstallmentItem.update({
      where: { id },
      data: updatePayload,
    });
  }

  async delete(
    id: string,
    tx?: TransactionContext
  ): Promise<PayableInstallmentItem> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallmentItem.delete({ where: { id } });
  }

  async deleteBySplitGroup(
    splitGroupId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<Prisma.BatchPayload> {
    const db = resolveDbClient(this.prisma, tx);
    return db.payableInstallmentItem.deleteMany({
      where: {
        splitGroupId,
        organizationId,
      },
    });
  }

  async attachTags(
    itemId: string,
    tagIds: string[],
    tx?: TransactionContext
  ): Promise<void> {
    if (tagIds.length === 0) {
      return;
    }

    const db = resolveDbClient(this.prisma, tx);
    await db.payableInstallmentItemTag.createMany({
      data: tagIds.map(tagId => ({
        payableInstallmentItemId: itemId,
        tagId,
      })),
    });
  }

  async replaceTags(
    itemId: string,
    tagIds: string[],
    tx?: TransactionContext
  ): Promise<void> {
    const db = resolveDbClient(this.prisma, tx);
    await db.payableInstallmentItemTag.deleteMany({
      where: { payableInstallmentItemId: itemId },
    });

    if (tagIds.length > 0) {
      await db.payableInstallmentItemTag.createMany({
        data: tagIds.map(tagId => ({
          payableInstallmentItemId: itemId,
          tagId,
        })),
      });
    }
  }
}
