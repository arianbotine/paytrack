export type RawBackendTag =
  | { id: string; name: string; color?: string }
  | { tag: { id: string; name: string; color?: string } };

export interface NormalizedMobileTag {
  id: string;
  name: string;
  color: string;
}

/**
 * Normaliza tags vindas do backend (join-table `{ tag }` ou plano `{ id, name }`).
 */
export function flattenTags(tags?: RawBackendTag[]): NormalizedMobileTag[] {
  if (!tags) return [];
  return tags.map(t => {
    if ('tag' in t) {
      return {
        id: t.tag.id,
        name: t.tag.name,
        color: t.tag.color ?? '#3B82F6',
      };
    }
    return { id: t.id, name: t.name, color: t.color ?? '#3B82F6' };
  });
}

/**
 * Gera N datas de vencimento mensais a partir da primeira data, ajustando o dia
 * ao limite válido de cada mês.
 */
export function buildMonthlyDueDates(
  firstDueDate: string,
  count: number
): string[] {
  const [y, m, d] = firstDueDate.split('-').map(Number);
  const dates: string[] = [];
  for (let i = 0; i < count; i++) {
    const month = m - 1 + i;
    const year = y + Math.floor(month / 12);
    const monthInYear = month % 12;
    const maxDay = new Date(year, monthInYear + 1, 0).getDate();
    const day = Math.min(d, maxDay);
    dates.push(
      `${year}-${String(monthInYear + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    );
  }
  return dates;
}

export interface CommonAccountListFilter {
  status?: string | string[];
  categoryId?: string;
  dueDateFrom?: string;
  dueDateTo?: string;
  nextDueMonth?: string;
  take?: number;
  skip?: number;
}

export function buildAccountListQueryParams(
  filters: CommonAccountListFilter,
  entityParam?: { key: 'vendorId' | 'customerId'; value?: string }
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.status) {
    const statuses = Array.isArray(filters.status)
      ? filters.status
      : [filters.status];
    statuses.forEach(s => params.append('status', s));
  }
  if (entityParam?.value) params.set(entityParam.key, entityParam.value);
  if (filters.categoryId) params.set('categoryId', filters.categoryId);
  if (filters.dueDateFrom)
    params.set('installmentDueDateFrom', filters.dueDateFrom);
  if (filters.dueDateTo) params.set('installmentDueDateTo', filters.dueDateTo);
  if (filters.nextDueMonth) params.set('nextDueMonth', filters.nextDueMonth);

  params.set('take', String(filters.take || 15));
  params.set('skip', String(filters.skip || 0));

  return params;
}

export function unpackPaginatedResponse<T>(
  response: { data: T[]; total: number } | T[]
): { list: T[]; total: number } {
  return {
    list: Array.isArray(response) ? response : response.data,
    total: Array.isArray(response) ? response.length : response.total,
  };
}

export function buildQuickSettlementPayload(
  type: 'payable' | 'receivable',
  installmentId: string,
  dto: {
    amount: number;
    paymentDate?: string;
    paymentMethod?: string;
    reference?: string;
    notes?: string;
    adjustInstallmentAmount?: boolean;
  }
): Record<string, unknown> {
  return {
    type,
    installmentId,
    amount: dto.amount,
    paymentDate: dto.paymentDate || new Date().toISOString().split('T')[0],
    paymentMethod: dto.paymentMethod,
    reference: dto.reference,
    notes: dto.notes,
    ...(dto.adjustInstallmentAmount !== undefined && {
      adjustInstallmentAmount: dto.adjustInstallmentAmount,
    }),
  };
}

export function buildCreateAccountPayload(
  entityField: 'vendorId' | 'customerId',
  entityId: string,
  dto: {
    amount: number;
    firstDueDate: string;
    installmentCount?: number;
    categoryId?: string;
    notes?: string;
    tagIds?: string[];
  }
): Record<string, unknown> {
  const count = dto.installmentCount ?? 1;
  const dueDates = buildMonthlyDueDates(dto.firstDueDate, count);

  const payload: Record<string, unknown> = {
    [entityField]: entityId,
    amount: dto.amount,
    installmentCount: count,
    dueDates,
  };
  if (dto.categoryId) payload.categoryId = dto.categoryId;
  if (dto.notes) payload.notes = dto.notes;
  if (dto.tagIds && dto.tagIds.length > 0) payload.tagIds = dto.tagIds;

  return payload;
}

export function buildUpdateInstallmentPayload(dto: {
  amount?: number;
  notes?: string;
}): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (dto.amount !== undefined) payload.amount = dto.amount;
  if (dto.notes !== undefined) payload.notes = dto.notes;
  return payload;
}

export function resolveNextInstallment<
  T extends { id: string; status: string; dueDate: string },
>(installments: readonly T[]): { nextInstallment?: T; settledCount: number } {
  const pendingInstallments = installments
    .filter(i => i.status !== 'PAID')
    .sort(
      (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
    );

  return {
    nextInstallment: pendingInstallments[0],
    settledCount: installments.filter(i => i.status === 'PAID').length,
  };
}
