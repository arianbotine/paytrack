import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Mock } from 'vitest';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import {
  AppointmentSeriesBillingMode,
  AppointmentSeriesEndType,
  AppointmentStatus,
} from '../../infrastructure/database/prisma-client';
import {
  OrganizationsRepository,
  PrismaService,
  TenantOwnershipValidator,
  TransactionManager,
} from '../../infrastructure/database';
import { AppointmentsService } from './appointments.service';
import {
  AppointmentMutationScope,
  AvailabilityQueryDto,
  NextAvailabilityQueryDto,
} from './dto/appointment.dto';
import { SchedulingEnabledGuard } from './scheduling-enabled.guard';

describe('SchedulingEnabledGuard', () => {
  it('blocks access when schedulingEnabled is false', async () => {
    const organizationsRepository = {
      findById: vi.fn().mockResolvedValue({
        id: 'org-1',
        schedulingEnabled: false,
      }),
    };
    const guard = new SchedulingEnabledGuard(
      organizationsRepository as unknown as OrganizationsRepository
    );

    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { organizationId: 'org-1' } }),
      }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(context)).rejects.toThrow(
      ForbiddenException
    );
  });

  it('allows access when schedulingEnabled is true', async () => {
    const organizationsRepository = {
      findById: vi.fn().mockResolvedValue({
        id: 'org-1',
        schedulingEnabled: true,
      }),
    };
    const guard = new SchedulingEnabledGuard(
      organizationsRepository as unknown as OrganizationsRepository
    );

    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ user: { organizationId: 'org-1' } }),
      }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(context)).resolves.toBe(true);
  });
});

describe('AppointmentsService', () => {
  let prismaMock: {
    organization: { findUnique: Mock; update: Mock };
    schedulingAvailabilityRule: {
      findMany: Mock;
      deleteMany: Mock;
      createMany: Mock;
    };
    schedulingBlock: {
      findMany: Mock;
      findFirst: Mock;
      create: Mock;
      delete: Mock;
    };
    appointment: {
      findMany: Mock;
      findFirst: Mock;
      findFirstOrThrow: Mock;
      create: Mock;
      createMany: Mock;
      update: Mock;
      updateMany: Mock;
    };
    appointmentParticipant: {
      createMany: Mock;
    };
    appointmentSeriesCustomer: {
      createMany: Mock;
    };
    appointmentSeries: {
      create: Mock;
      findFirst: Mock;
      update: Mock;
    };
  };
  let organizationsRepository: { findById: Mock };
  let transactionManager: { run: Mock; runBatch: Mock };
  let ownershipValidator: {
    ensureCustomerBelongsToOrg: Mock;
    ensureCustomersBelongToOrg: Mock;
  };
  let service: AppointmentsService;

  beforeEach(() => {
    prismaMock = {
      organization: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ schedulingTimeZone: 'America/Sao_Paulo' }),
        update: vi.fn(),
      },
      schedulingAvailabilityRule: {
        findMany: vi.fn().mockResolvedValue([
          { dayOfWeek: 2, startTime: '08:00', endTime: '12:00' },
          { dayOfWeek: 2, startTime: '14:00', endTime: '18:00' },
        ]),
        deleteMany: vi.fn(),
        createMany: vi.fn(),
      },
      schedulingBlock: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn(),
        create: vi.fn(),
        delete: vi.fn(),
      },
      appointment: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
        findFirstOrThrow: vi.fn(),
        create: vi.fn(),
        createMany: vi.fn().mockResolvedValue({ count: 0 }),
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      appointmentParticipant: {
        createMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      appointmentSeriesCustomer: {
        createMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      appointmentSeries: {
        create: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
      },
    };

    organizationsRepository = {
      findById: vi.fn().mockResolvedValue({
        id: 'org-1',
        schedulingEnabled: true,
        schedulingDefaultDurationMinutes: 60,
        schedulingTimeZone: 'America/Sao_Paulo',
      }),
    };

    transactionManager = {
      run: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prismaMock)
      ),
      runBatch: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prismaMock)
      ),
    };

    ownershipValidator = {
      ensureCustomerBelongsToOrg: vi.fn().mockResolvedValue(undefined),
      ensureCustomersBelongToOrg: vi.fn().mockResolvedValue(undefined),
    };

    service = new AppointmentsService(
      prismaMock as unknown as PrismaService,
      organizationsRepository as unknown as OrganizationsRepository,
      transactionManager as unknown as TransactionManager,
      ownershipValidator as unknown as TenantOwnershipValidator
    );
  });

  it('rejects overlapping active appointments with 409 Conflict even when allowOutsideAvailability is true', async () => {
    prismaMock.appointment.findFirst.mockResolvedValueOnce({
      id: 'appt-existing',
      customer: { name: 'Maria Silva' },
    });

    await expect(
      service.createAppointment('org-1', {
        customerId: 'cust-1',
        startsAt: '2026-12-29T11:00:00.000Z',
        endsAt: '2026-12-29T12:00:00.000Z',
        allowOutsideAvailability: true,
      })
    ).rejects.toThrow(ConflictException);
  });

  it('requires explicit overbook confirmation outside weekly rules and marks isOverbook when confirmed', async () => {
    await expect(
      service.createAppointment('org-1', {
        customerId: 'cust-1',
        startsAt: '2026-12-29T15:30:00.000Z',
        endsAt: '2026-12-29T16:30:00.000Z',
      })
    ).rejects.toThrow(UnprocessableEntityException);

    prismaMock.appointment.create.mockResolvedValueOnce({
      id: 'appt-overbook',
    });
    prismaMock.appointment.findFirstOrThrow.mockResolvedValueOnce({
      id: 'appt-overbook',
      organizationId: 'org-1',
      customerId: 'cust-1',
      startsAt: new Date('2026-12-29T15:30:00.000Z'),
      endsAt: new Date('2026-12-29T16:30:00.000Z'),
      status: AppointmentStatus.SCHEDULED,
      isOverbook: true,
      customer: { id: 'cust-1', name: 'Roberto Lima' },
      receivable: null,
    });

    const created = await service.createAppointment('org-1', {
      customerId: 'cust-1',
      startsAt: '2026-12-29T15:30:00.000Z',
      endsAt: '2026-12-29T16:30:00.000Z',
      allowOutsideAvailability: true,
    });

    expect(created.isOverbook).toBe(true);
    expect(prismaMock.appointment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ isOverbook: true }),
      })
    );
  });

  it('cancels an appointment with reason without deleting linked receivable', async () => {
    prismaMock.appointment.findFirst.mockResolvedValueOnce({
      id: 'appt-1',
      organizationId: 'org-1',
      status: AppointmentStatus.CONFIRMED,
      startsAt: new Date('2026-12-29T11:00:00.000Z'),
      endsAt: new Date('2026-12-29T12:00:00.000Z'),
    });
    prismaMock.appointment.update.mockResolvedValueOnce({
      id: 'appt-1',
      organizationId: 'org-1',
      status: AppointmentStatus.CANCELLED,
      cancelReason: 'Imprevisto do cliente',
      cancelledAt: new Date(),
      customer: { id: 'cust-1', name: 'Maria Silva' },
      receivable: {
        id: 'rec-1',
        amount: 250,
        receivedAmount: 0,
        status: 'PENDING',
        totalInstallments: 1,
      },
    });

    const result = await service.updateStatus('org-1', 'appt-1', {
      status: AppointmentStatus.CANCELLED,
      cancelReason: 'Imprevisto do cliente',
    });

    expect(result.status).toBe(AppointmentStatus.CANCELLED);
    expect(result.cancelReason).toBe('Imprevisto do cliente');
    expect(result.receivable?.id).toBe('rec-1');
  });

  it('rejects marking NO_SHOW for a future appointment', async () => {
    const futureStart = new Date(Date.now() + 60 * 60 * 1000);
    const futureEnd = new Date(Date.now() + 2 * 60 * 60 * 1000);

    prismaMock.appointment.findFirst.mockResolvedValueOnce({
      id: 'appt-future',
      organizationId: 'org-1',
      status: AppointmentStatus.SCHEDULED,
      startsAt: futureStart,
      endsAt: futureEnd,
    });

    await expect(
      service.updateStatus('org-1', 'appt-future', {
        status: AppointmentStatus.NO_SHOW,
      })
    ).rejects.toThrow(BadRequestException);

    expect(prismaMock.appointment.update).not.toHaveBeenCalled();
  });

  it('allows marking NO_SHOW when appointment start time has arrived', async () => {
    const pastStart = new Date(Date.now() - 10 * 60 * 1000);
    const pastEnd = new Date(Date.now() + 50 * 60 * 1000);

    prismaMock.appointment.findFirst.mockResolvedValueOnce({
      id: 'appt-started',
      organizationId: 'org-1',
      status: AppointmentStatus.CONFIRMED,
      startsAt: pastStart,
      endsAt: pastEnd,
    });
    prismaMock.appointment.update.mockResolvedValueOnce({
      id: 'appt-started',
      organizationId: 'org-1',
      status: AppointmentStatus.NO_SHOW,
      cancelledAt: null,
      cancelReason: null,
      customer: { id: 'cust-1', name: 'Maria Silva' },
      receivable: null,
    });

    const result = await service.updateStatus('org-1', 'appt-started', {
      status: AppointmentStatus.NO_SHOW,
    });

    expect(result.status).toBe(AppointmentStatus.NO_SHOW);
  });

  it('computes available slots for custom short durations starting at 5 minutes', async () => {
    const validDto = plainToInstance(AvailabilityQueryDto, {
      date: '2026-12-29',
      durationMinutes: 5,
    });
    const invalidDto = plainToInstance(AvailabilityQueryDto, {
      date: '2026-12-29',
      durationMinutes: 4,
    });

    expect(await validate(validDto)).toHaveLength(0);
    expect(await validate(invalidDto)).not.toHaveLength(0);

    const response = await service.getAvailableSlots('org-1', {
      date: '2026-12-29',
      durationMinutes: 10,
    });

    expect(response.durationMinutes).toBe(10);
    expect(response.slots.length).toBeGreaterThan(0);
    const firstDurationMs =
      new Date(response.slots[0].endsAt).getTime() -
      new Date(response.slots[0].startsAt).getTime();
    expect(firstDurationMs).toBe(10 * 60_000);
  });

  it('queries next available slots with single horizon query and supports excludeAppointmentId', async () => {
    const validDto = plainToInstance(NextAvailabilityQueryDto, {
      durationMinutes: 45,
      limit: 3,
      horizonDays: 14,
      excludeAppointmentId: '550e8400-e29b-41d4-a716-446655440000',
    });
    expect(await validate(validDto)).toHaveLength(0);

    const invalidLimitDto = plainToInstance(NextAvailabilityQueryDto, {
      limit: 11,
    });
    expect(await validate(invalidLimitDto)).not.toHaveLength(0);

    const response = await service.getNextAvailableSlots('org-1', {
      durationMinutes: 60,
      limit: 3,
      horizonDays: 14,
      from: '2099-01-06T10:00:00.000Z',
      excludeAppointmentId: '550e8400-e29b-41d4-a716-446655440000',
    });

    expect(prismaMock.schedulingBlock.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.appointment.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.appointment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: 'org-1',
          id: { not: '550e8400-e29b-41d4-a716-446655440000' },
        }),
      })
    );
    expect(response.durationMinutes).toBe(60);
    expect(response.horizonDays).toBe(14);
    expect(response.slots).toHaveLength(3);
    expect(
      response.slots.every(
        slot => new Date(slot.startsAt).getTime() > new Date('2099-01-06T10:00:00.000Z').getTime()
      )
    ).toBe(true);
  });

  it('returns empty next available slots when organization has no weekly rules', async () => {
    prismaMock.schedulingAvailabilityRule.findMany.mockResolvedValueOnce([]);

    const response = await service.getNextAvailableSlots('org-1', {
      limit: 5,
      horizonDays: 30,
    });

    expect(response.durationMinutes).toBe(60);
    expect(response.slots).toEqual([]);
  });

  it('previews and creates a recurring appointment series atomically with sequential indices', async () => {
    prismaMock.schedulingAvailabilityRule.findMany.mockResolvedValue([
      { dayOfWeek: 1, startTime: '08:00', endTime: '18:00' },
      { dayOfWeek: 3, startTime: '08:00', endTime: '18:00' },
      { dayOfWeek: 5, startTime: '08:00', endTime: '18:00' },
    ]);

    const preview = await service.previewAppointmentSeries('org-1', {
      customerId: 'cust-1',
      weekdays: [1, 3, 5],
      startTime: '10:00',
      durationMinutes: 50,
      startDate: '2027-01-04',
      endType: AppointmentSeriesEndType.OCCURRENCE_COUNT,
      occurrenceCount: 3,
    });

    expect(preview.summary.availableCount).toBe(3);
    expect(preview.occurrences.map(o => o.date)).toEqual([
      '2027-01-04',
      '2027-01-06',
      '2027-01-08',
    ]);

    prismaMock.appointmentSeries.create.mockResolvedValue({
      id: 'series-1',
      organizationId: 'org-1',
      customerId: 'cust-1',
      weekdays: [1, 3, 5],
      startTime: '10:00',
      durationMinutes: 50,
      timezone: 'America/Sao_Paulo',
      startDate: new Date('2027-01-04T00:00:00.000Z'),
      endType: AppointmentSeriesEndType.OCCURRENCE_COUNT,
      endDate: new Date('2027-01-08T00:00:00.000Z'),
      plannedOccurrences: 3,
      notes: null,
      billingMode: AppointmentSeriesBillingMode.NONE,
    });

    prismaMock.appointment.findMany
      .mockResolvedValueOnce([])
      .mockImplementationOnce(async ({ where }) => {
        const ids: string[] = where.id.in;
        return ids.map((id, i) => ({
          id,
          organizationId: 'org-1',
          customerId: 'cust-1',
          seriesId: 'series-1',
          seriesOccurrenceIndex: i + 1,
          startsAt: new Date(`2027-01-0${4 + i * 2}T13:00:00.000Z`),
          endsAt: new Date(`2027-01-0${4 + i * 2}T13:50:00.000Z`),
          customer: { id: 'cust-1', name: 'Maria' },
          participants: [],
          receivables: [],
          receivable: null,
          series: null,
        }));
      });

    const created = await service.createAppointmentSeries('org-1', {
      customerId: 'cust-1',
      weekdays: [1, 3, 5],
      startTime: '10:00',
      durationMinutes: 50,
      startDate: '2027-01-04',
      endType: AppointmentSeriesEndType.OCCURRENCE_COUNT,
      occurrenceCount: 3,
    });

    expect(created.createdCount).toBe(3);
    expect(transactionManager.runBatch).toHaveBeenCalledTimes(1);
    expect(prismaMock.appointment.create).not.toHaveBeenCalled();
    expect(prismaMock.appointment.createMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.appointmentParticipant.createMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.appointmentSeriesCustomer.createMany).toHaveBeenCalledTimes(1);
    expect(
      created.appointments.map(a => a.seriesOccurrenceIndex)
    ).toEqual([1, 2, 3]);
  });

  it('rejects series creation when active conflicts exist and skipConflicts is false', async () => {
    prismaMock.schedulingAvailabilityRule.findMany.mockResolvedValue([
      { dayOfWeek: 1, startTime: '08:00', endTime: '18:00' },
      { dayOfWeek: 3, startTime: '08:00', endTime: '18:00' },
    ]);
    prismaMock.appointment.findMany.mockResolvedValue([
      {
        id: 'existing-1',
        startsAt: new Date('2027-01-06T13:00:00.000Z'),
        endsAt: new Date('2027-01-06T14:00:00.000Z'),
        customer: { name: 'Outro Cliente' },
      },
    ]);

    await expect(
      service.createAppointmentSeries('org-1', {
        customerId: 'cust-1',
        weekdays: [1, 3],
        startTime: '10:00',
        durationMinutes: 60,
        startDate: '2027-01-04',
        endType: AppointmentSeriesEndType.OCCURRENCE_COUNT,
        occurrenceCount: 2,
      })
    ).rejects.toThrow(ConflictException);
  });

  it('extends an existing series keeping sequential numbering', async () => {
    prismaMock.schedulingAvailabilityRule.findMany.mockResolvedValue([
      { dayOfWeek: 1, startTime: '08:00', endTime: '18:00' },
      { dayOfWeek: 3, startTime: '08:00', endTime: '18:00' },
    ]);
    prismaMock.appointmentSeries.findFirst.mockResolvedValue({
      id: 'series-1',
      organizationId: 'org-1',
      customerId: 'cust-1',
      weekdays: [1, 3],
      startTime: '10:00',
      durationMinutes: 60,
      timezone: 'America/Sao_Paulo',
      startDate: new Date('2027-01-04T00:00:00.000Z'),
      endDate: new Date('2027-01-06T00:00:00.000Z'),
      plannedOccurrences: 2,
      notes: 'Pilates',
      appointments: [
        {
          startsAt: new Date('2027-01-06T13:00:00.000Z'),
          seriesOccurrenceIndex: 2,
        },
      ],
    });
    prismaMock.appointmentSeries.update.mockResolvedValue({
      id: 'series-1',
      plannedOccurrences: 4,
      receivable: null,
      accountRecurrence: null,
    });
    prismaMock.appointment.findMany
      .mockResolvedValueOnce([])
      .mockImplementationOnce(async ({ where }) => {
        const ids: string[] = where.id.in;
        return ids.map((id, i) => ({
          id,
          organizationId: 'org-1',
          customerId: 'cust-1',
          seriesId: 'series-1',
          seriesOccurrenceIndex: 3 + i,
          startsAt: new Date(`2027-01-${11 + i * 2}T13:00:00.000Z`),
          endsAt: new Date(`2027-01-${11 + i * 2}T14:00:00.000Z`),
          customer: { id: 'cust-1', name: 'Maria' },
          participants: [],
          receivables: [],
          receivable: null,
          series: null,
        }));
      });

    const extended = await service.extendAppointmentSeries('org-1', 'series-1', {
      endType: AppointmentSeriesEndType.OCCURRENCE_COUNT,
      occurrenceCount: 2,
    });

    expect(extended.createdCount).toBe(2);
    expect(transactionManager.runBatch).toHaveBeenCalledTimes(1);
    expect(prismaMock.appointment.create).not.toHaveBeenCalled();
    expect(prismaMock.appointment.createMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.appointmentParticipant.createMany).toHaveBeenCalledTimes(1);
    expect(
      extended.appointments.map(a => a.seriesOccurrenceIndex)
    ).toEqual([3, 4]);
  });

  it('cancels this and following non-completed appointments in a series without touching earlier ones', async () => {
    prismaMock.appointment.findFirst.mockResolvedValue({
      id: 'appt-2',
      organizationId: 'org-1',
      seriesId: 'series-1',
      startsAt: new Date('2027-01-06T13:00:00.000Z'),
      endsAt: new Date('2027-01-06T14:00:00.000Z'),
      status: AppointmentStatus.SCHEDULED,
    });
    prismaMock.appointment.findMany.mockResolvedValue([
      { id: 'appt-2' },
      { id: 'appt-3' },
    ]);
    prismaMock.appointment.findFirstOrThrow.mockResolvedValue({
      id: 'appt-2',
      organizationId: 'org-1',
      seriesId: 'series-1',
      status: AppointmentStatus.CANCELLED,
      customer: { id: 'cust-1', name: 'Maria' },
      receivable: null,
      series: null,
    });

    const result = await service.updateStatus('org-1', 'appt-2', {
      status: AppointmentStatus.CANCELLED,
      cancelReason: 'Paciente pausou tratamento',
      scope: AppointmentMutationScope.THIS_AND_FOLLOWING,
    });

    expect(result.affectedCount).toBe(2);
    expect(prismaMock.appointment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['appt-2', 'appt-3'] }, organizationId: 'org-1' },
        data: expect.objectContaining({
          status: AppointmentStatus.CANCELLED,
          cancelReason: 'Paciente pausou tratamento',
        }),
      })
    );
  });

  it('creates an appointment with multiple customers and validates all belong to org', async () => {
    prismaMock.appointment.findFirst.mockResolvedValue(null);
    prismaMock.schedulingAvailabilityRule.findMany.mockResolvedValue([
      { dayOfWeek: 2, startTime: '08:00', endTime: '18:00' },
    ]);
    prismaMock.schedulingBlock.findMany.mockResolvedValue([]);
    prismaMock.appointment.create.mockResolvedValueOnce({
      id: 'appt-group',
    });
    prismaMock.appointment.findFirstOrThrow.mockResolvedValueOnce({
      id: 'appt-group',
      organizationId: 'org-1',
      customerId: 'cust-1',
      startsAt: new Date('2027-01-05T13:00:00.000Z'),
      endsAt: new Date('2027-01-05T14:00:00.000Z'),
      status: AppointmentStatus.SCHEDULED,
      customer: { id: 'cust-1', name: 'Ana' },
      participants: [
        {
          id: 'part-1',
          customerId: 'cust-1',
          status: AppointmentStatus.SCHEDULED,
          customer: { id: 'cust-1', name: 'Ana' },
          receivable: null,
        },
        {
          id: 'part-2',
          customerId: 'cust-2',
          status: AppointmentStatus.SCHEDULED,
          customer: { id: 'cust-2', name: 'Bruno' },
          receivable: null,
        },
      ],
      receivables: [],
      series: null,
    });

    const created = await service.createAppointment('org-1', {
      customerIds: ['cust-1', 'cust-2'],
      startsAt: '2027-01-05T13:00:00.000Z',
      endsAt: '2027-01-05T14:00:00.000Z',
    });

    expect(ownershipValidator.ensureCustomersBelongToOrg).toHaveBeenCalledWith(
      'org-1',
      ['cust-1', 'cust-2'],
      expect.anything()
    );
    expect(created.participants).toHaveLength(2);
    expect(created.customerId).toBe('cust-1');
  });

  it('executes series billing inside the same batch transaction so errors roll back the series', async () => {
    const createReceivableUseCase = {
      execute: vi.fn(),
      executeInTransaction: vi
        .fn()
        .mockRejectedValue(new Error('Falha ao criar cobrança')),
    };

    const serviceWithBilling = new AppointmentsService(
      prismaMock as unknown as PrismaService,
      organizationsRepository as unknown as OrganizationsRepository,
      transactionManager as unknown as TransactionManager,
      ownershipValidator as unknown as TenantOwnershipValidator,
      createReceivableUseCase as never
    );

    prismaMock.schedulingAvailabilityRule.findMany.mockResolvedValue([
      { dayOfWeek: 1, startTime: '08:00', endTime: '18:00' },
    ]);
    prismaMock.appointmentSeries.create.mockResolvedValue({
      id: 'series-billing-fail',
      organizationId: 'org-1',
      customerId: 'cust-1',
      weekdays: [1],
      startTime: '10:00',
      durationMinutes: 50,
      timezone: 'America/Sao_Paulo',
      startDate: new Date('2027-01-04T00:00:00.000Z'),
      endType: AppointmentSeriesEndType.OCCURRENCE_COUNT,
      endDate: new Date('2027-01-11T00:00:00.000Z'),
      plannedOccurrences: 2,
      notes: null,
      billingMode: AppointmentSeriesBillingMode.SINGLE_PACKAGE,
    });

    await expect(
      serviceWithBilling.createAppointmentSeries('org-1', {
        customerId: 'cust-1',
        weekdays: [1],
        startTime: '10:00',
        durationMinutes: 50,
        startDate: '2027-01-04',
        endType: AppointmentSeriesEndType.OCCURRENCE_COUNT,
        occurrenceCount: 2,
        billing: {
          mode: AppointmentSeriesBillingMode.SINGLE_PACKAGE,
          amount: 480,
          installmentCount: 1,
          dueDates: ['2026-12-30'],
        },
      })
    ).rejects.toThrow('Falha ao criar cobrança');

    expect(transactionManager.runBatch).toHaveBeenCalledTimes(1);
    expect(createReceivableUseCase.executeInTransaction).toHaveBeenCalledTimes(
      1
    );
    expect(createReceivableUseCase.execute).not.toHaveBeenCalled();
  });

  it('updates individual participant status and blocks future NO_SHOW', async () => {
    prismaMock.appointmentParticipant = {
      update: vi.fn().mockResolvedValue({}),
      findMany: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    };

    const futureStart = new Date(Date.now() + 3600_000);
    prismaMock.appointment.findFirst.mockResolvedValueOnce({
      id: 'appt-group',
      organizationId: 'org-1',
      startsAt: futureStart,
      participants: [
        { id: 'part-1', status: AppointmentStatus.SCHEDULED },
        { id: 'part-2', status: AppointmentStatus.SCHEDULED },
      ],
    });

    await expect(
      service.updateParticipantStatus('org-1', 'appt-group', 'part-2', {
        status: AppointmentStatus.NO_SHOW,
      })
    ).rejects.toThrow(BadRequestException);

    const pastStart = new Date(Date.now() - 3600_000);
    prismaMock.appointment.findFirst.mockResolvedValueOnce({
      id: 'appt-group',
      organizationId: 'org-1',
      startsAt: pastStart,
      participants: [
        { id: 'part-1', status: AppointmentStatus.COMPLETED },
        { id: 'part-2', status: AppointmentStatus.SCHEDULED },
      ],
    });
    prismaMock.appointment.findFirstOrThrow.mockResolvedValueOnce({
      id: 'appt-group',
      organizationId: 'org-1',
      customerId: 'cust-1',
      status: AppointmentStatus.SCHEDULED,
      customer: { id: 'cust-1', name: 'Ana' },
      participants: [
        {
          id: 'part-1',
          customerId: 'cust-1',
          status: AppointmentStatus.COMPLETED,
          customer: { id: 'cust-1', name: 'Ana' },
          receivable: null,
        },
        {
          id: 'part-2',
          customerId: 'cust-2',
          status: AppointmentStatus.NO_SHOW,
          customer: { id: 'cust-2', name: 'Bruno' },
          receivable: null,
        },
      ],
      receivables: [],
      series: null,
    });

    const updated = await service.updateParticipantStatus(
      'org-1',
      'appt-group',
      'part-2',
      { status: AppointmentStatus.NO_SHOW }
    );

    expect(prismaMock.appointmentParticipant.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'part-2' },
        data: expect.objectContaining({ status: AppointmentStatus.NO_SHOW }),
      })
    );
    expect(updated.participants[1].status).toBe(AppointmentStatus.NO_SHOW);
  });
});
