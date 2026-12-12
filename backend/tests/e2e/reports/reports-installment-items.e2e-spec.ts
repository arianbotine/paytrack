import { INestApplication } from '@nestjs/common';
import {
  CategoryType,
  Prisma,
} from '../../../src/infrastructure/database/prisma-client';
import request = require('supertest');
import { PrismaService } from '../../../src/infrastructure/database/prisma.service';
import {
  setupE2ETest,
  teardownE2ETest,
  createAuthenticatedUser,
} from '../../helpers';
import {
  CategoryFactory,
  PayableFactory,
  TagFactory,
  VendorFactory,
} from '../../factories';

describe('[Relatórios] GET /api/reports/installment-items*', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let testSchema: string;
  let accessToken: string;
  let organizationId: string;
  let otherOrganizationId: string;

  let tagCloudId: string;
  let tagInfraId: string;
  let tagEmptyId: string;
  let otherOrgTagId: string;
  let categoryHostingId: string;
  let categorySupportId: string;
  let otherOrgCategoryId: string;
  let payableOneId: string;
  let payableTwoId: string;

  beforeAll(async () => {
    ({ app, prisma, testSchema } = await setupE2ETest());

    const auth = await createAuthenticatedUser(app, prisma);
    accessToken = auth.accessToken;
    organizationId = auth.organizationId;

    const otherAuth = await createAuthenticatedUser(app, prisma, {
      organizationName: 'Other Installment Items Org',
    });
    otherOrganizationId = otherAuth.organizationId;

    const vendorFactory = new VendorFactory(prisma);
    const categoryFactory = new CategoryFactory(prisma);
    const tagFactory = new TagFactory(prisma);
    const payableFactory = new PayableFactory(prisma);

    const vendor = await vendorFactory.create({
      organizationId,
      name: 'Cloud Provider SA',
    });
    const otherVendor = await vendorFactory.create({
      organizationId: otherOrganizationId,
      name: 'Other Org Vendor',
    });

    const categoryHosting = await categoryFactory.create({
      organizationId,
      name: 'HOSPEDAGEM',
      type: CategoryType.PAYABLE,
    });
    categoryHostingId = categoryHosting.id;

    const categorySupport = await categoryFactory.create({
      organizationId,
      name: 'SUPORTE',
      type: CategoryType.PAYABLE,
    });
    categorySupportId = categorySupport.id;

    const otherOrgCategory = await categoryFactory.create({
      organizationId: otherOrganizationId,
      name: 'OUTRA CATEGORIA',
      type: CategoryType.PAYABLE,
    });
    otherOrgCategoryId = otherOrgCategory.id;

    const tagCloud = await tagFactory.create({
      organizationId,
      name: 'CLOUD',
      color: '#2563EB',
    });
    tagCloudId = tagCloud.id;

    const tagInfra = await tagFactory.create({
      organizationId,
      name: 'INFRA',
      color: '#16A34A',
    });
    tagInfraId = tagInfra.id;

    const tagEmpty = await tagFactory.create({
      organizationId,
      name: 'SEM_ITENS',
      color: '#9333EA',
    });
    tagEmptyId = tagEmpty.id;

    const otherOrgTag = await tagFactory.create({
      organizationId: otherOrganizationId,
      name: 'OTHER_TAG',
      color: '#DC2626',
    });
    otherOrgTagId = otherOrgTag.id;

    const payableOne = await payableFactory.create({
      organizationId,
      vendorId: vendor.id,
      categoryId: categoryHostingId,
      amount: 30.3,
      installmentCount: 2,
      dueDate: new Date('2026-04-10T00:00:00.000Z'),
    });
    payableOneId = payableOne.id;

    const payableTwo = await payableFactory.create({
      organizationId,
      vendorId: vendor.id,
      categoryId: categorySupportId,
      amount: 15.15,
      installmentCount: 1,
      dueDate: new Date('2026-05-10T00:00:00.000Z'),
    });
    payableTwoId = payableTwo.id;

    const otherPayable = await payableFactory.create({
      organizationId: otherOrganizationId,
      vendorId: otherVendor.id,
      categoryId: otherOrgCategoryId,
      amount: 999.99,
      installmentCount: 1,
      dueDate: new Date('2026-04-10T00:00:00.000Z'),
    });

    await prisma.payableInstallmentItem.create({
      data: {
        organizationId,
        payableInstallmentId: payableOne.installments[0].id,
        categoryId: categoryHostingId,
        description: 'Servidor Producao',
        amount: new Prisma.Decimal('10.10'),
        sortOrder: 0,
        tags: {
          create: [{ tagId: tagCloudId }, { tagId: tagInfraId }],
        },
      },
    });

    await prisma.payableInstallmentItem.create({
      data: {
        organizationId,
        payableInstallmentId: payableOne.installments[1].id,
        categoryId: categoryHostingId,
        description: 'Servidor Producao',
        amount: new Prisma.Decimal('20.20'),
        sortOrder: 1,
        tags: {
          create: [{ tagId: tagCloudId }],
        },
      },
    });

    await prisma.payableInstallmentItem.create({
      data: {
        organizationId,
        payableInstallmentId: payableTwo.installments[0].id,
        categoryId: categorySupportId,
        description: 'Plantao Tecnico',
        amount: new Prisma.Decimal('15.15'),
        sortOrder: 0,
        tags: {
          create: [{ tagId: tagInfraId }],
        },
      },
    });

    await prisma.payableInstallmentItem.create({
      data: {
        organizationId: otherOrganizationId,
        payableInstallmentId: otherPayable.installments[0].id,
        categoryId: otherOrgCategoryId,
        description: 'Item Secreto Outra Org',
        amount: new Prisma.Decimal('999.99'),
        sortOrder: 0,
        tags: {
          create: [{ tagId: otherOrgTagId }],
        },
      },
    });
  });

  afterAll(async () => {
    await teardownE2ETest({ app, prisma, testSchema });
  });

  it('deve exigir autenticação nos três endpoints de itens de parcela', async () => {
    await request(app.getHttpServer())
      .get('/api/reports/installment-items')
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/reports/installment-items/grouped')
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/reports/installment-items/grouped-by-tag')
      .expect(401);
  });

  it('GET /api/reports/installment-items - deve aplicar filtros, paginação, precisão Decimal(15,2) e isolamento multi-tenant', async () => {
    const allItemsResponse = await request(app.getHttpServer())
      .get('/api/reports/installment-items')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(allItemsResponse.body.total).toBe(3);
    expect(allItemsResponse.body.data).toHaveLength(3);
    expect(allItemsResponse.body.summary).toEqual({
      totalItems: 3,
      totalAmount: 45.45,
      uniqueInstallments: 3,
      uniquePayables: 2,
    });
    expect(
      allItemsResponse.body.data.some(
        (row: { itemDescription: string }) =>
          row.itemDescription === 'Item Secreto Outra Org'
      )
    ).toBe(false);

    const byTagResponse = await request(app.getHttpServer())
      .get(`/api/reports/installment-items?tagIds=${tagCloudId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(byTagResponse.body.total).toBe(2);
    expect(byTagResponse.body.summary).toEqual({
      totalItems: 2,
      totalAmount: 30.3,
      uniqueInstallments: 2,
      uniquePayables: 1,
    });
    expect(
      byTagResponse.body.data.every(
        (row: { payableId: string }) => row.payableId === payableOneId
      )
    ).toBe(true);

    const combinedFilterResponse = await request(app.getHttpServer())
      .get(
        `/api/reports/installment-items?tagIds=${tagInfraId}&categoryIds=${categorySupportId}`
      )
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(combinedFilterResponse.body.total).toBe(1);
    expect(combinedFilterResponse.body.data[0]).toMatchObject({
      itemDescription: 'Plantao Tecnico',
      itemAmount: 15.15,
      payableId: payableTwoId,
      itemCategoryId: categorySupportId,
    });

    const paginatedResponse = await request(app.getHttpServer())
      .get('/api/reports/installment-items?skip=1&take=1')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(paginatedResponse.body.total).toBe(3);
    expect(paginatedResponse.body.data).toHaveLength(1);

    const otherOrgFilterResponse = await request(app.getHttpServer())
      .get(
        `/api/reports/installment-items?tagIds=${otherOrgTagId}&categoryIds=${otherOrgCategoryId}`
      )
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(otherOrgFilterResponse.body.total).toBe(0);
    expect(otherOrgFilterResponse.body.data).toEqual([]);
  });

  it('GET /api/reports/installment-items - deve validar parâmetros inválidos', async () => {
    await request(app.getHttpServer())
      .get('/api/reports/installment-items?categoryIds=not-a-uuid')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/reports/installment-items?take=201')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(400);
  });

  it('GET /api/reports/installment-items/grouped - deve agrupar por descrição com totais precisos e isolamento multi-tenant', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/reports/installment-items/grouped')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(response.body.total).toBe(2);
    expect(response.body.summary).toEqual({
      totalAmount: 45.45,
      uniqueDescriptions: 2,
      uniqueInstallments: 3,
      uniquePayables: 2,
    });
    expect(response.body.data).toEqual([
      expect.objectContaining({
        description: 'Servidor Producao',
        totalAmount: 30.3,
        itemCount: 2,
        installmentCount: 2,
        payableCount: 1,
      }),
      expect.objectContaining({
        description: 'Plantao Tecnico',
        totalAmount: 15.15,
        itemCount: 1,
        installmentCount: 1,
        payableCount: 1,
      }),
    ]);

    const filteredByCategory = await request(app.getHttpServer())
      .get(
        `/api/reports/installment-items/grouped?categoryIds=${categoryHostingId}`
      )
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(filteredByCategory.body.total).toBe(1);
    expect(filteredByCategory.body.data[0].totalAmount).toBe(30.3);
  });

  it('GET /api/reports/installment-items/grouped-by-tag - deve consolidar por tag com precisão financeira, incluir tags vazias quando explícitas e isolar organização', async () => {
    const explicitTagsResponse = await request(app.getHttpServer())
      .get(
        `/api/reports/installment-items/grouped-by-tag?tagIds=${tagCloudId},${tagInfraId},${tagEmptyId}`
      )
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(explicitTagsResponse.body.data).toEqual([
      expect.objectContaining({
        tagId: tagCloudId,
        tagName: 'CLOUD',
        totalAmount: 30.3,
        itemCount: 2,
        installmentCount: 2,
        payableCount: 1,
      }),
      expect.objectContaining({
        tagId: tagInfraId,
        tagName: 'INFRA',
        totalAmount: 25.25,
        itemCount: 2,
        installmentCount: 2,
        payableCount: 2,
      }),
      expect.objectContaining({
        tagId: tagEmptyId,
        tagName: 'SEM_ITENS',
        totalAmount: 0,
        itemCount: 0,
        installmentCount: 0,
        payableCount: 0,
      }),
    ]);

    const derivedTagsResponse = await request(app.getHttpServer())
      .get(
        `/api/reports/installment-items/grouped-by-tag?categoryIds=${categorySupportId}`
      )
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(derivedTagsResponse.body.data).toEqual([
      expect.objectContaining({
        tagId: tagInfraId,
        tagName: 'INFRA',
        totalAmount: 15.15,
        itemCount: 1,
        installmentCount: 1,
        payableCount: 1,
      }),
    ]);

    const otherOrgTagResponse = await request(app.getHttpServer())
      .get(
        `/api/reports/installment-items/grouped-by-tag?tagIds=${otherOrgTagId}`
      )
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(otherOrgTagResponse.body.data).toEqual([
      expect.objectContaining({
        tagId: otherOrgTagId,
        totalAmount: 0,
        itemCount: 0,
      }),
    ]);
  });
});
