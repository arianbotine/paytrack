import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  AccountStatus,
  AppointmentSeriesBillingMode,
  AppointmentSeriesEndType,
  AppointmentSeriesFrequency,
  AppointmentSeriesMonthlyMode,
  AppointmentStatus,
  Prisma,
  RecurrenceAccountType,
} from '../../infrastructure/database/prisma-client';
import {
  OrganizationsRepository,
  PrismaService,
  TenantOwnershipValidator,
  TransactionContext,
  TransactionManager,
} from '../../infrastructure/database';
import { resolveDbClient } from '../../infrastructure/database/transaction.manager';
import { MoneyUtils } from '../../shared/utils/money.utils';
import { parseDateOnly } from '../../shared/utils/date.utils';
import { CreateReceivableUseCase } from '../receivables/use-cases/create-receivable.use-case';
import { CreateRecurrenceUseCase } from '../recurrences';
import {
  AppointmentFilterDto,
  AppointmentMutationScope,
  AvailabilityQueryDto,
  CreateAppointmentDto,
  CreateAppointmentSeriesDto,
  CreateSchedulingBlockDto,
  ExtendAppointmentSeriesDto,
  NextAvailabilityQueryDto,
  PreviewAppointmentSeriesDto,
  PreviewExtendAppointmentSeriesDto,
  SchedulingBlockFilterDto,
  UpdateAppointmentDto,
  UpdateAppointmentParticipantStatusDto,
  UpdateAppointmentStatusDto,
  UpdateAvailabilityRulesDto,
} from './dto/appointment.dto';
import {
  computeAvailableSlots,
  evaluateSlotAvailability,
  findNextAvailableSlots,
  getDayRangeUtc,
  getZonedDateParts,
  validateAvailabilityRules,
  validateTimeZone,
  zonedLocalToUtc,
} from './utils/availability.utils';
import {
  EvaluatedSeriesOccurrence,
  addCalendarDays,
  computeSeriesSearchWindow,
  evaluateSeriesOccurrences,
  normalizeWeekdays,
  parseIsoDateParts,
} from './utils/series.utils';

const ACTIVE_APPOINTMENT_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.SCHEDULED,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.COMPLETED,
];

const MUTABLE_FUTURE_SERIES_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.SCHEDULED,
  AppointmentStatus.CONFIRMED,
];

const seriesSummarySelect = {
  id: true,
  frequency: true,
  monthlyMode: true,
  weekdays: true,
  startTime: true,
  durationMinutes: true,
  timezone: true,
  startDate: true,
  endType: true,
  endDate: true,
  plannedOccurrences: true,
  notes: true,
  billingMode: true,
  receivable: {
    select: {
      id: true,
      amount: true,
      receivedAmount: true,
      status: true,
      totalInstallments: true,
    },
  },
  accountRecurrence: {
    select: {
      id: true,
      amount: true,
      frequency: true,
      status: true,
      startDueDate: true,
      nextOccurrenceDate: true,
    },
  },
} satisfies Prisma.AppointmentSeriesSelect;

const appointmentInclude = {
  customer: {
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      document: true,
    },
  },
  receivables: {
    select: {
      id: true,
      customerId: true,
      appointmentParticipantId: true,
      amount: true,
      receivedAmount: true,
      status: true,
      totalInstallments: true,
    },
  },
  participants: {
    orderBy: { createdAt: 'asc' },
    include: {
      customer: {
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          document: true,
        },
      },
      receivable: {
        select: {
          id: true,
          amount: true,
          receivedAmount: true,
          status: true,
          totalInstallments: true,
        },
      },
    },
  },
  series: {
    select: seriesSummarySelect,
  },
} satisfies Prisma.AppointmentInclude;

type AppointmentWithRelations = Prisma.AppointmentGetPayload<{
  include: typeof appointmentInclude;
}>;

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizationsRepository: OrganizationsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly ownershipValidator: TenantOwnershipValidator,
    @Optional()
    private readonly createReceivableUseCase?: CreateReceivableUseCase,
    @Optional()
    private readonly createRecurrenceUseCase?: CreateRecurrenceUseCase
  ) {}

  async getAvailabilityRules(organizationId: string) {
    const [organization, rules] = await Promise.all([
      this.organizationsRepository.findById(organizationId),
      this.prisma.schedulingAvailabilityRule.findMany({
        where: { organizationId },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      }),
    ]);

    if (!organization) {
      throw new NotFoundException('Organização não encontrada');
    }

    return {
      rules,
      defaultDurationMinutes: organization.schedulingDefaultDurationMinutes,
      timeZone: organization.schedulingTimeZone,
    };
  }

  async replaceAvailabilityRules(
    organizationId: string,
    dto: UpdateAvailabilityRulesDto
  ) {
    validateAvailabilityRules(dto.rules);
    if (dto.timeZone !== undefined) {
      validateTimeZone(dto.timeZone);
    }

    await this.transactionManager.run(async tx => {
      const db = resolveDbClient(this.prisma, tx);

      await db.schedulingAvailabilityRule.deleteMany({
        where: { organizationId },
      });

      if (dto.rules.length > 0) {
        await db.schedulingAvailabilityRule.createMany({
          data: dto.rules.map(rule => ({
            organizationId,
            dayOfWeek: rule.dayOfWeek,
            startTime: rule.startTime,
            endTime: rule.endTime,
          })),
        });
      }

      if (
        dto.defaultDurationMinutes !== undefined ||
        dto.timeZone !== undefined
      ) {
        await db.organization.update({
          where: { id: organizationId },
          data: {
            ...(dto.defaultDurationMinutes !== undefined
              ? { schedulingDefaultDurationMinutes: dto.defaultDurationMinutes }
              : {}),
            ...(dto.timeZone !== undefined
              ? { schedulingTimeZone: dto.timeZone }
              : {}),
          },
        });
      }
    });

    return this.getAvailabilityRules(organizationId);
  }

  async listBlocks(organizationId: string, filter: SchedulingBlockFilterDto) {
    const where: Prisma.SchedulingBlockWhereInput = { organizationId };

    if (filter.from && filter.to) {
      where.startsAt = { lt: new Date(filter.to) };
      where.endsAt = { gt: new Date(filter.from) };
    } else if (filter.from) {
      where.endsAt = { gt: new Date(filter.from) };
    } else if (filter.to) {
      where.startsAt = { lt: new Date(filter.to) };
    }

    return this.prisma.schedulingBlock.findMany({
      where,
      orderBy: { startsAt: 'asc' },
    });
  }

  async createBlock(organizationId: string, dto: CreateSchedulingBlockDto) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);

    if (startsAt >= endsAt) {
      throw new BadRequestException(
        'A data/hora inicial do bloqueio deve ser anterior à data/hora final'
      );
    }

    return this.prisma.schedulingBlock.create({
      data: {
        organizationId,
        startsAt,
        endsAt,
        allDay: dto.allDay ?? false,
        reason: dto.reason?.trim() || null,
      },
    });
  }

  async deleteBlock(organizationId: string, id: string) {
    const existing = await this.prisma.schedulingBlock.findFirst({
      where: { id, organizationId },
    });

    if (!existing) {
      throw new NotFoundException('Bloqueio não encontrado');
    }

    await this.prisma.schedulingBlock.delete({ where: { id: existing.id } });
    return { deleted: true };
  }

  async getAvailableSlots(organizationId: string, query: AvailabilityQueryDto) {
    const organization =
      await this.organizationsRepository.findById(organizationId);
    if (!organization) {
      throw new NotFoundException('Organização não encontrada');
    }

    const timeZone = organization.schedulingTimeZone;
    const durationMinutes =
      query.durationMinutes ?? organization.schedulingDefaultDurationMinutes;
    const { startUtc, endUtc } = getDayRangeUtc(query.date, timeZone);

    const [rules, blocks, activeAppointments] = await Promise.all([
      this.prisma.schedulingAvailabilityRule.findMany({
        where: { organizationId },
      }),
      this.prisma.schedulingBlock.findMany({
        where: {
          organizationId,
          startsAt: { lt: endUtc },
          endsAt: { gt: startUtc },
        },
      }),
      this.prisma.appointment.findMany({
        where: {
          organizationId,
          status: { in: ACTIVE_APPOINTMENT_STATUSES },
          startsAt: { lt: endUtc },
          endsAt: { gt: startUtc },
        },
        select: { startsAt: true, endsAt: true },
      }),
    ]);

    const slots = computeAvailableSlots({
      date: query.date,
      durationMinutes,
      timeZone,
      rules,
      blocks,
      activeAppointments,
    });

    return {
      date: query.date,
      timeZone,
      durationMinutes,
      slots,
    };
  }

  /**
   * Busca os próximos horários livres futuros da organização dentro de um horizonte limitado.
   *
   * Executa uma única consulta de bloqueios e agendamentos ativos para evitar round-trips por dia.
   */
  async getNextAvailableSlots(
    organizationId: string,
    query: NextAvailabilityQueryDto
  ) {
    const organization =
      await this.organizationsRepository.findById(organizationId);
    if (!organization) {
      throw new NotFoundException('Organização não encontrada');
    }

    const timeZone = organization.schedulingTimeZone;
    const durationMinutes =
      query.durationMinutes ?? organization.schedulingDefaultDurationMinutes;
    const limit = query.limit ?? 5;
    const horizonDays = query.horizonDays ?? 60;
    const now = new Date();
    const requestedFrom = query.from ? new Date(query.from) : now;
    const anchorUtc =
      requestedFrom.getTime() > now.getTime() ? requestedFrom : now;

    const anchorLocal = getZonedDateParts(anchorUtc, timeZone);
    const startDateStr = `${anchorLocal.year}-${String(anchorLocal.month).padStart(2, '0')}-${String(anchorLocal.day).padStart(2, '0')}`;
    const lastDayUtc = new Date(
      Date.UTC(
        anchorLocal.year,
        anchorLocal.month - 1,
        anchorLocal.day + horizonDays - 1
      )
    );
    const endDateStr = `${lastDayUtc.getUTCFullYear()}-${String(lastDayUtc.getUTCMonth() + 1).padStart(2, '0')}-${String(lastDayUtc.getUTCDate()).padStart(2, '0')}`;

    const rangeStartUtc = getDayRangeUtc(startDateStr, timeZone).startUtc;
    const rangeEndUtc = getDayRangeUtc(endDateStr, timeZone).endUtc;

    const [rules, blocks, activeAppointments] = await Promise.all([
      this.prisma.schedulingAvailabilityRule.findMany({
        where: { organizationId },
      }),
      this.prisma.schedulingBlock.findMany({
        where: {
          organizationId,
          startsAt: { lt: rangeEndUtc },
          endsAt: { gt: rangeStartUtc },
        },
      }),
      this.prisma.appointment.findMany({
        where: {
          organizationId,
          status: { in: ACTIVE_APPOINTMENT_STATUSES },
          startsAt: { lt: rangeEndUtc },
          endsAt: { gt: rangeStartUtc },
          ...(query.excludeAppointmentId
            ? { id: { not: query.excludeAppointmentId } }
            : {}),
        },
        select: { startsAt: true, endsAt: true },
      }),
    ]);

    const slots = findNextAvailableSlots({
      anchorUtc,
      durationMinutes,
      limit,
      horizonDays,
      timeZone,
      rules,
      blocks,
      activeAppointments,
    });

    return {
      timeZone,
      durationMinutes,
      horizonDays,
      searchedFrom: anchorUtc.toISOString(),
      slots,
    };
  }

  async listAppointments(organizationId: string, filter: AppointmentFilterDto) {
    const where: Prisma.AppointmentWhereInput = { organizationId };

    if (filter.from && filter.to) {
      where.startsAt = { lt: new Date(filter.to) };
      where.endsAt = { gt: new Date(filter.from) };
    } else if (filter.from) {
      where.endsAt = { gt: new Date(filter.from) };
    } else if (filter.to) {
      where.startsAt = { lt: new Date(filter.to) };
    }

    if (filter.customerId) {
      where.OR = [
        { customerId: filter.customerId },
        { participants: { some: { customerId: filter.customerId } } },
      ];
    }

    if (filter.status && filter.status.length > 0) {
      where.status = { in: filter.status };
    }

    const items = await this.prisma.appointment.findMany({
      where,
      include: appointmentInclude,
      orderBy: { startsAt: 'asc' },
    });

    return items.map(item => this.transformAppointment(item));
  }

  async findOne(organizationId: string, id: string) {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, organizationId },
      include: appointmentInclude,
    });

    if (!appointment) {
      throw new NotFoundException('Agendamento não encontrado');
    }

    return this.transformAppointment(appointment);
  }

  async createAppointment(organizationId: string, dto: CreateAppointmentDto) {
    const customerIds = this.resolveCustomerIds(
      dto.customerIds,
      dto.customerId
    );
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);

    if (startsAt >= endsAt) {
      throw new BadRequestException(
        'O horário inicial deve ser anterior ao horário final'
      );
    }

    const created = await this.transactionManager.run(async tx => {
      const db = resolveDbClient(this.prisma, tx);

      await this.ensureCustomersBelongToOrg(organizationId, customerIds, tx);

      await this.ensureNoActiveOverlap(
        organizationId,
        startsAt,
        endsAt,
        undefined,
        tx
      );

      const isOverbook = await this.validateAvailabilityOrOverbook(
        organizationId,
        startsAt,
        endsAt,
        Boolean(dto.allowOutsideAvailability),
        tx
      );

      const created = await db.appointment.create({
        data: {
          organizationId,
          customerId: customerIds[0],
          startsAt,
          endsAt,
          notes: dto.notes?.trim() || null,
          isOverbook,
          status: AppointmentStatus.SCHEDULED,
          participants: {
            create: customerIds.map(cid => ({
              organizationId,
              customerId: cid,
              status: AppointmentStatus.SCHEDULED,
            })),
          },
        },
        select: { id: true },
      });
      return created.id;
    });

    const fullCreated = await this.prisma.appointment.findFirstOrThrow({
      where: { id: created, organizationId },
      include: appointmentInclude,
    });

    return this.transformAppointment(fullCreated);
  }

  async previewAppointmentSeries(
    organizationId: string,
    dto: PreviewAppointmentSeriesDto
  ) {
    const customerIds = this.resolveCustomerIds(
      dto.customerIds,
      dto.customerId
    );
    const organization =
      await this.organizationsRepository.findById(organizationId);
    if (!organization) {
      throw new NotFoundException('Organização não encontrada');
    }

    await this.ensureCustomersBelongToOrg(organizationId, customerIds);

    const timeZone = organization.schedulingTimeZone;
    const frequency = dto.frequency ?? AppointmentSeriesFrequency.WEEKLY;
    const monthlyMode =
      frequency === AppointmentSeriesFrequency.MONTHLY
        ? (dto.monthlyMode ?? AppointmentSeriesMonthlyMode.DAY_OF_MONTH)
        : null;
    const evaluation = await this.evaluateSeriesAgainstDatabase(
      organizationId,
      {
        startDate: dto.startDate,
        frequency,
        monthlyMode,
        weekdays: dto.weekdays,
        startTime: dto.startTime,
        durationMinutes: dto.durationMinutes,
        endType: dto.endType,
        occurrenceCount: dto.occurrenceCount,
        endDate: dto.endDate,
        timeZone,
        compensateSkippedConflicts: dto.compensateSkippedConflicts,
      }
    );

    return {
      timeZone,
      occurrences: evaluation.occurrences.map(item => ({
        date: item.date,
        startsAt: item.startsAt.toISOString(),
        endsAt: item.endsAt.toISOString(),
        status: item.status,
        conflictCustomerName: item.conflictCustomerName,
        blockedReason: item.blockedReason,
        outsideAvailabilityReason: item.outsideAvailabilityReason,
        isCompensated: item.isCompensated,
      })),
      summary: evaluation.summary,
    };
  }

  async createAppointmentSeries(
    organizationId: string,
    dto: CreateAppointmentSeriesDto
  ) {
    const customerIds = this.resolveCustomerIds(
      dto.customerIds,
      dto.customerId
    );
    const organization =
      await this.organizationsRepository.findById(organizationId);
    if (!organization) {
      throw new NotFoundException('Organização não encontrada');
    }

    const timeZone = organization.schedulingTimeZone;
    const frequency = dto.frequency ?? AppointmentSeriesFrequency.WEEKLY;
    const monthlyMode =
      frequency === AppointmentSeriesFrequency.MONTHLY
        ? (dto.monthlyMode ?? AppointmentSeriesMonthlyMode.DAY_OF_MONTH)
        : null;
    const normalizedWeekdays = normalizeWeekdays(dto.weekdays, frequency);
    const billingMode = dto.billing?.mode ?? AppointmentSeriesBillingMode.NONE;

    if (
      customerIds.length > 1 &&
      (billingMode === AppointmentSeriesBillingMode.SINGLE_PACKAGE ||
        billingMode === AppointmentSeriesBillingMode.PERIODIC_RECURRENCE)
    ) {
      throw new BadRequestException(
        'Cobrança de pacote único ou periódica está disponível apenas para séries com 1 cliente. Para múltiplos clientes, utilize "Sem cobrança agora" ou "1 conta por sessão".'
      );
    }

    this.validateSeriesBillingInput(billingMode, dto.billing);

    const result = await this.transactionManager.runBatch(async tx => {
      const db = resolveDbClient(this.prisma, tx);

      await this.ensureCustomersBelongToOrg(organizationId, customerIds, tx);
      if (dto.billing?.categoryId) {
        await this.ownershipValidator.ensureCategoryBelongsToOrg(
          organizationId,
          dto.billing.categoryId,
          tx
        );
      }
      if (dto.billing?.tagIds?.length) {
        await this.ownershipValidator.ensureTagsBelongToOrg(
          organizationId,
          dto.billing.tagIds,
          tx
        );
      }

      const evaluation = await this.evaluateSeriesAgainstDatabase(
        organizationId,
        {
          startDate: dto.startDate,
          frequency,
          monthlyMode,
          weekdays: normalizedWeekdays,
          startTime: dto.startTime,
          durationMinutes: dto.durationMinutes,
          endType: dto.endType,
          occurrenceCount: dto.occurrenceCount,
          endDate: dto.endDate,
          timeZone,
          compensateSkippedConflicts: dto.compensateSkippedConflicts,
        },
        tx
      );

      const toCreate = this.resolveOccurrencesToPersist(
        evaluation.occurrences,
        {
          skipConflicts: Boolean(dto.skipConflicts),
          overbookDates: new Set(dto.overbookDates ?? []),
          skippedDates: new Set(dto.skippedDates ?? []),
        }
      );

      const startParts = parseIsoDateParts(dto.startDate);
      const startDateUtc = new Date(
        Date.UTC(startParts.year, startParts.month - 1, startParts.day)
      );
      const lastOccurrenceDate = toCreate[toCreate.length - 1].date;
      const endParts = parseIsoDateParts(
        dto.endType === AppointmentSeriesEndType.UNTIL_DATE && dto.endDate
          ? dto.endDate
          : lastOccurrenceDate
      );
      const endDateUtc = new Date(
        Date.UTC(endParts.year, endParts.month - 1, endParts.day)
      );

      const series = await db.appointmentSeries.create({
        data: {
          organizationId,
          customerId: customerIds[0],
          frequency,
          monthlyMode,
          weekdays: normalizedWeekdays,
          startTime: dto.startTime,
          durationMinutes: dto.durationMinutes,
          timezone: timeZone,
          startDate: startDateUtc,
          endType: dto.endType,
          endDate: endDateUtc,
          plannedOccurrences: toCreate.length,
          notes: dto.notes?.trim() || null,
          billingMode,
        },
      });

      await db.appointmentSeriesCustomer.createMany({
        data: customerIds.map(cid => ({
          id: randomUUID(),
          organizationId,
          seriesId: series.id,
          customerId: cid,
        })),
      });

      const notes = dto.notes?.trim() || null;
      const plannedAppointments = toCreate.map((occ, i) => {
        const appointmentId = randomUUID();
        return {
          id: appointmentId,
          organizationId,
          customerId: customerIds[0],
          seriesId: series.id,
          seriesOccurrenceIndex: i + 1,
          startsAt: occ.startsAt,
          endsAt: occ.endsAt,
          notes,
          isOverbook: occ.isOverbook,
          status: AppointmentStatus.SCHEDULED,
          participants: customerIds.map(cid => ({
            id: randomUUID(),
            organizationId,
            appointmentId,
            customerId: cid,
            status: AppointmentStatus.SCHEDULED,
          })),
        };
      });

      await db.appointment.createMany({
        data: plannedAppointments.map(({ participants: _p, ...data }) => data),
      });

      await db.appointmentParticipant.createMany({
        data: plannedAppointments.flatMap(a => a.participants),
      });

      if (billingMode !== AppointmentSeriesBillingMode.NONE && dto.billing) {
        await this.createSeriesBillingInTransaction(
          tx,
          organizationId,
          customerIds[0],
          series.id,
          timeZone,
          plannedAppointments,
          dto.billing
        );
      }

      const refreshedSeries =
        billingMode !== AppointmentSeriesBillingMode.NONE
          ? await db.appointmentSeries.findFirst({
              where: { id: series.id, organizationId },
              select: seriesSummarySelect,
            })
          : null;

      return {
        series: refreshedSeries ?? series,
        appointmentIds: plannedAppointments.map(a => a.id),
      };
    });

    const createdAppointments = await this.prisma.appointment.findMany({
      where: {
        organizationId,
        id: { in: result.appointmentIds },
      },
      include: appointmentInclude,
      orderBy: { startsAt: 'asc' },
    });

    return {
      series: this.transformSeriesSummary(result.series),
      createdCount: createdAppointments.length,
      appointments: createdAppointments.map(item =>
        this.transformAppointment(item)
      ),
    };
  }

  async getAppointmentSeries(organizationId: string, id: string) {
    const series = await this.prisma.appointmentSeries.findFirst({
      where: { id, organizationId },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
          },
        },
        receivable: {
          select: {
            id: true,
            amount: true,
            receivedAmount: true,
            status: true,
            totalInstallments: true,
          },
        },
        accountRecurrence: {
          select: {
            id: true,
            amount: true,
            frequency: true,
            status: true,
            startDueDate: true,
            nextOccurrenceDate: true,
          },
        },
        appointments: {
          orderBy: { startsAt: 'asc' },
          include: appointmentInclude,
        },
      },
    });

    if (!series) {
      throw new NotFoundException('Série de agendamentos não encontrada');
    }

    return {
      ...this.transformSeriesSummary(series),
      customer: series.customer,
      appointments: series.appointments.map(item =>
        this.transformAppointment(item)
      ),
    };
  }

  async previewExtendAppointmentSeries(
    organizationId: string,
    seriesId: string,
    dto: PreviewExtendAppointmentSeriesDto
  ) {
    const { series, nextStartDate } = await this.getSeriesForExtension(
      organizationId,
      seriesId
    );

    const evaluation = await this.evaluateSeriesAgainstDatabase(
      organizationId,
      {
        startDate: nextStartDate,
        anchorDate: series.startDate.toISOString().slice(0, 10),
        frequency: series.frequency,
        monthlyMode: series.monthlyMode,
        weekdays: series.weekdays,
        startTime: series.startTime,
        durationMinutes: series.durationMinutes,
        endType: dto.endType,
        occurrenceCount: dto.occurrenceCount,
        endDate: dto.endDate,
        timeZone: series.timezone,
        compensateSkippedConflicts: dto.compensateSkippedConflicts,
      }
    );

    return {
      seriesId: series.id,
      nextStartDate,
      timeZone: series.timezone,
      occurrences: evaluation.occurrences.map(item => ({
        date: item.date,
        startsAt: item.startsAt.toISOString(),
        endsAt: item.endsAt.toISOString(),
        status: item.status,
        conflictCustomerName: item.conflictCustomerName,
        blockedReason: item.blockedReason,
        outsideAvailabilityReason: item.outsideAvailabilityReason,
        isCompensated: item.isCompensated,
      })),
      summary: evaluation.summary,
    };
  }

  async extendAppointmentSeries(
    organizationId: string,
    seriesId: string,
    dto: ExtendAppointmentSeriesDto
  ) {
    const result = await this.transactionManager.runBatch(async tx => {
      const db = resolveDbClient(this.prisma, tx);
      const { series, nextStartDate, lastIndex } =
        await this.getSeriesForExtension(organizationId, seriesId, tx);

      const evaluation = await this.evaluateSeriesAgainstDatabase(
        organizationId,
        {
          startDate: nextStartDate,
          anchorDate: series.startDate.toISOString().slice(0, 10),
          frequency: series.frequency,
          monthlyMode: series.monthlyMode,
          weekdays: series.weekdays,
          startTime: series.startTime,
          durationMinutes: series.durationMinutes,
          endType: dto.endType,
          occurrenceCount: dto.occurrenceCount,
          endDate: dto.endDate,
          timeZone: series.timezone,
          compensateSkippedConflicts: dto.compensateSkippedConflicts,
        },
        tx
      );

      const toCreate = this.resolveOccurrencesToPersist(
        evaluation.occurrences,
        {
          skipConflicts: Boolean(dto.skipConflicts),
          overbookDates: new Set(dto.overbookDates ?? []),
          skippedDates: new Set(dto.skippedDates ?? []),
        }
      );

      const lastDate = toCreate[toCreate.length - 1].date;
      const lastParts = parseIsoDateParts(lastDate);
      const newEndDate = new Date(
        Date.UTC(lastParts.year, lastParts.month - 1, lastParts.day)
      );

      const updatedSeries = await db.appointmentSeries.update({
        where: { id: series.id },
        data: {
          plannedOccurrences: lastIndex + toCreate.length,
          endDate: newEndDate,
        },
        select: seriesSummarySelect,
      });

      const seriesCustomerIds =
        series.customers && series.customers.length > 0
          ? series.customers.map(c => c.customerId)
          : [series.customerId];

      const plannedAppointments = toCreate.map((occ, i) => {
        const appointmentId = randomUUID();
        return {
          id: appointmentId,
          organizationId,
          customerId: seriesCustomerIds[0],
          seriesId: series.id,
          seriesOccurrenceIndex: lastIndex + i + 1,
          startsAt: occ.startsAt,
          endsAt: occ.endsAt,
          notes: series.notes,
          isOverbook: occ.isOverbook,
          status: AppointmentStatus.SCHEDULED,
          participants: seriesCustomerIds.map(cid => ({
            id: randomUUID(),
            organizationId,
            appointmentId,
            customerId: cid,
            status: AppointmentStatus.SCHEDULED,
          })),
        };
      });

      await db.appointment.createMany({
        data: plannedAppointments.map(({ participants: _p, ...data }) => data),
      });

      await db.appointmentParticipant.createMany({
        data: plannedAppointments.flatMap(a => a.participants),
      });

      return {
        series: updatedSeries,
        appointmentIds: plannedAppointments.map(a => a.id),
      };
    });

    const createdAppointments = await this.prisma.appointment.findMany({
      where: {
        organizationId,
        id: { in: result.appointmentIds },
      },
      include: appointmentInclude,
      orderBy: { startsAt: 'asc' },
    });

    return {
      series: this.transformSeriesSummary(result.series),
      createdCount: createdAppointments.length,
      appointments: createdAppointments.map(item =>
        this.transformAppointment(item)
      ),
    };
  }

  async updateAppointment(
    organizationId: string,
    id: string,
    dto: UpdateAppointmentDto
  ) {
    const scope = dto.scope ?? AppointmentMutationScope.SINGLE;
    const runTx =
      scope === AppointmentMutationScope.THIS_AND_FOLLOWING
        ? this.transactionManager.runBatch.bind(this.transactionManager)
        : this.transactionManager.run.bind(this.transactionManager);

    const result = await runTx(async tx => {
      const db = resolveDbClient(this.prisma, tx);

      const existing = await db.appointment.findFirst({
        where: { id, organizationId },
      });

      if (!existing) {
        throw new NotFoundException('Agendamento não encontrado');
      }

      const nextCustomerIds =
        dto.customerIds !== undefined || dto.customerId !== undefined
          ? this.resolveCustomerIds(dto.customerIds, dto.customerId)
          : null;

      if (nextCustomerIds) {
        await this.ensureCustomersBelongToOrg(
          organizationId,
          nextCustomerIds,
          tx
        );
      }

      const nextStartsAt = dto.startsAt
        ? new Date(dto.startsAt)
        : existing.startsAt;
      const nextEndsAt = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;

      if (nextStartsAt >= nextEndsAt) {
        throw new BadRequestException(
          'O horário inicial deve ser anterior ao horário final'
        );
      }

      const timeChanged =
        nextStartsAt.getTime() !== existing.startsAt.getTime() ||
        nextEndsAt.getTime() !== existing.endsAt.getTime();

      if (
        scope === AppointmentMutationScope.THIS_AND_FOLLOWING &&
        existing.seriesId
      ) {
        const targets = await db.appointment.findMany({
          where: {
            organizationId,
            seriesId: existing.seriesId,
            startsAt: { gte: existing.startsAt },
            status: { in: MUTABLE_FUTURE_SERIES_STATUSES },
          },
          orderBy: { startsAt: 'asc' },
        });

        const organization = await db.organization.findUnique({
          where: { id: organizationId },
          select: { schedulingTimeZone: true },
        });
        const timeZone =
          organization?.schedulingTimeZone ?? 'America/Sao_Paulo';
        const targetLocalTime = getZonedDateParts(nextStartsAt, timeZone);
        const nextDurationMs = nextEndsAt.getTime() - nextStartsAt.getTime();
        const targetIds = targets.map(t => t.id);

        const plannedUpdates: Array<{
          id: string;
          startsAt: Date;
          endsAt: Date;
          isOverbook: boolean;
        }> = [];

        for (const item of targets) {
          let itemStartsAt = item.startsAt;
          let itemEndsAt = item.endsAt;
          let itemOverbook = item.isOverbook;

          if (timeChanged) {
            if (item.id === existing.id) {
              itemStartsAt = nextStartsAt;
              itemEndsAt = nextEndsAt;
            } else {
              const itemLocal = getZonedDateParts(item.startsAt, timeZone);
              itemStartsAt = zonedLocalToUtc(
                itemLocal.year,
                itemLocal.month,
                itemLocal.day,
                targetLocalTime.hour,
                targetLocalTime.minute,
                timeZone
              );
              itemEndsAt = new Date(itemStartsAt.getTime() + nextDurationMs);
            }

            await this.ensureNoActiveOverlapExcludingIds(
              organizationId,
              itemStartsAt,
              itemEndsAt,
              targetIds,
              tx
            );

            itemOverbook = await this.validateAvailabilityOrOverbook(
              organizationId,
              itemStartsAt,
              itemEndsAt,
              Boolean(dto.allowOutsideAvailability),
              tx
            );
          }

          plannedUpdates.push({
            id: item.id,
            startsAt: itemStartsAt,
            endsAt: itemEndsAt,
            isOverbook: itemOverbook,
          });
        }

        let updatedTarget: AppointmentWithRelations | null = null;
        for (const plan of plannedUpdates) {
          if (nextCustomerIds) {
            await this.syncAppointmentParticipants(
              db,
              organizationId,
              plan.id,
              nextCustomerIds
            );
          }

          const updated = await db.appointment.update({
            where: { id: plan.id },
            data: {
              ...(nextCustomerIds ? { customerId: nextCustomerIds[0] } : {}),
              ...(dto.startsAt !== undefined || dto.endsAt !== undefined
                ? { startsAt: plan.startsAt, endsAt: plan.endsAt }
                : {}),
              ...(dto.notes !== undefined
                ? { notes: dto.notes?.trim() || null }
                : {}),
              isOverbook: plan.isOverbook,
            },
            include: appointmentInclude,
          });
          if (plan.id === existing.id) {
            updatedTarget = updated;
          }
        }

        if (!updatedTarget) {
          updatedTarget = await db.appointment.findFirstOrThrow({
            where: { id: existing.id, organizationId },
            include: appointmentInclude,
          });
        }

        return {
          appointment: updatedTarget,
          affectedCount: plannedUpdates.length,
        };
      }

      let nextIsOverbook = existing.isOverbook;

      if (timeChanged && existing.status !== AppointmentStatus.CANCELLED) {
        await this.ensureNoActiveOverlap(
          organizationId,
          nextStartsAt,
          nextEndsAt,
          existing.id,
          tx
        );

        nextIsOverbook = await this.validateAvailabilityOrOverbook(
          organizationId,
          nextStartsAt,
          nextEndsAt,
          Boolean(dto.allowOutsideAvailability),
          tx
        );
      }

      if (nextCustomerIds) {
        await this.syncAppointmentParticipants(
          db,
          organizationId,
          existing.id,
          nextCustomerIds
        );
      }

      const updated = await db.appointment.update({
        where: { id: existing.id },
        data: {
          ...(nextCustomerIds ? { customerId: nextCustomerIds[0] } : {}),
          ...(dto.startsAt !== undefined ? { startsAt: nextStartsAt } : {}),
          ...(dto.endsAt !== undefined ? { endsAt: nextEndsAt } : {}),
          ...(dto.notes !== undefined
            ? { notes: dto.notes?.trim() || null }
            : {}),
          isOverbook: nextIsOverbook,
        },
        include: appointmentInclude,
      });

      return { appointment: updated, affectedCount: 1 };
    });

    return {
      ...this.transformAppointment(result.appointment),
      affectedCount: result.affectedCount,
    };
  }

  async updateStatus(
    organizationId: string,
    id: string,
    dto: UpdateAppointmentStatusDto
  ) {
    const scope = dto.scope ?? AppointmentMutationScope.SINGLE;
    const runTx =
      scope === AppointmentMutationScope.THIS_AND_FOLLOWING
        ? this.transactionManager.runBatch.bind(this.transactionManager)
        : this.transactionManager.run.bind(this.transactionManager);

    const result = await runTx(async tx => {
      const db = resolveDbClient(this.prisma, tx);

      const existing = await db.appointment.findFirst({
        where: { id, organizationId },
      });

      if (!existing) {
        throw new NotFoundException('Agendamento não encontrado');
      }

      if (
        dto.status === AppointmentStatus.NO_SHOW &&
        existing.startsAt.getTime() > Date.now()
      ) {
        throw new BadRequestException(
          'Não é possível marcar falta para um agendamento futuro. Utilize o cancelamento.'
        );
      }

      if (
        scope === AppointmentMutationScope.THIS_AND_FOLLOWING &&
        existing.seriesId &&
        dto.status === AppointmentStatus.CANCELLED
      ) {
        const now = new Date();
        const reason = dto.cancelReason?.trim() || null;

        const targets = await db.appointment.findMany({
          where: {
            organizationId,
            seriesId: existing.seriesId,
            startsAt: { gte: existing.startsAt },
            status: { in: MUTABLE_FUTURE_SERIES_STATUSES },
          },
          select: { id: true },
        });

        const targetIds = targets.map(t => t.id);
        if (targetIds.length > 0) {
          await db.appointment.updateMany({
            where: {
              id: { in: targetIds },
              organizationId,
            },
            data: {
              status: AppointmentStatus.CANCELLED,
              cancelledAt: now,
              cancelReason: reason,
            },
          });
          if (db.appointmentParticipant?.updateMany) {
            await db.appointmentParticipant.updateMany({
              where: {
                appointmentId: { in: targetIds },
                organizationId,
                status: { in: MUTABLE_FUTURE_SERIES_STATUSES },
              },
              data: {
                status: AppointmentStatus.CANCELLED,
                cancelledAt: now,
                cancelReason: reason,
              },
            });
          }
        }

        const refreshed = await db.appointment.findFirstOrThrow({
          where: { id: existing.id, organizationId },
          include: appointmentInclude,
        });

        return {
          appointment: refreshed,
          affectedCount: targetIds.length,
        };
      }

      const isReopeningToActive =
        existing.status === AppointmentStatus.CANCELLED &&
        ACTIVE_APPOINTMENT_STATUSES.includes(dto.status);

      if (isReopeningToActive) {
        await this.ensureNoActiveOverlap(
          organizationId,
          existing.startsAt,
          existing.endsAt,
          existing.id,
          tx
        );
      }

      const isCancelling = dto.status === AppointmentStatus.CANCELLED;
      const now = new Date();
      const cancelReason = isCancelling
        ? dto.cancelReason?.trim() || null
        : null;

      if (db.appointmentParticipant?.findMany) {
        const currentParticipants = await db.appointmentParticipant.findMany({
          where: { appointmentId: existing.id, organizationId },
          select: { id: true, status: true },
        });
        if (currentParticipants.length <= 1 || isCancelling) {
          await db.appointmentParticipant.updateMany({
            where: {
              appointmentId: existing.id,
              organizationId,
              ...(isCancelling
                ? { status: { in: MUTABLE_FUTURE_SERIES_STATUSES } }
                : {}),
            },
            data: {
              status: dto.status,
              cancelledAt: isCancelling ? now : null,
              cancelReason,
            },
          });
        }
      }

      const updated = await db.appointment.update({
        where: { id: existing.id },
        data: {
          status: dto.status,
          cancelledAt: isCancelling ? now : null,
          cancelReason,
        },
        include: appointmentInclude,
      });

      return { appointment: updated, affectedCount: 1 };
    });

    return {
      ...this.transformAppointment(result.appointment),
      affectedCount: result.affectedCount,
    };
  }

  async updateParticipantStatus(
    organizationId: string,
    appointmentId: string,
    participantId: string,
    dto: UpdateAppointmentParticipantStatusDto
  ) {
    const result = await this.transactionManager.run(async tx => {
      const db = resolveDbClient(this.prisma, tx);

      const appointment = await db.appointment.findFirst({
        where: { id: appointmentId, organizationId },
        include: {
          participants: {
            select: { id: true, status: true },
          },
        },
      });

      if (!appointment) {
        throw new NotFoundException('Agendamento não encontrado');
      }

      const participant = appointment.participants.find(
        p => p.id === participantId
      );
      if (!participant) {
        throw new NotFoundException(
          'Participante não encontrado neste agendamento'
        );
      }

      if (
        dto.status === AppointmentStatus.NO_SHOW &&
        appointment.startsAt.getTime() > Date.now()
      ) {
        throw new BadRequestException(
          'Não é possível marcar falta para um agendamento futuro. Utilize o cancelamento.'
        );
      }

      const isCancelling = dto.status === AppointmentStatus.CANCELLED;
      const now = new Date();
      const cancelReason = isCancelling
        ? dto.cancelReason?.trim() || null
        : null;

      await db.appointmentParticipant.update({
        where: { id: participant.id },
        data: {
          status: dto.status,
          cancelledAt: isCancelling ? now : null,
          cancelReason,
        },
      });

      if (appointment.participants.length <= 1) {
        await db.appointment.update({
          where: { id: appointment.id },
          data: {
            status: dto.status,
            cancelledAt: isCancelling ? now : null,
            cancelReason,
          },
        });
      }

      return db.appointment.findFirstOrThrow({
        where: { id: appointment.id, organizationId },
        include: appointmentInclude,
      });
    });

    return this.transformAppointment(result);
  }

  private async evaluateSeriesAgainstDatabase(
    organizationId: string,
    params: {
      startDate: string;
      anchorDate?: string;
      frequency?: AppointmentSeriesFrequency;
      monthlyMode?: AppointmentSeriesMonthlyMode | null;
      weekdays?: number[];
      startTime: string;
      durationMinutes: number;
      endType: AppointmentSeriesEndType;
      occurrenceCount?: number;
      endDate?: string;
      timeZone: string;
      compensateSkippedConflicts?: boolean;
    },
    tx?: TransactionContext
  ) {
    const db = resolveDbClient(this.prisma, tx);
    const { rangeStartUtc, rangeEndUtc } = computeSeriesSearchWindow(params);

    const rulesQuery = () =>
      db.schedulingAvailabilityRule.findMany({
        where: { organizationId },
      });
    const blocksQuery = () =>
      db.schedulingBlock.findMany({
        where: {
          organizationId,
          startsAt: { lt: rangeEndUtc },
          endsAt: { gt: rangeStartUtc },
        },
      });
    const activeAppointmentsQuery = () =>
      db.appointment.findMany({
        where: {
          organizationId,
          status: { in: ACTIVE_APPOINTMENT_STATUSES },
          startsAt: { lt: rangeEndUtc },
          endsAt: { gt: rangeStartUtc },
        },
        select: {
          id: true,
          startsAt: true,
          endsAt: true,
          customer: { select: { name: true } },
        },
      });

    const [rules, blocks, activeAppointments] = tx
      ? [
          await rulesQuery(),
          await blocksQuery(),
          await activeAppointmentsQuery(),
        ]
      : await Promise.all([
          rulesQuery(),
          blocksQuery(),
          activeAppointmentsQuery(),
        ]);

    return evaluateSeriesOccurrences({
      ...params,
      rules,
      blocks,
      activeAppointments: activeAppointments.map(item => ({
        id: item.id,
        startsAt: item.startsAt,
        endsAt: item.endsAt,
        customerName: item.customer.name,
      })),
    });
  }

  private resolveOccurrencesToPersist(
    occurrences: EvaluatedSeriesOccurrence[],
    options: {
      skipConflicts: boolean;
      overbookDates: Set<string>;
      skippedDates: Set<string>;
    }
  ): Array<{
    date: string;
    startsAt: Date;
    endsAt: Date;
    isOverbook: boolean;
  }> {
    const conflicts: EvaluatedSeriesOccurrence[] = [];
    const unconfirmedOverbooks: EvaluatedSeriesOccurrence[] = [];
    const resolved: Array<{
      date: string;
      startsAt: Date;
      endsAt: Date;
      isOverbook: boolean;
    }> = [];

    for (const occ of occurrences) {
      if (options.skippedDates.has(occ.date)) {
        continue;
      }

      if (occ.status === 'CONFLICT') {
        if (options.skipConflicts) {
          continue;
        }
        conflicts.push(occ);
        continue;
      }

      if (occ.status === 'OUTSIDE_AVAILABILITY') {
        if (!options.overbookDates.has(occ.date)) {
          unconfirmedOverbooks.push(occ);
          continue;
        }
        resolved.push({
          date: occ.date,
          startsAt: occ.startsAt,
          endsAt: occ.endsAt,
          isOverbook: true,
        });
        continue;
      }

      resolved.push({
        date: occ.date,
        startsAt: occ.startsAt,
        endsAt: occ.endsAt,
        isOverbook: false,
      });
    }

    if (conflicts.length > 0) {
      const dates = conflicts.map(c => c.date).join(', ');
      throw new ConflictException({
        code: 'SERIES_CONFLICTS',
        message: `Existem conflitos de horário com agendamentos ativos nas datas: ${dates}. Pule os conflitos ou ajuste o horário para prosseguir.`,
        conflictDates: conflicts.map(c => c.date),
      });
    }

    if (unconfirmedOverbooks.length > 0) {
      const dates = unconfirmedOverbooks.map(c => c.date).join(', ');
      throw new UnprocessableEntityException({
        code: 'SERIES_OUTSIDE_AVAILABILITY',
        message: `Existem datas fora do expediente ou sobre bloqueios (${dates}). Confirme como encaixe ou pule essas datas para prosseguir.`,
        outsideDates: unconfirmedOverbooks.map(c => c.date),
      });
    }

    if (resolved.length === 0) {
      throw new BadRequestException(
        'Nenhuma data válida restou para criar na série. Ajuste os dias da semana, o horário ou o período.'
      );
    }

    return resolved;
  }

  private async getSeriesForExtension(
    organizationId: string,
    seriesId: string,
    tx?: TransactionContext
  ) {
    const db = resolveDbClient(this.prisma, tx);
    const series = await db.appointmentSeries.findFirst({
      where: { id: seriesId, organizationId },
      include: {
        customers: {
          select: { customerId: true },
          orderBy: { createdAt: 'asc' },
        },
        appointments: {
          orderBy: { startsAt: 'desc' },
          take: 1,
          select: {
            startsAt: true,
            seriesOccurrenceIndex: true,
          },
        },
      },
    });

    if (!series) {
      throw new NotFoundException('Série de agendamentos não encontrada');
    }

    const lastAppointment = series.appointments[0];
    let lastDateStr: string;
    if (lastAppointment) {
      const local = getZonedDateParts(
        lastAppointment.startsAt,
        series.timezone
      );
      lastDateStr = `${local.year}-${String(local.month).padStart(2, '0')}-${String(local.day).padStart(2, '0')}`;
    } else {
      const refDate = series.endDate ?? series.startDate;
      lastDateStr = refDate.toISOString().slice(0, 10);
    }

    const nextStartDate = addCalendarDays(lastDateStr, 1);
    const lastIndex =
      lastAppointment?.seriesOccurrenceIndex ?? series.plannedOccurrences;

    return { series, nextStartDate, lastIndex };
  }

  private async ensureNoActiveOverlapExcludingIds(
    organizationId: string,
    startsAt: Date,
    endsAt: Date,
    excludeIds: string[],
    tx?: TransactionContext
  ) {
    const db = resolveDbClient(this.prisma, tx);

    const conflict = await db.appointment.findFirst({
      where: {
        organizationId,
        status: { in: ACTIVE_APPOINTMENT_STATUSES },
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
        ...(excludeIds.length > 0 ? { id: { notIn: excludeIds } } : {}),
      },
      include: { customer: { select: { name: true } } },
    });

    if (conflict) {
      throw new ConflictException(
        `Já existe um agendamento ativo neste horário (${conflict.customer.name})`
      );
    }
  }

  private async ensureNoActiveOverlap(
    organizationId: string,
    startsAt: Date,
    endsAt: Date,
    excludeId?: string,
    tx?: TransactionContext
  ) {
    const db = resolveDbClient(this.prisma, tx);

    const conflict = await db.appointment.findFirst({
      where: {
        organizationId,
        status: { in: ACTIVE_APPOINTMENT_STATUSES },
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      include: { customer: { select: { name: true } } },
    });

    if (conflict) {
      throw new ConflictException(
        `Já existe um agendamento ativo neste horário (${conflict.customer.name})`
      );
    }
  }

  private async validateAvailabilityOrOverbook(
    organizationId: string,
    startsAt: Date,
    endsAt: Date,
    allowOutsideAvailability: boolean,
    tx?: TransactionContext
  ): Promise<boolean> {
    const db = resolveDbClient(this.prisma, tx);

    const orgQuery = () =>
      db.organization.findUnique({
        where: { id: organizationId },
        select: { schedulingTimeZone: true },
      });
    const rulesQuery = () =>
      db.schedulingAvailabilityRule.findMany({
        where: { organizationId },
      });
    const blocksQuery = () =>
      db.schedulingBlock.findMany({
        where: {
          organizationId,
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
      });

    const [organization, rules, blocks] = tx
      ? [await orgQuery(), await rulesQuery(), await blocksQuery()]
      : await Promise.all([orgQuery(), rulesQuery(), blocksQuery()]);

    const timeZone = organization?.schedulingTimeZone ?? 'America/Sao_Paulo';
    const evaluation = evaluateSlotAvailability({
      startsAt,
      endsAt,
      timeZone,
      rules,
      blocks,
    });

    const isOutside = !evaluation.withinRules || Boolean(evaluation.blockedBy);
    if (!isOutside) {
      return false;
    }

    if (!allowOutsideAvailability) {
      const reason = evaluation.blockedBy
        ? evaluation.blockedBy.reason
          ? `O horário selecionado possui um bloqueio de não atendimento (${evaluation.blockedBy.reason}). Confirme como encaixe para prosseguir.`
          : 'O horário selecionado possui um bloqueio de não atendimento. Confirme como encaixe para prosseguir.'
        : 'O horário selecionado está fora do expediente configurado. Confirme como encaixe para prosseguir.';

      throw new UnprocessableEntityException({
        code: 'OUTSIDE_AVAILABILITY',
        message: reason,
        blockedReason: evaluation.blockedBy?.reason ?? null,
      });
    }

    return true;
  }

  private validateSeriesBillingInput(
    mode: AppointmentSeriesBillingMode,
    billing?: CreateAppointmentSeriesDto['billing']
  ) {
    if (mode === AppointmentSeriesBillingMode.NONE) {
      return;
    }
    if (!billing || !billing.amount || billing.amount <= 0) {
      throw new BadRequestException(
        'Informe um valor positivo para a cobrança da série'
      );
    }

    if (mode === AppointmentSeriesBillingMode.SINGLE_PACKAGE) {
      const installmentCount = billing.installmentCount ?? 1;
      if (!billing.dueDates || billing.dueDates.length !== installmentCount) {
        throw new BadRequestException(
          `Informe exatamente ${installmentCount} data(s) de vencimento para a cobrança do pacote`
        );
      }
      if (!this.createReceivableUseCase) {
        throw new BadRequestException(
          'Serviço de contas a receber indisponível para gerar a cobrança da série'
        );
      }
    }

    if (mode === AppointmentSeriesBillingMode.PER_APPOINTMENT) {
      if (!this.createReceivableUseCase) {
        throw new BadRequestException(
          'Serviço de contas a receber indisponível para gerar as cobranças por sessão'
        );
      }
    }

    if (mode === AppointmentSeriesBillingMode.PERIODIC_RECURRENCE) {
      if (!billing.firstDueDate || !billing.recurrence) {
        throw new BadRequestException(
          'Informe o primeiro vencimento e a regra de recorrência para a cobrança periódica'
        );
      }
      if (!this.createRecurrenceUseCase) {
        throw new BadRequestException(
          'Serviço de recorrências indisponível para gerar a cobrança periódica'
        );
      }
    }
  }

  private async createSeriesBillingInTransaction(
    tx: TransactionContext,
    organizationId: string,
    customerId: string,
    seriesId: string,
    timeZone: string,
    appointments: Array<{
      id: string;
      seriesOccurrenceIndex: number;
      startsAt: Date;
      participants: Array<{ id: string; customerId: string }>;
    }>,
    billing: NonNullable<CreateAppointmentSeriesDto['billing']>
  ) {
    if (
      billing.mode === AppointmentSeriesBillingMode.SINGLE_PACKAGE &&
      this.createReceivableUseCase
    ) {
      await this.createReceivableUseCase.executeInTransaction(
        tx,
        organizationId,
        {
          customerId,
          categoryId: billing.categoryId,
          tagIds: billing.tagIds,
          amount: billing.amount!,
          notes: billing.notes,
          installmentCount: billing.installmentCount ?? 1,
          dueDates: billing.dueDates!,
          appointmentSeriesId: seriesId,
        }
      );
      return;
    }

    if (
      billing.mode === AppointmentSeriesBillingMode.PERIODIC_RECURRENCE &&
      this.createRecurrenceUseCase
    ) {
      await this.createRecurrenceUseCase.executeInTransaction(tx, {
        organizationId,
        accountType: RecurrenceAccountType.RECEIVABLE,
        customerId,
        categoryId: billing.categoryId,
        tagIds: billing.tagIds,
        amount: billing.amount!,
        notes: billing.notes,
        firstDueDate: billing.firstDueDate!,
        appointmentSeriesId: seriesId,
        recurrence: billing.recurrence!,
      });
      return;
    }

    if (
      billing.mode === AppointmentSeriesBillingMode.PER_APPOINTMENT &&
      this.createReceivableUseCase
    ) {
      const db = resolveDbClient(this.prisma, tx);
      const amountDecimal = MoneyUtils.toDecimal(billing.amount!);
      const tagIds = billing.tagIds ? [...new Set(billing.tagIds)] : [];

      const receivableRows: Prisma.ReceivableCreateManyInput[] = [];
      const installmentRows: Prisma.ReceivableInstallmentCreateManyInput[] = [];
      const tagRows: Prisma.ReceivableTagCreateManyInput[] = [];

      for (const appt of appointments) {
        const local = getZonedDateParts(appt.startsAt, timeZone);
        const dueDate = parseDateOnly(
          `${local.year}-${String(local.month).padStart(2, '0')}-${String(local.day).padStart(2, '0')}`
        );
        const note =
          billing.notes ||
          `Sessão ${appt.seriesOccurrenceIndex}/${appointments.length}`.trim();
        const targets =
          appt.participants.length > 0
            ? appt.participants
            : [{ id: null as string | null, customerId }];

        for (const target of targets) {
          const receivableId = randomUUID();
          receivableRows.push({
            id: receivableId,
            organizationId,
            customerId: target.customerId,
            categoryId: billing.categoryId ?? null,
            appointmentId: appt.id,
            appointmentParticipantId: target.id,
            amount: amountDecimal,
            notes: note,
            totalInstallments: 1,
            status: AccountStatus.PENDING,
          });
          installmentRows.push({
            organizationId,
            receivableId,
            installmentNumber: 1,
            totalInstallments: 1,
            amount: amountDecimal,
            receivedAmount: MoneyUtils.toDecimal(0),
            dueDate,
            status: AccountStatus.PENDING,
          });
          for (const tagId of tagIds) {
            tagRows.push({ receivableId, tagId });
          }
        }
      }

      if (receivableRows.length > 0) {
        await db.receivable.createMany({ data: receivableRows });
        await db.receivableInstallment.createMany({ data: installmentRows });
        if (tagRows.length > 0) {
          await db.receivableTag.createMany({
            data: tagRows,
            skipDuplicates: true,
          });
        }
      }
    }
  }

  private resolveCustomerIds(
    customerIds?: string[],
    customerId?: string
  ): string[] {
    const raw =
      Array.isArray(customerIds) && customerIds.length > 0
        ? customerIds
        : customerId
          ? [customerId]
          : [];
    const unique = Array.from(new Set(raw.filter(Boolean)));
    if (unique.length === 0) {
      throw new BadRequestException('Selecione pelo menos um cliente');
    }
    return unique;
  }

  private async ensureCustomersBelongToOrg(
    organizationId: string,
    customerIds: string[],
    tx?: TransactionContext
  ) {
    if (
      typeof this.ownershipValidator.ensureCustomersBelongToOrg === 'function'
    ) {
      await this.ownershipValidator.ensureCustomersBelongToOrg(
        organizationId,
        customerIds,
        tx
      );
      return;
    }

    for (const cid of customerIds) {
      await this.ownershipValidator.ensureCustomerBelongsToOrg(
        organizationId,
        cid,
        tx
      );
    }
  }

  private async syncAppointmentParticipants(
    db: ReturnType<typeof resolveDbClient>,
    organizationId: string,
    appointmentId: string,
    nextCustomerIds: string[]
  ) {
    if (!db.appointmentParticipant?.findMany) {
      return;
    }

    const current = await db.appointmentParticipant.findMany({
      where: { appointmentId, organizationId },
      select: {
        id: true,
        customerId: true,
        receivable: { select: { id: true } },
      },
    });

    const currentByCustomer = new Map(current.map(p => [p.customerId, p]));
    const nextSet = new Set(nextCustomerIds);

    for (const cid of nextCustomerIds) {
      if (!currentByCustomer.has(cid)) {
        await db.appointmentParticipant.create({
          data: {
            organizationId,
            appointmentId,
            customerId: cid,
            status: AppointmentStatus.SCHEDULED,
          },
        });
      }
    }

    for (const participant of current) {
      if (!nextSet.has(participant.customerId)) {
        if (participant.receivable) {
          await db.appointmentParticipant.update({
            where: { id: participant.id },
            data: {
              status: AppointmentStatus.CANCELLED,
              cancelledAt: new Date(),
            },
          });
        } else {
          await db.appointmentParticipant.delete({
            where: { id: participant.id },
          });
        }
      }
    }
  }

  private transformSeriesSummary<
    T extends {
      receivable?: {
        id: string;
        amount: Prisma.Decimal | number;
        receivedAmount: Prisma.Decimal | number;
        status: string;
        totalInstallments: number;
      } | null;
      accountRecurrence?: {
        id: string;
        amount: Prisma.Decimal | number;
        frequency: string;
        status: string;
        startDueDate: Date;
        nextOccurrenceDate: Date | null;
      } | null;
    },
  >(series: T) {
    return {
      ...series,
      receivable: series.receivable
        ? MoneyUtils.transformMoneyFields(series.receivable, [
            'amount',
            'receivedAmount',
          ])
        : null,
      accountRecurrence: series.accountRecurrence
        ? MoneyUtils.transformMoneyFields(series.accountRecurrence, ['amount'])
        : null,
    };
  }

  private transformAppointment(appointment: AppointmentWithRelations) {
    const rawParticipants = Array.isArray(appointment.participants)
      ? appointment.participants
      : [];
    const participants = rawParticipants.map(p => ({
      ...p,
      receivable: p.receivable
        ? MoneyUtils.transformMoneyFields(p.receivable, [
            'amount',
            'receivedAmount',
          ])
        : null,
    }));

    const rawReceivables = Array.isArray(appointment.receivables)
      ? appointment.receivables
      : [];
    const receivables = rawReceivables.map(r =>
      MoneyUtils.transformMoneyFields(r, ['amount', 'receivedAmount'])
    );

    const legacyReceivable = (
      appointment as unknown as {
        receivable?: {
          id: string;
          amount: Prisma.Decimal | number;
          receivedAmount: Prisma.Decimal | number;
          status: string;
          totalInstallments: number;
        } | null;
      }
    ).receivable;

    const singleReceivable =
      participants.length <= 1
        ? (participants[0]?.receivable ??
          receivables[0] ??
          (legacyReceivable
            ? MoneyUtils.transformMoneyFields(legacyReceivable, [
                'amount',
                'receivedAmount',
              ])
            : null))
        : null;

    return {
      ...appointment,
      participants,
      receivables,
      receivable: singleReceivable,
      series: appointment.series
        ? this.transformSeriesSummary(appointment.series)
        : null,
    };
  }
}
