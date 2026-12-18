import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PayableInstallmentItemsRepository,
  TransactionManager,
  UpdatePayableInstallmentItemData,
} from '../../../infrastructure/database';
import { UpdateInstallmentItemDto } from '../dto/payable.dto';
import { MoneyUtils } from '../../../shared/utils/money.utils';
import { InstallmentItemHelpersService } from '../services/installment-item-helpers.service';
import { ListPayableInstallmentItemsUseCase } from './list-payable-installment-items.use-case';

@Injectable()
export class UpdatePayableInstallmentItemUseCase {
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
    organizationId: string | undefined,
    dto: UpdateInstallmentItemDto
  ) {
    const normalizedTagIds =
      dto.tagIds !== undefined
        ? this.helpers.normalizeTagIds(dto.tagIds)
        : undefined;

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

      if (normalizedTagIds !== undefined) {
        await this.helpers.ensureTagsBelongToOrganization(
          tx,
          resolvedOrganizationId,
          normalizedTagIds
        );
      }

      if (dto.categoryId) {
        await this.helpers.ensureCategoryBelongsToOrganization(
          tx,
          resolvedOrganizationId,
          dto.categoryId
        );
      }

      const isSplitGroup = this.helpers.isSplitGroup(existingItem);

      if (isSplitGroup) {
        const siblings =
          await this.payableInstallmentItemsRepository.findSiblingsBySplitGroup(
            existingItem.splitGroupId!,
            resolvedOrganizationId,
            tx
          );

        const updateData = this.buildUpdateData(dto);

        for (const sibling of siblings) {
          await this.payableInstallmentItemsRepository.update(
            sibling.id,
            updateData,
            tx
          );

          if (normalizedTagIds !== undefined) {
            await this.helpers.replaceItemTags(
              tx,
              sibling.id,
              normalizedTagIds
            );
          }
        }
      } else {
        if (dto.amount !== undefined) {
          const otherItemsTotal =
            await this.helpers.getItemsTotalExcludingCurrentItem(
              tx,
              installmentId,
              resolvedOrganizationId,
              itemId
            );

          const nextItemsTotal = this.helpers.roundMoney(
            otherItemsTotal + Number(dto.amount)
          );
          if (nextItemsTotal > Number(installment.amount)) {
            throw new BadRequestException(
              'A soma dos itens da parcela não pode ser maior que o valor da parcela'
            );
          }
        }

        const updateData = this.buildUpdateData(dto);

        await this.payableInstallmentItemsRepository.update(
          existingItem.id,
          updateData,
          tx
        );

        if (normalizedTagIds !== undefined) {
          await this.helpers.replaceItemTags(
            tx,
            existingItem.id,
            normalizedTagIds
          );
        }
      }
    });

    return this.listPayableInstallmentItemsUseCase.execute(
      payableId,
      installmentId,
      organizationId
    );
  }

  private buildUpdateData(
    dto: UpdateInstallmentItemDto
  ): UpdatePayableInstallmentItemData {
    const updateData: UpdatePayableInstallmentItemData = {};

    if (dto.description !== undefined) {
      const normalizedDescription = dto.description.trim();
      if (!normalizedDescription) {
        throw new BadRequestException('Descrição do item é obrigatória');
      }
      updateData.description = normalizedDescription;
    }

    if (dto.amount !== undefined) {
      updateData.amount = MoneyUtils.toDecimal(dto.amount);
    }

    if (dto.sortOrder !== undefined) {
      updateData.sortOrder = dto.sortOrder;
    }

    if (dto.categoryId !== undefined) {
      updateData.categoryId = dto.categoryId || null;
    }

    return updateData;
  }
}
