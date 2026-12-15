import { test, expect, seedMockAuthSession } from '../../fixtures/mocked.ts';
import { mockSecondaryModulesHandlers } from '../../fixtures/mocks/modules.ts';

test.describe('Módulos Secundários (Mocked)', () => {
  test('carrega Tags, Usuários e Configurações da Organização', async ({
    page,
    registerMocks,
  }) => {
    await seedMockAuthSession(page);
    await registerMocks(mockSecondaryModulesHandlers);

    await page.goto('/tags');
    await expect(page.getByText('Urgente')).toBeVisible({ timeout: 15_000 });

    await page.goto('/users');
    await expect(
      page.getByRole('heading', { name: /Usuários/i }).first()
    ).toBeVisible({ timeout: 15_000 });

    await page.goto('/organization-settings');
    await expect(
      page.getByRole('heading', { name: /Configurações|Organização/i }).first()
    ).toBeVisible({ timeout: 15_000 });
  });
});
