import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../infrastructure/database/prisma-client';
import { CurrentUser, Roles } from '../../shared/decorators';
import { SystemAdminGuard } from '../../shared/guards';
import {
  AdminCreateInviteCodeDto,
  CreateInviteCodeDto,
  ListAdminInviteCodesQueryDto,
} from './dto/invite-code.dto';
import { InviteCodesService } from './invite-codes.service';

@ApiTags('Códigos de Acesso')
@ApiBearerAuth()
@Controller('users/invite-codes')
@Roles(UserRole.OWNER)
export class UserInviteCodesController {
  constructor(private readonly inviteCodesService: InviteCodesService) {}

  @Post()
  @ApiOperation({ summary: 'Gerar código de acesso para a organização ativa' })
  async create(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') userId: string,
    @Body() dto: CreateInviteCodeDto
  ) {
    return this.inviteCodesService.createForOrganization(
      organizationId,
      userId,
      dto
    );
  }

  @Get()
  @ApiOperation({ summary: 'Listar códigos de acesso da organização ativa' })
  async list(@CurrentUser('organizationId') organizationId: string) {
    return this.inviteCodesService.listByOrganization(organizationId);
  }

  @Get('capacity')
  @ApiOperation({
    summary: 'Obter resumo de capacidade de usuários e convites da organização',
  })
  async getCapacity(@CurrentUser('organizationId') organizationId: string) {
    return this.inviteCodesService.getOrganizationCapacity(organizationId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Revogar código de acesso da organização ativa' })
  async revoke(
    @Param('id') id: string,
    @CurrentUser('organizationId') organizationId: string
  ) {
    return this.inviteCodesService.revokeForOrganization(id, organizationId);
  }
}

@ApiTags('Admin - Códigos de Acesso')
@ApiBearerAuth()
@Controller('admin/invite-codes')
@UseGuards(SystemAdminGuard)
export class AdminInviteCodesController {
  constructor(private readonly inviteCodesService: InviteCodesService) {}

  @Post()
  @ApiOperation({
    summary:
      '[Admin] Gerar código de acesso para ingresso ou criação de organização',
  })
  async create(
    @CurrentUser('sub') userId: string,
    @Body() dto: AdminCreateInviteCodeDto
  ) {
    return this.inviteCodesService.createAsAdmin(userId, dto);
  }

  @Get()
  @ApiOperation({ summary: '[Admin] Listar códigos de acesso do sistema' })
  async list(@Query() query: ListAdminInviteCodesQueryDto) {
    return this.inviteCodesService.listAll(query.organizationId, query.purpose);
  }

  @Delete(':id')
  @ApiOperation({ summary: '[Admin] Revogar código de acesso' })
  async revoke(@Param('id') id: string) {
    return this.inviteCodesService.revokeAsAdmin(id);
  }
}
