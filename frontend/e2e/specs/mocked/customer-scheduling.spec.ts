import {
  test,
  expect,
  seedMockAuthSession,
  fulfillJson,
} from '../../fixtures/mocked.ts';

function registerSchedulingMocks(options: {
  schedulingEnabled: boolean;
  onPatchOrganization?: (body: Record<string, unknown>) => void;
}) {
  let enabled = options.schedulingEnabled;
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const todayStr = `${yyyy}-${mm}-${dd}`;
  const startLocal = new Date(yyyy, now.getMonth(), now.getDate(), 10, 0, 0);
  const endLocal = new Date(yyyy, now.getMonth(), now.getDate(), 11, 0, 0);
  const startIso = startLocal.toISOString();
  const endIso = endLocal.toISOString();

  const appointment = {
    id: 'appt-1',
    organizationId: 'mock-org-id',
    customerId: 'cust-1',
    startsAt: startIso,
    endsAt: endIso,
    status: 'COMPLETED',
    notes: 'Sessão de acompanhamento',
    isOverbook: false,
    cancelledAt: null,
    cancelReason: null,
    createdAt: startIso,
    updatedAt: startIso,
    customer: {
      id: 'cust-1',
      name: 'Carlos Oliveira',
      phone: '(11) 98765-4321',
      email: 'carlos@exemplo.com',
    },
    receivable: null,
  };

  return async (page: Parameters<typeof seedMockAuthSession>[0]) => {
    await page.route('**/api/notifications**', route =>
      fulfillJson(route, { items: [], unreadCount: 0, settings: {} })
    );
    await page.route('**/api/integrations/google-calendar/status', route =>
      fulfillJson(route, { connected: false, status: 'DISCONNECTED' })
    );
    await page.route('**/api/organization', async route => {
      if (route.request().method() === 'PATCH') {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        options.onPatchOrganization?.(body);
        if (typeof body.schedulingEnabled === 'boolean') {
          enabled = body.schedulingEnabled;
        }
      }
      await fulfillJson(route, {
        id: 'mock-org-id',
        name: 'Clínica Equilíbrio',
        notificationLeadDays: 7,
        notificationPollingSeconds: 60,
        showOverdueNotifications: true,
        schedulingEnabled: enabled,
        schedulingDefaultDurationMinutes: 60,
        schedulingTimeZone: 'America/Sao_Paulo',
      });
    });
    await page.route('**/api/appointments**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/availability-rules')) {
        await fulfillJson(route, {
          rules: [
            { dayOfWeek: 0, startTime: '08:00', endTime: '18:00' },
            { dayOfWeek: 1, startTime: '08:00', endTime: '18:00' },
            { dayOfWeek: 2, startTime: '08:00', endTime: '18:00' },
            { dayOfWeek: 3, startTime: '08:00', endTime: '18:00' },
            { dayOfWeek: 4, startTime: '08:00', endTime: '18:00' },
            { dayOfWeek: 5, startTime: '08:00', endTime: '18:00' },
            { dayOfWeek: 6, startTime: '08:00', endTime: '18:00' },
          ],
          defaultDurationMinutes: 60,
          timeZone: 'America/Sao_Paulo',
        });
        return;
      }
      if (url.pathname.endsWith('/blocks')) {
        await fulfillJson(route, []);
        return;
      }
      if (url.pathname.endsWith('/availability')) {
        await fulfillJson(route, {
          date: todayStr,
          timeZone: 'America/Sao_Paulo',
          durationMinutes: 60,
          slots: [{ startsAt: startIso, endsAt: endIso }],
        });
        return;
      }
      await fulfillJson(route, [appointment]);
    });
    await page.route('**/api/customers**', route =>
      fulfillJson(route, [{ id: 'cust-1', name: 'Carlos Oliveira' }])
    );
    await page.route('**/api/categories**', route => fulfillJson(route, []));
    await page.route('**/api/tags**', route => fulfillJson(route, []));
    await page.route('**/api/receivables**', route =>
      fulfillJson(route, {
        data: [
          {
            id: 'rec-1',
            amount: 250,
            receivedAmount: 0,
            nextUnpaidDueDate: todayStr,
            nextUnpaidAmount: 250,
            status: 'PENDING',
            totalInstallments: 1,
            customer: { id: 'cust-1', name: 'Carlos Oliveira' },
            tags: [],
            installments: [
              {
                id: 'inst-1',
                installmentNumber: 1,
                totalInstallments: 1,
                amount: 250,
                receivedAmount: 0,
                dueDate: todayStr,
                status: 'PENDING',
              },
            ],
            appointmentId: 'appt-1',
            appointment: {
              id: 'appt-1',
              startsAt: startIso,
              endsAt: endIso,
              status: 'COMPLETED',
            },
            createdAt: startIso,
          },
        ],
        total: 1,
        summary: {
          totalAmount: 250,
          settledAmount: 0,
          pendingAmount: 250,
          overdueAmount: 0,
          overdueCount: 0,
        },
      })
    );
  };
}

test.describe('Customer Scheduling (Mocked)', () => {
  test('OWNER ativa o módulo em Configurações e ADMIN vê controle bloqueado', async ({
    page,
    registerMocks,
  }) => {
    let patchedPayload: Record<string, unknown> | null = null;
    await seedMockAuthSession(page, { role: 'OWNER' });
    await registerMocks(
      registerSchedulingMocks({
        schedulingEnabled: false,
        onPatchOrganization: body => {
          patchedPayload = body;
        },
      })
    );

    await page.goto('/organization-settings');
    const toggle = page.getByLabel('Ativar módulo de agendamentos');
    await expect(toggle).toBeVisible({ timeout: 15_000 });
    await expect(toggle).toBeEnabled();

    await toggle.click();
    await page.getByRole('button', { name: 'Salvar configurações' }).click();

    await expect.poll(() => patchedPayload?.schedulingEnabled).toBe(true);
    await expect(page.getByRole('button', { name: 'Agenda' })).toBeVisible();
  });

  test('ADMIN visualiza toggle desabilitada com aviso OWNER-only', async ({
    page,
    registerMocks,
  }) => {
    await seedMockAuthSession(page, { role: 'ADMIN' });
    await registerMocks(registerSchedulingMocks({ schedulingEnabled: false }));

    await page.goto('/organization-settings');
    const toggle = page.getByLabel('Ativar módulo de agendamentos');
    await expect(toggle).toBeVisible({ timeout: 15_000 });
    await expect(toggle).toBeDisabled();
    await expect(
      page.getByText(/Apenas o proprietário \(OWNER\)/i)
    ).toBeVisible();
  });

  test('desktop abre detalhe do agendamento, aciona Gerar conta a receber e exibe selo em Contas a Receber', async ({
    page,
    registerMocks,
  }) => {
    await seedMockAuthSession(page, { role: 'OWNER' });
    await registerMocks(registerSchedulingMocks({ schedulingEnabled: true }));

    await page.goto('/appointments');
    await expect(page.getByText('Carlos Oliveira').first()).toBeVisible({
      timeout: 15_000,
    });

    await page.getByText('Carlos Oliveira').first().click();
    await expect(
      page.getByRole('button', { name: 'Gerar conta a receber' })
    ).toBeVisible();
    await page.getByRole('button', { name: 'Gerar conta a receber' }).click();

    await expect(page.getByRole('dialog')).toBeVisible();

    await page.goto('/receivables');
    await expect(page.getByText('Agendamento').first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('fluxo completo de encaixe fora do expediente com duração personalizada e aviso de horário passado', async ({
    page,
    registerMocks,
  }) => {
    const createPayloads: Array<Record<string, unknown>> = [];
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const todayStr = `${yyyy}-${mm}-${dd}`;
    const appointmentsList: Array<Record<string, unknown>> = [];

    await seedMockAuthSession(page, { role: 'OWNER' });
    await registerMocks(async p => {
      await registerSchedulingMocks({ schedulingEnabled: true })(p);
      await p.route('**/api/appointments**', async route => {
        const url = new URL(route.request().url());
        if (
          url.pathname.endsWith('/availability-rules') ||
          url.pathname.endsWith('/blocks') ||
          url.pathname.endsWith('/availability')
        ) {
          await route.fallback();
          return;
        }
        if (route.request().method() === 'POST') {
          const body = route.request().postDataJSON() as Record<string, unknown>;
          createPayloads.push(body);

          if (!body.allowOutsideAvailability) {
            await route.fulfill({
              status: 422,
              contentType: 'application/json',
              body: JSON.stringify({
                code: 'OUTSIDE_AVAILABILITY',
                message:
                  'O horário selecionado está fora do expediente configurado. Confirme como encaixe para prosseguir.',
              }),
            });
            return;
          }

          const created = {
            id: 'appt-overbook-1',
            organizationId: 'mock-org-id',
            customerId: body.customerId,
            startsAt: body.startsAt,
            endsAt: body.endsAt,
            status: 'SCHEDULED',
            notes: body.notes ?? null,
            isOverbook: true,
            cancelledAt: null,
            cancelReason: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            customer: {
              id: 'cust-1',
              name: 'Carlos Oliveira',
              phone: '(11) 98765-4321',
              email: 'carlos@exemplo.com',
            },
            receivable: null,
          };
          appointmentsList.push(created);
          await fulfillJson(route, created, 201);
          return;
        }
        await fulfillJson(route, appointmentsList);
      });
    });

    await page.goto('/appointments');
    await expect(
      page.getByRole('button', { name: 'Novo agendamento' })
    ).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: 'Novo agendamento' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Cliente').click();
    await page.getByRole('option', { name: 'Carlos Oliveira' }).click();

    await dialog.getByLabel('Data').fill('2020-01-10');
    await expect(
      dialog.getByText('Horário anterior ao momento atual')
    ).toBeVisible();

    await dialog.getByLabel('Data').fill(todayStr);
    await dialog.getByLabel('Duração (min)').fill('50');
    await dialog.getByLabel('Início').fill('20:00');
    await expect(dialog.getByLabel('Término')).toHaveValue('20:50');

    await dialog.getByRole('button', { name: 'Agendar' }).click();

    await expect(
      dialog.getByText('Confirmação de encaixe necessária')
    ).toBeInViewport();
    const confirmCheckbox = dialog.getByLabel(
      'Confirmar como encaixe fora da disponibilidade'
    );
    await expect(confirmCheckbox).toBeVisible();
    await confirmCheckbox.check();

    const confirmButton = dialog.getByRole('button', {
      name: 'Confirmar encaixe',
    });
    await expect(confirmButton).toBeVisible();
    await confirmButton.click();

    await expect(dialog).toBeHidden();
    expect(createPayloads).toHaveLength(2);
    expect(createPayloads[0].allowOutsideAvailability).toBe(false);
    expect(createPayloads[1].allowOutsideAvailability).toBe(true);

    const diffMinutes = Math.round(
      (new Date(String(createPayloads[1].endsAt)).getTime() -
        new Date(String(createPayloads[1].startsAt)).getTime()) /
        60_000
    );
    expect(diffMinutes).toBe(50);

    await expect(page.getByText('Encaixe').first()).toBeVisible();
  });

  test('conflito com agendamento ativo (409) bloqueia sem oferecer encaixe e valida sincronização bidirecional de duração/término', async ({
    page,
    registerMocks,
  }) => {
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

    await seedMockAuthSession(page, { role: 'OWNER' });
    await registerMocks(async p => {
      await registerSchedulingMocks({ schedulingEnabled: true })(p);
      await p.route('**/api/appointments**', async route => {
        const url = new URL(route.request().url());
        if (
          url.pathname.endsWith('/availability-rules') ||
          url.pathname.endsWith('/blocks') ||
          url.pathname.endsWith('/availability')
        ) {
          await route.fallback();
          return;
        }
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({
              statusCode: 409,
              message:
                'Já existe um agendamento ativo neste horário (Beatriz Monteiro Lins)',
            }),
          });
          return;
        }
        await route.fallback();
      });
    });

    await page.goto('/appointments');
    await page.getByRole('button', { name: 'Novo agendamento' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByLabel('Cliente').click();
    await page.getByRole('option', { name: 'Carlos Oliveira' }).click();
    await dialog.getByLabel('Data').fill(tomorrowStr);

    await dialog.getByRole('button', { name: '1h30' }).click();
    await expect(dialog.getByLabel('Duração (min)')).toHaveValue('90');
    await dialog.getByLabel('Início').fill('09:00');
    await expect(dialog.getByLabel('Término')).toHaveValue('10:30');

    await dialog.getByLabel('Término').fill('09:50');
    await expect(dialog.getByLabel('Duração (min)')).toHaveValue('50');

    await dialog.getByLabel('Duração (min)').fill('3');
    await expect(
      dialog.getByText('A duração deve ficar entre 5 e 480 minutos')
    ).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Agendar' })).toBeDisabled();

    await dialog.getByRole('button', { name: '1h', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Agendar' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Agendar' }).click();

    await expect(
      dialog.getByText(
        'Já existe um agendamento ativo neste horário (Beatriz Monteiro Lins)'
      )
    ).toBeInViewport();
    await expect(
      dialog.getByText('Confirmação de encaixe necessária')
    ).toHaveCount(0);
    await expect(
      dialog.getByLabel('Confirmar como encaixe fora da disponibilidade')
    ).toHaveCount(0);
  });

  test('ciclo de vida no Drawer: Cancelar agrupado no bloco de status, regra temporal de Faltou e Remarcar em novo horário preservando histórico', async ({
    page,
    registerMocks,
  }) => {
    const now = new Date();
    const futureStart = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    const futureEnd = new Date(futureStart.getTime() + 60 * 60 * 1000);
    const pastStart = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const pastEnd = new Date(pastStart.getTime() + 60 * 60 * 1000);

    const stateAppointments: Array<Record<string, unknown>> = [
      {
        id: 'appt-future',
        organizationId: 'mock-org-id',
        customerId: 'cust-1',
        startsAt: futureStart.toISOString(),
        endsAt: futureEnd.toISOString(),
        status: 'SCHEDULED',
        notes: 'Sessão futura',
        isOverbook: false,
        cancelledAt: null,
        cancelReason: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        customer: {
          id: 'cust-1',
          name: 'Ana Paula',
          phone: '(11) 91111-1111',
          email: 'ana@exemplo.com',
        },
        receivable: null,
      },
      {
        id: 'appt-past',
        organizationId: 'mock-org-id',
        customerId: 'cust-2',
        startsAt: pastStart.toISOString(),
        endsAt: pastEnd.toISOString(),
        status: 'CONFIRMED',
        notes: 'Sessão já iniciada',
        isOverbook: false,
        cancelledAt: null,
        cancelReason: null,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        customer: {
          id: 'cust-2',
          name: 'Bruno Costa',
          phone: '(11) 92222-2222',
          email: 'bruno@exemplo.com',
        },
        receivable: null,
      },
    ];
    let reschedulePostCount = 0;

    await seedMockAuthSession(page, { role: 'OWNER' });
    await registerMocks(async p => {
      await registerSchedulingMocks({ schedulingEnabled: true })(p);
      await p.route('**/api/customers**', route =>
        fulfillJson(route, [
          { id: 'cust-1', name: 'Ana Paula' },
          { id: 'cust-2', name: 'Bruno Costa' },
        ])
      );
      await p.route('**/api/appointments**', async route => {
        const url = new URL(route.request().url());
        if (
          url.pathname.endsWith('/availability-rules') ||
          url.pathname.endsWith('/blocks') ||
          url.pathname.endsWith('/availability')
        ) {
          await route.fallback();
          return;
        }
        if (
          route.request().method() === 'PATCH' &&
          url.pathname.endsWith('/status')
        ) {
          const id = url.pathname.split('/').slice(-2, -1)[0];
          const body = route.request().postDataJSON() as {
            status: string;
            cancelReason?: string;
          };
          const target = stateAppointments.find(a => a.id === id);
          if (target) {
            target.status = body.status;
            target.cancelReason = body.cancelReason ?? null;
          }
          await fulfillJson(route, target);
          return;
        }
        if (route.request().method() === 'POST') {
          reschedulePostCount += 1;
          const body = route.request().postDataJSON() as Record<string, unknown>;
          const created = {
            id: `appt-new-${reschedulePostCount}`,
            organizationId: 'mock-org-id',
            customerId: body.customerId,
            startsAt: body.startsAt,
            endsAt: body.endsAt,
            status: 'SCHEDULED',
            notes: body.notes ?? null,
            isOverbook: false,
            cancelledAt: null,
            cancelReason: null,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
            customer: { id: 'cust-1', name: 'Ana Paula' },
            receivable: null,
          };
          stateAppointments.push(created);
          await fulfillJson(route, created, 201);
          return;
        }
        await fulfillJson(route, stateAppointments);
      });
    });

    await page.goto('/appointments');
    await page.getByRole('button', { name: 'Lista' }).click();
    await expect(page.getByText('Ana Paula')).toBeVisible({ timeout: 15_000 });

    await page.getByText('Ana Paula').click();
    await expect(page.getByText('Atualizar status')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirmar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Concluir' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancelar' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Faltou' })).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Editar / Remarcar' })
    ).toBeVisible();

    await page.getByRole('button', { name: 'Cancelar' }).click();
    const cancelDialog = page.getByRole('dialog');
    await expect(cancelDialog.getByText('Cancelar agendamento')).toBeVisible();
    await cancelDialog
      .getByLabel('Motivo do cancelamento (opcional)')
      .fill('Solicitado pelo cliente');
    await cancelDialog
      .getByRole('button', { name: 'Confirmar cancelamento' })
      .click();

    await expect(
      page.getByRole('button', { name: 'Remarcar em novo horário' })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Gerar conta a receber' })
    ).toBeVisible();

    await page.getByRole('button', { name: 'Remarcar em novo horário' }).click();
    const formDialog = page.getByRole('dialog');
    await expect(
      formDialog.getByText(/permanecerá preservado no histórico da agenda/i)
    ).toBeVisible();
    await formDialog.getByLabel('Início').fill('14:00');
    await formDialog
      .getByRole('button', { name: 'Criar novo agendamento' })
      .click();
    await expect(formDialog).toBeHidden();
    expect(reschedulePostCount).toBe(1);

    await page.getByLabel('Fechar detalhes').click();
    await page.getByText('Bruno Costa').click();
    await expect(page.getByRole('button', { name: 'Faltou' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Concluir' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancelar' })).toHaveCount(1);
  });

  test('VIEWER visualiza agenda e detalhes em modo somente leitura sem ações de gestão', async ({
    page,
    registerMocks,
  }) => {
    await seedMockAuthSession(page, { role: 'VIEWER' });
    await registerMocks(registerSchedulingMocks({ schedulingEnabled: true }));

    await page.goto('/appointments');
    await expect(page.getByText('Carlos Oliveira').first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      page.getByRole('button', { name: 'Novo agendamento' })
    ).toHaveCount(0);

    await page.getByText('Carlos Oliveira').first().click();
    await expect(page.getByText('Atualizar status')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Editar / Remarcar' })
    ).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Cancelar' })).toHaveCount(0);
  });

  test('mobile web (360x800) exibe visão de Dia, diálogo fullScreen com inputs >= 16px, sem overflow e permite clicar em bloqueio para encaixe', async ({
    page,
    registerMocks,
  }) => {
    const now = new Date();
    const blockStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      14,
      0,
      0
    );
    const blockEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      15,
      0,
      0
    );

    await page.setViewportSize({ width: 360, height: 800 });
    await seedMockAuthSession(page, { role: 'OWNER' });
    await registerMocks(async p => {
      await registerSchedulingMocks({ schedulingEnabled: true })(p);
      await p.route('**/api/appointments/blocks**', route =>
        fulfillJson(route, [
          {
            id: 'block-1',
            organizationId: 'mock-org-id',
            startsAt: blockStart.toISOString(),
            endsAt: blockEnd.toISOString(),
            allDay: false,
            reason: 'Reunião interna',
          },
        ])
      );
    });

    await page.goto('/appointments');
    await expect(page.getByRole('button', { name: 'Dia' })).toBeVisible({
      timeout: 15_000,
    });

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.getByText(/Bloqueio: Reunião interna/i).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Início')).toHaveValue('14:00');

    const inputFontSize = await dialog
      .locator('input')
      .first()
      .evaluate(el => Number.parseFloat(window.getComputedStyle(el).fontSize));
    expect(inputFontSize).toBeGreaterThanOrEqual(16);
  });
});
