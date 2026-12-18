import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../../infrastructure/database/prisma-client';
import { CategoriesController } from '../../modules/categories/categories.controller';
import { CustomersController } from '../../modules/customers/customers.controller';
import { TagsController } from '../../modules/tags/tags.controller';
import { VendorsController } from '../../modules/vendors/vendors.controller';
import { RolesGuard } from './roles.guard';

describe('Base entities RBAC (RolesGuard + Controller metadata)', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);

  const controllers = [
    { name: 'CategoriesController', cls: CategoriesController },
    { name: 'CustomersController', cls: CustomersController },
    { name: 'VendorsController', cls: VendorsController },
    { name: 'TagsController', cls: TagsController },
  ];

  const createContext = (
    controllerClass: new (...args: never[]) => unknown,
    methodName: 'findAll' | 'findOne' | 'create' | 'update' | 'remove',
    role: UserRole
  ): ExecutionContext => {
    const handler = (controllerClass.prototype as Record<string, unknown>)[
      methodName
    ];
    return {
      getHandler: () => handler,
      getClass: () => controllerClass,
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          user: { sub: 'user-1', role, isSystemAdmin: false },
        }),
      }),
    } as unknown as ExecutionContext;
  };

  for (const { name, cls } of controllers) {
    describe(name, () => {
      it('allows VIEWER on read endpoints (findAll, findOne)', () => {
        expect(
          guard.canActivate(createContext(cls, 'findAll', UserRole.VIEWER))
        ).toBe(true);
        expect(
          guard.canActivate(createContext(cls, 'findOne', UserRole.VIEWER))
        ).toBe(true);
      });

      it('blocks VIEWER with 403 on create, update and remove', () => {
        expect(() =>
          guard.canActivate(createContext(cls, 'create', UserRole.VIEWER))
        ).toThrow(ForbiddenException);
        expect(() =>
          guard.canActivate(createContext(cls, 'update', UserRole.VIEWER))
        ).toThrow(ForbiddenException);
        expect(() =>
          guard.canActivate(createContext(cls, 'remove', UserRole.VIEWER))
        ).toThrow(ForbiddenException);
      });

      it('allows ACCOUNTANT on create and update, but blocks remove with 403', () => {
        expect(
          guard.canActivate(createContext(cls, 'create', UserRole.ACCOUNTANT))
        ).toBe(true);
        expect(
          guard.canActivate(createContext(cls, 'update', UserRole.ACCOUNTANT))
        ).toBe(true);
        expect(() =>
          guard.canActivate(createContext(cls, 'remove', UserRole.ACCOUNTANT))
        ).toThrow(ForbiddenException);
      });

      it('allows ADMIN and OWNER on create, update and remove', () => {
        for (const role of [UserRole.ADMIN, UserRole.OWNER]) {
          expect(guard.canActivate(createContext(cls, 'create', role))).toBe(
            true
          );
          expect(guard.canActivate(createContext(cls, 'update', role))).toBe(
            true
          );
          expect(guard.canActivate(createContext(cls, 'remove', role))).toBe(
            true
          );
        }
      });
    });
  }
});
