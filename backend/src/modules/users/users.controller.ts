import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import {
  CreateUserDto,
  UpdateUserDto,
  UpdateProfileDto,
  AssociateUserDto,
  UpdateSystemUserDto,
} from './dto/user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CurrentUser, Roles } from '../../shared/decorators';
import { SystemAdminGuard } from '../../shared/guards';
import { UserRole } from '../../infrastructure/database/prisma-client';

@ApiTags('Usuários')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Listar todos os usuários da organização' })
  async findAll(@CurrentUser('organizationId') organizationId: string) {
    return this.usersService.findAll(organizationId);
  }

  @Patch('me')
  @ApiOperation({ summary: 'Atualizar perfil do usuário logado' })
  async updateMyProfile(
    @CurrentUser('sub') userId: string,
    @Body() updateDto: UpdateProfileDto
  ) {
    return this.usersService.updateProfile(userId, updateDto);
  }

  @Patch('me/password')
  @ApiOperation({ summary: 'Alterar senha do usuário logado' })
  async changePassword(
    @CurrentUser('sub') userId: string,
    @Body() changePasswordDto: ChangePasswordDto
  ) {
    return this.usersService.changePassword(userId, changePasswordDto);
  }

  @Get(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Obter usuário por ID' })
  async findOne(
    @Param('id') id: string,
    @CurrentUser('organizationId') organizationId: string
  ) {
    return this.usersService.findOne(id, organizationId);
  }

  @Post()
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Criar novo usuário na organização' })
  async create(
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('role') currentUserRole: UserRole,
    @Body() createDto: CreateUserDto
  ) {
    return this.usersService.create(organizationId, createDto, currentUserRole);
  }

  @Patch(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Atualizar vínculo do usuário na organização' })
  async update(
    @Param('id') id: string,
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('role') currentUserRole: UserRole,
    @Body() updateDto: UpdateUserDto
  ) {
    return this.usersService.update(
      id,
      organizationId,
      updateDto,
      currentUserRole
    );
  }

  @Delete(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({ summary: 'Remover usuário da organização' })
  async remove(
    @Param('id') id: string,
    @CurrentUser('organizationId') organizationId: string,
    @CurrentUser('sub') currentUserId: string,
    @CurrentUser('role') currentUserRole: UserRole
  ) {
    return this.usersService.remove(
      id,
      organizationId,
      currentUserId,
      currentUserRole
    );
  }
}

// System Admin endpoints
@ApiTags('Admin - Usuários')
@ApiBearerAuth()
@Controller('admin/users')
@UseGuards(SystemAdminGuard)
export class AdminUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: '[Admin] Listar todos os usuários do sistema' })
  async getAllUsers() {
    return this.usersService.getAllUsers();
  }

  @Post()
  @ApiOperation({ summary: '[Admin] Criar usuário sem organização' })
  async createUser(@Body() createDto: CreateUserDto) {
    return this.usersService.createSystemUser(createDto);
  }

  @Patch(':userId')
  @ApiOperation({ summary: '[Admin] Atualizar usuário' })
  async updateUser(
    @Param('userId') userId: string,
    @Body() updateDto: UpdateSystemUserDto,
    @CurrentUser('sub') currentUserId: string
  ) {
    return this.usersService.updateSystemUser(userId, updateDto, currentUserId);
  }

  @Delete(':userId')
  @ApiOperation({
    summary: '[Admin] Excluir permanentemente usuário do sistema',
  })
  async deleteUser(
    @Param('userId') userId: string,
    @CurrentUser('sub') currentUserId: string
  ) {
    return this.usersService.deleteSystemUser(userId, currentUserId);
  }

  @Post(':userId/organizations/:organizationId')
  @ApiOperation({ summary: '[Admin] Associar usuário a organização' })
  async associateUser(
    @Param('userId') userId: string,
    @Param('organizationId') organizationId: string,
    @Body() dto: AssociateUserDto
  ) {
    return this.usersService.associateUserWithOrganization(
      userId,
      organizationId,
      dto.role
    );
  }

  @Delete(':userId/organizations/:organizationId')
  @ApiOperation({ summary: '[Admin] Desassociar usuário de organização' })
  async dissociateUser(
    @Param('userId') userId: string,
    @Param('organizationId') organizationId: string
  ) {
    return this.usersService.dissociateUserFromOrganization(
      userId,
      organizationId
    );
  }
}
