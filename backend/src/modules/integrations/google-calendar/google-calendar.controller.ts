import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { CalendarAccountType } from '../../../infrastructure/database/prisma-client';
import {
  CurrentUser,
  Public,
  SkipOrganizationCheck,
} from '../../../shared/decorators';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service';
import { CalendarReminderSyncService } from './calendar-reminder-sync.service';
import {
  BatchScheduleAccountCalendarRemindersDto,
  CreateConnectUrlDto,
  DisconnectGoogleCalendarDto,
  ScheduleAccountCalendarRemindersDto,
  UpdateGoogleCalendarPreferencesDto,
} from './dto/google-calendar.dto';

@ApiTags('Integrações — Google Calendar')
@Controller('integrations/google-calendar')
export class GoogleCalendarController {
  constructor(
    private readonly oauthService: GoogleCalendarOAuthService,
    private readonly syncService: CalendarReminderSyncService
  ) {}

  @Get('status')
  @SkipOrganizationCheck()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consulta status e preferências do Google Calendar do usuário' })
  async getStatus(@CurrentUser('sub') userId: string) {
    return this.oauthService.getStatus(userId);
  }

  @Post('connect-url')
  @SkipOrganizationCheck()
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Gera URL OAuth 2.0 + PKCE para conectar Google Calendar' })
  createConnectUrl(
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateConnectUrlDto
  ) {
    return this.oauthService.createConnectUrl(
      userId,
      dto.timeZone,
      dto.calendarName
    );
  }

  @Post('validate')
  @SkipOrganizationCheck()
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Valida a conexão no Google Calendar, executa auto-recuperação e reconcilia lembretes em aberto',
  })
  async validateConnection(@CurrentUser('sub') userId: string) {
    return this.syncService.validateAndReconcileConnection(userId);
  }

  @Get('callback')
  @Public()
  @SkipOrganizationCheck()
  @ApiOperation({ summary: 'Callback OAuth 2.0 do Google Calendar' })
  async handleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response
  ) {
    const { redirectUrl } = await this.oauthService.handleCallback({
      code,
      state,
      error,
    });
    return res.redirect(redirectUrl);
  }

  @Patch('preferences')
  @SkipOrganizationCheck()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza preferências padrão de lembretes do Google Calendar' })
  async updatePreferences(
    @CurrentUser('sub') userId: string,
    @Body() dto: UpdateGoogleCalendarPreferencesDto
  ) {
    return this.oauthService.updatePreferences(userId, dto);
  }

  @Delete('disconnect')
  @SkipOrganizationCheck()
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Desconecta o Google Calendar do usuário' })
  async disconnect(
    @CurrentUser('sub') userId: string,
    @Body() dto: DisconnectGoogleCalendarDto = {}
  ) {
    return this.oauthService.disconnect(userId, Boolean(dto?.removeFutureEvents));
  }

  @Post('accounts/:accountType/reminders/batch')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Adiciona lembretes no Google Calendar em lote para múltiplas contas existentes',
  })
  async scheduleAccountRemindersBatch(
    @Param('accountType') accountType: string,
    @Body() dto: BatchScheduleAccountCalendarRemindersDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('organizationId') organizationId: string
  ) {
    return this.syncService.scheduleForExistingAccountsBatch({
      userId,
      organizationId,
      accountType: this.parseAccountType(accountType),
      accountIds: dto.accountIds,
      reminderInput: dto,
    });
  }

  @Post('accounts/:accountType/:accountId/reminders')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Adiciona lembretes no Google Calendar para parcelas futuras em aberto de uma conta existente',
  })
  async scheduleAccountReminders(
    @Param('accountType') accountType: string,
    @Param('accountId') accountId: string,
    @Body() dto: ScheduleAccountCalendarRemindersDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('organizationId') organizationId: string
  ) {
    return this.syncService.scheduleForExistingAccount({
      userId,
      organizationId,
      accountType: this.parseAccountType(accountType),
      accountId,
      reminderInput: dto,
    });
  }

  @Delete('accounts/:accountType/:accountId/reminders')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Remove lembretes no Google Calendar de parcelas futuras em aberto de uma conta existente',
  })
  async removeAccountReminders(
    @Param('accountType') accountType: string,
    @Param('accountId') accountId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('organizationId') organizationId: string
  ) {
    return this.syncService.removeAccountReminders({
      userId,
      organizationId,
      accountType: this.parseAccountType(accountType),
      accountId,
    });
  }

  @Post('recurrences/:recurrenceId/subscription')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Inscreve o usuário autenticado na série recorrente para gerar lembretes no Google Calendar',
  })
  async subscribeRecurrence(
    @Param('recurrenceId') recurrenceId: string,
    @Body() dto: ScheduleAccountCalendarRemindersDto,
    @CurrentUser('sub') userId: string,
    @CurrentUser('organizationId') organizationId: string
  ) {
    return this.syncService.subscribeToRecurrence({
      userId,
      organizationId,
      recurrenceId,
      reminderInput: dto,
    });
  }

  @Delete('recurrences/:recurrenceId/subscription')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Cancela a inscrição do usuário na série recorrente e remove eventos futuros em aberto no Google Calendar',
  })
  async unsubscribeRecurrence(
    @Param('recurrenceId') recurrenceId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('organizationId') organizationId: string
  ) {
    return this.syncService.unsubscribeFromRecurrence({
      userId,
      organizationId,
      recurrenceId,
    });
  }

  @Post('recurrences/:recurrenceId/sync')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Sincroniza manualmente ocorrências futuras pendentes ou com falha de uma série recorrente assinada',
  })
  async syncRecurrencePending(
    @Param('recurrenceId') recurrenceId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('organizationId') organizationId: string
  ) {
    return this.syncService.syncRecurrencePendingReminders({
      userId,
      organizationId,
      recurrenceId,
    });
  }

  @Post('reminders/:id/retry')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reenvia manualmente um lembrete de parcela com falha' })
  async retryReminder(
    @Param('id') reminderId: string,
    @CurrentUser('sub') userId: string,
    @CurrentUser('organizationId') organizationId: string
  ) {
    return this.syncService.retryReminder(reminderId, userId, organizationId);
  }

  private parseAccountType(raw: string): CalendarAccountType {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'payable') return CalendarAccountType.PAYABLE;
    if (normalized === 'receivable') return CalendarAccountType.RECEIVABLE;
    throw new BadRequestException(
      'Tipo de conta inválido. Use "payable" ou "receivable".'
    );
  }
}
