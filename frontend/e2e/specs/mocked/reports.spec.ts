import { test, expect, seedMockAuthSession } from '../../fixtures/mocked.ts';
import { mockReportsHandlers } from '../../fixtures/mocks/modules.ts';

test.describe('Relatórios (Mocked)', () => {
  test('carrega hub de relatórios sem erros', async ({
    page,
    registerMocks,
  }) => {
    await seedMockAuthSession(page);
    await registerMocks(mockReportsHandlers);

    await page.goto('/reports');
    await expect(
      page.getByRole('heading', { name: /Relatórios/i }).first()
    ).toBeVisible({ timeout: 15_000 });
  });
});
