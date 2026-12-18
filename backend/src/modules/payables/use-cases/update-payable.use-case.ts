import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountStatus } from '../../../infrastructure/database/prisma-client';
import {
  PayablesRepository,
  TenantOwnershipValidator,
  TransactionManager,
} from '../../../infrastructure/database';
import { PayableInstallmentsManager } from '../domain';
import { UpdatePayableDto } from '../dto/payable.dto';
import { MoneyUtils } from '../../../shared/utils/money.utils';

@Injectable()
export class UpdatePayableUseCase {
  constructor(
    private readonly payablesRepository: PayablesRepository,
    private readonly transactionManager: TransactionManager,
    private readonly installmentsManager: PayableInstallmentsManager,
    private readonly ownershipValidator: TenantOwnershipValidator
  ) {}

  async execute(id: string, organizationId: string, dto: UpdatePayableDto) {
    const existingPayable =
      await this.payablesRepository.findByIdWithInstallments(
        id,
        organizationId
      );

    if (!existingPayable) {
      throw new NotFoundException('Conta a pagar não encontrada');
    }

    const { tagIds, ...updateData } = dto;

    const currentAmount = Number(existingPayable.amount);
    const newAmount = updateData.amount
      ? Number(updateData.amount)
      : currentAmount;
    const amountChanged =
      updateData.amount !== undefined &&
      Math.abs(currentAmount - newAmount) > 0.001;

    if (amountChanged) {
      const hasPayments = existingPayable.installments.some(
        inst =>
          inst.status === AccountStatus.PAID ||
          inst.status === AccountStatus.PARTIAL
      );

      if (hasPayments) {
        throw new BadRequestException(
          'Não é possível alterar o valor de uma conta que já possui pagamentos'
        );
      }
    }

    const installments = existingPayable.installments;
    const shouldRecalculateInstallments =
      amountChanged && installments.length > 0;

    await this.transactionManager.run(async tx => {
      if (updateData.vendorId) {
        await this.ownershipValidator.ensureVendorBelongsToOrg(
          organizationId,
          updateData.vendorId,
          tx
        );
      }
      if (updateData.categoryId) {
        await this.ownershipValidator.ensureCategoryBelongsToOrg(
          organizationId,
          updateData.categoryId,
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

      const updated = await this.payablesRepository.update(
        id,
        {
          ...(updateData.vendorId && { vendorId: updateData.vendorId }),
          ...(updateData.categoryId !== undefined && {
            categoryId: updateData.categoryId || null,
          }),
          ...(updateData.amount && {
            amount: MoneyUtils.toDecimal(updateData.amount),
          }),
          ...(updateData.notes !== undefined && { notes: updateData.notes }),
        },
        tx
      );

      if (shouldRecalculateInstallments && updateData.amount !== undefined) {
        const dueDates = installments.map(inst => inst.dueDate.toISOString());
        await this.installmentsManager.recalculateInstallments(
          id,
          organizationId,
          updateData.amount,
          installments.length,
          dueDates,
          tx
        );
      }

      if (tagIds !== undefined) {
        await this.payablesRepository.replaceTags(id, tagIds, tx);
      }

      return updated;
    });

    return this.payablesRepository.findByIdWithRelations(id, organizationId);
  }
}
