import { test, expect } from '../../fixtures/full-stack.ts';
import { AccountsPage } from '../../pages/index.ts';

test.describe('Contas a Receber (Full-Stack)', () => {
  test('exibe e filtra conta a receber criada contra a API real', async ({
    page,
    apiData,
  }) => {
    const suffix = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);

    const customer = await apiData.createCustomer({
      name: `Cliente Receber ${suffix}`,
    });
    const category = await apiData.createCategory({
      name: `Categoria Receber ${suffix}`,
      type: 'RECEIVABLE',
    });

    await apiData.createReceivable({
      customerId: customer.id,
      categoryId: category.id,
      amount: 450.25,
      dueDate: todayIso,
      notes: `Recebível E2E ${suffix}`,
    });

    const receivablesPage = new AccountsPage(page, '/receivables');
    await receivablesPage.goto();

    await receivablesPage.expectAccountVisible(customer.name);
    await expect(page.getByText(/450,25/).first()).toBeVisible({
      timeout: 15_000,
    });
  });
});
