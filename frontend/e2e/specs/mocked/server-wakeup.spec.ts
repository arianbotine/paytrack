import { test, expect, fulfillJson } from '../../fixtures/mocked.ts';

const MOCK_USER = {
  id: 'mock-user-id',
  email: 'usuario@paytrack.test',
  name: 'Usuário Mock',
  isSystemAdmin: false,
  currentOrganization: {
    id: 'mock-org-id',
    name: 'Org Mockada',
    role: 'OWNER',
  },
  availableOrganizations: [
    {
      id: 'mock-org-id',
      name: 'Org Mockada',
      role: 'OWNER',
    },
  ],
};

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

test.describe('Server Wakeup Recovery (Mocked)', () => {
  test('(a) acesso direto a /dashboard durante cold start com sessão válida recupera automaticamente sem F5', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (
        window as unknown as Record<string, unknown>
      ).__PAYTRACK_WAKEUP_CONFIG__ = {
        proactiveThresholdMs: 300,
        healthTimeoutMs: 500,
        pollIntervalMs: 250,
        maxWakeupDurationMs: 10_000,
        readyDisplayDurationMs: 250,
      };
    });

    let serverReady = false;

    await page.route('**/api/health', async route => {
      if (!serverReady) {
        await fulfillJson(route, { status: 'starting' }, 503);
        return;
      }
      await fulfillJson(route, { status: 'ok' }, 200);
    });

    await page.route('**/api/auth/refresh', async route => {
      if (!serverReady) {
        await fulfillJson(route, { message: 'Service Unavailable' }, 503);
        return;
      }
      await fulfillJson(route, {
        user: MOCK_USER,
        accessToken: 'recovered-access-token',
      });
    });

    await page.route('**/api/dashboard**', async route => {
      await fulfillJson(route, MOCK_DASHBOARD_DATA);
    });

    await page.goto('/dashboard');

    const dialog = page.getByTestId('server-wakeup-dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog).toHaveAttribute('data-status', 'waking');
    await expect(dialog.getByText('Conectando ao servidor')).toBeVisible();
    await expect(dialog.getByText(/costuma levar ~50s/)).toBeVisible();

    serverReady = true;

    await expect(dialog).toBeHidden({ timeout: 10_000 });
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('main').first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test('(b) acesso direto a /dashboard durante cold start com refresh 401 redireciona para /login e fecha o diálogo', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (
        window as unknown as Record<string, unknown>
      ).__PAYTRACK_WAKEUP_CONFIG__ = {
        proactiveThresholdMs: 300,
        healthTimeoutMs: 500,
        pollIntervalMs: 250,
        maxWakeupDurationMs: 10_000,
        readyDisplayDurationMs: 200,
      };
    });

    let serverReady = false;

    await page.route('**/api/health', async route => {
      if (!serverReady) {
        await fulfillJson(route, { status: 'starting' }, 503);
        return;
      }
      await fulfillJson(route, { status: 'ok' }, 200);
    });

    await page.route('**/api/auth/refresh', async route => {
      if (!serverReady) {
        await fulfillJson(route, { message: 'Service Unavailable' }, 503);
        return;
      }
      await fulfillJson(route, { message: 'Unauthorized' }, 401);
    });

    await page.goto('/dashboard');

    const dialog = page.getByTestId('server-wakeup-dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog).toHaveAttribute('data-status', 'waking');

    serverReady = true;

    await expect(dialog).toBeHidden({ timeout: 10_000 });
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
  });

  test('(c) múltiplas requisições paralelas falhando com 503 não estouram tentativas e recarregam dados automaticamente', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (
        window as unknown as Record<string, unknown>
      ).__PAYTRACK_WAKEUP_CONFIG__ = {
        proactiveThresholdMs: 300,
        healthTimeoutMs: 500,
        pollIntervalMs: 250,
        maxWakeupDurationMs: 10_000,
        readyDisplayDurationMs: 200,
      };
    });

    let serverReady = false;
    let healthChecksDuringColdStart = 0;

    await page.route('**/api/health', async route => {
      if (!serverReady) {
        healthChecksDuringColdStart += 1;
        await fulfillJson(route, { status: 'starting' }, 503);
        return;
      }
      await fulfillJson(route, { status: 'ok' }, 200);
    });

    await page.route('**/api/auth/refresh', async route => {
      await fulfillJson(route, {
        user: MOCK_USER,
        accessToken: 'valid-access-token',
      });
    });

    await page.route('**/api/dashboard**', async route => {
      if (!serverReady) {
        await fulfillJson(route, { message: 'Service Unavailable' }, 503);
        return;
      }
      await fulfillJson(route, MOCK_DASHBOARD_DATA);
    });

    await page.route('**/api/notifications**', async route => {
      if (!serverReady) {
        await fulfillJson(route, { message: 'Service Unavailable' }, 503);
        return;
      }
      await fulfillJson(route, {
        items: [],
        overdueCount: 0,
        upcomingCount: 0,
        total: 0,
      });
    });

    await page.goto('/dashboard');

    const dialog = page.getByTestId('server-wakeup-dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog).toHaveAttribute('data-status', 'waking');

    await page.waitForTimeout(600);
    await expect(dialog).toHaveAttribute('data-status', 'waking');
    expect(healthChecksDuringColdStart).toBeGreaterThanOrEqual(1);
    expect(healthChecksDuringColdStart).toBeLessThan(10);

    serverReady = true;

    await expect(dialog).toBeHidden({ timeout: 10_000 });
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('main').first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test('(d) requisição lenta com /api/health retornando 200 OK não abre o diálogo', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (
        window as unknown as Record<string, unknown>
      ).__PAYTRACK_WAKEUP_CONFIG__ = {
        proactiveThresholdMs: 250,
        healthTimeoutMs: 500,
        pollIntervalMs: 250,
        maxWakeupDurationMs: 10_000,
        readyDisplayDurationMs: 200,
      };
    });

    let healthProbeCount = 0;

    await page.route('**/api/health', async route => {
      healthProbeCount += 1;
      await fulfillJson(route, { status: 'ok' }, 200);
    });

    await page.route('**/api/auth/refresh', async route => {
      await fulfillJson(route, {
        user: MOCK_USER,
        accessToken: 'valid-access-token',
      });
    });

    await page.route('**/api/dashboard**', async route => {
      await new Promise(resolve => setTimeout(resolve, 900));
      await fulfillJson(route, MOCK_DASHBOARD_DATA);
    });

    await page.goto('/dashboard');

    await expect(page.locator('main').first()).toBeVisible({
      timeout: 10_000,
    });
    expect(healthProbeCount).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId('server-wakeup-dialog')).toBeHidden();
  });

  test('(e) estado offline exibe mensagem específica e retoma automaticamente ao voltar online', async ({
    page,
    context,
  }) => {
    await page.addInitScript(() => {
      (
        window as unknown as Record<string, unknown>
      ).__PAYTRACK_WAKEUP_CONFIG__ = {
        proactiveThresholdMs: 300,
        healthTimeoutMs: 500,
        pollIntervalMs: 250,
        maxWakeupDurationMs: 10_000,
        readyDisplayDurationMs: 200,
      };
    });

    let serverReady = false;

    await page.route('**/api/health', async route => {
      if (!serverReady) {
        await fulfillJson(route, { status: 'starting' }, 503);
        return;
      }
      await fulfillJson(route, { status: 'ok' }, 200);
    });

    await page.route('**/api/auth/refresh', async route => {
      if (!serverReady) {
        await fulfillJson(route, { message: 'Service Unavailable' }, 503);
        return;
      }
      await fulfillJson(route, {
        user: MOCK_USER,
        accessToken: 'online-recovered-token',
      });
    });

    await page.route('**/api/dashboard**', async route => {
      await fulfillJson(route, MOCK_DASHBOARD_DATA);
    });

    await page.goto('/dashboard');

    const dialog = page.getByTestId('server-wakeup-dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });

    await context.setOffline(true);
    await expect(dialog).toHaveAttribute('data-status', 'offline', {
      timeout: 5_000,
    });
    await expect(dialog.getByText('Sem conexão com a internet')).toBeVisible();

    serverReady = true;
    await context.setOffline(false);

    await expect(dialog).toBeHidden({ timeout: 10_000 });
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('main').first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test('(f) estado failed permite recuperação manual ao clicar em "Tentar novamente"', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (
        window as unknown as Record<string, unknown>
      ).__PAYTRACK_WAKEUP_CONFIG__ = {
        proactiveThresholdMs: 200,
        healthTimeoutMs: 300,
        pollIntervalMs: 150,
        maxWakeupDurationMs: 450,
        readyDisplayDurationMs: 200,
      };
    });

    let serverReady = false;

    await page.route('**/api/health', async route => {
      if (!serverReady) {
        await fulfillJson(route, { status: 'starting' }, 503);
        return;
      }
      await fulfillJson(route, { status: 'ok' }, 200);
    });

    await page.route('**/api/auth/refresh', async route => {
      if (!serverReady) {
        await fulfillJson(route, { message: 'Service Unavailable' }, 503);
        return;
      }
      await fulfillJson(route, {
        user: MOCK_USER,
        accessToken: 'manual-retry-token',
      });
    });

    await page.route('**/api/dashboard**', async route => {
      await fulfillJson(route, MOCK_DASHBOARD_DATA);
    });

    await page.goto('/dashboard');

    const dialog = page.getByTestId('server-wakeup-dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog).toHaveAttribute('data-status', 'failed', {
      timeout: 10_000,
    });
    await expect(
      dialog.getByText('O servidor está demorando para responder')
    ).toBeVisible();
    await expect(
      dialog.getByRole('button', { name: 'Recarregar página' })
    ).toBeVisible();

    serverReady = true;
    await dialog.getByRole('button', { name: 'Tentar novamente' }).click();

    await expect(dialog).toBeHidden({ timeout: 10_000 });
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('main').first()).toBeVisible({
      timeout: 10_000,
    });
  });
});
