import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../infrastructure/database/prisma-client';
import { PRISMA_ERROR_CODES } from '../constants';
import { PrismaErrorHandler } from './prisma-error-handler';

function createKnownError(
  code: string,
  meta?: Record<string, unknown>
): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Prisma error', {
    code,
    clientVersion: '7.10.1',
    meta,
  });
}

describe('PrismaErrorHandler', () => {
  describe('extractUniqueConstraintFields', () => {
    it('deve extrair campos do formato padrão meta.target', () => {
      const error = createKnownError(PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT, {
        target: ['organization_id', 'name', 'type'],
      });

      expect(PrismaErrorHandler.extractUniqueConstraintFields(error)).toEqual([
        'organization_id',
        'name',
        'type',
      ]);
    });

    it('deve extrair campos do formato driverAdapterError removendo aspas', () => {
      const error = createKnownError(PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT, {
        driverAdapterError: {
          cause: {
            constraint: {
              fields: ['"document"', "'email'"],
            },
          },
        },
      });

      expect(PrismaErrorHandler.extractUniqueConstraintFields(error)).toEqual([
        'document',
        'email',
      ]);
    });

    it('deve retornar lista vazia quando nenhum metadado de constraint estiver presente', () => {
      const error = createKnownError(PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT);

      expect(PrismaErrorHandler.extractUniqueConstraintFields(error)).toEqual(
        []
      );
    });
  });

  describe('handleError', () => {
    it('deve traduzir P2002 via meta.target para ConflictException em português', () => {
      const emailError = createKnownError(
        PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT,
        {
          target: ['email'],
        }
      );

      expect(() =>
        PrismaErrorHandler.handleError(emailError, 'Usuário')
      ).toThrow(new ConflictException('Usuário já existe com este e-mail'));
    });

    it('deve traduzir P2002 via driverAdapterError para ConflictException em português', () => {
      const categoryError = createKnownError(
        PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT,
        {
          driverAdapterError: {
            cause: {
              constraint: {
                fields: ['"organization_id"', '"name"', '"type"'],
              },
            },
          },
        }
      );

      expect(() =>
        PrismaErrorHandler.handleError(categoryError, 'Categoria')
      ).toThrow(
        new ConflictException('Categoria já existe com este nome e tipo')
      );

      const documentError = createKnownError(
        PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT,
        {
          driverAdapterError: {
            cause: {
              constraint: {
                fields: ['"document"'],
              },
            },
          },
        }
      );

      expect(() =>
        PrismaErrorHandler.handleError(documentError, 'Organização')
      ).toThrow(
        new ConflictException('Organização já existe com este documento')
      );
    });

    it('deve traduzir P2025 para NotFoundException e P2003 para BadRequestException', () => {
      const notFoundError = createKnownError(PRISMA_ERROR_CODES.NOT_FOUND);
      expect(() =>
        PrismaErrorHandler.handleError(notFoundError, 'Fornecedor')
      ).toThrow(new NotFoundException('Fornecedor não encontrado(a)'));

      const fkError = createKnownError(
        PRISMA_ERROR_CODES.FOREIGN_KEY_CONSTRAINT
      );
      expect(() =>
        PrismaErrorHandler.handleError(fkError, 'Categoria')
      ).toThrow(BadRequestException);
    });
  });
});
