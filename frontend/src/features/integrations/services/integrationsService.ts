import { api } from '@/lib/api';

export type GoogleCalendarConnectionStatus =
  | 'DISCONNECTED'
  | 'ACTIVE'
  | 'REAUTH_REQUIRED';

export type CalendarReminderMethod = 'POPUP' | 'EMAIL' | 'BOTH';

export type CalendarSyncStatus =
  | 'PENDING'
  | 'SYNCED'
  | 'FAILED'
  | 'REAUTH_REQUIRED';

export interface GoogleCalendarStatusResponse {
  configured: boolean;
  connected: boolean;
  status: GoogleCalendarConnectionStatus;
  googleEmail: string | null;
  calendarName: string | null;
  calendarColor: string | null;
  timeZone: string;
  defaultReminderHour: string;
  defaultOffsetsMinutes: number[];
  defaultMethod: CalendarReminderMethod;
  autoEnableOnCreate: boolean;
  lastError: string | null;
}

export interface UpdateGoogleCalendarPreferencesPayload {
  calendarName?: string;
  calendarColor?: string | null;
  timeZone?: string;
  defaultReminderHour?: string;
  defaultOffsetsMinutes?: number[];
  defaultMethod?: CalendarReminderMethod;
  autoEnableOnCreate?: boolean;
}

export interface GoogleCalendarDisconnectResponse {
  disconnected: true;
  calendarDeleted: boolean;
  removedEventsCount: number;
}

export type GoogleCalendarValidationOutcome =
  | 'DISCONNECTED'
  | 'HEALTHY'
  | 'RECOVERED'
  | 'REAUTH_REQUIRED'
  | 'TRANSIENT_ERROR';

export interface GoogleCalendarValidationDetails {
  outcome: GoogleCalendarValidationOutcome;
  message: string | null;
  tokenRecovered: boolean;
  calendarRecreated: boolean;
  calendarNameSynced: boolean;
  reconciledCount: number;
  recreatedEventsCount: number;
  cleanedOrphanCount: number;
  failedReconcileCount: number;
  checkedAt: string;
}

export interface GoogleCalendarValidationResponse {
  status: GoogleCalendarStatusResponse;
  validation: GoogleCalendarValidationDetails;
}

export interface CalendarReminderInput {
  enabled: boolean;
  reminderHour?: string;
  offsetsMinutes?: number[];
  method?: CalendarReminderMethod;
}

export interface CalendarReminderSummary {
  id: string;
  syncStatus: CalendarSyncStatus;
  reminderHour: string;
  offsetsMinutes: number[];
  method: CalendarReminderMethod;
  lastError: string | null;
}

export interface CalendarReminderSyncOutcome {
  requested: number;
  synced: number;
  failed: number;
  reauthRequired: boolean;
}

export type CalendarAccountRouteType = 'payable' | 'receivable';

export interface ScheduleAccountCalendarRemindersPayload {
  reminderHour?: string;
  offsetsMinutes?: number[];
  method?: CalendarReminderMethod;
}

export interface ScheduleAccountCalendarRemindersResult {
  requested: number;
  synced: number;
  failed: number;
  reauthRequired: boolean;
  skippedPaid: number;
  skippedOverdue: number;
  alreadyLinked: number;
}

export interface RemoveAccountCalendarRemindersResult {
  removed: true;
  removedFutureReminders: number;
}

export type BatchAccountCalendarReminderItemStatus =
  | 'SYNCED'
  | 'PARTIAL'
  | 'FAILED'
  | 'SKIPPED'
  | 'REAUTH_REQUIRED';

export interface BatchAccountCalendarReminderItemResult
  extends ScheduleAccountCalendarRemindersResult {
  accountId: string;
  status: BatchAccountCalendarReminderItemStatus;
  error: string | null;
}

export interface BatchScheduleAccountCalendarRemindersResult {
  totalAccounts: number;
  syncedAccounts: number;
  partialAccounts: number;
  failedAccounts: number;
  skippedAccounts: number;
  reauthRequired: boolean;
  results: BatchAccountCalendarReminderItemResult[];
}

export interface RecurrenceCalendarSubscriptionSummary {
  id: string;
  recurrenceId: string;
  reminderHour: string;
  offsetsMinutes: number[];
  method: CalendarReminderMethod;
  createdAt: string;
  updatedAt: string;
}

export interface SubscribeRecurrenceCalendarResult {
  subscription: RecurrenceCalendarSubscriptionSummary;
  totalEligible: number;
  synced: number;
  failed: number;
  skipped: number;
  reauthRequired: boolean;
}

export interface UnsubscribeRecurrenceCalendarResult {
  unsubscribed: true;
  removedFutureReminders: number;
}

export interface SyncRecurrenceCalendarPendingResult {
  totalProcessed: number;
  synced: number;
  failed: number;
  reauthRequired: boolean;
}

export const integrationsService = {
  async getGoogleCalendarStatus(): Promise<GoogleCalendarStatusResponse> {
    const response = await api.get<GoogleCalendarStatusResponse>(
      '/integrations/google-calendar/status'
    );
    return response.data;
  },

  async createGoogleCalendarConnectUrl(
    timeZone?: string,
    calendarName?: string
  ): Promise<{ url: string }> {
    const payload: { timeZone?: string; calendarName?: string } = {};
    if (timeZone) payload.timeZone = timeZone;
    if (calendarName?.trim()) payload.calendarName = calendarName.trim();
    const response = await api.post<{ url: string }>(
      '/integrations/google-calendar/connect-url',
      payload
    );
    return response.data;
  },

  async validateGoogleCalendarConnection(): Promise<GoogleCalendarValidationResponse> {
    const response = await api.post<GoogleCalendarValidationResponse>(
      '/integrations/google-calendar/validate'
    );
    return response.data;
  },

  async updateGoogleCalendarPreferences(
    payload: UpdateGoogleCalendarPreferencesPayload
  ): Promise<GoogleCalendarStatusResponse> {
    const response = await api.patch<GoogleCalendarStatusResponse>(
      '/integrations/google-calendar/preferences',
      payload
    );
    return response.data;
  },

  async disconnectGoogleCalendar(
    removeFutureEvents = false
  ): Promise<GoogleCalendarDisconnectResponse> {
    const response = await api.delete<GoogleCalendarDisconnectResponse>(
      '/integrations/google-calendar/disconnect',
      {
        data: { removeFutureEvents },
      }
    );
    return response.data;
  },

  async retryCalendarReminder(
    reminderId: string
  ): Promise<{ id: string; syncStatus: CalendarSyncStatus; lastError: string | null }> {
    const response = await api.post<{
      id: string;
      syncStatus: CalendarSyncStatus;
      lastError: string | null;
    }>(`/integrations/google-calendar/reminders/${reminderId}/retry`);
    return response.data;
  },

  async scheduleAccountCalendarReminders(
    accountType: CalendarAccountRouteType,
    accountId: string,
    payload: ScheduleAccountCalendarRemindersPayload
  ): Promise<ScheduleAccountCalendarRemindersResult> {
    const response = await api.post<ScheduleAccountCalendarRemindersResult>(
      `/integrations/google-calendar/accounts/${accountType}/${accountId}/reminders`,
      payload
    );
    return response.data;
  },

  async removeAccountCalendarReminders(
    accountType: CalendarAccountRouteType,
    accountId: string
  ): Promise<RemoveAccountCalendarRemindersResult> {
    const response = await api.delete<RemoveAccountCalendarRemindersResult>(
      `/integrations/google-calendar/accounts/${accountType}/${accountId}/reminders`
    );
    return response.data;
  },

  async scheduleAccountCalendarRemindersBatch(
    accountType: CalendarAccountRouteType,
    accountIds: string[],
    payload: ScheduleAccountCalendarRemindersPayload
  ): Promise<BatchScheduleAccountCalendarRemindersResult> {
    const response =
      await api.post<BatchScheduleAccountCalendarRemindersResult>(
        `/integrations/google-calendar/accounts/${accountType}/reminders/batch`,
        {
          accountIds,
          ...payload,
        }
      );
    return response.data;
  },

  async subscribeRecurrenceCalendar(
    recurrenceId: string,
    payload: ScheduleAccountCalendarRemindersPayload
  ): Promise<SubscribeRecurrenceCalendarResult> {
    const response = await api.post<SubscribeRecurrenceCalendarResult>(
      `/integrations/google-calendar/recurrences/${recurrenceId}/subscription`,
      payload
    );
    return response.data;
  },

  async unsubscribeRecurrenceCalendar(
    recurrenceId: string
  ): Promise<UnsubscribeRecurrenceCalendarResult> {
    const response = await api.delete<UnsubscribeRecurrenceCalendarResult>(
      `/integrations/google-calendar/recurrences/${recurrenceId}/subscription`
    );
    return response.data;
  },

  async syncRecurrenceCalendarPending(
    recurrenceId: string
  ): Promise<SyncRecurrenceCalendarPendingResult> {
    const response = await api.post<SyncRecurrenceCalendarPendingResult>(
      `/integrations/google-calendar/recurrences/${recurrenceId}/sync`
    );
    return response.data;
  },
};
