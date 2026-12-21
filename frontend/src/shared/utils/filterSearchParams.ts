import { addDays, endOfMonth, format, startOfMonth, subDays } from 'date-fns';
import type { AccountSortBy, AccountSortOrder } from '../hooks/useAccounts';

export type DueDatePreset = 'overdue' | 'today' | 'next7' | 'thisMonth';

export interface AccountListFilterState {
  status: string[];
  entityId: string | null;
  categoryId: string | null;
  tagIds: string[];
  installmentTagIds: string[];
  showOverdueOnly: boolean;
  duePreset: DueDatePreset | null;
  nextDueMonth: string | null;
  search: string;
  sortBy: AccountSortBy;
  sortOrder: AccountSortOrder;
}

export interface PaymentListFilterState {
  method: string[];
  type: 'ALL' | 'payable' | 'receivable';
  vendorId: string | null;
  customerId: string | null;
  dateFrom: string | null;
  dateTo: string | null;
  search: string;
  sortBy: 'paymentDate' | 'createdAt' | 'amount';
  sortOrder: 'asc' | 'desc';
}

const VALID_MONTH_PATTERN = /^\d{4}-\d{2}$/;
const VALID_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const VALID_DUE_PRESETS = new Set<DueDatePreset>([
  'overdue',
  'today',
  'next7',
  'thisMonth',
]);
const VALID_ACCOUNT_SORT_BY = new Set<AccountSortBy>([
  'nextDueDate',
  'amount',
  'counterparty',
  'status',
  'createdAt',
]);

function parseCsvParam(value: string | null): string[] {
  if (!value) {
    return [];
  }
  return value
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

/**
 * Retorna a data de ontem no fuso horário local no formato `yyyy-MM-dd`,
 * evitando deslocamento de dia causado por `toISOString()`.
 */
export function getLocalYesterdayDate(): string {
  return format(subDays(new Date(), 1), 'yyyy-MM-dd');
}

/**
 * Calcula o intervalo `installmentDueDateFrom`/`installmentDueDateTo` em data local
 * para os presets rápidos de vencimento das telas de contas.
 */
export function getDueDateRangeForPreset(preset: DueDatePreset | null): {
  from?: string;
  to?: string;
} {
  if (!preset) return {};
  const today = new Date();
  switch (preset) {
    case 'overdue':
      return { to: format(subDays(today, 1), 'yyyy-MM-dd') };
    case 'today': {
      const dateStr = format(today, 'yyyy-MM-dd');
      return { from: dateStr, to: dateStr };
    }
    case 'next7':
      return {
        from: format(today, 'yyyy-MM-dd'),
        to: format(addDays(today, 7), 'yyyy-MM-dd'),
      };
    case 'thisMonth':
      return {
        from: format(startOfMonth(today), 'yyyy-MM-dd'),
        to: format(endOfMonth(today), 'yyyy-MM-dd'),
      };
  }
}

export function parseAccountFiltersFromSearchParams(
  searchParams: URLSearchParams,
  entityParamKey: 'vendorId' | 'customerId'
): AccountListFilterState {
  const nextDueMonthParam = searchParams.get('nextDueMonth');
  const rawPreset = searchParams.get('duePreset') as DueDatePreset | null;
  const legacyOverdue = searchParams.get('overdue') === '1';
  const duePreset: DueDatePreset | null =
    rawPreset && VALID_DUE_PRESETS.has(rawPreset)
      ? rawPreset
      : legacyOverdue
        ? 'overdue'
        : null;
  const rawSortBy = searchParams.get('sortBy') as AccountSortBy | null;
  const sortBy: AccountSortBy =
    rawSortBy && VALID_ACCOUNT_SORT_BY.has(rawSortBy) ? rawSortBy : 'createdAt';
  const rawSortOrder = searchParams.get('sortOrder');
  const sortOrder: AccountSortOrder =
    rawSortOrder === 'asc' || rawSortOrder === 'desc'
      ? rawSortOrder
      : sortBy === 'nextDueDate'
        ? 'asc'
        : 'desc';

  return {
    status: parseCsvParam(searchParams.get('status')),
    entityId: searchParams.get(entityParamKey) || null,
    categoryId: searchParams.get('categoryId') || null,
    tagIds: parseCsvParam(searchParams.get('tagIds')),
    installmentTagIds: parseCsvParam(searchParams.get('installmentTagIds')),
    showOverdueOnly: duePreset === 'overdue',
    duePreset,
    nextDueMonth:
      !duePreset &&
      nextDueMonthParam &&
      VALID_MONTH_PATTERN.test(nextDueMonthParam)
        ? nextDueMonthParam
        : null,
    search: searchParams.get('search')?.trim() || '',
    sortBy,
    sortOrder,
  };
}

export function serializeAccountFiltersToSearchParams(
  currentSearchParams: URLSearchParams,
  filters: AccountListFilterState,
  entityParamKey: 'vendorId' | 'customerId'
): URLSearchParams {
  const next = new URLSearchParams(currentSearchParams);

  const managedKeys = [
    'status',
    entityParamKey,
    'categoryId',
    'tagIds',
    'installmentTagIds',
    'overdue',
    'duePreset',
    'nextDueMonth',
    'search',
    'sortBy',
    'sortOrder',
  ];
  for (const key of managedKeys) {
    next.delete(key);
  }

  if (filters.status.length > 0) {
    next.set('status', filters.status.join(','));
  }
  if (filters.entityId) {
    next.set(entityParamKey, filters.entityId);
  }
  if (filters.categoryId) {
    next.set('categoryId', filters.categoryId);
  }
  if (filters.tagIds.length > 0) {
    next.set('tagIds', filters.tagIds.join(','));
  }
  if (filters.installmentTagIds.length > 0) {
    next.set('installmentTagIds', filters.installmentTagIds.join(','));
  }
  const effectivePreset =
    filters.duePreset ?? (filters.showOverdueOnly ? 'overdue' : null);
  if (effectivePreset === 'overdue') {
    next.set('overdue', '1');
  } else if (effectivePreset) {
    next.set('duePreset', effectivePreset);
  }
  if (filters.nextDueMonth && !effectivePreset) {
    next.set('nextDueMonth', filters.nextDueMonth);
  }
  if (filters.search.trim()) {
    next.set('search', filters.search.trim());
  }
  if (filters.sortBy !== 'createdAt') {
    next.set('sortBy', filters.sortBy);
  }
  if (!(filters.sortBy === 'createdAt' && filters.sortOrder === 'desc')) {
    next.set('sortOrder', filters.sortOrder);
  }

  return next;
}

export function parsePaymentFiltersFromSearchParams(
  searchParams: URLSearchParams
): PaymentListFilterState {
  const rawType = searchParams.get('type');
  const type: PaymentListFilterState['type'] =
    rawType === 'payable' || rawType === 'receivable' ? rawType : 'ALL';
  const dateFrom = searchParams.get('dateFrom');
  const dateTo = searchParams.get('dateTo');
  const rawSortBy = searchParams.get('sortBy');
  const sortBy: PaymentListFilterState['sortBy'] =
    rawSortBy === 'createdAt' || rawSortBy === 'amount'
      ? rawSortBy
      : 'paymentDate';
  const rawSortOrder = searchParams.get('sortOrder');
  const sortOrder: PaymentListFilterState['sortOrder'] =
    rawSortOrder === 'asc' ? 'asc' : 'desc';

  return {
    method: parseCsvParam(searchParams.get('method')),
    type,
    vendorId: searchParams.get('vendorId') || null,
    customerId: searchParams.get('customerId') || null,
    dateFrom: dateFrom && VALID_DATE_PATTERN.test(dateFrom) ? dateFrom : null,
    dateTo: dateTo && VALID_DATE_PATTERN.test(dateTo) ? dateTo : null,
    search: searchParams.get('search')?.trim() || '',
    sortBy,
    sortOrder,
  };
}

export function serializePaymentFiltersToSearchParams(
  currentSearchParams: URLSearchParams,
  filters: PaymentListFilterState
): URLSearchParams {
  const next = new URLSearchParams(currentSearchParams);

  const managedKeys = [
    'method',
    'type',
    'vendorId',
    'customerId',
    'dateFrom',
    'dateTo',
    'search',
    'sortBy',
    'sortOrder',
  ];
  for (const key of managedKeys) {
    next.delete(key);
  }

  if (filters.method.length > 0) {
    next.set('method', filters.method.join(','));
  }
  if (filters.type !== 'ALL') {
    next.set('type', filters.type);
  }
  if (filters.vendorId) {
    next.set('vendorId', filters.vendorId);
  }
  if (filters.customerId) {
    next.set('customerId', filters.customerId);
  }
  if (filters.dateFrom) {
    next.set('dateFrom', filters.dateFrom);
  }
  if (filters.dateTo) {
    next.set('dateTo', filters.dateTo);
  }
  if (filters.search.trim()) {
    next.set('search', filters.search.trim());
  }
  if (filters.sortBy !== 'paymentDate') {
    next.set('sortBy', filters.sortBy);
  }
  if (filters.sortOrder !== 'desc') {
    next.set('sortOrder', filters.sortOrder);
  }

  return next;
}
