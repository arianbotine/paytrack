import { expect, type Page } from '@playwright/test';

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

  async expectAccountVisible(text: string | RegExp): Promise<void> {
    await expect(this.page.getByText(text).first()).toBeVisible({
      timeout: 15_000,
    });
  }
}
