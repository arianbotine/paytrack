import { test, expect } from '../../fixtures/full-stack.ts';
import { LoginPage, NavigationPage } from '../../pages/index.ts';
import { E2E_ORGS, E2E_USERS } from '../../runtime/constants.ts';

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('Autenticação e Isolamento Multi-Tenant', () => {
  test('redireciona rota protegida para login, autentica e faz logout', async ({
    page,
  }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);

    const loginPage = new LoginPage(page);
    await loginPage.loginAndSelectOrg(
      E2E_USERS.standard.email,
      E2E_USERS.standard.password,
      E2E_ORGS.alpha.name
    );

    await expect(page).toHaveURL(/\/dashboard/);

    const nav = new NavigationPage(page);
    await nav.logout();
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/payables');
    await expect(page).toHaveURL(/\/login/);
  });

  test('troca de organização limpa cache e impede vazamento entre tenants', async ({
    page,
    apiDataForOrg,
  }) => {
    const suffix = Date.now();
    const alphaApi = await apiDataForOrg(E2E_ORGS.alpha.id);
    const betaApi = await apiDataForOrg(E2E_ORGS.beta.id);

    const alphaVendorName = `Fornecedor Alpha ${suffix}`;
    const betaVendorName = `Fornecedor Beta ${suffix}`;

    await alphaApi.createVendor({ name: alphaVendorName });
    await betaApi.createVendor({ name: betaVendorName });

    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.loginAndSelectOrg(
      E2E_USERS.standard.email,
      E2E_USERS.standard.password,
      E2E_ORGS.alpha.name
    );

    await page.goto('/vendors');
    await expect(page.getByText(alphaVendorName)).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(betaVendorName)).toHaveCount(0);

    const nav = new NavigationPage(page);
    await nav.switchOrganization(E2E_ORGS.beta.name);

    await page.goto('/vendors');
    await expect(page.getByText(betaVendorName)).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(alphaVendorName)).toHaveCount(0);
  });
});
