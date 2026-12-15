import { expect, type Page } from '@playwright/test';

export class DashboardPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto(): Promise<void> {
    await this.page.goto('/dashboard');
    await expect(
      this.page.getByRole('heading', { name: /Dashboard/i })
    ).toBeVisible({ timeout: 15_000 });
  }
}
