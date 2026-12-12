import { Injectable } from '@nestjs/common';
import { ReceivableInstallment } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import {
  ReceivableInstallmentsRepository,
  TransactionContext,
} from '../../../infrastructure/database';
import { ReceivableStatus } from './receivable-status.enum';

type InstallmentWithStatus = Pick<
  ReceivableInstallment,
  'status' | 'amount' | 'receivedAmount' | 'id' | 'dueDate'
>;

@Injectable()
export class ReceivableInstallmentsManager {
  constructor(
    private readonly installmentsRepository: ReceivableInstallmentsRepository
  ) {}

  calculateAccountStatus(
    installments: InstallmentWithStatus[]
  ): ReceivableStatus {
    const allPaid = installments.every(
      inst => inst.status === ReceivableStatus.PAID
    );
    const anyPaid = installments.some(
      inst =>
        inst.status === ReceivableStatus.PAID ||
        inst.status === ReceivableStatus.PARTIAL
    );

    if (allPaid) {
      return ReceivableStatus.PAID;
    } else if (anyPaid) {
      return ReceivableStatus.PARTIAL;
    } else {
      return ReceivableStatus.PENDING;
    }
  }

  async renumberInstallments(
    installments: Pick<ReceivableInstallment, 'id'>[],
    tx?: TransactionContext
  ): Promise<void> {
    const newTotalInstallments = installments.length;

    await Promise.all(
      installments.map((inst, index) =>
        this.installmentsRepository.update(
          inst.id,
          {
            installmentNumber: index + 1,
            totalInstallments: newTotalInstallments,
          },
          tx
        )
      )
    );
  }

  calculateTotals(
    installments: Pick<ReceivableInstallment, 'amount' | 'receivedAmount'>[]
  ): {
    totalAmount: Decimal;
    totalReceived: Decimal;
  } {
    const totalAmount = installments.reduce(
      (sum, inst) => sum.plus(inst.amount),
      new Decimal(0)
    );
    const totalReceived = installments.reduce(
      (sum, inst) => sum.plus(inst.receivedAmount),
      new Decimal(0)
    );

    return { totalAmount, totalReceived };
  }
}
