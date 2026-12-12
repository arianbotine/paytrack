import { Injectable } from '@nestjs/common';
import { PaymentAllocation } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';

@Injectable()
export class PaymentAllocationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async countByPaymentId(
    paymentId: string,
    tx?: TransactionContext
  ): Promise<number> {
    const db = resolveDbClient(this.prisma, tx);
    return db.paymentAllocation.count({ where: { paymentId } });
  }

  async findByPaymentId(
    paymentId: string,
    tx?: TransactionContext
  ): Promise<PaymentAllocation[]> {
    const db = resolveDbClient(this.prisma, tx);
    return db.paymentAllocation.findMany({ where: { paymentId } });
  }
}
