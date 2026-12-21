import {
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from '../../../lib/api';
import { useUIStore } from '../../../lib/stores/uiStore';
import { toUTCDatetime } from '../../../shared/utils/dateUtils';
import type {
  PaymentFormData,
  PaymentSortBy,
  PaymentSortOrder,
  PaymentSummary,
  PaymentsResponse,
  PaymentHistoryItem,
} from '../types';

// ============================================================
// Query Keys
// ============================================================

export const paymentKeys = {
  all: ['payments'] as const,
  lists: () => [...paymentKeys.all, 'list'] as const,
  list: (filters: Record<string, unknown>) =>
    [...paymentKeys.lists(), filters] as const,
};

// ============================================================
// Payments Query
// ============================================================

export interface UsePaymentsParams {
  paymentMethod?: string[];
  type?: string | null;
  vendorId?: string | null;
  customerId?: string | null;
  paymentDateFrom?: string | null;
  paymentDateTo?: string | null;
  search?: string | null;
  sortBy?: PaymentSortBy;
  sortOrder?: PaymentSortOrder;
}

const PAYMENTS_PAGE_SIZE = 20;

const EMPTY_SUMMARY: PaymentSummary = {
  totalPayables: 0,
  totalReceivables: 0,
  netBalance: 0,
  payableCount: 0,
  receivableCount: 0,
};

function extractApiErrorMessage(error: unknown, fallback: string): string {
  const backendMessage = (
    error as { response?: { data?: { message?: string | string[] } } }
  )?.response?.data?.message;
  if (Array.isArray(backendMessage) && backendMessage.length > 0) {
    return backendMessage[0];
  }
  if (typeof backendMessage === 'string' && backendMessage.trim()) {
    return backendMessage;
  }
  return fallback;
}

export function buildPaymentQueryParams(
  params: UsePaymentsParams
): URLSearchParams {
  const queryParams = new URLSearchParams();

  if (params.paymentMethod && params.paymentMethod.length > 0) {
    queryParams.append('paymentMethod', params.paymentMethod.join(','));
  }
  if (params.type && params.type !== '') {
    queryParams.append('type', params.type);
  }
  if (params.vendorId) {
    queryParams.append('vendorId', params.vendorId);
  }
  if (params.customerId) {
    queryParams.append('customerId', params.customerId);
  }
  if (params.paymentDateFrom) {
    queryParams.append('paymentDateFrom', params.paymentDateFrom);
  }
  if (params.paymentDateTo) {
    queryParams.append('paymentDateTo', params.paymentDateTo);
  }
  if (params.search?.trim()) {
    queryParams.append('search', params.search.trim());
  }
  if (params.sortBy) {
    queryParams.append('sortBy', params.sortBy);
  }
  if (params.sortOrder) {
    queryParams.append('sortOrder', params.sortOrder);
  }

  return queryParams;
}

export const usePayments = (params: UsePaymentsParams) => {
  const infiniteQuery = useInfiniteQuery({
    queryKey: paymentKeys.list({
      paymentMethod: params.paymentMethod,
      type: params.type,
      vendorId: params.vendorId,
      customerId: params.customerId,
      paymentDateFrom: params.paymentDateFrom,
      paymentDateTo: params.paymentDateTo,
      search: params.search?.trim() || null,
      sortBy: params.sortBy ?? 'paymentDate',
      sortOrder: params.sortOrder ?? 'desc',
    }),
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<PaymentsResponse> => {
      const queryParams = buildPaymentQueryParams(params);
      queryParams.append('skip', (pageParam as number).toString());
      queryParams.append('take', PAYMENTS_PAGE_SIZE.toString());

      const response = await api.get(`/payments?${queryParams.toString()}`);
      return response.data;
    },
    getNextPageParam: (lastPage, allPages) => {
      const loadedCount = allPages.flatMap(p => p.data).length;
      return loadedCount < lastPage.total ? loadedCount : undefined;
    },
    staleTime: 30_000,
    gcTime: 300_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
  });

  return {
    ...infiniteQuery,
    data: infiniteQuery.data?.pages.flatMap(p => p.data) ?? [],
    total: infiniteQuery.data?.pages[0]?.total ?? 0,
    summary: infiniteQuery.data?.pages[0]?.summary ?? EMPTY_SUMMARY,
  };
};

// ============================================================
// Payment History Queries
// ============================================================

export const usePayablePayments = (payableId: string | undefined) => {
  return useQuery({
    queryKey: ['payables', payableId, 'payments'],
    queryFn: async (): Promise<PaymentHistoryItem[]> => {
      if (!payableId) return [];
      const response = await api.get(`/payables/${payableId}/payments`);
      return response.data;
    },
    enabled: !!payableId,
    staleTime: 0, // Dados sempre considerados stale
    gcTime: 0, // Remove dados do cache imediatamente
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
};

export const useReceivablePayments = (receivableId: string | undefined) => {
  return useQuery({
    queryKey: ['receivables', receivableId, 'payments'],
    queryFn: async (): Promise<PaymentHistoryItem[]> => {
      if (!receivableId) return [];
      const response = await api.get(`/receivables/${receivableId}/payments`);
      return response.data;
    },
    enabled: !!receivableId,
    staleTime: 0, // Dados sempre considerados stale
    gcTime: 0, // Remove dados do cache imediatamente
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
};

// ============================================================
// Mutations
// ============================================================

export const useCreatePayment = (onSuccess?: () => void) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  const isOverpaymentConfirmationRequiredError = (error: unknown) => {
    const code = (error as { response?: { data?: { code?: string } } })
      ?.response?.data?.code;
    return code === 'OVERPAYMENT_CONFIRMATION_REQUIRED';
  };

  return useMutation({
    mutationFn: (data: PaymentFormData) => {
      const payload = {
        amount: data.amount,
        paymentDate: toUTCDatetime(data.paymentDate), // Converte data/hora local para UTC
        paymentMethod: data.method,
        reference: data.reference || undefined,
        notes: data.notes || undefined,
        confirmOverpayment: data.confirmOverpayment || undefined,
        adjustInstallmentAmount: data.adjustInstallmentAmount || undefined,
        allocations: [
          {
            amount: data.amount,
            ...(data.payableInstallmentId && {
              payableInstallmentId: data.payableInstallmentId,
            }),
            ...(data.receivableInstallmentId && {
              receivableInstallmentId: data.receivableInstallmentId,
            }),
          },
        ],
      };
      return api.post('/payments', payload, {
        _silent: true,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: paymentKeys.all });
      queryClient.invalidateQueries({ queryKey: ['payables'] });
      queryClient.invalidateQueries({ queryKey: ['receivables'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showNotification('Pagamento registrado com sucesso!', 'success');
      onSuccess?.();
    },
    onError: error => {
      if (isOverpaymentConfirmationRequiredError(error)) {
        return;
      }

      const backendMessage = (
        error as { response?: { data?: { message?: string | string[] } } }
      )?.response?.data?.message;
      const message = Array.isArray(backendMessage)
        ? backendMessage[0]
        : backendMessage || 'Erro ao registrar pagamento';

      showNotification(message, 'error');
    },
  });
};

export const useDeletePayment = (onSuccess?: () => void) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  return useMutation({
    mutationFn: (id: string) => api.delete(`/payments/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: paymentKeys.all });
      queryClient.invalidateQueries({ queryKey: ['payables'] });
      queryClient.invalidateQueries({ queryKey: ['receivables'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showNotification('Pagamento excluído com sucesso!', 'success');
      onSuccess?.();
    },
    onError: error => {
      showNotification(
        extractApiErrorMessage(error, 'Erro ao excluir pagamento'),
        'error'
      );
    },
  });
};

export const useUpdatePayment = (onSuccess?: () => void) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: {
        paymentDate: string;
        paymentMethod?: string;
        reference?: string;
        notes?: string;
      };
    }) => {
      const payload = {
        paymentDate: toUTCDatetime(data.paymentDate),
        ...(data.paymentMethod && { paymentMethod: data.paymentMethod }),
        ...(data.reference !== undefined && { reference: data.reference }),
        ...(data.notes !== undefined && { notes: data.notes }),
      };
      return api.patch(`/payments/${id}`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: paymentKeys.all });
      queryClient.invalidateQueries({ queryKey: ['payables'] });
      queryClient.invalidateQueries({ queryKey: ['receivables'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showNotification('Pagamento atualizado com sucesso!', 'success');
      onSuccess?.();
    },
    onError: error => {
      showNotification(
        extractApiErrorMessage(error, 'Erro ao atualizar pagamento'),
        'error'
      );
    },
  });
};

// ============================================================
// Combined Hook for Payment Operations
// ============================================================

export const usePaymentOperations = (callbacks?: {
  onCreateSuccess?: () => void;
  onUpdateSuccess?: () => void;
  onDeleteSuccess?: () => void;
}) => {
  const createMutation = useCreatePayment(callbacks?.onCreateSuccess);
  const updateMutation = useUpdatePayment(callbacks?.onUpdateSuccess);
  const deleteMutation = useDeletePayment(callbacks?.onDeleteSuccess);

  return {
    createMutation,
    updateMutation,
    deleteMutation,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
};
