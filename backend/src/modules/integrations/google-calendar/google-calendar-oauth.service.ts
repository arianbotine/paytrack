import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import {
  CalendarReminderMethod,
  GoogleCalendarConnectionStatus,
  UserGoogleCalendarConnection,
} from '../../../infrastructure/database/prisma-client';
import {
  CalendarReminderEventsRepository,
  GoogleCalendarConnectionsRepository,
} from '../../../infrastructure/database/repositories';
import {
  DEDICATED_CALENDAR_SUMMARY,
  GoogleCalendarApiClient,
  GoogleCalendarApiError,
} from './google-calendar-api.client';
import { TokenCryptoService } from './token-crypto.service';
import {
  GoogleCalendarStatusResponse,
  UpdateGoogleCalendarPreferencesDto,
} from './dto/google-calendar.dto';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_CALENDAR_SCOPE =
  'https://www.googleapis.com/auth/calendar.app.created openid email';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const ACCESS_TOKEN_SAFETY_WINDOW_MS = 60 * 1000;

interface OAuthStatePayload {
  userId: string;
  codeVerifier: string;
  timeZone: string;
  nonce: string;
  exp: number;
}

@Injectable()
export class GoogleCalendarOAuthService {
  private readonly logger = new Logger(GoogleCalendarOAuthService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly tokenCrypto: TokenCryptoService,
    private readonly apiClient: GoogleCalendarApiClient,
    private readonly connectionsRepo: GoogleCalendarConnectionsRepository,
    private readonly reminderEventsRepo: CalendarReminderEventsRepository
  ) {}

  isConfigured(): boolean {
    return Boolean(
      this.getClientId() &&
        this.getClientSecret() &&
        this.getRedirectUri() &&
        this.tokenCrypto.isConfigured()
    );
  }

  async getStatus(userId: string): Promise<GoogleCalendarStatusResponse> {
    const configured = this.isConfigured();
    const connection = await this.connectionsRepo.findByUserId(userId);

    if (!connection) {
      return {
        configured,
        connected: false,
        status: 'DISCONNECTED',
        googleEmail: null,
        calendarName: null,
        timeZone: 'America/Sao_Paulo',
        defaultReminderHour: '09:00',
        defaultOffsetsMinutes: [1440],
        defaultMethod: CalendarReminderMethod.POPUP,
        autoEnableOnCreate: false,
        lastError: null,
      };
    }

    return {
      configured,
      connected: connection.status === GoogleCalendarConnectionStatus.ACTIVE,
      status: connection.status,
      googleEmail: connection.googleEmail,
      calendarName: DEDICATED_CALENDAR_SUMMARY,
      timeZone: connection.timeZone,
      defaultReminderHour: connection.defaultReminderHour,
      defaultOffsetsMinutes: connection.defaultOffsetsMinutes,
      defaultMethod: connection.defaultMethod,
      autoEnableOnCreate: connection.autoEnableOnCreate,
      lastError: connection.lastError,
    };
  }

  createConnectUrl(userId: string, timeZone = 'America/Sao_Paulo'): { url: string } {
    this.ensureConfiguredOrThrow();

    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    const state = this.tokenCrypto.signState({
      userId,
      codeVerifier,
      timeZone,
      nonce: randomBytes(16).toString('base64url'),
      exp: Date.now() + OAUTH_STATE_TTL_MS,
    });

    const params = new URLSearchParams({
      client_id: this.getClientId()!,
      redirect_uri: this.getRedirectUri()!,
      response_type: 'code',
      scope: GOOGLE_CALENDAR_SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      state,
    });

    return { url: `${GOOGLE_AUTH_URL}?${params.toString()}` };
  }

  async handleCallback(params: {
    code?: string;
    state?: string;
    error?: string;
  }): Promise<{ redirectUrl: string }> {
    const frontendBase = this.getFrontendBaseUrl();

    if (params.error) {
      return {
        redirectUrl: `${frontendBase}/integrations?status=error&reason=access_denied`,
      };
    }

    if (!params.code || !params.state || !this.isConfigured()) {
      return {
        redirectUrl: `${frontendBase}/integrations?status=error&reason=invalid_callback`,
      };
    }

    let statePayload: OAuthStatePayload;
    try {
      statePayload = this.tokenCrypto.verifyState<OAuthStatePayload>(
        params.state
      );
      if (
        !statePayload.userId ||
        !statePayload.codeVerifier ||
        typeof statePayload.exp !== 'number' ||
        Date.now() > statePayload.exp
      ) {
        return {
          redirectUrl: `${frontendBase}/integrations?status=error&reason=expired_state`,
        };
      }
    } catch {
      return {
        redirectUrl: `${frontendBase}/integrations?status=error&reason=invalid_state`,
      };
    }

    try {
      const tokens = await this.apiClient.exchangeCodeForTokens({
        code: params.code,
        codeVerifier: statePayload.codeVerifier,
        clientId: this.getClientId()!,
        clientSecret: this.getClientSecret()!,
        redirectUri: this.getRedirectUri()!,
      });

      const existing = await this.connectionsRepo.findByUserId(
        statePayload.userId
      );
      const refreshToken =
        tokens.refresh_token ||
        (existing
          ? this.tokenCrypto.decrypt(existing.encryptedRefreshToken)
          : null);

      if (!refreshToken) {
        return {
          redirectUrl: `${frontendBase}/integrations?status=error&reason=missing_refresh_token`,
        };
      }

      const timeZone =
        existing?.timeZone || statePayload.timeZone || 'America/Sao_Paulo';
      const calendarId =
        existing?.calendarId ||
        (await this.apiClient.createDedicatedCalendar(
          tokens.access_token,
          timeZone
        )).id;

      const googleEmail = await this.apiClient.fetchUserEmail(
        tokens.access_token
      );
      const tokenExpiresAt = tokens.expires_in
        ? new Date(Date.now() + tokens.expires_in * 1000)
        : null;

      await this.connectionsRepo.upsert({
        userId: statePayload.userId,
        googleEmail,
        encryptedAccessToken: this.tokenCrypto.encrypt(tokens.access_token),
        encryptedRefreshToken: this.tokenCrypto.encrypt(refreshToken),
        tokenExpiresAt,
        calendarId,
        timeZone,
      });

      return {
        redirectUrl: `${frontendBase}/integrations?status=connected`,
      };
    } catch (error) {
      this.logger.warn(
        `Falha ao concluir OAuth do Google Calendar para usuário ${statePayload.userId}: ${(error as Error).message}`
      );
      return {
        redirectUrl: `${frontendBase}/integrations?status=error&reason=oauth_exchange_failed`,
      };
    }
  }

  async updatePreferences(
    userId: string,
    dto: UpdateGoogleCalendarPreferencesDto
  ): Promise<GoogleCalendarStatusResponse> {
    const existing = await this.connectionsRepo.findByUserId(userId);
    if (!existing) {
      throw new BadRequestException(
        'Conecte sua conta do Google Calendar antes de alterar as preferências'
      );
    }

    const dedupedOffsets = dto.defaultOffsetsMinutes
      ? Array.from(new Set(dto.defaultOffsetsMinutes)).sort((a, b) => a - b)
      : undefined;

    await this.connectionsRepo.updatePreferences(userId, {
      ...(dto.timeZone !== undefined ? { timeZone: dto.timeZone } : {}),
      ...(dto.defaultReminderHour !== undefined
        ? { defaultReminderHour: dto.defaultReminderHour }
        : {}),
      ...(dedupedOffsets !== undefined
        ? { defaultOffsetsMinutes: dedupedOffsets }
        : {}),
      ...(dto.defaultMethod !== undefined
        ? { defaultMethod: dto.defaultMethod }
        : {}),
      ...(dto.autoEnableOnCreate !== undefined
        ? { autoEnableOnCreate: dto.autoEnableOnCreate }
        : {}),
    });

    return this.getStatus(userId);
  }

  async disconnect(
    userId: string,
    removeFutureEvents = false
  ): Promise<{ disconnected: true; removedEventsCount: number }> {
    const connection = await this.connectionsRepo.findByUserId(userId);
    if (!connection) {
      return { disconnected: true, removedEventsCount: 0 };
    }

    let removedEventsCount = 0;

    if (removeFutureEvents && this.isConfigured()) {
      try {
        const accessToken = await this.ensureValidAccessToken(connection);
        const todayStart = new Date();
        todayStart.setUTCHours(0, 0, 0, 0);
        const futureEvents =
          await this.reminderEventsRepo.findSyncedFutureEventsForUser(
            userId,
            todayStart
          );

        for (const event of futureEvents) {
          if (!event.googleEventId) continue;
          try {
            await this.apiClient.deleteEvent(
              accessToken,
              connection.calendarId,
              event.googleEventId
            );
            removedEventsCount += 1;
          } catch {
            // best-effort cleanup during disconnect
          }
        }
      } catch {
        // best-effort cleanup during disconnect
      }
    }

    if (this.tokenCrypto.isConfigured()) {
      try {
        const refreshToken = this.tokenCrypto.decrypt(
          connection.encryptedRefreshToken
        );
        await this.apiClient.revokeToken(refreshToken);
      } catch {
        // best-effort revocation
      }
    }

    await this.reminderEventsRepo.deleteByUserId(userId);
    await this.connectionsRepo.deleteByUserId(userId);

    return { disconnected: true, removedEventsCount };
  }

  async ensureValidAccessToken(
    connection: UserGoogleCalendarConnection
  ): Promise<string> {
    this.ensureConfiguredOrThrow();

    const now = Date.now();
    if (
      connection.tokenExpiresAt &&
      connection.tokenExpiresAt.getTime() - ACCESS_TOKEN_SAFETY_WINDOW_MS > now
    ) {
      return this.tokenCrypto.decrypt(connection.encryptedAccessToken);
    }

    const refreshToken = this.tokenCrypto.decrypt(
      connection.encryptedRefreshToken
    );

    try {
      const refreshed = await this.apiClient.refreshAccessToken({
        refreshToken,
        clientId: this.getClientId()!,
        clientSecret: this.getClientSecret()!,
      });

      const tokenExpiresAt = refreshed.expires_in
        ? new Date(Date.now() + refreshed.expires_in * 1000)
        : null;

      await this.connectionsRepo.updateTokens(connection.userId, {
        encryptedAccessToken: this.tokenCrypto.encrypt(refreshed.access_token),
        ...(refreshed.refresh_token
          ? {
              encryptedRefreshToken: this.tokenCrypto.encrypt(
                refreshed.refresh_token
              ),
            }
          : {}),
        tokenExpiresAt,
        status: GoogleCalendarConnectionStatus.ACTIVE,
        lastError: null,
      });

      return refreshed.access_token;
    } catch (error) {
      if (error instanceof GoogleCalendarApiError && error.isInvalidGrant) {
        await this.connectionsRepo.markStatus(
          connection.userId,
          GoogleCalendarConnectionStatus.REAUTH_REQUIRED,
          'Autorização do Google Calendar expirada ou revogada. Reconecte sua conta.'
        );
      }
      throw error;
    }
  }

  async recreateDedicatedCalendar(
    connection: UserGoogleCalendarConnection,
    accessToken: string
  ): Promise<string> {
    const created = await this.apiClient.createDedicatedCalendar(
      accessToken,
      connection.timeZone
    );
    await this.connectionsRepo.updateCalendarId(connection.userId, created.id);
    return created.id;
  }

  private ensureConfiguredOrThrow(): void {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Integração com Google Calendar não está configurada neste ambiente.'
      );
    }
  }

  private getClientId(): string | undefined {
    return (
      this.configService.get<string>('GOOGLE_OAUTH_CLIENT_ID')?.trim() ||
      undefined
    );
  }

  private getClientSecret(): string | undefined {
    return (
      this.configService.get<string>('GOOGLE_OAUTH_CLIENT_SECRET')?.trim() ||
      undefined
    );
  }

  private getRedirectUri(): string | undefined {
    return (
      this.configService
        .get<string>('GOOGLE_CALENDAR_OAUTH_REDIRECT_URI')
        ?.trim() || undefined
    );
  }

  private getFrontendBaseUrl(): string {
    const raw =
      this.configService.get<string>('FRONTEND_URL')?.trim() ||
      'http://localhost:5173';
    return raw.replace(/\/+$/, '');
  }
}
