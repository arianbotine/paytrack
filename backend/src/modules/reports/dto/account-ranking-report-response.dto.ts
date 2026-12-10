import { ApiProperty } from '@nestjs/swagger';
import { AccountRankingType } from './account-ranking-report-filter.dto';

export class AccountRankingReportRowDto {
  @ApiProperty({ enum: AccountRankingType })
  type!: AccountRankingType;

  @ApiProperty({ nullable: true })
  groupId!: string | null;

  @ApiProperty()
  groupName!: string;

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
