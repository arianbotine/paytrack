import { test, expect, fulfillJson } from '../../fixtures/mocked.ts';

const MOCK_DASHBOARD_DATA = {
  payableInstallments: {
    totals: {
      total: 1500,
      paid: 500,
      pending: 1000,
      partial: 0,
      overdue: 0,
      count: 2,
    },
    toPay: 1000,
    overdue: [],
    upcoming: [],
  },
  receivableInstallments: {
    totals: {
      total: 3200,
      paid: 1200,
      pending: 2000,
      partial: 0,
      overdue: 0,
      count: 3,
    },
    toReceive: 2000,
    overdue: [],
    upcoming: [],
  },
  balance: {
    toReceive: 2000,
    toPay: 1000,
    net: 1000,
  },
  paidInPeriod: 500,
  receivedInPeriod: 1200,
};

test.describe('Session Organization Auto-Recovery (Mocked)', () => {
  test('(a) acesso direto a /dashboard quando /auth/refresh recupera a última organização renderiza sem erro 403', async ({
    page,
  }) => {
    await page.route('**/api/auth/refresh', async route => {
      await fulfillJson(route, {
        accessToken: 'recovered-access-token',
        user: {
          id: 'user-1',
          email: 'multi@paytrack.test',
          name: 'Usuário Multi',
          isSystemAdmin: false,
          currentOrganization: {
            id: 'org-2',
            name: 'Empresa Beta',
            role: 'ADMIN',
          },
          availableOrganizations: [
            { id: 'org-1', name: 'Empresa Alfa', role: 'OWNER' },
            { id: 'org-2', name: 'Empresa Beta', role: 'ADMIN' },
          ],
        },
      });
    });

    await page.route('**/api/dashboard**', async route => {
      await fulfillJson(route, MOCK_DASHBOARD_DATA);
    });
    await page.route('**/api/notifications**', async route => {
      await fulfillJson(route, { items: [], unreadCount: 0 });
    });

    await page.goto('/dashboard');

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(
      page.getByRole('heading', { name: /Dashboard/i })
    ).toBeVisible();
    await expect(
      page.getByText('Selecione uma organização antes de continuar')
    ).toHaveCount(0);
  });

  test('(b) acesso direto a /payables sem currentOrganization redireciona para /select-organization e retorna a /payables após seleção', async ({
    page,
  }) => {
    let payablesCalledBeforeSelection = false;
    let orgSelected = false;

    await page.route('**/api/auth/refresh', async route => {
      await fulfillJson(route, {
        accessToken: 'unscoped-access-token',
        user: {
          id: 'user-1',
          email: 'multi@paytrack.test',
          name: 'Usuário Multi',
          isSystemAdmin: false,
          availableOrganizations: [
            { id: 'org-1', name: 'Empresa Alfa', role: 'OWNER' },
            { id: 'org-2', name: 'Empresa Beta', role: 'ADMIN' },
          ],
        },
      });
    });

    await page.route('**/api/auth/select-organization', async route => {
      orgSelected = true;
      await fulfillJson(route, {
        accessToken: 'scoped-org-2-token',
        user: {
          id: 'user-1',
          email: 'multi@paytrack.test',
          name: 'Usuário Multi',
          isSystemAdmin: false,
          currentOrganization: {
            id: 'org-2',
            name: 'Empresa Beta',
            role: 'ADMIN',
          },
          availableOrganizations: [
            { id: 'org-1', name: 'Empresa Alfa', role: 'OWNER' },
            { id: 'org-2', name: 'Empresa Beta', role: 'ADMIN' },
          ],
        },
      });
    });

    await page.route('**/api/payables**', async route => {
      if (!orgSelected) {
        payablesCalledBeforeSelection = true;
        await fulfillJson(
          route,
          { message: 'Selecione uma organização antes de continuar' },
          403
        );
        return;
      }
      await fulfillJson(route, {
        data: [],
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 0,
      });
    });

    await page.route('**/api/vendors**', async route => {
      await fulfillJson(route, { data: [], total: 0 });
    });
    await page.route('**/api/categories**', async route => {
      await fulfillJson(route, []);
    });
    await page.route('**/api/tags**', async route => {
      await fulfillJson(route, []);
    });
    await page.route('**/api/notifications**', async route => {
      await fulfillJson(route, { items: [], unreadCount: 0 });
    });

    await page.goto('/payables');

    await expect(page).toHaveURL(/\/select-organization$/);
    await expect(
      page.getByRole('heading', { name: 'Selecione uma Organização' })
    ).toBeVisible();
    expect(payablesCalledBeforeSelection).toBe(false);

    await page.getByRole('button', { name: /Empresa Beta/i }).click();

    await expect(page).toHaveURL(/\/payables$/);
    await expect(
      page.getByText('Selecione uma organização antes de continuar')
    ).toHaveCount(0);
  });

  test('(c) acesso direto a /dashboard para usuário comum sem organizações redireciona para onboarding por código', async ({
    page,
  }) => {
    let dashboardCalled = false;

    await page.route('**/api/auth/refresh', async route => {
      await fulfillJson(route, {
        accessToken: 'empty-user-token',
        user: {
          id: 'user-empty',
          email: 'novo@paytrack.test',
          name: 'Maria Nova',
          isSystemAdmin: false,
          availableOrganizations: [],
        },
      });
    });

    await page.route('**/api/dashboard**', async route => {
      dashboardCalled = true;
      await fulfillJson(
        route,
        { message: 'Selecione uma organização antes de continuar' },
        403
      );
    });

    await page.goto('/dashboard');

    await expect(page).toHaveURL(/\/select-organization$/);
    await expect(
      page.getByRole('heading', { name: /Olá, Maria!/i })
    ).toBeVisible();
    await expect(page.getByLabel('Código de acesso de 6 caracteres')).toBeVisible();
    expect(dashboardCalled).toBe(false);
  });

  test('(d) acesso direto a /dashboard para SystemAdmin sem organizações redireciona para /admin', async ({
    page,
  }) => {
    let dashboardCalled = false;

    await page.route('**/api/auth/refresh', async route => {
      await fulfillJson(route, {
        accessToken: 'admin-token',
        user: {
          id: 'admin-1',
          email: 'admin@paytrack.test',
          name: 'System Admin',
          isSystemAdmin: true,
          availableOrganizations: [],
        },
      });
    });

    await page.route('**/api/dashboard**', async route => {
      dashboardCalled = true;
      await fulfillJson(
        route,
        { message: 'Selecione uma organização antes de continuar' },
        403
      );
    });

    await page.route('**/api/admin/**', async route => {
      await fulfillJson(route, {
        totalOrganizations: 0,
        activeOrganizations: 0,
        totalUsers: 1,
        activeUsers: 1,
        recentOrganizations: [],
        recentUsers: [],
      });
    });

    await page.goto('/dashboard');

    await expect(page).toHaveURL(/\/admin$/);
    expect(dashboardCalled).toBe(false);
  });

  test('(e) reload direto em /select-organization aguarda bootstrap sem redirecionar para /login', async ({
    page,
  }) => {
    await page.route('**/api/auth/refresh', async route => {
      await new Promise(resolve => setTimeout(resolve, 250));
      await fulfillJson(route, {
        accessToken: 'unscoped-access-token',
        user: {
          id: 'user-1',
          email: 'multi@paytrack.test',
          name: 'Usuário Multi',
          isSystemAdmin: false,
          availableOrganizations: [
            { id: 'org-1', name: 'Empresa Alfa', role: 'OWNER' },
            { id: 'org-2', name: 'Empresa Beta', role: 'ADMIN' },
          ],
        },
      });
    });

    await page.goto('/select-organization');

    await expect(page).toHaveURL(/\/select-organization$/);
    await expect(
      page.getByRole('heading', { name: 'Selecione uma Organização' })
    ).toBeVisible();
  });
});
