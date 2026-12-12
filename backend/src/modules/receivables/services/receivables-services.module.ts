import { Module } from '@nestjs/common';
import { ReceivableInstallmentCalculator } from './receivable-installment-calculator.service';
import { ReceivableDataTransformer } from './receivable-data-transformer.service';
import { ReceivableQueryService } from './receivable-query.service';

@Module({
  providers: [
    ReceivableInstallmentCalculator,
    ReceivableDataTransformer,
    ReceivableQueryService,
  ],
  exports: [
    ReceivableInstallmentCalculator,
    ReceivableDataTransformer,
    ReceivableQueryService,
  ],
})
export class ReceivablesServicesModule {}
