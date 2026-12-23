import { test, expect, fulfillJson } from '../../fixtures/mocked.ts';

const MOCK_DASHBOARD_DATA = {
  payableInstallments: {
    totals: {
      total: 1699.9,
      paid: 1200,
      pending: 199.9,
      partial: 300,
      overdue: 300,
      count: 5,
      openCount: 2,
    },
    toPay: 499.9,
    overdue: [],
    upcoming: [],
  },
  receivableInstallments: {
    totals: {
      total: 750,
      paid: 750,
      pending: 0,
      partial: 0,
      overdue: 0,
      count: 2,
      openCount: 0,
    },
    toReceive: 0,
    overdue: [],
    upcoming: [],
  },
  balance: {
    toReceive: 0,
    toPay: 499.9,
    net: -499.9,
  },
  paidInPeriod: 1200,
  receivedInPeriod: 750,
};

const MOCK_MONTHLY_PAYABLES = {
  type: 'PAYABLE',
  totalPendingAmount: 499.9,
  count: 2,
  items: [
    {
      installmentId: 'inst-overdue',
      accountId: 'pay-1',
      accountType: 'PAYABLE',
      counterpartyId: 'vendor-energisa',
      counterpartyName: 'Energisa',
      installmentNumber: 3,
      totalInstallments: 12,
      dueDate: '2026-12-15T00:00:00.000Z',
      daysUntilDue: -3,
      status: 'PARTIAL',
      amount: 500,
      settledAmount: 200,
      pendingAmount: 300,
      categoryName: 'Energia',
      categoryColor: '#0ea5e9',
      tags: [{ id: 'tag-fixa', name: 'Fixa', color: '#2563eb' }],
    },
    {
      installmentId: 'inst-upcoming',
      accountId: 'pay-2',
      accountType: 'PAYABLE',
      counterpartyId: 'vendor-internet',
      counterpartyName: 'Internet Corp',
      installmentNumber: 1,
      totalInstallments: 1,
      dueDate: '2026-12-26T00:00:00.000Z',
      daysUntilDue: 4,
      status: 'PENDING',
      amount: 199.9,
      settledAmount: 0,
      pendingAmount: 199.9,
      categoryName: 'Telecom',
      categoryColor: '#10b981',
      tags: [{ id: 'tag-net', name: 'Escritório', color: '#10b981' }],
    },
  ],
};

async function setupBaseMocks(page: import('@playwright/test').Page) {
  await page.route('**/api/auth/refresh', async route => {
    await fulfillJson(route, {
      accessToken: 'mock-access-token',
      user: {
        id: 'user-owner',
        email: 'owner@paytrack.test',
        name: 'Usuário Owner',
        isSystemAdmin: false,
        currentOrganization: {
          id: 'org-1',
          name: 'Organização Demo',
          role: 'OWNER',
        },
        availableOrganizations: [
          { id: 'org-1', name: 'Organização Demo', role: 'OWNER' },
        ],
      },
    });
  });

  await page.route('**/api/organization', async route => {
    await fulfillJson(route, {
      id: 'org-1',
      name: 'Organização Demo',
      notificationLeadDays: 7,
      notificationPollingSeconds: 60,
      showOverdueNotifications: true,
    });
  });

  await page.route('**/api/notifications/due-alerts**', async route => {
    await fulfillJson(route, { data: [], total: 0 });
  });

  await page.route('**/api/dashboard/projection-years**', async route => {
    await fulfillJson(route, [2026]);
  });

  await page.route('**/api/dashboard?**', async route => {
    await fulfillJson(route, MOCK_DASHBOARD_DATA);
  });

  await page.route('**/api/vendors**', async route => {
    await fulfillJson(route, [
      { id: 'vendor-energisa', name: 'Energisa' },
      { id: 'vendor-internet', name: 'Internet Corp' },
    ]);
  });

  await page.route('**/api/categories**', async route => {
    await fulfillJson(route, [
      { id: 'cat-energia', name: 'Energia', type: 'PAYABLE' },
    ]);
  });

  await page.route('**/api/tags**', async route => {
    await fulfillJson(route, []);
  });

  await page.route('**/api/payables**', async route => {
    await fulfillJson(route, {
      data: [
        {
          id: 'pay-1',
          amount: 500,
          paidAmount: 200,
          status: 'PARTIAL',
          vendor: { id: 'vendor-energisa', name: 'Energisa' },
          category: { id: 'cat-energia', name: 'Energia', color: '#0ea5e9' },
          tags: [],
          installments: [
            {
              id: 'inst-overdue',
              installmentNumber: 3,
              totalInstallments: 12,
              amount: 500,
              paidAmount: 200,
              dueDate: '2026-12-15T00:00:00.000Z',
              status: 'PARTIAL',
              tags: [],
            },
          ],
        },
      ],
      total: 1,
      summary: { totalAmount: 500, paidAmount: 200, pendingAmount: 300 },
    });
  });
}

test.describe('Dashboard — Detalhamento rápido do resumo mensal', () => {
  test('abre drawer apenas pelo botão da contagem, reconcilia openCount, filtra e redireciona com Ver conta', async ({
    page,
  }) => {
    await setupBaseMocks(page);

    let monthlyRequests = 0;
    await page.route('**/api/dashboard/monthly-installments**', async route => {
      monthlyRequests += 1;
      await fulfillJson(route, MOCK_MONTHLY_PAYABLES);
    });

    await page.goto('/dashboard');

    const payableCountButton = page.getByTestId(
      'dashboard-payable-count-button'
    );
    const receivableCountButton = page.getByTestId(
      'dashboard-receivable-count-button'
    );

    await expect(payableCountButton).toHaveText('2 parcelas');
    await expect(payableCountButton).toBeEnabled();
    await expect(receivableCountButton).toHaveText('Nenhuma parcela');
    await expect(receivableCountButton).toBeDisabled();
    expect(monthlyRequests).toBe(0);

    await page.getByText('A Pagar', { exact: true }).click();
    await expect(page.getByTestId('monthly-summary-drawer')).toHaveCount(0);
    expect(monthlyRequests).toBe(0);

    await payableCountButton.click();

    const drawer = page.getByTestId('monthly-summary-drawer');
    await expect(drawer).toBeVisible();
    expect(monthlyRequests).toBe(1);

    await expect(drawer.getByText('A Pagar — Mês vigente')).toBeVisible();
    await expect(drawer.getByText(/R\$\s*499,90/)).toBeVisible();
    await expect(drawer.getByText('Vencidas (1)')).toBeVisible();
    await expect(drawer.getByText('A vencer (1)')).toBeVisible();
    await expect(
      drawer.getByText(/Parcial • R\$\s*200,00 já pago/i)
    ).toBeVisible();
    await expect(drawer.getByRole('button', { name: 'Pagar' })).toHaveCount(0);

    const searchInput = drawer.getByPlaceholder(
      'Buscar fornecedor, categoria ou tag...'
    );
    await searchInput.fill('inexistente');
    await expect(
      drawer.getByText('Nenhuma parcela encontrada para a busca informada.')
    ).toBeVisible();
    await drawer.getByText('Limpar busca').click();
    await expect(drawer.getByText('Energisa')).toBeVisible();

    const energisaCard = drawer.getByTestId(
      'monthly-installment-card-inst-overdue'
    );
    await energisaCard.getByRole('button', { name: 'Ver conta' }).click();

    await expect(drawer).toHaveCount(0);
    await expect(page).toHaveURL(
      /\/payables\?vendorId=vendor-energisa&accountId=pay-1&installmentId=inst-overdue/
    );
  });

  test('exibe erro com retry e funciona em viewport mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setupBaseMocks(page);

    let attempt = 0;
    await page.route('**/api/dashboard/monthly-installments**', async route => {
      attempt += 1;
      if (attempt === 1) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Erro interno' }),
        });
        return;
      }
      await fulfillJson(route, MOCK_MONTHLY_PAYABLES);
    });

    await page.goto('/dashboard');
    await page.getByTestId('dashboard-payable-count-button').click();

    const drawer = page.getByTestId('monthly-summary-drawer');
    await expect(drawer).toBeVisible();
    await expect(
      drawer.getByText('Não foi possível carregar as parcelas do mês vigente.')
    ).toBeVisible();

    await drawer.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(drawer.getByText('Energisa')).toBeVisible();
    await expect(drawer.getByText('Internet Corp')).toBeVisible();
  });
});
