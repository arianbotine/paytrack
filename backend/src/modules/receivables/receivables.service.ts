import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import {
  CalendarReminderEventsRepository,
  OrganizationsRepository,
  ReceivablesRepository,
  RecurrenceCalendarSubscriptionsRepository,
} from '../../infrastructure/database';
import {
  AccountStatus,
  CalendarAccountType,
  CalendarSyncStatus,
  RecurrenceAccountType,
  RecurrenceStatus,
} from '../../infrastructure/database/prisma-client';
import { isOverdue } from '../../shared/utils/date.utils';
import { CreateRecurrenceUseCase } from '../recurrences';
import {
  CalendarReminderSyncService,
  GOOGLE_CALENDAR_REMINDER_FAILED_CODE,
} from '../integrations/google-calendar';
import {
  CreateReceivableDto,
  UpdateReceivableDto,
  ReceivableFilterDto,
  UpdateInstallmentDto,
  AppendReceivableInstallmentsDto,
} from './dto/receivable.dto';
import {
  CreateReceivableUseCase,
  UpdateReceivableUseCase,
  DeleteReceivableUseCase,
  QueryReceivablesUseCase,
  GetReceivablePaymentsUseCase,
  DeleteReceivableInstallmentUseCase,
  UpdateReceivableInstallmentUseCase,
  AppendReceivableInstallmentsUseCase,
} from './use-cases';

/**
 * Application Service para Receivables
 * Responsabilidade: coordenar use cases e operações de alto nível
 *
 * Este service é uma camada fina que delega para use cases específicos,
 * mantendo apenas coordenação e operações que não justificam um use case próprio.
 */
@Injectable()
export class ReceivablesService {
  private readonly logger = new Logger(ReceivablesService.name);

  constructor(
    private readonly createReceivableUseCase: CreateReceivableUseCase,
    private readonly updateReceivableUseCase: UpdateReceivableUseCase,
    private readonly deleteReceivableUseCase: DeleteReceivableUseCase,
    private readonly queryReceivablesUseCase: QueryReceivablesUseCase,
    private readonly getReceivablePaymentsUseCase: GetReceivablePaymentsUseCase,
    private readonly deleteReceivableInstallmentUseCase: DeleteReceivableInstallmentUseCase,
    private readonly updateReceivableInstallmentUseCase: UpdateReceivableInstallmentUseCase,
    private readonly appendReceivableInstallmentsUseCase: AppendReceivableInstallmentsUseCase,
    @Optional()
    private readonly receivablesRepository?: ReceivablesRepository,
    @Optional()
    private readonly organizationsRepository?: OrganizationsRepository,
    @Optional()
    private readonly calendarReminderEventsRepo?: CalendarReminderEventsRepository,
    @Optional()
    private readonly calendarReminderSync?: CalendarReminderSyncService,
    @Optional()
    private readonly createRecurrenceUseCase?: CreateRecurrenceUseCase,
    @Optional()
    private readonly recurrenceSubscriptionsRepo?: RecurrenceCalendarSubscriptionsRepository
  ) {}

  async findAll(
    organizationId: string,
    filters?: ReceivableFilterDto,
    userId?: string
  ) {
    const result = await this.queryReceivablesUseCase.findAll(
      organizationId,
      filters
    );

    if (userId && this.calendarReminderEventsRepo && result?.data?.length) {
      await this.attachCalendarReminders(organizationId, userId, result.data);
    }

    return result;
  }

  async findOne(id: string, organizationId: string, userId?: string) {
    const receivable = await this.queryReceivablesUseCase.findOne(
      id,
      organizationId
    );

    if (userId && this.calendarReminderEventsRepo && receivable) {
      await this.attachCalendarReminders(organizationId, userId, [receivable]);
    }

    return receivable;
  }

  async create(
    organizationId: string,
    createDto: CreateReceivableDto,
    userId?: string
  ) {
    if (createDto.recurrence) {
      if ((createDto.installmentCount ?? 1) > 1) {
        throw new BadRequestException(
          'Contas recorrentes devem ser sempre de parcela única (1x)'
        );
      }
      if (createDto.payment) {
        throw new BadRequestException(
          'Não é possível registrar recebimento imediato ao criar uma conta recorrente'
        );
      }
      if (!createDto.dueDates || createDto.dueDates.length !== 1) {
        throw new BadRequestException(
          'Informe exatamente a data do primeiro vencimento para a recorrência'
        );
      }
      if (!this.createRecurrenceUseCase) {
        throw new BadGatewayException(
          'Serviço de recorrência indisponível no momento'
        );
      }

      return this.createRecurrenceUseCase.execute({
        organizationId,
        accountType: RecurrenceAccountType.RECEIVABLE,
        customerId: createDto.customerId,
        categoryId: createDto.categoryId ?? undefined,
        tagIds: createDto.tagIds,
        amount: createDto.amount,
        notes: createDto.notes,
        firstDueDate: createDto.dueDates[0],
        appointmentSeriesId: createDto.appointmentSeriesId,
        recurrence: createDto.recurrence,
      });
    }

    const totalInstallments = createDto.installmentCount ?? 1;
    const paidOnCreateCount = createDto.payment?.installmentNumbers?.length ?? 0;
    const shouldCreateReminders = Boolean(
      createDto.calendarReminder?.enabled &&
        userId &&
        paidOnCreateCount < totalInstallments
    );

    if (shouldCreateReminders) {
      if (
        !this.calendarReminderSync ||
        !this.receivablesRepository ||
        !this.organizationsRepository
      ) {
        throw new BadGatewayException({
          code: GOOGLE_CALENDAR_REMINDER_FAILED_CODE,
          message:
            'Serviço de lembretes do Google Calendar indisponível no momento. A conta não foi criada. Desmarque a opção de lembrete para prosseguir sem ele.',
        });
      }
      await this.calendarReminderSync.preflightForCreation(userId!);
    }

    const created = await this.createReceivableUseCase.execute(
      organizationId,
      createDto
    );

    if (
      shouldCreateReminders &&
      userId &&
      this.calendarReminderSync &&
      this.receivablesRepository &&
      this.organizationsRepository
    ) {
      try {
        const [detailed, org] = await Promise.all([
          this.receivablesRepository.findByIdForDetail(
            created.id,
            organizationId
          ),
          this.organizationsRepository.findById(organizationId),
        ]);

        if (!detailed || !org) {
          throw new BadGatewayException({
            code: GOOGLE_CALENDAR_REMINDER_FAILED_CODE,
            message:
              'Não foi possível carregar os dados da conta para criar o lembrete no Google Calendar. A conta não foi criada.',
          });
        }

        const calendarReminderSummary =
          await this.calendarReminderSync.scheduleForCreatedInstallmentsStrict({
            userId,
            account: {
              organizationId,
              organizationName: org.name,
              accountId: detailed.id,
              accountType: CalendarAccountType.RECEIVABLE,
              counterpartyName: detailed.customer.name,
              categoryName: detailed.category?.name ?? null,
              accountNotes: detailed.notes ?? null,
            },
            installments: detailed.installments.map(inst => ({
              id: inst.id,
              installmentNumber: inst.installmentNumber,
              totalInstallments: inst.totalInstallments,
              amount: Number(inst.amount),
              settledAmount: Number(inst.receivedAmount),
              dueDate: inst.dueDate,
              status: inst.status,
              notes: inst.notes,
            })),
            reminderInput: createDto.calendarReminder,
          });

        return { ...created, calendarReminderSummary };
      } catch (error) {
        await this.deleteReceivableUseCase
          .execute(created.id, organizationId)
          .catch(rollbackError =>
            this.logger.error(
              `Falha ao reverter conta a receber ${created.id} após erro no Google Calendar: ${(rollbackError as Error).message}`
            )
          );

        if (error instanceof HttpException) {
          throw error;
        }

        this.logger.error(
          `Erro inesperado ao criar lembrete da conta a receber ${created.id}: ${(error as Error).message}`
        );
        throw new BadGatewayException({
          code: GOOGLE_CALENDAR_REMINDER_FAILED_CODE,
          message:
            'Não foi possível criar o lembrete no Google Calendar. A conta não foi criada. Tente novamente ou desmarque a opção de lembrete para prosseguir sem ele.',
        });
      }
    }

    return created;
  }

  async update(
    id: string,
    organizationId: string,
    updateDto: UpdateReceivableDto
  ) {
    const updated = await this.updateReceivableUseCase.execute(
      id,
      organizationId,
      updateDto
    );

    if (this.calendarReminderSync) {
      await this.calendarReminderSync
        .syncReceivable(organizationId, id)
        .catch(error =>
          this.logger.warn(
            `Falha ao sincronizar atualização da conta a receber ${id}: ${(error as Error).message}`
          )
        );
    }

    return updated;
  }

  async remove(id: string, organizationId: string) {
    const captured = this.calendarReminderSync
      ? await this.calendarReminderSync
          .captureEventsBeforeReceivableDelete(organizationId, id)
          .catch(() => [])
      : [];

    const result = await this.deleteReceivableUseCase.execute(
      id,
      organizationId
    );

    if (this.calendarReminderSync && captured.length > 0) {
      await this.calendarReminderSync
        .deleteCapturedEvents(captured)
        .catch(error =>
          this.logger.warn(
            `Falha ao remover eventos da conta a receber ${id}: ${(error as Error).message}`
          )
        );
    }

    return result;
  }

  async getPayments(receivableId: string, organizationId: string) {
    return this.getReceivablePaymentsUseCase.execute(
      receivableId,
      organizationId
    );
  }

  async deleteInstallment(
    receivableId: string,
    installmentId: string,
    organizationId: string
  ) {
    const captured = this.calendarReminderSync
      ? await this.calendarReminderSync
          .captureEventsBeforeReceivableInstallmentDelete(
            organizationId,
            installmentId
          )
          .catch(() => [])
      : [];

    const result = await this.deleteReceivableInstallmentUseCase.execute(
      receivableId,
      installmentId,
      organizationId
    );

    if (this.calendarReminderSync && captured.length > 0) {
      await this.calendarReminderSync
        .deleteCapturedEvents(captured)
        .catch(error =>
          this.logger.warn(
            `Falha ao remover evento da parcela ${installmentId}: ${(error as Error).message}`
          )
        );
    }

    return result;
  }

  async updateInstallment(
    receivableId: string,
    installmentId: string,
    organizationId: string,
    updateDto: UpdateInstallmentDto
  ) {
    const updated = await this.updateReceivableInstallmentUseCase.execute(
      receivableId,
      installmentId,
      organizationId,
      updateDto
    );

    if (this.calendarReminderSync) {
      await this.calendarReminderSync
        .syncReceivableInstallments(organizationId, [installmentId])
        .catch(error =>
          this.logger.warn(
            `Falha ao sincronizar parcela ${installmentId}: ${(error as Error).message}`
          )
        );
    }

    return updated;
  }

  async appendInstallments(
    receivableId: string,
    organizationId: string,
    dto: AppendReceivableInstallmentsDto,
    userId?: string
  ) {
    const before =
      userId && this.calendarReminderSync && this.receivablesRepository
        ? await this.receivablesRepository
            .findByIdForDetail(receivableId, organizationId)
            .catch(() => null)
        : null;
    const existingIds = new Set(before?.installments.map(i => i.id) ?? []);

    const result = await this.appendReceivableInstallmentsUseCase.execute(
      receivableId,
      organizationId,
      dto
    );

    if (
      userId &&
      this.calendarReminderSync &&
      this.receivablesRepository &&
      this.organizationsRepository
    ) {
      try {
        const [detailed, org] = await Promise.all([
          this.receivablesRepository.findByIdForDetail(
            receivableId,
            organizationId
          ),
          this.organizationsRepository.findById(organizationId),
        ]);

        if (detailed && org) {
          const addedInstallments = detailed.installments.filter(
            inst => !existingIds.has(inst.id)
          );
          if (addedInstallments.length > 0) {
            await this.calendarReminderSync.scheduleForAppendedInstallments({
              userId,
              account: {
                organizationId,
                organizationName: org.name,
                accountId: detailed.id,
                accountType: CalendarAccountType.RECEIVABLE,
                counterpartyName: detailed.customer.name,
                categoryName: detailed.category?.name ?? null,
                accountNotes: detailed.notes ?? null,
              },
              installments: addedInstallments.map(inst => ({
                id: inst.id,
                installmentNumber: inst.installmentNumber,
                totalInstallments: inst.totalInstallments,
                amount: Number(inst.amount),
                settledAmount: Number(inst.receivedAmount),
                dueDate: inst.dueDate,
                status: inst.status,
                notes: inst.notes,
              })),
            });
          }
        }
      } catch (error) {
        this.logger.warn(
          `Falha ao agendar lembretes de parcelas adicionadas na conta a receber ${receivableId}: ${(error as Error).message}`
        );
      }
    }

    return result;
  }

  private async attachCalendarReminders(
    organizationId: string,
    userId: string,
    receivables: Array<{
      recurrence?: {
        id: string;
        status?: string;
        calendarSubscription?: unknown;
      } | null;
      installments?: Array<{
        id: string;
        dueDate?: Date | string;
        status?: string;
        calendarReminder?: {
          id: string;
          syncStatus: string;
          reminderHour: string;
          offsetsMinutes: number[];
          method: string;
          lastError: string | null;
        };
      }>;
    }>
  ): Promise<void> {
    if (!this.calendarReminderEventsRepo) return;
    const installmentIds = receivables.flatMap(
      r => r.installments?.map(i => i.id) ?? []
    );
    const recurrenceIds = Array.from(
      new Set(
        receivables
          .map(r => r.recurrence?.id)
          .filter((id): id is string => Boolean(id))
      )
    );

    const [reminders, subscriptions] = await Promise.all([
      installmentIds.length > 0
        ? this.calendarReminderEventsRepo.findByUserAndReceivableInstallments(
            organizationId,
            userId,
            installmentIds
          )
        : Promise.resolve([]),
      recurrenceIds.length > 0 && this.recurrenceSubscriptionsRepo
        ? this.recurrenceSubscriptionsRepo.findByUserAndRecurrenceIds(
            organizationId,
            userId,
            recurrenceIds
          )
        : Promise.resolve([]),
    ]);

    const byInstallmentId = new Map(
      reminders.map(r => [
        r.receivableInstallmentId,
        {
          id: r.id,
          syncStatus: r.syncStatus,
          reminderHour: r.reminderHour,
          offsetsMinutes: r.offsetsMinutes,
          method: r.method,
          lastError: r.lastError,
        },
      ])
    );

    const subscriptionByRecurrenceId = new Map(
      subscriptions.map(sub => [
        sub.recurrenceId,
        {
          id: sub.id,
          recurrenceId: sub.recurrenceId,
          reminderHour: sub.reminderHour,
          offsetsMinutes: sub.offsetsMinutes,
          method: sub.method,
          createdAt: sub.createdAt.toISOString(),
          updatedAt: sub.updatedAt.toISOString(),
        },
      ])
    );

    const proactiveRecurrenceIds = new Set<string>();

    for (const receivable of receivables) {
      const recurrenceId = receivable.recurrence?.id;
      const subscription = recurrenceId
        ? subscriptionByRecurrenceId.get(recurrenceId)
        : undefined;
      if (receivable.recurrence && subscription) {
        receivable.recurrence.calendarSubscription = subscription;
      }

      if (!receivable.installments) continue;
      for (const inst of receivable.installments) {
        const reminder = byInstallmentId.get(inst.id);
        if (reminder) {
          inst.calendarReminder = reminder;
        }

        if (
          recurrenceId &&
          subscription &&
          receivable.recurrence?.status === RecurrenceStatus.ACTIVE &&
          inst.status !== AccountStatus.PAID &&
          inst.dueDate &&
          !isOverdue(new Date(inst.dueDate)) &&
          (!reminder || reminder.syncStatus === CalendarSyncStatus.PENDING)
        ) {
          proactiveRecurrenceIds.add(recurrenceId);
        }
      }
    }

    if (proactiveRecurrenceIds.size > 0 && this.calendarReminderSync) {
      this.calendarReminderSync.triggerProactiveRecurrenceCatchUp(
        organizationId,
        userId,
        Array.from(proactiveRecurrenceIds)
      );
    }
  }
}
