import { Global, Module } from '@nestjs/common';
import { TokenCryptoService } from './token-crypto.service';
import { GoogleCalendarApiClient } from './google-calendar-api.client';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service';
import { CalendarReminderSyncService } from './calendar-reminder-sync.service';
import { GoogleCalendarController } from './google-calendar.controller';

@Global()
@Module({
  controllers: [GoogleCalendarController],
  providers: [
    TokenCryptoService,
    GoogleCalendarApiClient,
    GoogleCalendarOAuthService,
    CalendarReminderSyncService,
  ],
  exports: [GoogleCalendarOAuthService, CalendarReminderSyncService],
})
export class GoogleCalendarModule {}
