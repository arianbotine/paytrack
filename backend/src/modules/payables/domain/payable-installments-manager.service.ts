import { BadRequestException, Injectable } from '@nestjs/common';
import {
  PayableInstallmentsRepository,
  TransactionContext,
} from '../../../infrastructure/database';
import { InstallmentsCalculator } from './installments-calculator.service';

@Injectable()
export class PayableInstallmentsManager {
  constructor(
    private readonly installmentsRepository: PayableInstallmentsRepository,
    private readonly calculator: InstallmentsCalculator
  ) {}

  async recalculateInstallments(
    payableId: string,
    organizationId: string,
    newAmount: number,
    installmentCount: number,
    existingDueDates: string[],
    tx?: TransactionContext
  ): Promise<void> {
    await this.installmentsRepository.deleteByPayableId(payableId, tx);

    const newInstallments = this.calculator.generateInstallments(
      newAmount,
      installmentCount,
      existingDueDates,
      payableId,
      organizationId,
      'payable'
    );

    await this.installmentsRepository.createMany(newInstallments, tx);
  }

  async validateInstallmentOwnership(
    installmentId: string,
    organizationId: string,
    tx?: TransactionContext
  ): Promise<boolean> {
    const installment =
      await this.installmentsRepository.findByIdWithPayableOwnership(
        installmentId,
        tx
      );

    if (!installment?.payable) {
      throw new BadRequestException('Parcela não encontrada');
    }

    if (installment.payable.organizationId !== organizationId) {
      throw new BadRequestException('Parcela não pertence a esta organização');
    }

    return true;
  }
}
