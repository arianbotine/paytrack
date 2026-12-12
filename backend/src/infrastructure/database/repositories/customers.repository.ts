import { Injectable } from '@nestjs/common';
import { Customer } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { DatabaseClient } from '../transaction.manager';
import {
  BaseTenantRepository,
  TenantModelDelegate,
} from './base-tenant.repository';

export interface CustomerCreateData {
  name: string;
  document?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
}

export interface CustomerUpdateData extends Partial<CustomerCreateData> {
  isActive?: boolean;
}

@Injectable()
export class CustomersRepository extends BaseTenantRepository<
  Customer,
  CustomerCreateData,
  CustomerUpdateData
> {
  constructor(prisma: PrismaService) {
    super(prisma, 'Devedor', true, { name: 'asc' });
  }

  protected getDelegate(
    client: DatabaseClient
  ): TenantModelDelegate<Customer> {
    return client.customer as unknown as TenantModelDelegate<Customer>;
  }
}
