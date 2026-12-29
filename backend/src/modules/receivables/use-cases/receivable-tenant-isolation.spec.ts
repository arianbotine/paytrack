import { BadRequestException, ConflictException } from '@nestjs/common';
import { AppointmentStatus } from '../../../infrastructure/database/prisma-client';
import {
  CategoriesRepository,
  CustomersRepository,
  ReceivableInstallmentsRepository,
  ReceivablesRepository,
  TagsRepository,
  TenantOwnershipValidator,
  TransactionManager,
  VendorsRepository,
} from '../../../infrastructure/database';
import { CreatePaymentUseCase } from '../../payments/use-cases/create-payment.use-case';
import { ReceivableStatus } from '../domain/receivable-status.enum';
import { CreateReceivableUseCase } from './create-receivable.use-case';
import { UpdateReceivableUseCase } from './update-receivable.use-case';
import { UpdateReceivableInstallmentUseCase } from './update-receivable-installment.use-case';

describe('Receivables multi-tenant FK ownership validation', () => {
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

  describe('CreateReceivableUseCase', () => {
    let receivablesRepository: {
      create: ReturnType<typeof vi.fn>;
      findAppointmentForLink: ReturnType<typeof vi.fn>;
      findByIdWithRelations: ReturnType<typeof vi.fn>;
    };
    let installmentsRepository: { createMany: ReturnType<typeof vi.fn> };
    let useCase: CreateReceivableUseCase;

    beforeEach(() => {
      receivablesRepository = {
        create: vi.fn(),
        findAppointmentForLink: vi.fn(),
        findByIdWithRelations: vi.fn(),
      };
      installmentsRepository = { createMany: vi.fn() };
      useCase = new CreateReceivableUseCase(
        receivablesRepository as unknown as ReceivablesRepository,
        installmentsRepository as unknown as ReceivableInstallmentsRepository,
        transactionManager as unknown as TransactionManager,
        {} as unknown as CreatePaymentUseCase,
        ownershipValidator
      );
    });

    it('rejects customerId belonging to another organization', async () => {
      customersRepository.findById.mockResolvedValue(null);

      await expect(
        useCase.execute('org-a', {
          customerId: 'customer-from-org-b',
          amount: 200,
          installmentCount: 1,
          dueDates: ['2026-12-20'],
        })
      ).rejects.toThrow(BadRequestException);

      expect(customersRepository.findById).toHaveBeenCalledWith(
        'customer-from-org-b',
        'org-a',
        tx
      );
      expect(receivablesRepository.create).not.toHaveBeenCalled();
    });

    it('rejects categoryId belonging to another organization', async () => {
      customersRepository.findById.mockResolvedValue({ id: 'customer-a' });
      categoriesRepository.findById.mockResolvedValue(null);

      await expect(
        useCase.execute('org-a', {
          customerId: 'customer-a',
          categoryId: 'cat-from-org-b',
          amount: 200,
          installmentCount: 1,
          dueDates: ['2026-12-20'],
        })
      ).rejects.toThrow(BadRequestException);

      expect(receivablesRepository.create).not.toHaveBeenCalled();
    });

    it('rejects tagIds belonging to another organization', async () => {
      customersRepository.findById.mockResolvedValue({ id: 'customer-a' });
      tagsRepository.countByIdsInOrganization.mockResolvedValue(0);

      await expect(
        useCase.execute('org-a', {
          customerId: 'customer-a',
          tagIds: ['tag-from-org-b'],
          amount: 200,
          installmentCount: 1,
          dueDates: ['2026-12-20'],
        })
      ).rejects.toThrow(BadRequestException);

      expect(receivablesRepository.create).not.toHaveBeenCalled();
    });

    it('rejects appointmentId belonging to another organization or already linked', async () => {
      customersRepository.findById.mockResolvedValue({ id: 'customer-a' });
      receivablesRepository.findAppointmentForLink.mockResolvedValueOnce(null);

      await expect(
        useCase.execute('org-a', {
          customerId: 'customer-a',
          appointmentId: 'appt-other-org',
          amount: 200,
          installmentCount: 1,
          dueDates: ['2026-12-29'],
        })
      ).rejects.toThrow(BadRequestException);

      receivablesRepository.findAppointmentForLink.mockResolvedValueOnce({
        id: 'appt-linked',
        customerId: 'customer-a',
        status: AppointmentStatus.COMPLETED,
        receivable: { id: 'rec-existing' },
      });

      await expect(
        useCase.execute('org-a', {
          customerId: 'customer-a',
          appointmentId: 'appt-linked',
          amount: 200,
          installmentCount: 1,
          dueDates: ['2026-12-29'],
        })
      ).rejects.toThrow(ConflictException);
    });

    it('allows linking appointmentId for CANCELLED appointment when unlinked and matching customer', async () => {
      customersRepository.findById.mockResolvedValue({ id: 'customer-a' });
      receivablesRepository.findAppointmentForLink.mockResolvedValueOnce({
        id: 'appt-cancelled',
        customerId: 'customer-a',
        status: AppointmentStatus.CANCELLED,
        receivable: null,
      });
      receivablesRepository.create.mockResolvedValueOnce({ id: 'rec-cancel-fee' });
      receivablesRepository.findByIdWithRelations.mockResolvedValueOnce({
        id: 'rec-cancel-fee',
        amount: 80,
        receivedAmount: 0,
        appointmentId: 'appt-cancelled',
      });

      const created = await useCase.execute('org-a', {
        customerId: 'customer-a',
        appointmentId: 'appt-cancelled',
        amount: 80,
        installmentCount: 1,
        dueDates: ['2026-12-29'],
      });

      expect(created.appointmentId).toBe('appt-cancelled');
    });

    it('links appointmentId when valid and unlinked', async () => {
      customersRepository.findById.mockResolvedValue({ id: 'customer-a' });
      receivablesRepository.findAppointmentForLink.mockResolvedValueOnce({
        id: 'appt-1',
        customerId: 'customer-a',
        status: AppointmentStatus.COMPLETED,
        receivable: null,
      });
      receivablesRepository.create.mockResolvedValueOnce({ id: 'rec-1' });
      receivablesRepository.findByIdWithRelations.mockResolvedValueOnce({
        id: 'rec-1',
        amount: 250,
        receivedAmount: 0,
        appointmentId: 'appt-1',
      });

      const created = await useCase.execute('org-a', {
        customerId: 'customer-a',
        appointmentId: 'appt-1',
        amount: 250,
        installmentCount: 1,
        dueDates: ['2026-12-29'],
      });

      expect(receivablesRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ appointmentId: 'appt-1' }),
        undefined,
        tx
      );
      expect(created.appointmentId).toBe('appt-1');
    });
  });

  describe('UpdateReceivableUseCase', () => {
    it('rejects cross-tenant customerId, categoryId and tagIds on update', async () => {
      const receivablesRepository = {
        findByIdWithInstallmentsAndAllocations: vi.fn().mockResolvedValue({
          id: 'rec-1',
          amount: 200,
          installments: [],
        }),
        updateWithRelations: vi.fn(),
      };
      const useCase = new UpdateReceivableUseCase(
        receivablesRepository as unknown as ReceivablesRepository,
        {} as unknown as ReceivableInstallmentsRepository,
        transactionManager as unknown as TransactionManager,
        ownershipValidator
      );

      customersRepository.findById.mockResolvedValue(null);
      await expect(
        useCase.execute('rec-1', 'org-a', { customerId: 'customer-org-b' })
      ).rejects.toThrow(BadRequestException);
      expect(receivablesRepository.updateWithRelations).not.toHaveBeenCalled();

      categoriesRepository.findById.mockResolvedValue(null);
      await expect(
        useCase.execute('rec-1', 'org-a', { categoryId: 'cat-org-b' })
      ).rejects.toThrow(BadRequestException);
      expect(receivablesRepository.updateWithRelations).not.toHaveBeenCalled();

      tagsRepository.countByIdsInOrganization.mockResolvedValue(0);
      await expect(
        useCase.execute('rec-1', 'org-a', { tagIds: ['tag-org-b'] })
      ).rejects.toThrow(BadRequestException);
      expect(receivablesRepository.updateWithRelations).not.toHaveBeenCalled();
    });
  });

  describe('UpdateReceivableInstallmentUseCase', () => {
    it('rejects cross-tenant tagIds on installment update', async () => {
      const receivablesRepository = {
        findByIdWithInstallmentsAndAllocations: vi.fn().mockResolvedValue({
          id: 'rec-1',
          installments: [
            {
              id: 'inst-1',
              amount: 200,
              dueDate: new Date('2026-12-20T12:00:00.000Z'),
              status: ReceivableStatus.PENDING,
              allocations: [],
            },
          ],
        }),
      };
      const installmentsRepository = {
        update: vi.fn(),
        replaceTags: vi.fn(),
      };
      const useCase = new UpdateReceivableInstallmentUseCase(
        receivablesRepository as unknown as ReceivablesRepository,
        installmentsRepository as unknown as ReceivableInstallmentsRepository,
        transactionManager as unknown as TransactionManager,
        ownershipValidator
      );

      tagsRepository.countByIdsInOrganization.mockResolvedValue(0);

      await expect(
        useCase.execute('rec-1', 'inst-1', 'org-a', {
          tagIds: ['tag-org-b'],
        })
      ).rejects.toThrow(BadRequestException);
      expect(installmentsRepository.update).not.toHaveBeenCalled();
      expect(installmentsRepository.replaceTags).not.toHaveBeenCalled();
    });
  });
});
