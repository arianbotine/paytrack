import { Module } from '@nestjs/common';
import { PayablesService } from './payables.service';
import { PayablesController } from './payables.controller';
import { PayablesServicesModule } from './services/payables-services.module';
import { PaymentsModule } from '../payments/payments.module';
import { InstallmentsCalculator, PayableInstallmentsManager } from './domain';
import {
  AppendPayableInstallmentsUseCase,
  CreatePayableInstallmentItemUseCase,
  CreatePayableUseCase,
  DeletePayableInstallmentItemUseCase,
  DeletePayableInstallmentUseCase,
  DeletePayableUseCase,
  GetPayablePaymentsUseCase,
  GetPayableUseCase,
  ListPayableInstallmentItemsUseCase,
  ListPayablesUseCase,
  UpdatePayableInstallmentItemUseCase,
  UpdatePayableInstallmentUseCase,
  UpdatePayableUseCase,
} from './use-cases';
import { InstallmentItemHelpersService } from './services/installment-item-helpers.service';

@Module({
  imports: [PayablesServicesModule, PaymentsModule],
  controllers: [PayablesController],
  providers: [
    PayablesService,
    InstallmentsCalculator,
    PayableInstallmentsManager,
    InstallmentItemHelpersService,
    CreatePayableUseCase,
    UpdatePayableUseCase,
    DeletePayableUseCase,
    ListPayablesUseCase,
    GetPayableUseCase,
    GetPayablePaymentsUseCase,
    DeletePayableInstallmentUseCase,
    UpdatePayableInstallmentUseCase,
    AppendPayableInstallmentsUseCase,
    ListPayableInstallmentItemsUseCase,
    CreatePayableInstallmentItemUseCase,
    UpdatePayableInstallmentItemUseCase,
    DeletePayableInstallmentItemUseCase,
  ],
  exports: [PayablesService],
})
export class PayablesModule {}
