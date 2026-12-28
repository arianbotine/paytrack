import { test, expect, fulfillJson } from '../../fixtures/mocked.ts';

async function mockAuthAndRefs(page: import('@playwright/test').Page) {
  await page.route('**/api/auth/refresh', async route => {
    await fulfillJson(route, {
      accessToken: 'mock-access-token',
      user: {
        id: 'user-owner',
        email: 'owner@paytrack.test',
        name: 'Usuário OWNER',
        isSystemAdmin: false,
        currentOrganization: {
          id: 'org-1',
          name: 'Organização Demo',
          role: 'OWNER',
        },
        availableOrganizations: [
          { id: 'org-1', name: 'Organização Demo', role: 'OWNER' },
        ],
      },
    });
  });

  await page.route('**/api/organization', async route => {
    await fulfillJson(route, {
      id: 'org-1',
      name: 'Organização Demo',
      notificationLeadDays: 7,
      notificationPollingSeconds: 60,
    });
  });

  await page.route('**/api/notifications/due**', async route => {
    await fulfillJson(route, { alerts: [], unreadCount: 0 });
  });

  await page.route('**/api/integrations/google-calendar/status**', async route => {
    await fulfillJson(route, { connected: false, status: 'DISCONNECTED' });
  });

  await page.route('**/api/vendors**', async route => {
    await fulfillJson(route, [{ id: 'vendor-1', name: 'Imobiliária Central' }]);
  });

  await page.route('**/api/categories**', async route => {
    await fulfillJson(route, [
      { id: 'cat-1', name: 'Aluguel', color: '#2563eb', type: 'PAYABLE' },
    ]);
  });

  await page.route('**/api/tags**', async route => {
    await fulfillJson(route, [{ id: 'tag-1', name: 'Fixo', color: '#16a34a' }]);
  });
}

test.describe('Contas Recorrentes (Web)', () => {
  test('cria conta recorrente de parcela única sem baixa imediata', async ({
    page,
  }) => {
    await mockAuthAndRefs(page);

    let capturedPayload: Record<string, unknown> | null = null;

    await page.route('**/api/payables**', async route => {
      if (route.request().method() === 'POST') {
        capturedPayload = route.request().postDataJSON();
        await fulfillJson(route, {
          id: 'rec-new-1',
          recurrenceId: 'rec-new-1',
          generatedCount: 6,
        });
        return;
      }

      await fulfillJson(route, {
        data: [],
        total: 0,
        summary: {
          totalAmount: 0,
          settledAmount: 0,
          pendingAmount: 0,
          overdueAmount: 0,
          overdueCount: 0,
        },
      });
    });

    await page.goto('/payables');
    await page.getByRole('button', { name: 'Nova Conta' }).first().click();

    const dialog = page.getByRole('dialog');
    await expect(
      dialog.getByRole('button', { name: 'Recorrente' })
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Recorrente' }).click();

    await expect(dialog.getByText('Já foi pago agora?')).toHaveCount(0);
    await expect(dialog.getByText('Espaçamento de geração')).toBeVisible();

    await dialog.getByRole('combobox', { name: 'Fornecedor' }).click();
    await page.getByRole('option', { name: 'Imobiliária Central' }).click();

    await dialog.getByLabel('Valor').fill('250000');
    await dialog.getByRole('button', { name: 'Quinzenal' }).click();
    await dialog.getByLabel(/Sem data de término/i).check();

    await dialog.getByRole('button', { name: 'Criar recorrência' }).click();

    await expect(
      page.getByText('Recorrência criada com 6 contas geradas com sucesso!')
    ).toBeVisible();

    expect(capturedPayload).toBeTruthy();
    expect(capturedPayload?.['installmentCount']).toBe(1);
    expect(capturedPayload?.['payment']).toBeUndefined();
    expect(capturedPayload?.['recurrence']).toEqual({
      frequency: 'BIWEEKLY',
      endType: 'INDEFINITE',
    });
  });

  test('exibe contas recorrentes agrupadas, notifica Lazy Catch-up e permite cancelar irreversivelmente', async ({
    page,
  }) => {
    await mockAuthAndRefs(page);

    let cancelled = false;
    let firstList = true;

    const makeRecurrence = () => ({
      id: 'rec-1',
      frequency: 'MONTHLY',
      endType: 'INDEFINITE',
      anchorDay: 10,
      startDueDate: '2027-01-10T00:00:00.000Z',
      status: cancelled ? 'CANCELLED' : 'ACTIVE',
      cancelledAt: cancelled ? '2027-01-15T00:00:00.000Z' : null,
      generatedCount: 2,
      lastGeneratedDueDate: '2027-02-10T00:00:00.000Z',
      stats: {
        totalGeneratedCount: 2,
        paidCount: 1,
        pendingCount: cancelled ? 0 : 1,
        futurePendingCount: cancelled ? 0 : 1,
      },
    });

    await page.route('**/api/payables**', async route => {
      const rec = makeRecurrence();
      const items = [
        {
          id: 'pay-occ-1',
          vendor: { id: 'vendor-1', name: 'Imobiliária Central' },
          category: { id: 'cat-1', name: 'Aluguel', color: '#2563eb' },
          tags: [{ tag: { id: 'tag-1', name: 'Fixo', color: '#16a34a' } }],
          amount: 2500,
          paidAmount: 2500,
          nextUnpaidDueDate: null,
          nextUnpaidAmount: null,
          status: 'PAID',
          totalInstallments: 1,
          recurrence: rec,
          recurrenceOccurrenceIndex: 1,
          installments: [
            {
              id: 'inst-1',
              installmentNumber: 1,
              totalInstallments: 1,
              amount: 2500,
              paidAmount: 2500,
              dueDate: '2027-01-10T00:00:00.000Z',
              status: 'PAID',
              isOverdue: false,
            },
          ],
          createdAt: '2027-01-01T00:00:00.000Z',
        },
        ...(cancelled
          ? []
          : [
              {
                id: 'pay-occ-2',
                vendor: { id: 'vendor-1', name: 'Imobiliária Central' },
                category: { id: 'cat-1', name: 'Aluguel', color: '#2563eb' },
                tags: [{ tag: { id: 'tag-1', name: 'Fixo', color: '#16a34a' } }],
                amount: 2500,
                paidAmount: 0,
                nextUnpaidDueDate: '2027-02-10T00:00:00.000Z',
                nextUnpaidAmount: 2500,
                status: 'PENDING',
                totalInstallments: 1,
                recurrence: rec,
                recurrenceOccurrenceIndex: 2,
                installments: [
                  {
                    id: 'inst-2',
                    installmentNumber: 1,
                    totalInstallments: 1,
                    amount: 2500,
                    paidAmount: 0,
                    dueDate: '2027-02-10T00:00:00.000Z',
                    status: 'PENDING',
                    isOverdue: false,
                  },
                ],
                createdAt: '2027-01-01T00:00:00.000Z',
              },
            ]),
      ];

      const syncPayload = firstList
        ? { recurrenceSync: { generatedCount: 2, updatedSeriesCount: 1 } }
        : {};
      firstList = false;

      await fulfillJson(route, {
        data: items,
        total: items.length,
        summary: {
          totalAmount: items.length * 2500,
          settledAmount: 2500,
          pendingAmount: cancelled ? 0 : 2500,
          overdueAmount: 0,
          overdueCount: 0,
        },
        ...syncPayload,
      });
    });

    await page.route('**/api/recurrences/rec-1/cancel', async route => {
      cancelled = true;
      await fulfillJson(route, {
        recurrence: { id: 'rec-1', status: 'CANCELLED' },
        removedFutureCount: 1,
      });
    });

    await page.goto('/payables');

    await expect(
      page.getByText(
        '2 novas contas recorrentes foram geradas automaticamente para o período.'
      )
    ).toBeVisible();

    await expect(page.getByText('Recorrente · Mensal')).toBeVisible();

    await page
      .getByRole('button', {
        name: 'Expandir contas recorrentes de Imobiliária Central',
      })
      .click();

    await expect(page.getByText('#1')).toBeVisible();
    await expect(page.getByText('#2')).toBeVisible();

    await page.getByRole('button', { name: 'Cancelar recorrência' }).click();

    await expect(
      page.getByText('Cancelar recorrência permanentemente?')
    ).toBeVisible();
    const confirmButton = page.getByTestId('confirm-dialog-confirm');
    await expect(confirmButton).toBeDisabled();

    await page.getByTestId('confirm-dialog-acknowledge').click();
    await expect(confirmButton).toBeEnabled();
    await confirmButton.click();

    await expect(
      page.getByText(
        'Recorrência cancelada permanentemente. 1 conta futura em aberto foi removida.'
      )
    ).toBeVisible();
  });

  test('permite inscrever e cancelar inscrição no Google Calendar em série recorrente', async ({
    page,
  }) => {
    await mockAuthAndRefs(page);

    let subscribed = false;

    await page.route('**/api/integrations/google-calendar/status', async route =>
      fulfillJson(route, {
        configured: true,
        connected: true,
        status: 'ACTIVE',
        googleEmail: 'financeiro@gmail.com',
        calendarName: 'PayTrack — Vencimentos',
        timeZone: 'America/Sao_Paulo',
        defaultReminderHour: '09:00',
        defaultOffsetsMinutes: [1440],
        defaultMethod: 'POPUP',
        autoEnableOnCreate: false,
        lastError: null,
      })
    );

    await page.route('**/api/payables*', async route => {
      const rec = {
        id: 'rec-cal-1',
        frequency: 'MONTHLY',
        endType: 'INDEFINITE',
        anchorDay: 10,
        startDueDate: '2027-01-10T00:00:00.000Z',
        status: 'ACTIVE',
        generatedCount: 1,
        lastGeneratedDueDate: '2027-02-10T00:00:00.000Z',
        nextOccurrenceDate: '2027-03-10T00:00:00.000Z',
        stats: {
          totalGeneratedCount: 1,
          paidCount: 0,
          pendingCount: 1,
          futurePendingCount: 1,
        },
        calendarSubscription: subscribed
          ? {
              id: 'sub-1',
              recurrenceId: 'rec-cal-1',
              reminderHour: '09:00',
              offsetsMinutes: [1440],
              method: 'POPUP',
              createdAt: '2027-01-01T00:00:00.000Z',
              updatedAt: '2027-01-01T00:00:00.000Z',
            }
          : null,
      };

      await fulfillJson(route, {
        data: [
          {
            id: 'pay-occ-cal-1',
            vendor: { id: 'vendor-1', name: 'Imobiliária Central' },
            category: null,
            tags: [],
            amount: 2500,
            paidAmount: 0,
            nextUnpaidDueDate: '2027-02-10T00:00:00.000Z',
            nextUnpaidAmount: 2500,
            status: 'PENDING',
            totalInstallments: 1,
            recurrence: rec,
            recurrenceOccurrenceIndex: 1,
            installments: [
              {
                id: 'inst-cal-1',
                installmentNumber: 1,
                totalInstallments: 1,
                amount: 2500,
                paidAmount: 0,
                dueDate: '2027-02-10T00:00:00.000Z',
                status: 'PENDING',
                isOverdue: false,
                calendarReminder: subscribed
                  ? {
                      id: 'rem-1',
                      syncStatus: 'SYNCED',
                      reminderHour: '09:00',
                      offsetsMinutes: [1440],
                      method: 'POPUP',
                      lastError: null,
                    }
                  : undefined,
              },
            ],
            createdAt: '2027-01-01T00:00:00.000Z',
          },
        ],
        total: 1,
        summary: {
          totalAmount: 2500,
          settledAmount: 0,
          pendingAmount: 2500,
          overdueAmount: 0,
          overdueCount: 0,
        },
      });
    });

    await page.route(
      '**/api/integrations/google-calendar/recurrences/rec-cal-1/subscription',
      async route => {
        if (route.request().method() === 'POST') {
          subscribed = true;
          await fulfillJson(route, {
            subscription: {
              id: 'sub-1',
              recurrenceId: 'rec-cal-1',
              reminderHour: '09:00',
              offsetsMinutes: [1440],
              method: 'POPUP',
              createdAt: '2027-01-01T00:00:00.000Z',
              updatedAt: '2027-01-01T00:00:00.000Z',
            },
            totalEligible: 1,
            synced: 1,
            failed: 0,
            skipped: 0,
            reauthRequired: false,
          });
          return;
        }
        subscribed = false;
        await fulfillJson(route, {
          unsubscribed: true,
          removedFutureReminders: 1,
        });
      }
    );

    await page.goto('/payables');

    await page
      .getByRole('button', {
        name: 'Expandir contas recorrentes de Imobiliária Central',
      })
      .click();

    await page
      .getByRole('button', { name: 'Ativar lembretes no Google Calendar' })
      .click();

    await expect(page.getByText('Lembretes da recorrência')).toBeVisible();
    await page.getByRole('button', { name: 'Ativar lembretes' }).click();

    await expect(
      page.getByText('Inscrição ativada com 1 lembrete no seu Google Calendar.')
    ).toBeVisible();
    await expect(page.getByText('Google Calendar').first()).toBeVisible();

    await page
      .getByRole('button', { name: 'Cancelar inscrição no Calendar' })
      .click();
    await expect(
      page.getByText('Cancelar inscrição no Google Calendar')
    ).toBeVisible();
    await page.getByTestId('confirm-dialog-confirm').click();

    await expect(
      page.getByText(
        'Inscrição no Google Calendar cancelada. 1 lembrete futuro em aberto removido.'
      )
    ).toBeVisible();
  });
});
