import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { UserRole } from '../../infrastructure/database/prisma-client';
import {
  OrganizationsRepository,
  RefreshSessionsRepository,
  TransactionManager,
  UpdateUserData,
  UserOrganizationsRepository,
  UsersRepository,
} from '../../infrastructure/database';
import {
  CreateUserDto,
  UpdateProfileDto,
  UpdateSystemUserDto,
  UpdateUserDto,
} from './dto/user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly userOrganizationsRepository: UserOrganizationsRepository,
    private readonly organizationsRepository: OrganizationsRepository,
    private readonly refreshSessionsRepository: RefreshSessionsRepository,
    private readonly transactionManager: TransactionManager
  ) {}

  async findAll(organizationId: string) {
    const userOrganizations =
      await this.userOrganizationsRepository.findAllByOrganization(
        organizationId
      );

    return userOrganizations.map(uo => ({
      id: uo.user.id,
      email: uo.user.email,
      name: uo.user.name,
      role: uo.role,
      isSystemAdmin: uo.user.isSystemAdmin,
      isActive: uo.isActive && uo.user.isActive,
      lastLoginAt: uo.user.lastLoginAt,
      createdAt: uo.user.createdAt,
      updatedAt: uo.user.updatedAt,
    }));
  }

  async findOne(id: string, organizationId: string) {
    const userOrganization =
      await this.userOrganizationsRepository.findByUserAndOrganizationWithUser(
        id,
        organizationId
      );

    if (!userOrganization) {
      throw new NotFoundException('Usuário não encontrado nesta organização');
    }

    return {
      id: userOrganization.user.id,
      email: userOrganization.user.email,
      name: userOrganization.user.name,
      role: userOrganization.role,
      isSystemAdmin: userOrganization.user.isSystemAdmin,
      isActive: userOrganization.isActive && userOrganization.user.isActive,
      createdAt: userOrganization.user.createdAt,
      updatedAt: userOrganization.user.updatedAt,
    };
  }

  async create(
    organizationId: string,
    createDto: CreateUserDto,
    currentUserRole?: UserRole
  ) {
    if (
      currentUserRole === UserRole.ADMIN &&
      createDto.role === UserRole.OWNER
    ) {
      throw new ForbiddenException(
        'Apenas proprietários podem gerenciar o papel OWNER'
      );
    }

    const existingUser = await this.usersRepository.findByEmail(
      createDto.email
    );

    if (existingUser) {
      throw new ConflictException('Email já cadastrado no sistema');
    }

    const hashedPassword = await bcrypt.hash(createDto.password, 10);

    const result = await this.transactionManager.run(async tx => {
      const user = await this.usersRepository.create(
        {
          email: createDto.email,
          password: hashedPassword,
          name: createDto.name,
        },
        tx
      );

      const userOrg = await this.userOrganizationsRepository.create(
        {
          userId: user.id,
          organizationId,
          role: createDto.role,
        },
        tx
      );

      return { user, role: userOrg.role };
    });

    return {
      id: result.user.id,
      email: result.user.email,
      name: result.user.name,
      role: result.role,
      isSystemAdmin: result.user.isSystemAdmin,
      isActive: result.user.isActive,
      createdAt: result.user.createdAt,
      updatedAt: result.user.updatedAt,
    };
  }

  async update(
    id: string,
    organizationId: string,
    updateDto: UpdateUserDto,
    currentUserRole?: UserRole
  ) {
    const userOrg =
      await this.userOrganizationsRepository.findByUserAndOrganizationWithUser(
        id,
        organizationId
      );

    if (!userOrg) {
      throw new NotFoundException('Usuário não encontrado nesta organização');
    }

    if (userOrg.user.isSystemAdmin) {
      throw new ForbiddenException(
        'Não é permitido alterar um administrador do sistema'
      );
    }

    if (
      currentUserRole === UserRole.ADMIN &&
      (userOrg.role === UserRole.OWNER || updateDto.role === UserRole.OWNER)
    ) {
      throw new ForbiddenException(
        'Apenas proprietários podem gerenciar o papel OWNER'
      );
    }

    const membershipData: { role?: UserRole; isActive?: boolean } = {};

    if (updateDto.role !== undefined) {
      membershipData.role = updateDto.role;
    }
    if (updateDto.isActive !== undefined) {
      membershipData.isActive = updateDto.isActive;
    }

    const updatedMembership =
      Object.keys(membershipData).length > 0
        ? await this.userOrganizationsRepository.updateMembership(
            id,
            organizationId,
            membershipData
          )
        : userOrg;

    return {
      id: userOrg.user.id,
      email: userOrg.user.email,
      name: userOrg.user.name,
      role: updatedMembership.role,
      isSystemAdmin: userOrg.user.isSystemAdmin,
      isActive: updatedMembership.isActive && userOrg.user.isActive,
      createdAt: userOrg.user.createdAt,
      updatedAt: userOrg.user.updatedAt,
    };
  }

  async remove(
    id: string,
    organizationId: string,
    currentUserId: string,
    currentUserRole?: UserRole
  ) {
    if (id === currentUserId) {
      throw new ConflictException('Você não pode excluir seu próprio usuário');
    }

    const userOrg =
      await this.userOrganizationsRepository.findByUserAndOrganizationWithUser(
        id,
        organizationId
      );

    if (!userOrg) {
      throw new NotFoundException('Usuário não encontrado nesta organização');
    }

    if (userOrg.user.isSystemAdmin) {
      throw new ForbiddenException(
        'Não é permitido remover um administrador do sistema'
      );
    }

    if (currentUserRole === UserRole.ADMIN && userOrg.role === UserRole.OWNER) {
      throw new ForbiddenException(
        'Apenas proprietários podem gerenciar o papel OWNER'
      );
    }

    await this.userOrganizationsRepository.delete(id, organizationId);

    return {
      id: userOrg.user.id,
      email: userOrg.user.email,
      name: userOrg.user.name,
      role: userOrg.role,
    };
  }

  async updateProfile(userId: string, updateDto: UpdateProfileDto) {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    if (updateDto.email) {
      const existingUser = await this.usersRepository.findByEmailExcludingId(
        updateDto.email,
        userId
      );

      if (existingUser) {
        throw new ConflictException('Email já cadastrado no sistema');
      }
    }

    const userData: UpdateUserData = {};

    if (updateDto.email) userData.email = updateDto.email;
    if (updateDto.name) userData.name = updateDto.name;

    return this.usersRepository.update(userId, userData);
  }

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto) {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    if (!user.password) {
      throw new BadRequestException(
        'Sua conta foi criada via Google. Defina uma senha através do suporte.'
      );
    }

    const isPasswordValid = await bcrypt.compare(
      changePasswordDto.currentPassword,
      user.password
    );

    if (!isPasswordValid) {
      throw new BadRequestException('Senha atual incorreta');
    }

    const hashedPassword = await bcrypt.hash(changePasswordDto.newPassword, 10);
    await this.usersRepository.updatePassword(userId, hashedPassword);
    await this.refreshSessionsRepository.revokeAllForUser(userId);

    return { message: 'Senha alterada com sucesso' };
  }

  async createSystemUser(createDto: CreateUserDto) {
    const existingUser = await this.usersRepository.findByEmail(
      createDto.email
    );

    if (existingUser) {
      throw new ConflictException('Email já cadastrado no sistema');
    }

    const hashedPassword = await bcrypt.hash(createDto.password, 10);

    return this.usersRepository.create({
      email: createDto.email,
      password: hashedPassword,
      name: createDto.name,
      isSystemAdmin: false,
    });
  }

  async updateSystemUser(
    userId: string,
    updateDto: UpdateSystemUserDto,
    currentUserId?: string
  ) {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    if (updateDto.isActive === false) {
      if (currentUserId && userId === currentUserId) {
        throw new ConflictException(
          'Você não pode inativar seu próprio usuário'
        );
      }

      if (user.isSystemAdmin && user.isActive) {
        const activeAdminsCount =
          await this.usersRepository.countActiveSystemAdmins();

        if (activeAdminsCount <= 1) {
          throw new ConflictException(
            'Não é possível inativar o último administrador do sistema ativo'
          );
        }
      }
    }

    if (updateDto.email) {
      const existingUser = await this.usersRepository.findByEmailExcludingId(
        updateDto.email,
        userId
      );

      if (existingUser) {
        throw new ConflictException('Email já cadastrado no sistema');
      }
    }

    const userData: UpdateUserData = {};
    if (updateDto.email !== undefined) userData.email = updateDto.email;
    if (updateDto.name !== undefined) userData.name = updateDto.name;
    if (updateDto.password !== undefined) {
      userData.password = await bcrypt.hash(updateDto.password, 10);
    }
    if (updateDto.isActive !== undefined) {
      userData.isActive = updateDto.isActive;
    }

    const updated = await this.usersRepository.update(userId, userData);

    if (updateDto.isActive === false) {
      await this.refreshSessionsRepository.revokeAllForUser(userId);
    }

    return updated;
  }

  async deleteSystemUser(userId: string, currentUserId: string) {
    if (userId === currentUserId) {
      throw new ConflictException('Você não pode excluir seu próprio usuário');
    }

    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    if (user.isSystemAdmin) {
      throw new ForbiddenException(
        'Usuários administradores do sistema não podem ser excluídos'
      );
    }

    await this.transactionManager.run(async tx => {
      await this.usersRepository.delete(user.id, tx);
    });

    return {
      id: user.id,
      email: user.email,
      name: user.name,
    };
  }

  async associateUserWithOrganization(
    userId: string,
    organizationId: string,
    role: UserRole
  ) {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    const organization =
      await this.organizationsRepository.findById(organizationId);

    if (!organization) {
      throw new NotFoundException('Organização não encontrada');
    }

    const existing =
      await this.userOrganizationsRepository.findByUserAndOrganization(
        userId,
        organizationId
      );

    if (existing) {
      throw new ConflictException('Usuário já associado a esta organização');
    }

    const userOrg = await this.userOrganizationsRepository.createWithRelations({
      userId,
      organizationId,
      role,
    });

    return {
      id: userOrg.user.id,
      email: userOrg.user.email,
      name: userOrg.user.name,
      role: userOrg.role,
      isSystemAdmin: userOrg.user.isSystemAdmin,
      isActive: userOrg.isActive && userOrg.user.isActive,
      organization: {
        id: userOrg.organization.id,
        name: userOrg.organization.name,
      },
    };
  }

  async dissociateUserFromOrganization(userId: string, organizationId: string) {
    const userOrg =
      await this.userOrganizationsRepository.findByUserAndOrganizationWithFullEntities(
        userId,
        organizationId
      );

    if (!userOrg) {
      throw new NotFoundException(
        'Associação não encontrada entre usuário e organização'
      );
    }

    await this.userOrganizationsRepository.delete(userId, organizationId);

    return {
      id: userOrg.user.id,
      email: userOrg.user.email,
      name: userOrg.user.name,
      organization: {
        id: userOrg.organization.id,
        name: userOrg.organization.name,
      },
    };
  }

  async getAllUsers() {
    const users = await this.usersRepository.findAllWithOrganizations();

    return users.map(user => ({
      id: user.id,
      email: user.email,
      name: user.name,
      isSystemAdmin: user.isSystemAdmin,
      isActive: user.isActive,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      organizations: user.organizations.map(uo => ({
        id: uo.organization.id,
        name: uo.organization.name,
        role: uo.role,
      })),
    }));
  }
}
