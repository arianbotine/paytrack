import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma } from '../../infrastructure/database/prisma-client';

const TRANSACTION_TIMEOUT_CODE = 'P2028';

/**
 * Converte erros transitórios de expiração ou espera de transação interativa do Prisma (`P2028`)
 * em HTTP 503 com mensagem clara em português, evitando expor `500 Internal server error`.
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class TransactionTimeoutExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(TransactionTimeoutExceptionFilter.name);

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    if (exception.code !== TRANSACTION_TIMEOUT_CODE) {
      throw exception;
    }

    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    this.logger.error(
      `Timeout de transação (${exception.code}) em ${request?.method ?? 'UNKNOWN'} ${request?.url ?? ''}: ${exception.message}`
    );

    if (response.headersSent) {
      return;
    }

    response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
      statusCode: HttpStatus.SERVICE_UNAVAILABLE,
      code: 'TRANSACTION_TIMEOUT',
      message:
        'A operação demorou mais que o esperado devido à lentidão momentânea do banco de dados. Nenhum dado parcial foi salvo; tente novamente em instantes.',
    });
  }
}
