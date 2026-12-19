import {
  OrganizationsRepository,
  PayableInstallmentsRepository,
  ReceivableInstallmentsRepository,
} from '../../infrastructure/database';
import { AccountStatus } from '../../infrastructure/database/prisma-client';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  const organizationId = 'org-123';
  let organizationsRepository: {
    findNotificationSettingsOrThrow: ReturnType<typeof vi.fn>;
  };
  let payableInstallmentsRepository: {
    findDueAlerts: ReturnType<typeof vi.fn>;
  };
  let receivableInstallmentsRepository: {
    findDueAlerts: ReturnType<typeof vi.fn>;
  };
  let service: NotificationsService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-18T12:00:00.000Z'));

    organizationsRepository = {
      findNotificationSettingsOrThrow: vi.fn().mockResolvedValue({
        notificationLeadDays: 7,
        notificationPollingSeconds: 60,
        showOverdueNotifications: true,
      }),
    };
    payableInstallmentsRepository = {
      findDueAlerts: vi.fn().mockResolvedValue([]),
    };
    receivableInstallmentsRepository = {
      findDueAlerts: vi.fn().mockResolvedValue([]),
    };

    service = new NotificationsService(
      organizationsRepository as unknown as OrganizationsRepository,
      payableInstallmentsRepository as unknown as PayableInstallmentsRepository,
      receivableInstallmentsRepository as unknown as ReceivableInstallmentsRepository
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns counterpartyId, relative days, pendingAmount and merged tags for payable and receivable alerts', async () => {
    payableInstallmentsRepository.findDueAlerts.mockResolvedValue([
      {
        id: 'p-inst-1',
        installmentNumber: 3,
        totalInstallments: 12,
        amount: 500,
        paidAmount: 200,
        dueDate: new Date('2026-12-15T00:00:00.000Z'),
        status: AccountStatus.PARTIAL,
        tags: [
          { tag: { id: 'tag-1', name: 'Fixa', color: '#2563eb' } },
          { tag: { id: 'tag-2', name: 'Urgente', color: '#ef4444' } },
        ],
        payable: {
          id: 'pay-1',
          vendor: { id: 'vendor-1', name: 'Energisa' },
          category: { name: 'Energia' },
          tags: [{ tag: { id: 'tag-1', name: 'Fixa', color: '#2563eb' } }],
        },
      },
      {
        id: 'p-inst-2',
        installmentNumber: 1,
        totalInstallments: 1,
        amount: 120.5,
        paidAmount: 0,
        dueDate: new Date('2026-12-18T00:00:00.000Z'),
        status: AccountStatus.PENDING,
        tags: [],
        payable: {
          id: 'pay-2',
          vendor: { id: 'vendor-2', name: 'Internet Corp' },
          category: null,
          tags: [],
        },
      },
    ]);

    receivableInstallmentsRepository.findDueAlerts.mockResolvedValue([
      {
        id: 'r-inst-1',
        installmentNumber: 2,
        totalInstallments: 4,
        amount: 1000,
        receivedAmount: 250,
        dueDate: new Date('2026-12-22T00:00:00.000Z'),
        status: AccountStatus.PARTIAL,
        tags: [{ tag: { id: 'tag-3', name: 'Contrato', color: null } }],
        receivable: {
          id: 'rec-1',
          customer: { id: 'customer-1', name: 'Cliente ACME' },
          category: { name: 'Serviços' },
          tags: [
            { tag: { id: 'tag-4', name: 'Recorrente', color: '#10b981' } },
          ],
        },
      },
    ]);

    const result = await service.getDueAlerts(organizationId, 50);

    expect(
      organizationsRepository.findNotificationSettingsOrThrow
    ).toHaveBeenCalledWith(organizationId);
    expect(payableInstallmentsRepository.findDueAlerts).toHaveBeenCalledWith(
      organizationId,
      { lte: new Date('2026-12-25T00:00:00.000Z') }
    );
    expect(receivableInstallmentsRepository.findDueAlerts).toHaveBeenCalledWith(
      organizationId,
      { lte: new Date('2026-12-25T00:00:00.000Z') }
    );

    expect(result.total).toBe(3);
    expect(result.data).toEqual([
      {
        notificationId: 'PAYABLE:p-inst-1:2026-12-15',
        accountType: 'PAYABLE',
        installmentId: 'p-inst-1',
        accountId: 'pay-1',
        counterpartyId: 'vendor-1',
        counterpartyName: 'Energisa',
        categoryName: 'Energia',
        tags: [
          { id: 'tag-1', name: 'Fixa', color: '#2563eb' },
          { id: 'tag-2', name: 'Urgente', color: '#ef4444' },
        ],
        dueDate: '2026-12-15',
        daysUntilDue: -3,
        isOverdue: true,
        pendingAmount: 300,
        amount: 500,
        paidAmount: 200,
        receivedAmount: null,
        installmentNumber: 3,
        totalInstallments: 12,
        status: AccountStatus.PARTIAL,
      },
      {
        notificationId: 'PAYABLE:p-inst-2:2026-12-18',
        accountType: 'PAYABLE',
        installmentId: 'p-inst-2',
        accountId: 'pay-2',
        counterpartyId: 'vendor-2',
        counterpartyName: 'Internet Corp',
        categoryName: null,
        tags: [],
        dueDate: '2026-12-18',
        daysUntilDue: 0,
        isOverdue: false,
        pendingAmount: 120.5,
        amount: 120.5,
        paidAmount: 0,
        receivedAmount: null,
        installmentNumber: 1,
        totalInstallments: 1,
        status: AccountStatus.PENDING,
      },
      {
        notificationId: 'RECEIVABLE:r-inst-1:2026-12-22',
        accountType: 'RECEIVABLE',
        installmentId: 'r-inst-1',
        accountId: 'rec-1',
        counterpartyId: 'customer-1',
        counterpartyName: 'Cliente ACME',
        categoryName: 'Serviços',
        tags: [
          { id: 'tag-4', name: 'Recorrente', color: '#10b981' },
          { id: 'tag-3', name: 'Contrato', color: null },
        ],
        dueDate: '2026-12-22',
        daysUntilDue: 4,
        isOverdue: false,
        pendingAmount: 750,
        amount: 1000,
        paidAmount: null,
        receivedAmount: 250,
        installmentNumber: 2,
        totalInstallments: 4,
        status: AccountStatus.PARTIAL,
      },
    ]);
  });

  it('filters from today onward when showOverdueNotifications is false', async () => {
    organizationsRepository.findNotificationSettingsOrThrow.mockResolvedValue({
      notificationLeadDays: 5,
      notificationPollingSeconds: 30,
      showOverdueNotifications: false,
    });

    await service.getDueAlerts('org-other');

    expect(payableInstallmentsRepository.findDueAlerts).toHaveBeenCalledWith(
      'org-other',
      {
        gte: new Date('2026-12-18T00:00:00.000Z'),
        lte: new Date('2026-12-23T00:00:00.000Z'),
      }
    );
    expect(receivableInstallmentsRepository.findDueAlerts).toHaveBeenCalledWith(
      'org-other',
      {
        gte: new Date('2026-12-18T00:00:00.000Z'),
        lte: new Date('2026-12-23T00:00:00.000Z'),
      }
    );
  });
});
