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

  test('layout compacto sem rótulos obrigatórios/opcionais, classificação entre contraparte e valor, ações fixas e CurrencyField ATM', async ({
    page,
    apiData,
  }) => {
    const suffix = Date.now();
    const vendor = await apiData.createVendor({
      name: `Fornecedor UX ${suffix}`,
    });

    const payablesPage = new AccountsPage(page, '/payables');
    await payablesPage.goto();

    const dialog = await payablesPage.openCreateDialog();

    await expect(dialog.getByText('Org Alpha')).toBeVisible();
    await expect(dialog.getByText(/Obrigatório/i)).toHaveCount(0);
    await expect(dialog.getByText(/Opcional/i)).toHaveCount(0);
    await expect(
      dialog.getByRole('button', { name: /\+ Adicionar observação/i })
    ).toBeVisible();
    await expect(
      dialog.getByRole('checkbox', { name: /Já foi pago agora\?/i })
    ).toBeVisible();

    const counterpartyInput = dialog.getByRole('combobox', {
      name: /Fornecedor/i,
    });
    const categoryCombobox = dialog.getByRole('combobox', {
      name: /Categoria/i,
    });
    const amountInput = dialog.getByRole('textbox', { name: /^Valor/i });
    const createButton = dialog.getByRole('button', {
      name: 'Criar',
      exact: true,
    });

    await expect(counterpartyInput).toBeFocused();
    await expect(createButton).toBeInViewport();

    const [titleBox, counterpartyLabelBox, counterpartyBox, categoryBox, amountBox] =
      await Promise.all([
        dialog.locator('.MuiDialogTitle-root').boundingBox(),
        dialog.locator('label', { hasText: /^Fornecedor$/ }).boundingBox(),
        counterpartyInput.boundingBox(),
        categoryCombobox.boundingBox(),
        amountInput.boundingBox(),
      ]);
    expect(titleBox).not.toBeNull();
    expect(counterpartyLabelBox).not.toBeNull();
    expect(counterpartyBox).not.toBeNull();
    expect(categoryBox).not.toBeNull();
    expect(amountBox).not.toBeNull();
    expect(counterpartyLabelBox!.y).toBeGreaterThanOrEqual(
      titleBox!.y + titleBox!.height
    );
    expect(counterpartyBox!.y).toBeLessThan(categoryBox!.y);
    expect(categoryBox!.y).toBeLessThan(amountBox!.y);

    await payablesPage.selectCounterparty(dialog, vendor.name);

    await amountInput.fill('15000');
    await expect(amountInput).toHaveValue('150,00');

    await amountInput.fill('');
    await expect(amountInput).toHaveValue('');
    await createButton.click();
    await expect(dialog.getByText(/Valor deve ser positivo/i)).toBeVisible();
    await expect(amountInput).toBeFocused();

    await amountInput.fill('150050');
    await expect(amountInput).toHaveValue('1.500,50');

    await dialog.getByRole('button', { name: '3x', exact: true }).click();
    await expect(dialog.getByText(/3x de ~/i).first()).toBeVisible();
    await dialog
      .getByRole('button', { name: /Ver cronograma das 3 parcelas/i })
      .click();
    await expect(dialog.getByText('1/3').first()).toBeVisible();
    await expect(dialog.getByText('3/3').first()).toBeVisible();
    await expect(createButton).toBeInViewport();

    await dialog.getByRole('button', { name: 'À vista', exact: true }).click();
    await expect(amountInput).toHaveValue('1.500,50');
    await expect(
      dialog.getByText(/1\.500,50 · À vista · 1º venc\./)
    ).toBeVisible();

    await createButton.click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await payablesPage.expectAccountVisible(vendor.name);
    await expect(page.getByText(/1\.500,50/).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('sugestões de histórico, Criar e nova e baixa inline com PIX e data simples', async ({
    page,
    apiData,
  }) => {
    const suffix = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);

    const vendor = await apiData.createVendor({
      name: `Fornecedor Historico ${suffix}`,
    });
    const category = await apiData.createCategory({
      name: `Categoria Hist ${suffix}`,
      type: 'PAYABLE',
    });
    const tag = await apiData.createTag({
      name: `TagHist${suffix}`,
      color: '#F59E0B',
    });

    await apiData.createPayable({
      vendorId: vendor.id,
      categoryId: category.id,
      tagIds: [tag.id],
      amount: 482.1,
      dueDate: todayIso,
      installmentCount: 1,
      notes: `Base ${suffix}`,
    });

    const payablesPage = new AccountsPage(page, '/payables');
    await payablesPage.goto();

    const dialog = await payablesPage.openCreateDialog();
    await payablesPage.selectCounterparty(dialog, vendor.name);

    await expect(dialog.getByText('Sugerida da última conta')).toBeVisible({
      timeout: 10_000,
    });

    const lastAmountChip = dialog.getByRole('button', {
      name: /Usar último:.*482,10/i,
    });
    await expect(lastAmountChip).toBeVisible({ timeout: 10_000 });
    await lastAmountChip.click();

    const amountInput = dialog.getByRole('textbox', { name: /^Valor/i });
    await expect(amountInput).toHaveValue('482,10');

    const lastTagsChip = dialog.getByRole('button', {
      name: new RegExp(`Usar últimas tags:.*${tag.name}`, 'i'),
    });
    await expect(lastTagsChip).toBeVisible({ timeout: 10_000 });
    await lastTagsChip.click();
    await expect(dialog.getByText(tag.name).first()).toBeVisible();

    await dialog
      .getByRole('checkbox', { name: /Já foi pago agora\?/i })
      .check();

    const paymentDateInput = dialog.getByLabel(/Data do pagamento/i);
    await expect(paymentDateInput).toHaveAttribute('type', 'date');
    await expect(paymentDateInput).toHaveValue(todayIso);

    await dialog.getByRole('button', { name: 'PIX', exact: true }).click();
    await expect(dialog.getByText(/Pago via PIX/i)).toBeVisible();

    await dialog
      .getByRole('button', { name: 'Criar e nova', exact: true })
      .click();

    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('combobox', { name: /Fornecedor/i })
    ).toHaveValue('');
    await expect(
      dialog.getByRole('textbox', { name: /^Valor/i })
    ).toHaveValue('');

    await payablesPage.selectCounterparty(dialog, vendor.name);
    await dialog.getByRole('textbox', { name: /^Valor/i }).fill('9900');
    await dialog.getByRole('button', { name: 'Criar', exact: true }).click();

    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(/99,00/).first()).toBeVisible({
      timeout: 15_000,
    });
  });
});
