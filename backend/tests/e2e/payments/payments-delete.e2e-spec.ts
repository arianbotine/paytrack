import { INestApplication } from '@nestjs/common';
import { AccountStatus } from '../../../src/infrastructure/database/prisma-client';
import { randomUUID } from 'node:crypto';
import request = require('supertest');
import { PrismaService } from '../../../src/infrastructure/database/prisma.service';
import {
  setupE2ETest,
  teardownE2ETest,
  createAuthenticatedUser,
} from '../../helpers';
import {
  CustomerFactory,
  PayableFactory,
  ReceivableFactory,
  VendorFactory,
} from '../../factories';

describe('[Pagamentos] DELETE /api/payments/:id', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let testSchema: string;
  let accessToken: string;
  let organizationId: string;
  let otherAccessToken: string;
  let accountantAccessToken: string;

  beforeAll(async () => {
    ({ app, prisma, testSchema } = await setupE2ETest());

    const auth = await createAuthenticatedUser(app, prisma, { role: 'OWNER' });
    accessToken = auth.accessToken;
    organizationId = auth.organizationId;

    const otherAuth = await createAuthenticatedUser(app, prisma, {
      role: 'OWNER',
      organizationName: 'Other Delete Payments Org',
    });
    otherAccessToken = otherAuth.accessToken;

    const accountantAuth = await createAuthenticatedUser(app, prisma, {
      role: 'ACCOUNTANT',
      organizationName: 'Accountant Payments Org',
    });
    accountantAccessToken = accountantAuth.accessToken;
  });

  afterAll(async () => {
    await teardownE2ETest({ app, prisma, testSchema });
  });

  it('deve retornar 401 sem autenticação e 403 para role sem permissão de exclusão', async () => {
    await request(app.getHttpServer())
      .delete(`/api/payments/${randomUUID()}`)
      .expect(401);

    await request(app.getHttpServer())
      .delete(`/api/payments/${randomUUID()}`)
      .set('Authorization', `Bearer ${accountantAccessToken}`)
      .expect(403);
  });

  it('deve estornar pagamentos de conta a pagar recalculando paidAmount e status de PAID para PARTIAL e PENDING', async () => {
    const vendor = await new VendorFactory(prisma).create({ organizationId });
    const payable = await new PayableFactory(prisma).create({
      organizationId,
      vendorId: vendor.id,
      amount: 300,
    });
    const installmentId = payable.installments[0].id;

    const firstPayment = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('idempotency-key', randomUUID())
      .send({
        amount: 100,
        paymentDate: '2026-04-10T10:00:00.000Z',
        paymentMethod: 'PIX',
        allocations: [{ payableInstallmentId: installmentId, amount: 100 }],
      })
      .expect(201);

    const secondPayment = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('idempotency-key', randomUUID())
      .send({
        amount: 200,
        paymentDate: '2026-04-11T10:00:00.000Z',
        paymentMethod: 'PIX',
        allocations: [{ payableInstallmentId: installmentId, amount: 200 }],
      })
      .expect(201);

    const paidInstallment = await prisma.payableInstallment.findUnique({
      where: { id: installmentId },
    });
    expect(Number(paidInstallment?.paidAmount)).toBe(300);
    expect(paidInstallment?.status).toBe(AccountStatus.PAID);

    await request(app.getHttpServer())
      .delete(`/api/payments/${secondPayment.body.id}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const deletedSecond = await prisma.payment.findUnique({
      where: { id: secondPayment.body.id },
    });
    expect(deletedSecond).toBeNull();

    const partialInstallment = await prisma.payableInstallment.findUnique({
      where: { id: installmentId },
    });
    const partialPayable = await prisma.payable.findUnique({
      where: { id: payable.id },
    });
    expect(Number(partialInstallment?.paidAmount)).toBe(100);
    expect(partialInstallment?.status).toBe(AccountStatus.PARTIAL);
    expect(Number(partialPayable?.paidAmount)).toBe(100);
    expect(partialPayable?.status).toBe(AccountStatus.PARTIAL);

    await request(app.getHttpServer())
      .delete(`/api/payments/${firstPayment.body.id}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const pendingInstallment = await prisma.payableInstallment.findUnique({
      where: { id: installmentId },
    });
    const pendingPayable = await prisma.payable.findUnique({
      where: { id: payable.id },
    });
    expect(Number(pendingInstallment?.paidAmount)).toBe(0);
    expect(pendingInstallment?.status).toBe(AccountStatus.PENDING);
    expect(Number(pendingPayable?.paidAmount)).toBe(0);
    expect(pendingPayable?.status).toBe(AccountStatus.PENDING);
  });

  it('deve estornar recebimento de conta a receber recalculando receivedAmount e status para PENDING', async () => {
    const customer = await new CustomerFactory(prisma).create({
      organizationId,
    });
    const receivable = await new ReceivableFactory(prisma).create({
      organizationId,
      customerId: customer.id,
      amount: 500.75,
    });
    const installmentId = receivable.installments[0].id;

    const createdPayment = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('idempotency-key', randomUUID())
      .send({
        amount: 500.75,
        paymentDate: '2026-04-12T10:00:00.000Z',
        paymentMethod: 'BANK_TRANSFER',
        allocations: [
          { receivableInstallmentId: installmentId, amount: 500.75 },
        ],
      })
      .expect(201);

    const paidInstallment = await prisma.receivableInstallment.findUnique({
      where: { id: installmentId },
    });
    expect(Number(paidInstallment?.receivedAmount)).toBe(500.75);
    expect(paidInstallment?.status).toBe(AccountStatus.PAID);

    await request(app.getHttpServer())
      .delete(`/api/payments/${createdPayment.body.id}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const revertedInstallment = await prisma.receivableInstallment.findUnique({
      where: { id: installmentId },
    });
    const revertedReceivable = await prisma.receivable.findUnique({
      where: { id: receivable.id },
    });
    expect(Number(revertedInstallment?.receivedAmount)).toBe(0);
    expect(revertedInstallment?.status).toBe(AccountStatus.PENDING);
    expect(Number(revertedReceivable?.receivedAmount)).toBe(0);
    expect(revertedReceivable?.status).toBe(AccountStatus.PENDING);
  });

  it('deve retornar 404 para pagamento inexistente ou de outra organização preservando dados originais', async () => {
    const vendor = await new VendorFactory(prisma).create({ organizationId });
    const payable = await new PayableFactory(prisma).create({
      organizationId,
      vendorId: vendor.id,
      amount: 150,
    });
    const installmentId = payable.installments[0].id;

    const createdPayment = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('idempotency-key', randomUUID())
      .send({
        amount: 150,
        paymentDate: '2026-04-15T10:00:00.000Z',
        paymentMethod: 'CASH',
        allocations: [{ payableInstallmentId: installmentId, amount: 150 }],
      })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/api/payments/${randomUUID()}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/payments/${createdPayment.body.id}`)
      .set('Authorization', `Bearer ${otherAccessToken}`)
      .expect(404);

    const stillExists = await prisma.payment.findUnique({
      where: { id: createdPayment.body.id },
    });
    const installmentAfterCrossTenantAttempt =
      await prisma.payableInstallment.findUnique({
        where: { id: installmentId },
      });

    expect(stillExists).not.toBeNull();
    expect(Number(installmentAfterCrossTenantAttempt?.paidAmount)).toBe(150);
    expect(installmentAfterCrossTenantAttempt?.status).toBe(AccountStatus.PAID);
  });
});
