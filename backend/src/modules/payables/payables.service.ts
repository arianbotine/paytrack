import { Injectable, NotFoundException } from '@nestjs/common';
import { PayablesRepository } from '../../infrastructure/database';
import {
  AppendPayableInstallmentsDto,
  CreateInstallmentItemDto,
  CreatePayableDto,
  PayableFilterDto,
  UpdateInstallmentDto,
  UpdateInstallmentItemDto,
  UpdatePayableDto,
} from './dto/payable.dto';
import {
  AppendPayableInstallmentsUseCase,
  CreatePayableInstallmentItemUseCase,
  CreatePayableUseCase,
  DeletePayableInstallmentItemUseCase,
  DeletePayableInstallmentUseCase,
  DeletePayableUseCase,
  GetPayablePaymentsUseCase,
  ListPayableInstallmentItemsUseCase,
  ListPayablesUseCase,
  UpdatePayableInstallmentItemUseCase,
  UpdatePayableInstallmentUseCase,
  UpdatePayableUseCase,
} from './use-cases';

@Injectable()
export class PayablesService {
  constructor(
    private readonly createPayableUseCase: CreatePayableUseCase,
    private readonly updatePayableUseCase: UpdatePayableUseCase,
    private readonly deletePayableUseCase: DeletePayableUseCase,
    private readonly listPayablesUseCase: ListPayablesUseCase,
    private readonly getPayablePaymentsUseCase: GetPayablePaymentsUseCase,
    private readonly deletePayableInstallmentUseCase: DeletePayableInstallmentUseCase,
    private readonly updatePayableInstallmentUseCase: UpdatePayableInstallmentUseCase,
    private readonly appendPayableInstallmentsUseCase: AppendPayableInstallmentsUseCase,
    private readonly listPayableInstallmentItemsUseCase: ListPayableInstallmentItemsUseCase,
    private readonly createPayableInstallmentItemUseCase: CreatePayableInstallmentItemUseCase,
    private readonly updatePayableInstallmentItemUseCase: UpdatePayableInstallmentItemUseCase,
    private readonly deletePayableInstallmentItemUseCase: DeletePayableInstallmentItemUseCase,
    private readonly payablesRepository: PayablesRepository
  ) {}

  async findAll(organizationId: string, filters?: PayableFilterDto) {
    return this.listPayablesUseCase.execute(organizationId, filters);
  }

  async findOne(id: string, organizationId: string) {
    const payable = await this.payablesRepository.findByIdWithCompleteDetails(
      id,
      organizationId
    );

    if (!payable) {
      throw new NotFoundException('Conta a pagar não encontrada');
    }

    return payable;
  }

  async create(organizationId: string, createDto: CreatePayableDto) {
    return this.createPayableUseCase.execute(organizationId, createDto);
  }

  async update(
    id: string,
    organizationId: string,
    updateDto: UpdatePayableDto
  ) {
    return this.updatePayableUseCase.execute(id, organizationId, updateDto);
  }

  async remove(id: string, organizationId: string) {
    return this.deletePayableUseCase.execute(id, organizationId);
  }

  async getPayments(payableId: string, organizationId: string) {
    return this.getPayablePaymentsUseCase.execute(payableId, organizationId);
  }

  async deleteInstallment(
    payableId: string,
    installmentId: string,
    organizationId: string
  ) {
    return this.deletePayableInstallmentUseCase.execute(
      payableId,
      installmentId,
      organizationId
    );
  }

  async updateInstallment(
    payableId: string,
    installmentId: string,
    organizationId: string,
    updateDto: UpdateInstallmentDto
  ) {
    return this.updatePayableInstallmentUseCase.execute(
      payableId,
      installmentId,
      organizationId,
      updateDto
    );
  }

  async appendInstallments(
    payableId: string,
    organizationId: string,
    dto: AppendPayableInstallmentsDto
  ) {
    return this.appendPayableInstallmentsUseCase.execute(
      payableId,
      organizationId,
      dto
    );
  }

  async listInstallmentItems(
    payableId: string,
    installmentId: string,
    organizationId: string
  ) {
    return this.listPayableInstallmentItemsUseCase.execute(
      payableId,
      installmentId,
      organizationId
    );
  }

  async createInstallmentItem(
    payableId: string,
    installmentId: string,
    organizationId: string,
    dto: CreateInstallmentItemDto
  ) {
    return this.createPayableInstallmentItemUseCase.execute(
      payableId,
      installmentId,
      organizationId,
      dto
    );
  }

  async updateInstallmentItem(
    payableId: string,
    installmentId: string,
    itemId: string,
    organizationId: string,
    dto: UpdateInstallmentItemDto
  ) {
    return this.updatePayableInstallmentItemUseCase.execute(
      payableId,
      installmentId,
      itemId,
      organizationId,
      dto
    );
  }

  async deleteInstallmentItem(
    payableId: string,
    installmentId: string,
    itemId: string,
    organizationId: string
  ) {
    return this.deletePayableInstallmentItemUseCase.execute(
      payableId,
      installmentId,
      itemId,
      organizationId
    );
  }
}
