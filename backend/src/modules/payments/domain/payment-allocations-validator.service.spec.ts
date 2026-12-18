import { UnprocessableEntityException } from '@nestjs/common';
import type { Mock } from 'vitest';
import { Decimal } from '../../../infrastructure/database/prisma-client';
import {
  PayableInstallmentsRepository,
  ReceivableInstallmentsRepository,
} from '../../../infrastructure/database';
import { PaymentAllocationsValidator } from './payment-allocations-validator.service';

describe('PaymentAllocationsValidator', () => {
  let payableInstallmentsRepository: { findByIdsInOrganization: Mock };
  let receivableInstallmentsRepository: { findByIdsInOrganization: Mock };
  let validator: PaymentAllocationsValidator;

  beforeEach(() => {
    payableInstallmentsRepository = {
      findByIdsInOrganization: vi.fn().mockResolvedValue([]),
    };
    receivableInstallmentsRepository = {
      findByIdsInOrganization: vi.fn().mockResolvedValue([]),
    };

    validator = new PaymentAllocationsValidator(
      payableInstallmentsRepository as unknown as PayableInstallmentsRepository,
      receivableInstallmentsRepository as unknown as ReceivableInstallmentsRepository
    );
  });

  describe('validateOverpaymentAndGetIssues', () => {
    it('deve lançar OVERPAYMENT_CONFIRMATION_REQUIRED quando valor excede saldo com confirmOverpayment=false e adjustInstallmentAmount=false', async () => {
      payableInstallmentsRepository.findByIdsInOrganization.mockResolvedValue([
        {
          id: 'inst-1',
          installmentNumber: 1,
          amount: new Decimal(1000),
          paidAmount: new Decimal(0),
        },
      ]);

      await expect(
        validator.validateOverpaymentAndGetIssues(
          undefined,
          'org-1',
          [{ payableInstallmentId: 'inst-1', amount: 1200 }],
          false,
          false
        )
      ).rejects.toThrow(UnprocessableEntityException);

      try {
        await validator.validateOverpaymentAndGetIssues(
          undefined,
          'org-1',
          [{ payableInstallmentId: 'inst-1', amount: 1200 }],
          false,
          false
        );
      } catch (error) {
        expect((error as UnprocessableEntityException).getResponse()).toEqual(
          expect.objectContaining({
            code: 'OVERPAYMENT_CONFIRMATION_REQUIRED',
          })
        );
      }
    });

    it('deve dispensar OVERPAYMENT_CONFIRMATION_REQUIRED quando adjustInstallmentAmount=true', async () => {
      payableInstallmentsRepository.findByIdsInOrganization.mockResolvedValue([
        {
          id: 'inst-1',
          installmentNumber: 1,
          amount: new Decimal(1000),
          paidAmount: new Decimal(0),
        },
      ]);

      const issues = await validator.validateOverpaymentAndGetIssues(
        undefined,
        'org-1',
        [{ payableInstallmentId: 'inst-1', amount: 1200 }],
        false,
        true
      );

      expect(issues).toHaveLength(1);
      expect(issues[0].extraAmount).toBe(200);
    });

    it('deve dispensar OVERPAYMENT_CONFIRMATION_REQUIRED quando confirmOverpayment=true', async () => {
      receivableInstallmentsRepository.findByIdsInOrganization.mockResolvedValue(
        [
          {
            id: 'rec-inst-1',
            installmentNumber: 2,
            amount: new Decimal(500),
            receivedAmount: new Decimal(100),
          },
        ]
      );

      const issues = await validator.validateOverpaymentAndGetIssues(
        undefined,
        'org-1',
        [{ receivableInstallmentId: 'rec-inst-1', amount: 600 }],
        true,
        false
      );

      expect(issues).toHaveLength(1);
      expect(issues[0].extraAmount).toBe(200);
    });
  });
});
