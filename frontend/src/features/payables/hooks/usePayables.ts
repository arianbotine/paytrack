import type {
  PayableFormData,
  PayablesResponse,
  Vendor,
  Category,
  Tag,
  PayableInstallmentItemsResponse,
} from '../types';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';
import { useUIStore } from '../../../lib/stores/uiStore';
import {
  useAccounts,
  useRelatedData,
  useAccountOperations,
  type AccountSortBy,
  type AccountSortOrder,
  type UseAccountsConfig,
} from '../../../shared/hooks/useAccounts';

// ============================================================
// Configuration
// ============================================================

const payablesConfig: UseAccountsConfig = {
  type: 'payables',
  endpoint: '/payables',
  queryKeyPrefix: ['payables'],
  messages: {
    createSuccess: 'Conta a pagar criada com sucesso!',
    createError: 'Erro ao criar conta a pagar',
    updateSuccess: 'Conta a pagar atualizada com sucesso!',
    updateError: 'Erro ao atualizar conta a pagar',
    deleteSuccess: 'Conta a pagar excluída com sucesso!',
    deleteError: 'Erro ao excluir conta a pagar',
  },
};

// ============================================================
// Query Keys (for external use)
// ============================================================

export const payableKeys = {
  all: ['payables'] as const,
  lists: () => [...payableKeys.all, 'list'] as const,
  list: (filters: Record<string, unknown>) =>
    [...payableKeys.lists(), filters] as const,
  details: () => [...payableKeys.all, 'detail'] as const,
  detail: (id: string) => [...payableKeys.details(), id] as const,
};

export const payableInstallmentItemKeys = {
  all: ['payables', 'installment-items'] as const,
  list: (payableId: string, installmentId: string) =>
    [...payableInstallmentItemKeys.all, payableId, installmentId] as const,
};

// ============================================================
// Payables Query
// ============================================================

interface UsePayablesParams {
  status?: string[];
  vendorId?: string | null;
  categoryId?: string | null;
  tagIds?: string[];
  installmentTagIds?: string[];
  installmentDueDateFrom?: string;
  installmentDueDateTo?: string;
  nextDueMonth?: string;
  search?: string;
  sortBy?: AccountSortBy;
  sortOrder?: AccountSortOrder;
}

export const usePayables = (params: UsePayablesParams) => {
  return useAccounts<PayablesResponse['data'][0]>(payablesConfig, params);
};

export const useLatestPayableAccount = (vendorId?: string, enabled = true) => {
  return useQuery({
    queryKey: ['payables', 'latest-account', vendorId],
    queryFn: async () => {
      const response = await api.get<PayablesResponse>('/payables', {
        params: { vendorId, skip: 0, take: 1 },
      });
      const latestPayable = response.data.data[0];

      if (!latestPayable) return null;

      return {
        categoryId: latestPayable.category?.id ?? '',
      };
    },
    enabled: enabled && !!vendorId,
    staleTime: 5 * 60 * 1000,
  });
};

export const useLatestPayableByCategory = (
  vendorId?: string,
  categoryId?: string,
  enabled = true
) => {
  return useQuery({
    queryKey: ['payables', 'latest-tags', vendorId, categoryId],
    queryFn: async () => {
      const response = await api.get<PayablesResponse>('/payables', {
        params: { vendorId, categoryId, skip: 0, take: 1 },
      });
      const latestPayable = response.data.data[0];

      return latestPayable
        ? {
            accountId: latestPayable.id,
            amount: latestPayable.amount,
            tagIds: latestPayable.tags.map(({ tag }) => tag.id),
          }
        : null;
    },
    enabled: enabled && !!vendorId && !!categoryId,
    staleTime: 5 * 60 * 1000,
  });
};

export const useLatestPayablePaymentMethod = (
  payableId?: string,
  enabled = true
) => {
  return useQuery({
    queryKey: ['payables', 'latest-payment-method', payableId],
    queryFn: async () => {
      if (!payableId) return null;

      const response = await api.get<Array<{ paymentMethod: string }>>(
        `/payables/${payableId}/payments`
      );
      return response.data[0]?.paymentMethod ?? null;
    },
    enabled: enabled && !!payableId,
    staleTime: 5 * 60 * 1000,
  });
};

// ============================================================
// Installment Items Query/Mutations
// ============================================================

export interface InstallmentItemPayload {
  description: string;
  amount: number;
  tagIds?: string[];
  categoryId?: string;
  sortOrder?: number;
  splitCount?: number;
  forceAdjustInstallmentAmount?: boolean;
}

export interface UpdateInstallmentItemPayload {
  description?: string;
  amount?: number;
  tagIds?: string[];
  categoryId?: string | null;
  sortOrder?: number;
}

export const usePayableInstallmentItems = (
  payableId?: string,
  installmentId?: string,
  enabled = true
) => {
  return useQuery({
    queryKey: payableInstallmentItemKeys.list(
      payableId || 'unknown',
      installmentId || 'unknown'
    ),
    queryFn: async (): Promise<PayableInstallmentItemsResponse> => {
      if (!payableId || !installmentId) {
        return {
          data: [],
          summary: {
            installmentAmount: 0,
            itemsTotal: 0,
            remainingAmountForItems: 0,
          },
        };
      }

      const response = await api.get(
        `/payables/${payableId}/installments/${installmentId}/items`
      );
      return response.data;
    },
    enabled: enabled && !!payableId && !!installmentId,
    staleTime: 0,
  });
};

export const usePayableInstallmentItemOperations = () => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  const invalidateItemQueries = async (
    payableId: string,
    installmentId: string
  ) => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: payableKeys.all,
      }),
      queryClient.invalidateQueries({
        queryKey: payableInstallmentItemKeys.list(payableId, installmentId),
      }),
      queryClient.invalidateQueries({
        queryKey: ['dashboard'],
      }),
      queryClient.invalidateQueries({
        queryKey: ['notifications'],
      }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: ({
      payableId,
      installmentId,
      data,
    }: {
      payableId: string;
      installmentId: string;
      data: InstallmentItemPayload;
    }) =>
      api.post(
        `/payables/${payableId}/installments/${installmentId}/items`,
        data
      ),
    onSuccess: async (_, variables) => {
      await invalidateItemQueries(variables.payableId, variables.installmentId);
      showNotification('Item da parcela criado com sucesso!', 'success');
    },
    onError: (error: unknown) => {
      const code = (error as { response?: { data?: { code?: string } } })
        ?.response?.data?.code;
      if (
        code === 'INSTALLMENT_CAPACITY_EXCEEDED' ||
        code === 'INSTALLMENTS_NOT_FOUND' ||
        code === 'PAID_INSTALLMENT_CANNOT_BE_ADJUSTED'
      ) {
        return; // handled by the dialog
      }
      const backendMessage = (
        error as { response?: { data?: { message?: string | string[] } } }
      )?.response?.data?.message;
      const message = Array.isArray(backendMessage)
        ? backendMessage[0]
        : backendMessage || 'Erro ao criar item da parcela';

      showNotification(message, 'error');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      payableId,
      installmentId,
      itemId,
      data,
    }: {
      payableId: string;
      installmentId: string;
      itemId: string;
      data: UpdateInstallmentItemPayload;
    }) =>
      api.patch(
        `/payables/${payableId}/installments/${installmentId}/items/${itemId}`,
        data
      ),
    onSuccess: async (_, variables) => {
      await invalidateItemQueries(variables.payableId, variables.installmentId);
      showNotification('Item da parcela atualizado com sucesso!', 'success');
    },
    onError: () => {
      showNotification('Erro ao atualizar item da parcela', 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: ({
      payableId,
      installmentId,
      itemId,
    }: {
      payableId: string;
      installmentId: string;
      itemId: string;
    }) =>
      api.delete(
        `/payables/${payableId}/installments/${installmentId}/items/${itemId}`
      ),
    onSuccess: async (_, variables) => {
      await invalidateItemQueries(variables.payableId, variables.installmentId);
      showNotification('Item da parcela excluído com sucesso!', 'success');
    },
    onError: () => {
      showNotification('Erro ao excluir item da parcela', 'error');
    },
  });

  return {
    createMutation,
    updateMutation,
    deleteMutation,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
    isMutating:
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
  };
};

// ============================================================
// Related Data Queries
// ============================================================

export const useVendors = () => {
  return useRelatedData<Vendor>({
    queryKey: ['vendors'],
    endpoint: '/vendors',
  });
};

export const useCategories = () => {
  return useRelatedData<Category>({
    queryKey: ['categories', 'PAYABLE'],
    endpoint: '/categories',
    params: { type: 'PAYABLE' },
  });
};

export const useTags = () => {
  return useRelatedData<Tag>({
    queryKey: ['tags'],
    endpoint: '/tags',
  });
};

// ============================================================
// Combined Hook for All Payable Operations
// ============================================================

export const usePayableOperations = (callbacks?: {
  onCreateSuccess?: () => void;
  onUpdateSuccess?: () => void;
  onDeleteSuccess?: () => void;
  onDeleteInstallmentSuccess?: () => void;
  onAppendInstallmentsSuccess?: () => void;
  onUpdateInstallmentSuccess?: () => void;
  onCancelRecurrenceSuccess?: () => void;
  onDeleteRecurrenceSuccess?: () => void;
}) => {
  const operations = useAccountOperations<PayableFormData>(
    payablesConfig,
    callbacks
  );

  return {
    ...operations,
    submitPayable: operations.submitAccount,
  };
};
