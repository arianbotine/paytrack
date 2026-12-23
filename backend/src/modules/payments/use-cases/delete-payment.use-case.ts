import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import {
  PaymentsRepository,
  TransactionManager,
} from '../../../infrastructure/database';
import { InstallmentBalanceManager } from '../domain';
import { CalendarReminderSyncService } from '../../integrations/google-calendar';

@Injectable()
export class DeletePaymentUseCase {
  private readonly logger = new Logger(DeletePaymentUseCase.name);

  constructor(
    private readonly paymentsRepository: PaymentsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly balanceManager: InstallmentBalanceManager,
    @Optional()
    private readonly calendarReminderSync?: CalendarReminderSyncService
  ) {}

  async execute(id: string, organizationId: string) {
    const payment = await this.transactionManager.run(async tx => {
      const found = await this.paymentsRepository.findByIdWithAllocations(
        id,
        organizationId,
        tx
      );

      if (!found) {
        throw new NotFoundException('Pagamento não encontrado');
      }

      for (const allocation of found.allocations) {
        if (allocation.payableInstallmentId) {
          await this.balanceManager.reversePayableInstallmentBalance(
            tx,
            allocation.payableInstallmentId,
            Number(allocation.amount)
          );
        } else if (allocation.receivableInstallmentId) {
          await this.balanceManager.reverseReceivableInstallmentBalance(
            tx,
            allocation.receivableInstallmentId,
            Number(allocation.amount)
          );
        }
      }

      await this.paymentsRepository.delete(id, tx);

      return found;
    });

    if (this.calendarReminderSync) {
      const payableIds = payment.allocations
        .map(a => a.payableInstallmentId)
        .filter((item): item is string => Boolean(item));
      const receivableIds = payment.allocations
        .map(a => a.receivableInstallmentId)
        .filter((item): item is string => Boolean(item));

      await Promise.all([
        payableIds.length > 0
          ? this.calendarReminderSync
              .syncPayableInstallments(organizationId, payableIds)
              .catch(error =>
                this.logger.warn(
                  `Falha ao sincronizar estorno (payables): ${(error as Error).message}`
                )
              )
          : Promise.resolve(),
        receivableIds.length > 0
          ? this.calendarReminderSync
              .syncReceivableInstallments(organizationId, receivableIds)
              .catch(error =>
                this.logger.warn(
                  `Falha ao sincronizar estorno (receivables): ${(error as Error).message}`
                )
              )
          : Promise.resolve(),
      ]);
    }

    return payment;
  }
}
