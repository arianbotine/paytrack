import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  AccountStatus,
  AppointmentSeriesBillingMode,
  Prisma,
} from '../../../infrastructure/database/prisma-client';
import { PRISMA_ERROR_CODES } from '../../../shared/constants';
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
import {
  generateInstallments,
  validatePaymentOnAccountCreation,
} from '../../../shared/utils/account.utils';
import { CreatePaymentUseCase } from '../../payments/use-cases/create-payment.use-case';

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
      validatePaymentOnAccountCreation(
        payment,
        installmentCount,
        'recebimento'
      );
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

      if (
        (baseData.appointmentId || baseData.appointmentParticipantId) &&
        baseData.appointmentSeriesId
      ) {
        throw new BadRequestException(
          'Informe apenas um vínculo: agendamento individual ou série de agendamentos'
        );
      }

      let resolvedAppointmentId: string | null = baseData.appointmentId ?? null;
      let resolvedParticipantId: string | null =
        baseData.appointmentParticipantId ?? null;

      if (baseData.appointmentParticipantId) {
        const participant =
          await this.receivablesRepository.findAppointmentParticipantForLink(
            baseData.appointmentParticipantId,
            organizationId,
            tx
          );

        if (!participant) {
          throw new BadRequestException(
            'Participante do agendamento não encontrado nesta organização'
          );
        }

        if (
          baseData.appointmentId &&
          participant.appointmentId !== baseData.appointmentId
        ) {
          throw new BadRequestException(
            'O participante informado não pertence ao agendamento selecionado'
          );
        }

        if (participant.customerId !== baseData.customerId) {
          throw new BadRequestException(
            'O cliente da conta a receber deve ser o mesmo do participante vinculado'
          );
        }

        if (participant.receivable) {
          throw new ConflictException(
            'Este participante do agendamento já possui uma conta a receber vinculada'
          );
        }

        const series = participant.appointment?.series;
        if (
          series &&
          (series.billingMode === AppointmentSeriesBillingMode.SINGLE_PACKAGE ||
            series.billingMode ===
              AppointmentSeriesBillingMode.PERIODIC_RECURRENCE)
        ) {
          throw new ConflictException(
            'Esta sessão já está coberta pela cobrança da série de agendamentos'
          );
        }

        resolvedAppointmentId = participant.appointmentId;
        resolvedParticipantId = participant.id;
      } else if (baseData.appointmentId) {
        const appointment =
          await this.receivablesRepository.findAppointmentForLink(
            baseData.appointmentId,
            organizationId,
            tx
          );

        if (!appointment) {
          throw new BadRequestException(
            'Agendamento não encontrado nesta organização'
          );
        }

        const participants = appointment.participants ?? [];
        if (participants.length > 0) {
          const matchingParticipant = participants.find(
            p => p.customerId === baseData.customerId
          );

          if (!matchingParticipant) {
            throw new BadRequestException(
              'O cliente da conta a receber deve ser um dos participantes do agendamento vinculado'
            );
          }

          if (matchingParticipant.receivable) {
            throw new ConflictException(
              'Este participante do agendamento já possui uma conta a receber vinculada'
            );
          }

          resolvedParticipantId = matchingParticipant.id;
        } else {
          if (appointment.customerId !== baseData.customerId) {
            throw new BadRequestException(
              'O cliente da conta a receber deve ser o mesmo do agendamento vinculado'
            );
          }

          const legacyReceivable = (
            appointment as {
              receivable?: { id: string } | null;
              receivables?: Array<{ id: string; customerId: string }>;
            }
          ).receivable;
          const existingForCustomer =
            legacyReceivable ||
            appointment.receivables?.some(
              r => r.customerId === baseData.customerId
            );

          if (existingForCustomer) {
            throw new ConflictException(
              'Este agendamento já possui uma conta a receber vinculada'
            );
          }
        }

        if (
          appointment.series &&
          (appointment.series.billingMode ===
            AppointmentSeriesBillingMode.SINGLE_PACKAGE ||
            appointment.series.billingMode ===
              AppointmentSeriesBillingMode.PERIODIC_RECURRENCE)
        ) {
          throw new ConflictException(
            'Esta sessão já está coberta pela cobrança da série de agendamentos'
          );
        }
      }

      if (baseData.appointmentSeriesId) {
        const series =
          await this.receivablesRepository.findAppointmentSeriesForLink(
            baseData.appointmentSeriesId,
            organizationId,
            tx
          );

        if (!series) {
          throw new BadRequestException(
            'Série de agendamentos não encontrada nesta organização'
          );
        }

        if (series.customerId !== baseData.customerId) {
          throw new BadRequestException(
            'O cliente da conta a receber deve ser o mesmo da série de agendamentos vinculada'
          );
        }

        if (series.receivable || series.accountRecurrence) {
          throw new ConflictException(
            'Esta série de agendamentos já possui uma cobrança vinculada'
          );
        }
      }

      let receivable;
      try {
        receivable = await this.receivablesRepository.create(
          {
            organizationId,
            customerId: baseData.customerId,
            categoryId: baseData.categoryId,
            appointmentId: resolvedAppointmentId,
            appointmentParticipantId: resolvedParticipantId,
            appointmentSeriesId: baseData.appointmentSeriesId ?? null,
            amount: MoneyUtils.toDecimal(baseData.amount),
            notes: baseData.notes,
            totalInstallments: installmentCount,
            status: AccountStatus.PENDING,
          },
          tagIds,
          tx
        );

        if (baseData.appointmentSeriesId) {
          await this.receivablesRepository.updateAppointmentSeriesBillingMode(
            baseData.appointmentSeriesId,
            AppointmentSeriesBillingMode.SINGLE_PACKAGE,
            tx
          );
        }
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === PRISMA_ERROR_CODES.UNIQUE_CONSTRAINT
        ) {
          throw new ConflictException(
            baseData.appointmentSeriesId
              ? 'Esta série de agendamentos já possui uma conta a receber vinculada'
              : 'Este agendamento já possui uma conta a receber vinculada'
          );
        }
        throw error;
      }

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
