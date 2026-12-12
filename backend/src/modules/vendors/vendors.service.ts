import { Injectable } from '@nestjs/common';
import { Vendor } from '../../infrastructure/database/prisma-client';
import {
  PayablesRepository,
  VendorsRepository,
} from '../../infrastructure/database';
import { CreateVendorDto, UpdateVendorDto } from './dto/vendor.dto';
import { BaseEntityService } from '../shared/base-entity.service';

@Injectable()
export class VendorsService extends BaseEntityService<
  Vendor,
  CreateVendorDto,
  UpdateVendorDto
> {
  constructor(
    vendorsRepository: VendorsRepository,
    private readonly payablesRepository: PayablesRepository
  ) {
    super(vendorsRepository, 'Credor');
  }

  protected async checkIfInUse(
    id: string,
    organizationId: string
  ): Promise<boolean> {
    const count = await this.payablesRepository.countByVendor(
      id,
      organizationId
    );
    return count > 0;
  }
}
