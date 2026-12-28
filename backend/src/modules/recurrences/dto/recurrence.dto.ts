import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  RecurrenceEndType,
  RecurrenceFrequency,
} from '../../../infrastructure/database/prisma-client';
import { MAX_FINITE_OCCURRENCES } from '../domain/recurrence-schedule.calculator';

export class CreateRecurrenceInputDto {
  @ApiProperty({
    enum: RecurrenceFrequency,
    example: RecurrenceFrequency.MONTHLY,
  })
  @IsEnum(RecurrenceFrequency, {
    message: 'Espaçamento de recorrência inválido',
  })
  frequency!: RecurrenceFrequency;

  @ApiProperty({
    enum: RecurrenceEndType,
    example: RecurrenceEndType.END_OF_YEAR,
  })
  @IsEnum(RecurrenceEndType, {
    message: 'Regra de término da recorrência inválida',
  })
  endType!: RecurrenceEndType;

  @ApiPropertyOptional({
    example: 12,
    description: 'Mês final (1 a 12), obrigatório quando endType = UNTIL_MONTH',
  })
  @ValidateIf(o => o.endType === RecurrenceEndType.UNTIL_MONTH)
  @IsInt({ message: 'Mês final deve ser um número inteiro' })
  @Min(1, { message: 'Mês final deve estar entre 1 e 12' })
  @Max(12, { message: 'Mês final deve estar entre 1 e 12' })
  endMonth?: number;

  @ApiPropertyOptional({
    example: 2027,
    description: 'Ano final, obrigatório quando endType = UNTIL_MONTH',
  })
  @ValidateIf(o => o.endType === RecurrenceEndType.UNTIL_MONTH)
  @IsInt({ message: 'Ano final deve ser um número inteiro' })
  @Min(2000, { message: 'Ano final inválido' })
  @Max(2100, { message: 'Ano final inválido' })
  endYear?: number;

  @ApiPropertyOptional({
    example: 12,
    description:
      'Quantidade de ocorrências, obrigatória quando endType = OCCURRENCE_COUNT',
  })
  @ValidateIf(o => o.endType === RecurrenceEndType.OCCURRENCE_COUNT)
  @IsInt({ message: 'Quantidade de ocorrências deve ser um número inteiro' })
  @Min(1, { message: 'Quantidade de ocorrências deve ser no mínimo 1' })
  @Max(MAX_FINITE_OCCURRENCES, {
    message: `Quantidade máxima permitida é de ${MAX_FINITE_OCCURRENCES} ocorrências`,
  })
  @IsOptional()
  maxOccurrences?: number;
}
