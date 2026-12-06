import { useQuery } from '@tanstack/react-query';
import api from '../../../lib/api';
import type {
  PaymentsReportResponse,
  PaymentsReportDetailsResponse,
  ReportFilters,
  InstallmentItemsReportResponse,
  UseInstallmentItemsReportParams,
  InstallmentItemsGroupedResponse,
  InstallmentItemsGroupedByTagResponse,
  PendingAccountsReportFilters,
  PendingAccountsReportResponse,
  AccountRankingReportFilters,
  AccountRankingReportResponse,
} from '../types';

interface UsePaymentsReportParams extends ReportFilters {
  skip?: number;
  take?: number;
}

interface Category {
  id: string;
  name: string;
  type: 'PAYABLE' | 'RECEIVABLE';
  color?: string;
}

interface Tag {
  id: string;
  name: string;
  color: string;
}

interface Vendor {
  id: string;
  name: string;
}

interface Customer {
  id: string;
  name: string;
}

/**
 * Converte uma data local (YYYY-MM-DD) para UTC ISO representando o início do dia
 * no fuso horário do navegador do usuário.
 */
function localDateToUTCStartOfDay(dateStr: string): string {
  return new Date(dateStr + 'T00:00:00').toISOString();
}

/**
 * Converte uma data local (YYYY-MM-DD) para UTC ISO representando o fim do dia
 * no fuso horário do navegador do usuário.
 */
function localDateToUTCEndOfDay(dateStr: string): string {
  return new Date(dateStr + 'T23:59:59.999').toISOString();
}

/**
 * Converte os filtros de data local para UTC antes de enviar ao backend.
 * O backend não conhece o fuso do usuário, portanto deve receber UTC.
 */
function toUTCDateParams(
  params: UsePaymentsReportParams
): UsePaymentsReportParams {
  return {
    ...params,
    startDate: params.startDate
      ? localDateToUTCStartOfDay(params.startDate)
      : params.startDate,
    endDate: params.endDate
      ? localDateToUTCEndOfDay(params.endDate)
      : params.endDate,
  };
}

export async function fetchAllPaymentsReportDetails(
  filters: ReportFilters
): Promise<PaymentsReportDetailsResponse> {
  const take = 100;
  const { data: firstPage } = await api.get<PaymentsReportDetailsResponse>(
    '/reports/payments/details',
    { params: toUTCDateParams({ ...filters, skip: 0, take }) }
  );
  const allItems = [...firstPage.data];

  for (let skip = take; skip < firstPage.total; skip += take) {
    const { data: page } = await api.get<PaymentsReportDetailsResponse>(
      '/reports/payments/details',
      { params: toUTCDateParams({ ...filters, skip, take }) }
    );
    allItems.push(...page.data);
  }

  return { data: allItems, total: firstPage.total };
}

export async function fetchAllPendingAccountsReport(
  filters: PendingAccountsReportFilters
): Promise<PendingAccountsReportResponse> {
  const take = 100;
  const { data: firstPage } = await api.get<PendingAccountsReportResponse>(
    '/reports/pending-accounts',
    { params: { ...filters, skip: 0, take } }
  );
  const allItems = [...firstPage.data];

  for (let skip = take; skip < firstPage.total; skip += take) {
    const { data: page } = await api.get<PendingAccountsReportResponse>(
      '/reports/pending-accounts',
      { params: { ...filters, skip, take } }
    );
    allItems.push(...page.data);
  }

  return { ...firstPage, data: allItems };
}

export const usePendingAccountsReport = (
  params: PendingAccountsReportFilters,
  enabled = true
) => {
  return useQuery<PendingAccountsReportResponse, Error>({
    queryKey: ['reports', 'pending-accounts', params],
    queryFn: async (): Promise<PendingAccountsReportResponse> => {
      const { data } = await api.get<PendingAccountsReportResponse>(
        '/reports/pending-accounts',
        { params }
      );
      return data;
    },
    enabled,
    staleTime: 60 * 1000,
  });
};

export async function fetchAllAccountRankingReport(
  filters: AccountRankingReportFilters
): Promise<AccountRankingReportResponse> {
  const take = 200;
  const { data: firstPage } = await api.get<AccountRankingReportResponse>(
    '/reports/account-ranking',
    { params: { ...filters, skip: 0, take } }
  );
  const allItems = [...firstPage.data];

  for (let skip = take; skip < firstPage.total; skip += take) {
    const { data: page } = await api.get<AccountRankingReportResponse>(
      '/reports/account-ranking',
      { params: { ...filters, skip, take } }
    );
    allItems.push(...page.data);
  }

  return { ...firstPage, data: allItems };
}

export const useAccountRankingReport = (
  params: AccountRankingReportFilters,
  enabled = true
) => {
  return useQuery<AccountRankingReportResponse, Error>({
    queryKey: ['reports', 'account-ranking', params],
    queryFn: async (): Promise<AccountRankingReportResponse> => {
      const { data } = await api.get<AccountRankingReportResponse>(
        '/reports/account-ranking',
        { params }
      );
      return data;
    },
    enabled,
    staleTime: 60 * 1000,
  });
};

export const usePaymentsReport = (params: UsePaymentsReportParams) => {
  return useQuery<PaymentsReportResponse, Error, PaymentsReportResponse>({
    queryKey: ['reports', 'payments', params],
    queryFn: async (): Promise<PaymentsReportResponse> => {
      const { data } = await api.get<PaymentsReportResponse>(
        '/reports/payments',
        { params: toUTCDateParams(params) }
      );
      return data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutos
    gcTime: 10 * 60 * 1000, // 10 minutos
  });
};

export const usePaymentsReportDetails = (
  params: UsePaymentsReportParams,
  enabled = true
) => {
  return useQuery<
    PaymentsReportDetailsResponse,
    Error,
    PaymentsReportDetailsResponse
  >({
    queryKey: ['reports', 'payments', 'details', params],
    queryFn: async (): Promise<PaymentsReportDetailsResponse> => {
      const { data } = await api.get<PaymentsReportDetailsResponse>(
        '/reports/payments/details',
        { params: toUTCDateParams(params) }
      );
      return data;
    },
    enabled,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
};

// ============================================================
// Related Data Queries for Filters
// ============================================================

export const useReportCategories = () => {
  return useQuery<Category[], Error, Category[]>({
    queryKey: ['categories'],
    queryFn: async (): Promise<Category[]> => {
      const { data } = await api.get<Category[]>('/categories');
      return data;
    },
    staleTime: 10 * 60 * 1000, // 10 minutos
  });
};

export const useReportPayableCategories = () => {
  return useQuery<Category[], Error, Category[]>({
    queryKey: ['categories', 'PAYABLE'],
    queryFn: async (): Promise<Category[]> => {
      const { data } = await api.get<Category[]>('/categories', {
        params: { type: 'PAYABLE' },
      });
      return data;
    },
    staleTime: 10 * 60 * 1000, // 10 minutos
  });
};

export const useReportTags = () => {
  return useQuery<Tag[], Error, Tag[]>({
    queryKey: ['tags'],
    queryFn: async (): Promise<Tag[]> => {
      const { data } = await api.get<Tag[]>('/tags');
      return data;
    },
    staleTime: 10 * 60 * 1000, // 10 minutos
  });
};

export const useReportVendors = () => {
  return useQuery<Vendor[], Error, Vendor[]>({
    queryKey: ['vendors'],
    queryFn: async (): Promise<Vendor[]> => {
      const { data } = await api.get<Vendor[]>('/vendors');
      return data;
    },
    staleTime: 10 * 60 * 1000, // 10 minutos
  });
};

export const useReportCustomers = () => {
  return useQuery<Customer[], Error, Customer[]>({
    queryKey: ['customers'],
    queryFn: async (): Promise<Customer[]> => {
      const { data } = await api.get<Customer[]>('/customers');
      return data;
    },
    staleTime: 10 * 60 * 1000, // 10 minutos
  });
};

export const useInstallmentItemsReport = (
  params: UseInstallmentItemsReportParams,
  enabled = true
) => {
  const hasFilter =
    (params.tagIds?.length ?? 0) > 0 || (params.categoryIds?.length ?? 0) > 0;

  return useQuery<
    InstallmentItemsReportResponse,
    Error,
    InstallmentItemsReportResponse
  >({
    queryKey: ['reports', 'installment-items', params],
    queryFn: async (): Promise<InstallmentItemsReportResponse> => {
      const queryParams: Record<string, string | number> = {
        skip: params.skip ?? 0,
        take: params.take ?? 50,
      };
      if (params.tagIds && params.tagIds.length > 0) {
        queryParams.tagIds = params.tagIds.join(',');
      }
      if (params.categoryIds && params.categoryIds.length > 0) {
        queryParams.categoryIds = params.categoryIds.join(',');
      }
      const { data } = await api.get<InstallmentItemsReportResponse>(
        '/reports/installment-items',
        { params: queryParams }
      );
      return data;
    },
    enabled: enabled && hasFilter,
    staleTime: 0,
    gcTime: 0,
  });
};

export const useInstallmentItemsGroupedReport = (
  params: Pick<UseInstallmentItemsReportParams, 'tagIds' | 'categoryIds'>,
  enabled = true
) => {
  const hasFilter =
    (params.tagIds?.length ?? 0) > 0 || (params.categoryIds?.length ?? 0) > 0;

  return useQuery<
    InstallmentItemsGroupedResponse,
    Error,
    InstallmentItemsGroupedResponse
  >({
    queryKey: ['reports', 'installment-items-grouped', params],
    queryFn: async (): Promise<InstallmentItemsGroupedResponse> => {
      const queryParams: Record<string, string> = {};
      if (params.tagIds && params.tagIds.length > 0) {
        queryParams.tagIds = params.tagIds.join(',');
      }
      if (params.categoryIds && params.categoryIds.length > 0) {
        queryParams.categoryIds = params.categoryIds.join(',');
      }
      const { data } = await api.get<InstallmentItemsGroupedResponse>(
        '/reports/installment-items/grouped',
        { params: queryParams }
      );
      return data;
    },
    enabled: enabled && hasFilter,
    staleTime: 0,
    gcTime: 0,
  });
};

export const useInstallmentItemsGroupedByTagReport = (
  params: Pick<UseInstallmentItemsReportParams, 'tagIds' | 'categoryIds'>,
  enabled = true
) => {
  const hasFilter =
    (params.tagIds?.length ?? 0) > 0 || (params.categoryIds?.length ?? 0) > 0;

  return useQuery<
    InstallmentItemsGroupedByTagResponse,
    Error,
    InstallmentItemsGroupedByTagResponse
  >({
    queryKey: ['reports', 'installment-items-grouped-by-tag', params],
    queryFn: async (): Promise<InstallmentItemsGroupedByTagResponse> => {
      const queryParams: Record<string, string> = {};
      if (params.tagIds && params.tagIds.length > 0) {
        queryParams.tagIds = params.tagIds.join(',');
      }
      if (params.categoryIds && params.categoryIds.length > 0) {
        queryParams.categoryIds = params.categoryIds.join(',');
      }
      const { data } = await api.get<InstallmentItemsGroupedByTagResponse>(
        '/reports/installment-items/grouped-by-tag',
        { params: queryParams }
      );
      return data;
    },
    enabled: enabled && hasFilter,
    staleTime: 0,
    gcTime: 0,
  });
};
