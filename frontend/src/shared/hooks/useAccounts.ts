import {
  useQuery,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useUIStore } from '../../lib/stores/uiStore';
import type { RecurrenceSyncInfo } from '../utils/recurrenceUtils';

// ============================================================
// Types
// ============================================================

export type AccountType = 'payables' | 'receivables';
export type AccountSortBy =
  'nextDueDate' | 'amount' | 'counterparty' | 'status' | 'createdAt';
export type AccountSortOrder = 'asc' | 'desc';

export interface AccountSummary {
  totalAmount: number;
  settledAmount: number;
  pendingAmount: number;
  overdueAmount: number;
  overdueCount: number;
}

export const EMPTY_ACCOUNT_SUMMARY: AccountSummary = {
  totalAmount: 0,
  settledAmount: 0,
  pendingAmount: 0,
  overdueAmount: 0,
  overdueCount: 0,
};

interface BaseResponse<T> {
  data: T[];
  total: number;
  summary?: AccountSummary;
  recurrenceSync?: RecurrenceSyncInfo;
}

interface ApiError {
  response?: {
    data?: {
      message?: string;
    };
  };
}

interface AccountFormData {
  categoryId?: string | null;
  tagIds?: string[];
  dueDates?: string[];
  firstDueDate?: string;
  [key: string]: unknown;
}

export interface UseAccountsConfig {
  type: AccountType;
  endpoint: string;
  queryKeyPrefix: readonly string[];
  messages: {
    createSuccess: string;
    createError: string;
    updateSuccess: string;
    updateError: string;
    deleteSuccess: string;
    deleteError: string;
  };
}

// ============================================================
// Query Keys Factory
// ============================================================

export const createAccountKeys = (prefix: readonly string[]) => ({
  all: prefix,
  lists: () => [...prefix, 'list'] as const,
  list: (filters: Record<string, unknown>) =>
    [...prefix, 'list', filters] as const,
  details: () => [...prefix, 'detail'] as const,
  detail: (id: string) => [...prefix, 'detail', id] as const,
});

// ============================================================
// Generic Accounts Query
// ============================================================

interface UseAccountsParams {
  status?: string | string[];
  vendorId?: string | null;
  customerId?: string | null;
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

const PAGE_SIZE = 20;

export const useAccounts = <T>(
  config: UseAccountsConfig,
  params: UseAccountsParams
) => {
  const keys = createAccountKeys(config.queryKeyPrefix);

  const infiniteQuery = useInfiniteQuery({
    queryKey: keys.list({
      status: params.status,
      vendorId: params.vendorId,
      customerId: params.customerId,
      categoryId: params.categoryId,
      tagIds: params.tagIds,
      installmentTagIds: params.installmentTagIds,
      installmentDueDateFrom: params.installmentDueDateFrom,
      installmentDueDateTo: params.installmentDueDateTo,
      nextDueMonth: params.nextDueMonth,
      search: params.search,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
    }),
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<BaseResponse<T>> => {
      const queryParams: Record<string, string | number> = {
        skip: pageParam as number,
        take: PAGE_SIZE,
      };

      // Handle status - pode ser string ou array
      if (params.status) {
        if (Array.isArray(params.status) && params.status.length > 0) {
          queryParams.status = params.status.join(',');
        } else if (
          typeof params.status === 'string' &&
          params.status !== 'ALL'
        ) {
          queryParams.status = params.status;
        }
      }

      // Handle other filters
      if (params.vendorId) queryParams.vendorId = params.vendorId;
      if (params.customerId) queryParams.customerId = params.customerId;
      if (params.categoryId) queryParams.categoryId = params.categoryId;
      if (params.tagIds && params.tagIds.length > 0)
        queryParams.tagIds = params.tagIds.join(',');
      if (params.installmentTagIds && params.installmentTagIds.length > 0)
        queryParams.installmentTagIds = params.installmentTagIds.join(',');
      if (params.installmentDueDateFrom)
        queryParams.installmentDueDateFrom = params.installmentDueDateFrom;
      if (params.installmentDueDateTo)
        queryParams.installmentDueDateTo = params.installmentDueDateTo;
      if (params.nextDueMonth) queryParams.nextDueMonth = params.nextDueMonth;
      if (params.search && params.search.trim())
        queryParams.search = params.search.trim();
      if (params.sortBy) queryParams.sortBy = params.sortBy;
      if (params.sortOrder) queryParams.sortOrder = params.sortOrder;

      const response = await api.get(config.endpoint, { params: queryParams });
      const payload = response.data as BaseResponse<T>;

      if (
        (pageParam as number) === 0 &&
        payload.recurrenceSync &&
        payload.recurrenceSync.generatedCount > 0
      ) {
        const count = payload.recurrenceSync.generatedCount;
        const label =
          count === 1
            ? '1 nova conta recorrente foi gerada automaticamente para o período.'
            : `${count} novas contas recorrentes foram geradas automaticamente para o período.`;
        useUIStore.getState().showNotification(label, 'info');
      }

      return payload;
    },
    getNextPageParam: (lastPage, allPages) => {
      const loadedCount = allPages.flatMap(p => p.data).length;
      return loadedCount < lastPage.total ? loadedCount : undefined;
    },
  });

  return {
    ...infiniteQuery,
    data: infiniteQuery.data?.pages.flatMap(p => p.data) ?? [],
    total: infiniteQuery.data?.pages[0]?.total ?? 0,
    summary: infiniteQuery.data?.pages[0]?.summary ?? EMPTY_ACCOUNT_SUMMARY,
  };
};

// ============================================================
// Generic Related Data Query
// ============================================================

interface UseRelatedDataConfig {
  queryKey: readonly (string | undefined)[];
  endpoint: string;
  params?: Record<string, string>;
}

export const useRelatedData = <T>(config: UseRelatedDataConfig) => {
  return useQuery({
    queryKey: config.queryKey,
    queryFn: async (): Promise<T[]> => {
      const response = await api.get(config.endpoint, {
        params: config.params,
      });
      return response.data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

// ============================================================
// Generic Mutations
// ============================================================

export const useCreateAccount = (
  config: UseAccountsConfig,
  onSuccess?: () => void
) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const keys = createAccountKeys(config.queryKeyPrefix);

  return useMutation({
    mutationFn: (data: unknown) => api.post(config.endpoint, data),
    onSuccess: response => {
      queryClient.invalidateQueries({ queryKey: keys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });

      const responseData = (
        response as {
          data?: {
            recurrenceId?: string;
            generatedCount?: number;
            calendarReminderSummary?: {
              requested: number;
              synced: number;
              failed: number;
              reauthRequired: boolean;
            };
          };
        }
      )?.data;

      if (responseData?.recurrenceId && responseData.generatedCount) {
        const count = responseData.generatedCount;
        const message =
          count === 1
            ? 'Recorrência criada com 1 conta gerada com sucesso!'
            : `Recorrência criada com ${count} contas geradas com sucesso!`;
        showNotification(message, 'success');
        onSuccess?.();
        return;
      }

      const reminderSummary = responseData?.calendarReminderSummary;

      if (reminderSummary?.reauthRequired) {
        showNotification(
          `${config.messages.createSuccess} Reconecte o Google Calendar em Integrações para agendar os lembretes.`,
          'warning'
        );
      } else if (reminderSummary && reminderSummary.failed > 0) {
        showNotification(
          `${config.messages.createSuccess} Não foi possível agendar ${reminderSummary.failed} lembrete(s) no Google Calendar; você pode reenviar na parcela.`,
          'warning'
        );
      } else {
        showNotification(config.messages.createSuccess, 'success');
      }
      onSuccess?.();
    },
    onError: (error: ApiError) => {
      const responseData = error.response?.data as
        | { message?: string; code?: string }
        | undefined;
      const code = responseData?.code;
      if (
        code === 'GOOGLE_CALENDAR_REAUTH_REQUIRED' ||
        code === 'GOOGLE_CALENDAR_REMINDER_FAILED'
      ) {
        queryClient.invalidateQueries({
          queryKey: ['integrations', 'google-calendar', 'status'],
        });
      }
      const message = responseData?.message || config.messages.createError;
      showNotification(message, 'error');
    },
  });
};

export const useUpdateAccount = (
  config: UseAccountsConfig,
  onSuccess?: () => void
) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const keys = createAccountKeys(config.queryKeyPrefix);

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: unknown }) =>
      api.patch(`${config.endpoint}/${id}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showNotification(config.messages.updateSuccess, 'success');
      onSuccess?.();
    },
    onError: (error: ApiError) => {
      const message =
        error.response?.data?.message || config.messages.updateError;
      showNotification(message, 'error');
    },
  });
};

export const useDeleteAccount = (
  config: UseAccountsConfig,
  onSuccess?: () => void
) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const keys = createAccountKeys(config.queryKeyPrefix);

  return useMutation({
    mutationFn: (id: string) => api.delete(`${config.endpoint}/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showNotification(config.messages.deleteSuccess, 'success');
      onSuccess?.();
    },
    onError: (error: ApiError) => {
      const message =
        error.response?.data?.message || config.messages.deleteError;
      showNotification(message, 'error');
    },
  });
};

export const useCancelRecurrence = (
  config: UseAccountsConfig,
  onSuccess?: () => void
) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const keys = createAccountKeys(config.queryKeyPrefix);

  return useMutation({
    mutationFn: (recurrenceId: string) =>
      api.post(`/recurrences/${recurrenceId}/cancel`),
    onSuccess: response => {
      queryClient.invalidateQueries({ queryKey: keys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });

      const removedCount =
        (response as { data?: { removedFutureCount?: number } })?.data
          ?.removedFutureCount ?? 0;

      const message =
        removedCount === 0
          ? 'Recorrência cancelada permanentemente. Nenhuma conta futura pendente foi removida.'
          : removedCount === 1
            ? 'Recorrência cancelada permanentemente. 1 conta futura em aberto foi removida.'
            : `Recorrência cancelada permanentemente. ${removedCount} contas futuras em aberto foram removidas.`;

      showNotification(message, 'success');
      onSuccess?.();
    },
    onError: (error: ApiError) => {
      const message =
        error.response?.data?.message ||
        'Erro ao cancelar recorrência. Tente novamente.';
      showNotification(message, 'error');
    },
  });
};

export const useDeleteRecurrence = (
  config: UseAccountsConfig,
  onSuccess?: () => void
) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const keys = createAccountKeys(config.queryKeyPrefix);

  return useMutation({
    mutationFn: (recurrenceId: string) =>
      api.delete(`/recurrences/${recurrenceId}`),
    onSuccess: response => {
      queryClient.invalidateQueries({ queryKey: keys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });

      const deletedCount =
        (response as { data?: { deletedAccountsCount?: number } })?.data
          ?.deletedAccountsCount ?? 0;

      const message =
        deletedCount === 1
          ? 'Série recorrente e 1 conta vinculada excluídas com sucesso!'
          : `Série recorrente e ${deletedCount} contas vinculadas excluídas com sucesso!`;

      showNotification(message, 'success');
      onSuccess?.();
    },
    onError: (error: ApiError) => {
      const message =
        error.response?.data?.message ||
        'Não foi possível excluir a série recorrente.';
      showNotification(message, 'error');
    },
  });
};

export const useDeleteInstallment = (
  config: UseAccountsConfig,
  onSuccess?: () => void
) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const keys = createAccountKeys(config.queryKeyPrefix);

  return useMutation({
    mutationFn: ({
      accountId,
      installmentId,
    }: {
      accountId: string;
      installmentId: string;
    }) =>
      api.delete(
        `${config.endpoint}/${accountId}/installments/${installmentId}`
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showNotification('Parcela excluída com sucesso!', 'success');
      onSuccess?.();
    },
    onError: (error: ApiError) => {
      const message =
        error.response?.data?.message || 'Erro ao excluir parcela';
      showNotification(message, 'error');
    },
  });
};

export const useAppendInstallments = (
  config: UseAccountsConfig,
  onSuccess?: () => void
) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const keys = createAccountKeys(config.queryKeyPrefix);

  return useMutation({
    mutationFn: ({
      accountId,
      data,
    }: {
      accountId: string;
      data: {
        amountCents: number;
        installmentCount: number;
        dueDates: string[];
      };
    }) => api.post(`${config.endpoint}/${accountId}/installments`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showNotification('Parcelas adicionadas com sucesso!', 'success');
      onSuccess?.();
    },
    onError: (error: ApiError) => {
      const message =
        error.response?.data?.message || 'Erro ao adicionar parcelas';
      showNotification(message, 'error');
    },
  });
};

export const useUpdateInstallment = (
  config: UseAccountsConfig,
  onSuccess?: () => void
) => {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();
  const keys = createAccountKeys(config.queryKeyPrefix);

  return useMutation({
    mutationFn: ({
      accountId,
      installmentId,
      data,
    }: {
      accountId: string;
      installmentId: string;
      data: {
        amount?: number;
        dueDate?: string;
        notes?: string;
        tagIds?: string[];
      };
    }) =>
      api.patch(
        `${config.endpoint}/${accountId}/installments/${installmentId}`,
        data
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys.all });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showNotification('Parcela atualizada com sucesso!', 'success');
      onSuccess?.();
    },
    onError: (error: ApiError) => {
      const message =
        error.response?.data?.message || 'Erro ao atualizar parcela';
      showNotification(message, 'error');
    },
  });
};

// ============================================================
// Combined Operations Hook
// ============================================================

export const useAccountOperations = <T>(
  config: UseAccountsConfig,
  callbacks?: {
    onCreateSuccess?: () => void;
    onUpdateSuccess?: () => void;
    onDeleteSuccess?: () => void;
    onDeleteInstallmentSuccess?: () => void;
    onAppendInstallmentsSuccess?: () => void;
    onUpdateInstallmentSuccess?: () => void;
    onCancelRecurrenceSuccess?: () => void;
    onDeleteRecurrenceSuccess?: () => void;
  }
) => {
  const { showNotification } = useUIStore();
  const createMutation = useCreateAccount(config, callbacks?.onCreateSuccess);
  const updateMutation = useUpdateAccount(config, callbacks?.onUpdateSuccess);
  const deleteMutation = useDeleteAccount(config, callbacks?.onDeleteSuccess);
  const cancelRecurrenceMutation = useCancelRecurrence(
    config,
    callbacks?.onCancelRecurrenceSuccess
  );
  const deleteRecurrenceMutation = useDeleteRecurrence(
    config,
    callbacks?.onDeleteRecurrenceSuccess
  );
  const deleteInstallmentMutation = useDeleteInstallment(
    config,
    callbacks?.onDeleteInstallmentSuccess
  );
  const appendInstallmentsMutation = useAppendInstallments(
    config,
    callbacks?.onAppendInstallmentsSuccess
  );
  const updateInstallmentMutation = useUpdateInstallment(
    config,
    callbacks?.onUpdateInstallmentSuccess
  );

  const submitAccount = (
    data: T & {
      dueDate?: string | Date;
      firstDueDate?: string | Date;
      dueDates?: string[];
    },
    accountId?: string
  ) => {
    const formData = data as T &
      AccountFormData & {
        dueDate?: string | Date;
        firstDueDate?: string | Date;
      };

    // Para edição de conta, não validar data de vencimento pois não existe mais no nível da conta
    if (!accountId) {
      const dueDate = formData.dueDate ?? formData.firstDueDate;
      const hasDueDatesArray =
        formData.dueDates && formData.dueDates.length > 0;

      if (!dueDate && !hasDueDatesArray) {
        showNotification('Data de vencimento é obrigatória', 'error');
        return;
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { firstDueDate: _firstDueDate, ...payloadData } = formData;
    const payload = {
      ...payloadData,
      // Para edição, não incluir datas de vencimento pois não fazem parte da conta
      ...(accountId
        ? {}
        : {
            // Se há dueDates (array), não enviar dueDate (evita conflito no DTO do backend)
            // Se não há dueDates, enviar dueDate (criação de conta única)
            ...(formData.dueDates && formData.dueDates.length > 0
              ? {}
              : { dueDate: formData.dueDate ?? formData.firstDueDate }),
            dueDates: formData.dueDates,
          }),
      // Se categoryId é string vazia, enviar null para remover categoria
      categoryId:
        formData.categoryId === '' ? null : formData.categoryId || undefined,
      tagIds: formData.tagIds?.length ? formData.tagIds : undefined,
    };

    if (accountId) {
      updateMutation.mutate({ id: accountId, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const rawCreateErrorData = (
    createMutation.error as ApiError | null
  )?.response?.data as { code?: string; message?: string } | undefined;

  const calendarReminderError =
    rawCreateErrorData?.code === 'GOOGLE_CALENDAR_REAUTH_REQUIRED' ||
    rawCreateErrorData?.code === 'GOOGLE_CALENDAR_REMINDER_FAILED'
      ? {
          code: rawCreateErrorData.code as
            | 'GOOGLE_CALENDAR_REAUTH_REQUIRED'
            | 'GOOGLE_CALENDAR_REMINDER_FAILED',
          message:
            rawCreateErrorData.message ||
            'Não foi possível criar o lembrete no Google Calendar. A conta não foi criada.',
        }
      : null;

  return {
    createMutation,
    updateMutation,
    deleteMutation,
    cancelRecurrenceMutation,
    deleteRecurrenceMutation,
    deleteInstallmentMutation,
    appendInstallmentsMutation,
    updateInstallmentMutation,
    submitAccount,
    calendarReminderError,
    clearCalendarReminderError: createMutation.reset,
    isSubmitting: createMutation.isPending || updateMutation.isPending,
    isDeleting: deleteMutation.isPending,
    isCancellingRecurrence: cancelRecurrenceMutation.isPending,
    isDeletingRecurrence: deleteRecurrenceMutation.isPending,
    isDeletingInstallment: deleteInstallmentMutation.isPending,
    isAppendingInstallments: appendInstallmentsMutation.isPending,
    isUpdatingInstallment: updateInstallmentMutation.isPending,
  };
};
