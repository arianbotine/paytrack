import { Injectable, NotFoundException } from '@nestjs/common';
import {
  PayableInstallmentItemsRepository,
  TransactionManager,
} from '../../../infrastructure/database';
import { InstallmentItemHelpersService } from '../services/installment-item-helpers.service';
import { ListPayableInstallmentItemsUseCase } from './list-payable-installment-items.use-case';

@Injectable()
export class DeletePayableInstallmentItemUseCase {
  constructor(
    private readonly payableInstallmentItemsRepository: PayableInstallmentItemsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly helpers: InstallmentItemHelpersService,
    private readonly listPayableInstallmentItemsUseCase: ListPayableInstallmentItemsUseCase
  ) {}

  async execute(
    payableId: string,
    installmentId: string,
    itemId: string,
    organizationId: string | undefined
  ) {
    await this.transactionManager.run(async tx => {
      const installment = await this.helpers.ensureInstallmentExists(
        tx,
        payableId,
        installmentId,
        organizationId
      );

      const resolvedOrganizationId = installment.organizationId;

      const existingItem =
        await this.payableInstallmentItemsRepository.findByIdInInstallment(
          itemId,
          installmentId,
          resolvedOrganizationId,
          tx
        );

      if (!existingItem) {
        throw new NotFoundException('Item da parcela não encontrado');
      }

      const isSplitGroup = this.helpers.isSplitGroup(existingItem);

      if (isSplitGroup) {
        await this.payableInstallmentItemsRepository.deleteBySplitGroup(
          existingItem.splitGroupId!,
          resolvedOrganizationId,
          tx
        );
      } else {
        await this.payableInstallmentItemsRepository.delete(
          existingItem.id,
          tx
        );
      }
    });

    return this.listPayableInstallmentItemsUseCase.execute(
      payableId,
      installmentId,
      organizationId
    );
  }
}
