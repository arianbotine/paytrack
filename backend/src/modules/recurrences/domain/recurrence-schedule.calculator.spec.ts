import { describe, expect, it } from 'vitest';
import {
  RecurrenceEndType,
  RecurrenceFrequency,
} from '../../../infrastructure/database/prisma-client';
import { RecurrenceScheduleCalculator } from './recurrence-schedule.calculator';

function iso(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

describe('RecurrenceScheduleCalculator', () => {
  const calculator = new RecurrenceScheduleCalculator();

  it('gera recorrência mensal até o fim do ano preservando dia âncora 31 em meses menores', () => {
    const result = calculator.generateInitialSchedule({
      startDueDate: new Date('2027-01-31T00:00:00.000Z'),
      anchorDay: 31,
      frequency: RecurrenceFrequency.MONTHLY,
      endType: RecurrenceEndType.END_OF_YEAR,
    });

    expect(result.occurrences).toHaveLength(12);
    expect(result.occurrences.map(o => iso(o.dueDate))).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
      '2027-06-30',
      '2027-07-31',
      '2027-08-31',
      '2027-09-30',
      '2027-10-31',
      '2027-11-30',
      '2027-12-31',
    ]);
    expect(result.nextOccurrenceDate).toBeNull();
  });

  it('respeita ano bissexto para dia âncora 31 em fevereiro', () => {
    const result = calculator.generateInitialSchedule({
      startDueDate: new Date('2028-01-31T00:00:00.000Z'),
      anchorDay: 31,
      frequency: RecurrenceFrequency.MONTHLY,
      endType: RecurrenceEndType.OCCURRENCE_COUNT,
      maxOccurrences: 3,
    });

    expect(result.occurrences.map(o => iso(o.dueDate))).toEqual([
      '2028-01-31',
      '2028-02-29',
      '2028-03-31',
    ]);
  });

  it('gera recorrência quinzenal até mês/ano específico', () => {
    const result = calculator.generateInitialSchedule({
      startDueDate: new Date('2027-01-05T00:00:00.000Z'),
      anchorDay: 5,
      frequency: RecurrenceFrequency.BIWEEKLY,
      endType: RecurrenceEndType.UNTIL_MONTH,
      endMonth: 2,
      endYear: 2027,
    });

    expect(result.occurrences.map(o => iso(o.dueDate))).toEqual([
      '2027-01-05',
      '2027-01-19',
      '2027-02-02',
      '2027-02-16',
    ]);
    expect(result.nextOccurrenceDate).toBeNull();
  });

  it('gera recorrência semanal, bimestral, trimestral, semestral e anual corretamente', () => {
    const start = new Date('2027-01-10T00:00:00.000Z');

    const weekly = calculator.generateInitialSchedule({
      startDueDate: start,
      anchorDay: 10,
      frequency: RecurrenceFrequency.WEEKLY,
      endType: RecurrenceEndType.OCCURRENCE_COUNT,
      maxOccurrences: 3,
    });
    expect(weekly.occurrences.map(o => iso(o.dueDate))).toEqual([
      '2027-01-10',
      '2027-01-17',
      '2027-01-24',
    ]);

    const quarterly = calculator.generateInitialSchedule({
      startDueDate: start,
      anchorDay: 10,
      frequency: RecurrenceFrequency.QUARTERLY,
      endType: RecurrenceEndType.OCCURRENCE_COUNT,
      maxOccurrences: 3,
    });
    expect(quarterly.occurrences.map(o => iso(o.dueDate))).toEqual([
      '2027-01-10',
      '2027-04-10',
      '2027-07-10',
    ]);

    const annual = calculator.generateInitialSchedule({
      startDueDate: start,
      anchorDay: 10,
      frequency: RecurrenceFrequency.ANNUAL,
      endType: RecurrenceEndType.OCCURRENCE_COUNT,
      maxOccurrences: 2,
    });
    expect(annual.occurrences.map(o => iso(o.dueDate))).toEqual([
      '2027-01-10',
      '2028-01-10',
    ]);
  });

  it('gera janela inicial de 6 meses para recorrência contínua (INDEFINITE) e define nextOccurrenceDate', () => {
    const result = calculator.generateInitialSchedule(
      {
        startDueDate: new Date('2027-01-10T00:00:00.000Z'),
        anchorDay: 10,
        frequency: RecurrenceFrequency.MONTHLY,
        endType: RecurrenceEndType.INDEFINITE,
      },
      new Date('2027-01-01T00:00:00.000Z')
    );

    expect(result.occurrences.map(o => iso(o.dueDate))).toEqual([
      '2027-01-10',
      '2027-02-10',
      '2027-03-10',
      '2027-04-10',
      '2027-05-10',
      '2027-06-10',
      '2027-07-10',
    ]);
    expect(iso(result.lastGeneratedDueDate)).toBe('2027-07-10');
    expect(iso(result.nextOccurrenceDate)).toBe('2027-08-10');
  });

  it('limita o horizonte sob demanda entre 6 e 12 meses à frente', () => {
    const ref = new Date('2027-01-10T00:00:00.000Z');
    expect(iso(calculator.computeIndefiniteHorizon(ref))).toBe('2027-07-10');
    expect(
      iso(
        calculator.computeIndefiniteHorizon(
          ref,
          new Date('2027-09-15T00:00:00.000Z')
        )
      )
    ).toBe('2027-09-15');
    expect(
      iso(
        calculator.computeIndefiniteHorizon(
          ref,
          new Date('2029-05-01T00:00:00.000Z')
        )
      )
    ).toBe('2028-01-10');
  });

  it('continua série contínua a partir do próximo índice e data', () => {
    const continuation = calculator.generateContinuation({
      nextOccurrenceDate: new Date('2027-08-10T00:00:00.000Z'),
      startingOccurrenceIndex: 8,
      anchorDay: 10,
      frequency: RecurrenceFrequency.MONTHLY,
      horizonDate: new Date('2027-10-15T00:00:00.000Z'),
    });

    expect(continuation.occurrences.map(o => o.occurrenceIndex)).toEqual([
      8, 9, 10,
    ]);
    expect(continuation.occurrences.map(o => iso(o.dueDate))).toEqual([
      '2027-08-10',
      '2027-09-10',
      '2027-10-10',
    ]);
    expect(iso(continuation.nextOccurrenceDate)).toBe('2027-11-10');
  });
});
