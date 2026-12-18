import { BadRequestException, Injectable } from '@nestjs/common';
import {
  AccountStatus,
  Decimal,
} from '../../../infrastructure/database/prisma-client';
import {
  PayableInstallmentItemsRepository,
  PayableInstallmentsRepository,
  PayablesRepository,
  ReceivableInstallmentsRepository,
  ReceivablesRepository,
  TransactionContext,
} from '../../../infrastructure/database';
import { MONEY_COMPARISON_THRESHOLD } from '../../../shared/constants';
import { MoneyUtils } from '../../../shared/utils/money.utils';

/**
 * Serviço de domínio para gerenciar atualizações de saldo de parcelas e contas principais.
 */
@Injectable()
export class InstallmentBalanceManager {
  constructor(
    private readonly payablesRepository: PayablesRepository,
    private readonly payableInstallmentsRepository: PayableInstallmentsRepository,
    private readonly payableInstallmentItemsRepository: PayableInstallmentItemsRepository,
    private readonly receivablesRepository: ReceivablesRepository,
    private readonly receivableInstallmentsRepository: ReceivableInstallmentsRepository
  ) {}

  private roundCurrency(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private validateAmountDoesNotExceedRemaining(
    amountToAdd: number,
    remainingAmount: number,
    accountType: 'pagar' | 'receber'
  ): void {
    if (amountToAdd - remainingAmount > MONEY_COMPARISON_THRESHOLD) {
      throw new BadRequestException(
        `O valor informado excede o valor restante da parcela a ${accountType}. Máximo permitido: ${remainingAmount.toFixed(2)}`
      );
    }
  }

  calculateInstallmentStatus(
    paidOrReceivedAmount: number,
    totalAmount: number
  ): AccountStatus {
    const threshold = 0.01;

    if (paidOrReceivedAmount >= totalAmount - threshold) {
      return AccountStatus.PAID;
    } else if (paidOrReceivedAmount > 0) {
      return AccountStatus.PARTIAL;
    }

    return AccountStatus.PENDING;
  }

  async updatePayableInstallmentBalance(
    tx: TransactionContext | undefined,
    installmentId: string,
    amountToAdd: number,
    options?: {
      allowOverpaymentAdjustment?: boolean;
      adjustInstallmentAmount?: boolean;
      organizationId?: string;
    }
  ): Promise<void> {
    const installment = await this.payableInstallmentsRepository.findById(
      installmentId,
      tx
    );

    if (!installment) {
      throw new BadRequestException('Parcela de conta a pagar não encontrada');
    }

    const allowOverpayment = Boolean(
      options?.allowOverpaymentAdjustment || options?.adjustInstallmentAmount
    );
    const currentAmount = Number(installment.amount);
    const remainingAmount = Math.max(
      0,
      currentAmount - Number(installment.paidAmount)
    );
    if (!allowOverpayment) {
      this.validateAmountDoesNotExceedRemaining(
        amountToAdd,
        remainingAmount,
        'pagar'
      );
    }

    let nextInstallmentAmount = currentAmount;
    const nextPaidAmount = this.roundCurrency(
      Number(installment.paidAmount) + amountToAdd
    );

    if (options?.adjustInstallmentAmount) {
      nextInstallmentAmount = nextPaidAmount;

      if (currentAmount - nextInstallmentAmount > MONEY_COMPARISON_THRESHOLD) {
        if (!options.organizationId) {
          throw new BadRequestException(
            'Organização obrigatória para validar itens detalhados da parcela'
          );
        }

        const itemsTotal =
          await this.payableInstallmentItemsRepository.sumAmountByInstallment(
            installmentId,
            options.organizationId,
            undefined,
            tx
          );

        if (itemsTotal - nextInstallmentAmount > MONEY_COMPARISON_THRESHOLD) {
          throw new BadRequestException(
            'O valor da parcela não pode ser menor que a soma dos itens detalhados'
          );
        }
      }
    } else if (
      options?.allowOverpaymentAdjustment &&
      nextPaidAmount > nextInstallmentAmount
    ) {
      nextInstallmentAmount = nextPaidAmount;
    }

    const newStatus = options?.adjustInstallmentAmount
      ? AccountStatus.PAID
      : this.calculateInstallmentStatus(nextPaidAmount, nextInstallmentAmount);

    await this.payableInstallmentsRepository.update(
      installmentId,
      {
        amount: MoneyUtils.toDecimal(nextInstallmentAmount),
        paidAmount: MoneyUtils.toDecimal(nextPaidAmount),
        status: newStatus,
      },
      tx
    );

    await this.updatePayableAccountStatus(tx, installment.payableId);
  }

  async updateReceivableInstallmentBalance(
    tx: TransactionContext | undefined,
    installmentId: string,
    amountToAdd: number,
    options?: {
      allowOverpaymentAdjustment?: boolean;
      adjustInstallmentAmount?: boolean;
    }
  ): Promise<void> {
    const installment = await this.receivableInstallmentsRepository.findById(
      installmentId,
      tx
    );

    if (!installment) {
      throw new BadRequestException(
        'Parcela de conta a receber não encontrada'
      );
    }

    const allowOverpayment = Boolean(
      options?.allowOverpaymentAdjustment || options?.adjustInstallmentAmount
    );
    const currentAmount = Number(installment.amount);
    const remainingAmount = Math.max(
      0,
      currentAmount - Number(installment.receivedAmount)
    );
    if (!allowOverpayment) {
      this.validateAmountDoesNotExceedRemaining(
        amountToAdd,
        remainingAmount,
        'receber'
      );
    }

    let nextInstallmentAmount = currentAmount;
    const nextReceivedAmount = this.roundCurrency(
      Number(installment.receivedAmount) + amountToAdd
    );

    if (options?.adjustInstallmentAmount) {
      nextInstallmentAmount = nextReceivedAmount;
    } else if (
      options?.allowOverpaymentAdjustment &&
      nextReceivedAmount > nextInstallmentAmount
    ) {
      nextInstallmentAmount = nextReceivedAmount;
    }

    const newStatus = options?.adjustInstallmentAmount
      ? AccountStatus.PAID
      : this.calculateInstallmentStatus(
          nextReceivedAmount,
          nextInstallmentAmount
        );

    await this.receivableInstallmentsRepository.update(
      installmentId,
      {
        amount: MoneyUtils.toDecimal(nextInstallmentAmount),
        receivedAmount: MoneyUtils.toDecimal(nextReceivedAmount),
        status: newStatus,
      },
      tx
    );

    await this.updateReceivableAccountStatus(tx, installment.receivableId);
  }

  private async updatePayableAccountStatus(
    tx: TransactionContext | undefined,
    payableId: string
  ): Promise<void> {
    const installments =
      await this.payableInstallmentsRepository.findByPayableId(
        payableId,
        undefined,
        tx
      );

    const allPaid = installments.every(i => i.status === AccountStatus.PAID);
    const anyPaid = installments.some(
      i => i.status === AccountStatus.PAID || i.status === AccountStatus.PARTIAL
    );

    let newStatus: AccountStatus;
    if (allPaid) {
      newStatus = AccountStatus.PAID;
    } else if (anyPaid) {
      newStatus = AccountStatus.PARTIAL;
    } else {
      newStatus = AccountStatus.PENDING;
    }

    const totalPaid = installments.reduce(
      (sum, i) => sum.plus(i.paidAmount),
      new Decimal(0)
    );

    const totalAmount = installments.reduce(
      (sum, i) => sum.plus(i.amount),
      new Decimal(0)
    );

    await this.payablesRepository.update(
      payableId,
      {
        amount: totalAmount,
        paidAmount: totalPaid,
        status: newStatus,
      },
      tx
    );
  }

  private async updateReceivableAccountStatus(
    tx: TransactionContext | undefined,
    receivableId: string
  ): Promise<void> {
    const installments =
      await this.receivableInstallmentsRepository.findByReceivableId(
        receivableId,
        undefined,
        tx
      );

    const allPaid = installments.every(i => i.status === AccountStatus.PAID);
    const anyPaid = installments.some(
      i => i.status === AccountStatus.PAID || i.status === AccountStatus.PARTIAL
    );

    let newStatus: AccountStatus;
    if (allPaid) {
      newStatus = AccountStatus.PAID;
    } else if (anyPaid) {
      newStatus = AccountStatus.PARTIAL;
    } else {
      newStatus = AccountStatus.PENDING;
    }

    const totalReceived = installments.reduce(
      (sum, i) => sum.plus(i.receivedAmount),
      new Decimal(0)
    );

    const totalAmount = installments.reduce(
      (sum, i) => sum.plus(i.amount),
      new Decimal(0)
    );

    await this.receivablesRepository.update(
      receivableId,
      {
        amount: totalAmount,
        receivedAmount: totalReceived,
        status: newStatus,
      },
      tx
    );
  }

  async reversePayableInstallmentBalance(
    tx: TransactionContext | undefined,
    installmentId: string,
    amountToSubtract: number
  ): Promise<void> {
    const installment = await this.payableInstallmentsRepository.findById(
      installmentId,
      tx
    );

    if (!installment) {
      return;
    }

    const newPaidAmount = Math.max(
      0,
      Number(installment.paidAmount) - amountToSubtract
    );

    const newStatus =
      newPaidAmount === 0 ? AccountStatus.PENDING : AccountStatus.PARTIAL;

    await this.payableInstallmentsRepository.update(
      installmentId,
      {
        paidAmount: MoneyUtils.toDecimal(newPaidAmount),
        status: newStatus,
      },
      tx
    );

    await this.updatePayableAccountStatus(tx, installment.payableId);
  }

  async reverseReceivableInstallmentBalance(
    tx: TransactionContext | undefined,
    installmentId: string,
    amountToSubtract: number
  ): Promise<void> {
    const installment = await this.receivableInstallmentsRepository.findById(
      installmentId,
      tx
    );

    if (!installment) {
      return;
    }

    const newReceivedAmount = Math.max(
      0,
      Number(installment.receivedAmount) - amountToSubtract
    );

    const newStatus =
      newReceivedAmount === 0 ? AccountStatus.PENDING : AccountStatus.PARTIAL;

    await this.receivableInstallmentsRepository.update(
      installmentId,
      {
        receivedAmount: MoneyUtils.toDecimal(newReceivedAmount),
        status: newStatus,
      },
      tx
    );

    await this.updateReceivableAccountStatus(tx, installment.receivableId);
  }
}
