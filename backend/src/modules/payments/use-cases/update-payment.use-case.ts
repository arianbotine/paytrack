import { Injectable, NotFoundException } from '@nestjs/common';
import {
  PaymentsRepository,
  TransactionManager,
} from '../../../infrastructure/database';
import { UpdatePaymentDto } from '../dto/payment.dto';

@Injectable()
export class UpdatePaymentUseCase {
  constructor(
    private readonly paymentsRepository: PaymentsRepository,
    private readonly transactionManager: TransactionManager
  ) {}

  async execute(id: string, organizationId: string, dto: UpdatePaymentDto) {
    return this.transactionManager.run(async tx => {
      const payment = await this.paymentsRepository.findById(
        id,
        organizationId,
        tx
      );

      if (!payment) {
        throw new NotFoundException('Pagamento não encontrado');
      }

      return this.paymentsRepository.updateWithFullRelations(
        id,
        {
          paymentDate: dto.paymentDate,
          paymentMethod: dto.paymentMethod,
          reference: dto.reference,
          notes: dto.notes,
        },
        tx
      );
    });
  }
}
