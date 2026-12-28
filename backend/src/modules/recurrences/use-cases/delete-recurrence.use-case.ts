import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountRecurrencesRepository,
  TransactionManager,
} from '../../../infrastructure/database';
import { RecurrenceAccountType } from '../../../infrastructure/database/prisma-client';

@Injectable()
export class DeleteRecurrenceUseCase {
  constructor(
    private readonly recurrencesRepository: AccountRecurrencesRepository,
    private readonly transactionManager: TransactionManager
  ) {}

  async execute(id: string, organizationId: string) {
    return this.transactionManager.run(async tx => {
      const series = await this.recurrencesRepository.findById(
        id,
        organizationId,
        tx
      );

      if (!series) {
        throw new NotFoundException('Série recorrente não encontrada');
      }

      await this.recurrencesRepository.lockSeriesRow(id, organizationId, tx);

      const settledCount =
        await this.recurrencesRepository.countSettledAccounts(
          id,
          organizationId,
          series.accountType,
          tx
        );

      if (settledCount > 0) {
        const settlementNoun =
          series.accountType === RecurrenceAccountType.PAYABLE
            ? 'pagamento registrado'
            : 'recebimento registrado';
        const pluralLabel =
          settledCount === 1
            ? `1 conta desta série já possui ${settlementNoun}`
            : `${settledCount} contas desta série já possuem ${settlementNoun}`;

        throw new ConflictException(
          `Não é possível excluir a série inteira porque ${pluralLabel}. Cancele a recorrência para remover apenas as contas futuras em aberto ou estorne as baixas antes de excluir a série.`
        );
      }

      const deletedAccountsCount =
        await this.recurrencesRepository.deleteSeriesAndAccounts(
          id,
          organizationId,
          series.accountType,
          tx
        );

      return { id, deletedAccountsCount };
    });
  }
}
