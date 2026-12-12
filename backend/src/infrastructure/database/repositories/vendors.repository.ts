import { Injectable } from '@nestjs/common';
import { Vendor } from '../prisma-client';
import { PrismaService } from '../prisma.service';
import { DatabaseClient } from '../transaction.manager';
import {
  BaseTenantRepository,
  TenantModelDelegate,
} from './base-tenant.repository';

export interface VendorCreateData {
  name: string;
  document?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
}

export interface VendorUpdateData extends Partial<VendorCreateData> {
  isActive?: boolean;
}

@Injectable()
export class VendorsRepository extends BaseTenantRepository<
  Vendor,
  VendorCreateData,
  VendorUpdateData
> {
  constructor(prisma: PrismaService) {
    super(prisma, 'Credor', true, { name: 'asc' });
  }

  protected getDelegate(client: DatabaseClient): TenantModelDelegate<Vendor> {
    return client.vendor as unknown as TenantModelDelegate<Vendor>;
  }
}
