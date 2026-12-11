import { INestApplication } from '@nestjs/common';
import request = require('supertest');
import { PrismaService } from '../../../src/infrastructure/database/prisma.service';
import {
  setupE2ETest,
  teardownE2ETest,
  createAuthenticatedUser,
} from '../../helpers';

function buildMockAiResponse() {
  return {
    answer: 'Total de despesas em aberto: R$ 1.250,00.',
    sql: 'SELECT SUM(amount) AS total FROM payables WHERE organization_id = $1',
    columns: ['total'],
    rows: [{ total: 1250 }],
    visualization: {
      type: 'table',
      x: null,
      y: null,
    },
    metadata: {
      provider: 'gemini',
      execution_time_ms: 120,
      response_mode: 'basic',
      sql_source: 'vanna_generated',
      row_count: 1,
      column_count: 1,
    },
    diagnostics: {
      sql_generated: true,
      sql_validated: true,
      query_executed: true,
      used_fallback_answer: false,
      rows_returned: 1,
      columns_returned: 1,
      visualization_type: 'table',
      timings: {
        context_build_ms: 10,
        sql_generation_ms: 40,
        sql_validation_ms: 5,
        query_execution_ms: 25,
        insight_generation_ms: 35,
        visualization_ms: 5,
        total_ms: 120,
      },
    },
  };
}

describe('[AI Query] POST /api/ai-query/chat', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let testSchema: string;
  let accessToken: string;
  let organizationId: string;
  let systemAdminAccessToken: string;

  beforeAll(async () => {
    ({ app, prisma, testSchema } = await setupE2ETest());

    const auth = await createAuthenticatedUser(app, prisma, {
      role: 'OWNER',
      isSystemAdmin: false,
    });
    accessToken = auth.accessToken;
    organizationId = auth.organizationId;

    const systemAdmin = await createAuthenticatedUser(app, prisma, {
      role: 'OWNER',
      isSystemAdmin: true,
    });
    systemAdminAccessToken = systemAdmin.accessToken;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await teardownE2ETest({ app, prisma, testSchema });
  });

  it('deve retornar 401 quando não autenticado', async () => {
    await request(app.getHttpServer())
      .post('/api/ai-query/chat')
      .send({ message: 'Qual o total de despesas?' })
      .expect(401);
  });

  it('deve validar o payload e rejeitar campos inválidos ou não permitidos', async () => {
    await request(app.getHttpServer())
      .post('/api/ai-query/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ message: '' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/ai-query/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ message: 'Consulta', responseMode: 'invalid' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/ai-query/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        message: 'Consulta',
        organization_id: '00000000-0000-4000-8000-000000000000',
      })
      .expect(400);
  });

  it('deve bloquear com 503 quando aiQueryChatEnabled estiver desabilitado', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch');

    await request(app.getHttpServer())
      .patch('/api/admin/system-settings')
      .set('Authorization', `Bearer ${systemAdminAccessToken}`)
      .send({ aiQueryChatEnabled: false })
      .expect(200);

    const response = await request(app.getHttpServer())
      .post('/api/ai-query/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ message: 'Qual o saldo pendente?' })
      .expect(503);

    expect(response.body.message).toContain('ainda nao esta disponivel');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('deve encaminhar organization_id do contexto autenticado e retornar resposta em caso de sucesso', async () => {
    await request(app.getHttpServer())
      .patch('/api/admin/system-settings')
      .set('Authorization', `Bearer ${systemAdminAccessToken}`)
      .send({ aiQueryChatEnabled: true })
      .expect(200);

    const mockPayload = buildMockAiResponse();
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify(mockPayload),
    } as Response);

    const response = await request(app.getHttpServer())
      .post('/api/ai-query/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        message: 'Qual o total de despesas em aberto?',
        responseMode: 'advanced',
      })
      .expect(201);

    expect(response.body).toEqual(mockPayload);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = fetchSpy.mock.calls[0];
    expect(calledUrl).toBe(`${process.env.AI_SERVICE_URL}/chat`);
    expect(calledInit?.method).toBe('POST');
    expect(calledInit?.headers).toEqual({
      'Content-Type': 'application/json',
      'x-api-key': process.env.AI_SERVICE_API_KEY,
    });
    expect(JSON.parse(String(calledInit?.body))).toEqual({
      message: 'Qual o total de despesas em aberto?',
      organization_id: organizationId,
      response_mode: 'advanced',
    });
  });

  it('deve retornar 502 quando o serviço de IA responder erro HTTP ou falha de rede', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: false,
      text: async () =>
        JSON.stringify({ message: 'Erro interno no motor SQL' }),
    } as Response);

    const upstreamErrorResponse = await request(app.getHttpServer())
      .post('/api/ai-query/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ message: 'Listar fornecedores' })
      .expect(502);

    expect(upstreamErrorResponse.body.message).toBe(
      'Erro interno no motor SQL'
    );

    jest
      .spyOn(global, 'fetch')
      .mockRejectedValueOnce(new Error('ECONNREFUSED'));

    const networkErrorResponse = await request(app.getHttpServer())
      .post('/api/ai-query/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ message: 'Listar fornecedores' })
      .expect(502);

    expect(networkErrorResponse.body.message).toBe(
      'Falha de comunicacao com AI Query Engine'
    );
  });

  it('deve retornar 408 quando a chamada ao serviço de IA sofrer timeout (AbortError)', async () => {
    const abortError = new Error('The operation was aborted');
    abortError.name = 'AbortError';

    jest.spyOn(global, 'fetch').mockRejectedValueOnce(abortError);

    const response = await request(app.getHttpServer())
      .post('/api/ai-query/chat')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ message: 'Consulta demorada' })
      .expect(408);

    expect(response.body.message).toBe('Timeout ao consultar AI Query Engine');
  });
});
