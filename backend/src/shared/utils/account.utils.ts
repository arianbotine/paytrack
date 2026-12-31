import { BadRequestException } from '@nestjs/common';
import {
  AccountStatus,
  Decimal,
} from '../../infrastructure/database/prisma-client';
import {
  CreatePayableInstallmentData,
  CreateReceivableInstallmentData,
} from '../../infrastructure/database';
import { parseDateOnly, parseDatetime } from './date.utils';

export function generateInstallments(
  totalAmount: number,
  count: number,
  dueDates: string[],
  accountId: string,
  organizationId: string,
  type: 'payable'
): CreatePayableInstallmentData[];
export function generateInstallments(
  totalAmount: number,
  count: number,
  dueDates: string[],
  accountId: string,
  organizationId: string,
  type: 'receivable'
): CreateReceivableInstallmentData[];
export function generateInstallments(
  totalAmount: number,
  count: number,
  dueDates: string[],
  accountId: string,
  organizationId: string,
  type: 'payable' | 'receivable'
): (CreatePayableInstallmentData | CreateReceivableInstallmentData)[];
export function generateInstallments(
  totalAmount: number,
  count: number,
  dueDates: string[],
  accountId: string,
  organizationId: string,
  type: 'payable' | 'receivable'
): (CreatePayableInstallmentData | CreateReceivableInstallmentData)[] {
  const totalDecimal = new Decimal(totalAmount);
  const baseValue = totalDecimal
    .dividedBy(count)
    .toDecimalPlaces(2, Decimal.ROUND_DOWN);
  const remainder = totalDecimal.minus(baseValue.times(count));

  const installments: (
    | CreatePayableInstallmentData
    | CreateReceivableInstallmentData
  )[] = [];

  for (let i = 0; i < count; i++) {
    const isLast = i === count - 1;
    const installmentAmount = isLast ? baseValue.plus(remainder) : baseValue;

    const baseInstallment = {
      organizationId,
      installmentNumber: i + 1,
      totalInstallments: count,
      amount: installmentAmount,
      dueDate: parseDateOnly(dueDates[i]),
      status: AccountStatus.PENDING,
    };

    if (type === 'payable') {
      installments.push({
        ...baseInstallment,
        payableId: accountId,
        paidAmount: new Decimal(0),
      });
    } else {
      installments.push({
        ...baseInstallment,
        receivableId: accountId,
        receivedAmount: new Decimal(0),
      });
    }
  }

  return installments;
}

export function calculateInstallmentAmountsFromCents(
  totalAmountCents: number,
  count: number
): Decimal[] {
  if (
    !Number.isSafeInteger(totalAmountCents) ||
    totalAmountCents <= 0 ||
    !Number.isInteger(count) ||
    count <= 0 ||
    totalAmountCents < count
  ) {
    throw new RangeError('Valor e quantidade de parcelas inválidos');
  }

  const baseCents = Math.floor(totalAmountCents / count);
  const remainderCents = totalAmountCents % count;

  return Array.from({ length: count }, (_, index) => {
    const cents = index === count - 1 ? baseCents + remainderCents : baseCents;
    const wholeUnits = Math.floor(cents / 100);
    const fractionalUnits = String(cents % 100).padStart(2, '0');
    return new Decimal(`${wholeUnits}.${fractionalUnits}`);
  });
}

/**
 * Valida a seleção de parcelas e a data de liquidação quando uma conta é criada
 * já com pagamento ou recebimento inicial.
 *
 * A validação compara apenas a data de calendário em UTC para evitar rejeições
 * falsas por diferença de relógio (clock skew) entre o dispositivo e o servidor.
 */
export function validatePaymentOnAccountCreation(
  payment: { installmentNumbers: number[]; paymentDate: string } | undefined,
  totalInstallments: number,
  operationLabel: 'pagamento' | 'recebimento',
  now: Date = new Date()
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
  const paymentDateUTC = Date.UTC(
    paymentDate.getUTCFullYear(),
    paymentDate.getUTCMonth(),
    paymentDate.getUTCDate()
  );
  const todayUTC = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );

  if (paymentDateUTC > todayUTC) {
    throw new BadRequestException(
      `Data do ${operationLabel} não pode ser futura`
    );
  }
}

/**
 * Limita o timestamp de pagamento ao instante atual do servidor quando o
 * relógio do cliente está adiantado dentro do mesmo dia.
 */
export function clampPaymentDateToNow(
  paymentDate: string,
  now: Date = new Date()
): string {
  const parsed = parseDatetime(paymentDate);
  return parsed > now ? now.toISOString() : paymentDate;
}
