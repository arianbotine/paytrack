import { BadRequestException } from '@nestjs/common';
import type { Mock } from 'vitest';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

describe('DashboardController', () => {
  let dashboardService: {
    getMonthlyInstallments: Mock;
  };
  let controller: DashboardController;

  beforeEach(() => {
    dashboardService = {
      getMonthlyInstallments: vi.fn(),
    };
    controller = new DashboardController(
      dashboardService as unknown as DashboardService
    );
  });

  it('deve rejeitar requisição sem type com BadRequestException', async () => {
    await expect(
      controller.getMonthlyInstallments('org-1', undefined)
    ).rejects.toThrow(BadRequestException);
    expect(dashboardService.getMonthlyInstallments).not.toHaveBeenCalled();
  });

  it('deve rejeitar requisição com type inválido com BadRequestException', async () => {
    await expect(
      controller.getMonthlyInstallments('org-1', 'INVALID')
    ).rejects.toThrow(BadRequestException);
    expect(dashboardService.getMonthlyInstallments).not.toHaveBeenCalled();
  });

  it('deve delegar consulta válida com organizationId autenticado', async () => {
    const expected = {
      type: 'PAYABLE',
      totalPendingAmount: 500,
      count: 1,
      items: [],
    };
    dashboardService.getMonthlyInstallments.mockResolvedValue(expected);

    const result = await controller.getMonthlyInstallments('org-1', 'PAYABLE');

    expect(dashboardService.getMonthlyInstallments).toHaveBeenCalledWith(
      'org-1',
      'PAYABLE'
    );
    expect(result).toEqual(expected);
  });
});
