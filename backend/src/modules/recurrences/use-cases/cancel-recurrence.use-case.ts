import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AccountRecurrencesRepository,
  CalendarReminderEventsRepository,
  RecurrenceCalendarSubscriptionsRepository,
  TransactionManager,
} from '../../../infrastructure/database';
import { RecurrenceStatus } from '../../../infrastructure/database/prisma-client';
import { CalendarReminderSyncService } from '../../integrations/google-calendar/calendar-reminder-sync.service';
import { getTodayWithoutTime } from '../../../shared/utils/date.utils';

@Injectable()
export class CancelRecurrenceUseCase {
  private readonly logger = new Logger(CancelRecurrenceUseCase.name);

  constructor(
    private readonly recurrencesRepository: AccountRecurrencesRepository,
    private readonly transactionManager: TransactionManager,
    @Optional()
    private readonly calendarReminderEventsRepo?: CalendarReminderEventsRepository,
    @Optional()
    private readonly recurrenceSubscriptionsRepo?: RecurrenceCalendarSubscriptionsRepository,
    @Optional()
    private readonly calendarReminderSync?: CalendarReminderSyncService
  ) {}

  async execute(id: string, organizationId: string) {
    let capturedEvents: Array<{ userId: string; googleEventId: string }> = [];

    const result = await this.transactionManager.run(async tx => {
      const series = await this.recurrencesRepository.findById(
        id,
        organizationId,
        tx
      );

      if (!series) {
        throw new NotFoundException('Série recorrente não encontrada');
      }

      if (series.status === RecurrenceStatus.CANCELLED) {
        throw new ConflictException(
          'Esta recorrência já foi cancelada e não pode ser cancelada novamente ou reativada'
        );
      }

      await this.recurrencesRepository.lockSeriesRow(id, organizationId, tx);

      const todayDate = getTodayWithoutTime();
      if (this.calendarReminderEventsRepo) {
        const events =
          await this.calendarReminderEventsRepo.findFuturePendingEventsByRecurrenceId(
            organizationId,
            id,
            series.accountType,
            todayDate,
            tx
          );
        capturedEvents = events
          .filter(event => Boolean(event.googleEventId))
          .map(event => ({
            userId: event.userId,
            googleEventId: event.googleEventId!,
          }));
      }

      if (this.recurrenceSubscriptionsRepo) {
        await this.recurrenceSubscriptionsRepo.deleteByRecurrenceId(
          organizationId,
          id,
          tx
        );
      }

      return this.recurrencesRepository.markCancelledAndRemoveFuturePending(
        id,
        organizationId,
        series.accountType,
        todayDate,
        tx
      );
    });

    if (capturedEvents.length > 0 && this.calendarReminderSync) {
      await this.calendarReminderSync
        .deleteCapturedEvents(capturedEvents)
        .catch(error => {
          this.logger.warn(
            `Falha ao remover eventos do Google Calendar no cancelamento da recorrência ${id}: ${(error as Error).message}`
          );
        });
    }

    return result;
  }
}
