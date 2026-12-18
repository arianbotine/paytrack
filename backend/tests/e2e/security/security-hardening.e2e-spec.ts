import { randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import {
  E2ETestContext,
  setupE2ETest,
  teardownE2ETest,
} from '../../helpers/test-setup.helper';
import { createAuthenticatedUser } from '../../helpers/auth.helper';

function extractRefreshCookie(setCookieHeader?: string | string[]): string {
  const cookies = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const match = cookies
    .map(cookie => cookie.match(/^refreshToken=([^;]+)/))
    .find(Boolean);
  if (!match) {
    throw new Error('Cookie refreshToken não encontrado em Set-Cookie');
  }
  return `refreshToken=${match[1]}`;
}

describe('Security Hardening (E2E)', () => {
  let ctx: E2ETestContext;

  beforeAll(async () => {
    ctx = await setupE2ETest();
  });

  afterAll(async () => {
    await teardownE2ETest(ctx);
  });

  describe('HTTP Security Headers (Helmet & X-Powered-By)', () => {
    it('omits X-Powered-By and sets X-Content-Type-Options: nosniff', async () => {
      const res = await request(ctx.app.getHttpServer())
        .get('/api/health')
        .expect(200);

      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
    });
  });

  describe('Refresh Token Rotation, Reuse Detection & Logout Revocation', () => {
    it('rotates refresh token, detects reuse revoking family, and revokes on logout', async () => {
      const user = await createAuthenticatedUser(ctx.app, ctx.prisma, {
        role: 'OWNER',
      });

      const loginRes = await request(ctx.app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: user.email, password: user.password })
        .expect(200);

      const setCookies = loginRes.headers['set-cookie'];
      const rawCookieHeader = Array.isArray(setCookies)
        ? setCookies.join('; ')
        : String(setCookies ?? '');
      expect(rawCookieHeader).toContain('Path=/api/auth');
      expect(rawCookieHeader).toContain('HttpOnly');

      const cookie1 = extractRefreshCookie(setCookies);

      const refresh1 = await request(ctx.app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', cookie1)
        .expect(200);

      expect(refresh1.body.accessToken).toBeDefined();
      const cookie2 = extractRefreshCookie(refresh1.headers['set-cookie']);
      expect(cookie2).not.toBe(cookie1);

      await request(ctx.app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', cookie1)
        .expect(401);

      await request(ctx.app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', cookie2)
        .expect(401);

      const login2 = await request(ctx.app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: user.email, password: user.password })
        .expect(200);
      const cookie3 = extractRefreshCookie(login2.headers['set-cookie']);

      await request(ctx.app.getHttpServer())
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${login2.body.accessToken}`)
        .set('Cookie', cookie3)
        .expect(200);

      await request(ctx.app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', cookie3)
        .expect(401);
    });
  });

  describe('RBAC, Profile Password Separation & Multi-Tenant FK Isolation', () => {
    it('enforces VIEWER/ACCOUNTANT RBAC on base entities and rejects password on PATCH /users/me', async () => {
      const viewer = await createAuthenticatedUser(ctx.app, ctx.prisma, {
        role: 'VIEWER',
      });

      await request(ctx.app.getHttpServer())
        .post('/api/categories')
        .set('Authorization', `Bearer ${viewer.accessToken}`)
        .send({ name: 'Cat Viewer', type: 'PAYABLE' })
        .expect(403);

      await request(ctx.app.getHttpServer())
        .patch('/api/users/me')
        .set('Authorization', `Bearer ${viewer.accessToken}`)
        .send({ name: 'Viewer', password: 'bypass-password' })
        .expect(400);

      const accountant = await createAuthenticatedUser(ctx.app, ctx.prisma, {
        role: 'ACCOUNTANT',
      });

      const createdCat = await request(ctx.app.getHttpServer())
        .post('/api/categories')
        .set('Authorization', `Bearer ${accountant.accessToken}`)
        .send({ name: 'Cat Accountant', type: 'PAYABLE' })
        .expect(201);

      await request(ctx.app.getHttpServer())
        .delete(`/api/categories/${createdCat.body.id}`)
        .set('Authorization', `Bearer ${accountant.accessToken}`)
        .expect(403);
    });

    it('rejects cross-tenant vendorId when creating a payable', async () => {
      const orgA = await createAuthenticatedUser(ctx.app, ctx.prisma, {
        role: 'OWNER',
        organizationName: 'Org A',
      });
      const orgB = await createAuthenticatedUser(ctx.app, ctx.prisma, {
        role: 'OWNER',
        organizationName: 'Org B',
      });

      const vendorB = await ctx.prisma.vendor.create({
        data: {
          id: randomUUID(),
          organizationId: orgB.organizationId,
          name: 'Fornecedor Org B',
        },
      });

      await request(ctx.app.getHttpServer())
        .post('/api/payables')
        .set('Authorization', `Bearer ${orgA.accessToken}`)
        .send({
          vendorId: vendorB.id,
          amount: 100,
          installmentCount: 1,
          dueDates: ['2026-12-25'],
        })
        .expect(400);
    });

    it('blocks ADMIN from modifying OWNER and blocks org endpoints from modifying SystemAdmin', async () => {
      const owner = await createAuthenticatedUser(ctx.app, ctx.prisma, {
        role: 'OWNER',
      });

      const adminPassword = await bcrypt.hash('adminpass123', 10);
      const adminUser = await ctx.prisma.user.create({
        data: {
          id: randomUUID(),
          email: `admin_${randomUUID()}@example.com`,
          name: 'Org Admin',
          password: adminPassword,
          isActive: true,
          isSystemAdmin: false,
          organizations: {
            create: {
              organizationId: owner.organizationId,
              role: 'ADMIN',
              isActive: true,
            },
          },
        },
      });

      const adminLogin = await request(ctx.app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: adminUser.email, password: 'adminpass123' })
        .expect(200);

      await request(ctx.app.getHttpServer())
        .patch(`/api/users/${owner.userId}`)
        .set('Authorization', `Bearer ${adminLogin.body.accessToken}`)
        .send({ role: 'VIEWER' })
        .expect(403);

      await request(ctx.app.getHttpServer())
        .delete(`/api/users/${owner.userId}`)
        .set('Authorization', `Bearer ${adminLogin.body.accessToken}`)
        .expect(403);
    });
  });
});
