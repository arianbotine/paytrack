import { Injectable, NotFoundException } from '@nestjs/common';
import { PayableFilterDto } from '../dto/payable.dto';
import { PayableInstallmentCalculator } from '../services/payable-installment-calculator.service';
import { PayableDataTransformer } from '../services/payable-data-transformer.service';
import { PayableQueryService } from '../services/payable-query.service';

@Injectable()
export class ListPayablesUseCase {
  constructor(
    private readonly queryService: PayableQueryService,
    private readonly installmentCalculator: PayableInstallmentCalculator,
    private readonly dataTransformer: PayableDataTransformer
  ) {}

  async execute(organizationId: string, filters?: PayableFilterDto) {
    const { data, total, summary } = await this.queryService.findManyPaginated(
      organizationId,
      filters
    );

    const payableIds = data.map(p => p.id);
    const nextInstallmentInfo =
      await this.installmentCalculator.findNextUnpaidInstallments(payableIds);

    const transformedData = this.dataTransformer.transformPayablesList(data);
    const enrichedData =
      this.dataTransformer.enrichPayablesWithCalculatedFields(
        transformedData,
        nextInstallmentInfo
      );

    return { data: enrichedData, total, summary };
  }
}

@Injectable()
export class GetPayableUseCase {
  constructor(
    private readonly queryService: PayableQueryService,
    private readonly installmentCalculator: PayableInstallmentCalculator,
    private readonly dataTransformer: PayableDataTransformer
  ) {}

  async execute(id: string, organizationId: string) {
    const payable = await this.queryService.findOne(id, organizationId);

    if (!payable) {
      throw new NotFoundException('Conta a pagar não encontrada');
    }

    const nextInstallmentInfo =
      await this.installmentCalculator.findNextUnpaidInstallment(id);

    const transformed = this.dataTransformer.transformPayableSingle(payable);
    return this.dataTransformer.enrichPayableWithCalculatedFields(
      transformed,
      nextInstallmentInfo
    );
  }
}
