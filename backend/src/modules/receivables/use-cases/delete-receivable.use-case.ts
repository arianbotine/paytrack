import { Injectable, NotFoundException } from '@nestjs/common';
import {
  PaymentAllocationsRepository,
  PaymentsRepository,
  ReceivablesRepository,
} from '../../../infrastructure/database';

@Injectable()
export class DeleteReceivableUseCase {
  constructor(
    private readonly receivablesRepository: ReceivablesRepository,
    private readonly paymentAllocationsRepository: PaymentAllocationsRepository,
    private readonly paymentsRepository: PaymentsRepository
  ) {}

  async execute(id: string, organizationId: string): Promise<void> {
    const receivable =
      await this.receivablesRepository.findByIdWithInstallmentsAndAllocations(
        id,
        organizationId
      );

    if (!receivable) {
      throw new NotFoundException('Conta a receber não encontrada');
    }

    const relatedPaymentIds = new Set<string>();
    receivable.installments.forEach(installment => {
      installment.allocations.forEach(allocation => {
        relatedPaymentIds.add(allocation.payment.id);
      });
    });

    await this.receivablesRepository.delete(id);

    if (relatedPaymentIds.size > 0) {
      await this.cleanupOrphanedPayments(Array.from(relatedPaymentIds));
    }
  }

  private async cleanupOrphanedPayments(paymentIds: string[]) {
    for (const paymentId of paymentIds) {
      const allocationCount =
        await this.paymentAllocationsRepository.countByPaymentId(paymentId);

      if (allocationCount === 0) {
        await this.paymentsRepository.delete(paymentId);
      }
    }
  }
}
