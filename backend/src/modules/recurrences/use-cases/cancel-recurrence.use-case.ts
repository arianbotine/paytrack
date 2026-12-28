import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountRecurrencesRepository,
  TransactionManager,
} from '../../../infrastructure/database';
import { RecurrenceStatus } from '../../../infrastructure/database/prisma-client';
import { getTodayWithoutTime } from '../../../shared/utils/date.utils';

@Injectable()
export class CancelRecurrenceUseCase {
  constructor(
    private readonly recurrencesRepository: AccountRecurrencesRepository,
    private readonly transactionManager: TransactionManager
  ) {}

  async execute(id: string, organizationId: string) {
    return this.transactionManager.run(async tx => {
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
      return this.recurrencesRepository.markCancelledAndRemoveFuturePending(
        id,
        organizationId,
        series.accountType,
        todayDate,
        tx
      );
    });
  }
}
