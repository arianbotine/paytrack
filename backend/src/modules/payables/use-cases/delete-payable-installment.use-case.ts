import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PayableInstallmentsRepository,
  PayablesRepository,
  TransactionManager,
} from '../../../infrastructure/database';
import { MoneyUtils } from '../../../shared/utils/money.utils';
import { InstallmentsCalculator } from '../domain';
import { PayableStatus } from '../domain/payable-status.enum';

@Injectable()
export class DeletePayableInstallmentUseCase {
  constructor(
    private readonly payablesRepository: PayablesRepository,
    private readonly payableInstallmentsRepository: PayableInstallmentsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly calculator: InstallmentsCalculator
  ) {}

  async execute(
    payableId: string,
    installmentId: string,
    organizationId: string
  ) {
    const payable =
      await this.payablesRepository.findByIdWithInstallmentsAndAllocations(
        payableId,
        organizationId
      );

    if (!payable) {
      throw new NotFoundException('Conta a pagar não encontrada');
    }

    if (payable.installments.length === 1) {
      throw new BadRequestException(
        'Não é possível excluir a única parcela da conta. Exclua a conta inteira.'
      );
    }

    const installmentToDelete = payable.installments.find(
      i => i.id === installmentId
    );

    if (!installmentToDelete) {
      throw new NotFoundException('Parcela não encontrada');
    }

    if (installmentToDelete.status !== PayableStatus.PENDING) {
      throw new BadRequestException('Só é possível excluir parcelas pendentes');
    }

    if (installmentToDelete.allocations.length > 0) {
      throw new BadRequestException(
        'Não é possível excluir parcela com pagamentos registrados'
      );
    }

    await this.transactionManager.run(async tx => {
      await this.payableInstallmentsRepository.delete(installmentId, tx);

      const remainingInstallments =
        await this.payableInstallmentsRepository.findByPayableId(
          payableId,
          { orderBy: 'installmentNumber' },
          tx
        );

      for (let i = 0; i < remainingInstallments.length; i++) {
        await this.payableInstallmentsRepository.update(
          remainingInstallments[i].id,
          {
            installmentNumber: i + 1,
            totalInstallments: remainingInstallments.length,
          },
          tx
        );
      }

      const newTotalAmount = remainingInstallments.reduce(
        (sum, inst) => sum + Number(inst.amount),
        0
      );

      const totalPaid = remainingInstallments.reduce(
        (sum, inst) => sum + Number(inst.paidAmount),
        0
      );
      const newStatus = this.calculator.calculateStatus(
        newTotalAmount,
        totalPaid
      );

      await this.payablesRepository.update(
        payableId,
        {
          totalInstallments: remainingInstallments.length,
          amount: MoneyUtils.toDecimal(newTotalAmount),
          status: newStatus,
        },
        tx
      );
    });

    return this.payablesRepository.findByIdWithRelations(
      payableId,
      organizationId
    );
  }
}
