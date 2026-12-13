import { z } from 'zod';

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
    .refine(
      data => {
        if (!data.installmentNumbers || data.installmentNumbers.length === 0) {
          return true;
        }
        return !!data.paymentDate && !!data.paymentMethod;
      },
      {
        message: `Data e método de ${actionLabel} são obrigatórios quando parcelas são selecionadas`,
        path: ['paymentMethod'],
      }
    )
    .refine(
      data => {
        if (!data.paymentDate) return true;
        const selected = new Date(data.paymentDate);
        const now = new Date();
        return selected <= now;
      },
      {
        message: `Data do ${actionLabel} não pode ser futura`,
        path: ['paymentDate'],
      }
    )
    .transform(data => {
      if (!data.installmentNumbers || data.installmentNumbers.length === 0) {
        return undefined;
      }
      return data;
    });
}
