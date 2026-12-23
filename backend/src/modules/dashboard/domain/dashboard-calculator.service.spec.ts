import {
  AccountStatus,
  Decimal,
} from '../../../infrastructure/database/prisma-client';
import { DashboardCalculator } from './dashboard-calculator.service';

describe('DashboardCalculator', () => {
  const calculator = new DashboardCalculator();

  it('deve calcular openCount excluindo parcelas PAID e preservando count total', () => {
    const totals = calculator.calculateTotals([
      {
        status: AccountStatus.PAID,
        _count: 3,
        _sum: {
          amount: new Decimal('1500.00'),
          paidAmount: new Decimal('1500.00'),
        },
      },
      {
        status: AccountStatus.PENDING,
        _count: 2,
        _sum: {
          amount: new Decimal('800.50'),
          paidAmount: new Decimal('0.00'),
        },
      },
      {
        status: AccountStatus.PARTIAL,
        _count: 1,
        _sum: {
          amount: new Decimal('500.00'),
          paidAmount: new Decimal('200.00'),
        },
      },
    ]);

    expect(totals.count).toBe(6);
    expect(totals.openCount).toBe(3);
    expect(totals.paid).toBe(1500);
    expect(totals.pending).toBe(800.5);
    expect(totals.partial).toBe(300);
    expect(calculator.calculateToPay(totals)).toBe(1100.5);
  });

  it('deve retornar openCount zero quando todas as parcelas estiverem pagas', () => {
    const totals = calculator.calculateTotals([
      {
        status: AccountStatus.PAID,
        _count: 4,
        _sum: {
          amount: new Decimal('1000.00'),
          receivedAmount: new Decimal('1000.00'),
        },
      },
    ]);

    expect(totals.count).toBe(4);
    expect(totals.openCount).toBe(0);
    expect(calculator.calculateToReceive(totals)).toBe(0);
  });
});
