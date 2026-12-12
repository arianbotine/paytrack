import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma } from '../../infrastructure/database/prisma-client';
import { PRISMA_ERROR_CODES } from '../constants';

interface DriverAdapterErrorMeta {
  cause?: {
    constraint?: {
      fields?: unknown;
    };
  };
}

function normalizeConstraintField(field: unknown): string | null {
  if (typeof field !== 'string') {
    return null;
  }

  const normalized = field.replace(/^["']|["']$/g, '').trim();
  return normalized.length > 0 ? normalized : null;
}

function normalizeFieldList(rawFields: unknown): string[] {
  if (Array.isArray(rawFields)) {
    return rawFields
      .map(normalizeConstraintField)
      .filter((field): field is string => field !== null);
  }

  const singleField = normalizeConstraintField(rawFields);
  return singleField ? [singleField] : [];
}

/**
 * Manipulador centralizado de erros do Prisma que converte falhas de persistência
 * em exceções HTTP com mensagens em português.
 */
@Injectable()
export class PrismaErrorHandler {
  /**
   * Extrai os nomes de colunas de uma violação de unicidade (`P2002`), suportando
   * tanto `error.meta.target` quanto o formato `driverAdapterError.cause.constraint.fields`
   * emitido por driver adapters como `@prisma/adapter-pg`.
   */
  static extractUniqueConstraintFields(
    error: Prisma.PrismaClientKnownRequestError
  ): string[] {
    const meta = error.meta as
      | { target?: unknown; driverAdapterError?: DriverAdapterErrorMeta }
      | undefined;

    const targetFields = normalizeFieldList(meta?.target);
    if (targetFields.length > 0) {
      return targetFields;
    }

    return normalizeFieldList(
      meta?.driverAdapterError?.cause?.constraint?.fields
    );
  }

  static handleError(error: unknown, entityName: string): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      switch (error.code) {
        case PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT:
          throw new ConflictException(
            this.getUniqueConstraintMessage(error, entityName)
          );

        case PRISMA_ERROR_CODES.NOT_FOUND:
          throw new NotFoundException(`${entityName} não encontrado(a)`);

        case PRISMA_ERROR_CODES.FOREIGN_KEY_CONSTRAINT:
          throw new BadRequestException(
            `Não é possível completar a operação: existe relacionamento com outros registros`
          );

        case PRISMA_ERROR_CODES.REQUIRED_FIELD:
          throw new BadRequestException(
            `Campo obrigatório ausente: ${error.meta?.field?.toString() || 'desconhecido'}`
          );

        default:
          throw new BadRequestException(
            `Erro ao processar ${entityName.toLowerCase()}: ${error.message}`
          );
      }
    }

    if (error instanceof Prisma.PrismaClientValidationError) {
      throw new BadRequestException(
        `Erro de validação nos dados do ${entityName.toLowerCase()}`
      );
    }

    if (
      error instanceof NotFoundException ||
      error instanceof ConflictException ||
      error instanceof BadRequestException
    ) {
      throw error;
    }

    throw new BadRequestException(
      `Erro interno ao processar ${entityName.toLowerCase()}`
    );
  }

  private static getUniqueConstraintMessage(
    error: Prisma.PrismaClientKnownRequestError,
    entityName: string
  ): string {
    const target = this.extractUniqueConstraintFields(error);

    if (target.includes('name') && target.includes('type')) {
      return `${entityName} já existe com este nome e tipo`;
    }

    if (target.includes('name')) {
      return `${entityName} já existe com este nome`;
    }

    if (target.includes('email')) {
      return `${entityName} já existe com este e-mail`;
    }

    if (target.includes('document')) {
      return `${entityName} já existe com este documento`;
    }

    return `${entityName} com estes dados já existe`;
  }
}
