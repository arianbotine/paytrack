import { expect, type Locator, type Page } from '@playwright/test';

export class AccountsPage {
  readonly page: Page;
  readonly routePath: '/payables' | '/receivables';

  constructor(page: Page, routePath: '/payables' | '/receivables') {
    this.page = page;
    this.routePath = routePath;
  }

  async goto(): Promise<void> {
    await this.page.goto(this.routePath);
    const headingRegex =
      this.routePath === '/payables' ? /Contas a Pagar/i : /Contas a Receber/i;
    await expect(
      this.page.getByRole('heading', { name: headingRegex })
    ).toBeVisible();
  }

  async openCreateDialog(): Promise<Locator> {
    await this.page
      .getByRole('button', { name: 'Nova Conta', exact: true })
      .click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    return dialog;
  }

  async selectCounterparty(dialog: Locator, name: string): Promise<void> {
    const labelRegex =
      this.routePath === '/payables' ? /Fornecedor/i : /Cliente/i;
    const input = dialog.getByRole('combobox', { name: labelRegex });
    await input.fill(name);
    await this.page.getByRole('option', { name }).first().click();
  }

  async expectAccountVisible(text: string | RegExp): Promise<void> {
    await expect(this.page.getByText(text).first()).toBeVisible({
      timeout: 15_000,
    });
  }
}
