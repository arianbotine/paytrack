import { expect, type Page } from '@playwright/test';

export class MasterDataPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async gotoVendors(): Promise<void> {
    await this.page.goto('/vendors');
    await expect(
      this.page.getByRole('heading', { name: /Credores|Fornecedores/i })
    ).toBeVisible();
  }

  async gotoCustomers(): Promise<void> {
    await this.page.goto('/customers');
    await expect(
      this.page.getByRole('heading', { name: /Devedores|Clientes/i })
    ).toBeVisible();
  }

  async gotoCategories(): Promise<void> {
    await this.page.goto('/categories');
    await expect(
      this.page.getByRole('heading', { name: /Categorias/i })
    ).toBeVisible();
  }

  async createSimpleEntity(buttonLabel: RegExp, name: string): Promise<void> {
    await this.page.getByRole('button', { name: buttonLabel }).click();
    const dialog = this.page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(/Nome/i).first().fill(name);
    await dialog.getByRole('button', { name: /Criar|Salvar/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(this.page.getByText(name)).toBeVisible({ timeout: 15_000 });
  }
}
