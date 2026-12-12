import { Injectable, NotFoundException } from '@nestjs/common';
import {
  PaymentsRepository,
  TransactionManager,
} from '../../../infrastructure/database';
import { InstallmentBalanceManager } from '../domain';

@Injectable()
export class DeletePaymentUseCase {
  constructor(
    private readonly paymentsRepository: PaymentsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly balanceManager: InstallmentBalanceManager
  ) {}

  async execute(id: string, organizationId: string) {
    return this.transactionManager.run(async tx => {
      const payment = await this.paymentsRepository.findByIdWithAllocations(
        id,
        organizationId,
        tx
      );

      if (!payment) {
        throw new NotFoundException('Pagamento não encontrado');
      }

      for (const allocation of payment.allocations) {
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

      return payment;
    });
  }
}
