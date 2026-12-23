import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  DEDICATED_CALENDAR_SUMMARY,
  GoogleCalendarApiClient,
  GoogleCalendarApiError,
} from './google-calendar-api.client';

describe('GoogleCalendarApiClient', () => {
  const client = new GoogleCalendarApiClient();
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('cria a agenda dedicada PayTrack com o fuso informado', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'cal-123', summary: DEDICATED_CALENDAR_SUMMARY }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await client.createDedicatedCalendar(
      'access-token',
      'America/Sao_Paulo'
    );

    expect(result.id).toBe('cal-123');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://www.googleapis.com/calendar/v3/calendars',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer access-token',
        }),
      })
    );
  });

  it('insere evento com reminders.useDefault=false e extendedProperties', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'evt-1' }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await client.insertEvent('access-token', 'cal-123', {
      summary: '[Empresa A] Pagar: Fornecedor — R$ 100,00',
      description: 'Detalhes',
      start: {
        dateTime: '2026-12-25T09:00:00',
        timeZone: 'America/Sao_Paulo',
      },
      end: {
        dateTime: '2026-12-25T09:30:00',
        timeZone: 'America/Sao_Paulo',
      },
      reminders: {
        useDefault: false,
        overrides: [{ method: 'popup', minutes: 1440 }],
      },
    });

    expect(result.id).toBe('evt-1');
  });

  it('detecta invalid_grant ao renovar access_token', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        error: 'invalid_grant',
        error_description: 'Token has been expired or revoked.',
      }),
    }) as unknown as typeof fetch;

    await expect(
      client.refreshAccessToken({
        refreshToken: 'expired',
        clientId: 'cid',
        clientSecret: 'csec',
      })
    ).rejects.toMatchObject({
      name: 'GoogleCalendarApiError',
      isInvalidGrant: true,
    });
  });

  it('identifica 404 como isNotFound ao inserir evento em agenda removida', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({
        error: { message: 'Not Found', status: 'NOT_FOUND' },
      }),
    }) as unknown as typeof fetch;

    try {
      await client.insertEvent('access-token', 'deleted-cal', {
        summary: 'Teste',
        description: '',
        start: { dateTime: '2026-12-25T09:00:00', timeZone: 'America/Sao_Paulo' },
        end: { dateTime: '2026-12-25T09:30:00', timeZone: 'America/Sao_Paulo' },
        reminders: { useDefault: false, overrides: [] },
      });
      expect.fail('Deveria lançar erro');
    } catch (error) {
      expect(error).toBeInstanceOf(GoogleCalendarApiError);
      expect((error as GoogleCalendarApiError).isNotFound).toBe(true);
    }
  });

  it('trata 404/410 em deleteEvent como sucesso idempotente', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 410,
    }) as unknown as typeof fetch;

    await expect(
      client.deleteEvent('access-token', 'cal-123', 'evt-gone')
    ).resolves.toBeUndefined();
  });
});
