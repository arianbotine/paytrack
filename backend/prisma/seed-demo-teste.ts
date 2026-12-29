import dotenv from 'dotenv';
import { randomUUID } from 'node:crypto';
import { Pool, PoolConfig } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  AccountStatus,
  AppointmentStatus,
  AuditAction,
  CategoryType,
  PaymentMethod,
  Prisma,
  PrismaClient,
  RecurrenceAccountType,
  RecurrenceEndType,
  RecurrenceFrequency,
  RecurrenceStatus,
} from '../src/generated/prisma/client';

const DEFAULT_TARGET_ORG_ID = 'fed63593-c70f-4a26-84dd-a7879ddf6221';
const EXPECTED_ORG_NAME = 'teste';
const TIME_ZONE = 'America/Sao_Paulo';
const SP_UTC_OFFSET_HOURS = 3;
const STRICT_SSL_MODES = new Set(['require', 'verify-ca', 'verify-full']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

type TxClient = Prisma.TransactionClient;

interface CliOptions {
  dryRun: boolean;
  confirmRemote: boolean;
  targetOrgId: string;
}

interface IsolationSnapshot {
  organizations: number;
  users: number;
  userOrganizations: number;
  customers: number;
  vendors: number;
  categories: number;
  tags: number;
  payables: number;
  payableInstallments: number;
  payableInstallmentItems: number;
  receivables: number;
  receivableInstallments: number;
  payments: number;
  paymentAllocations: number;
  accountRecurrences: number;
  schedulingAvailabilityRules: number;
  schedulingBlocks: number;
  appointments: number;
  calendarReminderEvents: number;
  organizationInviteCodes: number;
}

interface DateParts {
  year: number;
  month: number;
  day: number;
}

interface InstallmentSeedSpec {
  amount: number;
  dueDate: Date;
  paidAmount?: number;
  paymentDate?: Date;
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  paymentNotes?: string;
  notes?: string;
  tagIds?: string[];
  batchPaymentKey?: string;
  lineItems?: Array<{
    description: string;
    amount: number;
    categoryId?: string;
    tagIds?: string[];
    splitIndex?: number;
    splitTotal?: number;
    splitGroupId?: string;
  }>;
}

interface PayableSeedSpec {
  vendorId: string;
  categoryId: string;
  notes: string;
  tagIds?: string[];
  recurrenceId?: string;
  recurrenceOccurrenceIndex?: number;
  installments: InstallmentSeedSpec[];
}

interface ReceivableSeedSpec {
  customerId: string;
  categoryId: string;
  notes: string;
  tagIds?: string[];
  recurrenceId?: string;
  recurrenceOccurrenceIndex?: number;
  appointmentId?: string;
  installments: InstallmentSeedSpec[];
}

interface BatchPaymentAllocationItem {
  type: 'PAYABLE' | 'RECEIVABLE';
  installmentId: string;
  amount: number;
  paymentDate: Date;
  paymentMethod: PaymentMethod;
  reference: string;
  notes: string;
}

function parseCliOptions(): CliOptions {
  const args = new Set(process.argv.slice(2));
  return {
    dryRun: args.has('--dry-run'),
    confirmRemote:
      args.has('--confirm-remote') || process.env.CONFIRM_REMOTE_SEED === 'YES',
    targetOrgId: process.env.TARGET_ORG_ID?.trim() || DEFAULT_TARGET_ORG_ID,
  };
}

function resolveDatabaseUrl(): string {
  const hasDirectKey = Object.prototype.hasOwnProperty.call(
    process.env,
    'DIRECT_DATABASE_URL'
  );
  const hasDatabaseKey = Object.prototype.hasOwnProperty.call(
    process.env,
    'DATABASE_URL'
  );

  if (hasDirectKey && !process.env.DIRECT_DATABASE_URL?.trim()) {
    throw new Error(
      'DIRECT_DATABASE_URL foi informada vazia. Verifique se a variável do shell está preenchida antes de executar.'
    );
  }

  if (hasDatabaseKey && !process.env.DATABASE_URL?.trim()) {
    throw new Error(
      'DATABASE_URL foi informada vazia. Verifique se a variável do shell está preenchida antes de executar.'
    );
  }

  const explicitUrl =
    process.env.DIRECT_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (explicitUrl) {
    return explicitUrl;
  }

  dotenv.config();

  const envFileUrl =
    process.env.DIRECT_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim();
  if (!envFileUrl) {
    throw new Error(
      'DATABASE_URL (ou DIRECT_DATABASE_URL) não está configurada.'
    );
  }
  return envFileUrl;
}

function parseUrl(connectionString: string): URL {
  try {
    return new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL inválida.');
  }
}

function isLocalDatabase(connectionString: string): boolean {
  const host = parseUrl(connectionString).hostname.toLowerCase();
  return LOCAL_HOSTS.has(host);
}

function buildPoolConfig(connectionString: string): PoolConfig {
  const parsed = parseUrl(connectionString);
  const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
  const useSsl =
    sslMode !== 'disable' &&
    ((sslMode !== undefined && STRICT_SSL_MODES.has(sslMode)) ||
      process.env.DATABASE_SSL === 'true');

  return {
    connectionString,
    max: 3,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 30_000,
    ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {}),
  };
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

function toDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(roundCents(value).toFixed(2));
}

function getTodayInSaoPaulo(now: Date): DateParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const formatted = formatter.format(now);
  const [year, month, day] = formatted.split('-').map(Number);
  return { year, month, day };
}

function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day));
}

function addDaysUtc(base: Date, days: number): Date {
  return new Date(
    Date.UTC(
      base.getUTCFullYear(),
      base.getUTCMonth(),
      base.getUTCDate() + days
    )
  );
}

function addMonthsClampedUtc(
  base: Date,
  months: number,
  anchorDay: number
): Date {
  const totalMonths = base.getUTCFullYear() * 12 + base.getUTCMonth() + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const lastDay = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();
  return new Date(
    Date.UTC(targetYear, targetMonth, Math.min(anchorDay, lastDay))
  );
}

function spDateTime(baseDateUtc: Date, hour: number, minute: number = 0): Date {
  return new Date(
    Date.UTC(
      baseDateUtc.getUTCFullYear(),
      baseDateUtc.getUTCMonth(),
      baseDateUtc.getUTCDate(),
      hour + SP_UTC_OFFSET_HOURS,
      minute,
      0,
      0
    )
  );
}

function spDayStart(baseDateUtc: Date): Date {
  return spDateTime(baseDateUtc, 0, 0);
}

function spDayEnd(baseDateUtc: Date): Date {
  return spDateTime(addDaysUtc(baseDateUtc, 1), 0, 0);
}

function getMondayOfWeekUtc(dateUtc: Date): Date {
  const day = dateUtc.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return addDaysUtc(dateUtc, diffToMonday);
}

function resolveAccountStatus(total: number, settled: number): AccountStatus {
  const totalCents = Math.round(total * 100);
  const settledCents = Math.round(settled * 100);
  if (settledCents <= 0) {
    return AccountStatus.PENDING;
  }
  if (settledCents >= totalCents) {
    return AccountStatus.PAID;
  }
  return AccountStatus.PARTIAL;
}

async function captureOtherOrgsSnapshot(
  db: PrismaClient | TxClient,
  targetOrgId: string
): Promise<IsolationSnapshot> {
  const notTarget = { not: targetOrgId };
  const [
    organizations,
    users,
    userOrganizations,
    customers,
    vendors,
    categories,
    tags,
    payables,
    payableInstallments,
    payableInstallmentItems,
    receivables,
    receivableInstallments,
    payments,
    paymentAllocations,
    accountRecurrences,
    schedulingAvailabilityRules,
    schedulingBlocks,
    appointments,
    calendarReminderEvents,
    organizationInviteCodes,
  ] = await Promise.all([
    db.organization.count({ where: { id: notTarget } }),
    db.user.count(),
    db.userOrganization.count({ where: { organizationId: notTarget } }),
    db.customer.count({ where: { organizationId: notTarget } }),
    db.vendor.count({ where: { organizationId: notTarget } }),
    db.category.count({ where: { organizationId: notTarget } }),
    db.tag.count({ where: { organizationId: notTarget } }),
    db.payable.count({ where: { organizationId: notTarget } }),
    db.payableInstallment.count({ where: { organizationId: notTarget } }),
    db.payableInstallmentItem.count({ where: { organizationId: notTarget } }),
    db.receivable.count({ where: { organizationId: notTarget } }),
    db.receivableInstallment.count({ where: { organizationId: notTarget } }),
    db.payment.count({ where: { organizationId: notTarget } }),
    db.paymentAllocation.count({
      where: { payment: { organizationId: notTarget } },
    }),
    db.accountRecurrence.count({ where: { organizationId: notTarget } }),
    db.schedulingAvailabilityRule.count({
      where: { organizationId: notTarget },
    }),
    db.schedulingBlock.count({ where: { organizationId: notTarget } }),
    db.appointment.count({ where: { organizationId: notTarget } }),
    db.calendarReminderEvent.count({ where: { organizationId: notTarget } }),
    db.organizationInviteCode.count({
      where: { OR: [{ organizationId: null }, { organizationId: notTarget }] },
    }),
  ]);

  return {
    organizations,
    users,
    userOrganizations,
    customers,
    vendors,
    categories,
    tags,
    payables,
    payableInstallments,
    payableInstallmentItems,
    receivables,
    receivableInstallments,
    payments,
    paymentAllocations,
    accountRecurrences,
    schedulingAvailabilityRules,
    schedulingBlocks,
    appointments,
    calendarReminderEvents,
    organizationInviteCodes,
  };
}

function assertIsolationSnapshotsMatch(
  before: IsolationSnapshot,
  after: IsolationSnapshot
): void {
  const keys = Object.keys(before) as Array<keyof IsolationSnapshot>;
  const diffs = keys.filter(key => before[key] !== after[key]);
  if (diffs.length > 0) {
    const details = diffs
      .map(key => `${key}: antes=${before[key]}, depois=${after[key]}`)
      .join('; ');
    throw new Error(
      `ABORTADO: divergência detectada em dados de outras organizações (${details}). Transação revertida.`
    );
  }
}

async function cleanTargetOrganizationData(
  tx: TxClient,
  organizationId: string
): Promise<Record<string, number>> {
  const deleted: Record<string, number> = {};

  deleted.calendarReminderEvents = (
    await tx.calendarReminderEvent.deleteMany({ where: { organizationId } })
  ).count;
  deleted.recurrenceCalendarSubscriptions = (
    await tx.recurrenceCalendarSubscription.deleteMany({
      where: { organizationId },
    })
  ).count;
  deleted.paymentAllocations = (
    await tx.paymentAllocation.deleteMany({
      where: { payment: { organizationId } },
    })
  ).count;
  deleted.payments = (
    await tx.payment.deleteMany({ where: { organizationId } })
  ).count;
  deleted.payableInstallmentItemTags = (
    await tx.payableInstallmentItemTag.deleteMany({
      where: { payableInstallmentItem: { organizationId } },
    })
  ).count;
  deleted.payableInstallmentItems = (
    await tx.payableInstallmentItem.deleteMany({ where: { organizationId } })
  ).count;
  deleted.payableInstallmentTags = (
    await tx.payableInstallmentTag.deleteMany({
      where: { payableInstallment: { organizationId } },
    })
  ).count;
  deleted.payableTags = (
    await tx.payableTag.deleteMany({
      where: { payable: { organizationId } },
    })
  ).count;
  deleted.payableInstallments = (
    await tx.payableInstallment.deleteMany({ where: { organizationId } })
  ).count;
  deleted.payables = (
    await tx.payable.deleteMany({ where: { organizationId } })
  ).count;
  deleted.receivableInstallmentTags = (
    await tx.receivableInstallmentTag.deleteMany({
      where: { receivableInstallment: { organizationId } },
    })
  ).count;
  deleted.receivableTags = (
    await tx.receivableTag.deleteMany({
      where: { receivable: { organizationId } },
    })
  ).count;
  deleted.receivableInstallments = (
    await tx.receivableInstallment.deleteMany({ where: { organizationId } })
  ).count;
  deleted.receivables = (
    await tx.receivable.deleteMany({ where: { organizationId } })
  ).count;
  deleted.accountRecurrenceTags = (
    await tx.accountRecurrenceTag.deleteMany({
      where: { recurrence: { organizationId } },
    })
  ).count;
  deleted.accountRecurrences = (
    await tx.accountRecurrence.deleteMany({ where: { organizationId } })
  ).count;
  deleted.appointments = (
    await tx.appointment.deleteMany({ where: { organizationId } })
  ).count;
  deleted.schedulingBlocks = (
    await tx.schedulingBlock.deleteMany({ where: { organizationId } })
  ).count;
  deleted.schedulingAvailabilityRules = (
    await tx.schedulingAvailabilityRule.deleteMany({
      where: { organizationId },
    })
  ).count;
  deleted.auditLogs = (
    await tx.auditLog.deleteMany({ where: { organizationId } })
  ).count;
  deleted.tags = (await tx.tag.deleteMany({ where: { organizationId } })).count;
  deleted.categories = (
    await tx.category.deleteMany({ where: { organizationId } })
  ).count;
  deleted.customers = (
    await tx.customer.deleteMany({ where: { organizationId } })
  ).count;
  deleted.vendors = (
    await tx.vendor.deleteMany({ where: { organizationId } })
  ).count;

  return deleted;
}

async function createPayableWithInstallments(
  tx: TxClient,
  organizationId: string,
  spec: PayableSeedSpec,
  batchAllocations: Map<string, BatchPaymentAllocationItem[]>
): Promise<string> {
  const totalAmount = roundCents(
    spec.installments.reduce((sum, item) => sum + item.amount, 0)
  );
  const totalPaid = roundCents(
    spec.installments.reduce((sum, item) => sum + (item.paidAmount ?? 0), 0)
  );
  const status = resolveAccountStatus(totalAmount, totalPaid);

  const payable = await tx.payable.create({
    data: {
      organizationId,
      vendorId: spec.vendorId,
      categoryId: spec.categoryId,
      amount: toDecimal(totalAmount),
      paidAmount: toDecimal(totalPaid),
      status,
      notes: spec.notes,
      totalInstallments: spec.installments.length,
      recurrenceId: spec.recurrenceId ?? null,
      recurrenceOccurrenceIndex: spec.recurrenceOccurrenceIndex ?? null,
    },
  });

  if (spec.tagIds && spec.tagIds.length > 0) {
    await tx.payableTag.createMany({
      data: spec.tagIds.map(tagId => ({ payableId: payable.id, tagId })),
    });
  }

  for (let idx = 0; idx < spec.installments.length; idx++) {
    const inst = spec.installments[idx];
    const paidAmount = roundCents(inst.paidAmount ?? 0);
    const instStatus = resolveAccountStatus(inst.amount, paidAmount);

    const createdInst = await tx.payableInstallment.create({
      data: {
        payableId: payable.id,
        organizationId,
        installmentNumber: idx + 1,
        totalInstallments: spec.installments.length,
        amount: toDecimal(inst.amount),
        paidAmount: toDecimal(paidAmount),
        dueDate: inst.dueDate,
        status: instStatus,
        notes: inst.notes ?? null,
      },
    });

    if (inst.tagIds && inst.tagIds.length > 0) {
      await tx.payableInstallmentTag.createMany({
        data: inst.tagIds.map(tagId => ({
          payableInstallmentId: createdInst.id,
          tagId,
        })),
      });
    }

    if (inst.lineItems && inst.lineItems.length > 0) {
      const itemsSum = roundCents(
        inst.lineItems.reduce((sum, li) => sum + li.amount, 0)
      );
      if (Math.round(itemsSum * 100) !== Math.round(inst.amount * 100)) {
        throw new Error(
          `Soma dos itens (${itemsSum}) difere do valor da parcela (${inst.amount}) em "${spec.notes}".`
        );
      }

      for (let liIdx = 0; liIdx < inst.lineItems.length; liIdx++) {
        const li = inst.lineItems[liIdx];
        const createdItem = await tx.payableInstallmentItem.create({
          data: {
            payableInstallmentId: createdInst.id,
            organizationId,
            categoryId: li.categoryId ?? null,
            description: li.description,
            amount: toDecimal(li.amount),
            sortOrder: liIdx + 1,
            splitIndex: li.splitIndex ?? null,
            splitTotal: li.splitTotal ?? null,
            splitGroupId: li.splitGroupId ?? null,
          },
        });

        if (li.tagIds && li.tagIds.length > 0) {
          await tx.payableInstallmentItemTag.createMany({
            data: li.tagIds.map(tagId => ({
              payableInstallmentItemId: createdItem.id,
              tagId,
            })),
          });
        }
      }
    }

    if (paidAmount > 0) {
      const paymentDate = inst.paymentDate ?? spDateTime(inst.dueDate, 14, 30);
      const paymentMethod = inst.paymentMethod ?? PaymentMethod.PIX;

      if (inst.batchPaymentKey) {
        const group = batchAllocations.get(inst.batchPaymentKey) ?? [];
        group.push({
          type: 'PAYABLE',
          installmentId: createdInst.id,
          amount: paidAmount,
          paymentDate,
          paymentMethod,
          reference: inst.paymentReference ?? 'LOTE-PGTO-001',
          notes: inst.paymentNotes ?? 'Pagamento consolidado em lote',
        });
        batchAllocations.set(inst.batchPaymentKey, group);
      } else {
        await tx.payment.create({
          data: {
            organizationId,
            amount: toDecimal(paidAmount),
            paymentDate,
            paymentMethod,
            reference: inst.paymentReference ?? null,
            notes: inst.paymentNotes ?? null,
            allocations: {
              create: {
                payableInstallmentId: createdInst.id,
                amount: toDecimal(paidAmount),
              },
            },
          },
        });
      }
    }
  }

  return payable.id;
}

async function createReceivableWithInstallments(
  tx: TxClient,
  organizationId: string,
  spec: ReceivableSeedSpec,
  batchAllocations: Map<string, BatchPaymentAllocationItem[]>
): Promise<string> {
  const totalAmount = roundCents(
    spec.installments.reduce((sum, item) => sum + item.amount, 0)
  );
  const totalReceived = roundCents(
    spec.installments.reduce((sum, item) => sum + (item.paidAmount ?? 0), 0)
  );
  const status = resolveAccountStatus(totalAmount, totalReceived);

  const receivable = await tx.receivable.create({
    data: {
      organizationId,
      customerId: spec.customerId,
      categoryId: spec.categoryId,
      amount: toDecimal(totalAmount),
      receivedAmount: toDecimal(totalReceived),
      status,
      notes: spec.notes,
      totalInstallments: spec.installments.length,
      recurrenceId: spec.recurrenceId ?? null,
      recurrenceOccurrenceIndex: spec.recurrenceOccurrenceIndex ?? null,
      appointmentId: spec.appointmentId ?? null,
    },
  });

  if (spec.tagIds && spec.tagIds.length > 0) {
    await tx.receivableTag.createMany({
      data: spec.tagIds.map(tagId => ({ receivableId: receivable.id, tagId })),
    });
  }

  for (let idx = 0; idx < spec.installments.length; idx++) {
    const inst = spec.installments[idx];
    const receivedAmount = roundCents(inst.paidAmount ?? 0);
    const instStatus = resolveAccountStatus(inst.amount, receivedAmount);

    const createdInst = await tx.receivableInstallment.create({
      data: {
        receivableId: receivable.id,
        organizationId,
        installmentNumber: idx + 1,
        totalInstallments: spec.installments.length,
        amount: toDecimal(inst.amount),
        receivedAmount: toDecimal(receivedAmount),
        dueDate: inst.dueDate,
        status: instStatus,
        notes: inst.notes ?? null,
      },
    });

    if (inst.tagIds && inst.tagIds.length > 0) {
      await tx.receivableInstallmentTag.createMany({
        data: inst.tagIds.map(tagId => ({
          receivableInstallmentId: createdInst.id,
          tagId,
        })),
      });
    }

    if (receivedAmount > 0) {
      const paymentDate = inst.paymentDate ?? spDateTime(inst.dueDate, 11, 15);
      const paymentMethod = inst.paymentMethod ?? PaymentMethod.PIX;

      if (inst.batchPaymentKey) {
        const group = batchAllocations.get(inst.batchPaymentKey) ?? [];
        group.push({
          type: 'RECEIVABLE',
          installmentId: createdInst.id,
          amount: receivedAmount,
          paymentDate,
          paymentMethod,
          reference: inst.paymentReference ?? 'LOTE-REC-001',
          notes: inst.paymentNotes ?? 'Recebimento consolidado em lote',
        });
        batchAllocations.set(inst.batchPaymentKey, group);
      } else {
        await tx.payment.create({
          data: {
            organizationId,
            amount: toDecimal(receivedAmount),
            paymentDate,
            paymentMethod,
            reference: inst.paymentReference ?? null,
            notes: inst.paymentNotes ?? null,
            allocations: {
              create: {
                receivableInstallmentId: createdInst.id,
                amount: toDecimal(receivedAmount),
              },
            },
          },
        });
      }
    }
  }

  return receivable.id;
}

async function flushBatchPayments(
  tx: TxClient,
  organizationId: string,
  batchAllocations: Map<string, BatchPaymentAllocationItem[]>
): Promise<void> {
  for (const [, items] of batchAllocations) {
    if (items.length === 0) {
      continue;
    }
    const first = items[0];
    const total = roundCents(items.reduce((sum, item) => sum + item.amount, 0));

    await tx.payment.create({
      data: {
        organizationId,
        amount: toDecimal(total),
        paymentDate: first.paymentDate,
        paymentMethod: first.paymentMethod,
        reference: first.reference,
        notes: first.notes,
        allocations: {
          create: items.map(item => ({
            payableInstallmentId:
              item.type === 'PAYABLE' ? item.installmentId : null,
            receivableInstallmentId:
              item.type === 'RECEIVABLE' ? item.installmentId : null,
            amount: toDecimal(item.amount),
          })),
        },
      },
    });
  }
}

async function seedDemoData(
  tx: TxClient,
  organizationId: string,
  now: Date
): Promise<Record<string, number>> {
  const todayParts = getTodayInSaoPaulo(now);
  const today = utcDate(todayParts.year, todayParts.month, todayParts.day);
  const thisMonday = getMondayOfWeekUtc(today);
  const lastMonday = addDaysUtc(thisMonday, -7);
  const nextMonday = addDaysUtc(thisMonday, 7);
  const twoWeeksMonday = addDaysUtc(thisMonday, 14);
  const batchAllocations = new Map<string, BatchPaymentAllocationItem[]>();

  await tx.organization.update({
    where: { id: organizationId },
    data: {
      schedulingEnabled: true,
      schedulingDefaultDurationMinutes: 60,
      schedulingTimeZone: TIME_ZONE,
      notificationLeadDays: 7,
      showOverdueNotifications: true,
    },
  });

  const sampleMembership = await tx.userOrganization.findFirst({
    where: { organizationId, isActive: true },
    select: { userId: true },
    orderBy: { createdAt: 'asc' },
  });

  const payableCategoryDefs = [
    {
      key: 'aluguel',
      name: 'Aluguel e Condomínio',
      color: '#EF4444',
      description: 'Locação da clínica, condomínio e IPTU',
      isActive: true,
    },
    {
      key: 'utilidades',
      name: 'Energia, Água e Internet',
      color: '#F59E0B',
      description: 'Contas de consumo e telecomunicações',
      isActive: true,
    },
    {
      key: 'folha',
      name: 'Folha e Pró-labore',
      color: '#8B5CF6',
      description: 'Salários, encargos e retiradas',
      isActive: true,
    },
    {
      key: 'software',
      name: 'Software e Assinaturas',
      color: '#3B82F6',
      description: 'Sistemas em nuvem, licenças e ferramentas digitais',
      isActive: true,
    },
    {
      key: 'insumos',
      name: 'Insumos e Materiais',
      color: '#10B981',
      description: 'Materiais clínicos, descartáveis e suprimentos',
      isActive: true,
    },
    {
      key: 'marketing',
      name: 'Marketing e Tráfego',
      color: '#EC4899',
      description: 'Anúncios, gestão de redes sociais e branding',
      isActive: true,
    },
    {
      key: 'cartao',
      name: 'Cartão Corporativo',
      color: '#6366F1',
      description: 'Faturas mensais do cartão empresarial',
      isActive: true,
    },
    {
      key: 'impostos',
      name: 'Impostos e Contabilidade',
      color: '#64748B',
      description: 'DAS, tributos municipais e honorários contábeis',
      isActive: true,
    },
    {
      key: 'manutencao',
      name: 'Manutenção e Estrutura',
      color: '#14B8A6',
      description: 'Equipamentos, reformas e manutenção preventiva',
      isActive: true,
    },
    {
      key: 'eventosAntigos',
      name: 'Eventos Antigos (Arquivada)',
      color: '#9CA3AF',
      description: 'Categoria descontinuada para demonstração de filtro',
      isActive: false,
    },
  ] as const;

  const receivableCategoryDefs = [
    {
      key: 'consultas',
      name: 'Consultas e Atendimentos',
      color: '#10B981',
      description: 'Sessões individuais e atendimentos avulsos',
      isActive: true,
    },
    {
      key: 'planos',
      name: 'Planos Mensais',
      color: '#0EA5E9',
      description: 'Assinaturas recorrentes de acompanhamento',
      isActive: true,
    },
    {
      key: 'pacotes',
      name: 'Pacotes de Sessões',
      color: '#8B5CF6',
      description: 'Pacotes fechados de 4, 6 ou 10 sessões',
      isActive: true,
    },
    {
      key: 'avaliacoes',
      name: 'Avaliações e Diagnósticos',
      color: '#F59E0B',
      description: 'Avaliações iniciais completas e laudos',
      isActive: true,
    },
    {
      key: 'corporativo',
      name: 'Consultoria Corporativa',
      color: '#6366F1',
      description: 'Programas de saúde e bem-estar para empresas',
      isActive: true,
    },
    {
      key: 'workshops',
      name: 'Workshops e Cursos',
      color: '#EC4899',
      description: 'Palestras, grupos terapêuticos e treinamentos',
      isActive: true,
    },
  ] as const;

  const payCat: Record<string, string> = {};
  for (const def of payableCategoryDefs) {
    const created = await tx.category.create({
      data: {
        organizationId,
        name: def.name,
        type: CategoryType.PAYABLE,
        color: def.color,
        description: def.description,
        isActive: def.isActive,
      },
    });
    payCat[def.key] = created.id;
  }

  const recCat: Record<string, string> = {};
  for (const def of receivableCategoryDefs) {
    const created = await tx.category.create({
      data: {
        organizationId,
        name: def.name,
        type: CategoryType.RECEIVABLE,
        color: def.color,
        description: def.description,
        isActive: def.isActive,
      },
    });
    recCat[def.key] = created.id;
  }

  const tagDefs = [
    { key: 'fixo', name: 'Fixo', color: '#2563EB' },
    { key: 'variavel', name: 'Variável', color: '#7C3AED' },
    { key: 'urgente', name: 'Urgente', color: '#DC2626' },
    { key: 'prioritario', name: 'Prioritário', color: '#EA580C' },
    { key: 'recorrente', name: 'Recorrente', color: '#0891B2' },
    { key: 'cartao', name: 'Cartão Corporativo', color: '#4F46E5' },
    { key: 'parcelado', name: 'Parcelado', color: '#9333EA' },
    { key: 'vip', name: 'Atendimento VIP', color: '#D97706' },
    { key: 'empresa', name: 'Convênio / Empresa', color: '#059669' },
    { key: 'expansao', name: 'Projeto Expansão', color: '#DB2777' },
  ] as const;

  const tags: Record<string, string> = {};
  for (const def of tagDefs) {
    const created = await tx.tag.create({
      data: {
        organizationId,
        name: def.name,
        color: def.color,
      },
    });
    tags[def.key] = created.id;
  }

  const vendorDefs = [
    {
      key: 'imobiliaria',
      name: 'Imobiliária Horizonte Ltda',
      document: '12.345.678/0001-90',
      email: 'financeiro@horizonte-demo.com.br',
      phone: '(11) 3012-4400',
      address: 'Av. Paulista, 1420 - Conj. 82, São Paulo/SP',
      notes: 'Locação da sede comercial — vencimento todo dia 10',
      isActive: true,
    },
    {
      key: 'energia',
      name: 'Enel Distribuição Energia',
      document: '61.695.227/0001-93',
      email: 'atendimento@energia-demo.com.br',
      phone: '0800 727 2120',
      address: 'São Paulo/SP',
      notes: 'Fornecimento elétrico unidade principal',
      isActive: true,
    },
    {
      key: 'internet',
      name: 'Vivo Empresas Fibra',
      document: '02.558.157/0001-62',
      email: 'empresas@telefonia-demo.com.br',
      phone: '(11) 4004-1015',
      address: 'São Paulo/SP',
      notes: 'Link dedicado 1Gbps + telefonia VoIP',
      isActive: true,
    },
    {
      key: 'cartaoItau',
      name: 'Banco Itaú Empresas — Cartão Black',
      document: '60.701.190/0001-04',
      email: 'cartoes@banco-demo.com.br',
      phone: '(11) 4004-4828',
      address: 'Praça Alfredo Egydio, São Paulo/SP',
      notes: 'Fatura mensal com detalhamento de itens e compras parceladas',
      isActive: true,
    },
    {
      key: 'nuvemtech',
      name: 'NuvemTech Sistemas Ltda',
      document: '28.910.432/0001-11',
      email: 'cobranca@nuvemtech-demo.com.br',
      phone: '(11) 3588-9010',
      address: 'Rua Vergueiro, 2100, São Paulo/SP',
      notes: 'Assinatura de software de prontuário e backup em nuvem',
      isActive: true,
    },
    {
      key: 'medsupply',
      name: 'MedSupply Insumos Clínicos',
      document: '34.512.890/0001-55',
      email: 'vendas@medsupply-demo.com.br',
      phone: '(11) 2945-3310',
      address: 'Rua das Flores, 450, Guarulhos/SP',
      notes: 'Fornecedor principal de materiais e descartáveis',
      isActive: true,
    },
    {
      key: 'agencia',
      name: 'Agência Impulso Digital',
      document: '41.229.104/0001-77',
      email: 'financeiro@impulsodigital-demo.com.br',
      phone: '(11) 99120-5544',
      address: 'Pinheiros, São Paulo/SP',
      notes: 'Gestão de tráfego pago e campanhas institucionais',
      isActive: true,
    },
    {
      key: 'contabilidade',
      name: 'Contabilidade Exata Associados',
      document: '19.876.543/0001-22',
      email: 'contato@exatacontabil-demo.com.br',
      phone: '(11) 3214-8870',
      address: 'Centro, São Paulo/SP',
      notes: 'Assessoria contábil, fiscal e folha de pagamento',
      isActive: true,
    },
    {
      key: 'tributos',
      name: 'Receita Federal — DAS / Tributos',
      document: '00.394.460/0058-87',
      email: null,
      phone: null,
      address: 'Brasília/DF',
      notes: 'Guia mensal Simples Nacional (DAS)',
      isActive: true,
    },
    {
      key: 'climafrio',
      name: 'ClimaFrio Refrigeração',
      document: '23.456.789/0001-09',
      email: 'comercial@climafrio-demo.com.br',
      phone: '(11) 2671-9900',
      address: 'Mooca, São Paulo/SP',
      notes: 'Climatização das salas e manutenção preventiva trimestral',
      isActive: true,
    },
    {
      key: 'equipe',
      name: 'Folha Interna — Equipe Clínica',
      document: null,
      email: 'rh@clinica-demo.com.br',
      phone: null,
      address: null,
      notes: 'Pagamentos mensais de recepção e equipe técnica',
      isActive: true,
    },
    {
      key: 'graficaInativa',
      name: 'Gráfica Modelo Antiga (Inativo)',
      document: '11.111.222/0001-33',
      email: 'arquivo@grafica-demo.com.br',
      phone: '(11) 3333-1111',
      address: 'Brás, São Paulo/SP',
      notes: 'Fornecedor desativado para demonstração de cadastro inativo',
      isActive: false,
    },
  ] as const;

  const vendors: Record<string, string> = {};
  for (const def of vendorDefs) {
    const created = await tx.vendor.create({
      data: {
        organizationId,
        name: def.name,
        document: def.document,
        email: def.email,
        phone: def.phone,
        address: def.address,
        notes: def.notes,
        isActive: def.isActive,
      },
    });
    vendors[def.key] = created.id;
  }

  const customerDefs = [
    {
      key: 'mariana',
      name: 'Mariana Souza Oliveira',
      document: '312.456.789-01',
      email: 'mariana.souza@exemplo-demo.com.br',
      phone: '(11) 98412-3011',
      address: 'Jardins, São Paulo/SP',
      notes: 'Cliente do plano mensal de acompanhamento contínuo',
      isActive: true,
    },
    {
      key: 'rafael',
      name: 'Rafael Mendes Costa',
      document: '428.901.234-55',
      email: 'rafael.mendes@exemplo-demo.com.br',
      phone: '(11) 97234-8810',
      address: 'Vila Mariana, São Paulo/SP',
      notes: 'Atendimento quinzenal recorrente — prefere horários pela manhã',
      isActive: true,
    },
    {
      key: 'camila',
      name: 'Camila Ferreira Lima',
      document: '219.876.543-21',
      email: 'camila.lima@exemplo-demo.com.br',
      phone: '(11) 99654-1209',
      address: 'Moema, São Paulo/SP',
      notes: 'Pacote de 6 sessões parcelado em 3x',
      isActive: true,
    },
    {
      key: 'lucas',
      name: 'Lucas Almeida Rocha',
      document: '510.223.445-88',
      email: 'lucas.rocha@exemplo-demo.com.br',
      phone: '(11) 98111-4523',
      address: 'Pinheiros, São Paulo/SP',
      notes: 'Consultas avulsas com pagamento via PIX',
      isActive: true,
    },
    {
      key: 'juliana',
      name: 'Juliana Martins Ribeiro',
      document: '634.112.998-04',
      email: 'juliana.ribeiro@exemplo-demo.com.br',
      phone: '(11) 97745-6621',
      address: 'Perdizes, São Paulo/SP',
      notes: 'Cliente VIP — horários de 90 minutos',
      isActive: true,
    },
    {
      key: 'bruno',
      name: 'Bruno Carvalho Teixeira',
      document: '745.334.129-17',
      email: 'bruno.teixeira@exemplo-demo.com.br',
      phone: '(11) 96321-7789',
      address: 'Tatuapé, São Paulo/SP',
      notes: 'Possui pendência em aberto para demonstração de inadimplência',
      isActive: true,
    },
    {
      key: 'patricia',
      name: 'Patrícia Gomes Nogueira',
      document: '856.445.230-32',
      email: 'patricia.nogueira@exemplo-demo.com.br',
      phone: '(11) 99870-3344',
      address: 'Santana, São Paulo/SP',
      notes: 'Pacote trimestral de avaliações e acompanhamento',
      isActive: true,
    },
    {
      key: 'fernando',
      name: 'Fernando Duarte Silva',
      document: '967.556.341-49',
      email: 'fernando.duarte@exemplo-demo.com.br',
      phone: '(11) 98555-9012',
      address: 'Itaim Bibi, São Paulo/SP',
      notes: 'Ex-assinante mensal (recorrência encerrada)',
      isActive: true,
    },
    {
      key: 'beatriz',
      name: 'Beatriz Araújo Monteiro',
      document: '148.667.452-63',
      email: 'beatriz.monteiro@exemplo-demo.com.br',
      phone: '(11) 97410-2288',
      address: 'Brooklin, São Paulo/SP',
      notes: 'Avaliação inicial + sessões avulsas',
      isActive: true,
    },
    {
      key: 'thiago',
      name: 'Thiago Barbosa Freitas',
      document: '259.778.563-74',
      email: 'thiago.freitas@exemplo-demo.com.br',
      phone: '(11) 96998-5411',
      address: 'Campo Belo, São Paulo/SP',
      notes: 'Costuma solicitar encaixes em horários alternativos',
      isActive: true,
    },
    {
      key: 'larissa',
      name: 'Larissa Pires Andrade',
      document: '360.889.674-85',
      email: 'larissa.andrade@exemplo-demo.com.br',
      phone: '(11) 99112-8733',
      address: 'Higienópolis, São Paulo/SP',
      notes: 'Participante de workshops e sessões individuais',
      isActive: true,
    },
    {
      key: 'technova',
      name: 'TechNova Soluções Ltda',
      document: '38.492.011/0001-44',
      email: 'financeiro@technova-demo.com.br',
      phone: '(11) 3090-7700',
      address: 'Av. Faria Lima, 3200, São Paulo/SP',
      notes: 'Contrato corporativo de consultoria e palestras (4 parcelas)',
      isActive: true,
    },
    {
      key: 'vanguarda',
      name: 'Grupo Vanguarda RH',
      document: '45.120.883/0001-19',
      email: 'contasapagar@vanguarda-demo.com.br',
      phone: '(11) 3155-4200',
      address: 'Berrini, São Paulo/SP',
      notes: 'Convênio empresarial com baixa parcial em aberto',
      isActive: true,
    },
    {
      key: 'inativo',
      name: 'Eduardo Santos (Inativo)',
      document: '101.202.303-00',
      email: 'eduardo.inativo@exemplo-demo.com.br',
      phone: '(11) 95000-0001',
      address: 'São Paulo/SP',
      notes: 'Cadastro inativo para demonstração de filtros',
      isActive: false,
    },
  ] as const;

  const customers: Record<string, string> = {};
  for (const def of customerDefs) {
    const created = await tx.customer.create({
      data: {
        organizationId,
        name: def.name,
        document: def.document,
        email: def.email,
        phone: def.phone,
        address: def.address,
        notes: def.notes,
        isActive: def.isActive,
      },
    });
    customers[def.key] = created.id;
  }

  const availabilityRulesData = [
    { dayOfWeek: 1, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 1, startTime: '14:00', endTime: '18:00' },
    { dayOfWeek: 2, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 2, startTime: '14:00', endTime: '18:00' },
    { dayOfWeek: 3, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 3, startTime: '14:00', endTime: '18:00' },
    { dayOfWeek: 4, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 4, startTime: '14:00', endTime: '18:00' },
    { dayOfWeek: 5, startTime: '08:00', endTime: '12:00' },
    { dayOfWeek: 5, startTime: '14:00', endTime: '18:00' },
    { dayOfWeek: 6, startTime: '08:00', endTime: '12:00' },
  ];

  await tx.schedulingAvailabilityRule.createMany({
    data: availabilityRulesData.map(rule => ({
      organizationId,
      ...rule,
    })),
  });

  const blockThisWeekDay = addDaysUtc(thisMonday, 2);
  const blockNextWeekDay = addDaysUtc(nextMonday, 3);
  const blockTwoWeeksDay = addDaysUtc(twoWeeksMonday, 1);

  await tx.schedulingBlock.createMany({
    data: [
      {
        organizationId,
        startsAt: spDateTime(blockThisWeekDay, 14, 0),
        endsAt: spDateTime(blockThisWeekDay, 16, 0),
        allDay: false,
        reason: 'Reunião clínica e alinhamento semanal da equipe',
      },
      {
        organizationId,
        startsAt: spDayStart(blockNextWeekDay),
        endsAt: spDayEnd(blockNextWeekDay),
        allDay: true,
        reason: 'Congresso de Atualização Profissional (dia inteiro)',
      },
      {
        organizationId,
        startsAt: spDateTime(blockTwoWeeksDay, 8, 0),
        endsAt: spDateTime(blockTwoWeeksDay, 10, 0),
        allDay: false,
        reason: 'Manutenção preventiva de climatização nas salas',
      },
    ],
  });

  interface AppointmentBlueprint {
    key: string;
    customerKey: string;
    day: Date;
    startHour: number;
    startMin?: number;
    durationMinutes: number;
    status: AppointmentStatus;
    notes: string;
    isOverbook?: boolean;
    cancelReason?: string;
    receivable?: {
      amount: number;
      paidAmount: number;
      categoryKey: string;
      paymentMethod?: PaymentMethod;
      dueDateOffsetDays?: number;
      tagKeys?: string[];
      notes: string;
    };
  }

  const todayDow = today.getUTCDay();
  const isTodayWeekday = todayDow >= 1 && todayDow <= 5;
  const focusDay = isTodayWeekday ? today : addDaysUtc(thisMonday, 1);
  const tomorrowOrNext = addDaysUtc(focusDay, 1);
  const inTwoDays = addDaysUtc(focusDay, 2);
  const yesterdayOrPrev = addDaysUtc(focusDay, -1);

  const isStrictlyPast = (date: Date): boolean =>
    date.getTime() < now.getTime();

  const appointmentBlueprints: AppointmentBlueprint[] = [
    {
      key: 'lw-mon-1',
      customerKey: 'mariana',
      day: lastMonday,
      startHour: 9,
      durationMinutes: 60,
      status: AppointmentStatus.COMPLETED,
      notes: 'Sessão de acompanhamento mensal — evolução excelente',
      receivable: {
        amount: 320,
        paidAmount: 320,
        categoryKey: 'consultas',
        paymentMethod: PaymentMethod.PIX,
        tagKeys: ['vip'],
        notes: 'Consulta realizada — Mariana Souza Oliveira',
      },
    },
    {
      key: 'lw-tue-1',
      customerKey: 'lucas',
      day: addDaysUtc(lastMonday, 1),
      startHour: 10,
      durationMinutes: 60,
      status: AppointmentStatus.COMPLETED,
      notes: 'Avaliação diagnóstica completa com plano de ação',
      receivable: {
        amount: 420,
        paidAmount: 420,
        categoryKey: 'avaliacoes',
        paymentMethod: PaymentMethod.CREDIT_CARD,
        notes: 'Avaliação completa — Lucas Almeida Rocha',
      },
    },
    {
      key: 'lw-wed-1',
      customerKey: 'bruno',
      day: addDaysUtc(lastMonday, 2),
      startHour: 15,
      durationMinutes: 60,
      status: AppointmentStatus.NO_SHOW,
      notes: 'Paciente não compareceu nem avisou com antecedência',
    },
    {
      key: 'lw-thu-1',
      customerKey: 'beatriz',
      day: addDaysUtc(lastMonday, 3),
      startHour: 11,
      durationMinutes: 60,
      status: AppointmentStatus.COMPLETED,
      notes: 'Atendimento concluído — cobrança emitida com prazo de 7 dias',
      receivable: {
        amount: 350,
        paidAmount: 0,
        categoryKey: 'consultas',
        dueDateOffsetDays: 4,
        notes: 'Atendimento realizado — aguardando quitação (Beatriz)',
      },
    },
    {
      key: 'lw-fri-1',
      customerKey: 'juliana',
      day: addDaysUtc(lastMonday, 4),
      startHour: 14,
      durationMinutes: 90,
      status: AppointmentStatus.COMPLETED,
      notes: 'Sessão estendida VIP (90 min) — retorno quinzenal',
      receivable: {
        amount: 480,
        paidAmount: 480,
        categoryKey: 'consultas',
        paymentMethod: PaymentMethod.DEBIT_CARD,
        tagKeys: ['vip'],
        notes: 'Sessão VIP 90 min — Juliana Martins Ribeiro',
      },
    },
    {
      key: 'lw-fri-2',
      customerKey: 'larissa',
      day: addDaysUtc(lastMonday, 4),
      startHour: 16,
      durationMinutes: 60,
      status: AppointmentStatus.CANCELLED,
      notes: 'Solicitou remarcação para a próxima semana',
      cancelReason:
        'Imprevisto profissional — reagendado com 24h de antecedência',
    },
    {
      key: 'tw-prev-1',
      customerKey: 'camila',
      day: yesterdayOrPrev,
      startHour: 9,
      durationMinutes: 60,
      status: isStrictlyPast(spDateTime(yesterdayOrPrev, 9))
        ? AppointmentStatus.COMPLETED
        : AppointmentStatus.CONFIRMED,
      notes: 'Sessão 3/6 do pacote — pagamento parcial registrado',
      receivable: {
        amount: 380,
        paidAmount: 190,
        categoryKey: 'pacotes',
        paymentMethod: PaymentMethod.PIX,
        dueDateOffsetDays: 2,
        notes: 'Sessão avulsa complementar — entrada 50% recebida',
      },
    },
    {
      key: 'tw-prev-2',
      customerKey: 'thiago',
      day: yesterdayOrPrev,
      startHour: 16,
      durationMinutes: 60,
      status: isStrictlyPast(spDateTime(yesterdayOrPrev, 16))
        ? AppointmentStatus.NO_SHOW
        : AppointmentStatus.SCHEDULED,
      notes: 'Falta sem aviso prévio (demonstração de status Falta)',
    },
    {
      key: 'tw-today-1',
      customerKey: 'rafael',
      day: focusDay,
      startHour: 8,
      durationMinutes: 60,
      status: isStrictlyPast(spDateTime(focusDay, 9))
        ? AppointmentStatus.COMPLETED
        : AppointmentStatus.CONFIRMED,
      notes: 'Atendimento de rotina — início da manhã',
      receivable: {
        amount: 310,
        paidAmount: 310,
        categoryKey: 'consultas',
        paymentMethod: PaymentMethod.PIX,
        notes: 'Atendimento de hoje — pago antecipadamente via PIX',
      },
    },
    {
      key: 'tw-today-2',
      customerKey: 'patricia',
      day: focusDay,
      startHour: 10,
      durationMinutes: 60,
      status: AppointmentStatus.CONFIRMED,
      notes: 'Confirmado via WhatsApp — pronto para concluir e faturar na demo',
    },
    {
      key: 'tw-today-overbook',
      customerKey: 'thiago',
      day: focusDay,
      startHour: 12,
      durationMinutes: 60,
      status: AppointmentStatus.CONFIRMED,
      isOverbook: true,
      notes: 'Encaixe no horário de almoço (fora da janela padrão)',
    },
    {
      key: 'tw-today-3',
      customerKey: 'lucas',
      day: focusDay,
      startHour: 16,
      durationMinutes: 60,
      status: AppointmentStatus.SCHEDULED,
      notes: 'Agendamento aguardando confirmação do cliente',
    },
    {
      key: 'tw-next-1',
      customerKey: 'juliana',
      day: tomorrowOrNext,
      startHour: 9,
      durationMinutes: 90,
      status: AppointmentStatus.CONFIRMED,
      notes: 'Sessão VIP 90 min — revisão trimestral',
    },
    {
      key: 'tw-next-2',
      customerKey: 'larissa',
      day: tomorrowOrNext,
      startHour: 11,
      durationMinutes: 60,
      status: AppointmentStatus.SCHEDULED,
      notes: 'Reposição do atendimento remarcado da semana passada',
    },
    {
      key: 'tw-next-3',
      customerKey: 'beatriz',
      day: tomorrowOrNext,
      startHour: 17,
      durationMinutes: 60,
      status: AppointmentStatus.CANCELLED,
      notes: 'Horário liberado após cancelamento',
      cancelReason: 'Viagem a trabalho na cidade',
    },
    {
      key: 'tw-plus2-1',
      customerKey: 'mariana',
      day: inTwoDays,
      startHour: 10,
      durationMinutes: 60,
      status: AppointmentStatus.CONFIRMED,
      notes: 'Acompanhamento semanal — sala principal',
    },
    {
      key: 'tw-sat-1',
      customerKey: 'camila',
      day: addDaysUtc(thisMonday, 5),
      startHour: 9,
      durationMinutes: 60,
      status: AppointmentStatus.SCHEDULED,
      notes: 'Atendimento de sábado pela manhã (expediente 08h–12h)',
    },
    {
      key: 'nw-mon-1',
      customerKey: 'rafael',
      day: nextMonday,
      startHour: 9,
      durationMinutes: 60,
      status: AppointmentStatus.CONFIRMED,
      notes: 'Sessão quinzenal programada — já confirmada',
      receivable: {
        amount: 310,
        paidAmount: 310,
        categoryKey: 'consultas',
        paymentMethod: PaymentMethod.CREDIT_CARD,
        notes: 'Pré-pagamento de sessão da próxima semana',
      },
    },
    {
      key: 'nw-tue-1',
      customerKey: 'patricia',
      day: addDaysUtc(nextMonday, 1),
      startHour: 14,
      durationMinutes: 60,
      status: AppointmentStatus.SCHEDULED,
      notes: 'Retorno de avaliação — trazer exames recentes',
    },
    {
      key: 'nw-wed-1',
      customerKey: 'juliana',
      day: addDaysUtc(nextMonday, 2),
      startHour: 10,
      durationMinutes: 90,
      status: AppointmentStatus.CONFIRMED,
      notes: 'Atendimento VIP com protocolo personalizado',
    },
    {
      key: 'nw-fri-1',
      customerKey: 'lucas',
      day: addDaysUtc(nextMonday, 4),
      startHour: 15,
      durationMinutes: 60,
      status: AppointmentStatus.SCHEDULED,
      notes: 'Sessão de acompanhamento',
    },
    {
      key: 'nw-sat-overbook',
      customerKey: 'thiago',
      day: addDaysUtc(nextMonday, 5),
      startHour: 14,
      durationMinutes: 60,
      status: AppointmentStatus.SCHEDULED,
      isOverbook: true,
      notes: 'Encaixe especial no sábado à tarde (fora do expediente)',
    },
    {
      key: 'w2-mon-1',
      customerKey: 'mariana',
      day: twoWeeksMonday,
      startHour: 10,
      durationMinutes: 60,
      status: AppointmentStatus.CONFIRMED,
      notes: 'Acompanhamento mensal — semana +2',
    },
    {
      key: 'w2-wed-1',
      customerKey: 'larissa',
      day: addDaysUtc(twoWeeksMonday, 2),
      startHour: 16,
      durationMinutes: 60,
      status: AppointmentStatus.SCHEDULED,
      notes: 'Sessão de revisão de metas',
    },
    {
      key: 'w2-thu-1',
      customerKey: 'beatriz',
      day: addDaysUtc(twoWeeksMonday, 3),
      startHour: 11,
      durationMinutes: 60,
      status: AppointmentStatus.SCHEDULED,
      notes: 'Avaliação comparativa bimestral',
    },
  ];

  const usedActiveSlots: Array<{ start: number; end: number }> = [];
  let appointmentCount = 0;

  for (const bp of appointmentBlueprints) {
    const startsAt = spDateTime(bp.day, bp.startHour, bp.startMin ?? 0);
    const endsAt = new Date(startsAt.getTime() + bp.durationMinutes * 60_000);
    const isActiveStatus =
      bp.status === AppointmentStatus.SCHEDULED ||
      bp.status === AppointmentStatus.CONFIRMED ||
      bp.status === AppointmentStatus.COMPLETED;

    if (isActiveStatus) {
      const overlaps = usedActiveSlots.some(
        slot => startsAt.getTime() < slot.end && endsAt.getTime() > slot.start
      );
      if (overlaps) {
        continue;
      }
      usedActiveSlots.push({
        start: startsAt.getTime(),
        end: endsAt.getTime(),
      });
    }

    const createdAppointment = await tx.appointment.create({
      data: {
        organizationId,
        customerId: customers[bp.customerKey],
        startsAt,
        endsAt,
        status: bp.status,
        notes: bp.notes,
        isOverbook: bp.isOverbook ?? false,
        cancelledAt:
          bp.status === AppointmentStatus.CANCELLED
            ? new Date(startsAt.getTime() - 24 * 3600_000)
            : null,
        cancelReason:
          bp.status === AppointmentStatus.CANCELLED
            ? (bp.cancelReason ?? 'Cancelado pelo cliente')
            : null,
      },
    });
    appointmentCount++;

    if (bp.receivable) {
      const dueDate = addDaysUtc(bp.day, bp.receivable.dueDateOffsetDays ?? 0);
      await createReceivableWithInstallments(
        tx,
        organizationId,
        {
          customerId: customers[bp.customerKey],
          categoryId: recCat[bp.receivable.categoryKey],
          notes: bp.receivable.notes,
          appointmentId: createdAppointment.id,
          tagIds: (bp.receivable.tagKeys ?? []).map(k => tags[k]),
          installments: [
            {
              amount: bp.receivable.amount,
              dueDate,
              paidAmount: bp.receivable.paidAmount,
              paymentDate:
                bp.receivable.paidAmount > 0
                  ? spDateTime(bp.day, Math.min(bp.startHour + 1, 20), 15)
                  : undefined,
              paymentMethod: bp.receivable.paymentMethod ?? PaymentMethod.PIX,
              paymentReference: `AGD-${appointmentCount.toString().padStart(3, '0')}`,
              paymentNotes: `Baixa vinculada ao agendamento (${bp.key})`,
            },
          ],
        },
        batchAllocations
      );
    }
  }

  const rentAnchorDay = 10;
  const rentStart = addMonthsClampedUtc(
    utcDate(todayParts.year, todayParts.month, rentAnchorDay),
    -2,
    rentAnchorDay
  );
  const rentDates = Array.from({ length: 7 }, (_, i) =>
    addMonthsClampedUtc(rentStart, i, rentAnchorDay)
  );
  const rentRecurrence = await tx.accountRecurrence.create({
    data: {
      organizationId,
      accountType: RecurrenceAccountType.PAYABLE,
      vendorId: vendors.imobiliaria,
      categoryId: payCat.aluguel,
      amount: toDecimal(4200),
      notes: 'Aluguel e condomínio da clínica — contrato anual',
      frequency: RecurrenceFrequency.MONTHLY,
      endType: RecurrenceEndType.INDEFINITE,
      anchorDay: rentAnchorDay,
      startDueDate: rentStart,
      status: RecurrenceStatus.ACTIVE,
      generatedCount: rentDates.length,
      lastGeneratedDueDate: rentDates[rentDates.length - 1],
      nextOccurrenceDate: addMonthsClampedUtc(
        rentDates[rentDates.length - 1],
        1,
        rentAnchorDay
      ),
      tags: {
        create: [{ tagId: tags.fixo }, { tagId: tags.recorrente }],
      },
    },
  });

  for (let i = 0; i < rentDates.length; i++) {
    const due = rentDates[i];
    const isPast = due.getTime() < today.getTime();
    await createPayableWithInstallments(
      tx,
      organizationId,
      {
        vendorId: vendors.imobiliaria,
        categoryId: payCat.aluguel,
        notes: `Aluguel e condomínio — ocorrência ${i + 1}`,
        tagIds: [tags.fixo, tags.recorrente],
        recurrenceId: rentRecurrence.id,
        recurrenceOccurrenceIndex: i + 1,
        installments: [
          {
            amount: 4200,
            dueDate: due,
            paidAmount: isPast ? 4200 : 0,
            paymentMethod: PaymentMethod.BANK_TRANSFER,
            paymentReference: `TED-ALUGUEL-${i + 1}`,
          },
        ],
      },
      batchAllocations
    );
  }

  const saasAnchorDay = 15;
  const saasStart = addMonthsClampedUtc(
    utcDate(todayParts.year, todayParts.month, saasAnchorDay),
    -1,
    saasAnchorDay
  );
  const saasDates = Array.from({ length: 5 }, (_, i) =>
    addMonthsClampedUtc(saasStart, i, saasAnchorDay)
  );
  const saasEndDate = saasDates[saasDates.length - 1];
  const saasRecurrence = await tx.accountRecurrence.create({
    data: {
      organizationId,
      accountType: RecurrenceAccountType.PAYABLE,
      vendorId: vendors.nuvemtech,
      categoryId: payCat.software,
      amount: toDecimal(389.9),
      notes: 'Assinatura NuvemTech Prontuário & Backup',
      frequency: RecurrenceFrequency.MONTHLY,
      endType: RecurrenceEndType.UNTIL_MONTH,
      endMonth: saasEndDate.getUTCMonth() + 1,
      endYear: saasEndDate.getUTCFullYear(),
      anchorDay: saasAnchorDay,
      startDueDate: saasStart,
      status: RecurrenceStatus.ACTIVE,
      generatedCount: saasDates.length,
      lastGeneratedDueDate: saasEndDate,
      nextOccurrenceDate: null,
      tags: {
        create: [{ tagId: tags.fixo }, { tagId: tags.recorrente }],
      },
    },
  });

  for (let i = 0; i < saasDates.length; i++) {
    const due = saasDates[i];
    const isPast = due.getTime() < today.getTime();
    await createPayableWithInstallments(
      tx,
      organizationId,
      {
        vendorId: vendors.nuvemtech,
        categoryId: payCat.software,
        notes: `Assinatura NuvemTech — mês ${i + 1}/${saasDates.length}`,
        tagIds: [tags.fixo, tags.recorrente],
        recurrenceId: saasRecurrence.id,
        recurrenceOccurrenceIndex: i + 1,
        installments: [
          {
            amount: 389.9,
            dueDate: due,
            paidAmount: isPast ? 389.9 : 0,
            paymentMethod: PaymentMethod.ACCOUNT_DEBIT,
            paymentReference: `DEB-NUVEM-${i + 1}`,
          },
        ],
      },
      batchAllocations
    );
  }

  const maintStart = addMonthsClampedUtc(today, -2, 20);
  const maintDates = [0, 3, 6].map(m => addMonthsClampedUtc(maintStart, m, 20));
  const maintRecurrence = await tx.accountRecurrence.create({
    data: {
      organizationId,
      accountType: RecurrenceAccountType.PAYABLE,
      vendorId: vendors.climafrio,
      categoryId: payCat.manutencao,
      amount: toDecimal(450),
      notes: 'Manutenção preventiva trimestral de climatização',
      frequency: RecurrenceFrequency.QUARTERLY,
      endType: RecurrenceEndType.OCCURRENCE_COUNT,
      maxOccurrences: 3,
      anchorDay: 20,
      startDueDate: maintStart,
      status: RecurrenceStatus.ACTIVE,
      generatedCount: maintDates.length,
      lastGeneratedDueDate: maintDates[maintDates.length - 1],
      nextOccurrenceDate: null,
      tags: {
        create: [{ tagId: tags.recorrente }],
      },
    },
  });

  for (let i = 0; i < maintDates.length; i++) {
    const due = maintDates[i];
    const isPast = due.getTime() < today.getTime();
    await createPayableWithInstallments(
      tx,
      organizationId,
      {
        vendorId: vendors.climafrio,
        categoryId: payCat.manutencao,
        notes: `Manutenção preventiva trimestral (${i + 1}/3)`,
        tagIds: [tags.recorrente],
        recurrenceId: maintRecurrence.id,
        recurrenceOccurrenceIndex: i + 1,
        installments: [
          {
            amount: 450,
            dueDate: due,
            paidAmount: isPast ? 450 : 0,
            paymentMethod: PaymentMethod.BOLETO,
            paymentReference: `BOL-CLIMA-${i + 1}`,
          },
        ],
      },
      batchAllocations
    );
  }

  const planAnchorDay = 5;
  const planStart = addMonthsClampedUtc(
    utcDate(todayParts.year, todayParts.month, planAnchorDay),
    -2,
    planAnchorDay
  );
  const planDates = Array.from({ length: 6 }, (_, i) =>
    addMonthsClampedUtc(planStart, i, planAnchorDay)
  );
  const marianaRecurrence = await tx.accountRecurrence.create({
    data: {
      organizationId,
      accountType: RecurrenceAccountType.RECEIVABLE,
      customerId: customers.mariana,
      categoryId: recCat.planos,
      amount: toDecimal(650),
      notes: 'Plano Mensal Acompanhamento Integral — Mariana Souza',
      frequency: RecurrenceFrequency.MONTHLY,
      endType: RecurrenceEndType.INDEFINITE,
      anchorDay: planAnchorDay,
      startDueDate: planStart,
      status: RecurrenceStatus.ACTIVE,
      generatedCount: planDates.length,
      lastGeneratedDueDate: planDates[planDates.length - 1],
      nextOccurrenceDate: addMonthsClampedUtc(
        planDates[planDates.length - 1],
        1,
        planAnchorDay
      ),
      tags: {
        create: [{ tagId: tags.recorrente }, { tagId: tags.vip }],
      },
    },
  });

  for (let i = 0; i < planDates.length; i++) {
    const due = planDates[i];
    const isPast = due.getTime() < today.getTime();
    await createReceivableWithInstallments(
      tx,
      organizationId,
      {
        customerId: customers.mariana,
        categoryId: recCat.planos,
        notes: `Plano Mensal Mariana — mês ${i + 1}`,
        tagIds: [tags.recorrente, tags.vip],
        recurrenceId: marianaRecurrence.id,
        recurrenceOccurrenceIndex: i + 1,
        installments: [
          {
            amount: 650,
            dueDate: due,
            paidAmount: isPast ? 650 : 0,
            paymentMethod: PaymentMethod.PIX,
            paymentReference: `PIX-PLANO-MAR-${i + 1}`,
          },
        ],
      },
      batchAllocations
    );
  }

  const biweeklyStart = addDaysUtc(today, -28);
  const biweeklyDates = Array.from({ length: 6 }, (_, i) =>
    addDaysUtc(biweeklyStart, i * 14)
  );
  const rafaelRecurrence = await tx.accountRecurrence.create({
    data: {
      organizationId,
      accountType: RecurrenceAccountType.RECEIVABLE,
      customerId: customers.rafael,
      categoryId: recCat.planos,
      amount: toDecimal(280),
      notes: 'Sessão quinzenal contínua — Rafael Mendes (6 ocorrências)',
      frequency: RecurrenceFrequency.BIWEEKLY,
      endType: RecurrenceEndType.OCCURRENCE_COUNT,
      maxOccurrences: 6,
      anchorDay: biweeklyStart.getUTCDate(),
      startDueDate: biweeklyStart,
      status: RecurrenceStatus.ACTIVE,
      generatedCount: biweeklyDates.length,
      lastGeneratedDueDate: biweeklyDates[biweeklyDates.length - 1],
      nextOccurrenceDate: null,
      tags: {
        create: [{ tagId: tags.recorrente }],
      },
    },
  });

  for (let i = 0; i < biweeklyDates.length; i++) {
    const due = biweeklyDates[i];
    const isPast = due.getTime() < today.getTime();
    await createReceivableWithInstallments(
      tx,
      organizationId,
      {
        customerId: customers.rafael,
        categoryId: recCat.planos,
        notes: `Sessão quinzenal Rafael (${i + 1}/6)`,
        tagIds: [tags.recorrente],
        recurrenceId: rafaelRecurrence.id,
        recurrenceOccurrenceIndex: i + 1,
        installments: [
          {
            amount: 280,
            dueDate: due,
            paidAmount: isPast ? 280 : 0,
            paymentMethod: PaymentMethod.CREDIT_CARD,
            paymentReference: `CC-QUINZ-${i + 1}`,
          },
        ],
      },
      batchAllocations
    );
  }

  const cancelledStart = addMonthsClampedUtc(today, -3, 12);
  const cancelledDates = [0, 1].map(m =>
    addMonthsClampedUtc(cancelledStart, m, 12)
  );
  const cancelledRecurrence = await tx.accountRecurrence.create({
    data: {
      organizationId,
      accountType: RecurrenceAccountType.RECEIVABLE,
      customerId: customers.fernando,
      categoryId: recCat.planos,
      amount: toDecimal(520),
      notes: 'Plano Mensal Anterior — encerrado a pedido do cliente',
      frequency: RecurrenceFrequency.MONTHLY,
      endType: RecurrenceEndType.INDEFINITE,
      anchorDay: 12,
      startDueDate: cancelledStart,
      status: RecurrenceStatus.CANCELLED,
      cancelledAt: spDateTime(addDaysUtc(today, -20), 15, 0),
      generatedCount: cancelledDates.length,
      lastGeneratedDueDate: cancelledDates[cancelledDates.length - 1],
      nextOccurrenceDate: null,
      tags: {
        create: [{ tagId: tags.recorrente }],
      },
    },
  });

  for (let i = 0; i < cancelledDates.length; i++) {
    await createReceivableWithInstallments(
      tx,
      organizationId,
      {
        customerId: customers.fernando,
        categoryId: recCat.planos,
        notes: `Plano Mensal Fernando (encerrado) — mês ${i + 1}`,
        tagIds: [tags.recorrente],
        recurrenceId: cancelledRecurrence.id,
        recurrenceOccurrenceIndex: i + 1,
        installments: [
          {
            amount: 520,
            dueDate: cancelledDates[i],
            paidAmount: 520,
            paymentMethod: PaymentMethod.BOLETO,
            paymentReference: `BOL-FERN-${i + 1}`,
          },
        ],
      },
      batchAllocations
    );
  }

  const splitNotebookGroupId = randomUUID();
  const splitChairsGroupId = randomUUID();
  const prevMonthCardDue = addDaysUtc(today, -22);
  const currentMonthCardDue = addDaysUtc(today, 6);
  const nextMonthCardDue = addDaysUtc(today, 36);

  await createPayableWithInstallments(
    tx,
    organizationId,
    {
      vendorId: vendors.cartaoItau,
      categoryId: payCat.cartao,
      notes:
        'Faturas Cartão Corporativo Itaú Black (com itens e compras parceladas)',
      tagIds: [tags.cartao, tags.variavel],
      installments: [
        {
          amount: 2514.8,
          dueDate: prevMonthCardDue,
          paidAmount: 2514.8,
          paymentMethod: PaymentMethod.ACCOUNT_DEBIT,
          paymentReference: 'FAT-ITAU-M-1',
          notes: 'Fatura mês anterior — quitada integralmente',
          tagIds: [tags.cartao],
          lineItems: [
            {
              description: 'Notebook Recepção Dell Inspiron',
              amount: 1150.0,
              categoryId: payCat.manutencao,
              tagIds: [tags.parcelado, tags.expansao],
              splitIndex: 1,
              splitTotal: 3,
              splitGroupId: splitNotebookGroupId,
            },
            {
              description: 'Cadeiras Ergonômicas Sala 2',
              amount: 480.0,
              categoryId: payCat.manutencao,
              tagIds: [tags.parcelado],
              splitIndex: 2,
              splitTotal: 4,
              splitGroupId: splitChairsGroupId,
            },
            {
              description: 'Meta Ads — Impulsionamento Institucional',
              amount: 540.0,
              categoryId: payCat.marketing,
              tagIds: [tags.variavel],
            },
            {
              description: 'Google Workspace Business (6 licenças)',
              amount: 214.8,
              categoryId: payCat.software,
              tagIds: [tags.fixo],
            },
            {
              description: 'Café em grãos e suprimentos recepção',
              amount: 130.0,
              categoryId: payCat.insumos,
              tagIds: [tags.variavel],
            },
          ],
        },
        {
          amount: 2774.8,
          dueDate: currentMonthCardDue,
          paidAmount: 0,
          notes: 'Fatura mês atual — vence em breve',
          tagIds: [tags.cartao, tags.prioritario],
          lineItems: [
            {
              description: 'Notebook Recepção Dell Inspiron',
              amount: 1150.0,
              categoryId: payCat.manutencao,
              tagIds: [tags.parcelado, tags.expansao],
              splitIndex: 2,
              splitTotal: 3,
              splitGroupId: splitNotebookGroupId,
            },
            {
              description: 'Cadeiras Ergonômicas Sala 2',
              amount: 480.0,
              categoryId: payCat.manutencao,
              tagIds: [tags.parcelado],
              splitIndex: 3,
              splitTotal: 4,
              splitGroupId: splitChairsGroupId,
            },
            {
              description: 'Google Ads — Campanha Pesquisa Local',
              amount: 680.0,
              categoryId: payCat.marketing,
              tagIds: [tags.variavel, tags.prioritario],
            },
            {
              description: 'Google Workspace Business (6 licenças)',
              amount: 214.8,
              categoryId: payCat.software,
              tagIds: [tags.fixo],
            },
            {
              description: 'Canva Pro + Ferramenta de E-mail',
              amount: 110.0,
              categoryId: payCat.software,
              tagIds: [tags.fixo],
            },
            {
              description: 'Material de papelaria e pastas clínicas',
              amount: 140.0,
              categoryId: payCat.insumos,
              tagIds: [tags.variavel],
            },
          ],
        },
        {
          amount: 1844.8,
          dueDate: nextMonthCardDue,
          paidAmount: 0,
          notes: 'Fatura mês seguinte — previsão com parcelas futuras',
          tagIds: [tags.cartao],
          lineItems: [
            {
              description: 'Notebook Recepção Dell Inspiron',
              amount: 1150.0,
              categoryId: payCat.manutencao,
              tagIds: [tags.parcelado, tags.expansao],
              splitIndex: 3,
              splitTotal: 3,
              splitGroupId: splitNotebookGroupId,
            },
            {
              description: 'Cadeiras Ergonômicas Sala 2',
              amount: 480.0,
              categoryId: payCat.manutencao,
              tagIds: [tags.parcelado],
              splitIndex: 4,
              splitTotal: 4,
              splitGroupId: splitChairsGroupId,
            },
            {
              description: 'Google Workspace Business (6 licenças)',
              amount: 214.8,
              categoryId: payCat.software,
              tagIds: [tags.fixo],
            },
          ],
        },
      ],
    },
    batchAllocations
  );

  const payableSpecs: PayableSeedSpec[] = [
    {
      vendorId: vendors.energia,
      categoryId: payCat.utilidades,
      notes: 'Conta de energia elétrica — mês atrasado (alerta de vencida)',
      tagIds: [tags.fixo, tags.urgente],
      installments: [
        {
          amount: 642.35,
          dueDate: addDaysUtc(today, -4),
          paidAmount: 0,
          notes: 'Vencida há 4 dias — pendente de quitação',
          tagIds: [tags.urgente],
        },
      ],
    },
    {
      vendorId: vendors.medsupply,
      categoryId: payCat.insumos,
      notes:
        'Pedido reposição de insumos clínicos #4821 (baixa parcial vencida)',
      tagIds: [tags.variavel, tags.prioritario],
      installments: [
        {
          amount: 1480.0,
          dueDate: addDaysUtc(today, -6),
          paidAmount: 740.0,
          paymentDate: spDateTime(addDaysUtc(today, -6), 11, 20),
          paymentMethod: PaymentMethod.PIX,
          paymentReference: 'PIX-MED-50PCT',
          paymentNotes: 'Sinal de 50% pago na entrega dos materiais',
          notes: 'Restante de R$ 740,00 em atraso',
        },
      ],
    },
    {
      vendorId: vendors.internet,
      categoryId: payCat.utilidades,
      notes: 'Vivo Empresas Fibra 1Gbps + VoIP — vence hoje',
      tagIds: [tags.fixo, tags.prioritario],
      installments: [
        {
          amount: 349.9,
          dueDate: today,
          paidAmount: 0,
          notes: 'Vencimento hoje',
        },
      ],
    },
    {
      vendorId: vendors.tributos,
      categoryId: payCat.impostos,
      notes: 'Guia DAS Simples Nacional — competência atual',
      tagIds: [tags.fixo, tags.prioritario],
      installments: [
        {
          amount: 1865.4,
          dueDate: addDaysUtc(today, 2),
          paidAmount: 0,
          notes: 'Vence em 2 dias — janela de notificação',
        },
      ],
    },
    {
      vendorId: vendors.contabilidade,
      categoryId: payCat.impostos,
      notes: 'Honorários contábeis — fechamento mensal',
      tagIds: [tags.fixo],
      installments: [
        {
          amount: 890.0,
          dueDate: addDaysUtc(today, 4),
          paidAmount: 0,
        },
      ],
    },
    {
      vendorId: vendors.agencia,
      categoryId: payCat.marketing,
      notes: 'Campanha de reposicionamento e site institucional (3x)',
      tagIds: [tags.variavel, tags.parcelado, tags.expansao],
      installments: [
        {
          amount: 1500.0,
          dueDate: addDaysUtc(today, -25),
          paidAmount: 1500.0,
          paymentMethod: PaymentMethod.PIX,
          paymentReference: 'PIX-MKT-1',
        },
        {
          amount: 1500.0,
          dueDate: addDaysUtc(today, 5),
          paidAmount: 0,
          tagIds: [tags.prioritario],
        },
        {
          amount: 1500.0,
          dueDate: addDaysUtc(today, 35),
          paidAmount: 0,
        },
      ],
    },
    {
      vendorId: vendors.climafrio,
      categoryId: payCat.manutencao,
      notes: 'Instalação ar-condicionado inverter Salas 1 e 2 (6 parcelas)',
      tagIds: [tags.parcelado, tags.expansao],
      installments: [
        {
          amount: 950.0,
          dueDate: addDaysUtc(today, -60),
          paidAmount: 950.0,
          paymentMethod: PaymentMethod.BOLETO,
          paymentReference: 'BOL-AR-1',
        },
        {
          amount: 950.0,
          dueDate: addDaysUtc(today, -30),
          paidAmount: 950.0,
          paymentMethod: PaymentMethod.BOLETO,
          paymentReference: 'BOL-AR-2',
        },
        {
          amount: 950.0,
          dueDate: addDaysUtc(today, -1),
          paidAmount: 450.0,
          paymentDate: spDateTime(addDaysUtc(today, -1), 16, 10),
          paymentMethod: PaymentMethod.PIX,
          paymentReference: 'PIX-AR-3-PARCIAL',
          notes: 'Abatimento parcial de R$ 450,00',
        },
        {
          amount: 950.0,
          dueDate: addDaysUtc(today, 29),
          paidAmount: 0,
        },
        {
          amount: 950.0,
          dueDate: addDaysUtc(today, 59),
          paidAmount: 0,
        },
        {
          amount: 950.0,
          dueDate: addDaysUtc(today, 89),
          paidAmount: 0,
        },
      ],
    },
    {
      vendorId: vendors.equipe,
      categoryId: payCat.folha,
      notes: 'Folha e pró-labore — histórico mês retrasado',
      tagIds: [tags.fixo],
      installments: [
        {
          amount: 8400.0,
          dueDate: addDaysUtc(today, -55),
          paidAmount: 8400.0,
          paymentMethod: PaymentMethod.BANK_TRANSFER,
          paymentReference: 'FOLHA-M-2',
        },
      ],
    },
    {
      vendorId: vendors.equipe,
      categoryId: payCat.folha,
      notes: 'Folha e pró-labore — mês passado',
      tagIds: [tags.fixo],
      installments: [
        {
          amount: 8650.0,
          dueDate: addDaysUtc(today, -24),
          paidAmount: 8650.0,
          paymentMethod: PaymentMethod.BANK_TRANSFER,
          paymentReference: 'FOLHA-M-1',
        },
      ],
    },
    {
      vendorId: vendors.equipe,
      categoryId: payCat.folha,
      notes: 'Folha e pró-labore — mês atual (previsão)',
      tagIds: [tags.fixo, tags.prioritario],
      installments: [
        {
          amount: 8650.0,
          dueDate: addDaysUtc(today, 8),
          paidAmount: 0,
        },
      ],
    },
    {
      vendorId: vendors.energia,
      categoryId: payCat.utilidades,
      notes: 'Energia elétrica — mês anterior (pago em lote)',
      tagIds: [tags.fixo],
      installments: [
        {
          amount: 588.4,
          dueDate: addDaysUtc(today, -34),
          paidAmount: 588.4,
          paymentDate: spDateTime(addDaysUtc(today, -34), 10, 0),
          paymentMethod: PaymentMethod.BANK_TRANSFER,
          paymentReference: 'LOTE-UTIL-01',
          paymentNotes: 'Pagamento em lote — utilidades do mês anterior',
          batchPaymentKey: 'batch-pay-utilities',
        },
      ],
    },
    {
      vendorId: vendors.internet,
      categoryId: payCat.utilidades,
      notes: 'Internet Fibra — mês anterior (pago em lote)',
      tagIds: [tags.fixo],
      installments: [
        {
          amount: 349.9,
          dueDate: addDaysUtc(today, -34),
          paidAmount: 349.9,
          paymentDate: spDateTime(addDaysUtc(today, -34), 10, 0),
          paymentMethod: PaymentMethod.BANK_TRANSFER,
          paymentReference: 'LOTE-UTIL-01',
          paymentNotes: 'Pagamento em lote — utilidades do mês anterior',
          batchPaymentKey: 'batch-pay-utilities',
        },
      ],
    },
    {
      vendorId: vendors.contabilidade,
      categoryId: payCat.impostos,
      notes: 'Honorários contábeis — mês anterior',
      tagIds: [tags.fixo],
      installments: [
        {
          amount: 890.0,
          dueDate: addDaysUtc(today, -27),
          paidAmount: 890.0,
          paymentMethod: PaymentMethod.BOLETO,
          paymentReference: 'BOL-CONT-M-1',
        },
      ],
    },
    {
      vendorId: vendors.medsupply,
      categoryId: payCat.insumos,
      notes: 'Compra de descartáveis e EPIs — mês retrasado',
      tagIds: [tags.variavel],
      installments: [
        {
          amount: 1120.0,
          dueDate: addDaysUtc(today, -58),
          paidAmount: 1120.0,
          paymentMethod: PaymentMethod.CHECK,
          paymentReference: 'CHQ-000184',
        },
      ],
    },
  ];

  for (const spec of payableSpecs) {
    await createPayableWithInstallments(
      tx,
      organizationId,
      spec,
      batchAllocations
    );
  }

  const receivableSpecs: ReceivableSeedSpec[] = [
    {
      customerId: customers.bruno,
      categoryId: recCat.avaliacoes,
      notes: 'Avaliação diagnóstica completa — título vencido em aberto',
      tagIds: [tags.urgente],
      installments: [
        {
          amount: 450.0,
          dueDate: addDaysUtc(today, -5),
          paidAmount: 0,
          notes: 'Vencido há 5 dias — enviar lembrete ao cliente',
          tagIds: [tags.urgente],
        },
      ],
    },
    {
      customerId: customers.vanguarda,
      categoryId: recCat.corporativo,
      notes: 'Programa Bem-Estar Corporativo — baixa parcial vencida',
      tagIds: [tags.empresa, tags.prioritario],
      installments: [
        {
          amount: 4800.0,
          dueDate: addDaysUtc(today, -8),
          paidAmount: 2000.0,
          paymentDate: spDateTime(addDaysUtc(today, -7), 15, 45),
          paymentMethod: PaymentMethod.BANK_TRANSFER,
          paymentReference: 'TED-VANGUARDA-01',
          paymentNotes: 'Primeira transferência parcial recebida',
          notes: 'Saldo remanescente de R$ 2.800,00 em aberto',
        },
      ],
    },
    {
      customerId: customers.technova,
      categoryId: recCat.corporativo,
      notes: 'Consultoria corporativa de saúde ocupacional (4 parcelas)',
      tagIds: [tags.empresa, tags.parcelado, tags.vip],
      installments: [
        {
          amount: 3500.0,
          dueDate: addDaysUtc(today, -30),
          paidAmount: 3500.0,
          paymentMethod: PaymentMethod.BANK_TRANSFER,
          paymentReference: 'TED-TECHNOVA-1',
        },
        {
          amount: 3500.0,
          dueDate: today,
          paidAmount: 0,
          notes: 'Parcela 2/4 — vence hoje',
          tagIds: [tags.prioritario],
        },
        {
          amount: 3500.0,
          dueDate: addDaysUtc(today, 30),
          paidAmount: 0,
        },
        {
          amount: 3500.0,
          dueDate: addDaysUtc(today, 60),
          paidAmount: 0,
        },
      ],
    },
    {
      customerId: customers.camila,
      categoryId: recCat.pacotes,
      notes: 'Pacote 6 sessões de acompanhamento (3 parcelas)',
      tagIds: [tags.parcelado],
      installments: [
        {
          amount: 720.0,
          dueDate: addDaysUtc(today, -28),
          paidAmount: 720.0,
          paymentMethod: PaymentMethod.CREDIT_CARD,
          paymentReference: 'CC-CAMILA-1',
        },
        {
          amount: 720.0,
          dueDate: addDaysUtc(today, 3),
          paidAmount: 360.0,
          paymentDate: spDateTime(addDaysUtc(today, -2), 14, 0),
          paymentMethod: PaymentMethod.PIX,
          paymentReference: 'PIX-CAMILA-2A',
          notes: 'Adiantamento de 50% da 2ª parcela',
        },
        {
          amount: 720.0,
          dueDate: addDaysUtc(today, 33),
          paidAmount: 0,
        },
      ],
    },
    {
      customerId: customers.patricia,
      categoryId: recCat.pacotes,
      notes: 'Pacote 4 sessões + avaliação — vence em 3 dias',
      tagIds: [tags.vip],
      installments: [
        {
          amount: 1280.0,
          dueDate: addDaysUtc(today, 3),
          paidAmount: 0,
        },
      ],
    },
    {
      customerId: customers.larissa,
      categoryId: recCat.workshops,
      notes: 'Inscrição Workshop Gestão de Rotina e Bem-Estar',
      tagIds: [tags.variavel],
      installments: [
        {
          amount: 490.0,
          dueDate: addDaysUtc(today, -12),
          paidAmount: 490.0,
          paymentMethod: PaymentMethod.PIX,
          paymentReference: 'PIX-WKSP-LAR',
        },
      ],
    },
    {
      customerId: customers.juliana,
      categoryId: recCat.pacotes,
      notes: 'Pacote Trimestral VIP — mês retrasado',
      tagIds: [tags.vip],
      installments: [
        {
          amount: 2400.0,
          dueDate: addDaysUtc(today, -56),
          paidAmount: 2400.0,
          paymentMethod: PaymentMethod.CREDIT_CARD,
          paymentReference: 'CC-JUL-TRIM',
        },
      ],
    },
    {
      customerId: customers.technova,
      categoryId: recCat.workshops,
      notes: 'Palestra SIPAT Saúde Corporativa — mês retrasado',
      tagIds: [tags.empresa],
      installments: [
        {
          amount: 4200.0,
          dueDate: addDaysUtc(today, -50),
          paidAmount: 4200.0,
          paymentMethod: PaymentMethod.ACCOUNT_CREDIT,
          paymentReference: 'CRED-SIPAT-01',
        },
      ],
    },
    {
      customerId: customers.vanguarda,
      categoryId: recCat.corporativo,
      notes: 'Avaliações admissionais lote mensal — mês passado',
      tagIds: [tags.empresa],
      installments: [
        {
          amount: 3150.0,
          dueDate: addDaysUtc(today, -21),
          paidAmount: 3150.0,
          paymentMethod: PaymentMethod.BOLETO,
          paymentReference: 'BOL-VANG-M-1',
        },
      ],
    },
    {
      customerId: customers.lucas,
      categoryId: recCat.consultas,
      notes: 'Sessões avulsas — recebido em lote no mês passado',
      tagIds: [tags.variavel],
      installments: [
        {
          amount: 320.0,
          dueDate: addDaysUtc(today, -19),
          paidAmount: 320.0,
          paymentDate: spDateTime(addDaysUtc(today, -18), 16, 0),
          paymentMethod: PaymentMethod.CASH,
          paymentReference: 'REC-LOTE-01',
          paymentNotes: 'Recebimento consolidado em dinheiro (2 sessões)',
          batchPaymentKey: 'batch-rec-lucas',
        },
        {
          amount: 320.0,
          dueDate: addDaysUtc(today, -18),
          paidAmount: 320.0,
          paymentDate: spDateTime(addDaysUtc(today, -18), 16, 0),
          paymentMethod: PaymentMethod.CASH,
          paymentReference: 'REC-LOTE-01',
          paymentNotes: 'Recebimento consolidado em dinheiro (2 sessões)',
          batchPaymentKey: 'batch-rec-lucas',
        },
      ],
    },
    {
      customerId: customers.beatriz,
      categoryId: recCat.avaliacoes,
      notes: 'Avaliação inicial — mês passado',
      tagIds: [tags.variavel],
      installments: [
        {
          amount: 420.0,
          dueDate: addDaysUtc(today, -36),
          paidAmount: 420.0,
          paymentMethod: PaymentMethod.DEBIT_CARD,
          paymentReference: 'DEB-BEA-01',
        },
      ],
    },
    {
      customerId: customers.thiago,
      categoryId: recCat.consultas,
      notes: 'Atendimento avulso com ajuste personalizado',
      tagIds: [tags.variavel],
      installments: [
        {
          amount: 295.0,
          dueDate: addDaysUtc(today, -15),
          paidAmount: 295.0,
          paymentMethod: PaymentMethod.OTHER,
          paymentReference: 'VALE-CONV-09',
          paymentNotes: 'Quitado via crédito de convênio',
        },
      ],
    },
    {
      customerId: customers.patricia,
      categoryId: recCat.consultas,
      notes: 'Consultas de acompanhamento — mês retrasado',
      tagIds: [tags.vip],
      installments: [
        {
          amount: 1180.0,
          dueDate: addDaysUtc(today, -62),
          paidAmount: 1180.0,
          paymentMethod: PaymentMethod.PIX,
          paymentReference: 'PIX-PAT-M-2',
        },
      ],
    },
  ];

  for (const spec of receivableSpecs) {
    await createReceivableWithInstallments(
      tx,
      organizationId,
      spec,
      batchAllocations
    );
  }

  await flushBatchPayments(tx, organizationId, batchAllocations);

  await tx.auditLog.createMany({
    data: [
      {
        organizationId,
        userId: sampleMembership?.userId ?? null,
        entity: 'organization',
        entityId: organizationId,
        action: AuditAction.UPDATE,
        oldData: { schedulingEnabled: false },
        newData: {
          schedulingEnabled: true,
          schedulingDefaultDurationMinutes: 60,
          schedulingTimeZone: TIME_ZONE,
        },
      },
      {
        organizationId,
        userId: sampleMembership?.userId ?? null,
        entity: 'account_recurrence',
        entityId: rentRecurrence.id,
        action: AuditAction.CREATE,
        newData: {
          accountType: 'PAYABLE',
          frequency: 'MONTHLY',
          amount: 4200,
        },
      },
    ],
  });

  const [
    categoriesCount,
    tagsCount,
    vendorsCount,
    customersCount,
    payablesCount,
    payableInstallmentsCount,
    payableItemsCount,
    receivablesCount,
    receivableInstallmentsCount,
    paymentsCount,
    recurrencesCount,
    rulesCount,
    blocksCount,
  ] = await Promise.all([
    tx.category.count({ where: { organizationId } }),
    tx.tag.count({ where: { organizationId } }),
    tx.vendor.count({ where: { organizationId } }),
    tx.customer.count({ where: { organizationId } }),
    tx.payable.count({ where: { organizationId } }),
    tx.payableInstallment.count({ where: { organizationId } }),
    tx.payableInstallmentItem.count({ where: { organizationId } }),
    tx.receivable.count({ where: { organizationId } }),
    tx.receivableInstallment.count({ where: { organizationId } }),
    tx.payment.count({ where: { organizationId } }),
    tx.accountRecurrence.count({ where: { organizationId } }),
    tx.schedulingAvailabilityRule.count({ where: { organizationId } }),
    tx.schedulingBlock.count({ where: { organizationId } }),
  ]);

  return {
    categories: categoriesCount,
    tags: tagsCount,
    vendors: vendorsCount,
    customers: customersCount,
    payables: payablesCount,
    payableInstallments: payableInstallmentsCount,
    payableInstallmentItems: payableItemsCount,
    receivables: receivablesCount,
    receivableInstallments: receivableInstallmentsCount,
    payments: paymentsCount,
    accountRecurrences: recurrencesCount,
    schedulingAvailabilityRules: rulesCount,
    schedulingBlocks: blocksCount,
    appointments: appointmentCount,
  };
}

/**
 * Executa a limpeza isolada e o seed completo de demonstração para a organização "Teste".
 *
 * Proteções de produção:
 * - Valida que o ID e o nome da organização alvo correspondem exatamente a "Teste".
 * - Exige `--confirm-remote` (ou `CONFIRM_REMOTE_SEED=YES`) para bancos fora de localhost.
 * - Executa limpeza e seed dentro de uma única transação PostgreSQL.
 * - Compara contagens de todas as demais organizações antes e depois, revertendo em caso de divergência.
 */
async function main(): Promise<void> {
  const options = parseCliOptions();
  const databaseUrl = resolveDatabaseUrl();
  const parsedUrl = parseUrl(databaseUrl);
  const local = isLocalDatabase(databaseUrl);

  console.log(
    `[seed-demo-teste] Banco alvo: ${parsedUrl.hostname}:${parsedUrl.port || '5432'}/${parsedUrl.pathname.replace(/^\//, '')} (${local ? 'LOCAL' : 'REMOTO'})`
  );
  console.log(
    `[seed-demo-teste] Modo: ${options.dryRun ? 'DRY-RUN (sem alterações)' : 'EXECUÇÃO REAL'}`
  );

  if (!local && !options.dryRun && !options.confirmRemote) {
    throw new Error(
      'Banco remoto detectado. Para executar em produção/remoto, passe --confirm-remote (ou CONFIRM_REMOTE_SEED=YES) após realizar o backup.'
    );
  }

  if (local && options.confirmRemote) {
    throw new Error(
      'Flag --confirm-remote informada, mas a conexão aponta para banco LOCAL (localhost). Verifique se DIRECT_DATABASE_URL/DATABASE_URL do Neon foi preenchida corretamente.'
    );
  }

  const pool = new Pool(buildPoolConfig(databaseUrl));
  const schema = parsedUrl.searchParams.get('schema')?.trim() || undefined;
  const adapter = new PrismaPg(pool, schema ? { schema } : undefined);
  const prisma = new PrismaClient({ adapter });

  try {
    const targetOrg = await prisma.organization.findUnique({
      where: { id: options.targetOrgId },
      select: { id: true, name: true, isActive: true },
    });

    if (!targetOrg) {
      throw new Error(
        `Organização alvo (${options.targetOrgId}) não encontrada no banco.`
      );
    }

    if (targetOrg.name.trim().toLowerCase() !== EXPECTED_ORG_NAME) {
      throw new Error(
        `Organização alvo possui nome "${targetOrg.name}", esperado "${EXPECTED_ORG_NAME}". Operação abortada por segurança.`
      );
    }

    console.log(
      `[seed-demo-teste] Organização validada: "${targetOrg.name}" (${targetOrg.id})`
    );

    if (options.dryRun) {
      const [otherOrgs, targetCounts] = await Promise.all([
        captureOtherOrgsSnapshot(prisma, targetOrg.id),
        Promise.all([
          prisma.customer.count({ where: { organizationId: targetOrg.id } }),
          prisma.vendor.count({ where: { organizationId: targetOrg.id } }),
          prisma.category.count({ where: { organizationId: targetOrg.id } }),
          prisma.tag.count({ where: { organizationId: targetOrg.id } }),
          prisma.payable.count({ where: { organizationId: targetOrg.id } }),
          prisma.receivable.count({ where: { organizationId: targetOrg.id } }),
          prisma.payment.count({ where: { organizationId: targetOrg.id } }),
          prisma.accountRecurrence.count({
            where: { organizationId: targetOrg.id },
          }),
          prisma.appointment.count({ where: { organizationId: targetOrg.id } }),
        ]),
      ]);

      console.log(
        '[seed-demo-teste] DRY-RUN — registros atuais na organização Teste:',
        {
          customers: targetCounts[0],
          vendors: targetCounts[1],
          categories: targetCounts[2],
          tags: targetCounts[3],
          payables: targetCounts[4],
          receivables: targetCounts[5],
          payments: targetCounts[6],
          accountRecurrences: targetCounts[7],
          appointments: targetCounts[8],
        }
      );
      console.log(
        '[seed-demo-teste] DRY-RUN — outras organizações protegidas:',
        otherOrgs.organizations
      );
      return;
    }

    const now = new Date();
    const result = await prisma.$transaction(
      async tx => {
        const beforeOtherOrgs = await captureOtherOrgsSnapshot(
          tx,
          targetOrg.id
        );
        const deleted = await cleanTargetOrganizationData(tx, targetOrg.id);
        const created = await seedDemoData(tx, targetOrg.id, now);
        const afterOtherOrgs = await captureOtherOrgsSnapshot(tx, targetOrg.id);

        assertIsolationSnapshotsMatch(beforeOtherOrgs, afterOtherOrgs);

        return {
          deleted,
          created,
          protectedOrgs: afterOtherOrgs.organizations,
        };
      },
      {
        maxWait: 30_000,
        timeout: 120_000,
      }
    );

    console.log(
      '[seed-demo-teste] Limpeza concluída na organização Teste:',
      result.deleted
    );
    console.log(
      '[seed-demo-teste] Seed de demonstração inserido com sucesso:',
      result.created
    );
    console.log(
      `[seed-demo-teste] Auditoria de isolamento APROVADA: ${result.protectedOrgs} outras organizações permaneceram 100% intactas.`
    );
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[seed-demo-teste] ERRO: ${message}`);
  process.exitCode = 1;
});
