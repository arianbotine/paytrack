import { test, expect, fulfillJson } from '../../fixtures/mocked.ts';

const MOCK_DASHBOARD_DATA = {
  payableInstallments: {
    totals: {
      total: 699.9,
      paid: 200,
      pending: 499.9,
      partial: 0,
      overdue: 300,
      count: 2,
    },
    toPay: 499.9,
    overdue: [],
    upcoming: [],
  },
  receivableInstallments: {
    totals: {
      total: 750,
      paid: 0,
      pending: 750,
      partial: 0,
      overdue: 0,
      count: 1,
    },
    toReceive: 750,
    overdue: [],
    upcoming: [],
  },
  balance: {
    toReceive: 750,
    toPay: 499.9,
    net: 250.1,
  },
  paidInPeriod: 200,
  receivedInPeriod: 0,
};

const SAMPLE_ALERTS = [
  {
    notificationId: 'PAYABLE:inst-overdue:2026-12-15',
    accountType: 'PAYABLE',
    installmentId: 'inst-overdue',
    accountId: 'pay-1',
    counterpartyId: 'vendor-energisa',
    counterpartyName: 'Energisa',
    categoryName: 'Energia',
    tags: [{ id: 'tag-fixa', name: 'Fixa', color: '#2563eb' }],
    dueDate: '2026-12-15',
    daysUntilDue: -3,
    isOverdue: true,
    pendingAmount: 300,
    amount: 500,
    paidAmount: 200,
    receivedAmount: null,
    installmentNumber: 3,
    totalInstallments: 12,
    status: 'PARTIAL',
  },
  {
    notificationId: 'RECEIVABLE:inst-today:2026-12-18',
    accountType: 'RECEIVABLE',
    installmentId: 'inst-today',
    accountId: 'rec-1',
    counterpartyId: 'customer-acme',
    counterpartyName: 'Cliente ACME',
    categoryName: 'Serviços',
    tags: [],
    dueDate: '2026-12-18',
    daysUntilDue: 0,
    isOverdue: false,
    pendingAmount: 750,
    amount: 750,
    paidAmount: null,
    receivedAmount: 0,
    installmentNumber: 1,
    totalInstallments: 1,
    status: 'PENDING',
  },
  {
    notificationId: 'PAYABLE:inst-upcoming:2026-12-22',
    accountType: 'PAYABLE',
    installmentId: 'inst-upcoming',
    accountId: 'pay-2',
    counterpartyId: 'vendor-internet',
    counterpartyName: 'Internet Corp',
    categoryName: 'Telecom',
    tags: [{ id: 'tag-net', name: 'Escritório', color: '#10b981' }],
    dueDate: '2026-12-22',
    daysUntilDue: 4,
    isOverdue: false,
    pendingAmount: 199.9,
    amount: 199.9,
    paidAmount: 0,
    receivedAmount: null,
    installmentNumber: 2,
    totalInstallments: 6,
    status: 'PENDING',
  },
];

async function mockAuthSession(
  page: import('@playwright/test').Page,
  role: 'OWNER' | 'ADMIN' | 'ACCOUNTANT' | 'VIEWER' = 'OWNER'
) {
  await page.route('**/api/auth/refresh', async route => {
    await fulfillJson(route, {
      accessToken: 'mock-access-token',
      user: {
        id: `user-${role.toLowerCase()}`,
        email: `${role.toLowerCase()}@paytrack.test`,
        name: `Usuário ${role}`,
        isSystemAdmin: false,
        currentOrganization: {
          id: 'org-1',
          name: 'Organização Demo',
          role,
        },
        availableOrganizations: [
          { id: 'org-1', name: 'Organização Demo', role },
        ],
      },
    });
  });
}

async function mockCommonDashboardAndPayables(
  page: import('@playwright/test').Page
) {
  await page.route('**/api/organization', async route => {
    await fulfillJson(route, {
      id: 'org-1',
      name: 'Organização Demo',
      notificationLeadDays: 7,
      notificationPollingSeconds: 60,
      showOverdueNotifications: true,
    });
  });

  await page.route('**/api/dashboard/projection-years**', async route => {
    await fulfillJson(route, { years: [2026] });
  });

  await page.route('**/api/dashboard**', async route => {
    await fulfillJson(route, MOCK_DASHBOARD_DATA);
  });

  await page.route('**/api/vendors**', async route => {
    await fulfillJson(route, [{ id: 'vendor-energisa', name: 'Energisa' }]);
  });

  await page.route('**/api/categories**', async route => {
    await fulfillJson(route, [
      { id: 'cat-energia', name: 'Energia', type: 'PAYABLE' },
    ]);
  });

  await page.route('**/api/tags**', async route => {
    await fulfillJson(route, []);
  });

  await page.route('**/api/payables/*/payments**', async route => {
    await fulfillJson(route, []);
  });

  await page.route('**/api/payables**', async route => {
    const url = new URL(route.request().url());
    const vendorId = url.searchParams.get('vendorId');
    const payable = {
      id: 'pay-1',
      vendorId: 'vendor-energisa',
      vendor: { id: 'vendor-energisa', name: 'Energisa' },
      categoryId: 'cat-energia',
      category: { id: 'cat-energia', name: 'Energia', color: '#2563eb' },
      amount: 500,
      paidAmount: 200,
      status: 'PARTIAL',
      nextUnpaidDueDate: '2026-12-15T00:00:00.000Z',
      nextUnpaidAmount: 300,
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
          isOverdue: true,
          tags: [],
        },
      ],
    };

    if (vendorId && vendorId !== 'vendor-energisa') {
      await fulfillJson(route, { data: [], total: 0 });
      return;
    }

    await fulfillJson(route, { data: [payable], total: 1 });
  });
}

test.describe('Due Notifications Center (Mocked)', () => {
  test('desktop: exibe grupos com subtotais, filtros, sem Dispensar, mantém Drawer aberto no pagamento e navega em Ver conta', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await mockAuthSession(page, 'OWNER');
    await mockCommonDashboardAndPayables(page);

    await page.route('**/api/notifications/due-alerts**', async route => {
      await fulfillJson(route, {
        data: SAMPLE_ALERTS,
        total: SAMPLE_ALERTS.length,
        settings: {
          notificationLeadDays: 7,
          notificationPollingSeconds: 60,
          showOverdueNotifications: true,
        },
      });
    });

    await page.goto('/dashboard');

    const badge = page.getByTestId('notification-badge');
    await expect(badge).toHaveAttribute('data-urgency', 'error', {
      timeout: 10_000,
    });
    await expect(badge).toContainText('3');

    await page
      .getByRole('button', { name: /Notificações de vencimento/i })
      .click();

    await expect(
      page.getByRole('heading', { name: 'Alertas de vencimento' })
    ).toBeVisible();
    await expect(page.getByText('Vencidas (1)')).toBeVisible();
    await expect(page.getByText('Vence hoje (1)')).toBeVisible();
    await expect(page.getByText('Próximas (1)')).toBeVisible();
    await expect(page.getByText(/Parcial • R\$\s*200,00 já pago/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Dispensar' })).toHaveCount(
      0
    );

    await page.getByRole('button', { name: 'A pagar (2)' }).click();
    await expect(page.getByText('Cliente ACME')).toHaveCount(0);
    await expect(page.getByText('Energisa')).toBeVisible();

    const searchInput = page.getByLabel('Buscar alertas de vencimento');
    await searchInput.fill('Internet');
    await expect(page.getByText('Energisa')).toHaveCount(0);
    await expect(page.getByText('Internet Corp')).toBeVisible();

    await page.getByRole('button', { name: 'Limpar busca' }).click();
    await page.getByRole('button', { name: 'Todas (3)' }).click();

    const energisaCard = page.getByTestId(
      'notification-alert-card-inst-overdue'
    );
    await energisaCard.getByRole('button', { name: 'Pagar' }).click();

    await expect(
      page.getByRole('dialog').getByRole('button', { name: 'Registrar Pagamento' })
    ).toBeVisible();

    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Cancelar' })
      .click();

    await expect(
      page.getByRole('heading', { name: 'Alertas de vencimento' })
    ).toBeVisible();

    await energisaCard.getByRole('button', { name: 'Ver conta' }).click();
    await expect(page).toHaveURL(
      /\/payables\?vendorId=vendor-energisa&accountId=pay-1&installmentId=inst-overdue/
    );

    const focusedRow = page.locator(
      '[data-installment-id="inst-overdue"][data-focused="true"]'
    );
    await expect(focusedRow).toBeVisible({ timeout: 10_000 });
  });

  test('mobile 360x800: abre Drawer inferior sem overflow, alvos >= 44px, busca >= 16px e Ver conta expande Accordion', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mockAuthSession(page, 'OWNER');
    await mockCommonDashboardAndPayables(page);

    await page.route('**/api/notifications/due-alerts**', async route => {
      await fulfillJson(route, {
        data: SAMPLE_ALERTS,
        total: SAMPLE_ALERTS.length,
        settings: {
          notificationLeadDays: 7,
          notificationPollingSeconds: 60,
          showOverdueNotifications: true,
        },
      });
    });

    await page.goto('/dashboard');
    await page
      .getByRole('button', { name: /Notificações de vencimento/i })
      .click();

    await expect(
      page.getByRole('heading', { name: 'Alertas de vencimento' })
    ).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    const searchFontSize = await page
      .getByLabel('Buscar alertas de vencimento')
      .evaluate(el => Number.parseFloat(window.getComputedStyle(el).fontSize));
    expect(searchFontSize).toBeGreaterThanOrEqual(16);

    const energisaCard = page.getByTestId(
      'notification-alert-card-inst-overdue'
    );
    const payButtonBox = await energisaCard
      .getByRole('button', { name: 'Pagar' })
      .boundingBox();
    expect(payButtonBox?.height ?? 0).toBeGreaterThanOrEqual(44);

    await energisaCard.getByRole('button', { name: 'Ver conta' }).click();
    await expect(page).toHaveURL(/\/payables\?vendorId=vendor-energisa/);
    await expect(
      page.locator('[data-installment-id="inst-overdue"][data-focused="true"]')
    ).toBeVisible({ timeout: 10_000 });
  });

  test('badge usa warning quando há apenas alertas que vencem hoje e primary para futuras', async ({
    page,
  }) => {
    await mockAuthSession(page, 'OWNER');
    await mockCommonDashboardAndPayables(page);

    await page.route('**/api/notifications/due-alerts**', async route => {
      await fulfillJson(route, {
        data: [SAMPLE_ALERTS[1]],
        total: 1,
        settings: {
          notificationLeadDays: 7,
          notificationPollingSeconds: 60,
          showOverdueNotifications: true,
        },
      });
    });

    await page.goto('/dashboard');
    await expect(page.getByTestId('notification-badge')).toHaveAttribute(
      'data-urgency',
      'warning',
      { timeout: 10_000 }
    );

    await page.route('**/api/notifications/due-alerts**', async route => {
      await fulfillJson(route, {
        data: [SAMPLE_ALERTS[2]],
        total: 1,
        settings: {
          notificationLeadDays: 7,
          notificationPollingSeconds: 60,
          showOverdueNotifications: true,
        },
      });
    });

    await page.reload();
    await expect(page.getByTestId('notification-badge')).toHaveAttribute(
      'data-urgency',
      'primary',
      { timeout: 10_000 }
    );
  });

  test('exibe erro com Tentar novamente quando a API falha sem mascarar como vazio', async ({
    page,
  }) => {
    await mockAuthSession(page, 'OWNER');
    await mockCommonDashboardAndPayables(page);

    let shouldFail = true;
    await page.route('**/api/notifications/due-alerts**', async route => {
      if (shouldFail) {
        await fulfillJson(route, { message: 'Erro interno' }, 500);
        return;
      }
      await fulfillJson(route, {
        data: [SAMPLE_ALERTS[0]],
        total: 1,
        settings: {
          notificationLeadDays: 7,
          notificationPollingSeconds: 60,
          showOverdueNotifications: true,
        },
      });
    });

    await page.goto('/dashboard');
    await page
      .getByRole('button', { name: /Notificações de vencimento/i })
      .click();

    await expect(
      page.getByText('Não foi possível carregar os alertas de vencimento.')
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Nenhum alerta ativo.')).toHaveCount(0);

    shouldFail = false;
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByText('Energisa')).toBeVisible();
  });

  test('usuário VIEWER visualiza alertas e Ver conta, mas não vê Pagar/Receber', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await mockAuthSession(page, 'VIEWER');
    await mockCommonDashboardAndPayables(page);

    await page.route('**/api/notifications/due-alerts**', async route => {
      await fulfillJson(route, {
        data: SAMPLE_ALERTS,
        total: SAMPLE_ALERTS.length,
        settings: {
          notificationLeadDays: 7,
          notificationPollingSeconds: 60,
          showOverdueNotifications: true,
        },
      });
    });

    await page.goto('/dashboard');
    await page
      .getByRole('button', { name: /Notificações de vencimento/i })
      .click();

    const drawer = page.locator('.MuiDrawer-paper').last();
    await expect(drawer.getByText('Energisa')).toBeVisible();
    await expect(
      drawer.getByRole('button', { name: 'Pagar', exact: true })
    ).toHaveCount(0);
    await expect(
      drawer.getByRole('button', { name: 'Receber', exact: true })
    ).toHaveCount(0);
    await expect(
      drawer.getByRole('button', { name: 'Ver conta' }).first()
    ).toBeVisible();
    await expect(
      drawer.getByRole('button', { name: 'Configurações de notificação' })
    ).toHaveCount(0);
  });
});
