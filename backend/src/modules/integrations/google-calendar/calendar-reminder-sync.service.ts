import {
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AccountStatus,
  CalendarAccountType,
  CalendarReminderEvent,
  CalendarReminderMethod,
  CalendarSyncStatus,
  GoogleCalendarConnectionStatus,
  UserGoogleCalendarConnection,
} from '../../../infrastructure/database/prisma-client';
import {
  CalendarReminderEventsRepository,
  CalendarReminderEventWithContext,
  GoogleCalendarConnectionsRepository,
  OrganizationsRepository,
  PayablesRepository,
  ReceivablesRepository,
} from '../../../infrastructure/database/repositories';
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
  ScheduleAccountCalendarRemindersDto,
  ScheduleAccountCalendarRemindersResult,
} from './dto/google-calendar.dto';
import { isOverdue } from '../../../shared/utils/date.utils';

const MAX_CONCURRENT_GOOGLE_CALLS = 4;
const EVENT_DURATION_MINUTES = 30;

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

  constructor(
    private readonly configService: ConfigService,
    private readonly connectionsRepo: GoogleCalendarConnectionsRepository,
    private readonly reminderEventsRepo: CalendarReminderEventsRepository,
    private readonly oauthService: GoogleCalendarOAuthService,
    private readonly apiClient: GoogleCalendarApiClient,
    private readonly payablesRepo: PayablesRepository,
    private readonly receivablesRepo: ReceivablesRepository,
    private readonly organizationsRepo: OrganizationsRepository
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
  }

  async syncPayable(organizationId: string, payableId: string): Promise<void> {
    const records = await this.reminderEventsRepo.findByPayableId(
      organizationId,
      payableId
    );
    await this.syncContextRecords(records);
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

    const frontendBase = (
      this.configService.get<string>('FRONTEND_URL')?.trim() ||
      'http://localhost:5173'
    ).replace(/\/+$/, '');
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
