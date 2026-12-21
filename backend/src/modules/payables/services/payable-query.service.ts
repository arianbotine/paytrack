import { Injectable } from '@nestjs/common';
import {
  AccountSummary,
  PayableListItem,
  PayableSingleDetail,
  PayablesRepository,
} from '../../../infrastructure/database';
import { PayableFilterDto } from '../dto/payable.dto';

@Injectable()
export class PayableQueryService {
  constructor(private readonly payablesRepository: PayablesRepository) {}

  async findManyPaginated(
    organizationId: string,
    filters?: PayableFilterDto
  ): Promise<{
    data: PayableListItem[];
    total: number;
    summary: AccountSummary;
  }> {
    return this.payablesRepository.findPaginated(organizationId, filters);
  }

  async findOne(
    id: string,
    organizationId: string
  ): Promise<PayableSingleDetail | null> {
    return this.payablesRepository.findByIdForDetail(id, organizationId);
  }
}
