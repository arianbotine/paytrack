import { test, expect } from '../../fixtures/full-stack.ts';
import { AccountsPage, PaymentsPage } from '../../pages/index.ts';

test.describe('Pagamentos e Estorno (Full-Stack)', () => {
  test('registra baixa parcial, quitação total e exibe na tela de pagamentos', async ({
    page,
    apiData,
  }) => {
    const suffix = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);

    const vendor = await apiData.createVendor({
      name: `Fornecedor Pag ${suffix}`,
    });

    const createdPayable = await apiData.createPayable({
      vendorId: vendor.id,
      amount: 200.0,
      dueDate: todayIso,
      notes: `Conta Pagamento ${suffix}`,
    });
    const payable = await apiData.getPayable(createdPayable.id);

    const firstInstallmentId = payable.installments?.[0]?.id;
    expect(firstInstallmentId).toBeTruthy();

    await apiData.createPayment({
      amount: 80.0,
      paymentDate: todayIso,
      paymentMethod: 'PIX',
      notes: `Baixa Parcial ${suffix}`,
      allocations: [
        {
          payableInstallmentId: firstInstallmentId!,
          amount: 80.0,
        },
      ],
    });

    const payablesPage = new AccountsPage(page, '/payables');
    await payablesPage.goto();
    await payablesPage.expectAccountVisible(vendor.name);

    await apiData.createPayment({
      amount: 120.0,
      paymentDate: todayIso,
      paymentMethod: 'PIX',
      notes: `Quitação Total ${suffix}`,
      allocations: [
        {
          payableInstallmentId: firstInstallmentId!,
          amount: 120.0,
        },
      ],
    });

    const paymentsPage = new PaymentsPage(page);
    await paymentsPage.goto();
    await expect(page.getByText(/80,00/).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/120,00/).first()).toBeVisible({
      timeout: 15_000,
    });
  });
});
