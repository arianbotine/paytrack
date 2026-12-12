import { Injectable, NotFoundException } from '@nestjs/common';
import {
  PayablesRepository,
  PaymentAllocationsRepository,
  PaymentsRepository,
} from '../../../infrastructure/database';

@Injectable()
export class DeletePayableUseCase {
  constructor(
    private readonly payablesRepository: PayablesRepository,
    private readonly paymentAllocationsRepository: PaymentAllocationsRepository,
    private readonly paymentsRepository: PaymentsRepository
  ) {}

  async execute(id: string, organizationId: string) {
    const payable =
      await this.payablesRepository.findByIdWithInstallmentsAndAllocations(
        id,
        organizationId
      );

    if (!payable) {
      throw new NotFoundException('Conta a pagar não encontrada');
    }

    const relatedPaymentIds = new Set<string>();
    payable.installments.forEach(installment => {
      installment.allocations.forEach(allocation => {
        relatedPaymentIds.add(allocation.payment.id);
      });
    });

    await this.payablesRepository.delete(id);

    if (relatedPaymentIds.size > 0) {
      await this.cleanupOrphanedPayments(Array.from(relatedPaymentIds));
    }

    return payable;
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
