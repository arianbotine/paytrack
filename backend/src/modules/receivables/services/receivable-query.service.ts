import { Injectable } from '@nestjs/common';
import {
  AccountSummary,
  ReceivableListItem,
  ReceivableSingleDetail,
  ReceivablesRepository,
} from '../../../infrastructure/database';
import { ReceivableFilterDto } from '../dto/receivable.dto';

@Injectable()
export class ReceivableQueryService {
  constructor(private readonly receivablesRepository: ReceivablesRepository) {}

  async findManyPaginated(
    organizationId: string,
    filters?: ReceivableFilterDto
  ): Promise<{
    data: ReceivableListItem[];
    total: number;
    summary: AccountSummary;
  }> {
    return this.receivablesRepository.findPaginated(organizationId, filters);
  }

  async findOne(
    id: string,
    organizationId: string
  ): Promise<ReceivableSingleDetail | null> {
    return this.receivablesRepository.findByIdForDetail(id, organizationId);
  }
}
