import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
  UnprocessableEntityException,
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
  RecurrenceCalendarSubscriptionsRepository,
} from '../../../infrastructure/database/repositories';
import {
  DEDICATED_CALENDAR_SUMMARY,
  GoogleCalendarApiClient,
  GoogleCalendarApiError,
} from './google-calendar-api.client';
import { TokenCryptoService } from './token-crypto.service';
import { stripTrailingSlashes } from './google-calendar-url.util';
import {
  GoogleCalendarDisconnectResponse,
  GoogleCalendarStatusResponse,
  MAX_GOOGLE_CALENDAR_NAME_LENGTH,
  UpdateGoogleCalendarPreferencesDto,
} from './dto/google-calendar.dto';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_CALENDAR_SCOPE =
  'https://www.googleapis.com/auth/calendar.app.created openid email';
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const ACCESS_TOKEN_SAFETY_WINDOW_MS = 60 * 1000;
const REAUTH_REQUIRED_MESSAGE =
  'Autorização do Google Calendar expirada ou revogada. Reconecte sua conta.';
const TRANSIENT_ERROR_MESSAGE =
  'Não foi possível validar a conexão com o Google Calendar no momento. Tente novamente em instantes.';

interface OAuthStatePayload {
  userId: string;
  codeVerifier: string;
  timeZone: string;
  calendarName?: string;
  nonce: string;
  exp: number;
}

export interface ValidateConnectionResult {
  outcome: 'DISCONNECTED' | 'HEALTHY' | 'RECOVERED' | 'REAUTH_REQUIRED' | 'TRANSIENT_ERROR';
  connection: UserGoogleCalendarConnection | null;
  accessToken: string | null;
  tokenRecovered: boolean;
  calendarRecreated: boolean;
  calendarNameSynced: boolean;
  message: string | null;
}

@Injectable()
export class GoogleCalendarOAuthService {
  private readonly logger = new Logger(GoogleCalendarOAuthService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly tokenCrypto: TokenCryptoService,
    private readonly apiClient: GoogleCalendarApiClient,
    private readonly connectionsRepo: GoogleCalendarConnectionsRepository,
    private readonly reminderEventsRepo: CalendarReminderEventsRepository,
    @Optional()
    private readonly recurrenceSubscriptionsRepo?: RecurrenceCalendarSubscriptionsRepository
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
        calendarColor: null,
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
      calendarName: connection.calendarName || DEDICATED_CALENDAR_SUMMARY,
      calendarColor: connection.calendarColor ?? null,
      timeZone: connection.timeZone,
      defaultReminderHour: connection.defaultReminderHour,
      defaultOffsetsMinutes: connection.defaultOffsetsMinutes,
      defaultMethod: connection.defaultMethod,
      autoEnableOnCreate: connection.autoEnableOnCreate,
      lastError: connection.lastError,
    };
  }

  createConnectUrl(
    userId: string,
    timeZone = 'America/Sao_Paulo',
    calendarName?: string
  ): { url: string } {
    this.ensureConfiguredOrThrow();

    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    const normalizedCalendarName = calendarName
      ? this.normalizeCalendarName(calendarName)
      : undefined;

    const state = this.tokenCrypto.signState({
      userId,
      codeVerifier,
      timeZone,
      ...(normalizedCalendarName ? { calendarName: normalizedCalendarName } : {}),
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
      const calendarName = this.normalizeCalendarName(
        statePayload.calendarName || existing?.calendarName
      );
      const calendarId =
        existing?.calendarId ||
        (
          await this.apiClient.createDedicatedCalendar(
            tokens.access_token,
            timeZone,
            calendarName
          )
        ).id;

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
        calendarName,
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

    let normalizedCalendarName: string | undefined;
    if (dto.calendarName !== undefined) {
      normalizedCalendarName = this.normalizeCalendarName(dto.calendarName);
      if (normalizedCalendarName !== existing.calendarName) {
        await this.renameRemoteCalendar(existing, normalizedCalendarName);
      }
    }

    await this.connectionsRepo.updatePreferences(userId, {
      ...(normalizedCalendarName !== undefined
        ? { calendarName: normalizedCalendarName }
        : {}),
      ...(dto.calendarColor !== undefined
        ? { calendarColor: dto.calendarColor }
        : {}),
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
    _removeFutureEvents = false
  ): Promise<GoogleCalendarDisconnectResponse> {
    const connection = await this.connectionsRepo.findByUserId(userId);
    if (!connection) {
      return {
        disconnected: true,
        calendarDeleted: true,
        removedEventsCount: 0,
      };
    }

    let calendarDeleted = false;
    let removedEventsCount = 0;

    if (this.isConfigured()) {
      try {
        const accessToken = await this.ensureValidAccessToken(connection);
        try {
          await this.apiClient.deleteCalendar(
            accessToken,
            connection.calendarId
          );
          calendarDeleted = true;
        } catch (error) {
          if (error instanceof GoogleCalendarApiError && error.isNotFound) {
            calendarDeleted = true;
          } else if (
            !(error instanceof GoogleCalendarApiError && error.isInvalidGrant)
          ) {
            this.logger.warn(
              `Falha ao excluir agenda ${connection.calendarId} no Google Calendar: ${(error as Error).message}`
            );
            removedEventsCount = await this.deleteFutureEventsBestEffort(
              userId,
              connection,
              accessToken
            );
          }
        }
      } catch (error) {
        this.logger.warn(
          `Não foi possível obter token válido para excluir agenda ao desconectar usuário ${userId}: ${(error as Error).message}`
        );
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

    await this.recurrenceSubscriptionsRepo?.deleteByUserId(userId);
    await this.reminderEventsRepo.deleteByUserId(userId);
    await this.connectionsRepo.deleteByUserId(userId);

    return { disconnected: true, calendarDeleted, removedEventsCount };
  }

  async validateConnection(userId: string): Promise<ValidateConnectionResult> {
    const connection = await this.connectionsRepo.findByUserId(userId);
    if (!connection) {
      return {
        outcome: 'DISCONNECTED',
        connection: null,
        accessToken: null,
        tokenRecovered: false,
        calendarRecreated: false,
        calendarNameSynced: false,
        message: null,
      };
    }

    if (!this.isConfigured()) {
      return {
        outcome: 'TRANSIENT_ERROR',
        connection,
        accessToken: null,
        tokenRecovered: false,
        calendarRecreated: false,
        calendarNameSynced: false,
        message: 'Integração com Google Calendar não está configurada neste ambiente.',
      };
    }

    const wasReauthRequired =
      connection.status === GoogleCalendarConnectionStatus.REAUTH_REQUIRED;

    let accessToken: string;
    try {
      accessToken = await this.ensureValidAccessToken(connection);
    } catch (error) {
      if (error instanceof GoogleCalendarApiError && error.isInvalidGrant) {
        return {
          outcome: 'REAUTH_REQUIRED',
          connection: {
            ...connection,
            status: GoogleCalendarConnectionStatus.REAUTH_REQUIRED,
            lastError: REAUTH_REQUIRED_MESSAGE,
          },
          accessToken: null,
          tokenRecovered: false,
          calendarRecreated: false,
          calendarNameSynced: false,
          message: REAUTH_REQUIRED_MESSAGE,
        };
      }
      return {
        outcome: 'TRANSIENT_ERROR',
        connection,
        accessToken: null,
        tokenRecovered: false,
        calendarRecreated: false,
        calendarNameSynced: false,
        message: TRANSIENT_ERROR_MESSAGE,
      };
    }

    let remoteCalendar: { id: string; summary?: string; timeZone?: string } | null =
      null;
    let calendarRecreated = false;
    let tokenRecovered = wasReauthRequired;
    let calendarNameSynced = false;

    try {
      remoteCalendar = await this.fetchCalendarWithForcedRetry(
        connection,
        accessToken
      );
      accessToken = remoteCalendar.accessToken;
      if (remoteCalendar.tokenRefreshed && wasReauthRequired) {
        tokenRecovered = true;
      }
    } catch (error) {
      if (error instanceof GoogleCalendarApiError && error.isInvalidGrant) {
        await this.connectionsRepo.markStatus(
          connection.userId,
          GoogleCalendarConnectionStatus.REAUTH_REQUIRED,
          REAUTH_REQUIRED_MESSAGE
        );
        return {
          outcome: 'REAUTH_REQUIRED',
          connection: {
            ...connection,
            status: GoogleCalendarConnectionStatus.REAUTH_REQUIRED,
            lastError: REAUTH_REQUIRED_MESSAGE,
          },
          accessToken: null,
          tokenRecovered: false,
          calendarRecreated: false,
          calendarNameSynced: false,
          message: REAUTH_REQUIRED_MESSAGE,
        };
      }

      if (error instanceof GoogleCalendarApiError && error.isNotFound) {
        try {
          const newCalendarId = await this.recreateDedicatedCalendar(
            connection,
            accessToken
          );
          connection.calendarId = newCalendarId;
          calendarRecreated = true;
        } catch (recreateError) {
          if (
            recreateError instanceof GoogleCalendarApiError &&
            recreateError.isInvalidGrant
          ) {
            await this.connectionsRepo.markStatus(
              connection.userId,
              GoogleCalendarConnectionStatus.REAUTH_REQUIRED,
              REAUTH_REQUIRED_MESSAGE
            );
            return {
              outcome: 'REAUTH_REQUIRED',
              connection: {
                ...connection,
                status: GoogleCalendarConnectionStatus.REAUTH_REQUIRED,
                lastError: REAUTH_REQUIRED_MESSAGE,
              },
              accessToken: null,
              tokenRecovered: false,
              calendarRecreated: false,
              calendarNameSynced: false,
              message: REAUTH_REQUIRED_MESSAGE,
            };
          }
          return {
            outcome: 'TRANSIENT_ERROR',
            connection,
            accessToken: null,
            tokenRecovered: false,
            calendarRecreated: false,
            calendarNameSynced: false,
            message: TRANSIENT_ERROR_MESSAGE,
          };
        }
      } else {
        return {
          outcome: 'TRANSIENT_ERROR',
          connection,
          accessToken: null,
          tokenRecovered: false,
          calendarRecreated: false,
          calendarNameSynced: false,
          message: TRANSIENT_ERROR_MESSAGE,
        };
      }
    }

    if (
      connection.status !== GoogleCalendarConnectionStatus.ACTIVE ||
      connection.lastError !== null
    ) {
      await this.connectionsRepo.markStatus(
        connection.userId,
        GoogleCalendarConnectionStatus.ACTIVE,
        null
      );
      connection.status = GoogleCalendarConnectionStatus.ACTIVE;
      connection.lastError = null;
      if (wasReauthRequired) {
        tokenRecovered = true;
      }
    }

    if (!calendarRecreated && remoteCalendar?.summary) {
      const normalizedRemoteSummary = this.normalizeCalendarName(
        remoteCalendar.summary
      );
      if (normalizedRemoteSummary !== connection.calendarName) {
        await this.connectionsRepo.updateCalendarName(
          connection.userId,
          normalizedRemoteSummary
        );
        connection.calendarName = normalizedRemoteSummary;
        calendarNameSynced = true;
      }
    }

    const recovered = tokenRecovered || calendarRecreated || calendarNameSynced;
    return {
      outcome: recovered ? 'RECOVERED' : 'HEALTHY',
      connection,
      accessToken,
      tokenRecovered,
      calendarRecreated,
      calendarNameSynced,
      message: null,
    };
  }

  async ensureValidAccessToken(
    connection: UserGoogleCalendarConnection,
    options: { forceRefresh?: boolean } = {}
  ): Promise<string> {
    this.ensureConfiguredOrThrow();

    const now = Date.now();
    if (
      !options.forceRefresh &&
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
          REAUTH_REQUIRED_MESSAGE
        );
      }
      throw error;
    }
  }

  async recreateDedicatedCalendar(
    connection: UserGoogleCalendarConnection,
    accessToken: string,
    summaryOverride?: string
  ): Promise<string> {
    const summary = this.normalizeCalendarName(
      summaryOverride || connection.calendarName
    );
    const created = await this.apiClient.createDedicatedCalendar(
      accessToken,
      connection.timeZone,
      summary
    );
    await this.connectionsRepo.updateCalendarId(connection.userId, created.id);
    if (summaryOverride && summary !== connection.calendarName) {
      await this.connectionsRepo.updateCalendarName(connection.userId, summary);
      connection.calendarName = summary;
    }
    return created.id;
  }

  private normalizeCalendarName(raw?: string | null): string {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) {
      return DEDICATED_CALENDAR_SUMMARY;
    }
    return trimmed.slice(0, MAX_GOOGLE_CALENDAR_NAME_LENGTH);
  }

  private async renameRemoteCalendar(
    connection: UserGoogleCalendarConnection,
    calendarName: string
  ): Promise<void> {
    try {
      const accessToken = await this.ensureValidAccessToken(connection);
      try {
        await this.apiClient.updateCalendar(accessToken, connection.calendarId, {
          summary: calendarName,
        });
      } catch (error) {
        if (error instanceof GoogleCalendarApiError && error.isNotFound) {
          await this.recreateDedicatedCalendar(
            connection,
            accessToken,
            calendarName
          );
          return;
        }
        throw error;
      }
    } catch (error) {
      if (error instanceof GoogleCalendarApiError && error.isInvalidGrant) {
        await this.connectionsRepo.markStatus(
          connection.userId,
          GoogleCalendarConnectionStatus.REAUTH_REQUIRED,
          REAUTH_REQUIRED_MESSAGE
        );
        throw new UnprocessableEntityException(REAUTH_REQUIRED_MESSAGE);
      }
      throw new BadGatewayException(
        'Não foi possível renomear a agenda no Google Calendar no momento. Tente novamente.'
      );
    }
  }

  private async fetchCalendarWithForcedRetry(
    connection: UserGoogleCalendarConnection,
    initialAccessToken: string
  ): Promise<{
    id: string;
    summary?: string;
    timeZone?: string;
    accessToken: string;
    tokenRefreshed: boolean;
  }> {
    try {
      const calendar = await this.apiClient.getCalendar(
        initialAccessToken,
        connection.calendarId
      );
      return { ...calendar, accessToken: initialAccessToken, tokenRefreshed: false };
    } catch (error) {
      if (error instanceof GoogleCalendarApiError && error.statusCode === 401) {
        const refreshedToken = await this.ensureValidAccessToken(connection, {
          forceRefresh: true,
        });
        const calendar = await this.apiClient.getCalendar(
          refreshedToken,
          connection.calendarId
        );
        return { ...calendar, accessToken: refreshedToken, tokenRefreshed: true };
      }
      throw error;
    }
  }

  private async deleteFutureEventsBestEffort(
    userId: string,
    connection: UserGoogleCalendarConnection,
    accessToken: string
  ): Promise<number> {
    let removedEventsCount = 0;
    try {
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
    return removedEventsCount;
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
    return stripTrailingSlashes(raw);
  }
}
