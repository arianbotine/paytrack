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
  timeZone: string;
  defaultReminderHour: string;
  defaultOffsetsMinutes: number[];
  defaultMethod: CalendarReminderMethod;
  autoEnableOnCreate: boolean;
  lastError: string | null;
}

export interface UpdateGoogleCalendarPreferencesPayload {
  timeZone?: string;
  defaultReminderHour?: string;
  defaultOffsetsMinutes?: number[];
  defaultMethod?: CalendarReminderMethod;
  autoEnableOnCreate?: boolean;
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

export const integrationsService = {
  async getGoogleCalendarStatus(): Promise<GoogleCalendarStatusResponse> {
    const response = await api.get<GoogleCalendarStatusResponse>(
      '/integrations/google-calendar/status'
    );
    return response.data;
  },

  async createGoogleCalendarConnectUrl(
    timeZone?: string
  ): Promise<{ url: string }> {
    const response = await api.post<{ url: string }>(
      '/integrations/google-calendar/connect-url',
      timeZone ? { timeZone } : {}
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
    removeFutureEvents: boolean
  ): Promise<{ disconnected: true; removedEventsCount: number }> {
    const response = await api.delete<{
      disconnected: true;
      removedEventsCount: number;
    }>('/integrations/google-calendar/disconnect', {
      data: { removeFutureEvents },
    });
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
};
