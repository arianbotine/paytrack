import { Global, Module } from '@nestjs/common';
import { GoogleCalendarModule } from '../integrations/google-calendar/google-calendar.module';
import { RecurrenceScheduleCalculator } from './domain/recurrence-schedule.calculator';
import { RecurrenceMaterializationService } from './services/recurrence-materialization.service';
import { CreateRecurrenceUseCase } from './use-cases/create-recurrence.use-case';
import { CancelRecurrenceUseCase } from './use-cases/cancel-recurrence.use-case';
import { DeleteRecurrenceUseCase } from './use-cases/delete-recurrence.use-case';
import { RecurrencesController } from './recurrences.controller';

@Global()
@Module({
  imports: [GoogleCalendarModule],
  controllers: [RecurrencesController],
  providers: [
    RecurrenceScheduleCalculator,
    RecurrenceMaterializationService,
    CreateRecurrenceUseCase,
    CancelRecurrenceUseCase,
    DeleteRecurrenceUseCase,
  ],
  exports: [
    RecurrenceScheduleCalculator,
    RecurrenceMaterializationService,
    CreateRecurrenceUseCase,
    CancelRecurrenceUseCase,
    DeleteRecurrenceUseCase,
  ],
})
export class RecurrencesModule {}
