import type { ArgumentsHost } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import { Prisma } from '../../infrastructure/database/prisma-client';
import { TransactionTimeoutExceptionFilter } from './transaction-timeout.filter';

describe('TransactionTimeoutExceptionFilter', () => {
  const filter = new TransactionTimeoutExceptionFilter();

  function createHost() {
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const response = { headersSent: false, status };
    const request = { method: 'POST', url: '/api/appointments/series' };

    const host = {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => request,
      }),
    } as unknown as ArgumentsHost;

    return { host, status, json, response };
  }

  it('translates Prisma P2028 errors to HTTP 503 with Portuguese message', () => {
    const { host, status, json } = createHost();
    const error = new Prisma.PrismaClientKnownRequestError(
      'Transaction already closed',
      {
        code: 'P2028',
        clientVersion: '7.10.1',
      }
    );

    filter.catch(error, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(json).toHaveBeenCalledWith({
      statusCode: HttpStatus.SERVICE_UNAVAILABLE,
      code: 'TRANSACTION_TIMEOUT',
      message: expect.stringContaining('Nenhum dado parcial foi salvo'),
    });
  });

  it('rethrows non-P2028 Prisma errors', () => {
    const { host } = createHost();
    const error = new Prisma.PrismaClientKnownRequestError('Unique violation', {
      code: 'P2002',
      clientVersion: '7.10.1',
    });

    expect(() => filter.catch(error, host)).toThrow(error);
  });
});
