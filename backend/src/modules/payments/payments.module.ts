import { Module } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import {
  InstallmentBalanceManager,
  PaymentAllocationsValidator,
} from './domain';
import {
  CreatePaymentUseCase,
  DeletePaymentUseCase,
  GetPaymentUseCase,
  ListPaymentsUseCase,
  QuickPaymentUseCase,
  UpdatePaymentUseCase,
} from './use-cases';

@Module({
  imports: [],
  controllers: [PaymentsController],
  providers: [
    PaymentsService,
    InstallmentBalanceManager,
    PaymentAllocationsValidator,
    CreatePaymentUseCase,
    QuickPaymentUseCase,
    DeletePaymentUseCase,
    UpdatePaymentUseCase,
    ListPaymentsUseCase,
    GetPaymentUseCase,
  ],
  exports: [
    PaymentsService,
    CreatePaymentUseCase,
    InstallmentBalanceManager,
    PaymentAllocationsValidator,
  ],
})
export class PaymentsModule {}
