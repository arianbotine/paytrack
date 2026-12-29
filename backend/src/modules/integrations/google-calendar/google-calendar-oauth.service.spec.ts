import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { randomBytes } from 'node:crypto';
import {
  GOOGLE_CALENDAR_COLOR_PALETTE,
  UpdateGoogleCalendarPreferencesDto,
} from './dto/google-calendar.dto';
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
  RecurrenceCalendarSubscriptionsRepository,
} from '../../../infrastructure/database/repositories';

describe('GoogleCalendarOAuthService', () => {
  const encryptionKey = randomBytes(32).toString('base64');
  let tokenCrypto: TokenCryptoService;
  let apiClient: Record<string, ReturnType<typeof vi.fn>>;
  let connectionsRepo: Record<string, ReturnType<typeof vi.fn>>;
  let reminderEventsRepo: Record<string, ReturnType<typeof vi.fn>>;
  let recurrenceSubscriptionsRepo: Record<string, ReturnType<typeof vi.fn>>;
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
      getCalendar: vi
        .fn()
        .mockResolvedValue({ id: 'cal-1', summary: 'PayTrack — Vencimentos' }),
      updateCalendar: vi
        .fn()
        .mockResolvedValue({ id: 'cal-1', summary: 'Novo Nome' }),
      deleteCalendar: vi.fn().mockResolvedValue(undefined),
      deleteEvent: vi.fn().mockResolvedValue(undefined),
    };
    connectionsRepo = {
      findByUserId: vi.fn().mockResolvedValue(null),
      upsert: vi.fn(),
      updateTokens: vi.fn(),
      updateCalendarId: vi.fn(),
      updateCalendarName: vi.fn(),
      updatePreferences: vi.fn(),
      markStatus: vi.fn(),
      deleteByUserId: vi.fn().mockResolvedValue(undefined),
    };
    reminderEventsRepo = {
      findSyncedFutureEventsForUser: vi.fn().mockResolvedValue([]),
      deleteByUserId: vi.fn().mockResolvedValue(undefined),
    };
    recurrenceSubscriptionsRepo = {
      deleteByUserId: vi.fn().mockResolvedValue(undefined),
    };

    service = new GoogleCalendarOAuthService(
      config,
      tokenCrypto,
      apiClient as unknown as GoogleCalendarApiClient,
      connectionsRepo as unknown as GoogleCalendarConnectionsRepository,
      reminderEventsRepo as unknown as CalendarReminderEventsRepository,
      recurrenceSubscriptionsRepo as unknown as RecurrenceCalendarSubscriptionsRepository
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
      'America/Sao_Paulo',
      'PayTrack — Vencimentos'
    );
    expect(connectionsRepo.upsert).toHaveBeenCalledTimes(1);
    const saved = connectionsRepo.upsert.mock.calls[0][0];
    expect(saved.encryptedAccessToken).not.toContain('raw-access');
    expect(saved.encryptedRefreshToken).not.toContain('raw-refresh');
    expect(tokenCrypto.decrypt(saved.encryptedRefreshToken)).toBe('raw-refresh');
    expect(saved.calendarName).toBe('PayTrack — Vencimentos');
  });

  it('cria agenda dedicada com nome personalizado transportado no state OAuth', async () => {
    const { url } = service.createConnectUrl(
      'user-1',
      'America/Sao_Paulo',
      '  Financeiro — ACME  '
    );
    const state = new URL(url).searchParams.get('state')!;

    apiClient.exchangeCodeForTokens.mockResolvedValue({
      access_token: 'raw-access',
      refresh_token: 'raw-refresh',
      expires_in: 3600,
    });

    await service.handleCallback({ code: 'auth-code', state });

    expect(apiClient.createDedicatedCalendar).toHaveBeenCalledWith(
      'raw-access',
      'America/Sao_Paulo',
      'Financeiro — ACME'
    );
    expect(connectionsRepo.upsert.mock.calls[0][0].calendarName).toBe(
      'Financeiro — ACME'
    );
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
      calendarName: 'Minha Agenda',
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
    expect(status.calendarName).toBe('Minha Agenda');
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
        calendarName: 'PayTrack — Vencimentos',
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

  it('renomeia agenda no Google ao atualizar calendarName nas preferências', async () => {
    const existing = {
      userId: 'user-1',
      encryptedAccessToken: tokenCrypto.encrypt('valid-access'),
      encryptedRefreshToken: tokenCrypto.encrypt('valid-refresh'),
      tokenExpiresAt: new Date(Date.now() + 300_000),
      calendarId: 'cal-1',
      calendarName: 'PayTrack — Vencimentos',
      timeZone: 'America/Sao_Paulo',
      defaultReminderHour: '09:00',
      defaultOffsetsMinutes: [1440],
      defaultMethod: CalendarReminderMethod.POPUP,
      autoEnableOnCreate: false,
      status: GoogleCalendarConnectionStatus.ACTIVE,
      lastError: null,
    };
    connectionsRepo.findByUserId.mockResolvedValue(existing);

    await service.updatePreferences('user-1', {
      calendarName: '  Contas da Empresa  ',
    });

    expect(apiClient.updateCalendar).toHaveBeenCalledWith(
      'valid-access',
      'cal-1',
      { summary: 'Contas da Empresa' }
    );
    expect(connectionsRepo.updatePreferences).toHaveBeenCalledWith('user-1', {
      calendarName: 'Contas da Empresa',
    });
  });

  it('desconecta excluindo a agenda dedicada antes de revogar o refresh_token', async () => {
    const order: string[] = [];
    apiClient.deleteCalendar.mockImplementation(async () => {
      order.push('deleteCalendar');
    });
    apiClient.revokeToken.mockImplementation(async () => {
      order.push('revokeToken');
    });

    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      encryptedAccessToken: tokenCrypto.encrypt('valid-access'),
      encryptedRefreshToken: tokenCrypto.encrypt('valid-refresh'),
      tokenExpiresAt: new Date(Date.now() + 300_000),
      calendarId: 'cal-1',
      calendarName: 'PayTrack — Vencimentos',
    });

    const result = await service.disconnect('user-1');

    expect(result).toEqual({
      disconnected: true,
      calendarDeleted: true,
      removedEventsCount: 0,
    });
    expect(order).toEqual(['deleteCalendar', 'revokeToken']);
    expect(apiClient.deleteCalendar).toHaveBeenCalledWith('valid-access', 'cal-1');
    expect(apiClient.revokeToken).toHaveBeenCalledWith('valid-refresh');
    expect(reminderEventsRepo.deleteByUserId).toHaveBeenCalledWith('user-1');
    expect(connectionsRepo.deleteByUserId).toHaveBeenCalledWith('user-1');
  });

  it('executa fallback removendo eventos futuros se deleteCalendar falhar com erro inesperado', async () => {
    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      encryptedAccessToken: tokenCrypto.encrypt('valid-access'),
      encryptedRefreshToken: tokenCrypto.encrypt('valid-refresh'),
      tokenExpiresAt: new Date(Date.now() + 300_000),
      calendarId: 'cal-1',
      calendarName: 'PayTrack — Vencimentos',
    });
    apiClient.deleteCalendar.mockRejectedValue(
      new GoogleCalendarApiError('Internal Error', 500)
    );
    reminderEventsRepo.findSyncedFutureEventsForUser.mockResolvedValue([
      { id: 'r1', googleEventId: 'evt-1' },
      { id: 'r2', googleEventId: 'evt-2' },
    ]);

    const result = await service.disconnect('user-1');

    expect(result).toEqual({
      disconnected: true,
      calendarDeleted: false,
      removedEventsCount: 2,
    });
    expect(apiClient.deleteEvent).toHaveBeenCalledTimes(2);
    expect(apiClient.revokeToken).toHaveBeenCalledWith('valid-refresh');
    expect(reminderEventsRepo.deleteByUserId).toHaveBeenCalledWith('user-1');
    expect(connectionsRepo.deleteByUserId).toHaveBeenCalledWith('user-1');
  });

  it('conclui desconexão local mesmo se o refresh token estiver revogado', async () => {
    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      encryptedAccessToken: tokenCrypto.encrypt('expired-access'),
      encryptedRefreshToken: tokenCrypto.encrypt('revoked-refresh'),
      tokenExpiresAt: new Date(Date.now() - 10_000),
      calendarId: 'cal-1',
      calendarName: 'PayTrack — Vencimentos',
    });
    apiClient.refreshAccessToken.mockRejectedValue(
      new GoogleCalendarApiError('Token revoked', 400, 'invalid_grant')
    );

    const result = await service.disconnect('user-1');

    expect(result).toEqual({
      disconnected: true,
      calendarDeleted: false,
      removedEventsCount: 0,
    });
    expect(apiClient.deleteCalendar).not.toHaveBeenCalled();
    expect(reminderEventsRepo.deleteByUserId).toHaveBeenCalledWith('user-1');
    expect(connectionsRepo.deleteByUserId).toHaveBeenCalledWith('user-1');
  });

  it('validateConnection força refresh em 401 e recupera conexão de REAUTH_REQUIRED para ACTIVE', async () => {
    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      encryptedAccessToken: tokenCrypto.encrypt('stale-access'),
      encryptedRefreshToken: tokenCrypto.encrypt('valid-refresh'),
      tokenExpiresAt: new Date(Date.now() + 300_000),
      calendarId: 'cal-1',
      calendarName: 'PayTrack — Vencimentos',
      timeZone: 'America/Sao_Paulo',
      status: GoogleCalendarConnectionStatus.REAUTH_REQUIRED,
      lastError: 'Erro antigo',
    });
    apiClient.getCalendar
      .mockRejectedValueOnce(new GoogleCalendarApiError('Unauthorized', 401))
      .mockResolvedValueOnce({ id: 'cal-1', summary: 'PayTrack — Vencimentos' });
    apiClient.refreshAccessToken.mockResolvedValue({
      access_token: 'fresh-access',
      expires_in: 3600,
    });

    const result = await service.validateConnection('user-1');

    expect(result.outcome).toBe('RECOVERED');
    expect(result.tokenRecovered).toBe(true);
    expect(result.accessToken).toBe('fresh-access');
    expect(apiClient.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(connectionsRepo.markStatus).toHaveBeenCalledWith(
      'user-1',
      GoogleCalendarConnectionStatus.ACTIVE,
      null
    );
  });

  it('validateConnection preserva ACTIVE em erro transitório do Google', async () => {
    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      encryptedAccessToken: tokenCrypto.encrypt('valid-access'),
      encryptedRefreshToken: tokenCrypto.encrypt('valid-refresh'),
      tokenExpiresAt: new Date(Date.now() + 300_000),
      calendarId: 'cal-1',
      calendarName: 'PayTrack — Vencimentos',
      timeZone: 'America/Sao_Paulo',
      status: GoogleCalendarConnectionStatus.ACTIVE,
      lastError: null,
    });
    apiClient.getCalendar.mockRejectedValue(
      new GoogleCalendarApiError('Service Unavailable', 503)
    );

    const result = await service.validateConnection('user-1');

    expect(result.outcome).toBe('TRANSIENT_ERROR');
    expect(connectionsRepo.markStatus).not.toHaveBeenCalled();
  });

  it('validateConnection recria agenda com calendarName salvo quando recebe 404', async () => {
    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      encryptedAccessToken: tokenCrypto.encrypt('valid-access'),
      encryptedRefreshToken: tokenCrypto.encrypt('valid-refresh'),
      tokenExpiresAt: new Date(Date.now() + 300_000),
      calendarId: 'cal-deleted',
      calendarName: 'Agenda Customizada',
      timeZone: 'America/Sao_Paulo',
      status: GoogleCalendarConnectionStatus.ACTIVE,
      lastError: null,
    });
    apiClient.getCalendar.mockRejectedValue(
      new GoogleCalendarApiError('Not Found', 404)
    );
    apiClient.createDedicatedCalendar.mockResolvedValue({
      id: 'cal-new',
      summary: 'Agenda Customizada',
    });

    const result = await service.validateConnection('user-1');

    expect(result.outcome).toBe('RECOVERED');
    expect(result.calendarRecreated).toBe(true);
    expect(apiClient.createDedicatedCalendar).toHaveBeenCalledWith(
      'valid-access',
      'America/Sao_Paulo',
      'Agenda Customizada'
    );
    expect(connectionsRepo.updateCalendarId).toHaveBeenCalledWith(
      'user-1',
      'cal-new'
    );
  });

  it('validateConnection sincroniza renomeação feita diretamente no Google Calendar', async () => {
    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      encryptedAccessToken: tokenCrypto.encrypt('valid-access'),
      encryptedRefreshToken: tokenCrypto.encrypt('valid-refresh'),
      tokenExpiresAt: new Date(Date.now() + 300_000),
      calendarId: 'cal-1',
      calendarName: 'Nome Antigo',
      timeZone: 'America/Sao_Paulo',
      status: GoogleCalendarConnectionStatus.ACTIVE,
      lastError: null,
    });
    apiClient.getCalendar.mockResolvedValue({
      id: 'cal-1',
      summary: 'Nome Alterado no Google',
    });

    const result = await service.validateConnection('user-1');

    expect(result.outcome).toBe('RECOVERED');
    expect(result.calendarNameSynced).toBe(true);
    expect(connectionsRepo.updateCalendarName).toHaveBeenCalledWith(
      'user-1',
      'Nome Alterado no Google'
    );
  });

  it('disconnect remove assinaturas de recorrência junto com vínculos e conexão', async () => {
    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      encryptedAccessToken: tokenCrypto.encrypt('valid-access'),
      encryptedRefreshToken: tokenCrypto.encrypt('valid-refresh'),
      tokenExpiresAt: new Date(Date.now() + 300_000),
      calendarId: 'cal-1',
      calendarName: 'PayTrack — Vencimentos',
      timeZone: 'America/Sao_Paulo',
      status: GoogleCalendarConnectionStatus.ACTIVE,
      lastError: null,
    });

    await service.disconnect('user-1');

    expect(recurrenceSubscriptionsRepo.deleteByUserId).toHaveBeenCalledWith(
      'user-1'
    );
    expect(reminderEventsRepo.deleteByUserId).toHaveBeenCalledWith('user-1');
    expect(connectionsRepo.deleteByUserId).toHaveBeenCalledWith('user-1');
  });

  it('getStatus retorna calendarColor null quando desconectado e o valor persistido quando conectado', async () => {
    const disconnected = await service.getStatus('user-1');
    expect(disconnected.calendarColor).toBeNull();

    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      googleEmail: 'usuario@gmail.com',
      calendarName: 'PayTrack — Vencimentos',
      calendarColor: '#8E24AA',
      timeZone: 'America/Sao_Paulo',
      defaultReminderHour: '09:00',
      defaultOffsetsMinutes: [1440],
      defaultMethod: CalendarReminderMethod.POPUP,
      autoEnableOnCreate: false,
      status: GoogleCalendarConnectionStatus.ACTIVE,
      lastError: null,
    });

    const connected = await service.getStatus('user-1');
    expect(connected.calendarColor).toBe('#8E24AA');
  });

  it('updatePreferences persiste e limpa calendarColor sem chamar a Google Calendar API', async () => {
    connectionsRepo.findByUserId.mockResolvedValue({
      userId: 'user-1',
      googleEmail: 'usuario@gmail.com',
      calendarName: 'PayTrack — Vencimentos',
      calendarColor: null,
      timeZone: 'America/Sao_Paulo',
      defaultReminderHour: '09:00',
      defaultOffsetsMinutes: [1440],
      defaultMethod: CalendarReminderMethod.POPUP,
      autoEnableOnCreate: false,
      status: GoogleCalendarConnectionStatus.ACTIVE,
      lastError: null,
    });

    await service.updatePreferences('user-1', { calendarColor: '#8E24AA' });
    expect(connectionsRepo.updatePreferences).toHaveBeenCalledWith('user-1', {
      calendarColor: '#8E24AA',
    });
    expect(apiClient.updateCalendar).not.toHaveBeenCalled();

    await service.updatePreferences('user-1', { calendarColor: null });
    expect(connectionsRepo.updatePreferences).toHaveBeenLastCalledWith(
      'user-1',
      { calendarColor: null }
    );
    expect(apiClient.updateCalendar).not.toHaveBeenCalled();
  });

  it('UpdateGoogleCalendarPreferencesDto valida paleta de 24 cores, normaliza hex e rejeita cor inválida', async () => {
    const validLower = plainToInstance(UpdateGoogleCalendarPreferencesDto, {
      calendarColor: '  #8e24aa ',
    });
    expect(validLower.calendarColor).toBe('#8E24AA');
    expect(await validate(validLower)).toHaveLength(0);

    const validNull = plainToInstance(UpdateGoogleCalendarPreferencesDto, {
      calendarColor: null,
    });
    expect(await validate(validNull)).toHaveLength(0);

    const validEmpty = plainToInstance(UpdateGoogleCalendarPreferencesDto, {
      calendarColor: '',
    });
    expect(validEmpty.calendarColor).toBeNull();
    expect(await validate(validEmpty)).toHaveLength(0);

    const invalidColor = plainToInstance(UpdateGoogleCalendarPreferencesDto, {
      calendarColor: '#123456',
    });
    const errors = await validate(invalidColor);
    expect(errors).toHaveLength(1);
    expect(errors[0].constraints?.isValidGoogleCalendarColor).toContain(
      'paleta oficial do Google Calendar'
    );

    expect(GOOGLE_CALENDAR_COLOR_PALETTE).toHaveLength(24);
  });
});
