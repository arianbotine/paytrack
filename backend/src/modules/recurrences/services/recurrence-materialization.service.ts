import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  AccountRecurrencesRepository,
  TransactionManager,
} from '../../../infrastructure/database';
import {
  RecurrenceAccountType,
  RecurrenceEndType,
  RecurrenceStatus,
} from '../../../infrastructure/database/prisma-client';
import { CalendarReminderSyncService } from '../../integrations/google-calendar/calendar-reminder-sync.service';
import { RecurrenceScheduleCalculator } from '../domain/recurrence-schedule.calculator';

export interface RecurrenceSyncResult {
  generatedCount: number;
  updatedSeriesCount: number;
}

export interface EnsureRecurrencesOptions {
  accountType?: RecurrenceAccountType;
  targetEndDate?: Date;
  referenceDate?: Date;
}

/**
 * Executa a materialização interna sob demanda (Lazy Catch-up) para séries
 * recorrentes contínuas de uma organização, garantindo idempotência em
 * execuções concorrentes sem depender de cron/worker externo.
 */
@Injectable()
export class RecurrenceMaterializationService {
  private readonly logger = new Logger(RecurrenceMaterializationService.name);

  constructor(
    private readonly recurrencesRepository: AccountRecurrencesRepository,
    private readonly transactionManager: TransactionManager,
    private readonly scheduleCalculator: RecurrenceScheduleCalculator,
    @Optional()
    private readonly calendarReminderSync?: CalendarReminderSyncService
  ) {}

  async ensureUpToDate(
    organizationId: string,
    options?: EnsureRecurrencesOptions
  ): Promise<RecurrenceSyncResult> {
    const referenceDate = options?.referenceDate ?? new Date();
    const horizonDate = this.scheduleCalculator.computeIndefiniteHorizon(
      referenceDate,
      options?.targetEndDate
    );

    const dueSeries = await this.recurrencesRepository.findDueIndefiniteSeries(
      organizationId,
      horizonDate,
      options?.accountType
    );

    if (dueSeries.length === 0) {
      return { generatedCount: 0, updatedSeriesCount: 0 };
    }

    let generatedCount = 0;
    let updatedSeriesCount = 0;

    for (const candidate of dueSeries) {
      const seriesGenerated = await this.materializeSingleSeries(
        candidate.id,
        organizationId,
        horizonDate
      );
      if (seriesGenerated > 0) {
        generatedCount += seriesGenerated;
        updatedSeriesCount += 1;
        if (this.calendarReminderSync) {
          void this.calendarReminderSync
            .propagateNewRecurrenceOccurrences(organizationId, candidate.id)
            .catch(error => {
              this.logger.warn(
                `Falha ao propagar lembretes do Google Calendar para a recorrência ${candidate.id}: ${(error as Error).message}`
              );
            });
        }
      }
    }

    return { generatedCount, updatedSeriesCount };
  }

  private async materializeSingleSeries(
    recurrenceId: string,
    organizationId: string,
    horizonDate: Date
  ): Promise<number> {
    return this.transactionManager.run(async tx => {
      await this.recurrencesRepository.lockSeriesRow(
        recurrenceId,
        organizationId,
        tx
      );

      const series = await this.recurrencesRepository.findById(
        recurrenceId,
        organizationId,
        tx
      );

      if (
        !series ||
        series.status !== RecurrenceStatus.ACTIVE ||
        series.endType !== RecurrenceEndType.INDEFINITE ||
        !series.nextOccurrenceDate ||
        series.nextOccurrenceDate.getTime() > horizonDate.getTime()
      ) {
        return 0;
      }

      const continuation = this.scheduleCalculator.generateContinuation({
        nextOccurrenceDate: series.nextOccurrenceDate,
        startingOccurrenceIndex: series.generatedCount + 1,
        anchorDay: series.anchorDay,
        frequency: series.frequency,
        horizonDate,
      });

      if (continuation.occurrences.length === 0) {
        return 0;
      }

      const tagIds = series.tags.map(t => t.tagId);
      let createdInSeries = 0;

      for (const occurrence of continuation.occurrences) {
        const created =
          await this.recurrencesRepository.createMaterializedOccurrence(
            {
              recurrenceId: series.id,
              organizationId: series.organizationId,
              accountType: series.accountType,
              vendorId: series.vendorId,
              customerId: series.customerId,
              categoryId: series.categoryId,
              amount: series.amount,
              notes: series.notes,
              tagIds,
              occurrenceIndex: occurrence.occurrenceIndex,
              dueDate: occurrence.dueDate,
            },
            tx
          );
        if (created) {
          createdInSeries += 1;
        }
      }

      await this.recurrencesRepository.updateGenerationPointers(
        series.id,
        organizationId,
        {
          generatedCount:
            series.generatedCount + continuation.occurrences.length,
          lastGeneratedDueDate:
            continuation.lastGeneratedDueDate ?? series.lastGeneratedDueDate,
          nextOccurrenceDate: continuation.nextOccurrenceDate,
        },
        tx
      );

      return createdInSeries;
    });
  }
}
