import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
  Optional,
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
import { CalendarReminderSyncService } from '../../integrations/google-calendar';

@Injectable()
export class CreatePaymentUseCase {
  private readonly logger = new Logger(CreatePaymentUseCase.name);

  constructor(
    private readonly paymentsRepository: PaymentsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly balanceManager: InstallmentBalanceManager,
    private readonly allocationsValidator: PaymentAllocationsValidator,
    @Optional()
    private readonly calendarReminderSync?: CalendarReminderSyncService
  ) {}

  async execute(organizationId: string, dto: CreatePaymentDto) {
    try {
      this.allocationsValidator.validateAllocationTargets(dto.allocations);
      this.allocationsValidator.validateAllocationsSum(
        dto.allocations,
        dto.amount
      );

      const payment = await this.transactionManager.run(tx =>
        this.persistPaymentAndUpdateBalances(tx, organizationId, dto, 'summary')
      );

      if (this.calendarReminderSync) {
        const payableIds = dto.allocations
          .map(a => a.payableInstallmentId)
          .filter((id): id is string => Boolean(id));
        const receivableIds = dto.allocations
          .map(a => a.receivableInstallmentId)
          .filter((id): id is string => Boolean(id));

        await Promise.all([
          payableIds.length > 0
            ? this.calendarReminderSync
                .syncPayableInstallments(organizationId, payableIds)
                .catch(error =>
                  this.logger.warn(
                    `Falha ao sincronizar lembretes após pagamento (payables): ${(error as Error).message}`
                  )
                )
            : Promise.resolve(),
          receivableIds.length > 0
            ? this.calendarReminderSync
                .syncReceivableInstallments(organizationId, receivableIds)
                .catch(error =>
                  this.logger.warn(
                    `Falha ao sincronizar lembretes após recebimento (receivables): ${(error as Error).message}`
                  )
                )
            : Promise.resolve(),
        ]);
      }

      return payment;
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
    this.allocationsValidator.validateAllocationTargets(dto.allocations);
    this.allocationsValidator.validateAllocationsSum(
      dto.allocations,
      dto.amount
    );

    const payment = await this.persistPaymentAndUpdateBalances(
      tx,
      organizationId,
      dto,
      'full'
    );

    this.logger.log(
      `Pagamento de ${dto.amount} criado dentro da transação para ${dto.allocations.length} parcelas`
    );

    return payment;
  }

  private async persistPaymentAndUpdateBalances(
    tx: TransactionContext,
    organizationId: string,
    dto: CreatePaymentDto,
    includeMode: 'summary' | 'full'
  ) {
    const {
      allocations,
      confirmOverpayment = false,
      adjustInstallmentAmount = false,
      ...paymentData
    } = dto;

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

    const payload = {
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
    };

    const payment =
      includeMode === 'summary'
        ? await this.paymentsRepository.createWithSummaryAllocations(
            payload,
            tx
          )
        : await this.paymentsRepository.createWithAllocations(payload, tx);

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
