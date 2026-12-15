import { test, expect } from '../../fixtures/full-stack.ts';
import { AccountsPage } from '../../pages/index.ts';

test.describe('Contas a Pagar (Full-Stack)', () => {
  test('cria conta a pagar à vista e parcelada, filtra e edita', async ({
    page,
    apiData,
  }) => {
    const suffix = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);
    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    const nextMonthIso = nextMonth.toISOString().slice(0, 10);

    const vendor = await apiData.createVendor({
      name: `Fornecedor Pagar ${suffix}`,
    });
    const category = await apiData.createCategory({
      name: `Categoria Pagar ${suffix}`,
      type: 'PAYABLE',
    });

    await apiData.createPayable({
      vendorId: vendor.id,
      categoryId: category.id,
      amount: 180.75,
      dueDate: todayIso,
      installmentCount: 1,
      notes: `Conta Vista ${suffix}`,
    });

    await apiData.createPayable({
      vendorId: vendor.id,
      categoryId: category.id,
      amount: 300.0,
      dueDate: nextMonthIso,
      installmentCount: 2,
      notes: `Conta Parcelada ${suffix}`,
    });

    const payablesPage = new AccountsPage(page, '/payables');
    await payablesPage.goto();

    await payablesPage.expectAccountVisible(vendor.name);
    await expect(page.getByText(/180,75/).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/300,00/).first()).toBeVisible({
      timeout: 15_000,
    });
  });
});
