import { IsEnum, IsOptional, IsArray, IsUUID } from 'class-validator';
import {
  ApiProperty,
  ApiPropertyOptional,
  PartialType,
  OmitType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ReceivableStatus } from '../domain/receivable-status.enum';
import {
  AppendAccountInstallmentsDto,
  BaseAccountFilterDto,
  BaseCreateAccountDto,
  CreatePaymentOnAccountDto,
  UpdateInstallmentDto,
} from '../../../shared/dto';

export { CreatePaymentOnAccountDto, UpdateInstallmentDto };

export class AppendReceivableInstallmentsDto extends AppendAccountInstallmentsDto {}

export class CreateReceivableDto extends BaseCreateAccountDto {
  @ApiProperty({ example: 'uuid-do-cliente' })
  @IsUUID()
  customerId!: string;

  @ApiPropertyOptional({
    example: 'uuid-do-agendamento',
    description: 'Agendamento vinculado para rastreabilidade',
  })
  @IsUUID()
  @IsOptional()
  appointmentId?: string;

  @ApiPropertyOptional({
    example: 'uuid-do-participante-do-agendamento',
    description: 'Participante específico vinculado em agendamentos multi-cliente',
  })
  @IsUUID()
  @IsOptional()
  appointmentParticipantId?: string;

  @ApiPropertyOptional({
    example: 'uuid-da-serie-de-agendamentos',
    description: 'Série de agendamentos vinculada (pacote fechado ou cobrança periódica)',
  })
  @IsUUID()
  @IsOptional()
  appointmentSeriesId?: string;
}

export class UpdateReceivableDto extends PartialType(
  OmitType(CreateReceivableDto, [
    'installmentCount',
    'dueDates',
    'appointmentId',
    'appointmentParticipantId',
    'appointmentSeriesId',
  ] as const)
) {}

export class ReceivableFilterDto extends BaseAccountFilterDto {
  @ApiPropertyOptional({ example: 'uuid-do-cliente' })
  @IsUUID()
  @IsOptional()
  customerId?: string;

  @ApiPropertyOptional({
    type: [String],
    enum: ReceivableStatus,
    example: [ReceivableStatus.PENDING, ReceivableStatus.PARTIAL],
  })
  @IsArray()
  @IsEnum(ReceivableStatus, { each: true })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value === 'string') {
      return value.split(',').map((s: string) => s.trim());
    }
    return value;
  })
  status?: ReceivableStatus[];
}
