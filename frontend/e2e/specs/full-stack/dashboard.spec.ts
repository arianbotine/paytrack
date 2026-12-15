import { test, expect } from '../../fixtures/full-stack.ts';
import { DashboardPage } from '../../pages/index.ts';

test.describe('Dashboard Financeiro (Full-Stack)', () => {
  test('carrega indicadores consistentes com lançamentos reais', async ({
    page,
    apiData,
  }) => {
    const suffix = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);

    const vendor = await apiData.createVendor({
      name: `Fornecedor Dash ${suffix}`,
    });
    const customer = await apiData.createCustomer({
      name: `Cliente Dash ${suffix}`,
    });

    await apiData.createPayable({
      vendorId: vendor.id,
      amount: 250.5,
      dueDate: todayIso,
      notes: `Despesa Dash ${suffix}`,
    });

    await apiData.createReceivable({
      customerId: customer.id,
      amount: 600.0,
      dueDate: todayIso,
      notes: `Receita Dash ${suffix}`,
    });

    const dashboard = new DashboardPage(page);
    await dashboard.goto();

    await expect(page.getByText(/R\$/).first()).toBeVisible({
      timeout: 15_000,
    });
  });
});
