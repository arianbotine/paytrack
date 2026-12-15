import { expect, type Page } from '@playwright/test';

export class LoginPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto(): Promise<void> {
    await this.page.goto('/login');
    await expect(this.page.getByLabel('Email')).toBeVisible();
  }

  async login(email: string, password: string): Promise<void> {
    await this.page.getByLabel('Email').fill(email);
    await this.page.getByLabel('Senha', { exact: true }).fill(password);
    await this.page
      .getByRole('button', { name: 'Entrar', exact: true })
      .click();
  }

  async loginAndSelectOrg(
    email: string,
    password: string,
    orgName: string
  ): Promise<void> {
    await this.login(email, password);
    await this.page.waitForURL(url => !url.pathname.includes('/login'), {
      timeout: 20_000,
    });
    if (this.page.url().includes('/select-organization')) {
      await this.page.getByText(orgName).click();
      await this.page.waitForURL('**/dashboard', { timeout: 20_000 });
    }
  }
}
