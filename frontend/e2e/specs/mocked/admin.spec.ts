import { test, expect, seedMockAuthSession } from '../../fixtures/mocked.ts';
import { mockAdminHandlers } from '../../fixtures/mocks/modules.ts';

test.describe('Painel Administrativo (Mocked)', () => {
  test('carrega dashboard administrativo para usuário system admin', async ({
    page,
    registerMocks,
  }) => {
    await seedMockAuthSession(page, { isSystemAdmin: true });
    await registerMocks(mockAdminHandlers);

    await page.goto('/admin');
    await expect(page.locator('main').first()).toBeVisible({
      timeout: 15_000,
    });
  });
});
