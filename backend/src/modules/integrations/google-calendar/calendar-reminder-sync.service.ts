import {
  BadGatewayException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { stripTrailingSlashes } from './google-calendar-url.util';
import {
  AccountStatus,
  CalendarAccountType,
  CalendarReminderEvent,
  CalendarReminderMethod,
  CalendarSyncStatus,
  GoogleCalendarConnectionStatus,
  RecurrenceAccountType,
  RecurrenceStatus,
  UserGoogleCalendarConnection,
} from '../../../infrastructure/database/prisma-client';
import {
  AccountRecurrencesRepository,
  CalendarReminderEventsRepository,
  CalendarReminderEventWithContext,
  GoogleCalendarConnectionsRepository,
  OrganizationsRepository,
  PayablesRepository,
  ReceivablesRepository,
  RecurrenceCalendarSubscriptionsRepository,
  RecurrenceOccurrenceForCalendar,
} from '../../../infrastructure/database/repositories';
import { TransactionManager } from '../../../infrastructure/database/transaction.manager';
import {
  GoogleCalendarApiClient,
  GoogleCalendarApiError,
  GoogleCalendarEventPayload,
  GoogleCalendarReminderOverride,
} from './google-calendar-api.client';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service';
import {
  BatchAccountCalendarReminderItemResult,
  BatchAccountCalendarReminderItemStatus,
  BatchScheduleAccountCalendarRemindersResult,
  CalendarReminderInputDto,
  GoogleCalendarValidationResponse,
  RemoveAccountCalendarRemindersResult,
  ScheduleAccountCalendarRemindersDto,
  ScheduleAccountCalendarRemindersResult,
  SubscribeRecurrenceCalendarResult,
  SyncRecurrenceCalendarPendingResult,
  UnsubscribeRecurrenceCalendarResult,
} from './dto/google-calendar.dto';
import {
  getTodayWithoutTime,
  isOverdue,
} from '../../../shared/utils/date.utils';

const MAX_CONCURRENT_GOOGLE_CALLS = 4;
const EVENT_DURATION_MINUTES = 30;
const PROACTIVE_RECURRENCE_COOLDOWN_MS = 60_000;

export const GOOGLE_CALENDAR_REAUTH_REQUIRED_CODE =
  'GOOGLE_CALENDAR_REAUTH_REQUIRED';
export const GOOGLE_CALENDAR_REMINDER_FAILED_CODE =
  'GOOGLE_CALENDAR_REMINDER_FAILED';

export interface CalendarReminderSyncResult {
  requested: number;
  synced: number;
  failed: number;
  reauthRequired: boolean;
}

export interface InstallmentSnapshotForCalendar {
  id: string;
  installmentNumber: number;
  totalInstallments: number;
  amount: number;
  settledAmount: number;
  dueDate: Date;
  status: AccountStatus;
  notes?: string | null;
}

export interface AccountContextForCalendar {
  organizationId: string;
  organizationName: string;
  accountId: string;
  accountType: CalendarAccountType;
  counterpartyName: string;
  categoryName?: string | null;
  accountNotes?: string | null;
}

@Injectable()
export class CalendarReminderSyncService {
  private readonly logger = new Logger(CalendarReminderSyncService.name);
  private readonly proactiveCatchUpTimestamps = new Map<string, number>();

  constructor(
    private readonly configService: ConfigService,
    private readonly connectionsRepo: GoogleCalendarConnectionsRepository,
    private readonly reminderEventsRepo: CalendarReminderEventsRepository,
    private readonly oauthService: GoogleCalendarOAuthService,
    private readonly apiClient: GoogleCalendarApiClient,
    private readonly payablesRepo: PayablesRepository,
    private readonly receivablesRepo: ReceivablesRepository,
    private readonly organizationsRepo: OrganizationsRepository,
    @Optional()
    private readonly recurrencesRepo?: AccountRecurrencesRepository,
    @Optional()
    private readonly recurrenceSubscriptionsRepo?: RecurrenceCalendarSubscriptionsRepository,
    @Optional()
    private readonly transactionManager?: TransactionManager
  ) {}

  async preflightForCreation(userId: string): Promise<void> {
    const connection = await this.connectionsRepo.findByUserId(userId);
    if (
      !connection ||
      connection.status === GoogleCalendarConnectionStatus.REAUTH_REQUIRED
    ) {
      throw new UnprocessableEntityException({
        code: GOOGLE_CALENDAR_REAUTH_REQUIRED_CODE,
        message:
          'Sua conexão com o Google Calendar não está ativa ou expirou. A conta não foi criada. Reconecte em Integrações ou desmarque a opção de lembrete para prosseguir sem ele.',
      });
    }

    try {
      await this.oauthService.ensureValidAccessToken(connection);
    } catch (error) {
      if (error instanceof GoogleCalendarApiError && error.isInvalidGrant) {
        throw new UnprocessableEntityException({
          code: GOOGLE_CALENDAR_REAUTH_REQUIRED_CODE,
          message:
            'A autorização do Google Calendar expirou ou foi revogada. A conta não foi criada. Reconecte em Integrações ou desmarque a opção de lembrete para prosseguir sem ele.',
        });
      }
      throw new BadGatewayException({
        code: GOOGLE_CALENDAR_REMINDER_FAILED_CODE,
        message:
          'Não foi possível validar o acesso ao Google Calendar no momento. A conta não foi criada. Tente novamente ou desmarque a opção de lembrete para prosseguir sem ele.',
      });
    }
  }

  async scheduleForCreatedInstallmentsStrict(params: {
    userId: string;
    account: AccountContextForCalendar;
    installments: InstallmentSnapshotForCalendar[];
    reminderInput?: CalendarReminderInputDto;
  }): Promise<CalendarReminderSyncResult> {
    const pendingInstallments = params.installments.filter(
      inst => inst.status !== AccountStatus.PAID
    );

    if (pendingInstallments.length === 0) {
      return { requested: 0, synced: 0, failed: 0, reauthRequired: false };
    }

    const result = await this.scheduleForCreatedInstallments(params);
    if (
      !result ||
      result.reauthRequired ||
      result.failed > 0 ||
      result.synced !== pendingInstallments.length
    ) {
      const installmentIds = pendingInstallments.map(i => i.id);
      const createdRecords =
        params.account.accountType === CalendarAccountType.PAYABLE
          ? await this.reminderEventsRepo.findByUserAndPayableInstallments(
              params.account.organizationId,
              params.userId,
              installmentIds
            )
          : await this.reminderEventsRepo.findByUserAndReceivableInstallments(
              params.account.organizationId,
              params.userId,
              installmentIds
            );

      const createdGoogleEvents = createdRecords
        .filter(r => Boolean(r.googleEventId))
        .map(r => ({ userId: r.userId, googleEventId: r.googleEventId! }));

      if (createdGoogleEvents.length > 0) {
        await this.deleteCapturedEvents(createdGoogleEvents);
      }

      if (result?.reauthRequired) {
        throw new UnprocessableEntityException({
          code: GOOGLE_CALENDAR_REAUTH_REQUIRED_CODE,
          message:
            'A autorização do Google Calendar expirou ou foi revogada. A conta não foi criada. Reconecte em Integrações ou desmarque a opção de lembrete para prosseguir sem ele.',
        });
      }

      throw new BadGatewayException({
        code: GOOGLE_CALENDAR_REMINDER_FAILED_CODE,
        message:
          'Não foi possível criar o lembrete no Google Calendar. A conta não foi criada para evitar um lançamento sem lembrete. Tente novamente ou desmarque a opção de lembrete para prosseguir sem ele.',
      });
    }

    return result;
  }

  async scheduleForCreatedInstallments(params: {
    userId: string;
    account: AccountContextForCalendar;
    installments: InstallmentSnapshotForCalendar[];
    reminderInput?: CalendarReminderInputDto;
  }): Promise<CalendarReminderSyncResult | null> {
    if (!params.reminderInput?.enabled) {
      return null;
    }

    const pendingInstallments = params.installments.filter(
      inst => inst.status !== AccountStatus.PAID
    );

    if (pendingInstallments.length === 0) {
      return { requested: 0, synced: 0, failed: 0, reauthRequired: false };
    }

    const connection = await this.connectionsRepo.findByUserId(params.userId);
    if (!connection) {
      return {
        requested: pendingInstallments.length,
        synced: 0,
        failed: pendingInstallments.length,
        reauthRequired: true,
      };
    }

    const reminderHour =
      params.reminderInput.reminderHour || connection.defaultReminderHour;
    const offsetsMinutes = Array.from(
      new Set(
        params.reminderInput.offsetsMinutes &&
          params.reminderInput.offsetsMinutes.length > 0
          ? params.reminderInput.offsetsMinutes
          : connection.defaultOffsetsMinutes
      )
    ).sort((a, b) => a - b);
    const method = params.reminderInput.method || connection.defaultMethod;

    const createdRecords: Array<{
      record: CalendarReminderEvent;
      installment: InstallmentSnapshotForCalendar;
    }> = [];

    for (const installment of pendingInstallments) {
      const record = await this.reminderEventsRepo.create({
        organizationId: params.account.organizationId,
        userId: params.userId,
        accountType: params.account.accountType,
        payableInstallmentId:
          params.account.accountType === CalendarAccountType.PAYABLE
            ? installment.id
            : null,
        receivableInstallmentId:
          params.account.accountType === CalendarAccountType.RECEIVABLE
            ? installment.id
            : null,
        reminderHour,
        offsetsMinutes,
        method,
        syncStatus:
          connection.status === GoogleCalendarConnectionStatus.REAUTH_REQUIRED
            ? CalendarSyncStatus.REAUTH_REQUIRED
            : CalendarSyncStatus.PENDING,
      });
      createdRecords.push({ record, installment });
    }

    if (connection.status === GoogleCalendarConnectionStatus.REAUTH_REQUIRED) {
      return {
        requested: createdRecords.length,
        synced: 0,
        failed: createdRecords.length,
        reauthRequired: true,
      };
    }

    let synced = 0;
    let failed = 0;
    let reauthRequired = false;

    await this.runWithConcurrency(
      createdRecords,
      MAX_CONCURRENT_GOOGLE_CALLS,
      async ({ record, installment }) => {
        const outcome = await this.syncSingleRecord(
          connection,
          record,
          params.account,
          installment
        );
        if (outcome === 'SYNCED') {
          synced += 1;
        } else {
          failed += 1;
          if (outcome === 'REAUTH_REQUIRED') {
            reauthRequired = true;
          }
        }
      }
    );

    return {
      requested: createdRecords.length,
      synced,
      failed,
      reauthRequired,
    };
  }

  async scheduleForExistingAccount(params: {
    userId: string;
    organizationId: string;
    accountType: CalendarAccountType;
    accountId: string;
    reminderInput?: ScheduleAccountCalendarRemindersDto;
    skipPreflight?: boolean;
  }): Promise<ScheduleAccountCalendarRemindersResult> {
    if (!params.skipPreflight) {
      await this.preflightForCreation(params.userId);
    }

    const loaded = await this.loadAccountWithInstallments(
      params.organizationId,
      params.accountType,
      params.accountId
    );
    if (!loaded) {
      throw new NotFoundException('Conta não encontrada na organização ativa');
    }

    const installmentIds = loaded.installments.map(i => i.id);
    const existingReminders =
      params.accountType === CalendarAccountType.PAYABLE
        ? await this.reminderEventsRepo.findByUserAndPayableInstallments(
            params.organizationId,
            params.userId,
            installmentIds
          )
        : await this.reminderEventsRepo.findByUserAndReceivableInstallments(
            params.organizationId,
            params.userId,
            installmentIds
          );
    const existingInstallmentIds = new Set(
      existingReminders
        .map(r =>
          params.accountType === CalendarAccountType.PAYABLE
            ? r.payableInstallmentId
            : r.receivableInstallmentId
        )
        .filter((id): id is string => Boolean(id))
    );

    let skippedPaid = 0;
    let skippedOverdue = 0;
    let alreadyLinked = 0;
    const eligibleInstallments: InstallmentSnapshotForCalendar[] = [];

    for (const inst of loaded.installments) {
      if (inst.status === AccountStatus.PAID) {
        skippedPaid += 1;
        continue;
      }
      if (existingInstallmentIds.has(inst.id)) {
        alreadyLinked += 1;
        continue;
      }
      if (isOverdue(inst.dueDate)) {
        skippedOverdue += 1;
        continue;
      }
      eligibleInstallments.push(inst);
    }

    if (eligibleInstallments.length === 0) {
      return {
        requested: 0,
        synced: 0,
        failed: 0,
        reauthRequired: false,
        skippedPaid,
        skippedOverdue,
        alreadyLinked,
      };
    }

    const syncResult = await this.scheduleForCreatedInstallments({
      userId: params.userId,
      account: loaded.account,
      installments: eligibleInstallments,
      reminderInput: {
        enabled: true,
        reminderHour: params.reminderInput?.reminderHour,
        offsetsMinutes: params.reminderInput?.offsetsMinutes,
        method: params.reminderInput?.method,
      },
    });

    return {
      requested: syncResult?.requested ?? eligibleInstallments.length,
      synced: syncResult?.synced ?? 0,
      failed: syncResult?.failed ?? 0,
      reauthRequired: Boolean(syncResult?.reauthRequired),
      skippedPaid,
      skippedOverdue,
      alreadyLinked,
    };
  }

  async scheduleForExistingAccountsBatch(params: {
    userId: string;
    organizationId: string;
    accountType: CalendarAccountType;
    accountIds: string[];
    reminderInput?: ScheduleAccountCalendarRemindersDto;
  }): Promise<BatchScheduleAccountCalendarRemindersResult> {
    await this.preflightForCreation(params.userId);

    const uniqueAccountIds = Array.from(new Set(params.accountIds));
    const results: BatchAccountCalendarReminderItemResult[] = [];
    let reauthRequired = false;
    let syncedAccounts = 0;
    let partialAccounts = 0;
    let failedAccounts = 0;
    let skippedAccounts = 0;

    for (const accountId of uniqueAccountIds) {
      if (reauthRequired) {
        results.push({
          accountId,
          status: 'REAUTH_REQUIRED',
          requested: 0,
          synced: 0,
          failed: 0,
          reauthRequired: true,
          skippedPaid: 0,
          skippedOverdue: 0,
          alreadyLinked: 0,
          error:
            'A autorização do Google Calendar expirou ou foi revogada. Reconecte em Integrações para concluir as contas restantes.',
        });
        failedAccounts += 1;
        continue;
      }

      try {
        const outcome = await this.scheduleForExistingAccount({
          userId: params.userId,
          organizationId: params.organizationId,
          accountType: params.accountType,
          accountId,
          reminderInput: params.reminderInput,
          skipPreflight: true,
        });

        let status: BatchAccountCalendarReminderItemStatus;
        let errorMessage: string | null = null;

        if (outcome.reauthRequired) {
          status = 'REAUTH_REQUIRED';
          reauthRequired = true;
          errorMessage =
            'A autorização do Google Calendar expirou ou foi revogada. Reconecte em Integrações.';
          failedAccounts += 1;
        } else if (outcome.requested === 0) {
          status = 'SKIPPED';
          skippedAccounts += 1;
        } else if (outcome.failed === 0) {
          status = 'SYNCED';
          syncedAccounts += 1;
        } else if (outcome.synced > 0) {
          status = 'PARTIAL';
          errorMessage = `${outcome.failed} de ${outcome.requested} parcela(s) não puderam ser sincronizadas.`;
          partialAccounts += 1;
        } else {
          status = 'FAILED';
          errorMessage =
            'Não foi possível criar os lembretes desta conta no Google Calendar.';
          failedAccounts += 1;
        }

        results.push({
          accountId,
          status,
          ...outcome,
          error: errorMessage,
        });
      } catch (error) {
        const errorMessage =
          error instanceof NotFoundException
            ? 'Conta não encontrada na organização ativa.'
            : (error as Error).message ||
              'Falha ao agendar lembretes desta conta no Google Calendar.';
        failedAccounts += 1;
        results.push({
          accountId,
          status: 'FAILED',
          requested: 0,
          synced: 0,
          failed: 0,
          reauthRequired: false,
          skippedPaid: 0,
          skippedOverdue: 0,
          alreadyLinked: 0,
          error: errorMessage,
        });
      }
    }

    return {
      totalAccounts: uniqueAccountIds.length,
      syncedAccounts,
      partialAccounts,
      failedAccounts,
      skippedAccounts,
      reauthRequired,
      results,
    };
  }

  async removeAccountReminders(params: {
    userId: string;
    organizationId: string;
    accountType: CalendarAccountType;
    accountId: string;
  }): Promise<RemoveAccountCalendarRemindersResult> {
    const loaded = await this.loadAccountWithInstallments(
      params.organizationId,
      params.accountType,
      params.accountId
    );
    if (!loaded) {
      throw new NotFoundException('Conta não encontrada na organização ativa');
    }

    const todayDate = getTodayWithoutTime();
    const futureOpenEvents =
      await this.reminderEventsRepo.findFutureOpenEventsForUserByAccountId(
        params.organizationId,
        params.userId,
        params.accountId,
        params.accountType,
        todayDate
      );

    if (futureOpenEvents.length === 0) {
      return {
        removed: true,
        removedFutureReminders: 0,
      };
    }

    const eventIdsToDelete = futureOpenEvents.map(event => event.id);
    const capturedRemoteEvents = futureOpenEvents
      .filter(event => Boolean(event.googleEventId))
      .map(event => ({
        userId: event.userId,
        googleEventId: event.googleEventId!,
      }));

    if (this.transactionManager) {
      await this.transactionManager.run(async tx => {
        await this.reminderEventsRepo.deleteByIds(eventIdsToDelete, tx);
      });
    } else {
      await this.reminderEventsRepo.deleteByIds(eventIdsToDelete);
    }

    if (capturedRemoteEvents.length > 0) {
      await this.deleteCapturedEvents(capturedRemoteEvents);
    }

    return {
      removed: true,
      removedFutureReminders: futureOpenEvents.length,
    };
  }

  async scheduleForAppendedInstallments(params: {
    userId?: string;
    account: AccountContextForCalendar;
    installments: InstallmentSnapshotForCalendar[];
  }): Promise<void> {
    const eligibleInstallments = params.installments.filter(
      inst => inst.status !== AccountStatus.PAID && !isOverdue(inst.dueDate)
    );
    if (eligibleInstallments.length === 0) return;

    const templates =
      params.account.accountType === CalendarAccountType.PAYABLE
        ? await this.reminderEventsRepo.findLatestTemplatesForPayableAllUsers(
            params.account.organizationId,
            params.account.accountId
          )
        : await this.reminderEventsRepo.findLatestTemplatesForReceivableAllUsers(
            params.account.organizationId,
            params.account.accountId
          );

    if (templates.length === 0) return;

    for (const template of templates) {
      try {
        await this.scheduleForCreatedInstallments({
          userId: template.userId,
          account: params.account,
          installments: eligibleInstallments,
          reminderInput: {
            enabled: true,
            reminderHour: template.reminderHour,
            offsetsMinutes: template.offsetsMinutes,
            method: template.method,
          },
        });
      } catch (error) {
        this.logger.warn(
          `Falha ao propagar parcelas adicionadas da conta ${params.account.accountId} para usuário ${template.userId}: ${(error as Error).message}`
        );
      }
    }
  }

  async subscribeToRecurrence(params: {
    userId: string;
    organizationId: string;
    recurrenceId: string;
    reminderInput?: ScheduleAccountCalendarRemindersDto;
  }): Promise<SubscribeRecurrenceCalendarResult> {
    if (!this.recurrencesRepo || !this.recurrenceSubscriptionsRepo) {
      throw new BadGatewayException(
        'Serviço de assinatura de recorrências indisponível no momento'
      );
    }

    const series = await this.recurrencesRepo.findById(
      params.recurrenceId,
      params.organizationId
    );
    if (!series) {
      throw new NotFoundException('Série recorrente não encontrada');
    }

    if (series.status === RecurrenceStatus.CANCELLED) {
      throw new ConflictException(
        'Séries recorrentes canceladas não aceitam novas inscrições no Google Calendar.'
      );
    }

    const connection = await this.ensureActiveConnectionForRecurrence(
      params.userId
    );

    const reminderHour =
      params.reminderInput?.reminderHour || connection.defaultReminderHour;
    const offsetsMinutes = Array.from(
      new Set(
        params.reminderInput?.offsetsMinutes &&
          params.reminderInput.offsetsMinutes.length > 0
          ? params.reminderInput.offsetsMinutes
          : connection.defaultOffsetsMinutes
      )
    ).sort((a, b) => a - b);
    const method = params.reminderInput?.method || connection.defaultMethod;

    const subscription = await this.recurrenceSubscriptionsRepo.upsert({
      organizationId: params.organizationId,
      recurrenceId: series.id,
      userId: params.userId,
      reminderHour,
      offsetsMinutes,
      method,
    });

    const syncSummary = await this.syncRecurrenceOccurrencesForUser({
      connection,
      organizationId: params.organizationId,
      recurrenceId: series.id,
      accountType: series.accountType,
      reminderHour,
      offsetsMinutes,
      method,
      includeFailed: true,
    });

    return {
      subscription: {
        id: subscription.id,
        recurrenceId: subscription.recurrenceId,
        reminderHour: subscription.reminderHour,
        offsetsMinutes: subscription.offsetsMinutes,
        method: subscription.method,
        createdAt: subscription.createdAt.toISOString(),
        updatedAt: subscription.updatedAt.toISOString(),
      },
      totalEligible: syncSummary.totalEligible,
      synced: syncSummary.synced,
      failed: syncSummary.failed,
      skipped: syncSummary.skipped,
      reauthRequired: syncSummary.reauthRequired,
    };
  }

  async unsubscribeFromRecurrence(params: {
    userId: string;
    organizationId: string;
    recurrenceId: string;
  }): Promise<UnsubscribeRecurrenceCalendarResult> {
    if (!this.recurrencesRepo || !this.recurrenceSubscriptionsRepo) {
      throw new BadGatewayException(
        'Serviço de assinatura de recorrências indisponível no momento'
      );
    }

    const series = await this.recurrencesRepo.findById(
      params.recurrenceId,
      params.organizationId
    );
    if (!series) {
      throw new NotFoundException('Série recorrente não encontrada');
    }

    const todayDate = getTodayWithoutTime();
    const futureOpenEvents =
      await this.reminderEventsRepo.findFutureOpenEventsForUserByRecurrenceId(
        params.organizationId,
        params.userId,
        series.id,
        series.accountType,
        todayDate
      );

    const eventIdsToDelete = futureOpenEvents.map(event => event.id);
    const capturedRemoteEvents = futureOpenEvents
      .filter(event => Boolean(event.googleEventId))
      .map(event => ({
        userId: event.userId,
        googleEventId: event.googleEventId!,
      }));

    if (this.transactionManager) {
      await this.transactionManager.run(async tx => {
        await this.recurrenceSubscriptionsRepo!.deleteByRecurrenceAndUser(
          params.organizationId,
          series.id,
          params.userId,
          tx
        );
        if (eventIdsToDelete.length > 0) {
          await this.reminderEventsRepo.deleteByIds(eventIdsToDelete, tx);
        }
      });
    } else {
      await this.recurrenceSubscriptionsRepo.deleteByRecurrenceAndUser(
        params.organizationId,
        series.id,
        params.userId
      );
      if (eventIdsToDelete.length > 0) {
        await this.reminderEventsRepo.deleteByIds(eventIdsToDelete);
      }
    }

    if (capturedRemoteEvents.length > 0) {
      await this.deleteCapturedEvents(capturedRemoteEvents);
    }

    return {
      unsubscribed: true,
      removedFutureReminders: futureOpenEvents.length,
    };
  }

  async syncRecurrencePendingReminders(params: {
    userId: string;
    organizationId: string;
    recurrenceId: string;
  }): Promise<SyncRecurrenceCalendarPendingResult> {
    if (!this.recurrencesRepo || !this.recurrenceSubscriptionsRepo) {
      throw new BadGatewayException(
        'Serviço de assinatura de recorrências indisponível no momento'
      );
    }

    const series = await this.recurrencesRepo.findById(
      params.recurrenceId,
      params.organizationId
    );
    if (!series) {
      throw new NotFoundException('Série recorrente não encontrada');
    }

    if (series.status === RecurrenceStatus.CANCELLED) {
      throw new ConflictException(
        'Séries recorrentes canceladas não possuem lembretes futuros para sincronizar.'
      );
    }

    const subscription =
      await this.recurrenceSubscriptionsRepo.findByRecurrenceAndUser(
        params.organizationId,
        series.id,
        params.userId
      );
    if (!subscription) {
      throw new NotFoundException(
        'Você não está inscrito nos lembretes desta série recorrente.'
      );
    }

    const connection = await this.ensureActiveConnectionForRecurrence(
      params.userId
    );

    const syncSummary = await this.syncRecurrenceOccurrencesForUser({
      connection,
      organizationId: params.organizationId,
      recurrenceId: series.id,
      accountType: series.accountType,
      reminderHour: subscription.reminderHour,
      offsetsMinutes: subscription.offsetsMinutes,
      method: subscription.method,
      includeFailed: true,
    });

    return {
      totalProcessed: syncSummary.processed,
      synced: syncSummary.synced,
      failed: syncSummary.failed,
      reauthRequired: syncSummary.reauthRequired,
    };
  }

  /**
   * Propaga de forma resiliente novas ocorrências materializadas pelo Lazy Catch-up
   * para todos os assinantes ativos da série recorrente.
   */
  async propagateNewRecurrenceOccurrences(
    organizationId: string,
    recurrenceId: string
  ): Promise<void> {
    if (!this.recurrencesRepo || !this.recurrenceSubscriptionsRepo) return;

    const series = await this.recurrencesRepo.findById(
      recurrenceId,
      organizationId
    );
    if (!series || series.status !== RecurrenceStatus.ACTIVE) return;

    const subscriptions =
      await this.recurrenceSubscriptionsRepo.findByRecurrenceId(
        organizationId,
        recurrenceId
      );
    if (subscriptions.length === 0) return;

    for (const subscription of subscriptions) {
      try {
        const connection = await this.connectionsRepo.findByUserId(
          subscription.userId
        );
        if (!connection) continue;

        await this.syncRecurrenceOccurrencesForUser({
          connection,
          organizationId,
          recurrenceId: series.id,
          accountType: series.accountType,
          reminderHour: subscription.reminderHour,
          offsetsMinutes: subscription.offsetsMinutes,
          method: subscription.method,
          includeFailed: false,
        });
      } catch (error) {
        this.logger.warn(
          `Falha ao propagar ocorrências da recorrência ${recurrenceId} para usuário ${subscription.userId}: ${(error as Error).message}`
        );
      }
    }
  }

  /**
   * Dispara recuperação proativa em segundo plano para ocorrências futuras sem vínculo
   * ou em status PENDING de séries assinadas pelo usuário, com deduplicação/cooldown
   * em memória e sem reprocessar itens FAILED em loop contínuo.
   */
  triggerProactiveRecurrenceCatchUp(
    organizationId: string,
    userId: string,
    recurrenceIds: string[]
  ): void {
    if (
      !this.recurrencesRepo ||
      !this.recurrenceSubscriptionsRepo ||
      recurrenceIds.length === 0
    ) {
      return;
    }

    const now = Date.now();
    const eligibleIds: string[] = [];
    for (const recurrenceId of new Set(recurrenceIds)) {
      const key = `${userId}:${recurrenceId}`;
      const lastRun = this.proactiveCatchUpTimestamps.get(key);
      if (lastRun && now - lastRun < PROACTIVE_RECURRENCE_COOLDOWN_MS) {
        continue;
      }
      this.proactiveCatchUpTimestamps.set(key, now);
      eligibleIds.push(recurrenceId);
    }

    if (eligibleIds.length === 0) return;

    void this.runProactiveRecurrenceCatchUp(
      organizationId,
      userId,
      eligibleIds
    ).catch(error => {
      this.logger.warn(
        `Falha na sincronização proativa de recorrências para usuário ${userId}: ${(error as Error).message}`
      );
    });
  }

  private async runProactiveRecurrenceCatchUp(
    organizationId: string,
    userId: string,
    recurrenceIds: string[]
  ): Promise<void> {
    if (!this.recurrencesRepo || !this.recurrenceSubscriptionsRepo) return;

    const connection = await this.connectionsRepo.findByUserId(userId);
    if (
      !connection ||
      connection.status !== GoogleCalendarConnectionStatus.ACTIVE
    ) {
      return;
    }

    const subscriptions =
      await this.recurrenceSubscriptionsRepo.findByUserAndRecurrenceIds(
        organizationId,
        userId,
        recurrenceIds
      );
    if (subscriptions.length === 0) return;

    for (const subscription of subscriptions) {
      const series = await this.recurrencesRepo.findById(
        subscription.recurrenceId,
        organizationId
      );
      if (!series || series.status !== RecurrenceStatus.ACTIVE) continue;

      await this.syncRecurrenceOccurrencesForUser({
        connection,
        organizationId,
        recurrenceId: series.id,
        accountType: series.accountType,
        reminderHour: subscription.reminderHour,
        offsetsMinutes: subscription.offsetsMinutes,
        method: subscription.method,
        includeFailed: false,
      });
    }
  }

  /**
   * Garante criação não-bloqueante de lembrete para assinantes de uma série ativa
   * quando uma ocorrência futura é editada ou reaberta via estorno sem vínculo prévio.
   */
  async ensureSubscribedRecurrenceAccountSynced(
    organizationId: string,
    accountType: CalendarAccountType,
    accountId: string
  ): Promise<void> {
    if (!this.recurrencesRepo || !this.recurrenceSubscriptionsRepo) return;

    let recurrenceId: string | null = null;
    if (accountType === CalendarAccountType.PAYABLE) {
      const payable = await this.payablesRepo.findById(
        accountId,
        organizationId
      );
      recurrenceId = payable?.recurrenceId ?? null;
    } else {
      const receivable = await this.receivablesRepo.findById(
        accountId,
        organizationId
      );
      recurrenceId = receivable?.recurrenceId ?? null;
    }

    if (!recurrenceId) return;
    await this.propagateNewRecurrenceOccurrences(organizationId, recurrenceId);
  }

  private async ensureActiveConnectionForRecurrence(
    userId: string
  ): Promise<UserGoogleCalendarConnection> {
    const connection = await this.connectionsRepo.findByUserId(userId);
    if (
      !connection ||
      connection.status === GoogleCalendarConnectionStatus.REAUTH_REQUIRED
    ) {
      throw new UnprocessableEntityException({
        code: GOOGLE_CALENDAR_REAUTH_REQUIRED_CODE,
        message:
          'Sua conexão com o Google Calendar não está ativa ou precisa ser reconectada em Integrações.',
      });
    }

    try {
      await this.oauthService.ensureValidAccessToken(connection);
      return connection;
    } catch (error) {
      if (error instanceof GoogleCalendarApiError && error.isInvalidGrant) {
        throw new UnprocessableEntityException({
          code: GOOGLE_CALENDAR_REAUTH_REQUIRED_CODE,
          message:
            'A autorização do Google Calendar expirou ou foi revogada. Reconecte em Integrações para continuar.',
        });
      }
      throw new BadGatewayException({
        code: GOOGLE_CALENDAR_REMINDER_FAILED_CODE,
        message:
          'Não foi possível validar o acesso ao Google Calendar no momento. Tente novamente em instantes.',
      });
    }
  }

  private async syncRecurrenceOccurrencesForUser(params: {
    connection: UserGoogleCalendarConnection;
    organizationId: string;
    recurrenceId: string;
    accountType: RecurrenceAccountType;
    reminderHour: string;
    offsetsMinutes: number[];
    method: CalendarReminderMethod;
    includeFailed: boolean;
  }): Promise<{
    totalEligible: number;
    processed: number;
    synced: number;
    failed: number;
    skipped: number;
    reauthRequired: boolean;
  }> {
    if (!this.recurrencesRepo) {
      return {
        totalEligible: 0,
        processed: 0,
        synced: 0,
        failed: 0,
        skipped: 0,
        reauthRequired: false,
      };
    }

    const org = await this.organizationsRepo.findById(params.organizationId);
    if (!org) {
      return {
        totalEligible: 0,
        processed: 0,
        synced: 0,
        failed: 0,
        skipped: 0,
        reauthRequired: false,
      };
    }

    const todayDate = getTodayWithoutTime();
    const occurrences =
      await this.recurrencesRepo.findFutureOpenOccurrencesForCalendar(
        params.organizationId,
        params.recurrenceId,
        params.accountType,
        todayDate
      );

    if (occurrences.length === 0) {
      return {
        totalEligible: 0,
        processed: 0,
        synced: 0,
        failed: 0,
        skipped: 0,
        reauthRequired: false,
      };
    }

    const existingEvents =
      await this.reminderEventsRepo.findByUserAndRecurrenceId(
        params.organizationId,
        params.connection.userId,
        params.recurrenceId,
        params.accountType
      );

    const existingByInstallmentId = new Map<string, CalendarReminderEvent>();
    for (const event of existingEvents) {
      const installmentId =
        params.accountType === RecurrenceAccountType.PAYABLE
          ? event.payableInstallmentId
          : event.receivableInstallmentId;
      if (installmentId) {
        existingByInstallmentId.set(installmentId, event);
      }
    }

    const calendarAccountType =
      params.accountType === RecurrenceAccountType.PAYABLE
        ? CalendarAccountType.PAYABLE
        : CalendarAccountType.RECEIVABLE;

    const toSync: Array<{
      record: CalendarReminderEvent;
      occurrence: RecurrenceOccurrenceForCalendar;
    }> = [];
    let skipped = 0;

    for (const occurrence of occurrences) {
      const existing = existingByInstallmentId.get(occurrence.installmentId);
      if (existing) {
        if (
          existing.syncStatus === CalendarSyncStatus.SYNCED &&
          Boolean(existing.googleEventId)
        ) {
          skipped += 1;
          continue;
        }
        if (
          !params.includeFailed &&
          (existing.syncStatus === CalendarSyncStatus.FAILED ||
            existing.syncStatus === CalendarSyncStatus.REAUTH_REQUIRED)
        ) {
          skipped += 1;
          continue;
        }
        toSync.push({ record: existing, occurrence });
        continue;
      }

      const created = await this.reminderEventsRepo.create({
        organizationId: params.organizationId,
        userId: params.connection.userId,
        accountType: calendarAccountType,
        payableInstallmentId:
          calendarAccountType === CalendarAccountType.PAYABLE
            ? occurrence.installmentId
            : null,
        receivableInstallmentId:
          calendarAccountType === CalendarAccountType.RECEIVABLE
            ? occurrence.installmentId
            : null,
        reminderHour: params.reminderHour,
        offsetsMinutes: params.offsetsMinutes,
        method: params.method,
        syncStatus:
          params.connection.status ===
          GoogleCalendarConnectionStatus.REAUTH_REQUIRED
            ? CalendarSyncStatus.REAUTH_REQUIRED
            : CalendarSyncStatus.PENDING,
      });
      toSync.push({ record: created, occurrence });
    }

    if (
      params.connection.status ===
      GoogleCalendarConnectionStatus.REAUTH_REQUIRED
    ) {
      return {
        totalEligible: occurrences.length,
        processed: toSync.length,
        synced: 0,
        failed: toSync.length,
        skipped,
        reauthRequired: toSync.length > 0,
      };
    }

    let synced = 0;
    let failed = 0;
    let reauthRequired = false;

    await this.runWithConcurrency(
      toSync,
      MAX_CONCURRENT_GOOGLE_CALLS,
      async ({ record, occurrence }) => {
        const accountContext: AccountContextForCalendar = {
          organizationId: params.organizationId,
          organizationName: org.name,
          accountId: occurrence.accountId,
          accountType: calendarAccountType,
          counterpartyName: occurrence.counterpartyName,
          categoryName: occurrence.categoryName,
          accountNotes: occurrence.notes,
        };
        const installmentSnapshot: InstallmentSnapshotForCalendar = {
          id: occurrence.installmentId,
          installmentNumber: occurrence.installmentNumber,
          totalInstallments: occurrence.totalInstallments,
          amount: occurrence.amount,
          settledAmount: occurrence.settledAmount,
          dueDate: occurrence.dueDate,
          status: occurrence.status,
          notes: occurrence.notes,
        };

        const outcome = await this.syncSingleRecord(
          params.connection,
          record,
          accountContext,
          installmentSnapshot
        );
        if (outcome === 'SYNCED') {
          synced += 1;
        } else {
          failed += 1;
          if (outcome === 'REAUTH_REQUIRED') {
            reauthRequired = true;
          }
        }
      }
    );

    return {
      totalEligible: occurrences.length,
      processed: toSync.length,
      synced,
      failed,
      skipped,
      reauthRequired,
    };
  }

  private async ensureMissingEventsForUserSubscriptions(
    userId: string
  ): Promise<void> {
    if (!this.recurrencesRepo || !this.recurrenceSubscriptionsRepo) return;

    const subscriptions =
      await this.recurrenceSubscriptionsRepo.findActiveByUserId(userId);
    if (subscriptions.length === 0) return;

    const todayDate = getTodayWithoutTime();

    for (const subscription of subscriptions) {
      const accountType = subscription.recurrence.accountType;
      const calendarAccountType =
        accountType === RecurrenceAccountType.PAYABLE
          ? CalendarAccountType.PAYABLE
          : CalendarAccountType.RECEIVABLE;

      const [occurrences, existingEvents] = await Promise.all([
        this.recurrencesRepo.findFutureOpenOccurrencesForCalendar(
          subscription.organizationId,
          subscription.recurrenceId,
          accountType,
          todayDate
        ),
        this.reminderEventsRepo.findByUserAndRecurrenceId(
          subscription.organizationId,
          userId,
          subscription.recurrenceId,
          accountType
        ),
      ]);

      const existingInstallmentIds = new Set(
        existingEvents
          .map(event =>
            accountType === RecurrenceAccountType.PAYABLE
              ? event.payableInstallmentId
              : event.receivableInstallmentId
          )
          .filter((id): id is string => Boolean(id))
      );

      for (const occurrence of occurrences) {
        if (existingInstallmentIds.has(occurrence.installmentId)) continue;
        await this.reminderEventsRepo.create({
          organizationId: subscription.organizationId,
          userId,
          accountType: calendarAccountType,
          payableInstallmentId:
            calendarAccountType === CalendarAccountType.PAYABLE
              ? occurrence.installmentId
              : null,
          receivableInstallmentId:
            calendarAccountType === CalendarAccountType.RECEIVABLE
              ? occurrence.installmentId
              : null,
          reminderHour: subscription.reminderHour,
          offsetsMinutes: subscription.offsetsMinutes,
          method: subscription.method,
          syncStatus: CalendarSyncStatus.PENDING,
        });
      }
    }
  }

  private async loadAccountWithInstallments(
    organizationId: string,
    accountType: CalendarAccountType,
    accountId: string
  ): Promise<{
    account: AccountContextForCalendar;
    installments: InstallmentSnapshotForCalendar[];
  } | null> {
    const org = await this.organizationsRepo.findById(organizationId);
    if (!org) return null;

    if (accountType === CalendarAccountType.PAYABLE) {
      const payable = await this.payablesRepo.findByIdWithCompleteDetails(
        accountId,
        organizationId
      );
      if (!payable) return null;
      return {
        account: {
          organizationId,
          organizationName: org.name,
          accountId: payable.id,
          accountType: CalendarAccountType.PAYABLE,
          counterpartyName: payable.vendor.name,
          categoryName: payable.category?.name ?? null,
          accountNotes: payable.notes ?? null,
        },
        installments: payable.installments.map(inst => ({
          id: inst.id,
          installmentNumber: inst.installmentNumber,
          totalInstallments: inst.totalInstallments,
          amount: Number(inst.amount),
          settledAmount: Number(inst.paidAmount),
          dueDate: inst.dueDate,
          status: inst.status,
          notes: inst.notes,
        })),
      };
    }

    const receivable = await this.receivablesRepo.findByIdForDetail(
      accountId,
      organizationId
    );
    if (!receivable) return null;
    return {
      account: {
        organizationId,
        organizationName: org.name,
        accountId: receivable.id,
        accountType: CalendarAccountType.RECEIVABLE,
        counterpartyName: receivable.customer.name,
        categoryName: receivable.category?.name ?? null,
        accountNotes: receivable.notes ?? null,
      },
      installments: receivable.installments.map(inst => ({
        id: inst.id,
        installmentNumber: inst.installmentNumber,
        totalInstallments: inst.totalInstallments,
        amount: Number(inst.amount),
        settledAmount: Number(inst.receivedAmount),
        dueDate: inst.dueDate,
        status: inst.status,
        notes: inst.notes,
      })),
    };
  }

  async syncPayableInstallments(
    organizationId: string,
    payableInstallmentIds: string[]
  ): Promise<void> {
    if (payableInstallmentIds.length === 0) return;
    const records = await this.reminderEventsRepo.findByPayableInstallmentIds(
      organizationId,
      payableInstallmentIds
    );
    await this.syncContextRecords(records);

    if (this.recurrencesRepo && this.recurrenceSubscriptionsRepo) {
      const recurrenceIds =
        await this.recurrencesRepo.findRecurrenceIdsByInstallmentIds(
          organizationId,
          RecurrenceAccountType.PAYABLE,
          payableInstallmentIds
        );
      for (const recurrenceId of recurrenceIds) {
        await this.propagateNewRecurrenceOccurrences(
          organizationId,
          recurrenceId
        );
      }
    }
  }

  async syncReceivableInstallments(
    organizationId: string,
    receivableInstallmentIds: string[]
  ): Promise<void> {
    if (receivableInstallmentIds.length === 0) return;
    const records =
      await this.reminderEventsRepo.findByReceivableInstallmentIds(
        organizationId,
        receivableInstallmentIds
      );
    await this.syncContextRecords(records);

    if (this.recurrencesRepo && this.recurrenceSubscriptionsRepo) {
      const recurrenceIds =
        await this.recurrencesRepo.findRecurrenceIdsByInstallmentIds(
          organizationId,
          RecurrenceAccountType.RECEIVABLE,
          receivableInstallmentIds
        );
      for (const recurrenceId of recurrenceIds) {
        await this.propagateNewRecurrenceOccurrences(
          organizationId,
          recurrenceId
        );
      }
    }
  }

  async syncPayable(organizationId: string, payableId: string): Promise<void> {
    const records = await this.reminderEventsRepo.findByPayableId(
      organizationId,
      payableId
    );
    await this.syncContextRecords(records);
    await this.ensureSubscribedRecurrenceAccountSynced(
      organizationId,
      CalendarAccountType.PAYABLE,
      payableId
    );
  }

  async syncReceivable(
    organizationId: string,
    receivableId: string
  ): Promise<void> {
    const records = await this.reminderEventsRepo.findByReceivableId(
      organizationId,
      receivableId
    );
    await this.syncContextRecords(records);
    await this.ensureSubscribedRecurrenceAccountSynced(
      organizationId,
      CalendarAccountType.RECEIVABLE,
      receivableId
    );
  }

  async captureEventsBeforePayableDelete(
    organizationId: string,
    payableId: string
  ): Promise<Array<{ userId: string; googleEventId: string }>> {
    const records = await this.reminderEventsRepo.findByPayableId(
      organizationId,
      payableId
    );
    return records
      .filter(r => Boolean(r.googleEventId))
      .map(r => ({ userId: r.userId, googleEventId: r.googleEventId! }));
  }

  async captureEventsBeforeReceivableDelete(
    organizationId: string,
    receivableId: string
  ): Promise<Array<{ userId: string; googleEventId: string }>> {
    const records = await this.reminderEventsRepo.findByReceivableId(
      organizationId,
      receivableId
    );
    return records
      .filter(r => Boolean(r.googleEventId))
      .map(r => ({ userId: r.userId, googleEventId: r.googleEventId! }));
  }

  async captureEventsBeforePayableInstallmentDelete(
    organizationId: string,
    payableInstallmentId: string
  ): Promise<Array<{ userId: string; googleEventId: string }>> {
    const records = await this.reminderEventsRepo.findByPayableInstallmentIds(
      organizationId,
      [payableInstallmentId]
    );
    return records
      .filter(r => Boolean(r.googleEventId))
      .map(r => ({ userId: r.userId, googleEventId: r.googleEventId! }));
  }

  async captureEventsBeforeReceivableInstallmentDelete(
    organizationId: string,
    receivableInstallmentId: string
  ): Promise<Array<{ userId: string; googleEventId: string }>> {
    const records =
      await this.reminderEventsRepo.findByReceivableInstallmentIds(
        organizationId,
        [receivableInstallmentId]
      );
    return records
      .filter(r => Boolean(r.googleEventId))
      .map(r => ({ userId: r.userId, googleEventId: r.googleEventId! }));
  }

  async deleteCapturedEvents(
    captured: Array<{ userId: string; googleEventId: string }>
  ): Promise<void> {
    if (captured.length === 0) return;

    const userIds = Array.from(new Set(captured.map(c => c.userId)));
    const connections = await this.connectionsRepo.findByUserIds(userIds);
    const connectionByUser = new Map(connections.map(c => [c.userId, c]));

    await this.runWithConcurrency(
      captured,
      MAX_CONCURRENT_GOOGLE_CALLS,
      async item => {
        const connection = connectionByUser.get(item.userId);
        if (!connection) return;
        try {
          const accessToken =
            await this.oauthService.ensureValidAccessToken(connection);
          await this.apiClient.deleteEvent(
            accessToken,
            connection.calendarId,
            item.googleEventId
          );
        } catch (error) {
          this.logger.warn(
            `Falha ao remover evento ${item.googleEventId} no Google Calendar: ${(error as Error).message}`
          );
        }
      }
    );
  }

  async validateAndReconcileConnection(
    userId: string
  ): Promise<GoogleCalendarValidationResponse> {
    const validation = await this.oauthService.validateConnection(userId);
    const checkedAt = new Date().toISOString();

    if (
      validation.outcome === 'DISCONNECTED' ||
      validation.outcome === 'REAUTH_REQUIRED' ||
      validation.outcome === 'TRANSIENT_ERROR' ||
      !validation.connection ||
      !validation.accessToken
    ) {
      return {
        status: await this.oauthService.getStatus(userId),
        validation: {
          outcome: validation.outcome,
          message: validation.message,
          tokenRecovered: validation.tokenRecovered,
          calendarRecreated: validation.calendarRecreated,
          calendarNameSynced: validation.calendarNameSynced,
          reconciledCount: 0,
          recreatedEventsCount: 0,
          cleanedOrphanCount: 0,
          failedReconcileCount: 0,
          checkedAt,
        },
      };
    }

    const reconcileSummary = await this.reconcileUserReminders(
      validation.connection,
      validation.accessToken,
      { calendarRecreated: validation.calendarRecreated }
    );

    const hasReconciledChanges =
      reconcileSummary.reconciledCount > 0 ||
      reconcileSummary.cleanedOrphanCount > 0 ||
      reconcileSummary.failedReconcileCount > 0;

    const finalOutcome =
      validation.outcome === 'RECOVERED' || hasReconciledChanges
        ? 'RECOVERED'
        : 'HEALTHY';

    const message = this.buildValidationSummaryMessage({
      tokenRecovered: validation.tokenRecovered,
      calendarRecreated: validation.calendarRecreated,
      calendarNameSynced: validation.calendarNameSynced,
      calendarName: validation.connection.calendarName,
      ...reconcileSummary,
    });

    return {
      status: await this.oauthService.getStatus(userId),
      validation: {
        outcome: finalOutcome,
        message,
        tokenRecovered: validation.tokenRecovered,
        calendarRecreated: validation.calendarRecreated,
        calendarNameSynced: validation.calendarNameSynced,
        ...reconcileSummary,
        checkedAt,
      },
    };
  }

  async reconcileUserReminders(
    connection: UserGoogleCalendarConnection,
    accessToken: string,
    options: { calendarRecreated?: boolean } = {}
  ): Promise<{
    reconciledCount: number;
    recreatedEventsCount: number;
    cleanedOrphanCount: number;
    failedReconcileCount: number;
  }> {
    await this.ensureMissingEventsForUserSubscriptions(connection.userId);

    const records = await this.reminderEventsRepo.findAllWithContextByUserId(
      connection.userId
    );
    if (records.length === 0) {
      return {
        reconciledCount: 0,
        recreatedEventsCount: 0,
        cleanedOrphanCount: 0,
        failedReconcileCount: 0,
      };
    }

    let remoteEventIds: Set<string> | null = null;
    if (!options.calendarRecreated) {
      try {
        remoteEventIds = await this.apiClient.listCalendarEventIds(
          accessToken,
          connection.calendarId
        );
      } catch (error) {
        this.logger.warn(
          `Falha ao listar eventos remotos da agenda ${connection.calendarId} durante reconciliação: ${(error as Error).message}`
        );
      }
    }

    const orphanPaidIds: string[] = [];
    const toSync: Array<{
      record: CalendarReminderEventWithContext;
      account: AccountContextForCalendar;
      installment: InstallmentSnapshotForCalendar;
      shouldRecreate: boolean;
    }> = [];

    for (const record of records) {
      const extracted = this.extractAccountAndInstallment(record);
      if (!extracted) {
        orphanPaidIds.push(record.id);
        continue;
      }

      const isPaid = extracted.installment.status === AccountStatus.PAID;
      const isRemoteMissing =
        Boolean(options.calendarRecreated) ||
        !record.googleEventId ||
        (remoteEventIds !== null && !remoteEventIds.has(record.googleEventId));

      if (isPaid) {
        if (isRemoteMissing) {
          orphanPaidIds.push(record.id);
        } else if (record.syncStatus !== CalendarSyncStatus.SYNCED) {
          toSync.push({
            record,
            account: extracted.account,
            installment: extracted.installment,
            shouldRecreate: false,
          });
        }
        continue;
      }

      if (isRemoteMissing || record.syncStatus !== CalendarSyncStatus.SYNCED) {
        toSync.push({
          record,
          account: extracted.account,
          installment: extracted.installment,
          shouldRecreate: isRemoteMissing,
        });
      }
    }

    if (orphanPaidIds.length > 0) {
      await this.reminderEventsRepo.deleteByIds(orphanPaidIds);
    }

    let reconciledCount = 0;
    let recreatedEventsCount = 0;
    let failedReconcileCount = 0;

    await this.runWithConcurrency(
      toSync,
      MAX_CONCURRENT_GOOGLE_CALLS,
      async item => {
        const recordForSync = item.shouldRecreate
          ? { ...item.record, googleEventId: null }
          : item.record;
        const outcome = await this.syncSingleRecord(
          connection,
          recordForSync,
          item.account,
          item.installment
        );
        if (outcome === 'SYNCED') {
          reconciledCount += 1;
          if (item.shouldRecreate) {
            recreatedEventsCount += 1;
          }
        } else {
          failedReconcileCount += 1;
        }
      }
    );

    return {
      reconciledCount,
      recreatedEventsCount,
      cleanedOrphanCount: orphanPaidIds.length,
      failedReconcileCount,
    };
  }

  private buildValidationSummaryMessage(summary: {
    tokenRecovered: boolean;
    calendarRecreated: boolean;
    calendarNameSynced: boolean;
    calendarName: string;
    reconciledCount: number;
    recreatedEventsCount: number;
    cleanedOrphanCount: number;
    failedReconcileCount: number;
  }): string | null {
    const parts: string[] = [];
    if (summary.tokenRecovered) {
      parts.push('conexão restaurada automaticamente');
    }
    if (summary.calendarRecreated) {
      parts.push(`agenda "${summary.calendarName}" recriada automaticamente`);
    }
    if (summary.calendarNameSynced) {
      parts.push(`nome da agenda atualizado para "${summary.calendarName}"`);
    }
    if (summary.reconciledCount > 0) {
      parts.push(
        `${summary.reconciledCount} lembrete${summary.reconciledCount > 1 ? 's' : ''} ressincronizado${summary.reconciledCount > 1 ? 's' : ''}`
      );
    }
    if (summary.cleanedOrphanCount > 0) {
      parts.push(
        `${summary.cleanedOrphanCount} vínculo${summary.cleanedOrphanCount > 1 ? 's' : ''} antigo${summary.cleanedOrphanCount > 1 ? 's' : ''} quitado${summary.cleanedOrphanCount > 1 ? 's' : ''} limpo${summary.cleanedOrphanCount > 1 ? 's' : ''}`
      );
    }
    if (summary.failedReconcileCount > 0) {
      parts.push(
        `${summary.failedReconcileCount} lembrete${summary.failedReconcileCount > 1 ? 's' : ''} não pôde${summary.failedReconcileCount > 1 ? 'ram' : ''} ser ressincronizado${summary.failedReconcileCount > 1 ? 's' : ''}`
      );
    }
    if (parts.length === 0) {
      return null;
    }
    const joined = parts.join('; ');
    return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}.`;
  }

  async retryReminder(
    reminderId: string,
    userId: string,
    organizationId: string
  ): Promise<{
    id: string;
    syncStatus: CalendarSyncStatus;
    lastError: string | null;
  }> {
    const record = await this.reminderEventsRepo.findByIdForUserAndOrg(
      reminderId,
      userId,
      organizationId
    );

    if (!record) {
      throw new NotFoundException('Lembrete do Google Calendar não encontrado');
    }

    await this.syncContextRecords([record]);

    const updated = await this.reminderEventsRepo.findByIdForUserAndOrg(
      reminderId,
      userId,
      organizationId
    );

    return {
      id: record.id,
      syncStatus: updated?.syncStatus ?? CalendarSyncStatus.FAILED,
      lastError: updated?.lastError ?? null,
    };
  }

  buildEventPayload(
    record: CalendarReminderEvent,
    account: AccountContextForCalendar,
    installment: InstallmentSnapshotForCalendar,
    timeZone: string
  ): GoogleCalendarEventPayload {
    const isPaid = installment.status === AccountStatus.PAID;
    const isPartial = installment.status === AccountStatus.PARTIAL;
    const remaining = Math.max(0, installment.amount - installment.settledAmount);
    const actionLabel =
      account.accountType === CalendarAccountType.PAYABLE ? 'Pagar' : 'Receber';
    const installmentSuffix =
      installment.totalInstallments > 1
        ? ` (${installment.installmentNumber}/${installment.totalInstallments})`
        : '';

    const formattedTotal = this.formatBrl(installment.amount);
    const formattedRemaining = this.formatBrl(remaining);
    const amountLabel = isPartial
      ? `Restante ${formattedRemaining} de ${formattedTotal}`
      : formattedTotal;

    const baseTitle = `[${account.organizationName}] ${actionLabel}: ${account.counterpartyName}${installmentSuffix} — ${amountLabel}`;
    const summary = isPaid ? `[PAGO] ${baseTitle}` : baseTitle;

    const frontendBase = stripTrailingSlashes(
      this.configService.get<string>('FRONTEND_URL')?.trim() ||
        'http://localhost:5173'
    );
    const routeSegment =
      account.accountType === CalendarAccountType.PAYABLE
        ? 'payables'
        : 'receivables';

    const descriptionLines = [
      `Organização: ${account.organizationName}`,
      `${account.accountType === CalendarAccountType.PAYABLE ? 'Fornecedor' : 'Cliente'}: ${account.counterpartyName}`,
      `Parcela: ${installment.installmentNumber}/${installment.totalInstallments}`,
      `Valor: ${formattedTotal}`,
      ...(isPartial ? [`Saldo restante: ${formattedRemaining}`] : []),
      ...(isPaid ? ['Status: Quitado'] : []),
      ...(account.categoryName ? [`Categoria: ${account.categoryName}`] : []),
      ...(installment.notes || account.accountNotes
        ? [`Observações: ${installment.notes || account.accountNotes}`]
        : []),
      `Abrir no PayTrack: ${frontendBase}/${routeSegment}`,
    ];

    const { startDateTime, endDateTime } = this.buildEventInterval(
      installment.dueDate,
      record.reminderHour
    );

    const overrides: GoogleCalendarReminderOverride[] = isPaid
      ? []
      : this.buildOverrides(record.offsetsMinutes, record.method);

    return {
      summary,
      description: descriptionLines.join('\n'),
      start: { dateTime: startDateTime, timeZone },
      end: { dateTime: endDateTime, timeZone },
      reminders: {
        useDefault: false,
        overrides,
      },
      extendedProperties: {
        private: {
          paytrackOrganizationId: account.organizationId,
          paytrackAccountType: account.accountType,
          paytrackAccountId: account.accountId,
          paytrackInstallmentId: installment.id,
        },
      },
    };
  }

  private async syncContextRecords(
    records: CalendarReminderEventWithContext[]
  ): Promise<void> {
    if (records.length === 0) return;

    const userIds = Array.from(new Set(records.map(r => r.userId)));
    const connections = await this.connectionsRepo.findByUserIds(userIds);
    const connectionByUser = new Map(connections.map(c => [c.userId, c]));

    await this.runWithConcurrency(
      records,
      MAX_CONCURRENT_GOOGLE_CALLS,
      async record => {
        const connection = connectionByUser.get(record.userId);
        if (!connection) {
          await this.reminderEventsRepo.updateSyncState(record.id, {
            syncStatus: CalendarSyncStatus.REAUTH_REQUIRED,
            lastError: 'Google Calendar desconectado.',
          });
          return;
        }

        const extracted = this.extractAccountAndInstallment(record);
        if (!extracted) return;

        await this.syncSingleRecord(
          connection,
          record,
          extracted.account,
          extracted.installment
        );
      }
    );
  }

  private async syncSingleRecord(
    connection: UserGoogleCalendarConnection,
    record: CalendarReminderEvent,
    account: AccountContextForCalendar,
    installment: InstallmentSnapshotForCalendar
  ): Promise<'SYNCED' | 'FAILED' | 'REAUTH_REQUIRED'> {
    try {
      const accessToken =
        await this.oauthService.ensureValidAccessToken(connection);
      const payload = this.buildEventPayload(
        record,
        account,
        installment,
        connection.timeZone
      );

      let calendarId = connection.calendarId;
      let eventId = record.googleEventId;

      if (eventId) {
        try {
          await this.apiClient.patchEvent(
            accessToken,
            calendarId,
            eventId,
            payload
          );
        } catch (error) {
          if (error instanceof GoogleCalendarApiError && error.isNotFound) {
            const inserted = await this.insertWithCalendarRecovery(
              connection,
              accessToken,
              calendarId,
              payload
            );
            eventId = inserted.eventId;
            calendarId = inserted.calendarId;
          } else {
            throw error;
          }
        }
      } else {
        const inserted = await this.insertWithCalendarRecovery(
          connection,
          accessToken,
          calendarId,
          payload
        );
        eventId = inserted.eventId;
        calendarId = inserted.calendarId;
      }

      connection.calendarId = calendarId;

      await this.reminderEventsRepo.updateSyncState(record.id, {
        googleEventId: eventId,
        syncStatus: CalendarSyncStatus.SYNCED,
        lastError: null,
        lastSyncedAt: new Date(),
      });

      return 'SYNCED';
    } catch (error) {
      const isReauth =
        error instanceof GoogleCalendarApiError && error.isInvalidGrant;
      const syncStatus = isReauth
        ? CalendarSyncStatus.REAUTH_REQUIRED
        : CalendarSyncStatus.FAILED;
      const message =
        (error as Error).message || 'Falha ao sincronizar com Google Calendar';

      await this.reminderEventsRepo.updateSyncState(record.id, {
        syncStatus,
        lastError: message.slice(0, 500),
      });

      this.logger.warn(
        `Falha ao sincronizar lembrete ${record.id} (${syncStatus}): ${message}`
      );

      return isReauth ? 'REAUTH_REQUIRED' : 'FAILED';
    }
  }

  private async insertWithCalendarRecovery(
    connection: UserGoogleCalendarConnection,
    accessToken: string,
    calendarId: string,
    payload: GoogleCalendarEventPayload
  ): Promise<{ eventId: string; calendarId: string }> {
    try {
      const created = await this.apiClient.insertEvent(
        accessToken,
        calendarId,
        payload
      );
      return { eventId: created.id, calendarId };
    } catch (error) {
      if (error instanceof GoogleCalendarApiError && error.isNotFound) {
        const newCalendarId = await this.oauthService.recreateDedicatedCalendar(
          connection,
          accessToken
        );
        const created = await this.apiClient.insertEvent(
          accessToken,
          newCalendarId,
          payload
        );
        return { eventId: created.id, calendarId: newCalendarId };
      }
      throw error;
    }
  }

  private extractAccountAndInstallment(
    record: CalendarReminderEventWithContext
  ): {
    account: AccountContextForCalendar;
    installment: InstallmentSnapshotForCalendar;
  } | null {
    if (record.payableInstallment) {
      const inst = record.payableInstallment;
      return {
        account: {
          organizationId: record.organizationId,
          organizationName: record.organization.name,
          accountId: inst.payable.id,
          accountType: CalendarAccountType.PAYABLE,
          counterpartyName: inst.payable.vendor.name,
          categoryName: inst.payable.category?.name ?? null,
          accountNotes: inst.payable.notes ?? null,
        },
        installment: {
          id: inst.id,
          installmentNumber: inst.installmentNumber,
          totalInstallments: inst.totalInstallments,
          amount: Number(inst.amount),
          settledAmount: Number(inst.paidAmount),
          dueDate: inst.dueDate,
          status: inst.status,
          notes: inst.notes,
        },
      };
    }

    if (record.receivableInstallment) {
      const inst = record.receivableInstallment;
      return {
        account: {
          organizationId: record.organizationId,
          organizationName: record.organization.name,
          accountId: inst.receivable.id,
          accountType: CalendarAccountType.RECEIVABLE,
          counterpartyName: inst.receivable.customer.name,
          categoryName: inst.receivable.category?.name ?? null,
          accountNotes: inst.receivable.notes ?? null,
        },
        installment: {
          id: inst.id,
          installmentNumber: inst.installmentNumber,
          totalInstallments: inst.totalInstallments,
          amount: Number(inst.amount),
          settledAmount: Number(inst.receivedAmount),
          dueDate: inst.dueDate,
          status: inst.status,
          notes: inst.notes,
        },
      };
    }

    return null;
  }

  private buildEventInterval(
    dueDate: Date,
    reminderHour: string
  ): { startDateTime: string; endDateTime: string } {
    const yyyy = dueDate.getUTCFullYear();
    const mm = String(dueDate.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dueDate.getUTCDate()).padStart(2, '0');
    const [hourStr, minStr] = reminderHour.split(':');
    const startTotalMinutes = Number(hourStr) * 60 + Number(minStr);
    const endTotalMinutes = Math.min(
      23 * 60 + 59,
      startTotalMinutes + EVENT_DURATION_MINUTES
    );
    const endHour = String(Math.floor(endTotalMinutes / 60)).padStart(2, '0');
    const endMin = String(endTotalMinutes % 60).padStart(2, '0');

    return {
      startDateTime: `${yyyy}-${mm}-${dd}T${hourStr}:${minStr}:00`,
      endDateTime: `${yyyy}-${mm}-${dd}T${endHour}:${endMin}:00`,
    };
  }

  private buildOverrides(
    offsetsMinutes: number[],
    method: CalendarReminderMethod
  ): GoogleCalendarReminderOverride[] {
    const methods: Array<'popup' | 'email'> =
      method === CalendarReminderMethod.BOTH
        ? ['popup', 'email']
        : method === CalendarReminderMethod.EMAIL
          ? ['email']
          : ['popup'];

    const overrides: GoogleCalendarReminderOverride[] = [];
    for (const minutes of offsetsMinutes) {
      for (const m of methods) {
        if (overrides.length < 5) {
          overrides.push({ method: m, minutes });
        }
      }
    }
    return overrides;
  }

  private formatBrl(value: number): string {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(value);
  }

  private async runWithConcurrency<T>(
    items: T[],
    limit: number,
    worker: (item: T) => Promise<void>
  ): Promise<void> {
    let index = 0;
    const workers = Array.from(
      { length: Math.min(limit, items.length) },
      async () => {
        while (index < items.length) {
          const current = items[index++];
          await worker(current);
        }
      }
    );
    await Promise.all(workers);
  }
}
