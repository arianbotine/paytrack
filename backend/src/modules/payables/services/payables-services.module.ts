import { Module } from '@nestjs/common';
import { PayableInstallmentCalculator } from './payable-installment-calculator.service';
import { PayableDataTransformer } from './payable-data-transformer.service';
import { PayableQueryService } from './payable-query.service';

@Module({
  providers: [
    PayableInstallmentCalculator,
    PayableDataTransformer,
    PayableQueryService,
  ],
  exports: [
    PayableInstallmentCalculator,
    PayableDataTransformer,
    PayableQueryService,
  ],
})
export class PayablesServicesModule {}
