import { test, expect, seedMockAuthSession } from '../../fixtures/mocked.ts';

type TicketRecord = {
  id: string;
  protocolNumber: number;
  protocolCode: string;
  type: 'BUG' | 'IMPROVEMENT' | 'FEEDBACK';
  status: 'OPEN' | 'WAITING_USER_REPLY' | 'WAITING_ADMIN_FINAL' | 'CLOSED';
  subject: string;
  relatedMenus: string[];
  decision: 'ACCEPTED' | 'REJECTED' | 'CANCELLED' | null;
  decisionReason: string | null;
  createdByUser: { id: string; name: string; email: string } | null;
  organization: { id: string; name: string } | null;
  respondedByAdmin: { id: string; name: string; email: string } | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  entries: Array<{
    id: string;
    stage:
      | 'OPENING'
      | 'ADMIN_RESPONSE'
      | 'USER_REPLY'
      | 'ADMIN_FINAL_RESPONSE'
      | 'USER_CANCELLATION';
    authorRole: 'USER' | 'ADMIN';
    author: { id: string; name: string; email: string } | null;
    content: string;
    createdAt: string;
  }>;
};

function createTicketsState() {
  const now = '2026-12-30T11:00:00.000Z';
  const tickets: TicketRecord[] = [];
  let seq = 1;

  const user = { id: 'user-1', name: 'Carla Gestora', email: 'carla@acme.com' };
  const admin = { id: 'admin-1', name: 'Diego Admin', email: 'admin@paytrack.com' };
  const org = { id: 'org-1', name: 'Empresa Alpha' };

  const handler = async (route: any) => {
    const request = route.request();
    const url = new URL(request.url());
    const pathname = url.pathname;
    const method = request.method();

    if (pathname === '/api/tickets/summary' && method === 'GET') {
      const waitingUserReplyCount = tickets.filter(
        t => t.status === 'WAITING_USER_REPLY'
      ).length;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          total: tickets.length,
          openCount: tickets.filter(t => t.status === 'OPEN').length,
          waitingUserReplyCount,
          waitingAdminFinalCount: tickets.filter(
            t => t.status === 'WAITING_ADMIN_FINAL'
          ).length,
          closedCount: tickets.filter(t => t.status === 'CLOSED').length,
        }),
      });
    }

    if (pathname === '/api/tickets' && method === 'GET') {
      const status = url.searchParams.get('status');
      const filtered = status
        ? tickets.filter(t => t.status === status)
        : tickets;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: filtered,
          total: filtered.length,
          page: 1,
          limit: 50,
          totalPages: 1,
        }),
      });
    }

    if (pathname === '/api/tickets' && method === 'POST') {
      const body = request.postDataJSON();
      const protocolNumber = seq++;
      const ticket: TicketRecord = {
        id: `ticket-${protocolNumber}`,
        protocolNumber,
        protocolCode: `TK-${String(protocolNumber).padStart(4, '0')}`,
        type: body.type,
        status: 'OPEN',
        subject: body.subject,
        relatedMenus: Array.isArray(body.relatedMenus) ? body.relatedMenus : [],
        decision: null,
        decisionReason: null,
        createdByUser: user,
        organization: org,
        respondedByAdmin: null,
        closedAt: null,
        createdAt: now,
        updatedAt: now,
        entries: [
          {
            id: `entry-${protocolNumber}-1`,
            stage: 'OPENING',
            authorRole: 'USER',
            author: user,
            content: body.description,
            createdAt: now,
          },
        ],
      };
      tickets.unshift(ticket);
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(ticket),
      });
    }

    const userDetailMatch = pathname.match(/^\/api\/tickets\/([^/]+)$/);
    if (userDetailMatch && method === 'GET') {
      const ticket = tickets.find(t => t.id === userDetailMatch[1]);
      if (!ticket) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ticket),
      });
    }

    const userReplyMatch = pathname.match(/^\/api\/tickets\/([^/]+)\/reply$/);
    if (userReplyMatch && method === 'POST') {
      const ticket = tickets.find(t => t.id === userReplyMatch[1]);
      if (!ticket) return route.fulfill({ status: 404, body: '{}' });
      const body = request.postDataJSON();
      ticket.status = 'WAITING_ADMIN_FINAL';
      ticket.entries.push({
        id: `entry-${ticket.protocolNumber}-3`,
        stage: 'USER_REPLY',
        authorRole: 'USER',
        author: user,
        content: body.content,
        createdAt: '2026-12-30T11:30:00.000Z',
      });
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(ticket),
      });
    }

    const userCloseMatch = pathname.match(/^\/api\/tickets\/([^/]+)\/close$/);
    if (userCloseMatch && method === 'POST') {
      const ticket = tickets.find(t => t.id === userCloseMatch[1]);
      if (!ticket) return route.fulfill({ status: 404, body: '{}' });
      if (ticket.status === 'CLOSED') {
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Este ticket já está encerrado.' }),
        });
      }
      const body = request.postDataJSON();
      ticket.status = 'CLOSED';
      ticket.decision = 'CANCELLED';
      ticket.decisionReason = 'CANCELLED_BY_USER';
      ticket.closedAt = '2026-12-30T11:20:00.000Z';
      ticket.entries.push({
        id: `entry-${ticket.protocolNumber}-close`,
        stage: 'USER_CANCELLATION',
        authorRole: 'USER',
        author: user,
        content: body.content,
        createdAt: '2026-12-30T11:20:00.000Z',
      });
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(ticket),
      });
    }

    if (pathname === '/api/admin/tickets/summary' && method === 'GET') {
      const openCount = tickets.filter(t => t.status === 'OPEN').length;
      const waitingAdminFinalCount = tickets.filter(
        t => t.status === 'WAITING_ADMIN_FINAL'
      ).length;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          pendingAdminCount: openCount + waitingAdminFinalCount,
          openCount,
          waitingAdminFinalCount,
          waitingUserCount: tickets.filter(
            t => t.status === 'WAITING_USER_REPLY'
          ).length,
          closedCount: tickets.filter(t => t.status === 'CLOSED').length,
        }),
      });
    }

    if (pathname === '/api/admin/tickets' && method === 'GET') {
      const queue = url.searchParams.get('queue') || 'PENDING_ADMIN';
      const decision = url.searchParams.get('decision');
      const filtered = tickets.filter(t => {
        if (decision && t.decision !== decision) return false;
        if (queue === 'PENDING_ADMIN') {
          return t.status === 'OPEN' || t.status === 'WAITING_ADMIN_FINAL';
        }
        if (queue === 'WAITING_USER') return t.status === 'WAITING_USER_REPLY';
        if (queue === 'CLOSED') return t.status === 'CLOSED';
        return true;
      });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: filtered,
          total: filtered.length,
          page: 1,
          limit: 50,
          totalPages: 1,
        }),
      });
    }

    const adminDetailMatch = pathname.match(/^\/api\/admin\/tickets\/([^/]+)$/);
    if (adminDetailMatch && method === 'GET') {
      const ticket = tickets.find(t => t.id === adminDetailMatch[1]);
      if (!ticket) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ticket),
      });
    }

    const adminRespondMatch = pathname.match(
      /^\/api\/admin\/tickets\/([^/]+)\/respond$/
    );
    if (adminRespondMatch && method === 'POST') {
      const ticket = tickets.find(t => t.id === adminRespondMatch[1]);
      if (!ticket) return route.fulfill({ status: 404, body: '{}' });
      const body = request.postDataJSON();
      ticket.respondedByAdmin = admin;
      ticket.entries.push({
        id: `entry-${ticket.protocolNumber}-2`,
        stage: 'ADMIN_RESPONSE',
        authorRole: 'ADMIN',
        author: admin,
        content: body.content,
        createdAt: '2026-12-30T11:15:00.000Z',
      });

      if (body.action === 'REQUEST_CLARIFICATION') {
        ticket.status = 'WAITING_USER_REPLY';
      } else {
        ticket.status = 'CLOSED';
        ticket.decision = body.action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED';
        ticket.decisionReason = body.decisionReason;
        ticket.closedAt = '2026-12-30T11:15:00.000Z';
      }

      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(ticket),
      });
    }

    const adminFinalMatch = pathname.match(
      /^\/api\/admin\/tickets\/([^/]+)\/final-response$/
    );
    if (adminFinalMatch && method === 'POST') {
      const ticket = tickets.find(t => t.id === adminFinalMatch[1]);
      if (!ticket) return route.fulfill({ status: 404, body: '{}' });
      const body = request.postDataJSON();
      ticket.status = 'CLOSED';
      ticket.decision = body.action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED';
      ticket.decisionReason = body.decisionReason;
      ticket.closedAt = '2026-12-30T12:00:00.000Z';
      ticket.entries.push({
        id: `entry-${ticket.protocolNumber}-4`,
        stage: 'ADMIN_FINAL_RESPONSE',
        authorRole: 'ADMIN',
        author: admin,
        content: body.content,
        createdAt: '2026-12-30T12:00:00.000Z',
      });
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(ticket),
      });
    }

    return route.fallback();
  };

  return { tickets, handler };
}

test.describe('Support Tickets (Mocked)', () => {
  test('executa protocolo completo de 4 etapas sem permitir chat fora do turno', async ({
    page,
    registerMocks,
  }) => {
    const state = createTicketsState();
    await seedMockAuthSession(page, { isSystemAdmin: true });
    await page.route('**/api/auth/refresh', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          accessToken: 'mock-access-token',
          user: {
            id: 'user-1',
            email: 'admin@paytrack.test',
            name: 'Admin Mock',
            isSystemAdmin: true,
            currentOrganization: {
              id: 'org-1',
              name: 'Empresa Alpha',
              role: 'OWNER',
            },
            availableOrganizations: [
              { id: 'org-1', name: 'Empresa Alpha', role: 'OWNER' },
            ],
          },
        }),
      });
    });
    await registerMocks(async p => {
      await p.route('**/api/tickets**', state.handler);
      await p.route('**/api/admin/tickets**', state.handler);
    });

    await page.goto('/tickets');
    await page.getByRole('button', { name: 'Novo Ticket' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Assunto').fill('Filtro de contas vazio');
    await dialog
      .getByLabel('Descrição')
      .fill('Ao aplicar o filtro mensal a tela não exibe registros.');
    await dialog.getByLabel('Menus / áreas relacionadas (opcional)').click();
    await page.getByRole('option', { name: 'Contas a Pagar' }).click();
    await page.getByRole('option', { name: 'Relatórios' }).click();
    await page.keyboard.press('Escape');
    await dialog.getByRole('button', { name: 'Abrir ticket' }).click();

    await expect(page).toHaveURL(/\/tickets\/ticket-1$/);
    await expect(page.getByText('TK-0001').first()).toBeVisible();
    await expect(page.getByText('Contas a Pagar').first()).toBeVisible();
    await expect(page.getByText('Relatórios').first()).toBeVisible();
    await expect(
      page.getByText(/não funciona como chat aberto/i)
    ).toBeVisible();
    await expect(page.getByLabel('Texto da réplica')).toHaveCount(0);

    await page.goto('/admin/tickets');
    await page.getByText('Filtro de contas vazio').click();
    await expect(page).toHaveURL(/\/admin\/tickets\/ticket-1$/);

    await page
      .getByLabel('Solicitação de esclarecimento')
      .fill('Qual período exato você selecionou?');
    await page
      .getByRole('button', { name: 'Enviar pedido de esclarecimento' })
      .click();
    await expect(page.getByText('Aguardando usuário').first()).toBeVisible();

    await page.goto('/tickets/ticket-1');
    await expect(page.getByText('3. Sua réplica')).toBeVisible();
    await page
      .getByLabel('Texto da réplica')
      .fill('Selecionei de 01/12/2026 até 31/12/2026.');
    await page.getByRole('button', { name: 'Enviar réplica' }).click();
    await expect(page.getByText('Sua réplica foi registrada')).toBeVisible();

    await page.goto('/admin/tickets/ticket-1');
    await page.getByRole('button', { name: 'Acatar e encerrar', exact: true }).click();
    await page.getByLabel('Motivo da decisão').click();
    await page.getByRole('option', { name: 'Bug confirmado para correção' }).click();
    await page
      .getByLabel('Justificativa da decisão')
      .fill('Reproduzimos o problema e encaminhamos para correção.');
    await page.getByRole('button', { name: 'Acatar e encerrar ticket' }).click();

    await expect(page.getByText('Ticket encerrado — Acatado')).toBeVisible();
    await expect(
      page.getByText('Bug confirmado para correção')
    ).toBeVisible();
    await expect(page.getByLabel('Justificativa da decisão')).toHaveCount(0);
  });

  test('valida ergonomia mobile web (Drawer Mais, fullScreen, inputs >= 16px e sem overflow)', async ({
    page,
    registerMocks,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const state = createTicketsState();
    await seedMockAuthSession(page, { isSystemAdmin: false });
    await registerMocks(async p => {
      await p.route('**/api/tickets**', state.handler);
    });

    await page.goto('/dashboard');

    const bottomNav = page.getByRole('navigation', {
      name: 'Navegação principal mobile',
    });
    await expect(bottomNav).toBeVisible({ timeout: 15_000 });
    await bottomNav.getByRole('button', { name: 'Mais' }).click();
    await page.getByRole('button', { name: 'Meus Tickets' }).click();

    await expect(page).toHaveURL(/\/tickets$/);
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);

    await page.getByRole('button', { name: 'Novo Ticket' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    const inputFontSize = await dialog
      .locator('input')
      .first()
      .evaluate(el => Number.parseFloat(window.getComputedStyle(el).fontSize));
    expect(inputFontSize).toBeGreaterThanOrEqual(16);

    await page.setViewportSize({ width: 360, height: 800 });
    const overflow360 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow360).toBe(false);
  });

  test('permite autor encerrar ticket próprio com sugestão rápida e filtra Cancelados no admin', async ({
    page,
    registerMocks,
  }) => {
    const state = createTicketsState();
    await seedMockAuthSession(page, { isSystemAdmin: true });
    await page.route('**/api/auth/refresh', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          accessToken: 'mock-access-token',
          user: {
            id: 'user-1',
            email: 'admin@paytrack.test',
            name: 'Admin Mock',
            isSystemAdmin: true,
            currentOrganization: {
              id: 'org-1',
              name: 'Empresa Alpha',
              role: 'OWNER',
            },
            availableOrganizations: [
              { id: 'org-1', name: 'Empresa Alpha', role: 'OWNER' },
            ],
          },
        }),
      });
    });
    await registerMocks(async p => {
      await p.route('**/api/tickets**', state.handler);
      await p.route('**/api/admin/tickets**', state.handler);
    });

    await page.goto('/tickets');
    await page.getByRole('button', { name: 'Novo Ticket' }).click();
    const createDialog = page.getByRole('dialog');
    await createDialog.getByLabel('Assunto').fill('Dúvida sobre baixa parcial');
    await createDialog
      .getByLabel('Descrição')
      .fill('Achei que fosse erro, mas vou verificar.');
    await createDialog.getByRole('button', { name: 'Abrir ticket' }).click();

    await expect(page).toHaveURL(/\/tickets\/ticket-1$/);
    await page.getByRole('button', { name: 'Encerrar ticket' }).click();

    const closeDialog = page.getByRole('dialog');
    await expect(closeDialog).toBeVisible();
    await expect(
      closeDialog.getByText(/não poderá ser reaberto/i)
    ).toBeVisible();
    await closeDialog.getByRole('button', { name: 'Já entendi como funciona' }).click();
    await expect(closeDialog.getByLabel('Justificativa')).toHaveValue(
      'Já entendi como funciona'
    );
    await closeDialog.getByRole('button', { name: 'Encerrar ticket' }).click();

    await expect(
      page.getByText('Ticket encerrado — Cancelado pelo autor')
    ).toBeVisible();
    await expect(page.getByText('Encerrado pelo autor').first()).toBeVisible();
    await expect(page.getByText('Já entendi como funciona').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Encerrar ticket' })).toHaveCount(0);

    await page.goto('/admin/tickets');
    await expect(page.getByText('Dúvida sobre baixa parcial')).toHaveCount(0);
    await page.getByRole('tab', { name: /Encerrados/i }).click();
    await page.getByRole('button', { name: 'Cancelados' }).click();
    await expect(page.getByText('Dúvida sobre baixa parcial')).toBeVisible();
    await expect(page.getByText('Cancelado pelo autor').first()).toBeVisible();
  });
});
