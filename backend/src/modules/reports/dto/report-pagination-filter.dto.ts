import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class ReportPaginationFilterDto {
  @ApiPropertyOptional({
    description: 'Número de registros a pular',
    default: 0,
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  @Transform(({ value }) =>
    value !== undefined ? Number.parseInt(value, 10) : 0
  )
  skip = 0;

  @ApiPropertyOptional({
    description: 'Número de registros por página',
    default: 25,
    maximum: 200,
  })
  @IsInt()
  @Min(1)
  @Max(200)
  @IsOptional()
  @Transform(({ value }) =>
    value !== undefined ? Number.parseInt(value, 10) : 25
  )
  take = 25;
}
