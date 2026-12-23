import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import {
  BadGatewayException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  AccountStatus,
  CalendarAccountType,
  CalendarReminderMethod,
  CalendarSyncStatus,
  GoogleCalendarConnectionStatus,
} from '../../../infrastructure/database/prisma-client';
import { CalendarReminderSyncService } from './calendar-reminder-sync.service';
import {
  GoogleCalendarApiClient,
  GoogleCalendarApiError,
} from './google-calendar-api.client';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service';
import {
  CalendarReminderEventsRepository,
  GoogleCalendarConnectionsRepository,
} from '../../../infrastructure/database/repositories';

describe('CalendarReminderSyncService', () => {
  let connectionsRepo: Record<string, ReturnType<typeof vi.fn>>;
  let reminderEventsRepo: Record<string, ReturnType<typeof vi.fn>>;
  let oauthService: Record<string, ReturnType<typeof vi.fn>>;
  let apiClient: Record<string, ReturnType<typeof vi.fn>>;
  let service: CalendarReminderSyncService;

  const baseConnection = {
    id: 'conn-1',
    userId: 'user-1',
    googleEmail: 'user@gmail.com',
    encryptedAccessToken: 'enc-a',
    encryptedRefreshToken: 'enc-r',
    tokenExpiresAt: new Date(Date.now() + 600_000),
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
  };

  beforeEach(() => {
    const configService = {
      get: (key: string) =>
        key === 'FRONTEND_URL' ? 'http://localhost:5173' : undefined,
    } as unknown as ConfigService;

    connectionsRepo = {
      findByUserId: vi.fn().mockImplementation(async () => ({ ...baseConnection })),
      findByUserIds: vi
        .fn()
        .mockImplementation(async () => [{ ...baseConnection }]),
    };
    reminderEventsRepo = {
      create: vi.fn().mockImplementation(async data => ({
        id: `rem-${data.payableInstallmentId || data.receivableInstallmentId}`,
        ...data,
        googleEventId: null,
        lastError: null,
        lastSyncedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      })),
      updateSyncState: vi.fn().mockResolvedValue({}),
      findByPayableInstallmentIds: vi.fn().mockResolvedValue([]),
      findByUserAndPayableInstallments: vi.fn().mockResolvedValue([]),
      findByUserAndReceivableInstallments: vi.fn().mockResolvedValue([]),
      findByIdForUserAndOrg: vi.fn().mockResolvedValue(null),
    };
    oauthService = {
      ensureValidAccessToken: vi.fn().mockResolvedValue('access-token'),
      recreateDedicatedCalendar: vi.fn().mockResolvedValue('cal-recreated'),
    };
    apiClient = {
      insertEvent: vi.fn().mockResolvedValue({ id: 'google-evt-1' }),
      patchEvent: vi.fn().mockResolvedValue({ id: 'google-evt-1' }),
      deleteEvent: vi.fn().mockResolvedValue(undefined),
    };

    service = new CalendarReminderSyncService(
      configService,
      connectionsRepo as unknown as GoogleCalendarConnectionsRepository,
      reminderEventsRepo as unknown as CalendarReminderEventsRepository,
      oauthService as unknown as GoogleCalendarOAuthService,
      apiClient as unknown as GoogleCalendarApiClient
    );
  });

  it('cria eventos apenas para parcelas pendentes e ignora parcelas já pagas', async () => {
    const result = await service.scheduleForCreatedInstallments({
      userId: 'user-1',
      account: {
        organizationId: 'org-1',
        organizationName: 'Empresa Alpha',
        accountId: 'pay-1',
        accountType: CalendarAccountType.PAYABLE,
        counterpartyName: 'Fornecedor X',
      },
      installments: [
        {
          id: 'inst-1',
          installmentNumber: 1,
          totalInstallments: 2,
          amount: 500,
          settledAmount: 500,
          dueDate: new Date('2026-12-25T00:00:00.000Z'),
          status: AccountStatus.PAID,
        },
        {
          id: 'inst-2',
          installmentNumber: 2,
          totalInstallments: 2,
          amount: 500,
          settledAmount: 0,
          dueDate: new Date('2027-01-25T00:00:00.000Z'),
          status: AccountStatus.PENDING,
        },
      ],
      reminderInput: { enabled: true, offsetsMinutes: [1440] },
    });

    expect(result).toEqual({
      requested: 1,
      synced: 1,
      failed: 0,
      reauthRequired: false,
    });
    expect(apiClient.insertEvent).toHaveBeenCalledTimes(1);
    const payload = apiClient.insertEvent.mock.calls[0][2];
    expect(payload.summary).toContain('[Empresa Alpha] Pagar: Fornecedor X (2/2)');
    expect(payload.start).toEqual({
      dateTime: '2027-01-25T09:00:00',
      timeZone: 'America/Sao_Paulo',
    });
    expect(payload.reminders).toEqual({
      useDefault: false,
      overrides: [{ method: 'popup', minutes: 1440 }],
    });
  });

  it('formata parcela quitada com prefixo [PAGO] e remove todos os alarmes', () => {
    const payload = service.buildEventPayload(
      {
        id: 'rem-1',
        organizationId: 'org-1',
        userId: 'user-1',
        accountType: CalendarAccountType.PAYABLE,
        payableInstallmentId: 'inst-1',
        receivableInstallmentId: null,
        googleEventId: 'evt-1',
        reminderHour: '09:00',
        offsetsMinutes: [1440, 60],
        method: CalendarReminderMethod.POPUP,
        syncStatus: CalendarSyncStatus.SYNCED,
        lastError: null,
        lastSyncedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        organizationId: 'org-1',
        organizationName: 'Empresa Alpha',
        accountId: 'pay-1',
        accountType: CalendarAccountType.PAYABLE,
        counterpartyName: 'Aluguel',
      },
      {
        id: 'inst-1',
        installmentNumber: 1,
        totalInstallments: 1,
        amount: 2500,
        settledAmount: 2500,
        dueDate: new Date('2026-12-28T00:00:00.000Z'),
        status: AccountStatus.PAID,
      },
      'America/Sao_Paulo'
    );

    expect(payload.summary.startsWith('[PAGO] ')).toBe(true);
    expect(payload.reminders).toEqual({ useDefault: false, overrides: [] });
  });

  it('recria agenda dedicada automaticamente quando Google retorna 404 na inserção', async () => {
    apiClient.insertEvent
      .mockRejectedValueOnce(new GoogleCalendarApiError('Not Found', 404))
      .mockResolvedValueOnce({ id: 'google-evt-new' });

    const result = await service.scheduleForCreatedInstallments({
      userId: 'user-1',
      account: {
        organizationId: 'org-1',
        organizationName: 'Empresa Alpha',
        accountId: 'pay-1',
        accountType: CalendarAccountType.PAYABLE,
        counterpartyName: 'Energia',
      },
      installments: [
        {
          id: 'inst-1',
          installmentNumber: 1,
          totalInstallments: 1,
          amount: 120,
          settledAmount: 0,
          dueDate: new Date('2026-12-28T00:00:00.000Z'),
          status: AccountStatus.PENDING,
        },
      ],
      reminderInput: { enabled: true },
    });

    expect(result?.synced).toBe(1);
    expect(oauthService.recreateDedicatedCalendar).toHaveBeenCalledTimes(1);
    expect(apiClient.insertEvent).toHaveBeenLastCalledWith(
      'access-token',
      'cal-recreated',
      expect.any(Object)
    );
  });

  it('marca vínculo como FAILED sem lançar exceção quando Google falha', async () => {
    apiClient.insertEvent.mockRejectedValue(
      new GoogleCalendarApiError('Rate Limit Exceeded', 429)
    );

    const result = await service.scheduleForCreatedInstallments({
      userId: 'user-1',
      account: {
        organizationId: 'org-1',
        organizationName: 'Empresa Alpha',
        accountId: 'pay-1',
        accountType: CalendarAccountType.PAYABLE,
        counterpartyName: 'Internet',
      },
      installments: [
        {
          id: 'inst-1',
          installmentNumber: 1,
          totalInstallments: 1,
          amount: 99.9,
          settledAmount: 0,
          dueDate: new Date('2026-12-28T00:00:00.000Z'),
          status: AccountStatus.PENDING,
        },
      ],
      reminderInput: { enabled: true },
    });

    expect(result).toEqual({
      requested: 1,
      synced: 0,
      failed: 1,
      reauthRequired: false,
    });
    expect(reminderEventsRepo.updateSyncState).toHaveBeenCalledWith(
      'rem-inst-1',
      expect.objectContaining({ syncStatus: CalendarSyncStatus.FAILED })
    );
  });

  it('rejeita retry de lembrete de outra organização ou outro usuário com 404', async () => {
    reminderEventsRepo.findByIdForUserAndOrg.mockResolvedValue(null);

    await expect(
      service.retryReminder('rem-outro', 'user-1', 'org-1')
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('preflightForCreation rejeita com 422 quando conexão está ausente ou requer reconexão', async () => {
    connectionsRepo.findByUserId.mockResolvedValueOnce(null);

    await expect(
      service.preflightForCreation('user-1')
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('scheduleForCreatedInstallmentsStrict limpa eventos parciais no Google e lança 502 quando qualquer parcela falha', async () => {
    apiClient.insertEvent
      .mockResolvedValueOnce({ id: 'google-evt-partial-1' })
      .mockRejectedValueOnce(new GoogleCalendarApiError('Server Error', 500));

    reminderEventsRepo.findByUserAndPayableInstallments.mockResolvedValue([
      {
        id: 'rem-inst-1',
        userId: 'user-1',
        googleEventId: 'google-evt-partial-1',
      },
      {
        id: 'rem-inst-2',
        userId: 'user-1',
        googleEventId: null,
      },
    ]);

    await expect(
      service.scheduleForCreatedInstallmentsStrict({
        userId: 'user-1',
        account: {
          organizationId: 'org-1',
          organizationName: 'Empresa Alpha',
          accountId: 'pay-1',
          accountType: CalendarAccountType.PAYABLE,
          counterpartyName: 'Fornecedor Y',
        },
        installments: [
          {
            id: 'inst-1',
            installmentNumber: 1,
            totalInstallments: 2,
            amount: 200,
            settledAmount: 0,
            dueDate: new Date('2026-12-28T00:00:00.000Z'),
            status: AccountStatus.PENDING,
          },
          {
            id: 'inst-2',
            installmentNumber: 2,
            totalInstallments: 2,
            amount: 200,
            settledAmount: 0,
            dueDate: new Date('2027-01-28T00:00:00.000Z'),
            status: AccountStatus.PENDING,
          },
        ],
        reminderInput: { enabled: true, offsetsMinutes: [60] },
      })
    ).rejects.toBeInstanceOf(BadGatewayException);

    expect(apiClient.deleteEvent).toHaveBeenCalledWith(
      'access-token',
      'cal-1',
      'google-evt-partial-1'
    );
  });
});
