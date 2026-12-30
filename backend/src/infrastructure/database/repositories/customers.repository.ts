import { Injectable } from '@nestjs/common';
import { Customer } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { DatabaseClient, resolveDbClient } from '../transaction.manager';
import { TransactionContext } from '../types/transaction.types';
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

  protected getDelegate(client: DatabaseClient): TenantModelDelegate<Customer> {
    return client.customer as unknown as TenantModelDelegate<Customer>;
  }

  async countByIdsInOrganization(
    organizationId: string,
    customerIds: string[],
    tx?: TransactionContext
  ): Promise<number> {
    if (customerIds.length === 0) {
      return 0;
    }

    const db = resolveDbClient(this.prisma, tx);
    return db.customer.count({
      where: {
        organizationId,
        id: { in: customerIds },
      },
    });
  }
}
