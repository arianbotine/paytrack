import {
  test,
  expect,
  fulfillJson,
  seedMockAuthSession,
} from '../../fixtures/mocked.ts';

test.describe('Resiliência de UI e Interceptores (Mocked)', () => {
  test('exibe notificação global em erro de negócio (400)', async ({
    page,
  }) => {
    await page.route('**/api/auth/login', async route => {
      await fulfillJson(
        route,
        { message: 'Credenciais inválidas', statusCode: 400 },
        400
      );
    });

    await page.goto('/login');
    await page.getByLabel('Email').fill('invalido@paytrack.test');
    await page.getByLabel('Senha', { exact: true }).fill('senha-errada');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    await expect(page.getByText(/Credenciais inválidas/i).first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test('redireciona para /login quando a sessão expira (401 sem refresh)', async ({
    page,
  }) => {
    await seedMockAuthSession(page);

    await page.route('**/api/dashboard**', async route => {
      await fulfillJson(route, { message: 'Unauthorized' }, 401);
    });
    await page.route('**/api/auth/refresh', async route => {
      await fulfillJson(route, { message: 'Refresh token expired' }, 401);
    });

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
  });

  test('exibe ServerWakeupDialog em 503 com /api/health indisponível e fecha ao recuperar', async ({
    page,
  }) => {
    await seedMockAuthSession(page);

    let healthReady = false;
    await page.route('**/api/health', async route => {
      if (!healthReady) {
        await fulfillJson(route, { status: 'starting' }, 503);
        return;
      }
      await fulfillJson(route, { status: 'ok' }, 200);
    });

    let dashboardAttempts = 0;
    await page.route('**/api/dashboard**', async route => {
      dashboardAttempts += 1;
      if (dashboardAttempts === 1) {
        await fulfillJson(route, { message: 'Service Unavailable' }, 503);
        return;
      }
      await fulfillJson(route, {
        summary: {
          totalPayables: 0,
          totalReceivables: 0,
          balance: 0,
        },
        upcomingPayables: [],
        upcomingReceivables: [],
      });
    });

    await page.goto('/dashboard');

    const wakeupDialog = page.getByTestId('server-wakeup-dialog');
    await expect(wakeupDialog).toBeVisible({ timeout: 15_000 });

    healthReady = true;
    await expect(wakeupDialog).toBeHidden({ timeout: 20_000 });
  });

  test('exibe feedback imediato na troca de menu quando o módulo da rota demora a carregar', async ({
    page,
  }) => {
    await seedMockAuthSession(page);

    await page.route('**/api/dashboard**', async route => {
      await fulfillJson(route, {
        payableInstallments: {
          totals: {
            total: 0,
            paid: 0,
            pending: 0,
            partial: 0,
            overdue: 0,
            count: 0,
          },
          toPay: 0,
          overdue: [],
          upcoming: [],
        },
        receivableInstallments: {
          totals: {
            total: 0,
            paid: 0,
            pending: 0,
            partial: 0,
            overdue: 0,
            count: 0,
          },
          toReceive: 0,
          overdue: [],
          upcoming: [],
        },
        balance: { toReceive: 0, toPay: 0, net: 0 },
        paidInPeriod: 0,
        receivedInPeriod: 0,
      });
    });

    await page.route('**/api/payables**', async route => {
      await fulfillJson(route, {
        data: [],
        total: 0,
        summary: {
          totalAmount: 0,
          paidAmount: 0,
          remainingAmount: 0,
          overdueAmount: 0,
          overdueCount: 0,
        },
      });
    });

    await page.route('**/api/vendors**', async route => {
      await fulfillJson(route, []);
    });
    await page.route('**/api/categories**', async route => {
      await fulfillJson(route, []);
    });
    await page.route('**/api/tags**', async route => {
      await fulfillJson(route, []);
    });

    let releaseChunk!: () => void;
    const chunkHold = new Promise<void>(resolve => {
      releaseChunk = resolve;
    });
    let interceptedChunk = false;

    await page.route('**/PayablesPage*', async route => {
      if (!interceptedChunk) {
        interceptedChunk = true;
        await chunkHold;
      }
      await route.continue();
    });

    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole('button', { name: 'Contas a Pagar' }).click();

    await expect(page).toHaveURL(/\/payables/);
    await expect(page.getByTestId('route-loading-fallback')).toBeVisible({
      timeout: 5_000,
    });
    await expect(page.getByText('Carregando Contas a Pagar...')).toBeVisible();
    await expect(page.getByTestId('navigation-progress-bar')).toBeVisible();

    releaseChunk();

    await expect(
      page.getByRole('heading', { name: 'Contas a Pagar' })
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('route-loading-fallback')).toBeHidden();
  });

  test('exibe feedback imediato na troca de menu quando o módulo da rota demora a carregar', async ({
    page,
  }) => {
    await seedMockAuthSession(page);

    await page.route('**/api/dashboard**', async route => {
      await fulfillJson(route, {
        payableInstallments: {
          totals: {
            total: 0,
            paid: 0,
            pending: 0,
            partial: 0,
            overdue: 0,
            count: 0,
          },
          toPay: 0,
          overdue: [],
          upcoming: [],
        },
        receivableInstallments: {
          totals: {
            total: 0,
            paid: 0,
            pending: 0,
            partial: 0,
            overdue: 0,
            count: 0,
          },
          toReceive: 0,
          overdue: [],
          upcoming: [],
        },
        balance: { toReceive: 0, toPay: 0, net: 0 },
        paidInPeriod: 0,
        receivedInPeriod: 0,
      });
    });

    await page.route('**/api/payables**', async route => {
      await fulfillJson(route, {
        data: [],
        total: 0,
        summary: {
          totalAmount: 0,
          paidAmount: 0,
          remainingAmount: 0,
          overdueAmount: 0,
          overdueCount: 0,
        },
      });
    });

    await page.route('**/api/vendors**', async route => {
      await fulfillJson(route, []);
    });
    await page.route('**/api/categories**', async route => {
      await fulfillJson(route, []);
    });
    await page.route('**/api/tags**', async route => {
      await fulfillJson(route, []);
    });

    let releaseChunk!: () => void;
    const chunkHold = new Promise<void>(resolve => {
      releaseChunk = resolve;
    });
    let interceptedChunk = false;

    await page.route('**/PayablesPage*', async route => {
      if (!interceptedChunk) {
        interceptedChunk = true;
        await chunkHold;
      }
      await route.continue();
    });

    await page.goto('/dashboard');
    await expect(
      page.getByRole('heading', { name: 'Dashboard' })
    ).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: 'Contas a Pagar' }).click();

    await expect(page).toHaveURL(/\/payables/);
    await expect(page.getByTestId('route-loading-fallback')).toBeVisible({
      timeout: 5_000,
    });
    await expect(page.getByText('Carregando Contas a Pagar...')).toBeVisible();
    await expect(page.getByTestId('navigation-progress-bar')).toBeVisible();

    releaseChunk();

    await expect(
      page.getByRole('heading', { name: 'Contas a Pagar' })
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('route-loading-fallback')).toBeHidden();
  });
});
