import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { PrismaService } from '../../../src/infrastructure/database/prisma.service';
import {
  setupE2ETest,
  teardownE2ETest,
  createAuthenticatedUser,
} from '../../helpers';

describe('Customer Scheduling & Receivables Traceability (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let testSchema: string;
  let ownerToken: string;
  let adminToken: string;
  let orgBToken: string;
  let organizationId: string;
  let customerId: string;

  beforeAll(async () => {
    const context = await setupE2ETest();
    app = context.app;
    prisma = context.prisma;
    testSchema = context.testSchema;

    const ownerAuth = await createAuthenticatedUser(app, prisma, {
      role: 'OWNER',
    });
    ownerToken = ownerAuth.accessToken;
    organizationId = ownerAuth.organizationId;

    const adminPassword = 'testpassword123';
    const adminEmail = `admin_${Date.now()}@example.com`;
    const adminUser = await prisma.user.create({
      data: {
        email: adminEmail,
        password: await bcrypt.hash(adminPassword, 10),
        name: 'Recepcionista Admin',
        isActive: true,
      },
    });
    await prisma.userOrganization.create({
      data: {
        userId: adminUser.id,
        organizationId,
        role: 'ADMIN',
        isActive: true,
      },
    });
    const adminLoginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: adminEmail, password: adminPassword })
      .expect(200);
    adminToken = adminLoginRes.body.accessToken;

    const orgBAuth = await createAuthenticatedUser(app, prisma, {
      role: 'OWNER',
    });
    orgBToken = orgBAuth.accessToken;

    const customer = await prisma.customer.create({
      data: {
        organizationId,
        name: 'Maria Silva',
      },
    });
    customerId = customer.id;
  });

  afterAll(async () => {
    await teardownE2ETest({ app, prisma, testSchema });
  });

  it('bloqueia agendamentos quando schedulingEnabled = false e restringe ativação a OWNER', async () => {
    await request(app.getHttpServer())
      .get('/api/appointments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch('/api/organization')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ schedulingEnabled: true })
      .expect(403);

    const enabledRes = await request(app.getHttpServer())
      .patch('/api/organization')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ schedulingEnabled: true })
      .expect(200);

    expect(enabledRes.body.schedulingEnabled).toBe(true);

    await request(app.getHttpServer())
      .get('/api/appointments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
  });

  it('gerencia disponibilidade, bloqueios, conflitos 409, encaixes e vínculo 1:1 com Contas a Receber', async () => {
    await request(app.getHttpServer())
      .put('/api/appointments/availability-rules')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        defaultDurationMinutes: 60,
        timeZone: 'America/Sao_Paulo',
        rules: [
          { dayOfWeek: 2, startTime: '08:00', endTime: '12:00' },
          { dayOfWeek: 2, startTime: '14:00', endTime: '18:00' },
        ],
      })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/appointments/blocks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        startsAt: '2026-12-29T17:00:00.000Z',
        endsAt: '2026-12-29T18:00:00.000Z',
        reason: 'Reunião interna',
      })
      .expect(201);

    const availabilityRes = await request(app.getHttpServer())
      .get('/api/appointments/availability')
      .query({ date: '2026-12-29', durationMinutes: 60 })
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(availabilityRes.body.slots.length).toBeGreaterThan(0);

    const createdRes = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId,
        startsAt: '2026-12-29T11:00:00.000Z',
        endsAt: '2026-12-29T12:00:00.000Z',
        notes: 'Sessão inicial',
      })
      .expect(201);

    const appointmentId = createdRes.body.id;
    expect(createdRes.body.isOverbook).toBe(false);

    await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId,
        startsAt: '2026-12-29T11:30:00.000Z',
        endsAt: '2026-12-29T12:30:00.000Z',
        allowOutsideAvailability: true,
      })
      .expect(409);

    const outsideRes = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId,
        startsAt: '2026-12-29T15:30:00.000Z',
        endsAt: '2026-12-29T16:30:00.000Z',
      })
      .expect(422);

    expect(outsideRes.body.code).toBe('OUTSIDE_AVAILABILITY');

    const overbookRes = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId,
        startsAt: '2026-12-29T15:30:00.000Z',
        endsAt: '2026-12-29T16:30:00.000Z',
        allowOutsideAvailability: true,
      })
      .expect(201);

    expect(overbookRes.body.isOverbook).toBe(true);

    const receivableRes = await request(app.getHttpServer())
      .post('/api/receivables')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('idempotency-key', randomUUID())
      .send({
        customerId,
        appointmentId,
        amount: 250,
        installmentCount: 1,
        dueDates: ['2026-12-29'],
        notes: 'Atendimento em 29/12/2026 às 08:00',
      })
      .expect(201);

    expect(receivableRes.body.appointment?.id).toBe(appointmentId);

    await request(app.getHttpServer())
      .post('/api/receivables')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('idempotency-key', randomUUID())
      .send({
        customerId,
        appointmentId,
        amount: 250,
        installmentCount: 1,
        dueDates: ['2026-12-29'],
      })
      .expect(409);

    const cancelRes = await request(app.getHttpServer())
      .patch(`/api/appointments/${appointmentId}/status`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'CANCELLED', cancelReason: 'Cliente remarcou' })
      .expect(200);

    expect(cancelRes.body.status).toBe('CANCELLED');
    expect(cancelRes.body.receivable?.id).toBe(receivableRes.body.id);

    const stillExists = await request(app.getHttpServer())
      .get(`/api/receivables/${receivableRes.body.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(stillExists.body.id).toBe(receivableRes.body.id);

    await request(app.getHttpServer())
      .patch('/api/organization')
      .set('Authorization', `Bearer ${orgBToken}`)
      .send({ schedulingEnabled: true })
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/appointments/${appointmentId}`)
      .set('Authorization', `Bearer ${orgBToken}`)
      .expect(404);
  });
});
