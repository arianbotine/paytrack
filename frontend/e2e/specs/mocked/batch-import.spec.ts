import { test, expect, seedMockAuthSession } from '../../fixtures/mocked.ts';
import { mockBatchImportHandlers } from '../../fixtures/mocks/modules.ts';

test.describe('Importação em Lote (Mocked)', () => {
  test('carrega tela de importação em lote sem erros', async ({
    page,
    registerMocks,
  }) => {
    await seedMockAuthSession(page);
    await registerMocks(mockBatchImportHandlers);

    await page.goto('/batch-import');
    await expect(
      page.getByRole('heading', { name: /Importação|Lote/i }).first()
    ).toBeVisible({ timeout: 15_000 });
  });
});
