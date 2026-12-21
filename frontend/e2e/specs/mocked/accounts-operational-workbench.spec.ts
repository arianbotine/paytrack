import { test, expect, fulfillJson } from '../../fixtures/mocked.ts';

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

  await page.route('**/api/vendors**', async route => {
    await fulfillJson(route, [{ id: 'vendor-1', name: 'Energia S/A' }]);
  });

  await page.route('**/api/customers**', async route => {
    await fulfillJson(route, [{ id: 'customer-1', name: 'Cliente Alfa' }]);
  });

  await page.route('**/api/categories**', async route => {
    await fulfillJson(route, [{ id: 'cat-1', name: 'Serviços', color: '#2563eb' }]);
  });

  await page.route('**/api/tags**', async route => {
    await fulfillJson(route, [{ id: 'tag-1', name: 'Mensal', color: '#16a34a' }]);
  });
}

const SAMPLE_PAYABLE = {
  id: 'payable-1',
  vendorId: 'vendor-1',
  vendor: { id: 'vendor-1', name: 'Energia S/A' },
  category: { id: 'cat-1', name: 'Serviços', color: '#2563eb' },
  tags: [],
  amount: 500,
  paidAmount: 100,
  nextUnpaidDueDate: '2026-12-21T00:00:00.000Z',
  nextUnpaidAmount: 400,
  status: 'PARTIAL',
  totalInstallments: 1,
  installments: [
    {
      id: 'inst-pay-1',
      installmentNumber: 1,
      totalInstallments: 1,
      amount: 500,
      paidAmount: 100,
      dueDate: '2026-12-21T00:00:00.000Z',
      status: 'PARTIAL',
      isOverdue: false,
      tags: [],
    },
  ],
};

const SAMPLE_RECEIVABLE = {
  id: 'receivable-1',
  customerId: 'customer-1',
  customer: { id: 'customer-1', name: 'Cliente Alfa' },
  category: { id: 'cat-1', name: 'Serviços', color: '#2563eb' },
  tags: [],
  amount: 1200,
  receivedAmount: 200,
  nextUnpaidDueDate: '2026-12-22T00:00:00.000Z',
  nextUnpaidAmount: 1000,
  status: 'PARTIAL',
  totalInstallments: 1,
  installments: [
    {
      id: 'inst-rec-1',
      installmentNumber: 1,
      totalInstallments: 1,
      amount: 1200,
      receivedAmount: 200,
      dueDate: '2026-12-22T00:00:00.000Z',
      status: 'PARTIAL',
      isOverdue: false,
      tags: [],
    },
  ],
};

test.describe('Estação Operacional de Contas (Mocked)', () => {
  test('Contas a Pagar exibe AccountSummaryBar (sem CSV), filtros primários, presets e persiste busca/ordenação na URL', async ({
    page,
    registerMocks,
  }) => {
    const requestedUrls: string[] = [];

    await registerMocks(async mockPage => {
      await mockAuthSession(mockPage, 'OWNER');
      await mockPage.route('**/api/payables?**', async route => {
        requestedUrls.push(route.request().url());
        await fulfillJson(route, {
          data: [SAMPLE_PAYABLE],
          total: 1,
          summary: {
            totalAmount: 1500,
            settledAmount: 300,
            pendingAmount: 1200,
            overdueAmount: 400,
            overdueCount: 1,
          },
        });
      });
    });

    await page.goto('/payables');

    await expect(
      page.getByRole('heading', { name: 'Contas a Pagar' })
    ).toBeVisible({ timeout: 15_000 });

    await expect(page.getByText('Em aberto')).toBeVisible();
    await expect(page.getByText('Vencido', { exact: true })).toBeVisible();
    await expect(page.getByText('Total Pago')).toBeVisible();
    await expect(page.getByText('Mostrando 1 de 1')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Atualizar' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Exportar CSV/i })).toHaveCount(0);

    const searchInput = page.getByPlaceholder(/Buscar por fornecedor/i);
    await expect(searchInput).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Tags' })).toBeVisible();
    const presetsGroup = page.getByRole('group', {
      name: 'Atalhos rápidos de vencimento',
    });
    await expect(presetsGroup.getByRole('button', { name: 'Vencidas' })).toBeVisible();
    await expect(presetsGroup.getByRole('button', { name: 'Hoje' })).toBeVisible();
    await expect(presetsGroup.getByRole('button', { name: '7 dias' })).toBeVisible();
    await expect(presetsGroup.getByRole('button', { name: 'Este mês' })).toBeVisible();

    await presetsGroup.getByRole('button', { name: '7 dias' }).click();
    await expect(page).toHaveURL(/duePreset=next7/, { timeout: 5_000 });

    await searchInput.fill('Energia');
    await expect(page).toHaveURL(/search=Energia/, { timeout: 5_000 });

    await page.getByRole('button', { name: 'Valor' }).click();
    await expect(page).toHaveURL(/sortBy=amount/, { timeout: 5_000 });
    await expect(page).toHaveURL(/sortOrder=desc/, { timeout: 5_000 });

    expect(
      requestedUrls.some(
        url => url.includes('search=Energia') && url.includes('sortBy=amount')
      )
    ).toBeTruthy();

    await page.reload();
    await expect(page.getByPlaceholder(/Buscar por fornecedor/i)).toHaveValue(
      'Energia',
      { timeout: 15_000 }
    );
    await expect(page).toHaveURL(/duePreset=next7/);
    await expect(page).toHaveURL(/sortBy=amount/);
  });

  test('Contas a Receber exibe AccountSummaryBar, busca por cliente, ordenação e respeita RBAC de VIEWER', async ({
    page,
    registerMocks,
  }) => {
    await registerMocks(async mockPage => {
      await mockAuthSession(mockPage, 'VIEWER');
      await mockPage.route('**/api/receivables?**', async route => {
        await fulfillJson(route, {
          data: [SAMPLE_RECEIVABLE],
          total: 1,
          summary: {
            totalAmount: 2400,
            settledAmount: 400,
            pendingAmount: 2000,
            overdueAmount: 0,
            overdueCount: 0,
          },
        });
      });
    });

    await page.goto('/receivables');

    await expect(
      page.getByRole('heading', { name: 'Contas a Receber' })
    ).toBeVisible({ timeout: 15_000 });

    await expect(page.getByText('Total Recebido')).toBeVisible();
    await expect(page.getByText('Mostrando 1 de 1')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Nova Conta' })).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Editar conta de Cliente Alfa/i })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Excluir conta de Cliente Alfa/i })
    ).toHaveCount(0);
    await expect(
      page.getByPlaceholder(/Buscar por cliente/i)
    ).toBeVisible();

    await page.getByRole('button', { name: 'Próximo vencimento' }).click();
    await expect(page).toHaveURL(/sortBy=nextDueDate/, { timeout: 5_000 });
    await expect(page).toHaveURL(/sortOrder=asc/, { timeout: 5_000 });
  });
});
