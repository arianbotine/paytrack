import { Injectable, NotFoundException } from '@nestjs/common';
import { ReceivableFilterDto } from '../dto/receivable.dto';
import { ReceivableInstallmentCalculator } from '../services/receivable-installment-calculator.service';
import { ReceivableDataTransformer } from '../services/receivable-data-transformer.service';
import { ReceivableQueryService } from '../services/receivable-query.service';

@Injectable()
export class QueryReceivablesUseCase {
  constructor(
    private readonly queryService: ReceivableQueryService,
    private readonly installmentCalculator: ReceivableInstallmentCalculator,
    private readonly dataTransformer: ReceivableDataTransformer
  ) {}

  async findAll(organizationId: string, filters?: ReceivableFilterDto) {
    const { data, total, summary } = await this.queryService.findManyPaginated(
      organizationId,
      filters
    );

    const receivableIds = data.map(r => r.id);
    const nextInstallmentInfo =
      await this.installmentCalculator.findNextUnpaidInstallments(
        receivableIds
      );

    const transformedData = this.dataTransformer.transformReceivablesList(data);
    const enrichedData =
      this.dataTransformer.enrichReceivablesWithCalculatedFields(
        transformedData,
        nextInstallmentInfo
      );

    return { data: enrichedData, total, summary };
  }

  async findOne(id: string, organizationId: string) {
    const receivable = await this.queryService.findOne(id, organizationId);

    if (!receivable) {
      throw new NotFoundException('Conta a receber não encontrada');
    }

    const nextInstallmentInfo =
      await this.installmentCalculator.findNextUnpaidInstallment(id);

    const transformed =
      this.dataTransformer.transformReceivableSingle(receivable);
    return this.dataTransformer.enrichReceivableWithCalculatedFields(
      transformed,
      nextInstallmentInfo
    );
  }
}
