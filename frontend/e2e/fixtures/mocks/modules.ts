import type { Page } from '@playwright/test';
import { fulfillJson, type MockHandler } from '../mocked.ts';

export const mockReportsHandlers: MockHandler = async (page: Page) => {
  await page.route('**/api/reports/payments**', async route => {
    await fulfillJson(route, {
      data: [],
      summary: { totalAmount: 0, count: 0 },
      pagination: { total: 0, page: 1, limit: 20, totalPages: 0 },
    });
  });
  await page.route('**/api/reports/pending**', async route => {
    await fulfillJson(route, {
      data: [],
      summary: { totalPending: 0, count: 0 },
      pagination: { total: 0, page: 1, limit: 20, totalPages: 0 },
    });
  });
  await page.route('**/api/reports/ranking**', async route => {
    await fulfillJson(route, { data: [], total: 0 });
  });
};

export const mockBatchImportHandlers: MockHandler = async (page: Page) => {
  await page.route('**/api/vendors**', async route => {
    await fulfillJson(route, { data: [], total: 0 });
  });
  await page.route('**/api/customers**', async route => {
    await fulfillJson(route, { data: [], total: 0 });
  });
  await page.route('**/api/categories**', async route => {
    await fulfillJson(route, { data: [], total: 0 });
  });
  await page.route('**/api/tags**', async route => {
    await fulfillJson(route, { data: [], total: 0 });
  });
};

export const mockSecondaryModulesHandlers: MockHandler = async (page: Page) => {
  await page.route('**/api/tags**', async route => {
    await fulfillJson(route, [
      {
        id: 'tag-1',
        name: 'Urgente',
        color: '#d32f2f',
        createdAt: new Date().toISOString(),
      },
    ]);
  });

  await page.route('**/api/users**', async route => {
    await fulfillJson(route, {
      data: [
        {
          id: 'user-1',
          name: 'Usuário Mock',
          email: 'usuario@paytrack.test',
          role: 'OWNER',
          isActive: true,
        },
      ],
      total: 1,
    });
  });

  await page.route('**/api/organizations/current**', async route => {
    await fulfillJson(route, {
      id: 'mock-org-id',
      name: 'Org Mockada',
      notificationLeadDays: 7,
      notificationPollingSeconds: 60,
      showOverdueNotifications: true,
    });
  });
};

export const mockAdminHandlers: MockHandler = async (page: Page) => {
  await page.route('**/api/admin/dashboard**', async route => {
    await fulfillJson(route, {
      totalOrganizations: 2,
      activeOrganizations: 2,
      totalUsers: 5,
      activeUsers: 5,
    });
  });
  await page.route('**/api/admin/organizations**', async route => {
    await fulfillJson(route, {
      data: [
        {
          id: 'org-1',
          name: 'Org Alpha',
          isActive: true,
          _count: { users: 2 },
        },
      ],
      total: 1,
    });
  });
  await page.route('**/api/admin/users**', async route => {
    await fulfillJson(route, {
      data: [
        {
          id: 'admin-1',
          name: 'Admin Mock',
          email: 'admin@paytrack.test',
          isSystemAdmin: true,
          isActive: true,
        },
      ],
      total: 1,
    });
  });
  await page.route('**/api/admin/system-settings**', async route => {
    await fulfillJson(route, { id: 'global' });
  });
};
