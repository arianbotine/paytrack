import { INestApplication } from '@nestjs/common';
import request = require('supertest');
import { PrismaService } from '../../../src/infrastructure/database/prisma.service';
import {
  setupE2ETest,
  teardownE2ETest,
  createAuthenticatedUser,
} from '../../helpers';

describe('[System Settings] /api/system-settings e /api/admin/system-settings', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let testSchema: string;
  let regularAccessToken: string;
  let systemAdminAccessToken: string;

  beforeAll(async () => {
    ({ app, prisma, testSchema } = await setupE2ETest());

    const regularUser = await createAuthenticatedUser(app, prisma, {
      role: 'OWNER',
      isSystemAdmin: false,
    });
    regularAccessToken = regularUser.accessToken;

    const systemAdmin = await createAuthenticatedUser(app, prisma, {
      role: 'OWNER',
      isSystemAdmin: true,
    });
    systemAdminAccessToken = systemAdmin.accessToken;
  });

  afterAll(async () => {
    await teardownE2ETest({ app, prisma, testSchema });
  });

  it('deve retornar 401 sem autenticação em todos os endpoints', async () => {
    await request(app.getHttpServer())
      .get('/api/system-settings/features')
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/admin/system-settings')
      .expect(401);

    await request(app.getHttpServer())
      .patch('/api/admin/system-settings')
      .send({})
      .expect(401);
  });

  it('deve permitir GET /api/system-settings/features para usuário comum retornando objeto vazio e garantindo singleton global', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/system-settings/features')
      .set('Authorization', `Bearer ${regularAccessToken}`)
      .expect(200);

    expect(response.body).toEqual({});

    const persisted = await prisma.systemSettings.findUnique({
      where: { id: 'global' },
    });
    expect(persisted).not.toBeNull();
    expect(persisted?.id).toBe('global');
  });

  it('deve bloquear usuário não system admin em GET e PATCH /api/admin/system-settings', async () => {
    await request(app.getHttpServer())
      .get('/api/admin/system-settings')
      .set('Authorization', `Bearer ${regularAccessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch('/api/admin/system-settings')
      .set('Authorization', `Bearer ${regularAccessToken}`)
      .send({})
      .expect(403);
  });

  it('deve rejeitar campos não suportados e campos legados no PATCH /api/admin/system-settings', async () => {
    await request(app.getHttpServer())
      .patch('/api/admin/system-settings')
      .set('Authorization', `Bearer ${systemAdminAccessToken}`)
      .send({ aiQueryChatEnabled: true })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/admin/system-settings')
      .set('Authorization', `Bearer ${systemAdminAccessToken}`)
      .send({ unexpectedField: 'invalid' })
      .expect(400);
  });

  it('deve permitir system admin consultar e atualizar configurações globais com payload vazio válido', async () => {
    const initialResponse = await request(app.getHttpServer())
      .get('/api/admin/system-settings')
      .set('Authorization', `Bearer ${systemAdminAccessToken}`)
      .expect(200);

    expect(initialResponse.body).toEqual({});

    const updatedResponse = await request(app.getHttpServer())
      .patch('/api/admin/system-settings')
      .set('Authorization', `Bearer ${systemAdminAccessToken}`)
      .send({})
      .expect(200);

    expect(updatedResponse.body).toEqual({});

    const featuresResponse = await request(app.getHttpServer())
      .get('/api/system-settings/features')
      .set('Authorization', `Bearer ${regularAccessToken}`)
      .expect(200);

    expect(featuresResponse.body).toEqual({});

    const persisted = await prisma.systemSettings.findUnique({
      where: { id: 'global' },
    });
    expect(persisted).not.toBeNull();
    expect(persisted?.id).toBe('global');
  });
});
