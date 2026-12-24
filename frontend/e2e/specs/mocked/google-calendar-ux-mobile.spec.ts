import {
  test,
  expect,
  seedMockAuthSession,
  fulfillJson,
} from '../../fixtures/mocked.ts';
import {
  MOBILE_UX_FIXTURES,
  mockMobileUxHandlers,
} from '../../fixtures/mocks/mobile-ux.ts';

const disconnectedStatus = {
  configured: true,
  connected: false,
  status: 'DISCONNECTED',
  googleEmail: null,
  calendarName: null,
  timeZone: 'America/Sao_Paulo',
  defaultReminderHour: '09:00',
  defaultOffsetsMinutes: [1440],
  defaultMethod: 'POPUP',
  autoEnableOnCreate: false,
  lastError: null,
};

const activeStatus = {
  configured: true,
  connected: true,
  status: 'ACTIVE',
  googleEmail: 'financeiro@empresa.com',
  calendarName: 'PayTrack — Vencimentos',
  timeZone: 'America/Sao_Paulo',
  defaultReminderHour: '09:00',
  defaultOffsetsMinutes: [1440],
  defaultMethod: 'POPUP',
  autoEnableOnCreate: true,
  lastError: null,
};

test.describe('Google Calendar UX & Mobile Web (Mocked)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('acessa Google Calendar pelo menu Mais no mobile e exibe onboarding em 1 clique sem overflow em 360px', async ({
    page,
    registerMocks,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await seedMockAuthSession(page);
    await registerMocks(async p => {
      await mockMobileUxHandlers(p);
      await p.route('**/api/integrations/google-calendar/status**', async r => {
        await fulfillJson(r, disconnectedStatus);
      });
    });

    await page.goto('/dashboard');

    const bottomNav = page.getByRole('navigation', {
      name: 'Navegação principal mobile',
    });
    await expect(bottomNav).toBeVisible({ timeout: 15_000 });
    await bottomNav.getByRole('button', { name: 'Mais' }).click();

    const calendarNavItem = page.getByRole('button', {
      name: 'Google Calendar',
    });
    await expect(calendarNavItem).toBeVisible();
    await calendarNavItem.click();

    await expect(page).toHaveURL(/\/integrations$/);
    await expect(page.getByText('Lembretes no Google Calendar')).toBeVisible();
    await expect(
      page.getByText('Exemplo de como aparece na sua agenda')
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Conectar com Google' })
    ).toBeVisible();

    const customizeBtn = page.getByRole('button', {
      name: 'Personalizar nome da agenda',
    });
    await customizeBtn.click();
    const nameInput = page.getByLabel('Nome da agenda no Google Calendar');
    await expect(nameInput).toBeVisible();
    const fontSize = await nameInput.evaluate(el =>
      Number.parseFloat(window.getComputedStyle(el).fontSize)
    );
    expect(fontSize).toBeGreaterThanOrEqual(16);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);
  });

  test('exibe preferências sem jargão técnico, opções avançadas recolhidas e diálogo de desconexão fullScreen', async ({
    page,
    registerMocks,
  }) => {
    await seedMockAuthSession(page);
    await registerMocks(async p => {
      await mockMobileUxHandlers(p);
      await p.route('**/api/integrations/google-calendar/status**', async r => {
        await fulfillJson(r, activeStatus);
      });
      await p.route(
        '**/api/integrations/google-calendar/validate**',
        async r => {
          await fulfillJson(r, {
            status: activeStatus,
            validation: {
              outcome: 'HEALTHY',
              message: null,
              tokenRecovered: false,
              calendarRecreated: false,
              calendarNameSynced: false,
              reconciledCount: 0,
              recreatedEventsCount: 0,
              cleanedOrphanCount: 0,
              failedReconcileCount: 0,
              checkedAt: new Date().toISOString(),
            },
          });
        }
      );
      await p.route(
        '**/api/integrations/google-calendar/preferences**',
        async r => {
          await fulfillJson(r, {
            ...activeStatus,
            defaultMethod: 'BOTH',
          });
        }
      );
    });

    await page.goto('/integrations');

    await expect(page.getByText('financeiro@empresa.com')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/popup/i)).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Notificação' })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'E-mail' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ambos' })).toBeVisible();

    await expect(page.getByLabel('Nome da agenda')).toBeHidden();
    await page.getByRole('button', { name: 'Opções avançadas' }).click();
    await expect(page.getByLabel('Nome da agenda')).toBeVisible();

    await page.getByLabel('Fuso horário').click();
    await expect(
      page.getByRole('option', {
        name: /Horário de Brasília/i,
      })
    ).toBeVisible();
    await page.keyboard.press('Escape');

    await page
      .getByRole('button', { name: 'Desconectar Google Calendar' })
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const dialogBox = await dialog.boundingBox();
    expect(dialogBox?.width).toBeGreaterThanOrEqual(389);
    expect(dialogBox?.height).toBeGreaterThanOrEqual(843);
    await dialog.getByRole('button', { name: 'Fechar' }).click();
    await expect(dialog).toBeHidden();
  });

  test('cria conta com resumo compacto, seleciona em lote no mobile acima da BottomNavigation e abre diálogo fullScreen', async ({
    page,
    registerMocks,
  }) => {
    await seedMockAuthSession(page);
    await registerMocks(async p => {
      await mockMobileUxHandlers(p);
      await p.route('**/api/integrations/google-calendar/status**', async r => {
        await fulfillJson(r, activeStatus);
      });
    });

    await page.goto('/payables');
    await expect(
      page.getByText(MOBILE_UX_FIXTURES.vendor.name).first()
    ).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: 'Nova Conta' }).click();
    const formDialog = page.getByRole('dialog');
    await expect(formDialog).toBeVisible();
    await expect(
      formDialog.getByText(/Avisar 1 dia antes às 09:00/i)
    ).toBeVisible();
    await formDialog.getByRole('button', { name: 'Alterar' }).click();
    await expect(formDialog.getByLabel('Horário')).toBeVisible();
    await formDialog.getByRole('button', { name: 'Fechar' }).click();
    await expect(formDialog).toBeHidden();

    await page.getByRole('button', { name: 'Selecionar', exact: true }).click();
    const checkbox = page.getByRole('checkbox', {
      name: `Selecionar ${MOBILE_UX_FIXTURES.vendor.name} para ação em lote`,
    });
    await checkbox.click();

    const batchBar = page.getByRole('region', { name: 'Seleção em lote' });
    const bottomNav = page.getByRole('navigation', {
      name: 'Navegação principal mobile',
    });
    await expect(batchBar).toBeVisible();

    const batchBox = await batchBar.boundingBox();
    const navBox = await bottomNav.boundingBox();
    expect((batchBox?.y ?? 0) + (batchBox?.height ?? 0)).toBeLessThanOrEqual(
      navBox?.y ?? 9999
    );

    await batchBar.getByRole('button', { name: 'Google Calendar' }).click();
    const calendarDialog = page.getByRole('dialog');
    await expect(calendarDialog).toBeVisible();
    const calDialogBox = await calendarDialog.boundingBox();
    expect(calDialogBox?.width).toBeGreaterThanOrEqual(389);
    expect(calDialogBox?.height).toBeGreaterThanOrEqual(843);
    await expect(
      calendarDialog.getByRole('button', { name: 'Notificação' })
    ).toBeVisible();
    await calendarDialog.getByRole('button', { name: 'Fechar' }).click();
    await expect(calendarDialog).toBeHidden();
  });
});
