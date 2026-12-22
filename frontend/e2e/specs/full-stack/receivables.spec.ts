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

  test('criação rápida em sequência com Criar e nova e baixa inline via PIX', async ({
    page,
    apiData,
  }) => {
    const suffix = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);

    const customer = await apiData.createCustomer({
      name: `Cliente Fluxo ${suffix}`,
    });
    const category = await apiData.createCategory({
      name: `Categoria Fluxo ${suffix}`,
      type: 'RECEIVABLE',
    });
    const tag = await apiData.createTag({
      name: `TagRec${suffix}`,
      color: '#10B981',
    });

    await apiData.createReceivable({
      customerId: customer.id,
      categoryId: category.id,
      tagIds: [tag.id],
      amount: 320.0,
      dueDate: todayIso,
      notes: `Base Rec ${suffix}`,
    });

    const receivablesPage = new AccountsPage(page, '/receivables');
    await receivablesPage.goto();

    const dialog = await receivablesPage.openCreateDialog();
    await expect(dialog.getByText('Org Alpha')).toBeVisible();
    await expect(
      dialog.getByRole('combobox', { name: /Cliente/i })
    ).toBeFocused();

    await receivablesPage.selectCounterparty(dialog, customer.name);
    await expect(dialog.getByText('Sugerida da última conta')).toBeVisible({
      timeout: 10_000,
    });

    await dialog.getByRole('textbox', { name: /^Valor/i }).fill('25000');
    await dialog
      .getByRole('checkbox', { name: /Já foi recebido agora\?/i })
      .check();

    const paymentDateInput = dialog.getByLabel(/Data do recebimento/i);
    await expect(paymentDateInput).toHaveAttribute('type', 'date');
    await expect(paymentDateInput).toHaveValue(todayIso);

    await dialog.getByRole('button', { name: 'PIX', exact: true }).click();
    await expect(dialog.getByText(/Recebido via PIX/i)).toBeVisible();

    await dialog
      .getByRole('button', { name: 'Criar e nova', exact: true })
      .click();

    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('combobox', { name: /Cliente/i })
    ).toHaveValue('');

    await receivablesPage.selectCounterparty(dialog, customer.name);
    await dialog.getByRole('textbox', { name: /^Valor/i }).fill('12550');
    await dialog.getByRole('button', { name: 'Criar', exact: true }).click();

    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await receivablesPage.expectAccountVisible(customer.name);
    await expect(page.getByText(/250,00/).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/125,50/).first()).toBeVisible({
      timeout: 15_000,
    });
  });
});
