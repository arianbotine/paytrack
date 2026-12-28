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
  TransactionManager,
} from '../../../infrastructure/database';
import { RecurrenceAccountType } from '../../../infrastructure/database/prisma-client';
import { CalendarReminderSyncService } from '../../integrations/google-calendar/calendar-reminder-sync.service';

@Injectable()
export class DeleteRecurrenceUseCase {
  private readonly logger = new Logger(DeleteRecurrenceUseCase.name);

  constructor(
    private readonly recurrencesRepository: AccountRecurrencesRepository,
    private readonly transactionManager: TransactionManager,
    @Optional()
    private readonly calendarReminderEventsRepo?: CalendarReminderEventsRepository,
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

      await this.recurrencesRepository.lockSeriesRow(id, organizationId, tx);

      const settledCount =
        await this.recurrencesRepository.countSettledAccounts(
          id,
          organizationId,
          series.accountType,
          tx
        );

      if (settledCount > 0) {
        const settlementNoun =
          series.accountType === RecurrenceAccountType.PAYABLE
            ? 'pagamento registrado'
            : 'recebimento registrado';
        const pluralLabel =
          settledCount === 1
            ? `1 conta desta série já possui ${settlementNoun}`
            : `${settledCount} contas desta série já possuem ${settlementNoun}`;

        throw new ConflictException(
          `Não é possível excluir a série inteira porque ${pluralLabel}. Cancele a recorrência para remover apenas as contas futuras em aberto ou estorne as baixas antes de excluir a série.`
        );
      }

      if (this.calendarReminderEventsRepo) {
        const events =
          await this.calendarReminderEventsRepo.findEventsByRecurrenceId(
            organizationId,
            id,
            series.accountType,
            tx
          );
        capturedEvents = events
          .filter(event => Boolean(event.googleEventId))
          .map(event => ({
            userId: event.userId,
            googleEventId: event.googleEventId!,
          }));
      }

      const deletedAccountsCount =
        await this.recurrencesRepository.deleteSeriesAndAccounts(
          id,
          organizationId,
          series.accountType,
          tx
        );

      return { id, deletedAccountsCount };
    });

    if (capturedEvents.length > 0 && this.calendarReminderSync) {
      await this.calendarReminderSync
        .deleteCapturedEvents(capturedEvents)
        .catch(error => {
          this.logger.warn(
            `Falha ao remover eventos do Google Calendar na exclusão da recorrência ${id}: ${(error as Error).message}`
          );
        });
    }

    return result;
  }
}
