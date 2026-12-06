import { ApiProperty } from '@nestjs/swagger';
import { AccountRankingType } from './account-ranking-report-filter.dto';

export class AccountRankingReportRowDto {
  @ApiProperty({ enum: AccountRankingType })
  type!: AccountRankingType;

  @ApiProperty()
  accountId!: string;

  @ApiProperty()
  counterpartyName!: string;

  @ApiProperty({ nullable: true })
  categoryName!: string | null;

  @ApiProperty({ nullable: true })
  accountNotes!: string | null;

  @ApiProperty()
  installmentCount!: number;

  @ApiProperty()
  totalAmount!: number;
}

export class AccountRankingReportResponseDto {
  @ApiProperty({ type: [AccountRankingReportRowDto] })
  data!: AccountRankingReportRowDto[];

  @ApiProperty()
  total!: number;
}
