import { Module } from '@nestjs/common';
import { ReceivablesModule } from '../receivables';
import { RecurrencesModule } from '../recurrences';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { SchedulingEnabledGuard } from './scheduling-enabled.guard';

@Module({
  imports: [ReceivablesModule, RecurrencesModule],
  controllers: [AppointmentsController],
  providers: [AppointmentsService, SchedulingEnabledGuard],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
