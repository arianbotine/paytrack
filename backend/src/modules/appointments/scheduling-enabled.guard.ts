import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { OrganizationsRepository } from '../../infrastructure/database';

/**
 * Bloqueia o acesso aos endpoints de agendamentos quando a feature toggle
 * `schedulingEnabled` estiver desativada para a organização autenticada.
 */
@Injectable()
export class SchedulingEnabledGuard implements CanActivate {
  constructor(
    private readonly organizationsRepository: OrganizationsRepository
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const organizationId: string | undefined = request.user?.organizationId;

    if (!organizationId) {
      throw new ForbiddenException(
        'Organização não identificada no contexto autenticado'
      );
    }

    const organization =
      await this.organizationsRepository.findById(organizationId);

    if (!organization?.schedulingEnabled) {
      throw new ForbiddenException(
        'O módulo de agendamentos não está ativado para esta organização'
      );
    }

    return true;
  }
}
