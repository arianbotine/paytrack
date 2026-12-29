import { Module } from '@nestjs/common';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { SchedulingEnabledGuard } from './scheduling-enabled.guard';

@Module({
  controllers: [AppointmentsController],
  providers: [AppointmentsService, SchedulingEnabledGuard],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
