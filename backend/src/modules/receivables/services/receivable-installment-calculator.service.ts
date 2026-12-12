import { Injectable } from '@nestjs/common';
import { Decimal } from '../../../infrastructure/database/prisma-client';
import { ReceivableInstallmentsRepository } from '../../../infrastructure/database';

@Injectable()
export class ReceivableInstallmentCalculator {
  constructor(
    private readonly receivableInstallmentsRepository: ReceivableInstallmentsRepository
  ) {}

  calculateRemainingAmount(
    amount: Decimal | number,
    receivedAmount: Decimal | number
  ): number {
    const amountDecimal = new Decimal(amount);
    const receivedAmountDecimal = new Decimal(receivedAmount);
    return amountDecimal.minus(receivedAmountDecimal).toNumber();
  }

  async findNextUnpaidInstallments(
    receivableIds: string[]
  ): Promise<Map<string, { dueDate: string; remainingAmount: number }>> {
    if (receivableIds.length === 0) {
      return new Map();
    }

    const nextInstallments =
      await this.receivableInstallmentsRepository.findUnpaidByReceivableIds(
        receivableIds
      );

    const result = new Map<
      string,
      { dueDate: string; remainingAmount: number }
    >();

    for (const installment of nextInstallments) {
      if (!result.has(installment.receivableId)) {
        result.set(installment.receivableId, {
          dueDate: installment.dueDate.toISOString().split('T')[0],
          remainingAmount: this.calculateRemainingAmount(
            installment.amount,
            installment.receivedAmount
          ),
        });
      }
    }

    return result;
  }

  async findNextUnpaidInstallment(
    receivableId: string
  ): Promise<{ dueDate: string; remainingAmount: number } | null> {
    const installment =
      await this.receivableInstallmentsRepository.findFirstUnpaidByReceivableId(
        receivableId
      );

    if (!installment) {
      return null;
    }

    return {
      dueDate: installment.dueDate.toISOString().split('T')[0],
      remainingAmount: this.calculateRemainingAmount(
        installment.amount,
        installment.receivedAmount
      ),
    };
  }
}
