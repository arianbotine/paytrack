import { test, expect, seedMockAuthSession } from '../../fixtures/mocked.ts';
import {
  MOBILE_UX_FIXTURES,
  mockMobileUxHandlers,
} from '../../fixtures/mocks/mobile-ux.ts';

test.describe('Mobile Web UX (Mocked)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('navega pela BottomNavigation, exibe título contextual, abre Drawer em Mais e mantém inputs >= 16px sem overflow em 360px', async ({
    page,
    registerMocks,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await seedMockAuthSession(page);
    await registerMocks(mockMobileUxHandlers);

    await page.goto('/dashboard');

    const bottomNav = page.getByRole('navigation', {
      name: 'Navegação principal mobile',
    });
    const appBar = page.locator('header').first();

    await expect(bottomNav).toBeVisible({ timeout: 15_000 });
    await expect(appBar).toContainText('Dashboard');

    await bottomNav.getByRole('button', { name: 'Pagar' }).click();
    await expect(page).toHaveURL(/\/payables$/);
    await expect(appBar).toContainText('Contas a Pagar');

    await bottomNav.getByRole('button', { name: 'Receber' }).click();
    await expect(page).toHaveURL(/\/receivables$/);
    await expect(appBar).toContainText('Contas a Receber');

    await bottomNav.getByRole('button', { name: 'Pagamentos' }).click();
    await expect(page).toHaveURL(/\/payments$/);
    await expect(appBar).toContainText('Pagamentos');

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    await bottomNav.getByRole('button', { name: 'Mais' }).click();
    await expect(
      page.getByRole('button', { name: 'Relatórios' })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Fornecedores' })
    ).toBeVisible();
    await page.keyboard.press('Escape');

    await bottomNav.getByRole('button', { name: 'Pagar' }).click();
    await page.getByRole('button', { name: 'Nova Conta' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const inputFontSize = await dialog
      .locator('input')
      .first()
      .evaluate(el => Number.parseFloat(window.getComputedStyle(el).fontSize));
    expect(inputFontSize).toBeGreaterThanOrEqual(16);
  });

  test('valida criação de conta mobile (CurrencyField, erro, Autocomplete, ações >= 44px e auto-seleção 1/1) e QuickPaymentDialog sem autoFocus', async ({
    page,
    registerMocks,
  }) => {
    await seedMockAuthSession(page);
    await registerMocks(mockMobileUxHandlers);

    await page.goto('/payables');
    await expect(
      page.getByText(MOBILE_UX_FIXTURES.vendor.name).first()
    ).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: 'Nova Conta' }).click();
    const formDialog = page.getByRole('dialog');
    await expect(formDialog).toBeVisible();

    const closeBtn = formDialog.getByRole('button', { name: 'Fechar' });
    await expect
      .poll(async () => (await closeBtn.boundingBox())?.width ?? 0)
      .toBeGreaterThanOrEqual(44);
    await expect
      .poll(async () => (await closeBtn.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(44);

    const createBtn = formDialog.getByRole('button', {
      name: 'Criar',
      exact: true,
    });
    await expect
      .poll(async () => (await createBtn.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(44);

    await createBtn.click();
    await expect(formDialog.getByText('Valor deve ser positivo')).toBeVisible();

    const currencyInput = formDialog.getByLabel(/^Valor/);
    await currencyInput.click();
    await currencyInput.pressSequentially('12345');
    await expect(currencyInput).toHaveValue('123,45');

    const vendorInput = formDialog.getByPlaceholder(
      'Selecione ou busque um fornecedor...'
    );
    await expect(vendorInput).toBeVisible();
    await vendorInput.fill('Energia');
    await page
      .getByRole('option', { name: MOBILE_UX_FIXTURES.vendor.name })
      .click();

    const newTagBtn = formDialog.getByRole('button', { name: 'Criar nova tag' });
    const copyTagsBtn = formDialog.getByRole('button', {
      name: /Usar últimas tags/i,
    });
    const copyAmountBtn = formDialog.getByRole('button', {
      name: /Usar último:/i,
    });

    await expect(newTagBtn).toBeVisible();
    await expect(copyTagsBtn).toBeVisible();
    await expect(copyAmountBtn).toBeVisible();
    expect((await newTagBtn.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect((await copyTagsBtn.boundingBox())?.height).toBeGreaterThanOrEqual(
      44
    );
    expect((await copyAmountBtn.boundingBox())?.height).toBeGreaterThanOrEqual(
      44
    );

    await formDialog
      .getByRole('checkbox', { name: /Já foi pago agora\?/i })
      .check();
    await expect(
      formDialog.getByText(/Valor total do pagamento/i)
    ).toBeVisible();
    await expect(
      formDialog.getByText(/Selecione pelo menos uma parcela/i)
    ).toHaveCount(0);

    await closeBtn.click();
    await page.getByRole('button', { name: 'Descartar' }).click();
    await expect(formDialog).toBeHidden();

    await page.getByRole('button', { name: /Pagar 2ª parcela/i }).click();
    const quickDialog = page.getByRole('dialog');
    await expect(quickDialog).toBeVisible();

    await page.waitForTimeout(200);
    await expect(quickDialog.getByLabel(/^Valor/)).not.toBeFocused();

    await expect(
      quickDialog.getByText(
        'Preenchido com o método do último pagamento desta conta. Você pode alterá-lo.'
      )
    ).toBeVisible();

    await quickDialog.getByRole('button', { name: 'PIX', exact: true }).click();
    await expect(quickDialog.getByRole('combobox')).toContainText('PIX');
    await expect(
      quickDialog.getByText(
        'Preenchido com o método do último pagamento desta conta. Você pode alterá-lo.'
      )
    ).toHaveCount(0);
  });

  test('valida MobilePaymentCard, PaymentFilters em 360px, EditPaymentDialog fullScreen e PaymentHistoryDialog sem duplicação', async ({
    page,
    registerMocks,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await seedMockAuthSession(page);
    await registerMocks(mockMobileUxHandlers);

    await page.goto('/payments');

    await expect(page.getByText(MOBILE_UX_FIXTURES.vendor.name)).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator('table')).toHaveCount(0);

    await expect(page.getByText(/Ref\.: PIX-2026-001/)).toBeVisible();
    await expect(
      page.getByText('Transferência imediata via app')
    ).toBeVisible();
    await expect(page.getByText(/10\/12\/2026/).first()).toBeVisible();

    await page.getByRole('button', { name: 'Ver 2 alocações' }).click();
    await expect(page.getByText('Parcela 1/2')).toBeVisible();
    await expect(page.getByText('Parcela 2/2')).toBeVisible();

    await page
      .locator('button[aria-expanded]')
      .filter({ hasText: 'Filtros' })
      .click();
    await expect(
      page.getByRole('button', { name: 'Recebimentos', exact: true })
    ).toBeVisible();
    const filtersOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(filtersOverflow).toBe(false);

    const overflowBtn = page
      .getByRole('button', { name: 'Mais ações' })
      .first();
    const overflowBox = await overflowBtn.boundingBox();
    expect(overflowBox?.width).toBeGreaterThanOrEqual(44);
    expect(overflowBox?.height).toBeGreaterThanOrEqual(44);

    await overflowBtn.click();
    await page.getByRole('menuitem', { name: 'Editar' }).click();

    const editDialog = page.getByRole('dialog');
    await expect(editDialog).toBeVisible();
    await expect(editDialog.getByText('Editar Pagamento')).toBeVisible();
    await expect(
      editDialog.getByRole('button', { name: 'Fechar' })
    ).toBeVisible();
    await editDialog.getByRole('button', { name: 'Fechar' }).click();
    await expect(editDialog).toBeHidden();

    await page.goto('/payables');
    await expect(
      page.getByText(MOBILE_UX_FIXTURES.vendor.name).first()
    ).toBeVisible({ timeout: 15_000 });

    await page
      .getByRole('button', {
        name: `Mais ações de ${MOBILE_UX_FIXTURES.vendor.name}`,
      })
      .click();
    await page.getByRole('menuitem', { name: 'Ver histórico' }).click();

    const historyDialog = page.getByRole('dialog');
    await expect(historyDialog).toBeVisible();
    await expect(historyDialog.locator('.MuiAccordion-root')).toHaveCount(0);
    await expect(historyDialog.getByText('Total', { exact: true })).toHaveCount(
      1
    );
    await expect(historyDialog.getByText(/Ref\.: COMP-CC-9021/)).toBeVisible();
    await expect(historyDialog.getByText(/10\/12\/2026/).first()).toBeVisible();

    const historyOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(historyOverflow).toBe(false);

    await historyDialog
      .getByRole('button', { name: 'Adicionar Pagamento' })
      .click();
    await expect(
      page
        .getByRole('dialog')
        .getByRole('button', { name: 'Registrar Pagamento' })
    ).toBeVisible();
  });
});
