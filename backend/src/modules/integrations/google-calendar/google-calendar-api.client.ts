import { Injectable } from '@nestjs/common';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
const GOOGLE_CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';
const DEFAULT_TIMEOUT_MS = 8000;

export const DEDICATED_CALENDAR_SUMMARY = 'PayTrack — Vencimentos';
export const DEDICATED_CALENDAR_DESCRIPTION =
  'Lembretes automáticos de contas a pagar e receber gerenciados pelo PayTrack.';

export interface GoogleOAuthTokenResponse {
  access_token: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
}

export interface GoogleCalendarReminderOverride {
  method: 'popup' | 'email';
  minutes: number;
}

export interface GoogleCalendarEventPayload {
  summary: string;
  description: string;
  start: {
    dateTime: string;
    timeZone: string;
  };
  end: {
    dateTime: string;
    timeZone: string;
  };
  reminders: {
    useDefault: false;
    overrides: GoogleCalendarReminderOverride[];
  };
  extendedProperties?: {
    private: Record<string, string>;
  };
}

export interface GoogleCalendarEventResponse {
  id: string;
  htmlLink?: string;
}

export class GoogleCalendarApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly errorCode?: string
  ) {
    super(message);
    this.name = 'GoogleCalendarApiError';
  }

  get isInvalidGrant(): boolean {
    return (
      this.errorCode === 'invalid_grant' ||
      this.statusCode === 401 ||
      this.message.toLowerCase().includes('invalid_grant')
    );
  }

  get isNotFound(): boolean {
    return this.statusCode === 404 || this.statusCode === 410;
  }
}

@Injectable()
export class GoogleCalendarApiClient {
  async exchangeCodeForTokens(params: {
    code: string;
    codeVerifier: string;
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  }): Promise<GoogleOAuthTokenResponse> {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      code_verifier: params.codeVerifier,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      redirect_uri: params.redirectUri,
    });

    return this.requestJson<GoogleOAuthTokenResponse>(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
  }

  async refreshAccessToken(params: {
    refreshToken: string;
    clientId: string;
    clientSecret: string;
  }): Promise<GoogleOAuthTokenResponse> {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: params.refreshToken,
      client_id: params.clientId,
      client_secret: params.clientSecret,
    });

    return this.requestJson<GoogleOAuthTokenResponse>(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
  }

  async revokeToken(token: string): Promise<void> {
    const body = new URLSearchParams({ token });
    await fetch(GOOGLE_REVOKE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    }).catch(() => undefined);
  }

  async fetchUserEmail(accessToken: string): Promise<string | null> {
    try {
      const data = await this.requestJson<{ email?: string }>(
        GOOGLE_USERINFO_URL,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );
      return data.email ?? null;
    } catch {
      return null;
    }
  }

  async createDedicatedCalendar(
    accessToken: string,
    timeZone: string,
    summary = DEDICATED_CALENDAR_SUMMARY
  ): Promise<{ id: string; summary: string }> {
    return this.requestJson<{ id: string; summary: string }>(
      `${GOOGLE_CALENDAR_API_BASE}/calendars`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          summary,
          description: DEDICATED_CALENDAR_DESCRIPTION,
          timeZone,
        }),
      }
    );
  }

  async getCalendar(
    accessToken: string,
    calendarId: string
  ): Promise<{ id: string; summary?: string; timeZone?: string }> {
    return this.requestJson<{ id: string; summary?: string; timeZone?: string }>(
      `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
  }

  async updateCalendar(
    accessToken: string,
    calendarId: string,
    payload: { summary?: string; timeZone?: string }
  ): Promise<{ id: string; summary?: string; timeZone?: string }> {
    return this.requestJson<{ id: string; summary?: string; timeZone?: string }>(
      `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );
  }

  async deleteCalendar(accessToken: string, calendarId: string): Promise<void> {
    const response = await fetch(
      `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
      }
    );

    if (response.ok || response.status === 404 || response.status === 410) {
      return;
    }

    await this.throwApiError(response);
  }

  async listCalendarEventIds(
    accessToken: string,
    calendarId: string
  ): Promise<Set<string>> {
    const eventIds = new Set<string>();
    let pageToken: string | undefined;

    do {
      const params = new URLSearchParams({
        fields: 'items(id,status),nextPageToken',
        maxResults: '2500',
        singleEvents: 'false',
      });
      if (pageToken) {
        params.set('pageToken', pageToken);
      }

      const data = await this.requestJson<{
        items?: Array<{ id?: string; status?: string }>;
        nextPageToken?: string;
      }>(
        `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      );

      for (const item of data.items ?? []) {
        if (item.id && item.status !== 'cancelled') {
          eventIds.add(item.id);
        }
      }

      pageToken = data.nextPageToken;
    } while (pageToken);

    return eventIds;
  }

  async insertEvent(
    accessToken: string,
    calendarId: string,
    payload: GoogleCalendarEventPayload
  ): Promise<GoogleCalendarEventResponse> {
    return this.requestJson<GoogleCalendarEventResponse>(
      `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );
  }

  async patchEvent(
    accessToken: string,
    calendarId: string,
    eventId: string,
    payload: Partial<GoogleCalendarEventPayload>
  ): Promise<GoogleCalendarEventResponse> {
    return this.requestJson<GoogleCalendarEventResponse>(
      `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    );
  }

  async deleteEvent(
    accessToken: string,
    calendarId: string,
    eventId: string
  ): Promise<void> {
    const response = await fetch(
      `${GOOGLE_CALENDAR_API_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
      }
    );

    if (response.ok || response.status === 404 || response.status === 410) {
      return;
    }

    await this.throwApiError(response);
  }

  private async requestJson<T>(url: string, init: RequestInit): Promise<T> {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    });

    if (!response.ok) {
      await this.throwApiError(response);
    }

    return (await response.json()) as T;
  }

  private async throwApiError(response: Response): Promise<never> {
    let errorCode: string | undefined;
    let message = `Erro na Google Calendar API (HTTP ${response.status})`;

    try {
      const payload = (await response.json()) as {
        error?:
          | string
          | {
              message?: string;
              status?: string;
              errors?: Array<{ reason?: string }>;
            };
        error_description?: string;
      };

      if (typeof payload.error === 'string') {
        errorCode = payload.error;
        message = payload.error_description || payload.error;
      } else if (payload.error && typeof payload.error === 'object') {
        errorCode =
          payload.error.errors?.[0]?.reason || payload.error.status || undefined;
        message = payload.error.message || message;
      }
    } catch {
      // keep fallback HTTP error message
    }

    throw new GoogleCalendarApiError(message, response.status, errorCode);
  }
}
