import { expect, type Page } from '@playwright/test';

export class NavigationPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async openUserMenu(): Promise<void> {
    const accountButton = this.page
      .locator('header')
      .getByRole('button')
      .last();
    await accountButton.click();
  }

  async switchOrganization(orgName: string): Promise<void> {
    await this.openUserMenu();
    await this.page
      .getByRole('menuitem', { name: /Trocar Organização/i })
      .click();
    const dialog = this.page.getByTestId('organization-switcher-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByText(orgName, { exact: false }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
  }

  async logout(): Promise<void> {
    await this.openUserMenu();
    await this.page.getByRole('menuitem', { name: /Sair/i }).click();
    await this.page.waitForURL('**/login', { timeout: 15_000 });
  }

  async expectNotification(message: string | RegExp): Promise<void> {
    const notification = this.page.getByTestId('global-notification');
    await expect(notification).toBeVisible();
    await expect(notification).toContainText(message);
  }
}
