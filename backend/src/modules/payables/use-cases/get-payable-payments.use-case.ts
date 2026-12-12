import { Injectable } from '@nestjs/common';
import { PaymentsRepository } from '../../../infrastructure/database';
import { MoneyUtils } from '../../../shared/utils/money.utils';

@Injectable()
export class GetPayablePaymentsUseCase {
  constructor(private readonly paymentsRepository: PaymentsRepository) {}

  async execute(payableId: string, organizationId: string) {
    const payments = await this.paymentsRepository.findByPayableId(
      payableId,
      organizationId
    );

    return payments.map(payment => ({
      id: payment.id,
      amount: MoneyUtils.toNumber(payment.amount),
      paymentDate: payment.paymentDate,
      paymentMethod: payment.paymentMethod,
      allocations: payment.allocations.map(allocation => ({
        id: allocation.id,
        amount: MoneyUtils.toNumber(allocation.amount),
        installmentNumber:
          allocation.payableInstallment?.installmentNumber ?? 0,
        installmentId: allocation.payableInstallment?.id ?? '',
      })),
    }));
  }
}
