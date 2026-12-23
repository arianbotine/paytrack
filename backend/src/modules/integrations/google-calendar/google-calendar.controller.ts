import {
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
import {
  CurrentUser,
  Public,
  SkipOrganizationCheck,
} from '../../../shared/decorators';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service';
import { CalendarReminderSyncService } from './calendar-reminder-sync.service';
import {
  CreateConnectUrlDto,
  DisconnectGoogleCalendarDto,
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
    return this.oauthService.createConnectUrl(userId, dto.timeZone);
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
}
