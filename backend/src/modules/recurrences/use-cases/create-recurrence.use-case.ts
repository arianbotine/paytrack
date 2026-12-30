import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  AccountRecurrencesRepository,
  TenantOwnershipValidator,
  TransactionContext,
  TransactionManager,
} from '../../../infrastructure/database';
import {
  AppointmentSeriesBillingMode,
  RecurrenceAccountType,
  RecurrenceEndType,
} from '../../../infrastructure/database/prisma-client';
import { MoneyUtils } from '../../../shared/utils/money.utils';
import { RecurrenceScheduleCalculator } from '../domain/recurrence-schedule.calculator';
import { CreateRecurrenceInputDto } from '../dto/recurrence.dto';

export interface CreateRecurrenceCommand {
  organizationId: string;
  accountType: RecurrenceAccountType;
  vendorId?: string;
  customerId?: string;
  categoryId?: string;
  tagIds?: string[];
  amount: number;
  notes?: string;
  firstDueDate: string;
  appointmentSeriesId?: string;
  recurrence: CreateRecurrenceInputDto;
}

@Injectable()
export class CreateRecurrenceUseCase {
  constructor(
    private readonly recurrencesRepository: AccountRecurrencesRepository,
    private readonly ownershipValidator: TenantOwnershipValidator,
    private readonly transactionManager: TransactionManager,
    private readonly scheduleCalculator: RecurrenceScheduleCalculator
  ) {}

  async execute(
    command: CreateRecurrenceCommand,
    existingTx?: TransactionContext
  ) {
    if (existingTx) {
      return this.executeInTransaction(existingTx, command);
    }

    return this.transactionManager.runBatch(tx =>
      this.executeInTransaction(tx, command)
    );
  }

  async executeInTransaction(
    tx: TransactionContext,
    command: CreateRecurrenceCommand
  ) {
    const startDueDate = this.parseDateOnlyUtc(command.firstDueDate);
    this.validateEndRule(command.recurrence, startDueDate);

    const anchorDay = startDueDate.getUTCDate();
    const schedule = this.scheduleCalculator.generateInitialSchedule({
      startDueDate,
      anchorDay,
      frequency: command.recurrence.frequency,
      endType: command.recurrence.endType,
      endMonth: command.recurrence.endMonth ?? null,
      endYear: command.recurrence.endYear ?? null,
      maxOccurrences: command.recurrence.maxOccurrences ?? null,
    });

    const amountValue = Number(MoneyUtils.toDecimal(command.amount));
    const tagIds = command.tagIds ?? [];

    if (command.accountType === RecurrenceAccountType.PAYABLE) {
      if (!command.vendorId) {
        throw new BadRequestException('Fornecedor é obrigatório');
      }
      await this.ownershipValidator.ensureVendorBelongsToOrg(
        command.organizationId,
        command.vendorId,
        tx
      );
    } else {
      if (!command.customerId) {
        throw new BadRequestException('Cliente é obrigatório');
      }
      await this.ownershipValidator.ensureCustomerBelongsToOrg(
        command.organizationId,
        command.customerId,
        tx
      );
    }

    await this.ownershipValidator.ensureCategoryBelongsToOrg(
      command.organizationId,
      command.categoryId,
      tx
    );
    await this.ownershipValidator.ensureTagsBelongToOrg(
      command.organizationId,
      tagIds,
      tx
    );

    if (command.appointmentSeriesId) {
      if (command.accountType !== RecurrenceAccountType.RECEIVABLE) {
        throw new BadRequestException(
          'Somente cobranças a receber podem ser vinculadas a uma série de agendamentos'
        );
      }

      const series =
        await this.recurrencesRepository.findAppointmentSeriesForLink(
          command.appointmentSeriesId,
          command.organizationId,
          tx
        );

      if (!series) {
        throw new BadRequestException(
          'Série de agendamentos não encontrada nesta organização'
        );
      }

      if (series.customerId !== command.customerId) {
        throw new BadRequestException(
          'O cliente da recorrência deve ser o mesmo da série de agendamentos vinculada'
        );
      }

      if (series.receivable || series.accountRecurrence) {
        throw new ConflictException(
          'Esta série de agendamentos já possui uma cobrança vinculada'
        );
      }
    }

    const recurrence = await this.recurrencesRepository.create(
      {
        organizationId: command.organizationId,
        accountType: command.accountType,
        vendorId: command.vendorId ?? null,
        customerId: command.customerId ?? null,
        categoryId: command.categoryId ?? null,
        amount: amountValue,
        notes: command.notes ?? null,
        frequency: command.recurrence.frequency,
        endType: command.recurrence.endType,
        endMonth: command.recurrence.endMonth ?? null,
        endYear: command.recurrence.endYear ?? null,
        maxOccurrences: command.recurrence.maxOccurrences ?? null,
        anchorDay,
        startDueDate,
        generatedCount: schedule.occurrences.length,
        lastGeneratedDueDate: schedule.lastGeneratedDueDate,
        nextOccurrenceDate: schedule.nextOccurrenceDate,
        appointmentSeriesId: command.appointmentSeriesId ?? null,
        tagIds,
      },
      tx
    );

    if (command.appointmentSeriesId) {
      await this.recurrencesRepository.updateAppointmentSeriesBillingMode(
        command.appointmentSeriesId,
        AppointmentSeriesBillingMode.PERIODIC_RECURRENCE,
        tx
      );
    }

    await this.recurrencesRepository.createMaterializedOccurrencesBatch(
      schedule.occurrences.map(occurrence => ({
        recurrenceId: recurrence.id,
        organizationId: command.organizationId,
        accountType: command.accountType,
        vendorId: command.vendorId ?? null,
        customerId: command.customerId ?? null,
        categoryId: command.categoryId ?? null,
        amount: amountValue,
        notes: command.notes ?? null,
        tagIds,
        occurrenceIndex: occurrence.occurrenceIndex,
        dueDate: occurrence.dueDate,
      })),
      tx
    );

    return {
      id: recurrence.id,
      recurrenceId: recurrence.id,
      recurrence,
      generatedCount: schedule.occurrences.length,
      firstDueDate: schedule.occurrences[0]?.dueDate ?? startDueDate,
      lastGeneratedDueDate: schedule.lastGeneratedDueDate,
    };
  }

  private parseDateOnlyUtc(dateStr: string): Date {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]) - 1;
      const day = Number(match[3]);
      return new Date(Date.UTC(year, month, day));
    }

    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException('Data de vencimento inválida');
    }
    return this.scheduleCalculator.normalizeToUtcDate(parsed);
  }

  private validateEndRule(
    recurrence: CreateRecurrenceInputDto,
    startDueDate: Date
  ): void {
    if (recurrence.endType === RecurrenceEndType.UNTIL_MONTH) {
      if (!recurrence.endMonth || !recurrence.endYear) {
        throw new BadRequestException(
          'Informe o mês e o ano final da recorrência'
        );
      }
      const startYm =
        startDueDate.getUTCFullYear() * 12 + startDueDate.getUTCMonth();
      const endYm = recurrence.endYear * 12 + (recurrence.endMonth - 1);
      if (endYm < startYm) {
        throw new BadRequestException(
          'O mês final da recorrência não pode ser anterior ao primeiro vencimento'
        );
      }
    }

    if (
      recurrence.endType === RecurrenceEndType.OCCURRENCE_COUNT &&
      (!recurrence.maxOccurrences || recurrence.maxOccurrences < 1)
    ) {
      throw new BadRequestException(
        'Informe uma quantidade válida de ocorrências (mínimo 1)'
      );
    }
  }
}
