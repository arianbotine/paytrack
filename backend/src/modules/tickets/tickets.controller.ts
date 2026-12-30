import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../shared/decorators';
import { SystemAdminGuard } from '../../shared/guards';
import { JwtPayload } from '../auth/dto/auth.dto';
import {
  AdminFinalResponseTicketDto,
  AdminRespondTicketDto,
  CloseTicketDto,
  CreateTicketDto,
  ListAdminTicketsQueryDto,
  ListUserTicketsQueryDto,
  ReplyTicketDto,
} from './dto/ticket.dto';
import { TicketsService } from './tickets.service';

@ApiTags('Tickets')
@ApiBearerAuth()
@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Post()
  @ApiOperation({ summary: 'Abrir um novo ticket de suporte pessoal' })
  createTicket(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateTicketDto
  ) {
    return this.ticketsService.createTicket(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar tickets pessoais do usuário autenticado' })
  listMyTickets(
    @CurrentUser() user: JwtPayload,
    @Query() query: ListUserTicketsQueryDto
  ) {
    return this.ticketsService.listUserTickets(user, query);
  }

  @Get('summary')
  @ApiOperation({
    summary: 'Obter resumo de pendências dos tickets do usuário autenticado',
  })
  getMySummary(@CurrentUser() user: JwtPayload) {
    return this.ticketsService.getUserSummary(user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obter detalhes e protocolo de um ticket pessoal' })
  getMyTicketById(
    @CurrentUser() user: JwtPayload,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string
  ) {
    return this.ticketsService.getUserTicketById(user, id);
  }

  @Post(':id/reply')
  @ApiOperation({
    summary: 'Enviar réplica única quando o ticket aguarda esclarecimento',
  })
  replyToTicket(
    @CurrentUser() user: JwtPayload,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReplyTicketDto
  ) {
    return this.ticketsService.replyToTicket(user, id, dto);
  }

  @Post(':id/close')
  @ApiOperation({
    summary: 'Encerrar voluntariamente um ticket próprio antes da decisão administrativa',
  })
  closeTicket(
    @CurrentUser() user: JwtPayload,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CloseTicketDto
  ) {
    return this.ticketsService.closeTicket(user, id, dto);
  }
}

@ApiTags('Admin - Tickets')
@ApiBearerAuth()
@Controller('admin/tickets')
@UseGuards(SystemAdminGuard)
export class AdminTicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  @ApiOperation({ summary: '[Admin] Listar tickets para triagem' })
  listAdminTickets(@Query() query: ListAdminTicketsQueryDto) {
    return this.ticketsService.listAdminTickets(query);
  }

  @Get('summary')
  @ApiOperation({ summary: '[Admin] Obter resumo da fila de tickets' })
  getAdminSummary() {
    return this.ticketsService.getAdminSummary();
  }

  @Get(':id')
  @ApiOperation({ summary: '[Admin] Obter detalhes completos de um ticket' })
  getAdminTicketById(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string
  ) {
    return this.ticketsService.getAdminTicketById(id);
  }

  @Post(':id/respond')
  @ApiOperation({
    summary:
      '[Admin] Enviar 1ª resposta (pedir esclarecimento ou decidir e encerrar)',
  })
  respond(
    @CurrentUser() admin: JwtPayload,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AdminRespondTicketDto
  ) {
    return this.ticketsService.adminRespond(admin, id, dto);
  }

  @Post(':id/final-response')
  @ApiOperation({
    summary: '[Admin] Enviar tréplica final com decisão obrigatória e encerrar',
  })
  finalResponse(
    @CurrentUser() admin: JwtPayload,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: AdminFinalResponseTicketDto
  ) {
    return this.ticketsService.adminFinalResponse(admin, id, dto);
  }
}
