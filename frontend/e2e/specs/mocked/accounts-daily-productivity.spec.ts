import { test, expect, fulfillJson } from '../../fixtures/mocked.ts';

async function mockAuthSession(page: import('@playwright/test').Page) {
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
    });
  });

  await page.route('**/api/notifications/due**', async route => {
    await fulfillJson(route, { alerts: [], unreadCount: 0 });
  });

  await page.route('**/api/categories**', async route => {
    await fulfillJson(route, [{ id: 'cat-1', name: 'Serviços', color: '#2563eb' }]);
  });

  await page.route('**/api/tags**', async route => {
    await fulfillJson(route, [{ id: 'tag-1', name: 'Mensal', color: '#16a34a' }]);
  });
}

const PAYABLES_LIST = [
  {
    id: 'payable-1',
    vendorId: 'vendor-1',
    vendor: { id: 'vendor-1', name: 'Energia S/A' },
    category: { id: 'cat-1', name: 'Serviços', color: '#2563eb' },
    tags: [{ tag: { id: 'tag-1', name: 'Mensal', color: '#16a34a' } }],
    notes: 'Contrato mensal',
    amount: 300.2,
    paidAmount: 0,
    nextUnpaidDueDate: '2026-01-31T00:00:00.000Z',
    nextUnpaidAmount: 150.1,
    status: 'PENDING',
    totalInstallments: 2,
    installments: [
      {
        id: 'inst-1',
        installmentNumber: 1,
        totalInstallments: 2,
        amount: 150.1,
        paidAmount: 0,
        dueDate: '2026-01-31T00:00:00.000Z',
        status: 'PENDING',
        isOverdue: false,
        tags: [],
      },
      {
        id: 'inst-2',
        installmentNumber: 2,
        totalInstallments: 2,
        amount: 150.1,
        paidAmount: 0,
        dueDate: '2026-02-28T00:00:00.000Z',
        status: 'PENDING',
        isOverdue: false,
        tags: [],
      },
    ],
  },
  {
    id: 'payable-2',
    vendorId: 'vendor-2',
    vendor: { id: 'vendor-2', name: 'Internet Fibra' },
    category: { id: 'cat-1', name: 'Serviços', color: '#2563eb' },
    tags: [],
    amount: 200.2,
    paidAmount: 0,
    nextUnpaidDueDate: '2026-02-10T00:00:00.000Z',
    nextUnpaidAmount: 200.2,
    status: 'PENDING',
    totalInstallments: 1,
    installments: [
      {
        id: 'inst-3',
        installmentNumber: 1,
        totalInstallments: 1,
        amount: 200.2,
        paidAmount: 0,
        dueDate: '2026-02-10T00:00:00.000Z',
        status: 'PENDING',
        isOverdue: false,
        tags: [],
      },
    ],
  },
];

test.describe('Produtividade Diária em Contas (Mocked)', () => {
  test('baixa em lote envia único POST /payments idempotente com todas as alocações e 1-clique funciona em conta parcelada', async ({
    page,
    registerMocks,
  }) => {
    let capturedPaymentBody: Record<string, unknown> | null = null;
    let capturedIdempotencyKey: string | undefined;

    await registerMocks(async mockPage => {
      await mockAuthSession(mockPage);
      await mockPage.route('**/api/vendors**', async route => {
        await fulfillJson(route, [
          { id: 'vendor-1', name: 'Energia S/A' },
          { id: 'vendor-2', name: 'Internet Fibra' },
        ]);
      });
      await mockPage.route('**/api/payables?**', async route => {
        await fulfillJson(route, {
          data: PAYABLES_LIST,
          total: 2,
          summary: {
            totalAmount: 500.4,
            settledAmount: 0,
            pendingAmount: 500.4,
            overdueAmount: 0,
            overdueCount: 0,
          },
        });
      });
      await mockPage.route('**/api/payments', async route => {
        if (route.request().method() === 'POST') {
          capturedPaymentBody = route.request().postDataJSON();
          capturedIdempotencyKey = route.request().headers()['idempotency-key'];
          await fulfillJson(route, { id: 'batch-pay-1' }, 201);
          return;
        }
        await route.continue();
      });
    });

    await page.goto('/payables');

    await expect(page.getByText('Energia S/A')).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole('button', {
        name: /Pagar 1ª parcela — vence 31\/01\/2026 de Energia S\/A/i,
      })
    ).toBeEnabled();

    await page
      .getByRole('checkbox', {
        name: 'Selecionar Energia S/A para baixa em lote',
      })
      .check();
    await page
      .getByRole('checkbox', {
        name: 'Selecionar Internet Fibra para baixa em lote',
      })
      .check();

    const bar = page.getByRole('region', {
      name: 'Seleção para baixa em lote',
    });
    await expect(bar).toBeVisible();
    await expect(bar.getByText('2 parcelas selecionadas')).toBeVisible();
    await expect(bar.getByText('R$ 350,30')).toBeVisible();

    await bar.getByRole('button', { name: 'Registrar pagamento em lote' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Registrar Pagamento em Lote')).toBeVisible();
    await expect(bar).toBeHidden();
    await dialog.getByRole('button', { name: 'Confirmar lote' }).click();

    await expect
      .poll(() => capturedPaymentBody !== null, { timeout: 5_000 })
      .toBeTruthy();

    expect(capturedIdempotencyKey).toBeTruthy();
    expect(capturedPaymentBody?.amount).toBe(350.3);
    expect(capturedPaymentBody?.allocations).toEqual([
      { payableInstallmentId: 'inst-1', amount: 150.1 },
      { payableInstallmentId: 'inst-3', amount: 200.2 },
    ]);
  });

  test('duplicar conta pré-preenche vencimento com data atual sinalizando ajuste e cadastro rápido cria e seleciona fornecedor', async ({
    page,
    registerMocks,
  }) => {
    const vendors = [{ id: 'vendor-1', name: 'Energia S/A' }];

    await registerMocks(async mockPage => {
      await mockAuthSession(mockPage);
      await mockPage.route('**/api/vendors**', async route => {
        if (route.request().method() === 'POST') {
          const created = { id: 'vendor-new', name: 'Novo Fornecedor SA' };
          vendors.push(created);
          await fulfillJson(route, created, 201);
          return;
        }
        await fulfillJson(route, vendors);
      });
      await mockPage.route('**/api/payables/latest**', async route => {
        await fulfillJson(route, null);
      });
      await mockPage.route('**/api/payables?**', async route => {
        await fulfillJson(route, {
          data: [PAYABLES_LIST[0]],
          total: 1,
          summary: {
            totalAmount: 300.2,
            settledAmount: 0,
            pendingAmount: 300.2,
            overdueAmount: 0,
            overdueCount: 0,
          },
        });
      });
    });

    await page.goto('/payables');
    await expect(page.getByText('Energia S/A')).toBeVisible({ timeout: 15_000 });

    await page
      .getByRole('button', { name: 'Mais ações de Energia S/A' })
      .click();
    await page.getByRole('menuitem', { name: 'Duplicar' }).click();

    await expect(page.getByText('Nova Conta a Pagar')).toBeVisible();
    await expect(page.getByText('Duplicação')).toBeVisible();

    const todayLocal = await page.evaluate(() => {
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    });
    const dueDateInput = page.locator('input[type="date"]').first();
    await expect(dueDateInput).toHaveValue(todayLocal);
    await expect(
      page.getByText(
        'Data definida para hoje — ajuste o vencimento se necessário.'
      )
    ).toBeVisible();

    await dueDateInput.fill('2026-05-20');
    await expect(page.getByText('Vencimento ajustado')).toBeVisible();

    await page
      .getByRole('button', { name: 'Cadastrar novo fornecedor' })
      .click();

    const quickDialog = page.getByRole('dialog', { name: /Novo Fornecedor/i });
    await expect(quickDialog).toBeVisible();
    await quickDialog.getByLabel(/Nome do fornecedor/i).fill('Novo Fornecedor SA');
    await quickDialog.getByRole('button', { name: 'Criar Fornecedor' }).click();

    await expect(quickDialog).toBeHidden({ timeout: 5_000 });
    await expect(
      page.getByRole('combobox', { name: 'Fornecedor' })
    ).toHaveValue('Novo Fornecedor SA', { timeout: 5_000 });
  });
});
