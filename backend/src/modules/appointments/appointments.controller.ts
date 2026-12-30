import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../infrastructure/database/prisma-client';
import { CurrentUser, Roles } from '../../shared/decorators';
import { AppointmentsService } from './appointments.service';
import { SchedulingEnabledGuard } from './scheduling-enabled.guard';
import {
  AppointmentFilterDto,
  AvailabilityQueryDto,
  CreateAppointmentDto,
  CreateAppointmentSeriesDto,
  CreateSchedulingBlockDto,
  ExtendAppointmentSeriesDto,
  NextAvailabilityQueryDto,
  PreviewAppointmentSeriesDto,
  PreviewExtendAppointmentSeriesDto,
  SchedulingBlockFilterDto,
  UpdateAppointmentDto,
  UpdateAppointmentParticipantStatusDto,
  UpdateAppointmentStatusDto,
  UpdateAvailabilityRulesDto,
} from './dto/appointment.dto';

@ApiTags('Agendamentos')
@ApiBearerAuth()
@UseGuards(SchedulingEnabledGuard)
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Get('availability-rules')
  @ApiOperation({ summary: 'Obter grade semanal de disponibilidade da organização' })
  getAvailabilityRules(@CurrentUser('organizationId') organizationId: string) {
    return this.appointmentsService.getAvailabilityRules(organizationId);
  }

  @Put('availability-rules')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Atualizar grade semanal de disponibilidade' })
  replaceAvailabilityRules(
    @CurrentUser('organizationId') organizationId: string,
    @Body() dto: UpdateAvailabilityRulesDto
  ) {
    return this.appointmentsService.replaceAvailabilityRules(
      organizationId,
      dto
    );
  }

  @Get('blocks')
  @ApiOperation({ summary: 'Listar bloqueios de não atendimento' })
  listBlocks(
    @CurrentUser('organizationId') organizationId: string,
    @Query() filter: SchedulingBlockFilterDto
  ) {
    return this.appointmentsService.listBlocks(organizationId, filter);
  }

  @Post('blocks')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Criar bloqueio de não atendimento' })
  createBlock(
    @CurrentUser('organizationId') organizationId: string,
    @Body() dto: CreateSchedulingBlockDto
  ) {
    return this.appointmentsService.createBlock(organizationId, dto);
  }

  @Delete('blocks/:id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Remover bloqueio de não atendimento' })
  deleteBlock(
    @CurrentUser('organizationId') organizationId: string,
    @Param('id') id: string
  ) {
    return this.appointmentsService.deleteBlock(organizationId, id);
  }

  @Get('availability')
  @ApiOperation({ summary: 'Consultar horários livres para uma data' })
  getAvailableSlots(
    @CurrentUser('organizationId') organizationId: string,
    @Query() query: AvailabilityQueryDto
  ) {
    return this.appointmentsService.getAvailableSlots(organizationId, query);
  }

  @Get('availability/next')
  @ApiOperation({
    summary: 'Consultar os próximos horários livres futuros da organização',
  })
  getNextAvailableSlots(
    @CurrentUser('organizationId') organizationId: string,
    @Query() query: NextAvailabilityQueryDto
  ) {
    return this.appointmentsService.getNextAvailableSlots(
      organizationId,
      query
    );
  }

  @Post('series/preview')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Pré-visualizar datas, conflitos e bloqueios de uma série recorrente',
  })
  previewSeries(
    @CurrentUser('organizationId') organizationId: string,
    @Body() dto: PreviewAppointmentSeriesDto
  ) {
    return this.appointmentsService.previewAppointmentSeries(
      organizationId,
      dto
    );
  }

  @Post('series')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Criar série recorrente de agendamentos com cobrança opcional',
  })
  createSeries(
    @CurrentUser('organizationId') organizationId: string,
    @Body() dto: CreateAppointmentSeriesDto
  ) {
    return this.appointmentsService.createAppointmentSeries(
      organizationId,
      dto
    );
  }

  @Get('series/:id')
  @ApiOperation({ summary: 'Obter detalhes de uma série recorrente' })
  getSeries(
    @CurrentUser('organizationId') organizationId: string,
    @Param('id') id: string
  ) {
    return this.appointmentsService.getAppointmentSeries(organizationId, id);
  }

  @Post('series/:id/extend/preview')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Pré-visualizar extensão de uma série recorrente existente',
  })
  previewExtendSeries(
    @CurrentUser('organizationId') organizationId: string,
    @Param('id') id: string,
    @Body() dto: PreviewExtendAppointmentSeriesDto
  ) {
    return this.appointmentsService.previewExtendAppointmentSeries(
      organizationId,
      id,
      dto
    );
  }

  @Post('series/:id/extend')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({
    summary: 'Estender série recorrente existente com novas sessões futuras',
  })
  extendSeries(
    @CurrentUser('organizationId') organizationId: string,
    @Param('id') id: string,
    @Body() dto: ExtendAppointmentSeriesDto
  ) {
    return this.appointmentsService.extendAppointmentSeries(
      organizationId,
      id,
      dto
    );
  }

  @Get()
  @ApiOperation({ summary: 'Listar agendamentos da organização' })
  listAppointments(
    @CurrentUser('organizationId') organizationId: string,
    @Query() filter: AppointmentFilterDto
  ) {
    return this.appointmentsService.listAppointments(organizationId, filter);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter detalhes de um agendamento' })
  findOne(
    @CurrentUser('organizationId') organizationId: string,
    @Param('id') id: string
  ) {
    return this.appointmentsService.findOne(organizationId, id);
  }

  @Post()
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Criar agendamento de cliente' })
  create(
    @CurrentUser('organizationId') organizationId: string,
    @Body() dto: CreateAppointmentDto
  ) {
    return this.appointmentsService.createAppointment(organizationId, dto);
  }

  @Patch(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Atualizar ou remarcar agendamento' })
  update(
    @CurrentUser('organizationId') organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentDto
  ) {
    return this.appointmentsService.updateAppointment(organizationId, id, dto);
  }

  @Patch(':id/status')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Atualizar status do agendamento' })
  updateStatus(
    @CurrentUser('organizationId') organizationId: string,
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentStatusDto
  ) {
    return this.appointmentsService.updateStatus(organizationId, id, dto);
  }

  @Patch(':id/participants/:participantId/status')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Atualizar status individual de um participante do agendamento' })
  updateParticipantStatus(
    @CurrentUser('organizationId') organizationId: string,
    @Param('id') id: string,
    @Param('participantId') participantId: string,
    @Body() dto: UpdateAppointmentParticipantStatusDto
  ) {
    return this.appointmentsService.updateParticipantStatus(
      organizationId,
      id,
      participantId,
      dto
    );
  }
}
