import { test, expect, fulfillJson } from '../../fixtures/mocked.ts';
import { mockReportsHandlers } from '../../fixtures/mocks/modules.ts';

async function mockAuthSession(page: import('@playwright/test').Page) {
  await page.route('**/api/auth/refresh', async route => {
    await fulfillJson(route, {
      accessToken: 'mock-access-token',
      user: {
        id: 'user-owner',
        email: 'owner@paytrack.test',
        name: 'Usuário OWNER',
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
}

test.describe('Relatórios (Mocked)', () => {
  test('carrega hub de relatórios sem erros', async ({
    page,
    registerMocks,
  }) => {
    await registerMocks(async mockPage => {
      await mockAuthSession(mockPage);
      await mockReportsHandlers(mockPage);
    });

    await page.goto('/reports');
    await expect(
      page.getByRole('heading', { name: /Relatórios/i }).first()
    ).toBeVisible({ timeout: 15_000 });
  });

  test('aplica filtros em lote, descarta pendências e remove chip aplicado imediatamente', async ({
    page,
    registerMocks,
  }) => {
    let reportRequestCount = 0;

    await registerMocks(async mockPage => {
      await mockAuthSession(mockPage);
      await mockPage.route('**/api/reports/payments**', async route => {
        reportRequestCount += 1;
        await fulfillJson(route, {
          data: [],
          summary: {
            totalPaid: 0,
            totalReceived: 0,
            netBalance: 0,
            totalCount: 0,
            paidCount: 0,
            receivedCount: 0,
          },
          groupedData: [],
          total: 0,
          skip: 0,
          take: 25,
        });
      });
      await mockPage.route('**/api/categories**', async route => {
        await fulfillJson(route, [
          { id: 'cat-1', name: 'Energia Elétrica', color: '#2563eb' },
        ]);
      });
      await mockPage.route('**/api/tags**', async route => {
        await fulfillJson(route, [
          { id: 'tag-1', name: 'Fixa', color: '#16a34a' },
        ]);
      });
      await mockPage.route('**/api/vendors**', async route => {
        await fulfillJson(route, []);
      });
      await mockPage.route('**/api/customers**', async route => {
        await fulfillJson(route, []);
      });
    });

    await page.goto('/reports/payments');
    await expect(
      page.getByRole('button', { name: /Filtros Aplicados/i })
    ).toBeVisible({ timeout: 15_000 });

    const initialRequests = reportRequestCount;

    await expect(
      page.getByRole('button', { name: 'Últimos 7 dias' })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Últimos 7 dias' }).click();

    await expect(page.getByText(/pendente/i)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Descartar' })).toBeVisible();
    expect(reportRequestCount).toBe(initialRequests);

    await page.getByRole('button', { name: 'Descartar' }).click();
    await expect(page.getByText(/pendente/i)).toBeHidden();
    expect(reportRequestCount).toBe(initialRequests);

    const headerToggle = page
      .locator('button[aria-expanded]')
      .filter({ hasText: 'Filtros' });
    await headerToggle.focus();
    await page.keyboard.press('Enter');
    await expect(headerToggle).toHaveAttribute('aria-expanded', 'true');

    await page.getByRole('button', { name: 'Últimos 15 dias' }).click();
    await page.getByLabel('Categorias').click();
    await page.getByRole('option', { name: 'Energia Elétrica' }).click();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: /Aplicar Filtros/i }).click();
    await expect
      .poll(() => reportRequestCount)
      .toBeGreaterThan(initialRequests);

    const requestsAfterApply = reportRequestCount;

    await page.keyboard.press('Escape');
    await expect(headerToggle).toHaveAttribute('aria-expanded', 'false');

    const activeChip = page
      .locator('[aria-label="Filtros ativos"] .MuiChip-root')
      .filter({ hasText: 'Categoria: Energia Elétrica' });
    await expect(activeChip).toBeVisible();

    await activeChip.locator('.MuiChip-deleteIcon').click();
    await expect(activeChip).toBeHidden();
    await expect
      .poll(() => reportRequestCount)
      .toBeGreaterThan(requestsAfterApply);
  });
});
