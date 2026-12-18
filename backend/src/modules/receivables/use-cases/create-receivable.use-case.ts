import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { AccountStatus } from '../../../infrastructure/database/prisma-client';
import {
  CreateReceivableInstallmentData,
  ReceivableInstallmentsRepository,
  ReceivablesRepository,
  TenantOwnershipValidator,
  TransactionContext,
  TransactionManager,
} from '../../../infrastructure/database';
import { CreateReceivableDto } from '../dto/receivable.dto';
import { MoneyUtils } from '../../../shared/utils/money.utils';
import { generateInstallments } from '../../../shared/utils/account.utils';
import { CreatePaymentUseCase } from '../../payments/use-cases/create-payment.use-case';
import { parseDatetime } from '../../../shared/utils/date.utils';

@Injectable()
export class CreateReceivableUseCase {
  private readonly logger = new Logger(CreateReceivableUseCase.name);

  constructor(
    private readonly receivablesRepository: ReceivablesRepository,
    private readonly installmentsRepository: ReceivableInstallmentsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly createPaymentUseCase: CreatePaymentUseCase,
    private readonly ownershipValidator: TenantOwnershipValidator
  ) {}

  async execute(organizationId: string, dto: CreateReceivableDto) {
    const {
      installmentCount = 1,
      dueDates,
      tagIds,
      payment,
      ...baseData
    } = dto;

    if (dueDates.length !== installmentCount) {
      throw new BadRequestException(
        `dueDates deve conter exatamente ${installmentCount} datas`
      );
    }

    if (payment) {
      this.validatePaymentOnCreation(payment, installmentCount);
    }

    const result = await this.transactionManager.run(async tx => {
      await this.ownershipValidator.ensureCustomerBelongsToOrg(
        organizationId,
        baseData.customerId,
        tx
      );
      await this.ownershipValidator.ensureCategoryBelongsToOrg(
        organizationId,
        baseData.categoryId,
        tx
      );
      await this.ownershipValidator.ensureTagsBelongToOrg(
        organizationId,
        tagIds,
        tx
      );

      const receivable = await this.receivablesRepository.create(
        {
          organizationId,
          customerId: baseData.customerId,
          categoryId: baseData.categoryId,
          amount: MoneyUtils.toDecimal(baseData.amount),
          notes: baseData.notes,
          totalInstallments: installmentCount,
          status: AccountStatus.PENDING,
        },
        tagIds,
        tx
      );

      const installmentsData = generateInstallments(
        baseData.amount,
        installmentCount,
        dueDates,
        receivable.id,
        organizationId,
        'receivable'
      ) as CreateReceivableInstallmentData[];

      await this.installmentsRepository.createMany(installmentsData, tx);

      if (payment) {
        await this.registerPaymentOnCreation(
          tx,
          organizationId,
          receivable.id,
          payment
        );
      }

      return this.receivablesRepository.findByIdWithRelations(
        receivable.id,
        organizationId,
        tx
      );
    });

    return MoneyUtils.transformMoneyFields(result!, [
      'amount',
      'receivedAmount',
    ]);
  }

  private validatePaymentOnCreation(
    payment: CreateReceivableDto['payment'],
    totalInstallments: number
  ): void {
    if (!payment) return;

    const { installmentNumbers } = payment;

    const invalidNumbers = installmentNumbers.filter(
      num => num < 1 || num > totalInstallments
    );
    if (invalidNumbers.length > 0) {
      throw new BadRequestException(
        `Números de parcela inválidos: ${invalidNumbers.join(', ')}. Deve estar entre 1 e ${totalInstallments}`
      );
    }

    const uniqueNumbers = new Set(installmentNumbers);
    if (uniqueNumbers.size !== installmentNumbers.length) {
      throw new BadRequestException(
        'Existem números de parcela duplicados na seleção'
      );
    }

    const paymentDate = parseDatetime(payment.paymentDate);
    const now = new Date();
    if (paymentDate > now) {
      throw new BadRequestException('Data do recebimento não pode ser futura');
    }
  }

  private async registerPaymentOnCreation(
    tx: TransactionContext,
    organizationId: string,
    receivableId: string,
    payment: NonNullable<CreateReceivableDto['payment']>
  ): Promise<void> {
    const selectedInstallments =
      await this.installmentsRepository.findByReceivableAndNumbers(
        receivableId,
        payment.installmentNumbers,
        tx
      );

    if (selectedInstallments.length !== payment.installmentNumbers.length) {
      throw new BadRequestException(
        'Algumas parcelas selecionadas não foram encontradas'
      );
    }

    const totalAmount = selectedInstallments.reduce(
      (sum, inst) => sum + Number(inst.amount),
      0
    );

    this.logger.log(
      `Registrando recebimento de ${totalAmount} para ${selectedInstallments.length} parcelas da conta ${receivableId}`
    );

    const allocations = selectedInstallments.map(inst => ({
      receivableInstallmentId: inst.id,
      amount: Number(inst.amount),
    }));

    await this.createPaymentUseCase.executeInTransaction(tx, organizationId, {
      amount: totalAmount,
      paymentDate: payment.paymentDate,
      paymentMethod: payment.paymentMethod,
      notes: payment.notes,
      reference: payment.reference,
      allocations,
    });
  }
}
