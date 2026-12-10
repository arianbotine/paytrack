import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ReportPaginationFilterDto } from './report-pagination-filter.dto';

export enum AccountRankingPeriodType {
  MONTH = 'MONTH',
  YEAR = 'YEAR',
}

export enum AccountRankingSortOrder {
  ASC = 'ASC',
  DESC = 'DESC',
}

export enum AccountRankingType {
  PAYABLE = 'PAYABLE',
  RECEIVABLE = 'RECEIVABLE',
}

export enum AccountRankingTypeFilter {
  ALL = 'ALL',
  PAYABLE = 'PAYABLE',
  RECEIVABLE = 'RECEIVABLE',
}

export enum AccountRankingGroupBy {
  COUNTERPARTY = 'COUNTERPARTY',
  CATEGORY = 'CATEGORY',
}

export class AccountRankingReportFilterDto extends ReportPaginationFilterDto {
  @ApiPropertyOptional({
    enum: AccountRankingTypeFilter,
    default: AccountRankingTypeFilter.ALL,
  })
  @IsEnum(AccountRankingTypeFilter)
  @IsOptional()
  type = AccountRankingTypeFilter.ALL;

  @ApiPropertyOptional({
    enum: AccountRankingGroupBy,
    default: AccountRankingGroupBy.COUNTERPARTY,
  })
  @IsEnum(AccountRankingGroupBy)
  @IsOptional()
  groupBy = AccountRankingGroupBy.COUNTERPARTY;

  @ApiPropertyOptional({
    enum: AccountRankingPeriodType,
    default: AccountRankingPeriodType.YEAR,
  })
  @IsEnum(AccountRankingPeriodType)
  @IsOptional()
  periodType = AccountRankingPeriodType.YEAR;

  @ApiPropertyOptional({
    description: 'Ano de referência',
    default: new Date().getFullYear(),
  })
  @IsInt()
  @Min(1900)
  @Max(2200)
  @IsOptional()
  @Transform(({ value }) =>
    value !== undefined ? Number.parseInt(value, 10) : new Date().getFullYear()
  )
  year = new Date().getFullYear();

  @ApiPropertyOptional({
    description: 'Mês de referência, obrigatório quando periodType=MONTH',
    minimum: 1,
    maximum: 12,
  })
  @IsInt()
  @Min(1)
  @Max(12)
  @IsOptional()
  @Transform(({ value }) =>
    value !== undefined ? Number.parseInt(value, 10) : undefined
  )
  month?: number;

  @ApiPropertyOptional({
    enum: AccountRankingSortOrder,
    default: AccountRankingSortOrder.DESC,
  })
  @IsEnum(AccountRankingSortOrder)
  @IsOptional()
  sortOrder = AccountRankingSortOrder.DESC;
}
