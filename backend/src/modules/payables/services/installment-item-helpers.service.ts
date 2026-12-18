import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CategoriesRepository,
  PayableInstallmentItemsRepository,
  PayableInstallmentsRepository,
  TagsRepository,
  TransactionContext,
} from '../../../infrastructure/database';

@Injectable()
export class InstallmentItemHelpersService {
  constructor(
    private readonly payableInstallmentsRepository: PayableInstallmentsRepository,
    private readonly payableInstallmentItemsRepository: PayableInstallmentItemsRepository,
    private readonly tagsRepository: TagsRepository,
    private readonly categoriesRepository: CategoriesRepository
  ) {}

  normalizeTagIds(tagIds?: string[]): string[] {
    if (!tagIds || tagIds.length === 0) return [];
    return [...new Set(tagIds)];
  }

  roundMoney(value: number): number {
    return Math.round(value * 100) / 100;
  }

  isSplitGroup(item: {
    splitGroupId?: string | null;
    splitTotal?: number | null;
  }): boolean {
    return item.splitGroupId != null && (item.splitTotal ?? 1) > 1;
  }

  async ensureInstallmentExists(
    tx: TransactionContext | undefined,
    payableId: string,
    installmentId: string,
    organizationId?: string
  ) {
    const installment =
      await this.payableInstallmentsRepository.findByIdForPayable(
        installmentId,
        payableId,
        organizationId,
        tx
      );

    if (!installment) {
      throw new NotFoundException('Parcela não encontrada');
    }

    return installment;
  }

  async ensureTagsBelongToOrganization(
    tx: TransactionContext | undefined,
    organizationId: string,
    tagIds: string[]
  ): Promise<void> {
    if (tagIds.length === 0) return;

    const validTagsCount = await this.tagsRepository.countByIdsInOrganization(
      organizationId,
      tagIds,
      tx
    );

    if (validTagsCount !== tagIds.length) {
      throw new BadRequestException(
        'Uma ou mais tags informadas são inválidas para esta organização'
      );
    }
  }

  async ensureCategoryBelongsToOrganization(
    tx: TransactionContext | undefined,
    organizationId: string,
    categoryId: string | null | undefined
  ): Promise<void> {
    if (!categoryId) return;

    const category = await this.categoriesRepository.findById(
      categoryId,
      organizationId,
      tx
    );

    if (!category) {
      throw new BadRequestException(
        'Categoria não encontrada para esta organização'
      );
    }
  }

  async getItemsTotal(
    tx: TransactionContext | undefined,
    installmentId: string,
    organizationId: string
  ): Promise<number> {
    return this.payableInstallmentItemsRepository.sumAmountByInstallment(
      installmentId,
      organizationId,
      undefined,
      tx
    );
  }

  async getItemsTotalExcludingCurrentItem(
    tx: TransactionContext | undefined,
    installmentId: string,
    organizationId: string,
    itemId: string
  ): Promise<number> {
    return this.payableInstallmentItemsRepository.sumAmountByInstallment(
      installmentId,
      organizationId,
      itemId,
      tx
    );
  }

  async getNextSortOrder(
    tx: TransactionContext | undefined,
    installmentId: string,
    organizationId: string
  ): Promise<number> {
    const lastSortOrder =
      await this.payableInstallmentItemsRepository.findLastSortOrder(
        installmentId,
        organizationId,
        tx
      );

    return lastSortOrder + 1;
  }

  async replaceItemTags(
    tx: TransactionContext | undefined,
    itemId: string,
    tagIds: string[]
  ): Promise<void> {
    await this.payableInstallmentItemsRepository.replaceTags(
      itemId,
      tagIds,
      tx
    );
  }
}
