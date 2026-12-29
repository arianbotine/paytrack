import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  AppointmentStatus,
  Prisma,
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
import {
  AppointmentFilterDto,
  AvailabilityQueryDto,
  CreateAppointmentDto,
  CreateSchedulingBlockDto,
  NextAvailabilityQueryDto,
  SchedulingBlockFilterDto,
  UpdateAppointmentDto,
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
} from './utils/availability.utils';

const ACTIVE_APPOINTMENT_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.SCHEDULED,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.COMPLETED,
];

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
  receivable: {
    select: {
      id: true,
      amount: true,
      receivedAmount: true,
      status: true,
      totalInstallments: true,
    },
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
    private readonly ownershipValidator: TenantOwnershipValidator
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
    const anchorUtc = requestedFrom.getTime() > now.getTime() ? requestedFrom : now;

    const anchorLocal = getZonedDateParts(anchorUtc, timeZone);
    const startDateStr = `${anchorLocal.year}-${String(anchorLocal.month).padStart(2, '0')}-${String(anchorLocal.day).padStart(2, '0')}`;
    const lastDayUtc = new Date(
      Date.UTC(anchorLocal.year, anchorLocal.month - 1, anchorLocal.day + horizonDays - 1)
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
      where.customerId = filter.customerId;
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
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);

    if (startsAt >= endsAt) {
      throw new BadRequestException(
        'O horário inicial deve ser anterior ao horário final'
      );
    }

    const created = await this.transactionManager.run(async tx => {
      const db = resolveDbClient(this.prisma, tx);

      await this.ownershipValidator.ensureCustomerBelongsToOrg(
        organizationId,
        dto.customerId,
        tx
      );

      await this.ensureNoActiveOverlap(organizationId, startsAt, endsAt, undefined, tx);

      const isOverbook = await this.validateAvailabilityOrOverbook(
        organizationId,
        startsAt,
        endsAt,
        Boolean(dto.allowOutsideAvailability),
        tx
      );

      return db.appointment.create({
        data: {
          organizationId,
          customerId: dto.customerId,
          startsAt,
          endsAt,
          notes: dto.notes?.trim() || null,
          isOverbook,
          status: AppointmentStatus.SCHEDULED,
        },
        include: appointmentInclude,
      });
    });

    return this.transformAppointment(created);
  }

  async updateAppointment(
    organizationId: string,
    id: string,
    dto: UpdateAppointmentDto
  ) {
    const updated = await this.transactionManager.run(async tx => {
      const db = resolveDbClient(this.prisma, tx);

      const existing = await db.appointment.findFirst({
        where: { id, organizationId },
      });

      if (!existing) {
        throw new NotFoundException('Agendamento não encontrado');
      }

      if (dto.customerId && dto.customerId !== existing.customerId) {
        await this.ownershipValidator.ensureCustomerBelongsToOrg(
          organizationId,
          dto.customerId,
          tx
        );
      }

      const nextStartsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
      const nextEndsAt = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;

      if (nextStartsAt >= nextEndsAt) {
        throw new BadRequestException(
          'O horário inicial deve ser anterior ao horário final'
        );
      }

      const timeChanged =
        nextStartsAt.getTime() !== existing.startsAt.getTime() ||
        nextEndsAt.getTime() !== existing.endsAt.getTime();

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

      return db.appointment.update({
        where: { id: existing.id },
        data: {
          ...(dto.customerId !== undefined ? { customerId: dto.customerId } : {}),
          ...(dto.startsAt !== undefined ? { startsAt: nextStartsAt } : {}),
          ...(dto.endsAt !== undefined ? { endsAt: nextEndsAt } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
          isOverbook: nextIsOverbook,
        },
        include: appointmentInclude,
      });
    });

    return this.transformAppointment(updated);
  }

  async updateStatus(
    organizationId: string,
    id: string,
    dto: UpdateAppointmentStatusDto
  ) {
    const updated = await this.transactionManager.run(async tx => {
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

      return db.appointment.update({
        where: { id: existing.id },
        data: {
          status: dto.status,
          cancelledAt: isCancelling ? new Date() : null,
          cancelReason: isCancelling ? dto.cancelReason?.trim() || null : null,
        },
        include: appointmentInclude,
      });
    });

    return this.transformAppointment(updated);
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

    const [organization, rules, blocks] = await Promise.all([
      db.organization.findUnique({
        where: { id: organizationId },
        select: { schedulingTimeZone: true },
      }),
      db.schedulingAvailabilityRule.findMany({
        where: { organizationId },
      }),
      db.schedulingBlock.findMany({
        where: {
          organizationId,
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
      }),
    ]);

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

  private transformAppointment(appointment: AppointmentWithRelations) {
    return {
      ...appointment,
      receivable: appointment.receivable
        ? MoneyUtils.transformMoneyFields(appointment.receivable, [
            'amount',
            'receivedAmount',
          ])
        : null,
    };
  }
}
