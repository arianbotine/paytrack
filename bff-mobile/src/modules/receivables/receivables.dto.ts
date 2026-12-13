import { IsOptional, IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AccountStatus,
  BaseAccountFilterDto,
  BaseCreateAccountBffDto,
  BaseQuickSettlementDto,
  PaymentMethod,
  UpdateInstallmentBffDto,
} from '../shared/account.dto';

export { AccountStatus, PaymentMethod, UpdateInstallmentBffDto };

export class ReceivableFilterDto extends BaseAccountFilterDto {
  @ApiPropertyOptional({
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    description: 'Filtrar por UUID do cliente',
  })
  @IsOptional()
  @IsString()
  customerId?: string;
}

export class QuickReceiveDto extends BaseQuickSettlementDto {}

export class CreateReceivableBffDto extends BaseCreateAccountBffDto {
  @ApiProperty({
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    description: 'UUID do cliente',
  })
  @IsString()
  @IsNotEmpty({ message: 'Cliente é obrigatório' })
  customerId!: string;
}
