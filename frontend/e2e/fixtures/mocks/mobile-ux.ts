import type { Page } from '@playwright/test';
import { fulfillJson, type MockHandler } from '../mocked.ts';

export const MOBILE_UX_FIXTURES = {
  vendor: {
    id: 'vendor-energia-sul',
    name: 'Energia Sul',
  },
  customer: {
    id: 'customer-horizonte',
    name: 'Cliente Horizonte',
  },
  payableCategory: {
    id: 'cat-utilidades',
    name: 'Utilidades',
    color: '#2563eb',
    type: 'PAYABLE',
  },
  receivableCategory: {
    id: 'cat-servicos',
    name: 'Serviços',
    color: '#10b981',
    type: 'RECEIVABLE',
  },
  tag: {
    id: 'tag-recorrente',
    name: 'Recorrente',
    color: '#7c3aed',
  },
  payableId: 'payable-energia-1',
  receivableId: 'receivable-horizonte-1',
} as const;

const mockDashboardData = {
  payableInstallments: {
    totals: {
      total: 500,
      paid: 250,
      pending: 250,
      partial: 0,
      overdue: 0,
      count: 2,
    },
    toPay: 250,
    overdue: [],
    upcoming: [],
  },
  receivableInstallments: {
    totals: {
      total: 600,
      paid: 600,
      pending: 0,
      partial: 0,
      overdue: 0,
      count: 2,
    },
    toReceive: 0,
    overdue: [],
    upcoming: [],
  },
  balance: {
    toReceive: 0,
    toPay: 250,
    net: -250,
  },
  paidInPeriod: 250,
  receivedInPeriod: 600,
};

const mockPayable = {
  id: MOBILE_UX_FIXTURES.payableId,
  amount: 500,
  paidAmount: 250,
  status: 'PARTIAL',
  nextUnpaidDueDate: '2026-12-25T12:00:00.000Z',
  nextUnpaidAmount: 250,
  totalInstallments: 2,
  notes: 'Conta mensal de energia',
  vendor: MOBILE_UX_FIXTURES.vendor,
  category: MOBILE_UX_FIXTURES.payableCategory,
  tags: [{ tag: MOBILE_UX_FIXTURES.tag }],
  createdAt: '2026-12-01T12:00:00.000Z',
  installments: [
    {
      id: 'inst-pay-1',
      installmentNumber: 1,
      totalInstallments: 2,
      amount: 250,
      paidAmount: 250,
      dueDate: '2026-12-10T12:00:00.000Z',
      status: 'PAID',
      tags: [],
      payable: {
        id: MOBILE_UX_FIXTURES.payableId,
        vendor: MOBILE_UX_FIXTURES.vendor,
      },
    },
    {
      id: 'inst-pay-2',
      installmentNumber: 2,
      totalInstallments: 2,
      amount: 250,
      paidAmount: 0,
      dueDate: '2026-12-25T12:00:00.000Z',
      status: 'PENDING',
      tags: [],
      payable: {
        id: MOBILE_UX_FIXTURES.payableId,
        vendor: MOBILE_UX_FIXTURES.vendor,
      },
    },
  ],
};

const mockReceivable = {
  id: MOBILE_UX_FIXTURES.receivableId,
  amount: 600,
  receivedAmount: 300,
  status: 'PARTIAL',
  nextUnpaidDueDate: '2026-12-28T12:00:00.000Z',
  nextUnpaidAmount: 300,
  totalInstallments: 2,
  notes: 'Consultoria mensal',
  customer: MOBILE_UX_FIXTURES.customer,
  category: MOBILE_UX_FIXTURES.receivableCategory,
  tags: [],
  createdAt: '2026-12-01T12:00:00.000Z',
  installments: [
    {
      id: 'inst-rec-1',
      installmentNumber: 1,
      totalInstallments: 2,
      amount: 300,
      receivedAmount: 300,
      dueDate: '2026-12-10T12:00:00.000Z',
      status: 'PAID',
      tags: [],
      receivable: {
        id: MOBILE_UX_FIXTURES.receivableId,
        customer: MOBILE_UX_FIXTURES.customer,
      },
    },
    {
      id: 'inst-rec-2',
      installmentNumber: 2,
      totalInstallments: 2,
      amount: 300,
      receivedAmount: 0,
      dueDate: '2026-12-28T12:00:00.000Z',
      status: 'PENDING',
      tags: [],
      receivable: {
        id: MOBILE_UX_FIXTURES.receivableId,
        customer: MOBILE_UX_FIXTURES.customer,
      },
    },
  ],
};

const mockPayablePaymentHistory = [
  {
    id: 'hist-pay-1',
    amount: 250,
    paymentDate: '2026-12-10T14:30:00.000Z',
    paymentMethod: 'CREDIT_CARD',
    reference: 'COMP-CC-9021',
    notes: 'Pago com comprovante anexado',
    allocations: [
      {
        id: 'alloc-hist-1',
        amount: 250,
        installmentNumber: 1,
        installmentId: 'inst-pay-1',
      },
    ],
  },
];

const mockPaymentsList = [
  {
    id: 'payment-single-1',
    amount: 250,
    paymentDate: '2026-12-10T14:30:00.000Z',
    method: 'PIX',
    reference: 'PIX-2026-001',
    notes: 'Transferência imediata via app',
    createdAt: '2026-12-10T14:30:00.000Z',
    allocations: [
      {
        id: 'alloc-single-1',
        amount: 250,
        payableInstallment: {
          id: 'inst-pay-1',
          installmentNumber: 1,
          totalInstallments: 2,
          amount: 250,
          payable: {
            id: MOBILE_UX_FIXTURES.payableId,
            vendor: { name: MOBILE_UX_FIXTURES.vendor.name },
          },
        },
      },
    ],
  },
  {
    id: 'payment-multi-2',
    amount: 600,
    paymentDate: '2026-12-12T16:15:00.000Z',
    method: 'BANK_TRANSFER',
    reference: 'TED-8842',
    notes: 'Lote quinzenal de recebimentos',
    createdAt: '2026-12-12T16:15:00.000Z',
    allocations: [
      {
        id: 'alloc-multi-1',
        amount: 300,
        receivableInstallment: {
          id: 'inst-rec-1',
          installmentNumber: 1,
          totalInstallments: 2,
          amount: 300,
          receivable: {
            id: MOBILE_UX_FIXTURES.receivableId,
            customer: { name: MOBILE_UX_FIXTURES.customer.name },
          },
        },
      },
      {
        id: 'alloc-multi-2',
        amount: 300,
        receivableInstallment: {
          id: 'inst-rec-2',
          installmentNumber: 2,
          totalInstallments: 2,
          amount: 300,
          receivable: {
            id: MOBILE_UX_FIXTURES.receivableId,
            customer: { name: MOBILE_UX_FIXTURES.customer.name },
          },
        },
      },
    ],
  },
];

export const mockMobileUxHandlers: MockHandler = async (page: Page) => {
  await page.route('**/api/dashboard/projection-years**', async route => {
    await fulfillJson(route, [2026]);
  });

  await page.route('**/api/dashboard**', async route => {
    await fulfillJson(route, mockDashboardData);
  });

  await page.route('**/api/vendors**', async route => {
    await fulfillJson(route, [MOBILE_UX_FIXTURES.vendor]);
  });

  await page.route('**/api/customers**', async route => {
    await fulfillJson(route, [MOBILE_UX_FIXTURES.customer]);
  });

  await page.route('**/api/categories**', async route => {
    const url = new URL(route.request().url());
    const type = url.searchParams.get('type');
    if (type === 'RECEIVABLE') {
      await fulfillJson(route, [MOBILE_UX_FIXTURES.receivableCategory]);
      return;
    }
    await fulfillJson(route, [MOBILE_UX_FIXTURES.payableCategory]);
  });

  await page.route('**/api/tags**', async route => {
    await fulfillJson(route, [MOBILE_UX_FIXTURES.tag]);
  });

  await page.route('**/api/payables**', async route => {
    if (route.request().method() === 'POST') {
      await fulfillJson(route, mockPayable, 201);
      return;
    }
    await fulfillJson(route, { data: [mockPayable], total: 1 });
  });

  await page.route('**/api/payables/*/payments**', async route => {
    await fulfillJson(route, mockPayablePaymentHistory);
  });

  await page.route('**/api/receivables**', async route => {
    if (route.request().method() === 'POST') {
      await fulfillJson(route, mockReceivable, 201);
      return;
    }
    await fulfillJson(route, { data: [mockReceivable], total: 1 });
  });

  await page.route('**/api/receivables/*/payments**', async route => {
    await fulfillJson(route, []);
  });

  await page.route('**/api/payments**', async route => {
    if (route.request().method() === 'POST') {
      await fulfillJson(route, mockPaymentsList[0], 201);
      return;
    }
    await fulfillJson(route, {
      data: mockPaymentsList,
      total: mockPaymentsList.length,
    });
  });

  await page.route('**/api/payments/**', async route => {
    if (route.request().method() === 'PATCH') {
      await fulfillJson(route, mockPaymentsList[0]);
      return;
    }
    await fulfillJson(route, {});
  });
};
