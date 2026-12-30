import { BadRequestException, Injectable } from '@nestjs/common';
import {
  CategoriesRepository,
  CustomersRepository,
  TagsRepository,
  VendorsRepository,
} from './repositories';
import { TransactionContext } from './types';

/**
 * Valida dentro da transação que entidades relacionadas (fornecedores, clientes,
 * categorias e tags) pertencem à organização autenticada, prevenindo IDOR cross-tenant.
 */
@Injectable()
export class TenantOwnershipValidator {
  constructor(
    private readonly vendorsRepository: VendorsRepository,
    private readonly customersRepository: CustomersRepository,
    private readonly categoriesRepository: CategoriesRepository,
    private readonly tagsRepository: TagsRepository
  ) {}

  async ensureVendorBelongsToOrg(
    organizationId: string,
    vendorId: string,
    tx?: TransactionContext
  ): Promise<void> {
    const vendor = await this.vendorsRepository.findById(
      vendorId,
      organizationId,
      tx
    );
    if (!vendor) {
      throw new BadRequestException(
        'Credor não encontrado para esta organização'
      );
    }
  }

  async ensureCustomerBelongsToOrg(
    organizationId: string,
    customerId: string,
    tx?: TransactionContext
  ): Promise<void> {
    const customer = await this.customersRepository.findById(
      customerId,
      organizationId,
      tx
    );
    if (!customer) {
      throw new BadRequestException(
        'Devedor não encontrado para esta organização'
      );
    }
  }

  async ensureCustomersBelongToOrg(
    organizationId: string,
    customerIds: string[],
    tx?: TransactionContext
  ): Promise<void> {
    const uniqueCustomerIds = [...new Set(customerIds.filter(Boolean))];
    if (uniqueCustomerIds.length === 0) {
      return;
    }

    if (uniqueCustomerIds.length === 1) {
      await this.ensureCustomerBelongsToOrg(
        organizationId,
        uniqueCustomerIds[0],
        tx
      );
      return;
    }

    const validCount = await this.customersRepository.countByIdsInOrganization(
      organizationId,
      uniqueCustomerIds,
      tx
    );

    if (validCount !== uniqueCustomerIds.length) {
      throw new BadRequestException(
        'Um ou mais clientes informados não pertencem a esta organização'
      );
    }
  }

  async ensureCategoryBelongsToOrg(
    organizationId: string,
    categoryId: string | null | undefined,
    tx?: TransactionContext
  ): Promise<void> {
    if (!categoryId) {
      return;
    }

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

  async ensureTagsBelongToOrg(
    organizationId: string,
    tagIds: string[] | undefined,
    tx?: TransactionContext
  ): Promise<void> {
    if (!tagIds || tagIds.length === 0) {
      return;
    }

    const uniqueTagIds = [...new Set(tagIds)];
    const validTagsCount = await this.tagsRepository.countByIdsInOrganization(
      organizationId,
      uniqueTagIds,
      tx
    );

    if (validTagsCount !== uniqueTagIds.length) {
      throw new BadRequestException(
        'Uma ou mais tags informadas são inválidas para esta organização'
      );
    }
  }
}
