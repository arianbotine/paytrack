import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ReceivableInstallmentsRepository,
  ReceivablesRepository,
  TransactionManager,
} from '../../../infrastructure/database';
import { MoneyUtils } from '../../../shared/utils/money.utils';
import { ReceivableStatus } from '../domain/receivable-status.enum';

@Injectable()
export class DeleteReceivableInstallmentUseCase {
  constructor(
    private readonly receivablesRepository: ReceivablesRepository,
    private readonly receivableInstallmentsRepository: ReceivableInstallmentsRepository,
    private readonly transactionManager: TransactionManager
  ) {}

  async execute(
    receivableId: string,
    installmentId: string,
    organizationId: string
  ) {
    const receivable =
      await this.receivablesRepository.findByIdWithInstallmentsAndAllocations(
        receivableId,
        organizationId
      );

    if (!receivable) {
      throw new NotFoundException('Conta a receber não encontrada');
    }

    if (receivable.installments.length === 1) {
      throw new BadRequestException(
        'Não é possível excluir a única parcela da conta. Exclua a conta inteira.'
      );
    }

    const installmentToDelete = receivable.installments.find(
      i => i.id === installmentId
    );

    if (!installmentToDelete) {
      throw new NotFoundException('Parcela não encontrada');
    }

    if (installmentToDelete.status !== ReceivableStatus.PENDING) {
      throw new BadRequestException('Só é possível excluir parcelas pendentes');
    }

    if (installmentToDelete.allocations.length > 0) {
      throw new BadRequestException(
        'Não é possível excluir parcela com pagamentos registrados'
      );
    }

    await this.transactionManager.run(async tx => {
      await this.receivableInstallmentsRepository.delete(installmentId, tx);

      const remainingInstallments =
        await this.receivableInstallmentsRepository.findByReceivableIdWithAllocations(
          receivableId,
          tx
        );

      for (let i = 0; i < remainingInstallments.length; i++) {
        await this.receivableInstallmentsRepository.update(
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

      const totalPaid = remainingInstallments.reduce((sum, inst) => {
        const installmentPaid = inst.allocations.reduce(
          (allocSum, alloc) => allocSum + Number(alloc.amount),
          0
        );
        return sum + installmentPaid;
      }, 0);

      let newStatus: ReceivableStatus;
      if (totalPaid >= newTotalAmount - 0.01) {
        newStatus = ReceivableStatus.PAID;
      } else if (totalPaid > 0) {
        newStatus = ReceivableStatus.PARTIAL;
      } else {
        newStatus = ReceivableStatus.PENDING;
      }

      await this.receivablesRepository.update(
        receivableId,
        {
          totalInstallments: remainingInstallments.length,
          amount: MoneyUtils.toDecimal(newTotalAmount),
          status: newStatus,
        },
        tx
      );
    });

    return this.receivablesRepository.findByIdWithRelations(
      receivableId,
      organizationId
    );
  }
}
