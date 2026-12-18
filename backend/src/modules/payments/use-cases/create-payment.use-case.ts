import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  PaymentsRepository,
  TransactionContext,
  TransactionManager,
} from '../../../infrastructure/database';
import {
  InstallmentBalanceManager,
  PaymentAllocationsValidator,
} from '../domain';
import { CreatePaymentDto, QuickPaymentDto } from '../dto/payment.dto';
import { MoneyUtils } from '../../../shared/utils/money.utils';
import { parseDatetime } from '../../../shared/utils/date.utils';

@Injectable()
export class CreatePaymentUseCase {
  private readonly logger = new Logger(CreatePaymentUseCase.name);

  constructor(
    private readonly paymentsRepository: PaymentsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly balanceManager: InstallmentBalanceManager,
    private readonly allocationsValidator: PaymentAllocationsValidator
  ) {}

  async execute(organizationId: string, dto: CreatePaymentDto) {
    try {
      const {
        allocations,
        confirmOverpayment = false,
        adjustInstallmentAmount = false,
        ...paymentData
      } = dto;

      this.allocationsValidator.validateAllocationTargets(allocations);
      this.allocationsValidator.validateAllocationsSum(allocations, dto.amount);

      return await this.transactionManager.run(async tx => {
        await this.allocationsValidator.validateInstallmentsExist(
          tx,
          organizationId,
          allocations
        );

        await this.allocationsValidator.validateOverpaymentAndGetIssues(
          tx,
          organizationId,
          allocations,
          confirmOverpayment,
          adjustInstallmentAmount
        );

        const payment =
          await this.paymentsRepository.createWithSummaryAllocations(
            {
              organizationId,
              amount: MoneyUtils.toDecimal(paymentData.amount),
              paymentDate: parseDatetime(paymentData.paymentDate),
              paymentMethod: paymentData.paymentMethod,
              reference: paymentData.reference,
              notes: paymentData.notes,
              allocations: allocations.map(a => ({
                payableInstallmentId: a.payableInstallmentId,
                receivableInstallmentId: a.receivableInstallmentId,
                amount: MoneyUtils.toDecimal(a.amount),
              })),
            },
            tx
          );

        for (const allocation of allocations) {
          if (allocation.payableInstallmentId) {
            await this.balanceManager.updatePayableInstallmentBalance(
              tx,
              allocation.payableInstallmentId,
              allocation.amount,
              {
                allowOverpaymentAdjustment: confirmOverpayment,
                adjustInstallmentAmount,
                organizationId,
              }
            );
          } else if (allocation.receivableInstallmentId) {
            await this.balanceManager.updateReceivableInstallmentBalance(
              tx,
              allocation.receivableInstallmentId,
              allocation.amount,
              {
                allowOverpaymentAdjustment: confirmOverpayment,
                adjustInstallmentAmount,
              }
            );
          }
        }

        return payment;
      });
    } catch (error) {
      this.logger.error(
        `Erro ao criar pagamento: ${(error as Error).message}`,
        (error as Error).stack
      );

      if (error instanceof HttpException) {
        throw error;
      }

      this.logger.error(
        `Erro inesperado ao processar pagamento para organização ${organizationId}`,
        {
          error: (error as Error).message,
          stack: (error as Error).stack,
          dto,
        }
      );

      throw new BadRequestException(
        `Erro ao processar pagamento: ${(error as Error).message || 'erro desconhecido'}`
      );
    }
  }

  /**
   * Executa criação de pagamento dentro de uma transação existente
   * (usado quando o pagamento é registrado durante a criação de conta).
   */
  async executeInTransaction(
    tx: TransactionContext,
    organizationId: string,
    dto: CreatePaymentDto
  ) {
    const {
      allocations,
      confirmOverpayment = false,
      adjustInstallmentAmount = false,
      ...paymentData
    } = dto;

    this.allocationsValidator.validateAllocationTargets(allocations);
    this.allocationsValidator.validateAllocationsSum(allocations, dto.amount);

    await this.allocationsValidator.validateInstallmentsExist(
      tx,
      organizationId,
      allocations
    );

    await this.allocationsValidator.validateOverpaymentAndGetIssues(
      tx,
      organizationId,
      allocations,
      confirmOverpayment,
      adjustInstallmentAmount
    );

    const payment = await this.paymentsRepository.createWithAllocations(
      {
        organizationId,
        amount: MoneyUtils.toDecimal(paymentData.amount),
        paymentDate: parseDatetime(paymentData.paymentDate),
        paymentMethod: paymentData.paymentMethod,
        reference: paymentData.reference,
        notes: paymentData.notes,
        allocations: allocations.map(a => ({
          payableInstallmentId: a.payableInstallmentId,
          receivableInstallmentId: a.receivableInstallmentId,
          amount: MoneyUtils.toDecimal(a.amount),
        })),
      },
      tx
    );

    for (const allocation of allocations) {
      if (allocation.payableInstallmentId) {
        await this.balanceManager.updatePayableInstallmentBalance(
          tx,
          allocation.payableInstallmentId,
          allocation.amount,
          {
            allowOverpaymentAdjustment: confirmOverpayment,
            adjustInstallmentAmount,
            organizationId,
          }
        );
      } else if (allocation.receivableInstallmentId) {
        await this.balanceManager.updateReceivableInstallmentBalance(
          tx,
          allocation.receivableInstallmentId,
          allocation.amount,
          {
            allowOverpaymentAdjustment: confirmOverpayment,
            adjustInstallmentAmount,
          }
        );
      }
    }

    this.logger.log(
      `Pagamento de ${dto.amount} criado dentro da transação para ${allocations.length} parcelas`
    );

    return payment;
  }
}

@Injectable()
export class QuickPaymentUseCase {
  constructor(private readonly createPaymentUseCase: CreatePaymentUseCase) {}

  async execute(organizationId: string, dto: QuickPaymentDto) {
    const createDto: CreatePaymentDto = {
      amount: dto.amount,
      paymentDate: dto.paymentDate,
      paymentMethod: dto.paymentMethod,
      reference: dto.reference,
      notes: dto.notes,
      confirmOverpayment: dto.confirmOverpayment,
      adjustInstallmentAmount: dto.adjustInstallmentAmount,
      allocations: [
        {
          ...(dto.type === 'payable'
            ? { payableInstallmentId: dto.installmentId }
            : { receivableInstallmentId: dto.installmentId }),
          amount: dto.amount,
        },
      ],
    };

    return this.createPaymentUseCase.execute(organizationId, createDto);
  }
}
