import type { Page } from '@playwright/test';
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

interface WakeupTimingConfig {
  proactiveThresholdMs: number;
  healthTimeoutMs: number;
  pollIntervalMs: number;
  maxWakeupDurationMs: number;
  readyDisplayDurationMs: number;
}

const DEFAULT_WAKEUP_CONFIG: WakeupTimingConfig = {
  proactiveThresholdMs: 300,
  healthTimeoutMs: 500,
  pollIntervalMs: 250,
  maxWakeupDurationMs: 10_000,
  readyDisplayDurationMs: 200,
};

async function configureWakeupTiming(
  page: Page,
  overrides: Partial<WakeupTimingConfig> = {}
) {
  const config: WakeupTimingConfig = {
    ...DEFAULT_WAKEUP_CONFIG,
    ...overrides,
  };
  await page.addInitScript(injectedConfig => {
    (window as unknown as Record<string, unknown>).__PAYTRACK_WAKEUP_CONFIG__ =
      injectedConfig;
  }, config);
}

async function setupColdStartRoutes(
  page: Page,
  options: {
    isServerReady: () => boolean;
    refreshToken?: string;
    refreshUnauthorized?: boolean;
    includeDashboard?: boolean;
  }
) {
  await page.route('**/api/health', async route => {
    if (!options.isServerReady()) {
      await fulfillJson(route, { status: 'starting' }, 503);
      return;
    }
    await fulfillJson(route, { status: 'ok' }, 200);
  });

  await page.route('**/api/auth/refresh', async route => {
    if (!options.isServerReady()) {
      await fulfillJson(route, { message: 'Service Unavailable' }, 503);
      return;
    }
    if (options.refreshUnauthorized) {
      await fulfillJson(route, { message: 'Unauthorized' }, 401);
      return;
    }
    await fulfillJson(route, {
      user: MOCK_USER,
      accessToken: options.refreshToken ?? 'recovered-access-token',
    });
  });

  if (options.includeDashboard !== false) {
    await page.route('**/api/dashboard**', async route => {
      await fulfillJson(route, MOCK_DASHBOARD_DATA);
    });
  }
}

async function expectDashboardRecovered(page: Page) {
  const dialog = page.getByTestId('server-wakeup-dialog');
  await expect(dialog).toBeHidden({ timeout: 10_000 });
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.locator('main').first()).toBeVisible({
    timeout: 10_000,
  });
}

test.describe('Server Wakeup Recovery (Mocked)', () => {
  test('(a) acesso direto a /dashboard durante cold start com sessão válida recupera automaticamente sem F5', async ({
    page,
  }) => {
    await configureWakeupTiming(page, { readyDisplayDurationMs: 250 });

    let serverReady = false;
    await setupColdStartRoutes(page, {
      isServerReady: () => serverReady,
      refreshToken: 'recovered-access-token',
    });

    await page.goto('/dashboard');

    const dialog = page.getByTestId('server-wakeup-dialog');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog).toHaveAttribute('data-status', 'waking');
    await expect(dialog.getByText('Conectando ao servidor')).toBeVisible();
    await expect(dialog.getByText(/costuma levar ~50s/)).toBeVisible();

    serverReady = true;
    await expectDashboardRecovered(page);
  });

  test('(b) acesso direto a /dashboard durante cold start com refresh 401 redireciona para /login e fecha o diálogo', async ({
    page,
  }) => {
    await configureWakeupTiming(page);

    let serverReady = false;
    await setupColdStartRoutes(page, {
      isServerReady: () => serverReady,
      refreshUnauthorized: true,
      includeDashboard: false,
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
    await configureWakeupTiming(page);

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
    await expectDashboardRecovered(page);
  });

  test('(d) requisição lenta com /api/health retornando 200 OK não abre o diálogo', async ({
    page,
  }) => {
    await configureWakeupTiming(page, { proactiveThresholdMs: 250 });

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
    await configureWakeupTiming(page);

    let serverReady = false;
    await setupColdStartRoutes(page, {
      isServerReady: () => serverReady,
      refreshToken: 'online-recovered-token',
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

    await expectDashboardRecovered(page);
  });

  test('(f) estado failed permite recuperação manual ao clicar em "Tentar novamente"', async ({
    page,
  }) => {
    await configureWakeupTiming(page, {
      proactiveThresholdMs: 200,
      healthTimeoutMs: 300,
      pollIntervalMs: 150,
      maxWakeupDurationMs: 450,
    });

    let serverReady = false;
    await setupColdStartRoutes(page, {
      isServerReady: () => serverReady,
      refreshToken: 'manual-retry-token',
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

    await expectDashboardRecovered(page);
  });
});
