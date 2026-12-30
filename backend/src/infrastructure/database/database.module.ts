import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { TenantOwnershipValidator } from './tenant-ownership.validator';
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
  RefreshSessionsRepository,
  SystemSettingsRepository,
  TagsRepository,
  UserIdentitiesRepository,
  UserOrganizationsRepository,
  UsersRepository,
  VendorsRepository,
  GoogleCalendarConnectionsRepository,
  CalendarReminderEventsRepository,
  AccountRecurrencesRepository,
  RecurrenceCalendarSubscriptionsRepository,
  SupportTicketsRepository,
} from './repositories';

const ENTITY_REPOSITORIES = [
  OrganizationsRepository,
  OrganizationInviteCodesRepository,
  UsersRepository,
  UserIdentitiesRepository,
  UserOrganizationsRepository,
  RefreshSessionsRepository,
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
  GoogleCalendarConnectionsRepository,
  CalendarReminderEventsRepository,
  AccountRecurrencesRepository,
  RecurrenceCalendarSubscriptionsRepository,
  SupportTicketsRepository,
];

@Global()
@Module({
  providers: [
    PrismaService,
    TransactionManager,
    TenantOwnershipValidator,
    ...ENTITY_REPOSITORIES,
  ],
  exports: [
    PrismaService,
    TransactionManager,
    TenantOwnershipValidator,
    ...ENTITY_REPOSITORIES,
  ],
})
export class DatabaseModule {}
