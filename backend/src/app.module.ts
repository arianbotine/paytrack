import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { DatabaseModule } from './infrastructure/database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { CustomersModule } from './modules/customers/customers.module';
import { VendorsModule } from './modules/vendors/vendors.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { TagsModule } from './modules/tags/tags.module';
import { PayablesModule } from './modules/payables/payables.module';
import { ReceivablesModule } from './modules/receivables/receivables.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { HealthModule } from './modules/health/health.module';
import { ReportsModule } from './modules/reports/reports.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { SystemSettingsModule } from './modules/system-settings';
import { GoogleCalendarModule } from './modules/integrations/google-calendar';
import { RecurrencesModule } from './modules/recurrences';
import { AppointmentsModule } from './modules/appointments';
import { TicketsModule } from './modules/tickets';
import { SerializationInterceptor } from './shared/interceptors/serialization.interceptor';
import { IdempotencyInterceptor } from './shared/interceptors/idempotency.interceptor';
import { TransactionTimeoutExceptionFilter } from './shared/filters/transaction-timeout.filter';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile:
        process.env.NODE_ENV === 'test' ||
        process.env.NODE_ENV === 'production',
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: process.env.NODE_ENV === 'test' ? 10000 : 100,
      },
    ]),
    DatabaseModule,
    AuthModule,
    UsersModule,
    OrganizationsModule,
    CustomersModule,
    VendorsModule,
    CategoriesModule,
    TagsModule,
    PayablesModule,
    ReceivablesModule,
    PaymentsModule,
    DashboardModule,
    HealthModule,
    ReportsModule,
    NotificationsModule,
    SystemSettingsModule,
    GoogleCalendarModule,
    RecurrencesModule,
    AppointmentsModule,
    TicketsModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: TransactionTimeoutExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: SerializationInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: IdempotencyInterceptor,
    },
  ],
})
export class AppModule {}
