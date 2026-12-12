import { IsString, IsOptional, IsBoolean, IsEnum } from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { CategoryType } from '../../../infrastructure/database/prisma-client';

export class CreateCategoryDto {
  @ApiProperty({ example: 'Aluguel' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.toUpperCase() : value
  )
  @IsString()
  name!: string;

  @ApiProperty({ enum: CategoryType, example: CategoryType.PAYABLE })
  @IsEnum(CategoryType)
  type!: CategoryType;

  @ApiPropertyOptional({ example: '#EF4444' })
  @IsString()
  @IsOptional()
  color?: string;

  @ApiPropertyOptional({ example: 'Despesas com aluguel' })
  @IsString()
  @IsOptional()
  description?: string;
}

export class UpdateCategoryDto extends PartialType(CreateCategoryDto) {
  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
