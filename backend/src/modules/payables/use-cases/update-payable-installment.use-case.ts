import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PayableInstallmentItemsRepository,
  PayableInstallmentsRepository,
  PayablesRepository,
  TenantOwnershipValidator,
  TransactionManager,
  UpdatePayableInstallmentData,
} from '../../../infrastructure/database';
import { MoneyUtils } from '../../../shared/utils/money.utils';
import { UpdateInstallmentDto } from '../dto/payable.dto';
import { PayableStatus } from '../domain/payable-status.enum';

@Injectable()
export class UpdatePayableInstallmentUseCase {
  constructor(
    private readonly payablesRepository: PayablesRepository,
    private readonly payableInstallmentsRepository: PayableInstallmentsRepository,
    private readonly payableInstallmentItemsRepository: PayableInstallmentItemsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly ownershipValidator: TenantOwnershipValidator
  ) {}

  async execute(
    payableId: string,
    installmentId: string,
    organizationId: string,
    updateDto: UpdateInstallmentDto
  ) {
    const payable =
      await this.payablesRepository.findByIdWithInstallmentsAndAllocations(
        payableId,
        organizationId
      );

    if (!payable) {
      throw new NotFoundException('Conta a pagar não encontrada');
    }

    const installmentToUpdate = payable.installments.find(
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

    if (isEditingAmountOrDate) {
      if (installmentToUpdate.status !== PayableStatus.PENDING) {
        throw new BadRequestException(
          'Só é possível editar valor e data de vencimento de parcelas pendentes'
        );
      }

      if (installmentToUpdate.allocations.length > 0) {
        throw new BadRequestException(
          'Não é possível editar valor e data de vencimento de parcela com pagamentos registrados'
        );
      }
    }

    await this.transactionManager.run(async tx => {
      if (updateDto.tagIds !== undefined) {
        await this.ownershipValidator.ensureTagsBelongToOrg(
          organizationId,
          updateDto.tagIds,
          tx
        );
      }

      const updateData: UpdatePayableInstallmentData = {};

      if (updateDto.amount !== undefined) {
        const itemsTotal =
          await this.payableInstallmentItemsRepository.sumAmountByInstallment(
            installmentId,
            organizationId,
            undefined,
            tx
          );

        if (itemsTotal > Number(updateDto.amount)) {
          throw new BadRequestException(
            'O valor da parcela não pode ser menor que a soma dos itens detalhados'
          );
        }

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

      await this.payableInstallmentsRepository.update(
        installmentId,
        updateData,
        tx
      );

      if (updateDto.tagIds !== undefined) {
        await this.payableInstallmentsRepository.replaceTags(
          installmentId,
          updateDto.tagIds,
          tx
        );
      }

      if (updateDto.dueDate) {
        const allInstallments =
          await this.payableInstallmentsRepository.findByPayableId(
            payableId,
            { orderBy: 'dueDate' },
            tx
          );

        for (let i = 0; i < allInstallments.length; i++) {
          await this.payableInstallmentsRepository.update(
            allInstallments[i].id,
            { installmentNumber: i + 1 },
            tx
          );
        }
      }

      if (updateDto.amount !== undefined) {
        const allInstallments =
          await this.payableInstallmentsRepository.findByPayableId(
            payableId,
            undefined,
            tx
          );

        const newTotalAmount = allInstallments.reduce(
          (sum, inst) => sum + Number(inst.amount),
          0
        );

        await this.payablesRepository.update(
          payableId,
          { amount: MoneyUtils.toDecimal(newTotalAmount) },
          tx
        );
      }
    });

    return this.payablesRepository.findByIdWithFullInstallmentDetails(
      payableId,
      organizationId
    );
  }
}
