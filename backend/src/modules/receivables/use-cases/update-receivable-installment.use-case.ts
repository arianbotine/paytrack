import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ReceivableInstallmentsRepository,
  ReceivablesRepository,
  TenantOwnershipValidator,
  TransactionManager,
  UpdateReceivableInstallmentData,
} from '../../../infrastructure/database';
import { MoneyUtils } from '../../../shared/utils/money.utils';
import { UpdateInstallmentDto } from '../dto/receivable.dto';
import { ReceivableStatus } from '../domain/receivable-status.enum';

@Injectable()
export class UpdateReceivableInstallmentUseCase {
  constructor(
    private readonly receivablesRepository: ReceivablesRepository,
    private readonly receivableInstallmentsRepository: ReceivableInstallmentsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly ownershipValidator: TenantOwnershipValidator
  ) {}

  async execute(
    receivableId: string,
    installmentId: string,
    organizationId: string,
    updateDto: UpdateInstallmentDto
  ) {
    const receivable =
      await this.receivablesRepository.findByIdWithInstallmentsAndAllocations(
        receivableId,
        organizationId
      );

    if (!receivable) {
      throw new NotFoundException('Conta a receber não encontrada');
    }

    const installmentToUpdate = receivable.installments.find(
      inst => inst.id === installmentId
    );

    if (!installmentToUpdate) {
      throw new NotFoundException('Parcela não encontrada');
    }

    const isEditingAmount =
      updateDto.amount !== undefined &&
      Number(updateDto.amount) !== Number(installmentToUpdate.amount);
    const isEditingDueDate =
      updateDto.dueDate !== undefined &&
      updateDto.dueDate !==
        installmentToUpdate.dueDate.toISOString().split('T')[0];

    const isEditingAmountOrDate = isEditingAmount || isEditingDueDate;
    const isEditingNotesOrTags =
      updateDto.notes !== undefined || updateDto.tagIds !== undefined;

    if (isEditingAmountOrDate) {
      if (installmentToUpdate.status !== ReceivableStatus.PENDING) {
        throw new BadRequestException(
          'Só é possível editar valor/data de parcelas pendentes'
        );
      }

      if (installmentToUpdate.allocations.length > 0) {
        throw new BadRequestException(
          'Não é possível editar valor/data de parcela com pagamentos registrados'
        );
      }
    } else if (!isEditingNotesOrTags) {
      throw new BadRequestException('Nenhum campo válido para atualização');
    }

    await this.transactionManager.run(async tx => {
      if (updateDto.tagIds !== undefined) {
        await this.ownershipValidator.ensureTagsBelongToOrg(
          organizationId,
          updateDto.tagIds,
          tx
        );
      }

      const updateData: UpdateReceivableInstallmentData = {};

      if (updateDto.amount !== undefined) {
        updateData.amount = MoneyUtils.toDecimal(updateDto.amount);
      }

      if (updateDto.dueDate && updateDto.dueDate.trim() !== '') {
        const dateValue = new Date(updateDto.dueDate + 'T12:00:00.000Z');
        if (Number.isNaN(dateValue.getTime())) {
          throw new BadRequestException('Data de vencimento inválida');
        }
        updateData.dueDate = dateValue;
      }

      if (updateDto.notes !== undefined) {
        updateData.notes = updateDto.notes.trim() || null;
      }

      await this.receivableInstallmentsRepository.update(
        installmentId,
        updateData,
        tx
      );

      if (updateDto.tagIds !== undefined) {
        await this.receivableInstallmentsRepository.replaceTags(
          installmentId,
          updateDto.tagIds,
          tx
        );
      }

      if (updateDto.dueDate) {
        const allInstallments =
          await this.receivableInstallmentsRepository.findByReceivableId(
            receivableId,
            { orderBy: 'dueDate' },
            tx
          );

        for (let i = 0; i < allInstallments.length; i++) {
          await this.receivableInstallmentsRepository.update(
            allInstallments[i].id,
            { installmentNumber: i + 1 },
            tx
          );
        }
      }

      if (updateDto.amount !== undefined) {
        const allInstallments =
          await this.receivableInstallmentsRepository.findByReceivableId(
            receivableId,
            undefined,
            tx
          );

        const newTotalAmount = allInstallments.reduce(
          (sum, inst) => sum + Number(inst.amount),
          0
        );

        await this.receivablesRepository.update(
          receivableId,
          { amount: MoneyUtils.toDecimal(newTotalAmount) },
          tx
        );
      }
    });

    return this.receivablesRepository.findByIdWithInstallmentTags(
      receivableId,
      organizationId
    );
  }
}
