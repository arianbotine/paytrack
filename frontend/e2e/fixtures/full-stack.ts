import crypto from 'node:crypto';
import {
  test as base,
  expect,
  request as playwrightRequest,
  type APIRequestContext,
} from '@playwright/test';
import {
  E2E_ORGS,
  E2E_URLS,
  E2E_USERS,
  STANDARD_AUTH_STATE_PATH,
} from '../runtime/constants.ts';

export interface ApiDataHelper {
  readonly accessToken: string;
  readonly organizationId: string;
  createVendor(input: {
    name: string;
    document?: string;
    email?: string;
  }): Promise<{ id: string; name: string }>;
  createCustomer(input: {
    name: string;
    document?: string;
    email?: string;
  }): Promise<{ id: string; name: string }>;
  createCategory(input: {
    name: string;
    type: 'PAYABLE' | 'RECEIVABLE';
    color?: string;
  }): Promise<{ id: string; name: string; type: 'PAYABLE' | 'RECEIVABLE' }>;
  createTag(input: {
    name: string;
    color?: string;
  }): Promise<{ id: string; name: string; color?: string }>;
  createPayable(input: {
    vendorId: string;
    categoryId?: string;
    tagIds?: string[];
    amount: number;
    dueDate: string;
    installmentCount?: number;
    notes?: string;
  }): Promise<{
    id: string;
    amount: number;
    status: string;
    installments?: Array<{ id: string; amount: number; status: string }>;
  }>;
  getPayable(id: string): Promise<{
    id: string;
    amount: number;
    status: string;
    installments?: Array<{ id: string; amount: number; status: string }>;
  }>;
  createReceivable(input: {
    customerId: string;
    categoryId?: string;
    tagIds?: string[];
    amount: number;
    dueDate: string;
    installmentCount?: number;
    notes?: string;
  }): Promise<{
    id: string;
    amount: number;
    status: string;
    installments?: Array<{ id: string; amount: number; status: string }>;
  }>;
  createPayment(input: {
    amount: number;
    paymentDate: string;
    paymentMethod?: string;
    notes?: string;
    allocations: Array<{
      payableInstallmentId?: string;
      receivableInstallmentId?: string;
      amount: number;
    }>;
  }): Promise<{ id: string; amount: number }>;
  enableScheduling(): Promise<void>;
  setAvailabilityRules(
    rules: Array<{ dayOfWeek: number; startTime: string; endTime: string }>,
    defaultDurationMinutes?: number
  ): Promise<void>;
  createAppointment(input: {
    customerId: string;
    startsAt: string;
    endsAt: string;
    notes?: string;
    allowOutsideAvailability?: boolean;
  }): Promise<{ id: string; startsAt: string; endsAt: string }>;
  createSchedulingBlock(input: {
    startsAt: string;
    endsAt: string;
    allDay?: boolean;
    reason?: string;
  }): Promise<{ id: string }>;
  postRaw(
    url: string,
    data: unknown
  ): Promise<{ status: number; body: unknown }>;
  dispose(): Promise<void>;
}

async function createApiDataHelper(
  organizationId: string = E2E_ORGS.alpha.id
): Promise<ApiDataHelper> {
  const apiContext: APIRequestContext = await playwrightRequest.newContext({
    baseURL: `${E2E_URLS.backendApi}/`,
  });

  const loginRes = await apiContext.post('auth/login', {
    data: {
      email: E2E_USERS.standard.email,
      password: E2E_USERS.standard.password,
    },
  });
  if (!loginRes.ok()) {
    throw new Error(
      `Falha no login via API (${loginRes.status()}): ${await loginRes.text()}`
    );
  }
  const loginBody = (await loginRes.json()) as {
    accessToken: string;
  };

  let accessToken = loginBody.accessToken;
  const selectRes = await apiContext.post('auth/select-organization', {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: { organizationId },
  });
  if (!selectRes.ok()) {
    throw new Error(
      `Falha ao selecionar organização via API (${selectRes.status()}): ${await selectRes.text()}`
    );
  }
  const selectBody = (await selectRes.json()) as { accessToken: string };
  accessToken = selectBody.accessToken;

  const postJson = async <T>(url: string, data: unknown): Promise<T> => {
    const res = await apiContext.post(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'idempotency-key': crypto.randomUUID(),
      },
      data,
    });
    if (!res.ok()) {
      throw new Error(
        `POST ${url} falhou (${res.status()}): ${await res.text()}`
      );
    }
    return (await res.json()) as T;
  };

  const getJson = async <T>(url: string): Promise<T> => {
    const res = await apiContext.get(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok()) {
      throw new Error(
        `GET ${url} falhou (${res.status()}): ${await res.text()}`
      );
    }
    return (await res.json()) as T;
  };

  const patchJson = async <T>(url: string, data: unknown): Promise<T> => {
    const res = await apiContext.patch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data,
    });
    if (!res.ok()) {
      throw new Error(
        `PATCH ${url} falhou (${res.status()}): ${await res.text()}`
      );
    }
    return (await res.json()) as T;
  };

  const putJson = async <T>(url: string, data: unknown): Promise<T> => {
    const res = await apiContext.put(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data,
    });
    if (!res.ok()) {
      throw new Error(
        `PUT ${url} falhou (${res.status()}): ${await res.text()}`
      );
    }
    return (await res.json()) as T;
  };

  return {
    accessToken,
    organizationId,
    createVendor: input => postJson('vendors', input),
    createCustomer: input => postJson('customers', input),
    createCategory: input =>
      postJson('categories', { color: '#1976d2', ...input }),
    createTag: input => postJson('tags', { color: '#3B82F6', ...input }),
    createPayable: ({ dueDate, installmentCount = 1, ...rest }) => {
      const dueDates = Array.from({ length: installmentCount }, (_, idx) => {
        const d = new Date(`${dueDate}T12:00:00.000Z`);
        d.setUTCMonth(d.getUTCMonth() + idx);
        return d.toISOString().slice(0, 10);
      });
      return postJson('payables', {
        ...rest,
        installmentCount,
        dueDates,
      });
    },
    getPayable: id => getJson(`payables/${id}`),
    createReceivable: ({ dueDate, installmentCount = 1, ...rest }) => {
      const dueDates = Array.from({ length: installmentCount }, (_, idx) => {
        const d = new Date(`${dueDate}T12:00:00.000Z`);
        d.setUTCMonth(d.getUTCMonth() + idx);
        return d.toISOString().slice(0, 10);
      });
      return postJson('receivables', {
        ...rest,
        installmentCount,
        dueDates,
      });
    },
    createPayment: input =>
      postJson('payments', {
        paymentMethod: 'PIX',
        ...input,
      }),
    enableScheduling: async () => {
      await patchJson('organization', { schedulingEnabled: true });
    },
    setAvailabilityRules: async (rules, defaultDurationMinutes = 60) => {
      await putJson('appointments/availability-rules', {
        rules,
        defaultDurationMinutes,
        timeZone: 'America/Sao_Paulo',
      });
    },
    createAppointment: input => postJson('appointments', input),
    createSchedulingBlock: input => postJson('appointments/blocks', input),
    postRaw: async (url, data) => {
      const res = await apiContext.post(url, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'idempotency-key': crypto.randomUUID(),
        },
        data,
      });
      let body: unknown = null;
      try {
        body = await res.json();
      } catch {
        body = await res.text();
      }
      return { status: res.status(), body };
    },
    dispose: async () => {
      await apiContext.dispose();
    },
  };
}

export const test = base.extend<{
  apiData: ApiDataHelper;
  apiDataForOrg: (organizationId: string) => Promise<ApiDataHelper>;
}>({
  storageState: STANDARD_AUTH_STATE_PATH,
  page: async ({ page, context }, use) => {
    const loginRes = await context.request.post(
      `${E2E_URLS.backendApi}/auth/login`,
      {
        data: {
          email: E2E_USERS.standard.email,
          password: E2E_USERS.standard.password,
        },
      }
    );
    if (loginRes.ok()) {
      const loginBody = (await loginRes.json()) as { accessToken?: string };
      if (loginBody.accessToken) {
        await context.request.post(
          `${E2E_URLS.backendApi}/auth/select-organization`,
          {
            headers: { Authorization: `Bearer ${loginBody.accessToken}` },
            data: { organizationId: E2E_ORGS.alpha.id },
          }
        );
      }
    }
    await use(page);
  },
  apiData: async ({}, use) => {
    const helper = await createApiDataHelper(E2E_ORGS.alpha.id);
    await use(helper);
    await helper.dispose();
  },
  apiDataForOrg: async ({}, use) => {
    const helpers: ApiDataHelper[] = [];
    await use(async (organizationId: string) => {
      const helper = await createApiDataHelper(organizationId);
      helpers.push(helper);
      return helper;
    });
    for (const helper of helpers) {
      await helper.dispose();
    }
  },
});

export { expect };
