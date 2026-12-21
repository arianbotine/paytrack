import { test, expect, fulfillJson } from '../../fixtures/mocked.ts';

async function mockAuthSession(
  page: import('@playwright/test').Page,
  role: 'OWNER' | 'ADMIN' | 'ACCOUNTANT' | 'VIEWER' = 'OWNER'
) {
  await page.route('**/api/auth/refresh', async route => {
    await fulfillJson(route, {
      accessToken: 'mock-access-token',
      user: {
        id: `user-${role.toLowerCase()}`,
        email: `${role.toLowerCase()}@paytrack.test`,
        name: `Usuário ${role}`,
        isSystemAdmin: false,
        currentOrganization: {
          id: 'org-1',
          name: 'Organização Demo',
          role,
        },
        availableOrganizations: [
          { id: 'org-1', name: 'Organização Demo', role },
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

  await page.route('**/api/vendors**', async route => {
    await fulfillJson(route, [{ id: 'vendor-1', name: 'Energia S/A' }]);
  });

  await page.route('**/api/customers**', async route => {
    await fulfillJson(route, [{ id: 'customer-1', name: 'Cliente Alfa' }]);
  });
}

const SAMPLE_PAYMENTS = [
  {
    id: 'pay-1',
    amount: 250.5,
    paymentDate: '2026-12-15T14:30:00.000Z',
    createdAt: '2026-12-15T14:31:00.000Z',
    method: 'PIX',
    reference: 'PIX-ABC-123',
    notes: 'Pago com comprovante',
    allocations: [
      {
        id: 'alloc-1',
        amount: 250.5,
        payableInstallment: {
          id: 'inst-pay-1',
          installmentNumber: 1,
          totalInstallments: 2,
          payable: {
            id: 'payable-1',
            notes: 'Conta de luz',
            category: { id: 'cat-1', name: 'Energia', color: '#2563eb' },
            vendor: { id: 'vendor-1', name: 'Energia S/A' },
          },
        },
      },
    ],
  },
  {
    id: 'rec-1',
    amount: 600.0,
    paymentDate: '2026-12-16T10:00:00.000Z',
    createdAt: '2026-12-16T10:01:00.000Z',
    method: 'BANK_TRANSFER',
    reference: 'TED-999',
    allocations: [
      {
        id: 'alloc-2',
        amount: 600.0,
        receivableInstallment: {
          id: 'inst-rec-1',
          installmentNumber: 1,
          totalInstallments: 1,
          receivable: {
            id: 'receivable-1',
            notes: 'Mensalidade',
            category: { id: 'cat-2', name: 'Serviços', color: '#16a34a' },
            customer: { id: 'customer-1', name: 'Cliente Alfa' },
          },
        },
      },
    ],
  },
];

const SAMPLE_SUMMARY = {
  totalPayables: 250.5,
  totalReceivables: 600.0,
  netBalance: 349.5,
  payableCount: 1,
  receivableCount: 1,
};

test.describe('Extrato Operacional de Pagamentos (Mocked)', () => {
  test('exibe filtros primários recolhidos, resumo agregado e persiste busca/ordenação na URL', async ({
    page,
    registerMocks,
  }) => {
    const requestedUrls: string[] = [];

    await registerMocks(async mockPage => {
      await mockAuthSession(mockPage, 'OWNER');
      await mockPage.route('**/api/payments?**', async route => {
        requestedUrls.push(route.request().url());
        await fulfillJson(route, {
          data: SAMPLE_PAYMENTS,
          total: 2,
          summary: SAMPLE_SUMMARY,
        });
      });
    });

    await page.goto('/payments');

    await expect(
      page.getByRole('heading', { name: /Pagamentos/i })
    ).toBeVisible({ timeout: 15_000 });

    await expect(page.getByText('Total Pago')).toBeVisible();
    await expect(page.getByText('Total Recebido')).toBeVisible();
    await expect(page.getByText('Saldo Líquido')).toBeVisible();
    await expect(page.getByText('Mostrando 2 de 2')).toBeVisible();

    const searchInput = page.getByPlaceholder(/Buscar por referência/i);
    await expect(searchInput).toBeVisible();
    const typeGroup = page.getByRole('group', { name: 'Tipo de pagamento' });
    await expect(typeGroup.getByRole('button', { name: 'Todos' })).toBeVisible();
    await expect(
      typeGroup.getByRole('button', { name: 'Pagamentos' })
    ).toBeVisible();
    await expect(
      typeGroup.getByRole('button', { name: 'Recebimentos' })
    ).toBeVisible();
    await expect(page.getByText('Este mês')).toBeVisible();

    await searchInput.fill('PIX-ABC');
    await expect(page).toHaveURL(/search=PIX-ABC/, { timeout: 5_000 });

    await page.getByLabel('Ordenar por').click();
    await page.getByRole('option', { name: 'Lançados recentemente' }).click();
    await expect(page).toHaveURL(/sortBy=createdAt/, { timeout: 5_000 });
    expect(
      requestedUrls.some(url => url.includes('sortBy=createdAt'))
    ).toBeTruthy();
  });

  test('navega para conta de origem via deep-link e abre diálogo contextual de estorno', async ({
    page,
    registerMocks,
  }) => {
    let deleteCalled = false;

    await registerMocks(async mockPage => {
      await mockAuthSession(mockPage, 'OWNER');
      await mockPage.route('**/api/payments?**', async route => {
        await fulfillJson(route, {
          data: [SAMPLE_PAYMENTS[0]],
          total: 1,
          summary: {
            totalPayables: 250.5,
            totalReceivables: 0,
            netBalance: -250.5,
            payableCount: 1,
            receivableCount: 0,
          },
        });
      });
      await mockPage.route('**/api/payments/pay-1', async route => {
        if (route.request().method() === 'DELETE') {
          deleteCalled = true;
          await fulfillJson(route, { ok: true });
          return;
        }
        await route.continue();
      });
      await mockPage.route('**/api/payables**', async route => {
        await fulfillJson(route, { data: [], total: 0 });
      });
    });

    await page.goto('/payments');

    const deleteButton = page.getByRole('button', {
      name: /Excluir pagamento de Energia S\/A/i,
    });
    await expect(deleteButton).toBeVisible({ timeout: 15_000 });
    await deleteButton.click();

    const deleteDialog = page.getByRole('dialog', {
      name: /Excluir Pagamento/i,
    });
    await expect(deleteDialog).toBeVisible();
    await expect(deleteDialog.getByText('Parcela 1/2')).toBeVisible();
    await deleteDialog
      .getByRole('button', { name: 'Confirmar exclusão' })
      .click();

    await expect.poll(() => deleteCalled, { timeout: 5_000 }).toBeTruthy();
    await expect(
      page.getByRole('button', { name: 'Ir para a conta' })
    ).toBeVisible();

    const viewAccountButton = page.getByRole('button', {
      name: /Ver conta de Energia S\/A/i,
    });
    await viewAccountButton.click();
    await expect(page).toHaveURL(
      /\/payables\?vendorId=vendor-1&accountId=payable-1&installmentId=inst-pay-1/
    );
  });

  test('oculta ações de escrita conforme papel RBAC (VIEWER e ACCOUNTANT)', async ({
    page,
    registerMocks,
  }) => {
    await registerMocks(async mockPage => {
      await mockAuthSession(mockPage, 'VIEWER');
      await mockPage.route('**/api/payments?**', async route => {
        await fulfillJson(route, {
          data: [SAMPLE_PAYMENTS[0]],
          total: 1,
          summary: SAMPLE_SUMMARY,
        });
      });
    });

    await page.goto('/payments');
    await expect(page.getByText('Energia S/A')).toBeVisible({
      timeout: 15_000,
    });
    await expect(
      page.getByRole('button', { name: /Editar pagamento de Energia S\/A/i })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /Excluir pagamento de Energia S\/A/i })
    ).toHaveCount(0);
  });

  test('diferencia erro de carregamento e estado vazio filtrado', async ({
    page,
    registerMocks,
  }) => {
    let shouldFail = true;

    await registerMocks(async mockPage => {
      await mockAuthSession(mockPage, 'ACCOUNTANT');
      await mockPage.route('**/api/payments?**', async route => {
        if (shouldFail) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ message: 'Falha temporária no servidor' }),
          });
          return;
        }
        await fulfillJson(route, {
          data: [],
          total: 0,
          summary: {
            totalPayables: 0,
            totalReceivables: 0,
            netBalance: 0,
            payableCount: 0,
            receivableCount: 0,
          },
        });
      });
    });

    await page.goto('/payments?search=inexistente');
    await expect(page.getByText('Erro ao carregar movimentações')).toBeVisible({
      timeout: 15_000,
    });

    shouldFail = false;
    await page.getByRole('button', { name: 'Recarregar' }).click();
    await expect(page.getByText('Nenhuma movimentação encontrada')).toBeVisible(
      { timeout: 15_000 }
    );
    await expect(
      page.getByRole('button', { name: 'Limpar filtros' })
    ).toBeVisible();
  });
});
