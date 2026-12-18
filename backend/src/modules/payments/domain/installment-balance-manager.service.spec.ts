import { BadRequestException } from '@nestjs/common';
import type { Mock } from 'vitest';
import {
  AccountStatus,
  Decimal,
} from '../../../infrastructure/database/prisma-client';
import {
  PayableInstallmentItemsRepository,
  PayableInstallmentsRepository,
  PayablesRepository,
  ReceivableInstallmentsRepository,
  ReceivablesRepository,
} from '../../../infrastructure/database';
import { InstallmentBalanceManager } from './installment-balance-manager.service';

describe('InstallmentBalanceManager', () => {
  let payablesRepository: { update: Mock };
  let payableInstallmentsRepository: {
    findById: Mock;
    update: Mock;
    findByPayableId: Mock;
  };
  let payableInstallmentItemsRepository: {
    sumAmountByInstallment: Mock;
  };
  let receivablesRepository: { update: Mock };
  let receivableInstallmentsRepository: {
    findById: Mock;
    update: Mock;
    findByReceivableId: Mock;
  };
  let manager: InstallmentBalanceManager;

  beforeEach(() => {
    payablesRepository = { update: vi.fn() };
    payableInstallmentsRepository = {
      findById: vi.fn(),
      update: vi.fn(),
      findByPayableId: vi.fn(),
    };
    payableInstallmentItemsRepository = {
      sumAmountByInstallment: vi.fn().mockResolvedValue(0),
    };
    receivablesRepository = { update: vi.fn() };
    receivableInstallmentsRepository = {
      findById: vi.fn(),
      update: vi.fn(),
      findByReceivableId: vi.fn(),
    };

    manager = new InstallmentBalanceManager(
      payablesRepository as unknown as PayablesRepository,
      payableInstallmentsRepository as unknown as PayableInstallmentsRepository,
      payableInstallmentItemsRepository as unknown as PayableInstallmentItemsRepository,
      receivablesRepository as unknown as ReceivablesRepository,
      receivableInstallmentsRepository as unknown as ReceivableInstallmentsRepository
    );
  });

  describe('updatePayableInstallmentBalance', () => {
    it('deve reduzir parcela pendente, marcar como PAID e recalcular conta-pai quando adjustInstallmentAmount = true', async () => {
      payableInstallmentsRepository.findById.mockResolvedValue({
        id: 'inst-1',
        payableId: 'pay-1',
        amount: new Decimal(1000),
        paidAmount: new Decimal(0),
      });
      payableInstallmentItemsRepository.sumAmountByInstallment.mockResolvedValue(
        0
      );
      payableInstallmentsRepository.findByPayableId.mockResolvedValue([
        {
          id: 'inst-1',
          amount: new Decimal(800),
          paidAmount: new Decimal(800),
          status: AccountStatus.PAID,
        },
      ]);

      await manager.updatePayableInstallmentBalance(undefined, 'inst-1', 800, {
        adjustInstallmentAmount: true,
        organizationId: 'org-1',
      });

      expect(
        payableInstallmentItemsRepository.sumAmountByInstallment
      ).toHaveBeenCalledWith('inst-1', 'org-1', undefined, undefined);
      expect(payableInstallmentsRepository.update).toHaveBeenCalledWith(
        'inst-1',
        {
          amount: new Decimal(800),
          paidAmount: new Decimal(800),
          status: AccountStatus.PAID,
        },
        undefined
      );
      expect(payablesRepository.update).toHaveBeenCalledWith(
        'pay-1',
        {
          amount: new Decimal(800),
          paidAmount: new Decimal(800),
          status: AccountStatus.PAID,
        },
        undefined
      );
    });

    it('deve aumentar parcela pendente e marcar como PAID quando adjustInstallmentAmount = true', async () => {
      payableInstallmentsRepository.findById.mockResolvedValue({
        id: 'inst-1',
        payableId: 'pay-1',
        amount: new Decimal(1000),
        paidAmount: new Decimal(0),
      });
      payableInstallmentsRepository.findByPayableId.mockResolvedValue([
        {
          id: 'inst-1',
          amount: new Decimal(1150.5),
          paidAmount: new Decimal(1150.5),
          status: AccountStatus.PAID,
        },
      ]);

      await manager.updatePayableInstallmentBalance(
        undefined,
        'inst-1',
        1150.5,
        {
          adjustInstallmentAmount: true,
          organizationId: 'org-1',
        }
      );

      expect(
        payableInstallmentItemsRepository.sumAmountByInstallment
      ).not.toHaveBeenCalled();
      expect(payableInstallmentsRepository.update).toHaveBeenCalledWith(
        'inst-1',
        {
          amount: new Decimal(1150.5),
          paidAmount: new Decimal(1150.5),
          status: AccountStatus.PAID,
        },
        undefined
      );
    });

    it('deve ajustar parcela com baixa parcial prévia para jáPago + valorInformado', async () => {
      payableInstallmentsRepository.findById.mockResolvedValue({
        id: 'inst-1',
        payableId: 'pay-1',
        amount: new Decimal(1000),
        paidAmount: new Decimal(400),
      });
      payableInstallmentItemsRepository.sumAmountByInstallment.mockResolvedValue(
        500
      );
      payableInstallmentsRepository.findByPayableId.mockResolvedValue([
        {
          id: 'inst-1',
          amount: new Decimal(900),
          paidAmount: new Decimal(900),
          status: AccountStatus.PAID,
        },
      ]);

      await manager.updatePayableInstallmentBalance(undefined, 'inst-1', 500, {
        adjustInstallmentAmount: true,
        organizationId: 'org-1',
      });

      expect(payableInstallmentsRepository.update).toHaveBeenCalledWith(
        'inst-1',
        {
          amount: new Decimal(900),
          paidAmount: new Decimal(900),
          status: AccountStatus.PAID,
        },
        undefined
      );
    });

    it('deve rejeitar redução abaixo da soma dos itens detalhados', async () => {
      payableInstallmentsRepository.findById.mockResolvedValue({
        id: 'inst-1',
        payableId: 'pay-1',
        amount: new Decimal(1000),
        paidAmount: new Decimal(0),
      });
      payableInstallmentItemsRepository.sumAmountByInstallment.mockResolvedValue(
        800
      );

      await expect(
        manager.updatePayableInstallmentBalance(undefined, 'inst-1', 700, {
          adjustInstallmentAmount: true,
          organizationId: 'org-1',
        })
      ).rejects.toThrow(
        new BadRequestException(
          'O valor da parcela não pode ser menor que a soma dos itens detalhados'
        )
      );

      expect(payableInstallmentsRepository.update).not.toHaveBeenCalled();
      expect(payablesRepository.update).not.toHaveBeenCalled();
    });

    it('deve preservar status PARTIAL e valor original quando adjustInstallmentAmount = false com valor menor', async () => {
      payableInstallmentsRepository.findById.mockResolvedValue({
        id: 'inst-1',
        payableId: 'pay-1',
        amount: new Decimal(1000),
        paidAmount: new Decimal(0),
      });
      payableInstallmentsRepository.findByPayableId.mockResolvedValue([
        {
          id: 'inst-1',
          amount: new Decimal(1000),
          paidAmount: new Decimal(400),
          status: AccountStatus.PARTIAL,
        },
      ]);

      await manager.updatePayableInstallmentBalance(undefined, 'inst-1', 400, {
        adjustInstallmentAmount: false,
        organizationId: 'org-1',
      });

      expect(payableInstallmentsRepository.update).toHaveBeenCalledWith(
        'inst-1',
        {
          amount: new Decimal(1000),
          paidAmount: new Decimal(400),
          status: AccountStatus.PARTIAL,
        },
        undefined
      );
    });
  });

  describe('updateReceivableInstallmentBalance', () => {
    it('deve ajustar parcela a receber com baixa parcial prévia e marcar como PAID', async () => {
      receivableInstallmentsRepository.findById.mockResolvedValue({
        id: 'rec-inst-1',
        receivableId: 'rec-1',
        amount: new Decimal(1000),
        receivedAmount: new Decimal(400),
      });
      receivableInstallmentsRepository.findByReceivableId.mockResolvedValue([
        {
          id: 'rec-inst-1',
          amount: new Decimal(900),
          receivedAmount: new Decimal(900),
          status: AccountStatus.PAID,
        },
      ]);

      await manager.updateReceivableInstallmentBalance(
        undefined,
        'rec-inst-1',
        500,
        {
          adjustInstallmentAmount: true,
        }
      );

      expect(receivableInstallmentsRepository.update).toHaveBeenCalledWith(
        'rec-inst-1',
        {
          amount: new Decimal(900),
          receivedAmount: new Decimal(900),
          status: AccountStatus.PAID,
        },
        undefined
      );
      expect(receivablesRepository.update).toHaveBeenCalledWith(
        'rec-1',
        {
          amount: new Decimal(900),
          receivedAmount: new Decimal(900),
          status: AccountStatus.PAID,
        },
        undefined
      );
    });

    it('deve preservar status PARTIAL quando adjustInstallmentAmount = false com valor menor', async () => {
      receivableInstallmentsRepository.findById.mockResolvedValue({
        id: 'rec-inst-1',
        receivableId: 'rec-1',
        amount: new Decimal(1000),
        receivedAmount: new Decimal(0),
      });
      receivableInstallmentsRepository.findByReceivableId.mockResolvedValue([
        {
          id: 'rec-inst-1',
          amount: new Decimal(1000),
          receivedAmount: new Decimal(300),
          status: AccountStatus.PARTIAL,
        },
      ]);

      await manager.updateReceivableInstallmentBalance(
        undefined,
        'rec-inst-1',
        300,
        {
          adjustInstallmentAmount: false,
        }
      );

      expect(receivableInstallmentsRepository.update).toHaveBeenCalledWith(
        'rec-inst-1',
        {
          amount: new Decimal(1000),
          receivedAmount: new Decimal(300),
          status: AccountStatus.PARTIAL,
        },
        undefined
      );
    });
  });
});
