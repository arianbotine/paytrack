import { INestApplication } from '@nestjs/common';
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

describe('[Pagamentos] GET /api/payments/:id', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let testSchema: string;
  let accessToken: string;
  let organizationId: string;
  let otherAccessToken: string;

  beforeAll(async () => {
    ({ app, prisma, testSchema } = await setupE2ETest());

    const auth = await createAuthenticatedUser(app, prisma);
    accessToken = auth.accessToken;
    organizationId = auth.organizationId;

    const otherAuth = await createAuthenticatedUser(app, prisma, {
      organizationName: 'Other Payments Org',
    });
    otherAccessToken = otherAuth.accessToken;
  });

  afterAll(async () => {
    await teardownE2ETest({ app, prisma, testSchema });
  });

  it('deve retornar 401 quando não autenticado', async () => {
    await request(app.getHttpServer())
      .get(`/api/payments/${randomUUID()}`)
      .expect(401);
  });

  it('deve retornar detalhes do pagamento com alocações de conta a pagar e a receber', async () => {
    const vendor = await new VendorFactory(prisma).create({
      organizationId,
      name: 'Fornecedor Energia SA',
    });
    const payable = await new PayableFactory(prisma).create({
      organizationId,
      vendorId: vendor.id,
      amount: 450.5,
    });
    const payableInstallment = payable.installments[0];

    const customer = await new CustomerFactory(prisma).create({
      organizationId,
      name: 'Cliente Alpha Ltda',
    });
    const receivable = await new ReceivableFactory(prisma).create({
      organizationId,
      customerId: customer.id,
      amount: 250.25,
    });
    const receivableInstallment = receivable.installments[0];

    const createdPayablePayment = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('idempotency-key', randomUUID())
      .send({
        amount: 450.5,
        paymentDate: '2026-04-12T10:00:00.000Z',
        paymentMethod: 'PIX',
        notes: 'Quitação energia',
        allocations: [
          {
            payableInstallmentId: payableInstallment.id,
            amount: 450.5,
          },
        ],
      })
      .expect(201);

    const payablePaymentResponse = await request(app.getHttpServer())
      .get(`/api/payments/${createdPayablePayment.body.id}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(payablePaymentResponse.body).toMatchObject({
      id: createdPayablePayment.body.id,
      organizationId,
      amount: 450.5,
      paymentMethod: 'PIX',
      notes: 'Quitação energia',
    });
    expect(payablePaymentResponse.body.allocations).toHaveLength(1);
    expect(
      payablePaymentResponse.body.allocations[0].payableInstallment
    ).toMatchObject({
      id: payableInstallment.id,
      amount: 450.5,
      payable: {
        id: payable.id,
        vendor: { name: 'Fornecedor Energia SA' },
      },
    });

    const createdReceivablePayment = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('idempotency-key', randomUUID())
      .send({
        amount: 250.25,
        paymentDate: '2026-04-13T10:00:00.000Z',
        paymentMethod: 'BANK_TRANSFER',
        allocations: [
          {
            receivableInstallmentId: receivableInstallment.id,
            amount: 250.25,
          },
        ],
      })
      .expect(201);

    const receivablePaymentResponse = await request(app.getHttpServer())
      .get(`/api/payments/${createdReceivablePayment.body.id}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(receivablePaymentResponse.body.amount).toBe(250.25);
    expect(
      receivablePaymentResponse.body.allocations[0].receivableInstallment
    ).toMatchObject({
      id: receivableInstallment.id,
      amount: 250.25,
      receivable: {
        id: receivable.id,
        customer: { name: 'Cliente Alpha Ltda' },
      },
    });
  });

  it('deve retornar 404 para pagamento inexistente ou de outra organização', async () => {
    const vendor = await new VendorFactory(prisma).create({ organizationId });
    const payable = await new PayableFactory(prisma).create({
      organizationId,
      vendorId: vendor.id,
      amount: 100,
    });

    const created = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('idempotency-key', randomUUID())
      .send({
        amount: 100,
        paymentDate: '2026-04-14T10:00:00.000Z',
        paymentMethod: 'CASH',
        allocations: [
          {
            payableInstallmentId: payable.installments[0].id,
            amount: 100,
          },
        ],
      })
      .expect(201);

    await request(app.getHttpServer())
      .get(`/api/payments/${randomUUID()}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/payments/${created.body.id}`)
      .set('Authorization', `Bearer ${otherAccessToken}`)
      .expect(404);
  });
});
