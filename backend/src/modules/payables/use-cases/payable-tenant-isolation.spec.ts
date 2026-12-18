import { BadRequestException } from '@nestjs/common';
import {
  CategoriesRepository,
  CustomersRepository,
  PayableInstallmentItemsRepository,
  PayableInstallmentsRepository,
  PayablesRepository,
  TagsRepository,
  TenantOwnershipValidator,
  TransactionManager,
  VendorsRepository,
} from '../../../infrastructure/database';
import { InstallmentsCalculator } from '../domain';
import { PayableInstallmentsManager } from '../domain/payable-installments.manager';
import { CreatePaymentUseCase } from '../../payments/use-cases/create-payment.use-case';
import { InstallmentItemHelpersService } from '../services/installment-item-helpers.service';
import { CreatePayableUseCase } from './create-payable.use-case';
import { UpdatePayableUseCase } from './update-payable.use-case';
import { UpdatePayableInstallmentUseCase } from './update-payable-installment.use-case';
import { CreatePayableInstallmentItemUseCase } from './create-payable-installment-item.use-case';
import { UpdatePayableInstallmentItemUseCase } from './update-payable-installment-item.use-case';
import { ListPayableInstallmentItemsUseCase } from './list-payable-installment-items.use-case';
import { PayableStatus } from '../domain/payable-status.enum';

describe('Payables multi-tenant FK ownership validation', () => {
  const tx = { __tx: true };
  let transactionManager: { run: ReturnType<typeof vi.fn> };
  let vendorsRepository: { findById: ReturnType<typeof vi.fn> };
  let customersRepository: { findById: ReturnType<typeof vi.fn> };
  let categoriesRepository: { findById: ReturnType<typeof vi.fn> };
  let tagsRepository: { countByIdsInOrganization: ReturnType<typeof vi.fn> };
  let ownershipValidator: TenantOwnershipValidator;

  beforeEach(() => {
    transactionManager = {
      run: vi.fn(async (cb: (t: unknown) => Promise<unknown>) => cb(tx)),
    };
    vendorsRepository = { findById: vi.fn() };
    customersRepository = { findById: vi.fn() };
    categoriesRepository = { findById: vi.fn() };
    tagsRepository = { countByIdsInOrganization: vi.fn() };

    ownershipValidator = new TenantOwnershipValidator(
      vendorsRepository as unknown as VendorsRepository,
      customersRepository as unknown as CustomersRepository,
      categoriesRepository as unknown as CategoriesRepository,
      tagsRepository as unknown as TagsRepository
    );
  });

  describe('CreatePayableUseCase', () => {
    let payablesRepository: {
      create: ReturnType<typeof vi.fn>;
      attachTags: ReturnType<typeof vi.fn>;
    };
    let installmentsRepository: { createMany: ReturnType<typeof vi.fn> };
    let useCase: CreatePayableUseCase;

    beforeEach(() => {
      payablesRepository = { create: vi.fn(), attachTags: vi.fn() };
      installmentsRepository = { createMany: vi.fn() };
      useCase = new CreatePayableUseCase(
        payablesRepository as unknown as PayablesRepository,
        installmentsRepository as unknown as PayableInstallmentsRepository,
        transactionManager as unknown as TransactionManager,
        {
          generateInstallments: vi.fn().mockReturnValue([]),
        } as unknown as InstallmentsCalculator,
        {} as unknown as CreatePaymentUseCase,
        ownershipValidator
      );
    });

    it('rejects vendorId belonging to another organization', async () => {
      vendorsRepository.findById.mockResolvedValue(null);

      await expect(
        useCase.execute('org-a', {
          vendorId: 'vendor-from-org-b',
          amount: 100,
          installmentCount: 1,
          dueDates: ['2026-12-20'],
        })
      ).rejects.toThrow(BadRequestException);

      expect(vendorsRepository.findById).toHaveBeenCalledWith(
        'vendor-from-org-b',
        'org-a',
        tx
      );
      expect(payablesRepository.create).not.toHaveBeenCalled();
    });

    it('rejects categoryId belonging to another organization', async () => {
      vendorsRepository.findById.mockResolvedValue({ id: 'vendor-a' });
      categoriesRepository.findById.mockResolvedValue(null);

      await expect(
        useCase.execute('org-a', {
          vendorId: 'vendor-a',
          categoryId: 'cat-from-org-b',
          amount: 100,
          installmentCount: 1,
          dueDates: ['2026-12-20'],
        })
      ).rejects.toThrow(BadRequestException);

      expect(payablesRepository.create).not.toHaveBeenCalled();
    });

    it('rejects tagIds belonging to another organization', async () => {
      vendorsRepository.findById.mockResolvedValue({ id: 'vendor-a' });
      tagsRepository.countByIdsInOrganization.mockResolvedValue(0);

      await expect(
        useCase.execute('org-a', {
          vendorId: 'vendor-a',
          tagIds: ['tag-from-org-b'],
          amount: 100,
          installmentCount: 1,
          dueDates: ['2026-12-20'],
        })
      ).rejects.toThrow(BadRequestException);

      expect(payablesRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('UpdatePayableUseCase', () => {
    it('rejects cross-tenant vendorId/categoryId/tagIds on update', async () => {
      const payablesRepository = {
        findByIdWithInstallments: vi.fn().mockResolvedValue({
          id: 'payable-1',
          amount: 100,
          installments: [],
        }),
        update: vi.fn(),
        replaceTags: vi.fn(),
        findByIdWithRelations: vi.fn(),
      };
      const useCase = new UpdatePayableUseCase(
        payablesRepository as unknown as PayablesRepository,
        transactionManager as unknown as TransactionManager,
        {} as unknown as PayableInstallmentsManager,
        ownershipValidator
      );

      vendorsRepository.findById.mockResolvedValue(null);
      await expect(
        useCase.execute('payable-1', 'org-a', { vendorId: 'vendor-org-b' })
      ).rejects.toThrow(BadRequestException);
      expect(payablesRepository.update).not.toHaveBeenCalled();

      categoriesRepository.findById.mockResolvedValue(null);
      await expect(
        useCase.execute('payable-1', 'org-a', { categoryId: 'cat-org-b' })
      ).rejects.toThrow(BadRequestException);
      expect(payablesRepository.update).not.toHaveBeenCalled();

      tagsRepository.countByIdsInOrganization.mockResolvedValue(0);
      await expect(
        useCase.execute('payable-1', 'org-a', { tagIds: ['tag-org-b'] })
      ).rejects.toThrow(BadRequestException);
      expect(payablesRepository.update).not.toHaveBeenCalled();
    });
  });

  describe('UpdatePayableInstallmentUseCase', () => {
    it('rejects cross-tenant tagIds on installment update', async () => {
      const payablesRepository = {
        findByIdWithInstallmentsAndAllocations: vi.fn().mockResolvedValue({
          id: 'payable-1',
          installments: [
            {
              id: 'inst-1',
              amount: 100,
              dueDate: new Date('2026-12-20T12:00:00.000Z'),
              status: PayableStatus.PENDING,
              allocations: [],
            },
          ],
        }),
      };
      const installmentsRepository = {
        update: vi.fn(),
        replaceTags: vi.fn(),
      };
      const useCase = new UpdatePayableInstallmentUseCase(
        payablesRepository as unknown as PayablesRepository,
        installmentsRepository as unknown as PayableInstallmentsRepository,
        {} as unknown as PayableInstallmentItemsRepository,
        transactionManager as unknown as TransactionManager,
        ownershipValidator
      );

      tagsRepository.countByIdsInOrganization.mockResolvedValue(0);

      await expect(
        useCase.execute('payable-1', 'inst-1', 'org-a', {
          tagIds: ['tag-org-b'],
        })
      ).rejects.toThrow(BadRequestException);
      expect(installmentsRepository.update).not.toHaveBeenCalled();
      expect(installmentsRepository.replaceTags).not.toHaveBeenCalled();
    });
  });

  describe('PayableInstallmentItem use-cases (single & isSplitGroup)', () => {
    let installmentsRepository: { findByIdForPayable: ReturnType<typeof vi.fn> };
    let itemsRepository: {
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      findByIdInInstallment: ReturnType<typeof vi.fn>;
      findSiblingsBySplitGroup: ReturnType<typeof vi.fn>;
      sumAmountByInstallment: ReturnType<typeof vi.fn>;
      findLastSortOrder: ReturnType<typeof vi.fn>;
      replaceTags: ReturnType<typeof vi.fn>;
    };
    let helpers: InstallmentItemHelpersService;

    beforeEach(() => {
      installmentsRepository = {
        findByIdForPayable: vi.fn().mockResolvedValue({
          id: 'inst-1',
          organizationId: 'org-a',
          amount: 500,
          installmentNumber: 1,
        }),
      };
      itemsRepository = {
        create: vi.fn(),
        update: vi.fn(),
        findByIdInInstallment: vi.fn(),
        findSiblingsBySplitGroup: vi.fn(),
        sumAmountByInstallment: vi.fn().mockResolvedValue(0),
        findLastSortOrder: vi.fn().mockResolvedValue(0),
        replaceTags: vi.fn(),
      };
      helpers = new InstallmentItemHelpersService(
        installmentsRepository as unknown as PayableInstallmentsRepository,
        itemsRepository as unknown as PayableInstallmentItemsRepository,
        tagsRepository as unknown as TagsRepository,
        categoriesRepository as unknown as CategoriesRepository
      );
    });

    it('rejects cross-tenant categoryId in CreatePayableInstallmentItemUseCase', async () => {
      categoriesRepository.findById.mockResolvedValue(null);
      const useCase = new CreatePayableInstallmentItemUseCase(
        installmentsRepository as unknown as PayableInstallmentsRepository,
        itemsRepository as unknown as PayableInstallmentItemsRepository,
        transactionManager as unknown as TransactionManager,
        helpers,
        { execute: vi.fn() } as unknown as ListPayableInstallmentItemsUseCase
      );

      await expect(
        useCase.execute('payable-1', 'inst-1', 'org-a', {
          description: 'Item teste',
          amount: 50,
          categoryId: 'cat-org-b',
        })
      ).rejects.toThrow(BadRequestException);

      expect(itemsRepository.create).not.toHaveBeenCalled();
    });

    it('rejects cross-tenant tagIds and categoryId in UpdatePayableInstallmentItemUseCase including isSplitGroup', async () => {
      itemsRepository.findByIdInInstallment.mockResolvedValue({
        id: 'item-1',
        splitGroupId: 'split-group-1',
        splitTotal: 3,
      });

      const useCase = new UpdatePayableInstallmentItemUseCase(
        itemsRepository as unknown as PayableInstallmentItemsRepository,
        transactionManager as unknown as TransactionManager,
        helpers,
        { execute: vi.fn() } as unknown as ListPayableInstallmentItemsUseCase
      );

      tagsRepository.countByIdsInOrganization.mockResolvedValue(0);
      await expect(
        useCase.execute('payable-1', 'inst-1', 'item-1', 'org-a', {
          tagIds: ['tag-org-b'],
        })
      ).rejects.toThrow(BadRequestException);
      expect(itemsRepository.findSiblingsBySplitGroup).not.toHaveBeenCalled();
      expect(itemsRepository.update).not.toHaveBeenCalled();

      categoriesRepository.findById.mockResolvedValue(null);
      await expect(
        useCase.execute('payable-1', 'inst-1', 'item-1', 'org-a', {
          categoryId: 'cat-org-b',
        })
      ).rejects.toThrow(BadRequestException);
      expect(itemsRepository.update).not.toHaveBeenCalled();
    });
  });
});
