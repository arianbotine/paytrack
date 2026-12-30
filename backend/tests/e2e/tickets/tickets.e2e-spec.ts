import { INestApplication } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { PrismaService } from '../../../src/infrastructure/database/prisma.service';
import {
  setupE2ETest,
  teardownE2ETest,
  createAuthenticatedUser,
} from '../../helpers';

describe('[Tickets] /api/tickets e /api/admin/tickets', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let testSchema: string;
  let userAToken: string;
  let userBToken: string;
  let orgAId: string;
  let adminToken: string;

  beforeAll(async () => {
    ({ app, prisma, testSchema } = await setupE2ETest());

    const userA = await createAuthenticatedUser(app, prisma, {
      role: 'OWNER',
      isSystemAdmin: false,
    });
    userAToken = userA.accessToken;
    orgAId = userA.organizationId;

    const userBEmail = `userb_${randomUUID()}@example.com`;
    const userBPassword = 'testpassword123';
    await prisma.user.create({
      data: {
        id: randomUUID(),
        email: userBEmail,
        name: 'User B',
        password: await bcrypt.hash(userBPassword, 10),
        isActive: true,
        isSystemAdmin: false,
        organizations: {
          create: {
            organizationId: orgAId,
            role: 'ACCOUNTANT',
            isActive: true,
          },
        },
      },
    });
    const loginB = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: userBEmail, password: userBPassword })
      .expect(200);
    userBToken = loginB.body.accessToken;

    const systemAdmin = await createAuthenticatedUser(app, prisma, {
      role: 'OWNER',
      isSystemAdmin: true,
    });
    adminToken = systemAdmin.accessToken;
  });

  afterAll(async () => {
    await teardownE2ETest({ app, prisma, testSchema });
  });

  it('deve exigir autenticação em rotas de usuário e admin', async () => {
    await request(app.getHttpServer()).get('/api/tickets').expect(401);
    await request(app.getHttpServer()).get('/api/admin/tickets').expect(401);
  });

  it('deve bloquear usuário comum nas rotas /api/admin/tickets', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/tickets')
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/admin/tickets/summary')
      .set('Authorization', `Bearer ${userAToken}`)
      .expect(403);
  });

  it('deve isolar tickets por autor mesmo dentro da mesma organização', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/tickets')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        type: 'BUG',
        subject: 'Filtro com erro',
        description: 'Ao filtrar contas, a lista fica vazia.',
        relatedMenus: ['payables', 'reports'],
      })
      .expect(201);

    expect(created.body.protocolCode).toMatch(/^TK-\d{4,}$/);
    expect(created.body.status).toBe('OPEN');
    expect(created.body.organization?.id).toBe(orgAId);
    expect(created.body.relatedMenus).toEqual(['payables', 'reports']);

    const listB = await request(app.getHttpServer())
      .get('/api/tickets')
      .set('Authorization', `Bearer ${userBToken}`)
      .expect(200);
    expect(listB.body.items).toEqual([]);

    await request(app.getHttpServer())
      .get(`/api/tickets/${created.body.id}`)
      .set('Authorization', `Bearer ${userBToken}`)
      .expect(403);
  });

  it('deve executar fluxo completo de 4 etapas (abertura -> esclarecimento -> réplica -> tréplica)', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/tickets')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        type: 'IMPROVEMENT',
        subject: 'Atalho no dashboard',
        description: 'Gostaria de um atalho para contas vencidas.',
      })
      .expect(201);

    const ticketId = created.body.id;

    await request(app.getHttpServer())
      .post(`/api/tickets/${ticketId}/reply`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ content: 'Réplica antecipada' })
      .expect(409);

    const clarify = await request(app.getHttpServer())
      .post(`/api/admin/tickets/${ticketId}/respond`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        action: 'REQUEST_CLARIFICATION',
        content: 'Esse atalho seria no card mensal ou na barra superior?',
      })
      .expect(201);

    expect(clarify.body.status).toBe('WAITING_USER_REPLY');
    expect(clarify.body.decision).toBeNull();

    const replied = await request(app.getHttpServer())
      .post(`/api/tickets/${ticketId}/reply`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ content: 'No card mensal facilita mais a conferência.' })
      .expect(201);

    expect(replied.body.status).toBe('WAITING_ADMIN_FINAL');

    await request(app.getHttpServer())
      .post(`/api/tickets/${ticketId}/reply`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ content: 'Segunda réplica não permitida' })
      .expect(409);

    const closed = await request(app.getHttpServer())
      .post(`/api/admin/tickets/${ticketId}/final-response`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        action: 'REJECT',
        decisionReason: 'NOT_FEASIBLE_NOW',
        content: 'Boa sugestão, mas não será priorizada neste ciclo.',
      })
      .expect(201);

    expect(closed.body.status).toBe('CLOSED');
    expect(closed.body.decision).toBe('REJECTED');
    expect(closed.body.decisionReason).toBe('NOT_FEASIBLE_NOW');
    expect(closed.body.entries).toHaveLength(4);

    await request(app.getHttpServer())
      .post(`/api/admin/tickets/${ticketId}/final-response`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        action: 'ACCEPT',
        decisionReason: 'IMPROVEMENT_PLANNED',
        content: 'Tentativa após encerramento',
      })
      .expect(409);
  });

  it('deve encerrar imediatamente em 2 etapas quando admin decide na 1ª resposta', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/tickets')
      .set('Authorization', `Bearer ${userAToken}`)
      .send({
        type: 'FEEDBACK',
        subject: 'Fluxo de baixa muito claro',
        description: 'A tela de pagamentos facilitou o fechamento mensal.',
      })
      .expect(201);

    const ticketId = created.body.id;

    await request(app.getHttpServer())
      .post(`/api/admin/tickets/${ticketId}/respond`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        action: 'ACCEPT',
        decisionReason: 'OUT_OF_SCOPE',
        content: 'Motivo incompatível',
      })
      .expect(400);

    const decided = await request(app.getHttpServer())
      .post(`/api/admin/tickets/${ticketId}/respond`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        action: 'ACCEPT',
        decisionReason: 'FEEDBACK_RECORDED',
        content: 'Obrigado pelo retorno! Feedback registrado.',
      })
      .expect(201);

    expect(decided.body.status).toBe('CLOSED');
    expect(decided.body.decision).toBe('ACCEPTED');
    expect(decided.body.entries).toHaveLength(2);
  });
});
