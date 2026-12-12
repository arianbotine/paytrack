import { Injectable, NotFoundException } from '@nestjs/common';
import {
  PayableInstallmentItemsRepository,
  PayableInstallmentsRepository,
} from '../../../infrastructure/database';
import { InstallmentItemHelpersService } from '../services/installment-item-helpers.service';

@Injectable()
export class ListPayableInstallmentItemsUseCase {
  constructor(
    private readonly payableInstallmentsRepository: PayableInstallmentsRepository,
    private readonly payableInstallmentItemsRepository: PayableInstallmentItemsRepository,
    private readonly helpers: InstallmentItemHelpersService
  ) {}

  async execute(
    payableId: string,
    installmentId: string,
    organizationId?: string
  ) {
    const installment =
      await this.payableInstallmentsRepository.findByIdForPayable(
        installmentId,
        payableId,
        organizationId
      );

    if (!installment) {
      throw new NotFoundException('Parcela não encontrada');
    }

    const resolvedOrganizationId = installment.organizationId;

    const items =
      await this.payableInstallmentItemsRepository.findByInstallmentWithDetails(
        installmentId,
        resolvedOrganizationId
      );

    const normalizedItems = items.map(item => ({
      id: item.id,
      description: item.description,
      amount: Number(item.amount),
      sortOrder: item.sortOrder,
      splitIndex: item.splitIndex ?? null,
      splitTotal: item.splitTotal ?? null,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      category: item.category
        ? {
            id: item.category.id,
            name: item.category.name,
            color: item.category.color,
          }
        : null,
      tags: item.tags.map(itemTag => ({
        id: itemTag.tag.id,
        name: itemTag.tag.name,
        color: itemTag.tag.color,
      })),
    }));

    const installmentAmount = Number(installment.amount);
    const itemsTotal = normalizedItems.reduce(
      (sum, item) => sum + item.amount,
      0
    );

    return {
      data: normalizedItems,
      summary: {
        installmentAmount: this.helpers.roundMoney(installmentAmount),
        itemsTotal: this.helpers.roundMoney(itemsTotal),
        remainingAmountForItems: this.helpers.roundMoney(
          installmentAmount - itemsTotal
        ),
      },
    };
  }
}
