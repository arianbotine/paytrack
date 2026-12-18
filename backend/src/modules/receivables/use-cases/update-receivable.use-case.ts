import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CreateReceivableInstallmentData,
  ReceivableInstallmentsRepository,
  ReceivablesRepository,
  TenantOwnershipValidator,
  TransactionManager,
} from '../../../infrastructure/database';
import { UpdateReceivableDto } from '../dto/receivable.dto';
import { MoneyUtils } from '../../../shared/utils/money.utils';
import { generateInstallments } from '../../../shared/utils/account.utils';

@Injectable()
export class UpdateReceivableUseCase {
  constructor(
    private readonly receivablesRepository: ReceivablesRepository,
    private readonly receivableInstallmentsRepository: ReceivableInstallmentsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly ownershipValidator: TenantOwnershipValidator
  ) {}

  async execute(id: string, organizationId: string, dto: UpdateReceivableDto) {
    const { tagIds, ...data } = dto;

    const receivable =
      await this.receivablesRepository.findByIdWithInstallmentsAndAllocations(
        id,
        organizationId
      );

    if (!receivable) {
      throw new NotFoundException('Conta a receber não encontrada');
    }

    const { customerId, categoryId, ...updateData } = data;

    const hasAnyPayment = receivable.installments.some(
      inst => inst.allocations && inst.allocations.length > 0
    );

    const currentAmount = Number(receivable.amount);
    const newAmount = data.amount ? Number(data.amount) : currentAmount;
    const amountChanged =
      data.amount !== undefined && Math.abs(currentAmount - newAmount) > 0.001;

    if (amountChanged && hasAnyPayment) {
      throw new BadRequestException(
        'Não é possível alterar o valor de uma conta que já possui recebimentos registrados. Cancele os recebimentos para editar o valor.'
      );
    }

    const shouldRecalculateInstallments =
      amountChanged && !hasAnyPayment && receivable.installments.length > 0;

    const updated = await this.transactionManager.run(async tx => {
      if (customerId) {
        await this.ownershipValidator.ensureCustomerBelongsToOrg(
          organizationId,
          customerId,
          tx
        );
      }
      if (categoryId) {
        await this.ownershipValidator.ensureCategoryBelongsToOrg(
          organizationId,
          categoryId,
          tx
        );
      }
      if (tagIds !== undefined) {
        await this.ownershipValidator.ensureTagsBelongToOrg(
          organizationId,
          tagIds,
          tx
        );
      }

      if (shouldRecalculateInstallments) {
        const existingDueDates = receivable.installments.map(inst => {
          const date = new Date(inst.dueDate);
          return date.toISOString().split('T')[0];
        });

        await this.receivableInstallmentsRepository.deleteByReceivableId(
          id,
          tx
        );

        const newInstallments = generateInstallments(
          newAmount,
          receivable.installments.length,
          existingDueDates,
          id,
          organizationId,
          'receivable'
        ) as CreateReceivableInstallmentData[];

        await this.receivableInstallmentsRepository.createMany(
          newInstallments,
          tx
        );
      }

      return this.receivablesRepository.updateWithRelations(
        id,
        {
          ...(customerId && { customerId }),
          ...(categoryId !== undefined && { categoryId }),
          ...(updateData.amount !== undefined && {
            amount: MoneyUtils.toDecimal(updateData.amount),
          }),
          ...(updateData.notes !== undefined && { notes: updateData.notes }),
        },
        tagIds,
        tx
      );
    });

    return MoneyUtils.transformMoneyFields(updated, [
      'amount',
      'receivedAmount',
    ]);
  }
}
