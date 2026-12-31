import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  PayableInstallmentsRepository,
  PayablesRepository,
  TenantOwnershipValidator,
  TransactionContext,
  TransactionManager,
} from '../../../infrastructure/database';
import { InstallmentsCalculator } from '../domain';
import { CreatePayableDto } from '../dto/payable.dto';
import { MoneyUtils } from '../../../shared/utils/money.utils';
import { CreatePaymentUseCase } from '../../payments/use-cases/create-payment.use-case';
import {
  clampPaymentDateToNow,
  validatePaymentOnAccountCreation,
} from '../../../shared/utils/account.utils';

@Injectable()
export class CreatePayableUseCase {
  private readonly logger = new Logger(CreatePayableUseCase.name);

  constructor(
    private readonly payablesRepository: PayablesRepository,
    private readonly installmentsRepository: PayableInstallmentsRepository,
    private readonly transactionManager: TransactionManager,
    private readonly calculator: InstallmentsCalculator,
    private readonly createPaymentUseCase: CreatePaymentUseCase,
    private readonly ownershipValidator: TenantOwnershipValidator
  ) {}

  async execute(organizationId: string, dto: CreatePayableDto) {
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
      validatePaymentOnAccountCreation(payment, installmentCount, 'pagamento');
    }

    return this.transactionManager.run(async tx => {
      await this.ownershipValidator.ensureVendorBelongsToOrg(
        organizationId,
        baseData.vendorId,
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

      const payable = await this.payablesRepository.create(
        {
          organizationId,
          vendorId: baseData.vendorId,
          categoryId: baseData.categoryId,
          amount: MoneyUtils.toDecimal(baseData.amount),
          notes: baseData.notes,
        },
        tx
      );

      const installments = this.calculator.generateInstallments(
        baseData.amount,
        installmentCount,
        dueDates,
        payable.id,
        organizationId,
        'payable'
      );

      await this.installmentsRepository.createMany(installments, tx);

      if (tagIds && tagIds.length > 0) {
        await this.payablesRepository.attachTags(payable.id, tagIds, tx);
      }

      if (payment) {
        await this.registerPaymentOnCreation(
          tx,
          organizationId,
          payable.id,
          payment
        );
      }

      return payable;
    });
  }

  private async registerPaymentOnCreation(
    tx: TransactionContext,
    organizationId: string,
    payableId: string,
    payment: NonNullable<CreatePayableDto['payment']>
  ): Promise<void> {
    const selectedInstallments =
      await this.installmentsRepository.findByPayableAndNumbers(
        payableId,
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
      `Registrando pagamento de ${totalAmount} para ${selectedInstallments.length} parcelas da conta ${payableId}`
    );

    const allocations = selectedInstallments.map(inst => ({
      payableInstallmentId: inst.id,
      amount: Number(inst.amount),
    }));

    await this.createPaymentUseCase.executeInTransaction(tx, organizationId, {
      amount: totalAmount,
      paymentDate: clampPaymentDateToNow(payment.paymentDate),
      paymentMethod: payment.paymentMethod,
      notes: payment.notes,
      reference: payment.reference,
      allocations,
    });
  }
}
