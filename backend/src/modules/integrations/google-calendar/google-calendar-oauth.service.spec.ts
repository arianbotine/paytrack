import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import {
  CalendarReminderMethod,
  GoogleCalendarConnectionStatus,
} from '../../../infrastructure/database/prisma-client';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service';
import { TokenCryptoService } from './token-crypto.service';
import {
  GoogleCalendarApiClient,
  GoogleCalendarApiError,
} from './google-calendar-api.client';
import {
  CalendarReminderEventsRepository,
  GoogleCalendarConnectionsRepository,
} from '../../../infrastructure/database/repositories';

describe('GoogleCalendarOAuthService', () => {
  const encryptionKey = randomBytes(32).toString('base64');
  let tokenCrypto: TokenCryptoService;
  let apiClient: Record<string, ReturnType<typeof vi.fn>>;
  let connectionsRepo: Record<string, ReturnType<typeof vi.fn>>;
  let reminderEventsRepo: Record<string, ReturnType<typeof vi.fn>>;
  let service: GoogleCalendarOAuthService;

  const createConfig = (overrides: Record<string, string | undefined> = {}) =>
    ({
      get: (key: string) => {
        const defaults: Record<string, string | undefined> = {
          GOOGLE_OAUTH_CLIENT_ID: 'client-id',
          GOOGLE_OAUTH_CLIENT_SECRET: 'client-secret',
          GOOGLE_CALENDAR_OAUTH_REDIRECT_URI:
            'http://localhost:3000/api/integrations/google-calendar/callback',
          GOOGLE_CALENDAR_TOKEN_ENCRYPTION_KEY: encryptionKey,
          FRONTEND_URL: 'http://localhost:5173',
        };
        return key in overrides ? overrides[key] : defaults[key];
      },
    }) as unknown as ConfigService;

  beforeEach(() => {
    const config = createConfig();
    tokenCrypto = new TokenCryptoService(config);
    apiClient = {
      exchangeCodeForTokens: vi.fn(),
      refreshAccessToken: vi.fn(),
      revokeToken: vi.fn().mockResolvedValue(undefined),
      fetchUserEmail: vi.fn().mockResolvedValue('usuario@gmail.com'),
      createDedicatedCalendar: vi
        .fn()
        .mockResolvedValue({ id: 'cal-paytrack', summary: 'PayTrack — Vencimentos' }),
      deleteEvent: vi.fn().mockResolvedValue(undefined),
    };
    connectionsRepo = {
      findByUserId: vi.fn().mockResolvedValue(null),
      upsert: vi.fn(),
      updateTokens: vi.fn(),
      updateCalendarId: vi.fn(),
      updatePreferences: vi.fn(),
      markStatus: vi.fn(),
      deleteByUserId: vi.fn().mockResolvedValue(undefined),
    };
    reminderEventsRepo = {
      findSyncedFutureEventsForUser: vi.fn().mockResolvedValue([]),
      deleteByUserId: vi.fn().mockResolvedValue(undefined),
    };

    service = new GoogleCalendarOAuthService(
      config,
      tokenCrypto,
      apiClient as unknown as GoogleCalendarApiClient,
      connectionsRepo as unknown as GoogleCalendarConnectionsRepository,
      reminderEventsRepo as unknown as CalendarReminderEventsRepository
    );
  });

  it('gera URL OAuth com calendar.app.created, offline, consent e PKCE S256', () => {
    const { url } = service.createConnectUrl('user-1', 'America/Sao_Paulo');
    const parsed = new URL(url);

    expect(parsed.origin).toBe('https://accounts.google.com');
    expect(parsed.searchParams.get('scope')).toContain(
      'https://www.googleapis.com/auth/calendar.app.created'
    );
    expect(parsed.searchParams.get('access_type')).toBe('offline');
    expect(parsed.searchParams.get('prompt')).toBe('consent');
    expect(parsed.searchParams.get('code_challenge_method')).toBe('S256');
    expect(parsed.searchParams.get('state')).toBeTruthy();
  });

  it('conclui callback criando agenda dedicada e salvando tokens criptografados', async () => {
    const { url } = service.createConnectUrl('user-1', 'America/Sao_Paulo');
    const state = new URL(url).searchParams.get('state')!;

    apiClient.exchangeCodeForTokens.mockResolvedValue({
      access_token: 'raw-access',
      refresh_token: 'raw-refresh',
      expires_in: 3600,
    });

    const result = await service.handleCallback({ code: 'auth-code', state });

    expect(result.redirectUrl).toBe(
      'http://localhost:5173/integrations?status=connected'
    );
    expect(apiClient.createDedicatedCalendar).toHaveBeenCalledWith(
      'raw-access',
      'America/Sao_Paulo'
    );
    expect(connectionsRepo.upsert).toHaveBeenCalledTimes(1);
    const saved = connectionsRepo.upsert.mock.calls[0][0];
    expect(saved.encryptedAccessToken).not.toContain('raw-access');
    expect(saved.encryptedRefreshToken).not.toContain('raw-refresh');
    expect(tokenCrypto.decrypt(saved.encryptedRefreshToken)).toBe('raw-refresh');
  });

  it('rejeita state inválido no callback sem persistir credenciais', async () => {
    const result = await service.handleCallback({
      code: 'auth-code',
      state: 'invalid.state',
    });

    expect(result.redirectUrl).toContain('status=error');
    expect(connectionsRepo.upsert).not.toHaveBeenCalled();
  });

  it('retorna status sem expor tokens', async () => {
    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      googleEmail: 'usuario@gmail.com',
      encryptedAccessToken: 'secret-enc-a',
      encryptedRefreshToken: 'secret-enc-r',
      calendarId: 'cal-1',
      timeZone: 'America/Sao_Paulo',
      defaultReminderHour: '09:00',
      defaultOffsetsMinutes: [1440],
      defaultMethod: CalendarReminderMethod.POPUP,
      autoEnableOnCreate: true,
      status: GoogleCalendarConnectionStatus.ACTIVE,
      lastError: null,
    });

    const status = await service.getStatus('user-1');

    expect(status.connected).toBe(true);
    expect(status.googleEmail).toBe('usuario@gmail.com');
    expect(JSON.stringify(status)).not.toContain('secret-enc');
  });

  it('marca conexão como REAUTH_REQUIRED quando refresh retorna invalid_grant', async () => {
    apiClient.refreshAccessToken.mockRejectedValue(
      new GoogleCalendarApiError('Token revoked', 400, 'invalid_grant')
    );

    await expect(
      service.ensureValidAccessToken({
        id: 'conn-1',
        userId: 'user-1',
        googleEmail: 'usuario@gmail.com',
        encryptedAccessToken: tokenCrypto.encrypt('old-access'),
        encryptedRefreshToken: tokenCrypto.encrypt('old-refresh'),
        tokenExpiresAt: new Date(Date.now() - 10_000),
        calendarId: 'cal-1',
        timeZone: 'America/Sao_Paulo',
        defaultReminderHour: '09:00',
        defaultOffsetsMinutes: [1440],
        defaultMethod: CalendarReminderMethod.POPUP,
        autoEnableOnCreate: false,
        status: GoogleCalendarConnectionStatus.ACTIVE,
        lastError: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    ).rejects.toThrow();

    expect(connectionsRepo.markStatus).toHaveBeenCalledWith(
      'user-1',
      GoogleCalendarConnectionStatus.REAUTH_REQUIRED,
      expect.stringContaining('expirada ou revogada')
    );
  });

  it('desconecta removendo eventos futuros quando solicitado', async () => {
    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      encryptedAccessToken: tokenCrypto.encrypt('valid-access'),
      encryptedRefreshToken: tokenCrypto.encrypt('valid-refresh'),
      tokenExpiresAt: new Date(Date.now() + 300_000),
      calendarId: 'cal-1',
    });
    reminderEventsRepo.findSyncedFutureEventsForUser.mockResolvedValue([
      { id: 'r1', googleEventId: 'evt-1' },
      { id: 'r2', googleEventId: 'evt-2' },
    ]);

    const result = await service.disconnect('user-1', true);

    expect(result).toEqual({ disconnected: true, removedEventsCount: 2 });
    expect(apiClient.deleteEvent).toHaveBeenCalledTimes(2);
    expect(apiClient.revokeToken).toHaveBeenCalledWith('valid-refresh');
    expect(reminderEventsRepo.deleteByUserId).toHaveBeenCalledWith('user-1');
    expect(connectionsRepo.deleteByUserId).toHaveBeenCalledWith('user-1');
  });
});
