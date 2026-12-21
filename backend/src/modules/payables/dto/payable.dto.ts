import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsArray,
  IsUUID,
  Min,
  IsInt,
  IsBoolean,
  MaxLength,
  ArrayUnique,
} from 'class-validator';
import {
  ApiProperty,
  ApiPropertyOptional,
  PartialType,
  OmitType,
} from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import { PayableStatus } from '../domain/payable-status.enum';
import {
  AppendAccountInstallmentsDto,
  BaseAccountFilterDto,
  BaseCreateAccountDto,
  CreatePaymentOnAccountDto,
  UpdateInstallmentDto,
} from '../../../shared/dto';

export { CreatePaymentOnAccountDto, UpdateInstallmentDto };

export class AppendPayableInstallmentsDto extends AppendAccountInstallmentsDto {}

export class CreatePayableDto extends BaseCreateAccountDto {
  @ApiProperty({ example: 'uuid-do-fornecedor' })
  @IsUUID()
  vendorId!: string;
}

export class UpdatePayableDto extends PartialType(
  OmitType(CreatePayableDto, ['installmentCount', 'dueDates'] as const)
) {}

export class PayableFilterDto extends BaseAccountFilterDto {
  @ApiPropertyOptional({ example: 'uuid-do-fornecedor' })
  @IsUUID()
  @IsOptional()
  vendorId?: string;

  @ApiPropertyOptional({
    type: [String],
    enum: PayableStatus,
    example: [PayableStatus.PENDING, PayableStatus.PARTIAL],
  })
  @IsArray()
  @IsEnum(PayableStatus, { each: true })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      return value.split(',').map((s: string) => s.trim());
    }
    return value;
  })
  status?: PayableStatus[];
}

export interface AffectedInstallmentCapacity {
  installmentNumber: number;
  installmentId: string;
  currentCapacity: number;
  splitAmount: number;
  adjustmentNeeded: number;
}

export class CreateInstallmentItemDto {
  @ApiProperty({ example: 'Bolo de aniversário' })
  @IsString({ message: 'Descrição é obrigatória' })
  @MaxLength(200, { message: 'Descrição deve ter no máximo 200 caracteres' })
  description!: string;

  @ApiProperty({ example: 150.75 })
  @IsNumber({}, { message: 'Valor deve ser um número válido' })
  @Min(0.01, { message: 'Valor deve ser maior que zero' })
  @Type(() => Number)
  @Transform(({ value }) =>
    typeof value === 'number' ? Math.round(value * 100) / 100 : value
  )
  amount!: number;

  @ApiPropertyOptional({
    type: [String],
    example: ['uuid-tag-1', 'uuid-tag-2'],
    description: 'Tags específicas do item da parcela',
  })
  @IsArray()
  @ArrayUnique({ message: 'Tags duplicadas não são permitidas' })
  @IsUUID('4', { each: true })
  @IsOptional()
  tagIds?: string[];

  @ApiPropertyOptional({
    example: 'uuid-category-1',
    description: 'Categoria do item da parcela (opcional)',
  })
  @IsUUID('4', { message: 'categoryId deve ser um UUID válido' })
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({
    example: 1,
    description: 'Ordem de exibição do item na parcela',
  })
  @IsInt({ message: 'Ordem deve ser um número inteiro' })
  @Min(0, { message: 'Ordem deve ser maior ou igual a zero' })
  @Type(() => Number)
  @IsOptional()
  sortOrder?: number;

  @ApiPropertyOptional({
    example: 3,
    description:
      'Quantidade de parcelas em que o item será distribuído, a partir da parcela atual. Padrão: 1 (somente a parcela atual).',
  })
  @IsInt({ message: 'Número de parcelas deve ser um inteiro' })
  @Min(1, { message: 'Número de parcelas deve ser pelo menos 1' })
  @Type(() => Number)
  @IsOptional()
  splitCount?: number;

  @ApiPropertyOptional({
    example: false,
    description:
      'Se true, ajusta automaticamente o valor das parcelas que não comportam o split. Padrão: false.',
  })
  @IsBoolean({ message: 'forceAdjustInstallmentAmount deve ser booleano' })
  @IsOptional()
  forceAdjustInstallmentAmount?: boolean;
}

export class UpdateInstallmentItemDto extends PartialType(
  OmitType(CreateInstallmentItemDto, [
    'splitCount',
    'forceAdjustInstallmentAmount',
  ] as const)
) {}
