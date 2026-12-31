import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  integrationsService,
  type CalendarAccountRouteType,
  type ScheduleAccountCalendarRemindersPayload,
  type UpdateGoogleCalendarPreferencesPayload,
} from '../services/integrationsService';
import { useUIStore } from '@/lib/stores/uiStore';

export const GOOGLE_CALENDAR_STATUS_KEY = [
  'integrations',
  'google-calendar',
  'status',
] as const;

export function useGoogleCalendarIntegration(enabled = true) {
  return useQuery({
    queryKey: GOOGLE_CALENDAR_STATUS_KEY,
    queryFn: integrationsService.getGoogleCalendarStatus,
    enabled,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}

export function useUpdateGoogleCalendarPreferences() {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  return useMutation({
    mutationFn: (payload: UpdateGoogleCalendarPreferencesPayload) =>
      integrationsService.updateGoogleCalendarPreferences(payload),
    onSuccess: data => {
      queryClient.setQueryData(GOOGLE_CALENDAR_STATUS_KEY, data);
      showNotification(
        'Preferências do Google Calendar salvas com sucesso.',
        'success'
      );
    },
    onError: (error: { response?: { data?: { message?: string } } }) => {
      showNotification(
        error?.response?.data?.message ||
          'Não foi possível salvar as preferências do Google Calendar.',
        'error'
      );
    },
  });
}

export function useValidateGoogleCalendarConnection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: integrationsService.validateGoogleCalendarConnection,
    onSuccess: result => {
      queryClient.setQueryData(GOOGLE_CALENDAR_STATUS_KEY, result.status);
      if (
        result.validation.calendarRecreated ||
        result.validation.reconciledCount > 0 ||
        result.validation.cleanedOrphanCount > 0
      ) {
        void queryClient.invalidateQueries({ queryKey: ['payables'] });
        void queryClient.invalidateQueries({ queryKey: ['receivables'] });
        void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      }
    },
  });
}

export function useDisconnectGoogleCalendar() {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  return useMutation({
    mutationFn: () => integrationsService.disconnectGoogleCalendar(false),
    onSuccess: result => {
      queryClient.invalidateQueries({ queryKey: GOOGLE_CALENDAR_STATUS_KEY });
      queryClient.invalidateQueries({ queryKey: ['payables'] });
      queryClient.invalidateQueries({ queryKey: ['receivables'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      if (result.calendarDeleted) {
        showNotification(
          'Google Calendar desconectado e agenda dedicada removida.',
          'success'
        );
      } else {
        const extra =
          result.removedEventsCount > 0
            ? ` ${result.removedEventsCount} evento${result.removedEventsCount > 1 ? 's' : ''} futuro${result.removedEventsCount > 1 ? 's' : ''} foi${result.removedEventsCount > 1 ? 'ram' : ''} removido${result.removedEventsCount > 1 ? 's' : ''}.`
            : '';
        showNotification(
          `Google Calendar desconectado no PayTrack, mas não foi possível remover a agenda automaticamente no Google.${extra} Se ela ainda aparecer, exclua-a manualmente.`,
          'warning'
        );
      }
    },
    onError: (error: { response?: { data?: { message?: string } } }) => {
      showNotification(
        error?.response?.data?.message ||
          'Erro ao desconectar o Google Calendar.',
        'error'
      );
    },
  });
}

export function useRetryCalendarReminder() {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  return useMutation({
    mutationFn: (reminderId: string) =>
      integrationsService.retryCalendarReminder(reminderId),
    onSuccess: result => {
      queryClient.invalidateQueries({ queryKey: ['payables'] });
      queryClient.invalidateQueries({ queryKey: ['receivables'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: GOOGLE_CALENDAR_STATUS_KEY });
      if (result.syncStatus === 'SYNCED') {
        showNotification(
          'Lembrete sincronizado com o Google Calendar.',
          'success'
        );
      } else if (result.syncStatus === 'REAUTH_REQUIRED') {
        showNotification(
          'Autorização expirada. Reconecte o Google Calendar em Integrações.',
          'warning'
        );
      } else {
        showNotification(
          result.lastError ||
            'Não foi possível reenviar o lembrete para o Google Calendar.',
          'error'
        );
      }
    },
    onError: (error: { response?: { data?: { message?: string } } }) => {
      showNotification(
        error?.response?.data?.message || 'Erro ao reenviar o lembrete.',
        'error'
      );
    },
  });
}

export function useScheduleAccountCalendarReminders() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: {
      accountType: CalendarAccountRouteType;
      accountId: string;
      payload: ScheduleAccountCalendarRemindersPayload;
    }) =>
      integrationsService.scheduleAccountCalendarReminders(
        params.accountType,
        params.accountId,
        params.payload
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payables'] });
      void queryClient.invalidateQueries({ queryKey: ['receivables'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({
        queryKey: GOOGLE_CALENDAR_STATUS_KEY,
      });
    },
  });
}

export function useRemoveAccountCalendarReminders() {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  return useMutation({
    mutationFn: (params: {
      accountType: CalendarAccountRouteType;
      accountId: string;
    }) =>
      integrationsService.removeAccountCalendarReminders(
        params.accountType,
        params.accountId
      ),
    onSuccess: result => {
      void queryClient.invalidateQueries({ queryKey: ['payables'] });
      void queryClient.invalidateQueries({ queryKey: ['receivables'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({
        queryKey: GOOGLE_CALENDAR_STATUS_KEY,
      });
      if (result.removedFutureReminders > 0) {
        const count = result.removedFutureReminders;
        showNotification(
          count === 1
            ? '1 lembrete futuro removido do Google Calendar.'
            : `${count} lembretes futuros removidos do Google Calendar.`,
          'success'
        );
      } else {
        showNotification(
          'Nenhum lembrete futuro em aberto para remover.',
          'info'
        );
      }
    },
    onError: (error: { response?: { data?: { message?: string } } }) => {
      showNotification(
        error?.response?.data?.message ||
          'Não foi possível remover os lembretes do Google Calendar.',
        'error'
      );
    },
  });
}

export function useScheduleAccountCalendarRemindersBatch() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: {
      accountType: CalendarAccountRouteType;
      accountIds: string[];
      payload: ScheduleAccountCalendarRemindersPayload;
    }) =>
      integrationsService.scheduleAccountCalendarRemindersBatch(
        params.accountType,
        params.accountIds,
        params.payload
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payables'] });
      void queryClient.invalidateQueries({ queryKey: ['receivables'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({
        queryKey: GOOGLE_CALENDAR_STATUS_KEY,
      });
    },
  });
}

export function useSubscribeRecurrenceCalendar() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (params: {
      recurrenceId: string;
      payload: ScheduleAccountCalendarRemindersPayload;
    }) =>
      integrationsService.subscribeRecurrenceCalendar(
        params.recurrenceId,
        params.payload
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['payables'] });
      void queryClient.invalidateQueries({ queryKey: ['receivables'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({
        queryKey: GOOGLE_CALENDAR_STATUS_KEY,
      });
    },
  });
}

export function useUnsubscribeRecurrenceCalendar() {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  return useMutation({
    mutationFn: (recurrenceId: string) =>
      integrationsService.unsubscribeRecurrenceCalendar(recurrenceId),
    onSuccess: result => {
      void queryClient.invalidateQueries({ queryKey: ['payables'] });
      void queryClient.invalidateQueries({ queryKey: ['receivables'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({
        queryKey: GOOGLE_CALENDAR_STATUS_KEY,
      });
      const removedLabel =
        result.removedFutureReminders > 0
          ? ` ${result.removedFutureReminders} lembrete${result.removedFutureReminders > 1 ? 's' : ''} futuro${result.removedFutureReminders > 1 ? 's' : ''} em aberto removido${result.removedFutureReminders > 1 ? 's' : ''}.`
          : '';
      showNotification(
        `Inscrição no Google Calendar cancelada.${removedLabel}`,
        'success'
      );
    },
    onError: (error: { response?: { data?: { message?: string } } }) => {
      showNotification(
        error?.response?.data?.message ||
          'Não foi possível cancelar a inscrição no Google Calendar.',
        'error'
      );
    },
  });
}

export function useSyncRecurrenceCalendarPending() {
  const queryClient = useQueryClient();
  const { showNotification } = useUIStore();

  return useMutation({
    mutationFn: (recurrenceId: string) =>
      integrationsService.syncRecurrenceCalendarPending(recurrenceId),
    onSuccess: result => {
      void queryClient.invalidateQueries({ queryKey: ['payables'] });
      void queryClient.invalidateQueries({ queryKey: ['receivables'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({
        queryKey: GOOGLE_CALENDAR_STATUS_KEY,
      });
      if (result.reauthRequired) {
        showNotification(
          'Autorização expirada. Reconecte o Google Calendar em Integrações.',
          'warning'
        );
      } else if (result.failed > 0 && result.synced === 0) {
        showNotification(
          'Não foi possível sincronizar os lembretes pendentes desta recorrência.',
          'error'
        );
      } else if (result.failed > 0) {
        showNotification(
          `${result.synced} lembrete(s) sincronizado(s); ${result.failed} ainda com falha.`,
          'warning'
        );
      } else if (result.totalProcessed === 0) {
        showNotification(
          'Todos os lembretes futuros desta recorrência já estão sincronizados.',
          'info'
        );
      } else {
        showNotification(
          result.synced === 1
            ? '1 lembrete sincronizado com o Google Calendar.'
            : `${result.synced} lembretes sincronizados com o Google Calendar.`,
          'success'
        );
      }
    },
    onError: (error: { response?: { data?: { message?: string } } }) => {
      showNotification(
        error?.response?.data?.message ||
          'Erro ao sincronizar lembretes pendentes da recorrência.',
        'error'
      );
    },
  });
}
