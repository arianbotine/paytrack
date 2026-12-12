import { Injectable } from '@nestjs/common';
import { Customer } from '../../infrastructure/database/prisma-client';
import {
  CustomersRepository,
  ReceivablesRepository,
} from '../../infrastructure/database';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto';
import { BaseEntityService } from '../shared/base-entity.service';

@Injectable()
export class CustomersService extends BaseEntityService<
  Customer,
  CreateCustomerDto,
  UpdateCustomerDto
> {
  constructor(
    customersRepository: CustomersRepository,
    private readonly receivablesRepository: ReceivablesRepository
  ) {
    super(customersRepository, 'Devedor');
  }

  protected async checkIfInUse(
    id: string,
    organizationId: string
  ): Promise<boolean> {
    const count = await this.receivablesRepository.countByCustomer(
      id,
      organizationId
    );
    return count > 0;
  }
}
