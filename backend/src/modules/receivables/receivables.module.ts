import { Module } from '@nestjs/common';
import { ReceivablesService } from './receivables.service';
import { ReceivablesController } from './receivables.controller';
import { ReceivablesServicesModule } from './services/receivables-services.module';
import { PaymentsModule } from '../payments/payments.module';
import { ReceivableInstallmentsManager } from './domain';
import { InstallmentsCalculator } from '../payables/domain/installments-calculator.service';
import {
  AppendReceivableInstallmentsUseCase,
  CreateReceivableUseCase,
  DeleteReceivableInstallmentUseCase,
  DeleteReceivableUseCase,
  GetReceivablePaymentsUseCase,
  QueryReceivablesUseCase,
  UpdateReceivableInstallmentUseCase,
  UpdateReceivableUseCase,
} from './use-cases';

@Module({
  imports: [ReceivablesServicesModule, PaymentsModule],
  controllers: [ReceivablesController],
  providers: [
    ReceivablesService,
    InstallmentsCalculator,
    ReceivableInstallmentsManager,
    CreateReceivableUseCase,
    UpdateReceivableUseCase,
    DeleteReceivableUseCase,
    QueryReceivablesUseCase,
    GetReceivablePaymentsUseCase,
    DeleteReceivableInstallmentUseCase,
    UpdateReceivableInstallmentUseCase,
    AppendReceivableInstallmentsUseCase,
  ],
  exports: [ReceivablesService, CreateReceivableUseCase],
})
export class ReceivablesModule {}
