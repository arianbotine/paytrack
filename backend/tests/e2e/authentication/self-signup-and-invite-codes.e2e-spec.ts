import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { AuthProvider } from '../../../src/infrastructure/database/prisma-client';
import { PrismaService } from '../../../src/infrastructure/database/prisma.service';
import { FederatedAuthService } from '../../../src/modules/auth/federated-auth.service';
import { setupE2ETest, teardownE2ETest } from '../../helpers';

describe('Self-Signup and Organization Invite Codes (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let testSchema: string;

  let org1Id: string;
  let org2Id: string;
  let inactiveOrgId: string;

  let owner1Token: string;
  let admin1Token: string;
  let owner2Token: string;
  let systemAdminToken: string;

  beforeAll(async () => {
    const context = await setupE2ETest();
    app = context.app;
    prisma = context.prisma;
    testSchema = context.testSchema;

    org1Id = randomUUID();
    org2Id = randomUUID();
    inactiveOrgId = randomUUID();

    await prisma.organization.createMany({
      data: [
        { id: org1Id, name: 'Org Alfa', isActive: true },
        { id: org2Id, name: 'Org Beta', isActive: true },
        { id: inactiveOrgId, name: 'Org Inativa', isActive: false },
      ],
    });

    const hashedPassword = await bcrypt.hash('password123', 10);

    const owner1Email = `owner1_${randomUUID()}@example.com`;
    const admin1Email = `admin1_${randomUUID()}@example.com`;
    const owner2Email = `owner2_${randomUUID()}@example.com`;
    const sysAdminEmail = `sysadmin_${randomUUID()}@example.com`;

    await prisma.user.create({
      data: {
        id: randomUUID(),
        email: owner1Email,
        name: 'Owner Alfa',
        password: hashedPassword,
        isActive: true,
        isSystemAdmin: false,
        organizations: {
          create: { organizationId: org1Id, role: 'OWNER', isActive: true },
        },
      },
    });

    await prisma.user.create({
      data: {
        id: randomUUID(),
        email: admin1Email,
        name: 'Admin Alfa',
        password: hashedPassword,
        isActive: true,
        isSystemAdmin: false,
        organizations: {
          create: { organizationId: org1Id, role: 'ADMIN', isActive: true },
        },
      },
    });

    await prisma.user.create({
      data: {
        id: randomUUID(),
        email: owner2Email,
        name: 'Owner Beta',
        password: hashedPassword,
        isActive: true,
        isSystemAdmin: false,
        organizations: {
          create: { organizationId: org2Id, role: 'OWNER', isActive: true },
        },
      },
    });

    await prisma.user.create({
      data: {
        id: randomUUID(),
        email: sysAdminEmail,
        name: 'System Admin',
        password: hashedPassword,
        isActive: true,
        isSystemAdmin: true,
      },
    });

    const login = async (email: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password: 'password123' })
        .expect(200);
      return res.body.accessToken as string;
    };

    owner1Token = await login(owner1Email);
    admin1Token = await login(admin1Email);
    owner2Token = await login(owner2Email);
    systemAdminToken = await login(sysAdminEmail);
  });

  afterAll(async () => {
    await teardownE2ETest({ app, prisma, testSchema });
  });

  it('registers a new user without organizations and rejects duplicate email', async () => {
    const uniqueEmail = `Novo_${randomUUID()}@Empresa.COM`;

    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: '  Maria Nova  ',
        email: `  ${uniqueEmail} `,
        password: 'password123',
      })
      .expect(201);

    expect(res.body.accessToken).toBeDefined();
    expect(res.headers['set-cookie']).toBeDefined();
    expect(res.body.user).toMatchObject({
      email: uniqueEmail.toLowerCase(),
      name: 'Maria Nova',
      isSystemAdmin: false,
      availableOrganizations: [],
    });
    expect(res.body.user.currentOrganization).toBeUndefined();

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Duplicada',
        email: uniqueEmail.toUpperCase(),
        password: 'password123',
      })
      .expect(409);
  });

  it('auto-provisions new user on Google login and blocks inactive users', async () => {
    const federatedAuthService = app.get(FederatedAuthService);
    const googleEmail = `google_${randomUUID()}@gmail.com`;

    const provisioned = await federatedAuthService.authenticate({
      provider: AuthProvider.GOOGLE,
      providerAccountId: `sub-${randomUUID()}`,
      email: googleEmail,
      emailVerified: true,
      name: 'Google User',
    });
    expect(provisioned.user.email).toBe(googleEmail);
    expect(provisioned.user.name).toBe('Google User');
    expect(provisioned.user.availableOrganizations).toEqual([]);

    const inactiveEmail = `inactive_${randomUUID()}@gmail.com`;
    await prisma.user.create({
      data: {
        id: randomUUID(),
        email: inactiveEmail,
        name: 'Inactive User',
        password: null,
        isActive: false,
        isSystemAdmin: false,
      },
    });

    await expect(
      federatedAuthService.authenticate({
        provider: AuthProvider.GOOGLE,
        providerAccountId: `sub-${randomUUID()}`,
        email: inactiveEmail,
        emailVerified: true,
        name: 'Inactive User',
      })
    ).rejects.toThrow('Usuário não encontrado ou inativo');
  });

  it('enforces OWNER-only access, expiration limits, and cross-tenant isolation on /users/invite-codes', async () => {
    await request(app.getHttpServer())
      .post('/api/users/invite-codes')
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({ role: 'VIEWER', expiresInMinutes: 60 })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/users/invite-codes')
      .set('Authorization', `Bearer ${owner1Token}`)
      .send({ role: 'VIEWER', expiresInMinutes: 1441 })
      .expect(400);

    const created = await request(app.getHttpServer())
      .post('/api/users/invite-codes')
      .set('Authorization', `Bearer ${owner1Token}`)
      .send({ role: 'ACCOUNTANT', expiresInMinutes: 120 })
      .expect(201);

    expect(created.body.code).toHaveLength(6);
    expect(created.body.status).toBe('ACTIVE');
    expect(created.body.organization.id).toBe(org1Id);

    const listRes = await request(app.getHttpServer())
      .get('/api/users/invite-codes')
      .set('Authorization', `Bearer ${owner1Token}`)
      .expect(200);
    expect(listRes.body.some((c: { id: string }) => c.id === created.body.id)).toBe(
      true
    );

    await request(app.getHttpServer())
      .delete(`/api/users/invite-codes/${created.body.id}`)
      .set('Authorization', `Bearer ${owner2Token}`)
      .expect(404);

    const revoked = await request(app.getHttpServer())
      .delete(`/api/users/invite-codes/${created.body.id}`)
      .set('Authorization', `Bearer ${owner1Token}`)
      .expect(200);
    expect(revoked.body.status).toBe('REVOKED');
  });

  it('allows SystemAdmin generation/filtering and rejects inactive organizations', async () => {
    await request(app.getHttpServer())
      .post('/api/admin/invite-codes')
      .set('Authorization', `Bearer ${systemAdminToken}`)
      .send({
        organizationId: inactiveOrgId,
        role: 'VIEWER',
        expiresInMinutes: 60,
      })
      .expect(400);

    const created = await request(app.getHttpServer())
      .post('/api/admin/invite-codes')
      .set('Authorization', `Bearer ${systemAdminToken}`)
      .send({
        organizationId: org2Id,
        role: 'OWNER',
        expiresInMinutes: 60,
      })
      .expect(201);

    expect(created.body.organization.id).toBe(org2Id);

    const filtered = await request(app.getHttpServer())
      .get('/api/admin/invite-codes')
      .query({ organizationId: org2Id })
      .set('Authorization', `Bearer ${systemAdminToken}`)
      .expect(200);

    expect(
      filtered.body.every(
        (c: { organization: { id: string } }) => c.organization.id === org2Id
      )
    ).toBe(true);
  });

  it('redeems invite code atomically, returns scoped session, and preserves code on 409 conflict', async () => {
    const signupRes = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Convidado Teste',
        email: `guest_${randomUUID()}@empresa.com`,
        password: 'password123',
      })
      .expect(201);

    const guestToken = signupRes.body.accessToken as string;

    const code1Res = await request(app.getHttpServer())
      .post('/api/users/invite-codes')
      .set('Authorization', `Bearer ${owner1Token}`)
      .send({ role: 'ACCOUNTANT', expiresInMinutes: 60 })
      .expect(201);

    const code1 = code1Res.body.code as string;
    const formattedCode1 = `${code1.slice(0, 3)}-${code1.slice(3)}`.toLowerCase();

    const redeemRes = await request(app.getHttpServer())
      .post('/api/auth/redeem-invite-code')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ code: ` ${formattedCode1} ` })
      .expect(200);

    expect(redeemRes.body.accessToken).toBeDefined();
    expect(redeemRes.headers['set-cookie']).toBeDefined();
    expect(redeemRes.body.user.currentOrganization).toEqual({
      id: org1Id,
      name: 'Org Alfa',
      role: 'ACCOUNTANT',
    });

    await request(app.getHttpServer())
      .post('/api/auth/redeem-invite-code')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ code: code1 })
      .expect(400);

    const code2Res = await request(app.getHttpServer())
      .post('/api/users/invite-codes')
      .set('Authorization', `Bearer ${owner1Token}`)
      .send({ role: 'VIEWER', expiresInMinutes: 60 })
      .expect(201);

    const code2 = code2Res.body.code as string;

    await request(app.getHttpServer())
      .post('/api/auth/redeem-invite-code')
      .set('Authorization', `Bearer ${redeemRes.body.accessToken}`)
      .send({ code: code2 })
      .expect(409);

    const checkCode2 = await prisma.organizationInviteCode.findUnique({
      where: { id: code2Res.body.id },
    });
    expect(checkCode2?.usedAt).toBeNull();
  });
});
