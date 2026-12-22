import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { HttpClientService } from '../../infrastructure/http-client.service';
import {
  buildAccountListQueryParams,
  buildCreateAccountPayload,
  buildQuickSettlementPayload,
  buildUpdateInstallmentPayload,
  flattenTags,
  resolveNextInstallment,
  unpackPaginatedResponse,
} from '../../shared/account-bff.helpers';
import {
  PayableFilterDto,
  QuickPayDto,
  CreatePayableBffDto,
  UpdateInstallmentBffDto,
  CreateInstallmentItemBffDto,
  UpdateInstallmentItemBffDto,
} from './payables.dto';

interface BackendPayable {
  id: string;
  amount: number;
  status: string;
  createdAt: string;
  updatedAt: string;
  vendor?: { id: string; name: string };
  category?: { id: string; name: string; color?: string };
  tags?: Array<
    | { id: string; name: string }
    | { tag: { id: string; name: string; color?: string } }
  >;
  installments: Array<{
    id: string;
    installmentNumber: number;
    dueDate: string;
    amount: number;
    paidAmount: number;
    remaining?: number | null;
    status: string;
    notes?: string;
    lineItemsCount?: number;
    lineItems?: Array<{ id: string }>;
    _count?: { lineItems?: number };
  }>;
}

export interface MobilePayableListItem {
  id: string;
  amount: number;
  status: string;
  vendorName: string | null;
  categoryName: string | null;
  tags: Array<{ id: string; name: string; color: string }>;
  nextDueDate: string | null;
  nextDueAmount: number | null;
  nextInstallmentId: string | null;
  installmentsCount: number;
  paidInstallments: number;
}

export interface MobilePayableDetail {
  id: string;
  amount: number;
  status: string;
  createdAt: string;
  vendor: { id: string; name: string } | null;
  category: { id: string; name: string } | null;
  tags: Array<{ id: string; name: string }>;
  installments: Array<{
    id: string;
    installmentNumber: number;
    dueDate: string;
    amount: number;
    paidAmount: number;
    remaining: number;
    status: string;
    notes: string | null;
    lineItemsCount: number;
  }>;
}

@Injectable()
export class PayablesService {
  constructor(private readonly httpClient: HttpClientService) {}

  /**
   * List payables with mobile-optimized response.
   */
  async findAll(
    accessToken: string,
    filters: PayableFilterDto
  ): Promise<{ items: MobilePayableListItem[]; total: number }> {
    const params = buildAccountListQueryParams(filters, {
      key: 'vendorId',
      value: filters.vendorId,
    });

    const url = `/payables?${params.toString()}`;
    const response = await this.httpClient.get<
      { data: BackendPayable[]; total: number } | BackendPayable[]
    >(url, accessToken);

    const { list, total } = unpackPaginatedResponse(response);
    const items = list.map(payable => this.transformToListItem(payable));

    return { items, total };
  }

  /**
   * Get single payable detail.
   */
  async findOne(accessToken: string, id: string): Promise<MobilePayableDetail> {
    const data = await this.httpClient.get<BackendPayable>(
      `/payables/${id}`,
      accessToken
    );
    return this.transformToDetail(data);
  }

  /**
   * Quick pay - register payment for a payable installment.
   */
  async quickPay(
    accessToken: string,
    _payableId: string,
    installmentId: string,
    dto: QuickPayDto
  ) {
    const payload = buildQuickSettlementPayload('payable', installmentId, dto);

    return this.httpClient.post('/payments/quick', payload, accessToken, {
      headers: { 'idempotency-key': randomUUID() },
    });
  }

  /**
   * Create a new payable. Receives firstDueDate + installmentCount and
   * auto-calculates the monthly due dates array required by the backend.
   */
  async create(
    accessToken: string,
    dto: CreatePayableBffDto
  ): Promise<{ id: string }> {
    const payload = buildCreateAccountPayload('vendorId', dto.vendorId, dto);

    return this.httpClient.post<{ id: string }>(
      '/payables',
      payload,
      accessToken,
      { headers: { 'idempotency-key': randomUUID() } }
    );
  }

  /**
   * Update a payable installment (amount and/or notes).
   */
  async updateInstallment(
    accessToken: string,
    payableId: string,
    installmentId: string,
    dto: UpdateInstallmentBffDto
  ): Promise<unknown> {
    const payload = buildUpdateInstallmentPayload(dto);
    return this.httpClient.patch<unknown>(
      `/payables/${payableId}/installments/${installmentId}`,
      payload,
      accessToken
    );
  }

  /**
   * Get payment history for a payable.
   */
  async getPayments(accessToken: string, id: string) {
    return this.httpClient.get(`/payables/${id}/payments`, accessToken);
  }

  private transformToListItem(payable: BackendPayable): MobilePayableListItem {
    const { nextInstallment, settledCount } = resolveNextInstallment(
      payable.installments
    );

    return {
      id: payable.id,
      amount: payable.amount,
      status: payable.status,
      vendorName: payable.vendor?.name || null,
      categoryName: payable.category?.name || null,
      tags: flattenTags(payable.tags),
      nextDueDate: nextInstallment?.dueDate
        ? nextInstallment.dueDate.split('T')[0]
        : null,
      nextDueAmount: nextInstallment
        ? nextInstallment.amount - nextInstallment.paidAmount
        : null,
      nextInstallmentId: nextInstallment?.id ?? null,
      installmentsCount: payable.installments.length,
      paidInstallments: settledCount,
    };
  }

  private transformToDetail(payable: BackendPayable): MobilePayableDetail {
    return {
      id: payable.id,
      amount: payable.amount,
      status: payable.status,
      createdAt: payable.createdAt,
      vendor: payable.vendor || null,
      category: payable.category || null,
      tags: flattenTags(payable.tags),
      installments: payable.installments.map(i => ({
        id: i.id,
        installmentNumber: i.installmentNumber,
        dueDate: i.dueDate.split('T')[0],
        amount: i.amount,
        paidAmount: i.paidAmount,
        remaining: i.remaining ?? i.amount - i.paidAmount,
        status: i.status,
        notes: i.notes || null,
        lineItemsCount:
          i.lineItemsCount ?? i._count?.lineItems ?? i.lineItems?.length ?? 0,
      })),
    };
  }

  /**
   * List installment items for a specific installment.
   */
  async listInstallmentItems(
    accessToken: string,
    payableId: string,
    installmentId: string
  ) {
    return this.httpClient.get(
      `/payables/${payableId}/installments/${installmentId}/items`,
      accessToken
    );
  }

  /**
   * Create an installment item.
   */
  async createInstallmentItem(
    accessToken: string,
    payableId: string,
    installmentId: string,
    dto: CreateInstallmentItemBffDto
  ) {
    return this.httpClient.post(
      `/payables/${payableId}/installments/${installmentId}/items`,
      dto,
      accessToken,
      { headers: { 'idempotency-key': randomUUID() } }
    );
  }

  /**
   * Update an installment item.
   */
  async updateInstallmentItem(
    accessToken: string,
    payableId: string,
    installmentId: string,
    itemId: string,
    dto: UpdateInstallmentItemBffDto
  ) {
    return this.httpClient.patch(
      `/payables/${payableId}/installments/${installmentId}/items/${itemId}`,
      dto,
      accessToken
    );
  }

  /**
   * Delete an installment item.
   */
  async deleteInstallmentItem(
    accessToken: string,
    payableId: string,
    installmentId: string,
    itemId: string
  ) {
    return this.httpClient.delete(
      `/payables/${payableId}/installments/${installmentId}/items/${itemId}`,
      accessToken
    );
  }
}
