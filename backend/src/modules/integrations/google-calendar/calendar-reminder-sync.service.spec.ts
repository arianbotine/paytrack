import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ConfigService } from '@nestjs/config';
import {
  BadGatewayException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  AccountStatus,
  CalendarAccountType,
  CalendarReminderMethod,
  CalendarSyncStatus,
  GoogleCalendarConnectionStatus,
  RecurrenceAccountType,
  RecurrenceStatus,
} from '../../../infrastructure/database/prisma-client';
import { CalendarReminderSyncService } from './calendar-reminder-sync.service';
import {
  GoogleCalendarApiClient,
  GoogleCalendarApiError,
} from './google-calendar-api.client';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service';
import {
  AccountRecurrencesRepository,
  CalendarReminderEventsRepository,
  GoogleCalendarConnectionsRepository,
  OrganizationsRepository,
  PayablesRepository,
  ReceivablesRepository,
  RecurrenceCalendarSubscriptionsRepository,
} from '../../../infrastructure/database/repositories';

describe('CalendarReminderSyncService', () => {
  let connectionsRepo: Record<string, ReturnType<typeof vi.fn>>;
  let reminderEventsRepo: Record<string, ReturnType<typeof vi.fn>>;
  let oauthService: Record<string, ReturnType<typeof vi.fn>>;
  let apiClient: Record<string, ReturnType<typeof vi.fn>>;
  let payablesRepo: Record<string, ReturnType<typeof vi.fn>>;
  let receivablesRepo: Record<string, ReturnType<typeof vi.fn>>;
  let organizationsRepo: Record<string, ReturnType<typeof vi.fn>>;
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
      findFutureOpenEventsForUserByAccountId: vi.fn().mockResolvedValue([]),
      findLatestTemplatesForPayableAllUsers: vi.fn().mockResolvedValue([]),
      findLatestTemplatesForReceivableAllUsers: vi.fn().mockResolvedValue([]),
      findByIdForUserAndOrg: vi.fn().mockResolvedValue(null),
      findAllWithContextByUserId: vi.fn().mockResolvedValue([]),
      deleteByIds: vi.fn().mockResolvedValue(undefined),
    };
    oauthService = {
      ensureValidAccessToken: vi.fn().mockResolvedValue('access-token'),
      recreateDedicatedCalendar: vi.fn().mockResolvedValue('cal-recreated'),
      validateConnection: vi.fn(),
      getStatus: vi.fn().mockResolvedValue({
        configured: true,
        connected: true,
        status: GoogleCalendarConnectionStatus.ACTIVE,
        googleEmail: 'user@gmail.com',
        calendarName: 'PayTrack — Vencimentos',
        timeZone: 'America/Sao_Paulo',
        defaultReminderHour: '09:00',
        defaultOffsetsMinutes: [1440],
        defaultMethod: CalendarReminderMethod.POPUP,
        autoEnableOnCreate: false,
        lastError: null,
      }),
    };
    apiClient = {
      insertEvent: vi.fn().mockResolvedValue({ id: 'google-evt-1' }),
      patchEvent: vi.fn().mockResolvedValue({ id: 'google-evt-1' }),
      deleteEvent: vi.fn().mockResolvedValue(undefined),
      listCalendarEventIds: vi.fn().mockResolvedValue(new Set<string>()),
    };
    payablesRepo = {
      findByIdWithCompleteDetails: vi.fn().mockResolvedValue(null),
    };
    receivablesRepo = {
      findByIdForDetail: vi.fn().mockResolvedValue(null),
    };
    organizationsRepo = {
      findById: vi.fn().mockResolvedValue({ id: 'org-1', name: 'Empresa Alpha' }),
    };

    service = new CalendarReminderSyncService(
      configService,
      connectionsRepo as unknown as GoogleCalendarConnectionsRepository,
      reminderEventsRepo as unknown as CalendarReminderEventsRepository,
      oauthService as unknown as GoogleCalendarOAuthService,
      apiClient as unknown as GoogleCalendarApiClient,
      payablesRepo as unknown as PayablesRepository,
      receivablesRepo as unknown as ReceivablesRepository,
      organizationsRepo as unknown as OrganizationsRepository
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

  describe('scheduleForExistingAccount', () => {
    const todayUtc = () => {
      const now = new Date();
      return new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
      );
    };
    const addDaysUtc = (base: Date, days: number) =>
      new Date(base.getTime() + days * 86_400_000);

    it('agenda apenas parcelas não vencidas (incluindo hoje) e sem vínculo prévio', async () => {
      const today = todayUtc();
      payablesRepo.findByIdWithCompleteDetails.mockResolvedValue({
        id: 'pay-1',
        organizationId: 'org-1',
        vendor: { id: 'v-1', name: 'Fornecedor Alpha' },
        category: { id: 'c-1', name: 'Serviços' },
        notes: null,
        installments: [
          {
            id: 'inst-paid',
            installmentNumber: 1,
            totalInstallments: 5,
            amount: 100,
            paidAmount: 100,
            dueDate: addDaysUtc(today, 10),
            status: AccountStatus.PAID,
            notes: null,
          },
          {
            id: 'inst-overdue',
            installmentNumber: 2,
            totalInstallments: 5,
            amount: 100,
            paidAmount: 0,
            dueDate: addDaysUtc(today, -2),
            status: AccountStatus.PENDING,
            notes: null,
          },
          {
            id: 'inst-linked',
            installmentNumber: 3,
            totalInstallments: 5,
            amount: 100,
            paidAmount: 0,
            dueDate: addDaysUtc(today, 5),
            status: AccountStatus.PENDING,
            notes: null,
          },
          {
            id: 'inst-today',
            installmentNumber: 4,
            totalInstallments: 5,
            amount: 100,
            paidAmount: 0,
            dueDate: today,
            status: AccountStatus.PENDING,
            notes: null,
          },
          {
            id: 'inst-future',
            installmentNumber: 5,
            totalInstallments: 5,
            amount: 100,
            paidAmount: 25,
            dueDate: addDaysUtc(today, 30),
            status: AccountStatus.PARTIAL,
            notes: null,
          },
        ],
      });

      reminderEventsRepo.findByUserAndPayableInstallments.mockResolvedValue([
        { id: 'rem-existing', payableInstallmentId: 'inst-linked' },
      ]);

      const result = await service.scheduleForExistingAccount({
        userId: 'user-1',
        organizationId: 'org-1',
        accountType: CalendarAccountType.PAYABLE,
        accountId: 'pay-1',
        reminderInput: {
          reminderHour: '10:30',
          offsetsMinutes: [1440],
          method: CalendarReminderMethod.POPUP,
        },
      });

      expect(result).toEqual({
        requested: 2,
        synced: 2,
        failed: 0,
        reauthRequired: false,
        skippedPaid: 1,
        skippedOverdue: 1,
        alreadyLinked: 1,
      });
      expect(apiClient.insertEvent).toHaveBeenCalledTimes(2);
    });

    it('rejeita com 404 quando a conta não pertence à organização ativa', async () => {
      payablesRepo.findByIdWithCompleteDetails.mockResolvedValue(null);

      await expect(
        service.scheduleForExistingAccount({
          userId: 'user-1',
          organizationId: 'org-1',
          accountType: CalendarAccountType.PAYABLE,
          accountId: 'pay-outra-org',
        })
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('rejeita com 422 quando a conexão requer reconexão', async () => {
      connectionsRepo.findByUserId.mockResolvedValueOnce({
        ...baseConnection,
        status: GoogleCalendarConnectionStatus.REAUTH_REQUIRED,
      });

      await expect(
        service.scheduleForExistingAccount({
          userId: 'user-1',
          organizationId: 'org-1',
          accountType: CalendarAccountType.PAYABLE,
          accountId: 'pay-1',
        })
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('não cria eventos quando todas as parcelas estão pagas ou vencidas', async () => {
      const today = todayUtc();
      payablesRepo.findByIdWithCompleteDetails.mockResolvedValue({
        id: 'pay-old',
        organizationId: 'org-1',
        vendor: { id: 'v-1', name: 'Fornecedor Antigo' },
        category: null,
        notes: null,
        installments: [
          {
            id: 'inst-1',
            installmentNumber: 1,
            totalInstallments: 2,
            amount: 50,
            paidAmount: 50,
            dueDate: addDaysUtc(today, -10),
            status: AccountStatus.PAID,
            notes: null,
          },
          {
            id: 'inst-2',
            installmentNumber: 2,
            totalInstallments: 2,
            amount: 50,
            paidAmount: 0,
            dueDate: addDaysUtc(today, -1),
            status: AccountStatus.PENDING,
            notes: null,
          },
        ],
      });

      const result = await service.scheduleForExistingAccount({
        userId: 'user-1',
        organizationId: 'org-1',
        accountType: CalendarAccountType.PAYABLE,
        accountId: 'pay-old',
      });

      expect(result).toEqual({
        requested: 0,
        synced: 0,
        failed: 0,
        reauthRequired: false,
        skippedPaid: 1,
        skippedOverdue: 1,
        alreadyLinked: 0,
      });
      expect(apiClient.insertEvent).not.toHaveBeenCalled();
    });
  });

  describe('scheduleForExistingAccountsBatch', () => {
    const futureDate = new Date(Date.now() + 7 * 86_400_000);
    const pastDate = new Date(Date.now() - 7 * 86_400_000);

    it('processa lote de forma resiliente preservando sucessos e detalhando falhas por conta', async () => {
      payablesRepo.findByIdWithCompleteDetails.mockImplementation(
        async (id: string) => {
          if (id === 'pay-ok') {
            return {
              id: 'pay-ok',
              vendor: { id: 'v-1', name: 'Fornecedor OK' },
              category: null,
              notes: null,
              installments: [
                {
                  id: 'inst-ok',
                  installmentNumber: 1,
                  totalInstallments: 1,
                  amount: 100,
                  paidAmount: 0,
                  dueDate: futureDate,
                  status: AccountStatus.PENDING,
                  notes: null,
                },
              ],
            };
          }
          if (id === 'pay-fail') {
            return {
              id: 'pay-fail',
              vendor: { id: 'v-2', name: 'Fornecedor Falha' },
              category: null,
              notes: null,
              installments: [
                {
                  id: 'inst-fail',
                  installmentNumber: 1,
                  totalInstallments: 1,
                  amount: 200,
                  paidAmount: 0,
                  dueDate: futureDate,
                  status: AccountStatus.PENDING,
                  notes: null,
                },
              ],
            };
          }
          if (id === 'pay-skip') {
            return {
              id: 'pay-skip',
              vendor: { id: 'v-3', name: 'Fornecedor Vencido' },
              category: null,
              notes: null,
              installments: [
                {
                  id: 'inst-skip',
                  installmentNumber: 1,
                  totalInstallments: 1,
                  amount: 50,
                  paidAmount: 0,
                  dueDate: pastDate,
                  status: AccountStatus.PENDING,
                  notes: null,
                },
              ],
            };
          }
          return null;
        }
      );

      apiClient.insertEvent
        .mockResolvedValueOnce({ id: 'evt-ok' })
        .mockRejectedValueOnce(new GoogleCalendarApiError('Server Error', 500));

      const batch = await service.scheduleForExistingAccountsBatch({
        userId: 'user-1',
        organizationId: 'org-1',
        accountType: CalendarAccountType.PAYABLE,
        accountIds: ['pay-ok', 'pay-fail', 'pay-missing', 'pay-skip', 'pay-ok'],
      });

      expect(batch.totalAccounts).toBe(4);
      expect(batch.syncedAccounts).toBe(1);
      expect(batch.failedAccounts).toBe(2);
      expect(batch.skippedAccounts).toBe(1);
      expect(batch.reauthRequired).toBe(false);
      expect(batch.results.map(r => [r.accountId, r.status])).toEqual([
        ['pay-ok', 'SYNCED'],
        ['pay-fail', 'FAILED'],
        ['pay-missing', 'FAILED'],
        ['pay-skip', 'SKIPPED'],
      ]);
      expect(batch.results[2].error).toContain('não encontrada');
    });
  });

  describe('scheduleForAppendedInstallments', () => {
    it('propaga novas parcelas não vencidas para todos os seguidores ativos da conta', async () => {
      const futureDate = new Date(Date.now() + 14 * 86_400_000);
      const pastDate = new Date(Date.now() - 2 * 86_400_000);

      connectionsRepo.findByUserId.mockImplementation(async (uid: string) => ({
        ...baseConnection,
        userId: uid,
        calendarId: `cal-${uid}`,
      }));
      reminderEventsRepo.findLatestTemplatesForPayableAllUsers.mockResolvedValue([
        {
          userId: 'user-creator',
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: CalendarReminderMethod.POPUP,
        },
        {
          userId: 'user-follower',
          reminderHour: '11:00',
          offsetsMinutes: [60],
          method: CalendarReminderMethod.EMAIL,
        },
      ]);

      await service.scheduleForAppendedInstallments({
        account: {
          organizationId: 'org-1',
          organizationName: 'Empresa Alpha',
          accountId: 'pay-1',
          accountType: CalendarAccountType.PAYABLE,
          counterpartyName: 'Fornecedor X',
        },
        installments: [
          {
            id: 'inst-past',
            installmentNumber: 2,
            totalInstallments: 3,
            amount: 100,
            settledAmount: 0,
            dueDate: pastDate,
            status: AccountStatus.PENDING,
          },
          {
            id: 'inst-future',
            installmentNumber: 3,
            totalInstallments: 3,
            amount: 100,
            settledAmount: 0,
            dueDate: futureDate,
            status: AccountStatus.PENDING,
          },
        ],
      });

      expect(apiClient.insertEvent).toHaveBeenCalledTimes(2);
      expect(apiClient.insertEvent).toHaveBeenCalledWith(
        'access-token',
        'cal-user-creator',
        expect.objectContaining({
          start: expect.objectContaining({ dateTime: expect.stringContaining('T09:00:00') }),
        })
      );
      expect(apiClient.insertEvent).toHaveBeenCalledWith(
        'access-token',
        'cal-user-follower',
        expect.objectContaining({
          start: expect.objectContaining({ dateTime: expect.stringContaining('T11:00:00') }),
        })
      );
    });
  });

  describe('validateAndReconcileConnection', () => {
    it('recria eventos em aberto removidos no Google, reenvia falhas e limpa vínculos órfãos quitados', async () => {
      const dueDate = new Date('2026-12-30T00:00:00.000Z');
      oauthService.validateConnection.mockResolvedValue({
        outcome: 'HEALTHY',
        connection: { ...baseConnection, calendarName: 'PayTrack — Vencimentos' },
        accessToken: 'access-token',
        tokenRecovered: false,
        calendarRecreated: false,
        calendarNameSynced: false,
        message: null,
      });

      apiClient.listCalendarEventIds.mockResolvedValue(new Set(['evt-ok']));

      reminderEventsRepo.findAllWithContextByUserId.mockResolvedValue([
        {
          id: 'rem-open-deleted',
          organizationId: 'org-1',
          userId: 'user-1',
          accountType: CalendarAccountType.PAYABLE,
          payableInstallmentId: 'inst-open-del',
          receivableInstallmentId: null,
          googleEventId: 'evt-deleted-manually',
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: CalendarReminderMethod.POPUP,
          syncStatus: CalendarSyncStatus.SYNCED,
          organization: { id: 'org-1', name: 'Empresa Alpha' },
          payableInstallment: {
            id: 'inst-open-del',
            installmentNumber: 1,
            totalInstallments: 1,
            amount: 150,
            paidAmount: 0,
            dueDate,
            status: AccountStatus.PENDING,
            notes: null,
            payable: {
              id: 'pay-1',
              vendor: { id: 'v1', name: 'Fornecedor A' },
              category: null,
              notes: null,
            },
          },
          receivableInstallment: null,
        },
        {
          id: 'rem-paid-deleted',
          organizationId: 'org-1',
          userId: 'user-1',
          accountType: CalendarAccountType.PAYABLE,
          payableInstallmentId: 'inst-paid-del',
          receivableInstallmentId: null,
          googleEventId: 'evt-paid-gone',
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: CalendarReminderMethod.POPUP,
          syncStatus: CalendarSyncStatus.SYNCED,
          organization: { id: 'org-1', name: 'Empresa Alpha' },
          payableInstallment: {
            id: 'inst-paid-del',
            installmentNumber: 1,
            totalInstallments: 1,
            amount: 200,
            paidAmount: 200,
            dueDate,
            status: AccountStatus.PAID,
            notes: null,
            payable: {
              id: 'pay-2',
              vendor: { id: 'v2', name: 'Fornecedor B' },
              category: null,
              notes: null,
            },
          },
          receivableInstallment: null,
        },
        {
          id: 'rem-failed-present',
          organizationId: 'org-2',
          userId: 'user-1',
          accountType: CalendarAccountType.PAYABLE,
          payableInstallmentId: 'inst-failed',
          receivableInstallmentId: null,
          googleEventId: 'evt-ok',
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: CalendarReminderMethod.POPUP,
          syncStatus: CalendarSyncStatus.FAILED,
          organization: { id: 'org-2', name: 'Empresa Beta' },
          payableInstallment: {
            id: 'inst-failed',
            installmentNumber: 1,
            totalInstallments: 1,
            amount: 300,
            paidAmount: 0,
            dueDate,
            status: AccountStatus.PARTIAL,
            notes: null,
            payable: {
              id: 'pay-3',
              vendor: { id: 'v3', name: 'Fornecedor C' },
              category: null,
              notes: null,
            },
          },
          receivableInstallment: null,
        },
      ]);

      const result = await service.validateAndReconcileConnection('user-1');

      expect(result.validation.outcome).toBe('RECOVERED');
      expect(result.validation.reconciledCount).toBe(2);
      expect(result.validation.recreatedEventsCount).toBe(1);
      expect(result.validation.cleanedOrphanCount).toBe(1);
      expect(reminderEventsRepo.deleteByIds).toHaveBeenCalledWith([
        'rem-paid-deleted',
      ]);
      expect(apiClient.insertEvent).toHaveBeenCalledTimes(1);
      expect(apiClient.patchEvent).toHaveBeenCalledTimes(1);
    });

    it('não chama listCalendarEventIds quando a agenda acabou de ser recriada e ressincroniza parcelas em aberto', async () => {
      const dueDate = new Date('2026-12-30T00:00:00.000Z');
      oauthService.validateConnection.mockResolvedValue({
        outcome: 'RECOVERED',
        connection: { ...baseConnection, calendarId: 'cal-new', calendarName: 'Minha Agenda' },
        accessToken: 'access-token',
        tokenRecovered: false,
        calendarRecreated: true,
        calendarNameSynced: false,
        message: null,
      });

      reminderEventsRepo.findAllWithContextByUserId.mockResolvedValue([
        {
          id: 'rem-open',
          organizationId: 'org-1',
          userId: 'user-1',
          accountType: CalendarAccountType.PAYABLE,
          payableInstallmentId: 'inst-open',
          receivableInstallmentId: null,
          googleEventId: 'old-evt-id',
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: CalendarReminderMethod.POPUP,
          syncStatus: CalendarSyncStatus.SYNCED,
          organization: { id: 'org-1', name: 'Empresa Alpha' },
          payableInstallment: {
            id: 'inst-open',
            installmentNumber: 1,
            totalInstallments: 1,
            amount: 100,
            paidAmount: 0,
            dueDate,
            status: AccountStatus.PENDING,
            notes: null,
            payable: {
              id: 'pay-1',
              vendor: { id: 'v1', name: 'Fornecedor A' },
              category: null,
              notes: null,
            },
          },
          receivableInstallment: null,
        },
      ]);

      const result = await service.validateAndReconcileConnection('user-1');

      expect(apiClient.listCalendarEventIds).not.toHaveBeenCalled();
      expect(apiClient.insertEvent).toHaveBeenCalledWith(
        'access-token',
        'cal-new',
        expect.anything()
      );
      expect(result.validation.calendarRecreated).toBe(true);
      expect(result.validation.recreatedEventsCount).toBe(1);
    });
  });

  describe('assinatura e sincronização de séries recorrentes', () => {
    let recurrencesRepo: Record<string, ReturnType<typeof vi.fn>>;
    let recurrenceSubscriptionsRepo: Record<string, ReturnType<typeof vi.fn>>;
    let recurrenceService: CalendarReminderSyncService;

    beforeEach(() => {
      recurrencesRepo = {
        findById: vi.fn().mockResolvedValue({
          id: 'rec-1',
          organizationId: 'org-1',
          accountType: RecurrenceAccountType.PAYABLE,
          status: RecurrenceStatus.ACTIVE,
        }),
        findFutureOpenOccurrencesForCalendar: vi.fn().mockResolvedValue([
          {
            accountId: 'pay-1',
            installmentId: 'inst-1',
            installmentNumber: 1,
            totalInstallments: 1,
            occurrenceIndex: 1,
            amount: 250,
            settledAmount: 0,
            dueDate: new Date(Date.now() + 86_400_000 * 5),
            status: AccountStatus.PENDING,
            notes: 'Aluguel',
            counterpartyName: 'Imobiliária Central',
            categoryName: 'Moradia',
          },
          {
            accountId: 'pay-2',
            installmentId: 'inst-2',
            installmentNumber: 1,
            totalInstallments: 1,
            occurrenceIndex: 2,
            amount: 250,
            settledAmount: 0,
            dueDate: new Date(Date.now() + 86_400_000 * 35),
            status: AccountStatus.PENDING,
            notes: 'Aluguel',
            counterpartyName: 'Imobiliária Central',
            categoryName: 'Moradia',
          },
        ]),
      };

      recurrenceSubscriptionsRepo = {
        upsert: vi.fn().mockImplementation(async data => ({
          id: 'sub-1',
          ...data,
          createdAt: new Date('2026-12-28T00:00:00.000Z'),
          updatedAt: new Date('2026-12-28T00:00:00.000Z'),
        })),
        findByRecurrenceAndUser: vi.fn().mockResolvedValue({
          id: 'sub-1',
          organizationId: 'org-1',
          recurrenceId: 'rec-1',
          userId: 'user-1',
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: CalendarReminderMethod.POPUP,
        }),
        findByRecurrenceId: vi.fn().mockResolvedValue([]),
        findByUserAndRecurrenceIds: vi.fn().mockResolvedValue([]),
        findActiveByUserId: vi.fn().mockResolvedValue([]),
        deleteByRecurrenceAndUser: vi.fn().mockResolvedValue(1),
      };

      reminderEventsRepo.findByUserAndRecurrenceId = vi
        .fn()
        .mockResolvedValue([]);
      reminderEventsRepo.findFutureOpenEventsForUserByRecurrenceId = vi
        .fn()
        .mockResolvedValue([]);

      recurrenceService = new CalendarReminderSyncService(
        { get: () => 'http://localhost:5173' } as unknown as ConfigService,
        connectionsRepo as unknown as GoogleCalendarConnectionsRepository,
        reminderEventsRepo as unknown as CalendarReminderEventsRepository,
        oauthService as unknown as GoogleCalendarOAuthService,
        apiClient as unknown as GoogleCalendarApiClient,
        payablesRepo as unknown as PayablesRepository,
        receivablesRepo as unknown as ReceivablesRepository,
        organizationsRepo as unknown as OrganizationsRepository,
        recurrencesRepo as unknown as AccountRecurrencesRepository,
        recurrenceSubscriptionsRepo as unknown as RecurrenceCalendarSubscriptionsRepository
      );
    });

    it('inscreve em série ACTIVE, agenda futuras em aberto e ignora já sincronizadas', async () => {
      reminderEventsRepo.findByUserAndRecurrenceId.mockResolvedValue([
        {
          id: 'rem-existing',
          payableInstallmentId: 'inst-1',
          receivableInstallmentId: null,
          googleEventId: 'google-existing',
          syncStatus: CalendarSyncStatus.SYNCED,
        },
      ]);

      const result = await recurrenceService.subscribeToRecurrence({
        userId: 'user-1',
        organizationId: 'org-1',
        recurrenceId: 'rec-1',
        reminderInput: {
          reminderHour: '10:00',
          offsetsMinutes: [1440, 60],
          method: CalendarReminderMethod.BOTH,
        },
      });

      expect(recurrenceSubscriptionsRepo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          organizationId: 'org-1',
          recurrenceId: 'rec-1',
          userId: 'user-1',
          reminderHour: '10:00',
          offsetsMinutes: [60, 1440],
          method: CalendarReminderMethod.BOTH,
        })
      );
      expect(result.totalEligible).toBe(2);
      expect(result.skipped).toBe(1);
      expect(result.synced).toBe(1);
      expect(result.failed).toBe(0);
      expect(apiClient.insertEvent).toHaveBeenCalledTimes(1);
    });

    it('rejeita inscrição em série CANCELLED', async () => {
      recurrencesRepo.findById.mockResolvedValue({
        id: 'rec-1',
        organizationId: 'org-1',
        accountType: RecurrenceAccountType.PAYABLE,
        status: RecurrenceStatus.CANCELLED,
      });

      await expect(
        recurrenceService.subscribeToRecurrence({
          userId: 'user-1',
          organizationId: 'org-1',
          recurrenceId: 'rec-1',
        })
      ).rejects.toThrow(ConflictException);
    });

    it('rejeita inscrição em série fora da organização ativa (404)', async () => {
      recurrencesRepo.findById.mockResolvedValue(null);

      await expect(
        recurrenceService.subscribeToRecurrence({
          userId: 'user-1',
          organizationId: 'org-outra',
          recurrenceId: 'rec-1',
        })
      ).rejects.toThrow(NotFoundException);
    });

    it('cancelar inscrição remove assinatura e exclui apenas eventos futuros em aberto', async () => {
      reminderEventsRepo.findFutureOpenEventsForUserByRecurrenceId.mockResolvedValue(
        [
          {
            id: 'rem-future-1',
            userId: 'user-1',
            googleEventId: 'g-future-1',
          },
          {
            id: 'rem-future-2',
            userId: 'user-1',
            googleEventId: 'g-future-2',
          },
        ]
      );

      const result = await recurrenceService.unsubscribeFromRecurrence({
        userId: 'user-1',
        organizationId: 'org-1',
        recurrenceId: 'rec-1',
      });

      expect(result).toEqual({
        unsubscribed: true,
        removedFutureReminders: 2,
      });
      expect(
        recurrenceSubscriptionsRepo.deleteByRecurrenceAndUser
      ).toHaveBeenCalledWith('org-1', 'rec-1', 'user-1');
      expect(reminderEventsRepo.deleteByIds).toHaveBeenCalledWith([
        'rem-future-1',
        'rem-future-2',
      ]);
      expect(apiClient.deleteEvent).toHaveBeenCalledTimes(2);
    });

    it('syncRecurrencePendingReminders reprocessa apenas falhas e ausentes', async () => {
      reminderEventsRepo.findByUserAndRecurrenceId.mockResolvedValue([
        {
          id: 'rem-synced',
          userId: 'user-1',
          payableInstallmentId: 'inst-1',
          googleEventId: 'g-ok',
          syncStatus: CalendarSyncStatus.SYNCED,
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: CalendarReminderMethod.POPUP,
        },
        {
          id: 'rem-failed',
          userId: 'user-1',
          payableInstallmentId: 'inst-2',
          googleEventId: null,
          syncStatus: CalendarSyncStatus.FAILED,
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: CalendarReminderMethod.POPUP,
        },
      ]);

      const result = await recurrenceService.syncRecurrencePendingReminders({
        userId: 'user-1',
        organizationId: 'org-1',
        recurrenceId: 'rec-1',
      });

      expect(result.totalProcessed).toBe(1);
      expect(result.synced).toBe(1);
      expect(result.failed).toBe(0);
    });

    it('reconcileUserReminders cria vínculos faltantes de assinaturas ativas de recorrência', async () => {
      recurrenceSubscriptionsRepo.findActiveByUserId.mockResolvedValue([
        {
          id: 'sub-1',
          organizationId: 'org-1',
          recurrenceId: 'rec-1',
          userId: 'user-1',
          reminderHour: '09:00',
          offsetsMinutes: [1440],
          method: CalendarReminderMethod.POPUP,
          recurrence: {
            id: 'rec-1',
            organizationId: 'org-1',
            accountType: RecurrenceAccountType.PAYABLE,
            status: RecurrenceStatus.ACTIVE,
          },
        },
      ]);

      await recurrenceService.reconcileUserReminders(
        baseConnection,
        'access-token'
      );

      expect(reminderEventsRepo.create).toHaveBeenCalledTimes(2);
    });
  });

  describe('removeAccountReminders', () => {
    const payableFixture = {
      id: 'pay-1',
      organizationId: 'org-1',
      notes: null,
      vendor: { name: 'Fornecedor X' },
      category: { name: 'Energia' },
      installments: [
        {
          id: 'inst-1',
          installmentNumber: 1,
          amount: 100,
          paidAmount: 0,
          dueDate: new Date('2027-01-20T00:00:00.000Z'),
          status: AccountStatus.PENDING,
          notes: null,
        },
      ],
    };

    it('remove apenas vínculos futuros em aberto e exclui eventos no Google preservando histórico', async () => {
      payablesRepo.findByIdWithCompleteDetails.mockResolvedValue(payableFixture);
      reminderEventsRepo.findFutureOpenEventsForUserByAccountId.mockResolvedValue([
        {
          id: 'rem-future-1',
          userId: 'user-1',
          googleEventId: 'g-future-1',
        },
        {
          id: 'rem-future-2',
          userId: 'user-1',
          googleEventId: 'g-future-2',
        },
      ]);

      const result = await service.removeAccountReminders({
        userId: 'user-1',
        organizationId: 'org-1',
        accountType: CalendarAccountType.PAYABLE,
        accountId: 'pay-1',
      });

      expect(result).toEqual({
        removed: true,
        removedFutureReminders: 2,
      });
      expect(
        reminderEventsRepo.findFutureOpenEventsForUserByAccountId
      ).toHaveBeenCalledWith(
        'org-1',
        'user-1',
        'pay-1',
        CalendarAccountType.PAYABLE,
        expect.any(Date)
      );
      expect(reminderEventsRepo.deleteByIds).toHaveBeenCalledWith([
        'rem-future-1',
        'rem-future-2',
      ]);
      expect(apiClient.deleteEvent).toHaveBeenCalledTimes(2);
    });

    it('é idempotente quando não há lembretes futuros em aberto vinculados', async () => {
      payablesRepo.findByIdWithCompleteDetails.mockResolvedValue(payableFixture);
      reminderEventsRepo.findFutureOpenEventsForUserByAccountId.mockResolvedValue([]);

      const result = await service.removeAccountReminders({
        userId: 'user-1',
        organizationId: 'org-1',
        accountType: CalendarAccountType.PAYABLE,
        accountId: 'pay-1',
      });

      expect(result).toEqual({
        removed: true,
        removedFutureReminders: 0,
      });
      expect(reminderEventsRepo.deleteByIds).not.toHaveBeenCalled();
      expect(apiClient.deleteEvent).not.toHaveBeenCalled();
    });

    it('remove vínculos locais mesmo com conexão em REAUTH_REQUIRED ou erro na API do Google', async () => {
      payablesRepo.findByIdWithCompleteDetails.mockResolvedValue(payableFixture);
      reminderEventsRepo.findFutureOpenEventsForUserByAccountId.mockResolvedValue([
        {
          id: 'rem-reauth-1',
          userId: 'user-1',
          googleEventId: 'g-reauth-1',
        },
      ]);
      connectionsRepo.findByUserIds.mockResolvedValue([
        {
          ...baseConnection,
          status: GoogleCalendarConnectionStatus.REAUTH_REQUIRED,
        },
      ]);
      oauthService.ensureValidAccessToken.mockRejectedValue(
        new GoogleCalendarApiError('invalid_grant', 401, true)
      );

      const result = await service.removeAccountReminders({
        userId: 'user-1',
        organizationId: 'org-1',
        accountType: CalendarAccountType.PAYABLE,
        accountId: 'pay-1',
      });

      expect(result).toEqual({
        removed: true,
        removedFutureReminders: 1,
      });
      expect(reminderEventsRepo.deleteByIds).toHaveBeenCalledWith(['rem-reauth-1']);
    });

    it('rejeita com 404 quando a conta não pertence à organização ativa', async () => {
      payablesRepo.findByIdWithCompleteDetails.mockResolvedValue(null);

      await expect(
        service.removeAccountReminders({
          userId: 'user-1',
          organizationId: 'org-outra',
          accountType: CalendarAccountType.PAYABLE,
          accountId: 'pay-1',
        })
      ).rejects.toThrow(NotFoundException);

      expect(reminderEventsRepo.deleteByIds).not.toHaveBeenCalled();
    });

    it('scheduleForAppendedInstallments não propaga quando não há template em aberto', async () => {
      reminderEventsRepo.findLatestTemplatesForPayableAllUsers.mockResolvedValue([]);

      await service.scheduleForAppendedInstallments({
        account: {
          organizationId: 'org-1',
          organizationName: 'Empresa Alpha',
          accountId: 'pay-1',
          accountType: CalendarAccountType.PAYABLE,
          counterpartyName: 'Fornecedor X',
        },
        installments: [
          {
            id: 'inst-new',
            installmentNumber: 3,
            totalInstallments: 3,
            amount: 200,
            settledAmount: 0,
            dueDate: new Date('2027-03-20T00:00:00.000Z'),
            status: AccountStatus.PENDING,
          },
        ],
      });

      expect(reminderEventsRepo.create).not.toHaveBeenCalled();
      expect(apiClient.insertEvent).not.toHaveBeenCalled();
    });
  });
});
