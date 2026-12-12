import { Injectable } from '@nestjs/common';
import {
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
  ): Promise<{ data: ReceivableListItem[]; total: number }> {
    return this.receivablesRepository.findPaginated(organizationId, filters);
  }

  async findOne(
    id: string,
    organizationId: string
  ): Promise<ReceivableSingleDetail | null> {
    return this.receivablesRepository.findByIdForDetail(id, organizationId);
  }
}
