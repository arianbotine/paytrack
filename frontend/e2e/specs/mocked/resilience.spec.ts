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
});
