import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { AccountRecurrencesRepository } from '../../../infrastructure/database';
import { RecurrenceAccountType } from '../../../infrastructure/database/prisma-client';
import { getTodayWithoutTime } from '../../../shared/utils/date.utils';
import { RecurrenceMaterializationService } from '../../recurrences';
import { ReceivableFilterDto } from '../dto/receivable.dto';
import { ReceivableInstallmentCalculator } from '../services/receivable-installment-calculator.service';
import { ReceivableDataTransformer } from '../services/receivable-data-transformer.service';
import { ReceivableQueryService } from '../services/receivable-query.service';

function resolveFilterTargetEndDate(
  filters?: ReceivableFilterDto
): Date | undefined {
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
export class QueryReceivablesUseCase {
  constructor(
    private readonly queryService: ReceivableQueryService,
    private readonly installmentCalculator: ReceivableInstallmentCalculator,
    private readonly dataTransformer: ReceivableDataTransformer,
    @Optional()
    private readonly recurrenceMaterializationService?: RecurrenceMaterializationService,
    @Optional()
    private readonly accountRecurrencesRepository?: AccountRecurrencesRepository
  ) {}

  async findAll(organizationId: string, filters?: ReceivableFilterDto) {
    const syncResult = this.recurrenceMaterializationService
      ? await this.recurrenceMaterializationService.ensureUpToDate(
          organizationId,
          {
            accountType: RecurrenceAccountType.RECEIVABLE,
            targetEndDate: resolveFilterTargetEndDate(filters),
          }
        )
      : { generatedCount: 0, updatedSeriesCount: 0 };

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
        RecurrenceAccountType.RECEIVABLE,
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
