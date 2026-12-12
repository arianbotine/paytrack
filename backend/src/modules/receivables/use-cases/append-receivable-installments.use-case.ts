import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import {
  CreateReceivableInstallmentData,
  ReceivableInstallmentsRepository,
  ReceivablesRepository,
  TransactionManager,
} from '../../../infrastructure/database';
import { AppendReceivableInstallmentsDto } from '../dto/receivable.dto';
import { calculateInstallmentAmountsFromCents } from '../../../shared/utils/account.utils';
import { parseDateOnly } from '../../../shared/utils/date.utils';

@Injectable()
export class AppendReceivableInstallmentsUseCase {
  constructor(
    private readonly receivablesRepository: ReceivablesRepository,
    private readonly receivableInstallmentsRepository: ReceivableInstallmentsRepository,
    private readonly transactionManager: TransactionManager
  ) {}

  async execute(
    receivableId: string,
    organizationId: string,
    dto: AppendReceivableInstallmentsDto
  ) {
    if (dto.dueDates.length !== dto.installmentCount) {
      throw new BadRequestException(
        `dueDates deve conter exatamente ${dto.installmentCount} datas`
      );
    }

    let amounts: Decimal[];
    try {
      amounts = calculateInstallmentAmountsFromCents(
        dto.amountCents,
        dto.installmentCount
      );
    } catch {
      throw new BadRequestException(
        'O valor deve ser suficiente para gerar parcelas de pelo menos R$ 0,01'
      );
    }

    return this.transactionManager.run(async tx => {
      await this.receivablesRepository.lockForUpdate(
        receivableId,
        organizationId,
        tx
      );

      const receivable =
        await this.receivablesRepository.findByIdWithInstallments(
          receivableId,
          organizationId,
          tx
        );

      if (!receivable) {
        throw new NotFoundException('Conta a receber não encontrada');
      }

      const hasOpenInstallment = receivable.installments.some(
        installment =>
          installment.status !== AccountStatus.PAID &&
          installment.amount.greaterThan(installment.receivedAmount)
      );
      if (receivable.status === AccountStatus.PAID || !hasOpenInstallment) {
        throw new BadRequestException(
          'Só é possível adicionar parcelas a uma conta com saldo em aberto'
        );
      }

      const lastDueDate = receivable.installments.reduce<Date | null>(
        (latest, installment) =>
          !latest || installment.dueDate > latest
            ? installment.dueDate
            : latest,
        null
      );
      const dueDates = dto.dueDates.map(parseDateOnly);
      if (lastDueDate && dueDates[0] <= lastDueDate) {
        throw new BadRequestException(
          'A primeira nova parcela deve vencer após o último vencimento existente'
        );
      }

      const lastInstallmentNumber = receivable.installments.reduce(
        (maximum, installment) =>
          Math.max(maximum, installment.installmentNumber),
        0
      );
      const totalInstallments = lastInstallmentNumber + dto.installmentCount;
      if (totalInstallments > 120) {
        throw new BadRequestException(
          'A conta não pode ter mais de 120 parcelas'
        );
      }

      const addedAmount = amounts.reduce(
        (sum, amount) => sum.plus(amount),
        new Decimal(0)
      );
      const totalAmount = receivable.installments
        .reduce(
          (sum, installment) => sum.plus(installment.amount),
          new Decimal(0)
        )
        .plus(addedAmount);
      const maximumAccountAmount = new Decimal('9999999999999.99');
      if (totalAmount.greaterThan(maximumAccountAmount)) {
        throw new BadRequestException(
          'O novo total excede o limite financeiro permitido'
        );
      }

      await this.receivableInstallmentsRepository.updateTotalInstallmentsByReceivable(
        receivableId,
        totalInstallments,
        tx
      );
      await this.receivableInstallmentsRepository.createMany(
        amounts.map(
          (amount, index): CreateReceivableInstallmentData => ({
            receivableId,
            organizationId,
            installmentNumber: lastInstallmentNumber + index + 1,
            totalInstallments,
            amount,
            receivedAmount: new Decimal(0),
            dueDate: dueDates[index],
            status: AccountStatus.PENDING,
          })
        ),
        tx
      );

      return this.receivablesRepository.updateWithInstallments(
        receivableId,
        { amount: totalAmount, totalInstallments },
        tx
      );
    });
  }
}
