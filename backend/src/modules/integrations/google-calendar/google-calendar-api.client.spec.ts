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

  it('cria agenda dedicada com nome personalizado quando informado', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'cal-custom', summary: 'Financeiro — ACME' }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await client.createDedicatedCalendar(
      'access-token',
      'America/Sao_Paulo',
      'Financeiro — ACME'
    );

    expect(result.summary).toBe('Financeiro — ACME');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.summary).toBe('Financeiro — ACME');
  });

  it('consulta metadados da agenda dedicada com getCalendar', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'cal-123',
        summary: 'Minha Agenda PayTrack',
        timeZone: 'America/Sao_Paulo',
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await client.getCalendar('access-token', 'cal-123');

    expect(result).toEqual({
      id: 'cal-123',
      summary: 'Minha Agenda PayTrack',
      timeZone: 'America/Sao_Paulo',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://www.googleapis.com/calendar/v3/calendars/cal-123',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({
          Authorization: 'Bearer access-token',
        }),
      })
    );
  });

  it('renomeia agenda dedicada com updateCalendar via PATCH', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'cal-123', summary: 'Novo Nome' }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await client.updateCalendar('access-token', 'cal-123', {
      summary: 'Novo Nome',
    });

    expect(result.summary).toBe('Novo Nome');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://www.googleapis.com/calendar/v3/calendars/cal-123',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ summary: 'Novo Nome' }),
      })
    );
  });

  it('trata 404/410 em deleteCalendar como sucesso idempotente', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
    }) as unknown as typeof fetch;

    await expect(
      client.deleteCalendar('access-token', 'cal-gone')
    ).resolves.toBeUndefined();
  });

  it('lista IDs de eventos ativos com paginação e ignora cancelados', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            { id: 'evt-1', status: 'confirmed' },
            { id: 'evt-cancelled', status: 'cancelled' },
          ],
          nextPageToken: 'page-2',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [{ id: 'evt-2', status: 'confirmed' }],
        }),
      });
    global.fetch = fetchMock as unknown as typeof fetch;

    const ids = await client.listCalendarEventIds('access-token', 'cal-123');

    expect(Array.from(ids)).toEqual(['evt-1', 'evt-2']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toContain(
      'fields=items%28id%2Cstatus%29%2CnextPageToken'
    );
    expect(fetchMock.mock.calls[1][0]).toContain('pageToken=page-2');
  });
});
