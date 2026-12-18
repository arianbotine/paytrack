import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { TransactionManager } from './transaction.manager';
import {
  CategoriesRepository,
  CustomersRepository,
  OrganizationInviteCodesRepository,
  OrganizationsRepository,
  PayableInstallmentItemsRepository,
  PayableInstallmentsRepository,
  PayablesRepository,
  PaymentAllocationsRepository,
  PaymentsRepository,
  ReceivableInstallmentsRepository,
  ReceivablesRepository,
  SystemSettingsRepository,
  TagsRepository,
  UserIdentitiesRepository,
  UserOrganizationsRepository,
  UsersRepository,
  VendorsRepository,
} from './repositories';

const ENTITY_REPOSITORIES = [
  OrganizationsRepository,
  OrganizationInviteCodesRepository,
  UsersRepository,
  UserIdentitiesRepository,
  UserOrganizationsRepository,
  SystemSettingsRepository,
  CustomersRepository,
  VendorsRepository,
  CategoriesRepository,
  TagsRepository,
  PayablesRepository,
  PayableInstallmentsRepository,
  PayableInstallmentItemsRepository,
  ReceivablesRepository,
  ReceivableInstallmentsRepository,
  PaymentsRepository,
  PaymentAllocationsRepository,
];

@Global()
@Module({
  providers: [PrismaService, TransactionManager, ...ENTITY_REPOSITORIES],
  exports: [PrismaService, TransactionManager, ...ENTITY_REPOSITORIES],
})
export class DatabaseModule {}
