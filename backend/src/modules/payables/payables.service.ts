import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  CalendarReminderEventsRepository,
  OrganizationsRepository,
  PayablesRepository,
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
  AppendPayableInstallmentsDto,
  CreateInstallmentItemDto,
  CreatePayableDto,
  PayableFilterDto,
  UpdateInstallmentDto,
  UpdateInstallmentItemDto,
  UpdatePayableDto,
} from './dto/payable.dto';
import {
  AppendPayableInstallmentsUseCase,
  CreatePayableInstallmentItemUseCase,
  CreatePayableUseCase,
  DeletePayableInstallmentItemUseCase,
  DeletePayableInstallmentUseCase,
  DeletePayableUseCase,
  GetPayablePaymentsUseCase,
  ListPayableInstallmentItemsUseCase,
  ListPayablesUseCase,
  UpdatePayableInstallmentItemUseCase,
  UpdatePayableInstallmentUseCase,
  UpdatePayableUseCase,
} from './use-cases';

@Injectable()
export class PayablesService {
  private readonly logger = new Logger(PayablesService.name);

  constructor(
    private readonly createPayableUseCase: CreatePayableUseCase,
    private readonly updatePayableUseCase: UpdatePayableUseCase,
    private readonly deletePayableUseCase: DeletePayableUseCase,
    private readonly listPayablesUseCase: ListPayablesUseCase,
    private readonly getPayablePaymentsUseCase: GetPayablePaymentsUseCase,
    private readonly deletePayableInstallmentUseCase: DeletePayableInstallmentUseCase,
    private readonly updatePayableInstallmentUseCase: UpdatePayableInstallmentUseCase,
    private readonly appendPayableInstallmentsUseCase: AppendPayableInstallmentsUseCase,
    private readonly listPayableInstallmentItemsUseCase: ListPayableInstallmentItemsUseCase,
    private readonly createPayableInstallmentItemUseCase: CreatePayableInstallmentItemUseCase,
    private readonly updatePayableInstallmentItemUseCase: UpdatePayableInstallmentItemUseCase,
    private readonly deletePayableInstallmentItemUseCase: DeletePayableInstallmentItemUseCase,
    private readonly payablesRepository: PayablesRepository,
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
    filters?: PayableFilterDto,
    userId?: string
  ) {
    const result = await this.listPayablesUseCase.execute(
      organizationId,
      filters
    );

    if (userId && this.calendarReminderEventsRepo && result?.data?.length) {
      await this.attachCalendarReminders(organizationId, userId, result.data);
    }

    return result;
  }

  async findOne(id: string, organizationId: string, userId?: string) {
    const payable = await this.payablesRepository.findByIdWithCompleteDetails(
      id,
      organizationId
    );

    if (!payable) {
      throw new NotFoundException('Conta a pagar não encontrada');
    }

    if (userId && this.calendarReminderEventsRepo) {
      await this.attachCalendarReminders(organizationId, userId, [payable]);
    }

    return payable;
  }

  async create(
    organizationId: string,
    createDto: CreatePayableDto,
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
          'Não é possível registrar pagamento imediato ao criar uma conta recorrente'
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
        accountType: RecurrenceAccountType.PAYABLE,
        vendorId: createDto.vendorId,
        categoryId: createDto.categoryId ?? undefined,
        tagIds: createDto.tagIds,
        amount: createDto.amount,
        notes: createDto.notes,
        firstDueDate: createDto.dueDates[0],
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
      if (!this.calendarReminderSync || !this.organizationsRepository) {
        throw new BadGatewayException({
          code: GOOGLE_CALENDAR_REMINDER_FAILED_CODE,
          message:
            'Serviço de lembretes do Google Calendar indisponível no momento. A conta não foi criada. Desmarque a opção de lembrete para prosseguir sem ele.',
        });
      }
      await this.calendarReminderSync.preflightForCreation(userId!);
    }

    const created = await this.createPayableUseCase.execute(
      organizationId,
      createDto
    );

    if (shouldCreateReminders && userId && this.calendarReminderSync && this.organizationsRepository) {
      try {
        const [detailed, org] = await Promise.all([
          this.payablesRepository.findByIdWithCompleteDetails(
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
              accountType: CalendarAccountType.PAYABLE,
              counterpartyName: detailed.vendor.name,
              categoryName: detailed.category?.name ?? null,
              accountNotes: detailed.notes ?? null,
            },
            installments: detailed.installments.map(inst => ({
              id: inst.id,
              installmentNumber: inst.installmentNumber,
              totalInstallments: inst.totalInstallments,
              amount: Number(inst.amount),
              settledAmount: Number(inst.paidAmount),
              dueDate: inst.dueDate,
              status: inst.status,
              notes: inst.notes,
            })),
            reminderInput: createDto.calendarReminder,
          });

        return { ...created, calendarReminderSummary };
      } catch (error) {
        await this.deletePayableUseCase
          .execute(created.id, organizationId)
          .catch(rollbackError =>
            this.logger.error(
              `Falha ao reverter conta a pagar ${created.id} após erro no Google Calendar: ${(rollbackError as Error).message}`
            )
          );

        if (error instanceof HttpException) {
          throw error;
        }

        this.logger.error(
          `Erro inesperado ao criar lembrete da conta ${created.id}: ${(error as Error).message}`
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
    updateDto: UpdatePayableDto
  ) {
    const updated = await this.updatePayableUseCase.execute(
      id,
      organizationId,
      updateDto
    );

    if (this.calendarReminderSync) {
      await this.calendarReminderSync
        .syncPayable(organizationId, id)
        .catch(error =>
          this.logger.warn(
            `Falha ao sincronizar atualização da conta ${id}: ${(error as Error).message}`
          )
        );
    }

    return updated;
  }

  async remove(id: string, organizationId: string) {
    const captured = this.calendarReminderSync
      ? await this.calendarReminderSync
          .captureEventsBeforePayableDelete(organizationId, id)
          .catch(() => [])
      : [];

    const result = await this.deletePayableUseCase.execute(id, organizationId);

    if (this.calendarReminderSync && captured.length > 0) {
      await this.calendarReminderSync
        .deleteCapturedEvents(captured)
        .catch(error =>
          this.logger.warn(
            `Falha ao remover eventos da conta ${id}: ${(error as Error).message}`
          )
        );
    }

    return result;
  }

  async getPayments(payableId: string, organizationId: string) {
    return this.getPayablePaymentsUseCase.execute(payableId, organizationId);
  }

  async deleteInstallment(
    payableId: string,
    installmentId: string,
    organizationId: string
  ) {
    const captured = this.calendarReminderSync
      ? await this.calendarReminderSync
          .captureEventsBeforePayableInstallmentDelete(
            organizationId,
            installmentId
          )
          .catch(() => [])
      : [];

    const result = await this.deletePayableInstallmentUseCase.execute(
      payableId,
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
    payableId: string,
    installmentId: string,
    organizationId: string,
    updateDto: UpdateInstallmentDto
  ) {
    const updated = await this.updatePayableInstallmentUseCase.execute(
      payableId,
      installmentId,
      organizationId,
      updateDto
    );

    if (this.calendarReminderSync) {
      await this.calendarReminderSync
        .syncPayableInstallments(organizationId, [installmentId])
        .catch(error =>
          this.logger.warn(
            `Falha ao sincronizar parcela ${installmentId}: ${(error as Error).message}`
          )
        );
    }

    return updated;
  }

  async appendInstallments(
    payableId: string,
    organizationId: string,
    dto: AppendPayableInstallmentsDto,
    userId?: string
  ) {
    const before =
      userId && this.calendarReminderSync
        ? await this.payablesRepository
            .findByIdWithCompleteDetails(payableId, organizationId)
            .catch(() => null)
        : null;
    const existingIds = new Set(before?.installments.map(i => i.id) ?? []);

    const result = await this.appendPayableInstallmentsUseCase.execute(
      payableId,
      organizationId,
      dto
    );

    if (userId && this.calendarReminderSync && this.organizationsRepository) {
      try {
        const [detailed, org] = await Promise.all([
          this.payablesRepository.findByIdWithCompleteDetails(
            payableId,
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
                accountType: CalendarAccountType.PAYABLE,
                counterpartyName: detailed.vendor.name,
                categoryName: detailed.category?.name ?? null,
                accountNotes: detailed.notes ?? null,
              },
              installments: addedInstallments.map(inst => ({
                id: inst.id,
                installmentNumber: inst.installmentNumber,
                totalInstallments: inst.totalInstallments,
                amount: Number(inst.amount),
                settledAmount: Number(inst.paidAmount),
                dueDate: inst.dueDate,
                status: inst.status,
                notes: inst.notes,
              })),
            });
          }
        }
      } catch (error) {
        this.logger.warn(
          `Falha ao agendar lembretes de parcelas adicionadas na conta ${payableId}: ${(error as Error).message}`
        );
      }
    }

    return result;
  }

  private async attachCalendarReminders(
    organizationId: string,
    userId: string,
    payables: Array<{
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
    const installmentIds = payables.flatMap(
      p => p.installments?.map(i => i.id) ?? []
    );
    const recurrenceIds = Array.from(
      new Set(
        payables
          .map(p => p.recurrence?.id)
          .filter((id): id is string => Boolean(id))
      )
    );

    const [reminders, subscriptions] = await Promise.all([
      installmentIds.length > 0
        ? this.calendarReminderEventsRepo.findByUserAndPayableInstallments(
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
        r.payableInstallmentId,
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

    for (const payable of payables) {
      const recurrenceId = payable.recurrence?.id;
      const subscription = recurrenceId
        ? subscriptionByRecurrenceId.get(recurrenceId)
        : undefined;
      if (payable.recurrence && subscription) {
        payable.recurrence.calendarSubscription = subscription;
      }

      if (!payable.installments) continue;
      for (const inst of payable.installments) {
        const reminder = byInstallmentId.get(inst.id);
        if (reminder) {
          inst.calendarReminder = reminder;
        }

        if (
          recurrenceId &&
          subscription &&
          payable.recurrence?.status === RecurrenceStatus.ACTIVE &&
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

  async listInstallmentItems(
    payableId: string,
    installmentId: string,
    organizationId: string
  ) {
    return this.listPayableInstallmentItemsUseCase.execute(
      payableId,
      installmentId,
      organizationId
    );
  }

  async createInstallmentItem(
    payableId: string,
    installmentId: string,
    organizationId: string,
    dto: CreateInstallmentItemDto
  ) {
    return this.createPayableInstallmentItemUseCase.execute(
      payableId,
      installmentId,
      organizationId,
      dto
    );
  }

  async updateInstallmentItem(
    payableId: string,
    installmentId: string,
    itemId: string,
    organizationId: string,
    dto: UpdateInstallmentItemDto
  ) {
    return this.updatePayableInstallmentItemUseCase.execute(
      payableId,
      installmentId,
      itemId,
      organizationId,
      dto
    );
  }

  async deleteInstallmentItem(
    payableId: string,
    installmentId: string,
    itemId: string,
    organizationId: string
  ) {
    return this.deletePayableInstallmentItemUseCase.execute(
      payableId,
      installmentId,
      itemId,
      organizationId
    );
  }
}
