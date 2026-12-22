import { z } from 'zod';
import { getTodayLocalInput } from '../utils/dateUtils';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function createPaymentOnAccountSchema(
  actionLabel: 'pagamento' | 'recebimento'
) {
  return z
    .object({
      installmentNumbers: z.array(z.number().int().positive()).optional(),
      paymentDate: z
        .string()
        .optional()
        .transform(val => (val === '' ? undefined : val)),
      paymentMethod: z
        .enum([
          'CASH',
          'CREDIT_CARD',
          'DEBIT_CARD',
          'BANK_TRANSFER',
          'PIX',
          'BOLETO',
          'CHECK',
          'ACCOUNT_DEBIT',
          'ACCOUNT_CREDIT',
          'OTHER',
          '',
        ])
        .optional()
        .transform(val => (val === '' ? undefined : val)),
      reference: z.string().optional(),
      notes: z.string().optional(),
    })
    .superRefine((data, ctx) => {
      const hasInstallments =
        Array.isArray(data.installmentNumbers) &&
        data.installmentNumbers.length > 0;

      if (hasInstallments) {
        if (!data.paymentDate) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Data do ${actionLabel} é obrigatória`,
            path: ['paymentDate'],
          });
        }
        if (!data.paymentMethod) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Método de ${actionLabel} é obrigatório`,
            path: ['paymentMethod'],
          });
        }
      }

      if (data.paymentDate) {
        if (DATE_ONLY_REGEX.test(data.paymentDate)) {
          const today = getTodayLocalInput();
          if (data.paymentDate > today) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Data do ${actionLabel} não pode ser futura`,
              path: ['paymentDate'],
            });
          }
        } else {
          const selected = new Date(data.paymentDate);
          if (Number.isNaN(selected.getTime())) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Data do ${actionLabel} inválida`,
              path: ['paymentDate'],
            });
          } else if (selected > new Date()) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Data do ${actionLabel} não pode ser futura`,
              path: ['paymentDate'],
            });
          }
        }
      }
    })
    .transform(data => {
      if (!data.installmentNumbers || data.installmentNumbers.length === 0) {
        return undefined;
      }
      return data;
    });
}
