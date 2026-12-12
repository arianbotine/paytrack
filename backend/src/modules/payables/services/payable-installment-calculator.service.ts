import { Injectable } from '@nestjs/common';
import { Decimal } from '../../../infrastructure/database/prisma-client';
import { PayableInstallmentsRepository } from '../../../infrastructure/database';

@Injectable()
export class PayableInstallmentCalculator {
  constructor(
    private readonly payableInstallmentsRepository: PayableInstallmentsRepository
  ) {}

  calculateRemainingAmount(
    amount: Decimal | number,
    paidAmount: Decimal | number
  ): number {
    const amountDecimal = new Decimal(amount);
    const paidAmountDecimal = new Decimal(paidAmount);
    return amountDecimal.minus(paidAmountDecimal).toNumber();
  }

  async findNextUnpaidInstallments(
    payableIds: string[]
  ): Promise<Map<string, { dueDate: string; remainingAmount: number }>> {
    if (payableIds.length === 0) {
      return new Map();
    }

    const nextInstallments =
      await this.payableInstallmentsRepository.findUnpaidByPayableIds(
        payableIds
      );

    const result = new Map<
      string,
      { dueDate: string; remainingAmount: number }
    >();

    for (const installment of nextInstallments) {
      if (!result.has(installment.payableId)) {
        result.set(installment.payableId, {
          dueDate: installment.dueDate.toISOString().split('T')[0],
          remainingAmount: this.calculateRemainingAmount(
            installment.amount,
            installment.paidAmount
          ),
        });
      }
    }

    return result;
  }

  async findNextUnpaidInstallment(
    payableId: string
  ): Promise<{ dueDate: string; remainingAmount: number } | null> {
    const installment =
      await this.payableInstallmentsRepository.findFirstUnpaidByPayableId(
        payableId
      );

    if (!installment) {
      return null;
    }

    return {
      dueDate: installment.dueDate.toISOString().split('T')[0],
      remainingAmount: this.calculateRemainingAmount(
        installment.amount,
        installment.paidAmount
      ),
    };
  }
}
