import { Injectable, NotFoundException } from '@nestjs/common';
import { PaymentsRepository } from '../../../infrastructure/database';
import { MoneyUtils } from '../../../shared/utils/money.utils';
import { PaymentFilterDto } from '../dto/payment.dto';

@Injectable()
export class ListPaymentsUseCase {
  constructor(private readonly paymentsRepository: PaymentsRepository) {}

  async execute(organizationId: string, filters: PaymentFilterDto) {
    const { data, total, summary } =
      await this.paymentsRepository.findPaginated(organizationId, {
        paymentMethod: filters.paymentMethod,
        type: filters.type,
        vendorId: filters.vendorId,
        customerId: filters.customerId,
        paymentDateFrom: filters.paymentDateFrom,
        paymentDateTo: filters.paymentDateTo,
        search: filters.search,
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder,
        skip: filters.skip,
        take: filters.take,
      });

    const transformedData = MoneyUtils.transformMoneyFieldsArray(data, [
      'amount',
    ]);

    const mappedData = transformedData.map(payment => ({
      ...payment,
      method: payment.paymentMethod,
      paymentMethod: undefined,
    }));

    return {
      data: mappedData,
      total,
      summary: {
        totalPayables: MoneyUtils.roundToCurrency(
          MoneyUtils.toNumber(summary.totalPayables)
        ),
        totalReceivables: MoneyUtils.roundToCurrency(
          MoneyUtils.toNumber(summary.totalReceivables)
        ),
        netBalance: MoneyUtils.roundToCurrency(
          MoneyUtils.toNumber(summary.netBalance)
        ),
        payableCount: summary.payableCount,
        receivableCount: summary.receivableCount,
      },
    };
  }
}

@Injectable()
export class GetPaymentUseCase {
  constructor(private readonly paymentsRepository: PaymentsRepository) {}

  async execute(id: string, organizationId: string) {
    const payment = await this.paymentsRepository.findByIdForDetail(
      id,
      organizationId
    );

    if (!payment) {
      throw new NotFoundException('Pagamento não encontrado');
    }

    const transformedPayment = MoneyUtils.transformMoneyFields(payment, [
      'amount',
    ]);

    const transformedAllocations = transformedPayment.allocations.map(
      allocation => ({
        ...allocation,
        payableInstallment: allocation.payableInstallment
          ? MoneyUtils.transformMoneyFields(allocation.payableInstallment, [
              'amount',
            ])
          : allocation.payableInstallment,
        receivableInstallment: allocation.receivableInstallment
          ? MoneyUtils.transformMoneyFields(allocation.receivableInstallment, [
              'amount',
            ])
          : allocation.receivableInstallment,
      })
    );

    return {
      ...transformedPayment,
      allocations: transformedAllocations,
    };
  }
}
