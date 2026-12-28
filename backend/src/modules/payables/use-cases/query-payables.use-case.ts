import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { AccountRecurrencesRepository } from '../../../infrastructure/database';
import { RecurrenceAccountType } from '../../../infrastructure/database/prisma-client';
import { getTodayWithoutTime } from '../../../shared/utils/date.utils';
import { RecurrenceMaterializationService } from '../../recurrences';
import { PayableFilterDto } from '../dto/payable.dto';
import { PayableInstallmentCalculator } from '../services/payable-installment-calculator.service';
import { PayableDataTransformer } from '../services/payable-data-transformer.service';
import { PayableQueryService } from '../services/payable-query.service';

function resolveFilterTargetEndDate(filters?: PayableFilterDto): Date | undefined {
  if (filters?.installmentDueDateTo) {
    const parsed = new Date(filters.installmentDueDateTo);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (filters?.nextDueMonth) {
    const [yearStr, monthStr] = filters.nextDueMonth.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    if (!Number.isNaN(year) && !Number.isNaN(month)) {
      return new Date(Date.UTC(year, month, 0));
    }
  }
  return undefined;
}

@Injectable()
export class ListPayablesUseCase {
  constructor(
    private readonly queryService: PayableQueryService,
    private readonly installmentCalculator: PayableInstallmentCalculator,
    private readonly dataTransformer: PayableDataTransformer,
    @Optional()
    private readonly recurrenceMaterializationService?: RecurrenceMaterializationService,
    @Optional()
    private readonly accountRecurrencesRepository?: AccountRecurrencesRepository
  ) {}

  async execute(organizationId: string, filters?: PayableFilterDto) {
    const syncResult = this.recurrenceMaterializationService
      ? await this.recurrenceMaterializationService.ensureUpToDate(
          organizationId,
          {
            accountType: RecurrenceAccountType.PAYABLE,
            targetEndDate: resolveFilterTargetEndDate(filters),
          }
        )
      : { generatedCount: 0, updatedSeriesCount: 0 };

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

    const recurrenceIds = Array.from(
      new Set(
        enrichedData
          .map(
            item =>
              (item as { recurrence?: { id: string } | null }).recurrence?.id
          )
          .filter((id): id is string => Boolean(id))
      )
    );

    if (recurrenceIds.length > 0 && this.accountRecurrencesRepository) {
      const statsMap = await this.accountRecurrencesRepository.getSeriesStatsMap(
        organizationId,
        recurrenceIds,
        RecurrenceAccountType.PAYABLE,
        getTodayWithoutTime()
      );
      for (const item of enrichedData) {
        const rec = (
          item as {
            recurrence?: {
              id: string;
              stats?: {
                totalGeneratedCount: number;
                paidCount: number;
                pendingCount: number;
                futurePendingCount: number;
              };
            } | null;
          }
        ).recurrence;
        if (rec) {
          rec.stats = statsMap.get(rec.id);
        }
      }
    }

    return {
      data: enrichedData,
      total,
      summary,
      ...(syncResult.generatedCount > 0
        ? { recurrenceSync: syncResult }
        : {}),
    };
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
