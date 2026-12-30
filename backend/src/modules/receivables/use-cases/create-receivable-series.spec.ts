import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  AppointmentSeriesBillingMode,
  RecurrenceAccountType,
  RecurrenceEndType,
  RecurrenceFrequency,
} from '../../../infrastructure/database/prisma-client';
import {
  AccountRecurrencesRepository,
  ReceivableInstallmentsRepository,
  ReceivablesRepository,
  TenantOwnershipValidator,
  TransactionManager,
} from '../../../infrastructure/database';
import { CreatePaymentUseCase } from '../../payments/use-cases/create-payment.use-case';
import { CreateReceivableUseCase } from './create-receivable.use-case';
import { CreateRecurrenceUseCase } from '../../recurrences/use-cases/create-recurrence.use-case';
import { RecurrenceScheduleCalculator } from '../../recurrences/domain/recurrence-schedule.calculator';

describe('Series billing links (Receivables & Recurrences)', () => {
  it('blocks 1:1 receivable creation for an appointment covered by SINGLE_PACKAGE or PERIODIC_RECURRENCE', async () => {
    const receivablesRepository = {
      findAppointmentForLink: vi.fn().mockResolvedValue({
        id: 'appt-1',
        customerId: 'cust-1',
        status: 'SCHEDULED',
        receivable: null,
        series: {
          id: 'series-1',
          billingMode: AppointmentSeriesBillingMode.PERIODIC_RECURRENCE,
        },
      }),
    };
    const installmentsRepository = { createMany: vi.fn() };
    const transactionManager = {
      run: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };
    const ownershipValidator = {
      ensureCustomerBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureCategoryBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureTagsBelongToOrg: vi.fn().mockResolvedValue(undefined),
    };

    const useCase = new CreateReceivableUseCase(
      receivablesRepository as unknown as ReceivablesRepository,
      installmentsRepository as unknown as ReceivableInstallmentsRepository,
      transactionManager as unknown as TransactionManager,
      {} as unknown as CreatePaymentUseCase,
      ownershipValidator as unknown as TenantOwnershipValidator
    );

    await expect(
      useCase.execute('org-1', {
        customerId: 'cust-1',
        amount: 150,
        installmentCount: 1,
        dueDates: ['2027-01-08'],
        appointmentId: 'appt-1',
      })
    ).rejects.toThrow(ConflictException);
  });

  it('links a SINGLE_PACKAGE receivable to an appointment series and updates billingMode', async () => {
    const receivablesRepository = {
      findAppointmentSeriesForLink: vi.fn().mockResolvedValue({
        id: 'series-1',
        customerId: 'cust-1',
        billingMode: AppointmentSeriesBillingMode.NONE,
        receivable: null,
        accountRecurrence: null,
      }),
      create: vi.fn().mockResolvedValue({ id: 'rec-1' }),
      updateAppointmentSeriesBillingMode: vi.fn().mockResolvedValue(undefined),
      findByIdWithRelations: vi.fn().mockResolvedValue({
        id: 'rec-1',
        appointmentSeriesId: 'series-1',
      }),
    };
    const installmentsRepository = {
      createMany: vi.fn().mockResolvedValue(undefined),
    };
    const transactionManager = {
      run: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };
    const ownershipValidator = {
      ensureCustomerBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureCategoryBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureTagsBelongToOrg: vi.fn().mockResolvedValue(undefined),
    };

    const useCase = new CreateReceivableUseCase(
      receivablesRepository as unknown as ReceivablesRepository,
      installmentsRepository as unknown as ReceivableInstallmentsRepository,
      transactionManager as unknown as TransactionManager,
      {} as unknown as CreatePaymentUseCase,
      ownershipValidator as unknown as TenantOwnershipValidator
    );

    const created = await useCase.execute('org-1', {
      customerId: 'cust-1',
      amount: 1200,
      installmentCount: 2,
      dueDates: ['2027-01-10', '2027-02-10'],
      appointmentSeriesId: 'series-1',
    });

    expect(created?.id).toBe('rec-1');
    expect(
      receivablesRepository.updateAppointmentSeriesBillingMode
    ).toHaveBeenCalledWith(
      'series-1',
      AppointmentSeriesBillingMode.SINGLE_PACKAGE,
      expect.anything()
    );
  });

  it('rejects linking both appointmentId and appointmentSeriesId', async () => {
    const transactionManager = {
      run: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };
    const ownershipValidator = {
      ensureCustomerBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureCategoryBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureTagsBelongToOrg: vi.fn().mockResolvedValue(undefined),
    };
    const useCase = new CreateReceivableUseCase(
      {} as unknown as ReceivablesRepository,
      {} as unknown as ReceivableInstallmentsRepository,
      transactionManager as unknown as TransactionManager,
      {} as unknown as CreatePaymentUseCase,
      ownershipValidator as unknown as TenantOwnershipValidator
    );

    await expect(
      useCase.execute('org-1', {
        customerId: 'cust-1',
        amount: 100,
        installmentCount: 1,
        dueDates: ['2027-01-10'],
        appointmentId: 'appt-1',
        appointmentSeriesId: 'series-1',
      })
    ).rejects.toThrow(BadRequestException);
  });

  it('links a PERIODIC_RECURRENCE account recurrence to an appointment series', async () => {
    const recurrencesRepository = {
      findAppointmentSeriesForLink: vi.fn().mockResolvedValue({
        id: 'series-1',
        customerId: 'cust-1',
        billingMode: AppointmentSeriesBillingMode.NONE,
        receivable: null,
        accountRecurrence: null,
      }),
      create: vi.fn().mockResolvedValue({ id: 'rec-series-1' }),
      updateAppointmentSeriesBillingMode: vi.fn().mockResolvedValue(undefined),
      createMaterializedOccurrencesBatch: vi.fn(
        async (inputs: unknown[]) => inputs.length
      ),
    };
    const ownershipValidator = {
      ensureCustomerBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureCategoryBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureTagsBelongToOrg: vi.fn().mockResolvedValue(undefined),
    };
    const transactionManager = {
      run: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
      runBatch: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb({})),
    };

    const useCase = new CreateRecurrenceUseCase(
      recurrencesRepository as unknown as AccountRecurrencesRepository,
      ownershipValidator as unknown as TenantOwnershipValidator,
      transactionManager as unknown as TransactionManager,
      new RecurrenceScheduleCalculator()
    );

    const created = await useCase.execute({
      organizationId: 'org-1',
      accountType: RecurrenceAccountType.RECEIVABLE,
      customerId: 'cust-1',
      amount: 300,
      firstDueDate: '2027-01-08',
      appointmentSeriesId: 'series-1',
      recurrence: {
        frequency: RecurrenceFrequency.WEEKLY,
        endType: RecurrenceEndType.OCCURRENCE_COUNT,
        maxOccurrences: 4,
      },
    });

    expect(created.recurrenceId).toBe('rec-series-1');
    expect(
      recurrencesRepository.updateAppointmentSeriesBillingMode
    ).toHaveBeenCalledWith(
      'series-1',
      AppointmentSeriesBillingMode.PERIODIC_RECURRENCE,
      expect.anything()
    );
  });
});
