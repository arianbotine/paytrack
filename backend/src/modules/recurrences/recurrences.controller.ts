import { Controller, Delete, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../infrastructure/database/prisma-client';
import { CurrentUser, Roles } from '../../shared/decorators';
import { CancelRecurrenceUseCase } from './use-cases/cancel-recurrence.use-case';
import { DeleteRecurrenceUseCase } from './use-cases/delete-recurrence.use-case';

@ApiTags('Recorrências')
@ApiBearerAuth()
@Controller('recurrences')
export class RecurrencesController {
  constructor(
    private readonly cancelRecurrenceUseCase: CancelRecurrenceUseCase,
    private readonly deleteRecurrenceUseCase: DeleteRecurrenceUseCase
  ) {}

  @Post(':id/cancel')
  @Roles(UserRole.OWNER, UserRole.ADMIN, UserRole.ACCOUNTANT)
  @ApiOperation({
    summary:
      'Cancelar recorrência permanentemente e remover contas futuras em aberto',
  })
  async cancel(
    @Param('id') id: string,
    @CurrentUser('organizationId') organizationId: string
  ) {
    return this.cancelRecurrenceUseCase.execute(id, organizationId);
  }

  @Delete(':id')
  @Roles(UserRole.OWNER, UserRole.ADMIN)
  @ApiOperation({
    summary:
      'Excluir série recorrente e todas as suas contas quando não houver baixas vinculadas',
  })
  async remove(
    @Param('id') id: string,
    @CurrentUser('organizationId') organizationId: string
  ) {
    return this.deleteRecurrenceUseCase.execute(id, organizationId);
  }
}
