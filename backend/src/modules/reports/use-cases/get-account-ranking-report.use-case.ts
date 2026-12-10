import { BadRequestException, Injectable } from '@nestjs/common';
import {
  AccountRankingReportFilterDto,
  AccountRankingReportResponseDto,
} from '../dto';
import { AccountRankingReportRepository } from '../repositories';

@Injectable()
export class GetAccountRankingReportUseCase {
  constructor(private readonly repository: AccountRankingReportRepository) {}

  async execute(
    organizationId: string,
    filters: AccountRankingReportFilterDto
  ): Promise<AccountRankingReportResponseDto> {
    if (filters.periodType === 'MONTH' && filters.month === undefined) {
      throw new BadRequestException(
        'O mês é obrigatório para o ranking mensal de contas'
      );
    }

    const { data, total } = await this.repository.findByFilters(
      organizationId,
      filters
    );

    return {
      data: data.map(row => ({
        type: row.type,
        groupId: row.group_id,
        groupName: row.group_name,
        installmentCount: Number(row.installment_count),
        totalAmount: Number(row.total_amount),
      })),
      total: Number(total),
    };
  }
}
