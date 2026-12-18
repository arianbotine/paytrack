import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { JwtPayload } from '../../modules/auth/dto/auth.dto';
import { UsersRepository } from '../../infrastructure/database';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly usersRepository: UsersRepository
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    if (request.method === 'OPTIONS') {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }
    const token = this.extractTokenFromHeader(request);

    if (!token) {
      throw new UnauthorizedException('Token não fornecido');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Token inválido ou expirado');
    }

    const sessionState = await this.usersRepository.findAuthSessionState(
      payload.sub,
      payload.organizationId
    );

    if (!sessionState || !sessionState.isActive) {
      throw new UnauthorizedException('Usuário inativo ou não encontrado');
    }

    const membership = sessionState.organizationMembership;
    const isMembershipActive = Boolean(
      membership && membership.isActive && membership.organization.isActive
    );

    request['user'] = {
      ...payload,
      isSystemAdmin: sessionState.isSystemAdmin,
      role:
        !sessionState.isSystemAdmin && isMembershipActive && membership
          ? membership.role
          : payload.role,
    };

    if (payload.organizationId && !sessionState.isSystemAdmin) {
      request['organizationMembershipActive'] = isMembershipActive;
    }

    return true;
  }

  private extractTokenFromHeader(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }
}
