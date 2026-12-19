import { test as base, expect, type Page, type Route } from '@playwright/test';

export type MockHandler = (page: Page) => Promise<void> | void;

export interface MockAuthSessionOptions {
  isSystemAdmin?: boolean;
  role?: 'OWNER' | 'ADMIN' | 'ACCOUNTANT' | 'VIEWER';
  organizationName?: string;
}

export async function seedMockAuthSession(
  page: Page,
  options: MockAuthSessionOptions = {}
): Promise<void> {
  const {
    isSystemAdmin = false,
    role = 'OWNER',
    organizationName = 'Org Mockada',
  } = options;

  const authState = {
    state: {
      user: {
        id: 'mock-user-id',
        email: isSystemAdmin ? 'admin@paytrack.test' : 'usuario@paytrack.test',
        name: isSystemAdmin ? 'Admin Mock' : 'Usuário Mock',
        role,
        organizationId: 'mock-org-id',
        organizationName,
        isSystemAdmin,
        availableOrganizations: [
          {
            id: 'mock-org-id',
            name: organizationName,
            role,
          },
        ],
      },
      accessToken: 'mock-access-token',
      isAuthenticated: true,
    },
    version: 0,
  };

  await page.addInitScript(serialized => {
    window.localStorage.setItem('paytrack-auth', serialized);
  }, JSON.stringify(authState));

  await page.route('**/api/auth/refresh', async route => {
    await fulfillJson(route, {
      accessToken: 'mock-access-token',
      user: {
        id: 'mock-user-id',
        email: isSystemAdmin ? 'admin@paytrack.test' : 'usuario@paytrack.test',
        name: isSystemAdmin ? 'Admin Mock' : 'Usuário Mock',
        isSystemAdmin,
        currentOrganization: isSystemAdmin
          ? undefined
          : {
              id: 'mock-org-id',
              name: organizationName,
              role,
            },
        availableOrganizations: isSystemAdmin
          ? []
          : [
              {
                id: 'mock-org-id',
                name: organizationName,
                role,
              },
            ],
      },
    });
  });
}

export async function fulfillJson(
  route: Route,
  body: unknown,
  status = 200
): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

export const test = base.extend<{
  registerMocks: (...handlers: MockHandler[]) => Promise<void>;
}>({
  page: async ({ page }, use) => {
    await page.route('**/api/health', async route => {
      await fulfillJson(route, {
        status: 'ok',
        timestamp: new Date().toISOString(),
      });
    });
    await page.route('**/api/notifications**', async route => {
      await fulfillJson(route, {
        data: [],
        total: 0,
        settings: {
          notificationLeadDays: 7,
          notificationPollingSeconds: 60,
          showOverdueNotifications: true,
        },
      });
    });
    await use(page);
  },
  registerMocks: async ({ page }, use) => {
    await use(async (...handlers: MockHandler[]) => {
      for (const handler of handlers) {
        await handler(page);
      }
    });
  },
});

export { expect };
