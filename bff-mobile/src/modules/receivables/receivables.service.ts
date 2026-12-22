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
  ReceivableFilterDto,
  QuickReceiveDto,
  CreateReceivableBffDto,
  UpdateInstallmentBffDto,
} from './receivables.dto';

interface BackendReceivable {
  id: string;
  amount: number;
  status: string;
  createdAt: string;
  updatedAt: string;
  customer?: { id: string; name: string };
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
    /** Receivable installments use receivedAmount in backend responses. */
    receivedAmount?: number;
    /** Backward compatibility in case some responses still expose paidAmount. */
    paidAmount?: number;
    /** Backend-computed remaining (null when PAID). Present in receivable installments. */
    remaining?: number | null;
    status: string;
    notes?: string;
  }>;
}

export interface MobileReceivableListItem {
  id: string;
  amount: number;
  status: string;
  customerName: string | null;
  categoryName: string | null;
  tags: Array<{ id: string; name: string; color: string }>;
  nextDueDate: string | null;
  nextDueAmount: number | null;
  nextInstallmentId: string | null;
  installmentsCount: number;
  receivedInstallments: number;
}

export interface MobileReceivableDetail {
  id: string;
  amount: number;
  status: string;
  createdAt: string;
  customer: { id: string; name: string } | null;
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
  }>;
}

@Injectable()
export class ReceivablesService {
  constructor(private readonly httpClient: HttpClientService) {}

  /**
   * List receivables with mobile-optimized response.
   */
  async findAll(
    accessToken: string,
    filters: ReceivableFilterDto
  ): Promise<{ items: MobileReceivableListItem[]; total: number }> {
    const params = buildAccountListQueryParams(filters, {
      key: 'customerId',
      value: filters.customerId,
    });

    const url = `/receivables?${params.toString()}`;
    const response = await this.httpClient.get<
      { data: BackendReceivable[]; total: number } | BackendReceivable[]
    >(url, accessToken);

    const { list, total } = unpackPaginatedResponse(response);
    const items = list.map(receivable => this.transformToListItem(receivable));

    return { items, total };
  }

  /**
   * Get single receivable detail.
   */
  async findOne(
    accessToken: string,
    id: string
  ): Promise<MobileReceivableDetail> {
    const data = await this.httpClient.get<BackendReceivable>(
      `/receivables/${id}`,
      accessToken
    );
    return this.transformToDetail(data);
  }

  /**
   * Quick receive - register payment for a receivable installment.
   */
  async quickReceive(
    accessToken: string,
    _receivableId: string,
    installmentId: string,
    dto: QuickReceiveDto
  ) {
    const payload = buildQuickSettlementPayload(
      'receivable',
      installmentId,
      dto
    );

    return this.httpClient.post('/payments/quick', payload, accessToken, {
      headers: { 'idempotency-key': randomUUID() },
    });
  }

  /**
   * Create a new receivable.
   */
  async create(
    accessToken: string,
    dto: CreateReceivableBffDto
  ): Promise<{ id: string }> {
    const payload = buildCreateAccountPayload(
      'customerId',
      dto.customerId,
      dto
    );

    return this.httpClient.post<{ id: string }>(
      '/receivables',
      payload,
      accessToken,
      { headers: { 'idempotency-key': randomUUID() } }
    );
  }

  /**
   * Update a receivable installment (amount and/or notes).
   */
  async updateInstallment(
    accessToken: string,
    receivableId: string,
    installmentId: string,
    dto: UpdateInstallmentBffDto
  ): Promise<unknown> {
    const payload = buildUpdateInstallmentPayload(dto);
    return this.httpClient.patch<unknown>(
      `/receivables/${receivableId}/installments/${installmentId}`,
      payload,
      accessToken
    );
  }

  /**
   * Get payment history for a receivable.
   */
  async getPayments(accessToken: string, id: string) {
    return this.httpClient.get(`/receivables/${id}/payments`, accessToken);
  }

  private transformToListItem(
    receivable: BackendReceivable
  ): MobileReceivableListItem {
    const { nextInstallment, settledCount } = resolveNextInstallment(
      receivable.installments
    );

    const nextDueAmount = nextInstallment
      ? (nextInstallment.remaining ??
        nextInstallment.amount -
          (nextInstallment.receivedAmount ?? nextInstallment.paidAmount ?? 0))
      : null;

    return {
      id: receivable.id,
      amount: receivable.amount,
      status: receivable.status,
      customerName: receivable.customer?.name || null,
      categoryName: receivable.category?.name || null,
      tags: flattenTags(receivable.tags),
      nextDueDate: nextInstallment?.dueDate
        ? nextInstallment.dueDate.split('T')[0]
        : null,
      nextDueAmount,
      nextInstallmentId: nextInstallment?.id ?? null,
      installmentsCount: receivable.installments.length,
      receivedInstallments: settledCount,
    };
  }

  private transformToDetail(
    receivable: BackendReceivable
  ): MobileReceivableDetail {
    return {
      id: receivable.id,
      amount: receivable.amount,
      status: receivable.status,
      createdAt: receivable.createdAt,
      customer: receivable.customer || null,
      category: receivable.category || null,
      tags: flattenTags(receivable.tags),
      installments: receivable.installments.map(i => {
        const receivedAmount = i.receivedAmount ?? i.paidAmount ?? 0;
        const remaining = i.remaining ?? Math.max(i.amount - receivedAmount, 0);
        return {
          id: i.id,
          installmentNumber: i.installmentNumber,
          dueDate: i.dueDate.split('T')[0],
          amount: i.amount,
          paidAmount: receivedAmount,
          remaining,
          status: i.status,
          notes: i.notes || null,
        };
      }),
    };
  }
}
