import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional, Matches } from 'class-validator';
import { ReportPaginationFilterDto } from './report-pagination-filter.dto';

export enum PendingAccountType {
  ALL = 'ALL',
  PAYABLE = 'PAYABLE',
  RECEIVABLE = 'RECEIVABLE',
}

export enum PendingAccountsDueStatus {
  UPCOMING = 'UPCOMING',
  OVERDUE = 'OVERDUE',
}

export class PendingAccountsReportFilterDto extends ReportPaginationFilterDto {
  @ApiPropertyOptional({
    enum: PendingAccountType,
    default: PendingAccountType.ALL,
  })
  @IsEnum(PendingAccountType)
  @IsOptional()
  type: PendingAccountType = PendingAccountType.ALL;

  @ApiPropertyOptional({
    enum: PendingAccountsDueStatus,
    default: PendingAccountsDueStatus.UPCOMING,
  })
  @IsEnum(PendingAccountsDueStatus)
  @IsOptional()
  dueStatus: PendingAccountsDueStatus = PendingAccountsDueStatus.UPCOMING;

  @ApiPropertyOptional({
    description: 'Data inicial do vencimento (YYYY-MM-DD)',
  })
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional({ description: 'Data final do vencimento (YYYY-MM-DD)' })
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsOptional()
  endDate?: string;
}
