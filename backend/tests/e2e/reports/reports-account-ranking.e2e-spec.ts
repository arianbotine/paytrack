import { INestApplication } from '@nestjs/common';
import { CategoryType } from '../../../src/infrastructure/database/prisma-client';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../src/infrastructure/database/prisma.service';
import {
  setupE2ETest,
  teardownE2ETest,
  createAuthenticatedUser,
} from '../../helpers';
import {
  CategoryFactory,
  CustomerFactory,
  PayableFactory,
  ReceivableFactory,
  VendorFactory,
} from '../../factories';

describe('[Relatórios] GET /api/reports/account-ranking', () => {
  vi.setConfig({ testTimeout: 30000 });

  let app: INestApplication;
  let prisma: PrismaService;
  let testSchema: string;
  let accessToken: string;
  let organizationId: string;
  let otherOrganizationId: string;

  beforeAll(async () => {
    const context = await setupE2ETest();
    app = context.app;
    prisma = context.prisma;
    testSchema = context.testSchema;

    const auth = await createAuthenticatedUser(app, prisma);
    accessToken = auth.accessToken;
    organizationId = auth.organizationId;
    otherOrganizationId = randomUUID();
    await prisma.organization.create({
      data: {
        id: otherOrganizationId,
        name: 'Other Ranking Organization',
        isActive: true,
      },
    });
  });

  beforeEach(async () => {
    await prisma.payableInstallmentItemTag.deleteMany({});
    await prisma.payableInstallmentItem.deleteMany({});
    await prisma.payableInstallmentTag.deleteMany({});
    await prisma.receivableInstallmentTag.deleteMany({});
    await prisma.payableInstallment.deleteMany({});
    await prisma.receivableInstallment.deleteMany({});
    await prisma.payable.deleteMany({});
    await prisma.receivable.deleteMany({});
    await prisma.category.deleteMany({});
    await prisma.vendor.deleteMany({});
    await prisma.customer.deleteMany({});
  });

  afterAll(async () => {
    await teardownE2ETest({ app, prisma, testSchema });
  });

  it('combina contas, filtra por vencimento, ordena e isola a organização', async () => {
    const vendorFactory = new VendorFactory(prisma);
    const customerFactory = new CustomerFactory(prisma);
    const vendor = await vendorFactory.create({ organizationId });
    const otherVendor = await vendorFactory.create({
      organizationId: otherOrganizationId,
    });
    const customer = await customerFactory.create({ organizationId });
    const payableFactory = new PayableFactory(prisma);
    const receivableFactory = new ReceivableFactory(prisma);

    await payableFactory.create({
      organizationId,
      vendorId: vendor.id,
      amount: 800,
      installmentCount: 2,
      dueDate: new Date('2026-01-15T00:00:00Z'),
    });
    await receivableFactory.create({
      organizationId,
      customerId: customer.id,
      amount: 600,
      dueDate: new Date('2026-01-10T00:00:00Z'),
    });
    await payableFactory.create({
      organizationId,
      vendorId: vendor.id,
      amount: 300,
      dueDate: new Date('2026-03-10T00:00:00Z'),
    });
    await payableFactory.create({
      organizationId: otherOrganizationId,
      vendorId: otherVendor.id,
      amount: 5000,
      dueDate: new Date('2026-01-10T00:00:00Z'),
    });

    const januaryRanking = await request(app.getHttpServer())
      .get('/api/reports/account-ranking?periodType=MONTH&year=2026&month=1')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(januaryRanking.body.total).toBe(2);
    expect(januaryRanking.body.data).toEqual([
      expect.objectContaining({
        type: 'RECEIVABLE',
        groupId: customer.id,
        groupName: customer.name,
        installmentCount: 1,
        totalAmount: 600,
      }),
      expect.objectContaining({
        type: 'PAYABLE',
        groupId: vendor.id,
        groupName: vendor.name,
        installmentCount: 1,
        totalAmount: 400,
      }),
    ]);

    const payableRanking = await request(app.getHttpServer())
      .get(
        '/api/reports/account-ranking?periodType=MONTH&year=2026&month=1&type=PAYABLE'
      )
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(payableRanking.body.total).toBe(1);
    expect(payableRanking.body.data[0].type).toBe('PAYABLE');

    const ascendingRanking = await request(app.getHttpServer())
      .get(
        '/api/reports/account-ranking?periodType=MONTH&year=2026&month=1&sortOrder=ASC'
      )
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(ascendingRanking.body.data[0].totalAmount).toBe(400);

    const annualRanking = await request(app.getHttpServer())
      .get('/api/reports/account-ranking?periodType=YEAR&year=2026')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(annualRanking.body.total).toBe(2);
    expect(annualRanking.body.data).toEqual([
      expect.objectContaining({
        type: 'PAYABLE',
        groupId: vendor.id,
        groupName: vendor.name,
        installmentCount: 3,
        totalAmount: 1100,
      }),
      expect.objectContaining({
        type: 'RECEIVABLE',
        groupId: customer.id,
        groupName: customer.name,
        installmentCount: 1,
        totalAmount: 600,
      }),
    ]);
  });

  it('agrupa contas por fornecedor/cliente ou categoria nos dois tipos', async () => {
    const vendor = await new VendorFactory(prisma).create({ organizationId });
    const customer = await new CustomerFactory(prisma).create({
      organizationId,
    });
    const categoryFactory = new CategoryFactory(prisma);
    const payableCategory = await categoryFactory.create({
      organizationId,
      name: 'Operacional',
      type: CategoryType.PAYABLE,
    });
    const receivableCategory = await categoryFactory.create({
      organizationId,
      name: 'Serviços',
      type: CategoryType.RECEIVABLE,
    });
    const payableFactory = new PayableFactory(prisma);
    const receivableFactory = new ReceivableFactory(prisma);

    await payableFactory.create({
      organizationId,
      vendorId: vendor.id,
      categoryId: payableCategory.id,
      amount: 300,
      dueDate: new Date('2026-01-10T00:00:00Z'),
    });
    await payableFactory.create({
      organizationId,
      vendorId: vendor.id,
      categoryId: payableCategory.id,
      amount: 200,
      dueDate: new Date('2026-01-11T00:00:00Z'),
    });
    await receivableFactory.create({
      organizationId,
      customerId: customer.id,
      categoryId: receivableCategory.id,
      amount: 400,
      dueDate: new Date('2026-01-10T00:00:00Z'),
    });
    await receivableFactory.create({
      organizationId,
      customerId: customer.id,
      categoryId: receivableCategory.id,
      amount: 100,
      dueDate: new Date('2026-01-11T00:00:00Z'),
    });

    const counterparties = await request(app.getHttpServer())
      .get(
        '/api/reports/account-ranking?periodType=MONTH&year=2026&month=1&groupBy=COUNTERPARTY'
      )
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(counterparties.body.total).toBe(2);
    expect(counterparties.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'PAYABLE',
          groupId: vendor.id,
          groupName: vendor.name,
          totalAmount: 500,
        }),
        expect.objectContaining({
          type: 'RECEIVABLE',
          groupId: customer.id,
          groupName: customer.name,
          totalAmount: 500,
        }),
      ])
    );

    const categories = await request(app.getHttpServer())
      .get(
        '/api/reports/account-ranking?periodType=MONTH&year=2026&month=1&groupBy=CATEGORY'
      )
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(categories.body.total).toBe(2);
    expect(categories.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'PAYABLE',
          groupId: payableCategory.id,
          groupName: payableCategory.name,
          totalAmount: 500,
        }),
        expect.objectContaining({
          type: 'RECEIVABLE',
          groupId: receivableCategory.id,
          groupName: receivableCategory.name,
          totalAmount: 500,
        }),
      ])
    );
  });

  it('exige o mês para um ranking mensal e autenticação', async () => {
    await request(app.getHttpServer())
      .get('/api/reports/account-ranking?periodType=MONTH&year=2026')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/reports/account-ranking')
      .expect(401);
  });

  it('usa o ano atual e a ordem decrescente como padrão', async () => {
    const vendor = await new VendorFactory(prisma).create({ organizationId });
    const customer = await new CustomerFactory(prisma).create({
      organizationId,
    });
    await new PayableFactory(prisma).create({
      organizationId,
      vendorId: vendor.id,
      amount: 900,
      dueDate: new Date(),
    });
    await new ReceivableFactory(prisma).create({
      organizationId,
      customerId: customer.id,
      amount: 300,
      dueDate: new Date(),
    });

    const response = await request(app.getHttpServer())
      .get('/api/reports/account-ranking')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(response.body.total).toBe(2);
    expect(
      response.body.data.map(
        (item: { totalAmount: number }) => item.totalAmount
      )
    ).toEqual([900, 300]);
  });
});
