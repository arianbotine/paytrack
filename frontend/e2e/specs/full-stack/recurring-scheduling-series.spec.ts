import { test, expect } from '../../fixtures/full-stack.ts';

function getNextMondayIso(weeksAhead = 1): string {
  const now = new Date();
  const day = now.getDay();
  const daysUntilMonday = ((8 - day) % 7) || 7;
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + daysUntilMonday + (weeksAhead - 1) * 7
  );
  const yyyy = target.getFullYear();
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const dd = String(target.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addDaysIso(dateIso: string, days: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

async function ensureWeekdayChips(
  dialog: ReturnType<Parameters<Parameters<typeof test>[1]>[0]['page']['getByRole']>,
  desiredLabels: string[]
) {
  const allDays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  for (const label of allDays) {
    const chip = dialog.getByRole('button', { name: label, exact: true });
    const classes = (await chip.getAttribute('class')) ?? '';
    const isFilled = classes.includes('MuiChip-filledPrimary');
    const shouldBeSelected = desiredLabels.includes(label);
    if (isFilled !== shouldBeSelected) {
      await chip.click();
    }
  }
}

test.describe('Séries Recorrentes na Agenda e Cobrança Desacoplada (Full-Stack)', () => {
  test.beforeEach(async ({ apiData }) => {
    await apiData.enableScheduling();
    await apiData.setAvailabilityRules(
      [1, 2, 3, 4, 5, 6].map(dayOfWeek => ({
        dayOfWeek,
        startTime: '08:00',
        endTime: '18:00',
      })),
      60
    );
  });

  test('cria série com pacote fechado (SINGLE_PACKAGE), valida rastreabilidade em Contas a Receber e bloqueia cobrança 1:1 duplicada', async ({
    page,
    apiData,
  }) => {
    const suffix = Date.now();
    const mondayIso = getNextMondayIso(1);
    const customer = await apiData.createCustomer({
      name: `Paciente Pacote ${suffix}`,
    });

    await page.goto(`/appointments?date=${mondayIso}`);
    await expect(
      page.getByRole('button', { name: /Novo agendamento/i })
    ).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: /Novo agendamento/i }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await expect(
      dialog.getByRole('button', { name: 'Atendimento único', exact: true })
    ).toHaveAttribute('aria-pressed', 'true');

    await dialog
      .getByRole('button', { name: /Série recorrente/i })
      .click();

    await dialog.getByRole('combobox', { name: /Cliente/i }).click();
    await page.getByRole('option', { name: customer.name }).click();

    await dialog.getByLabel('Data inicial').fill(mondayIso);
    await dialog.getByLabel('Início').fill('09:00');
    await dialog.getByLabel('Duração (min)').fill('50');

    await ensureWeekdayChips(dialog, ['Seg', 'Qua', 'Sex']);

    await dialog.getByLabel('Quantidade de sessões').fill('3');

    await dialog.getByLabel('Modo de cobrança').click();
    await page
      .getByRole('option', { name: /Pacote fechado/i })
      .click();

    await dialog.getByLabel(/Valor total do pacote/i).fill('1200');
    await dialog.getByLabel('Quantidade de parcelas').fill('2');

    await dialog
      .getByRole('button', { name: /Pré-visualizar datas da série/i })
      .click();
    await expect(
      dialog.getByText(/3 sessão\(ões\) pronta\(s\) para criação/i)
    ).toBeVisible({ timeout: 15_000 });

    const createResponsePromise = page.waitForResponse(
      res =>
        res.url().includes('/api/appointments/series') &&
        !res.url().includes('/preview') &&
        res.request().method() === 'POST'
    );

    await dialog
      .getByRole('button', { name: /Criar série \(3\)/i })
      .click();

    const createResponse = await createResponsePromise;
    expect(createResponse.status()).toBe(201);
    const createdBody = (await createResponse.json()) as {
      createdCount: number;
      appointments: Array<{ id: string }>;
    };
    expect(createdBody.createdCount).toBe(3);

    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(customer.name).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('Sessão 1/3')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Pacote da série \(3 sessões\)/i)).toBeVisible();
    await expect(page.getByText(/1\.200,00/)).toBeVisible();

    const duplicateAttempt = await apiData.postRaw('receivables', {
      customerId: customer.id,
      amount: 400,
      installmentCount: 1,
      dueDates: [mondayIso],
      appointmentId: createdBody.appointments[0].id,
    });
    expect(duplicateAttempt.status).toBe(409);

    await page.getByRole('button', { name: /Abrir conta do pacote/i }).click();
    await expect(page).toHaveURL(/\/receivables/, { timeout: 15_000 });
    await expect(page.getByText(customer.name).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('Série Agenda (3)').first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('cria série 3x/semana com cobrança periódica semanal e cancelamento futuro preserva financeiro', async ({
    page,
    apiData,
  }) => {
    const suffix = Date.now();
    const mondayIso = getNextMondayIso(2);
    const fridayIso = addDaysIso(mondayIso, 4);
    const customer = await apiData.createCustomer({
      name: `Paciente Fisio ${suffix}`,
    });

    await page.goto(`/appointments?date=${mondayIso}`);
    await page.getByRole('button', { name: /Novo agendamento/i }).click();

    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /Série recorrente/i }).click();

    await dialog.getByRole('combobox', { name: /Cliente/i }).click();
    await page.getByRole('option', { name: customer.name }).click();

    await dialog.getByLabel('Data inicial').fill(mondayIso);
    await dialog.getByLabel('Início').fill('11:00');
    await dialog.getByLabel('Duração (min)').fill('60');
    await ensureWeekdayChips(dialog, ['Seg', 'Qua', 'Sex']);
    await dialog.getByLabel('Quantidade de sessões').fill('3');

    await dialog.getByLabel('Modo de cobrança').click();
    await page.getByRole('option', { name: /Cobrança periódica/i }).click();

    await dialog.getByLabel(/Valor por cobrança/i).fill('300');
    await dialog.getByLabel('Primeiro vencimento').fill(fridayIso);

    await dialog
      .getByRole('button', { name: /Pré-visualizar datas da série/i })
      .click();
    await expect(
      dialog.getByText(/3 sessão\(ões\) pronta\(s\) para criação/i)
    ).toBeVisible({ timeout: 15_000 });

    await dialog.getByRole('button', { name: /Criar série \(3\)/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    await expect(page.getByText(/Cobrança periódica da série/i)).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/300,00/)).toBeVisible();

    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    const cancelDialog = page.getByRole('dialog', {
      name: /Cancelar agendamento/i,
    });
    await expect(cancelDialog).toBeVisible();
    await expect(
      cancelDialog.getByText(/não excluirá nem alterará/i)
    ).toBeVisible();

    await cancelDialog
      .getByLabel('Esta e as próximas sessões em aberto')
      .check();
    await cancelDialog
      .getByRole('button', { name: /Confirmar cancelamento/i })
      .click();

    await expect(cancelDialog).toBeHidden({ timeout: 15_000 });
    await expect(
      page.getByText(/3 sessões da série canceladas/i)
    ).toBeVisible({ timeout: 15_000 });

    await page
      .getByRole('button', { name: /Ver cobranças em Contas a Receber/i })
      .click();
    await expect(page).toHaveURL(/\/receivables/, { timeout: 15_000 });
    await expect(page.getByText(customer.name).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('Série Agenda (3)').first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('trata conflito com compensação, bloqueio como encaixe e estende a série', async ({
    page,
    apiData,
  }) => {
    const suffix = Date.now();
    const mondayIso = getNextMondayIso(3);
    const wednesdayIso = addDaysIso(mondayIso, 2);
    const fridayIso = addDaysIso(mondayIso, 4);

    const existingCustomer = await apiData.createCustomer({
      name: `Cliente Conflito ${suffix}`,
    });
    const seriesCustomer = await apiData.createCustomer({
      name: `Paciente Serie ${suffix}`,
    });

    await apiData.createAppointment({
      customerId: existingCustomer.id,
      startsAt: `${wednesdayIso}T17:00:00.000Z`,
      endsAt: `${wednesdayIso}T18:00:00.000Z`,
      notes: 'Ocupando quarta 14h',
    });

    await apiData.createSchedulingBlock({
      startsAt: `${fridayIso}T03:00:00.000Z`,
      endsAt: `${addDaysIso(fridayIso, 1)}T03:00:00.000Z`,
      allDay: true,
      reason: 'Feriado de teste',
    });

    await page.goto(`/appointments?date=${mondayIso}`);
    await page.getByRole('button', { name: /Novo agendamento/i }).click();

    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /Série recorrente/i }).click();

    await dialog.getByRole('combobox', { name: /Cliente/i }).click();
    await page.getByRole('option', { name: seriesCustomer.name }).click();

    await dialog.getByLabel('Data inicial').fill(mondayIso);
    await dialog.getByLabel('Início').fill('14:00');
    await dialog.getByLabel('Duração (min)').fill('60');
    await ensureWeekdayChips(dialog, ['Seg', 'Qua', 'Sex']);
    await dialog.getByLabel('Quantidade de sessões').fill('3');

    await dialog
      .getByRole('button', { name: /Pré-visualizar datas da série/i })
      .click();

    await expect(
      dialog.getByText(/1 data\(s\) com conflito de horário/i)
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      dialog.getByText(/1 data\(s\) sobre bloqueio ou fora do expediente/i)
    ).toBeVisible();

    await dialog
      .getByLabel(/Compensar adicionando datas equivalentes ao final/i)
      .check();
    await dialog
      .getByLabel(/Confirmar essas datas como encaixe/i)
      .check();

    await expect(
      dialog.getByText(/3 sessão\(ões\) pronta\(s\) para criação/i)
    ).toBeVisible({ timeout: 15_000 });

    await dialog.getByRole('button', { name: /Criar série \(3\)/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    await expect(page.getByText('Sessão 1/3')).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: /Estender série/i }).click();
    const extendDialog = page.getByRole('dialog', {
      name: /Estender série recorrente/i,
    });
    await expect(extendDialog).toBeVisible();

    await extendDialog
      .getByLabel(/Quantas novas sessões adicionar/i)
      .fill('2');
    await extendDialog
      .getByRole('button', { name: /Pré-visualizar novas datas/i })
      .click();
    await expect(
      extendDialog.getByText(/2 nova\(s\) sessão\(ões\) pronta\(s\)/i)
    ).toBeVisible({ timeout: 15_000 });

    await extendDialog
      .getByRole('button', { name: /Adicionar 2 sessão\(ões\)/i })
      .click();
    await expect(extendDialog).toBeHidden({ timeout: 15_000 });

    await expect(page.getByText('Sessão 1/5')).toBeVisible({ timeout: 15_000 });
  });
});
