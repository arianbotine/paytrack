import { BadRequestException } from '@nestjs/common';
import { Prisma } from '../../infrastructure/database/prisma-client';
import {
  calculateInstallmentAmountsFromCents,
  clampPaymentDateToNow,
  validatePaymentOnAccountCreation,
} from './account.utils';

describe('calculateInstallmentAmountsFromCents', () => {
  it('distributes remainder cents to the final installment exactly', () => {
    const amounts = calculateInstallmentAmountsFromCents(10000, 3);

    expect(amounts.map(amount => amount.toFixed(2))).toEqual([
      '33.33',
      '33.33',
      '33.34',
    ]);
    expect(
      amounts
        .reduce((sum, amount) => sum.plus(amount), new Prisma.Decimal(0))
        .times(100)
        .toNumber()
    ).toBe(10000);
  });

  it('rejects values that cannot produce at least one cent per installment', () => {
    expect(() => calculateInstallmentAmountsFromCents(1, 2)).toThrow(
      'Valor e quantidade de parcelas inválidos'
    );
  });
});

describe('validatePaymentOnAccountCreation', () => {
  const serverNow = new Date('2026-12-31T14:24:00.000Z');

  it('accepts a same-day timestamp ahead of the server clock', () => {
    expect(() =>
      validatePaymentOnAccountCreation(
        {
          installmentNumbers: [1],
          paymentDate: '2026-12-31T14:29:30.000Z',
        },
        1,
        'pagamento',
        serverNow
      )
    ).not.toThrow();
  });

  it('accepts a past date', () => {
    expect(() =>
      validatePaymentOnAccountCreation(
        {
          installmentNumbers: [1],
          paymentDate: '2026-12-30T15:00:00.000Z',
        },
        1,
        'recebimento',
        serverNow
      )
    ).not.toThrow();
  });

  it('rejects a future calendar date', () => {
    expect(() =>
      validatePaymentOnAccountCreation(
        {
          installmentNumbers: [1],
          paymentDate: '2027-01-01T00:00:00.000Z',
        },
        1,
        'pagamento',
        serverNow
      )
    ).toThrow(new BadRequestException('Data do pagamento não pode ser futura'));
  });
});

describe('clampPaymentDateToNow', () => {
  const serverNow = new Date('2026-12-31T14:24:00.000Z');

  it('clamps a timestamp ahead of server time to server now', () => {
    expect(
      clampPaymentDateToNow('2026-12-31T14:29:30.000Z', serverNow)
    ).toBe('2026-12-31T14:24:00.000Z');
  });

  it('preserves a timestamp at or before server time', () => {
    const past = '2026-12-30T15:00:00.000Z';
    expect(clampPaymentDateToNow(past, serverNow)).toBe(past);
  });
});
