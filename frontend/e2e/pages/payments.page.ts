import { expect, type Page } from '@playwright/test';

export class PaymentsPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto(): Promise<void> {
    await this.page.goto('/payments');
    await expect(
      this.page.getByRole('heading', { name: /Pagamentos/i })
    ).toBeVisible();
  }
}
