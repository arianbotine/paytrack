import type { Mock } from 'vitest';
import { DashboardCalculator, DateRangeCalculator } from '../domain';
import { DashboardRepository } from '../repositories';
import { GetDashboardSummaryUseCase } from './get-dashboard-summary.use-case';

describe('GetDashboardSummaryUseCase', () => {
  let repository: {
    getProjectionYears: Mock;
  };
  let dateRangeCalculator: {
    getCurrentYearUTC: Mock;
  };
  let useCase: GetDashboardSummaryUseCase;

  beforeEach(() => {
    repository = {
      getProjectionYears: vi.fn(),
    };
    dateRangeCalculator = {
      getCurrentYearUTC: vi.fn().mockReturnValue(2026),
    };

    useCase = new GetDashboardSummaryUseCase(
      repository as unknown as DashboardRepository,
      new DashboardCalculator(),
      dateRangeCalculator as unknown as DateRangeCalculator
    );
  });

  describe('getProjectionYears', () => {
    it('deve incluir o ano vigente quando não houver parcelas cadastradas', async () => {
      repository.getProjectionYears.mockResolvedValue([]);

      const result = await useCase.getProjectionYears('org-1');

      expect(repository.getProjectionYears).toHaveBeenCalledWith('org-1');
      expect(result).toEqual([2026]);
    });

    it('deve incluir o ano vigente ordenado de forma decrescente junto aos demais anos', async () => {
      repository.getProjectionYears.mockResolvedValue([2030, 2028, 2024]);

      const result = await useCase.getProjectionYears('org-1');

      expect(result).toEqual([2030, 2028, 2026, 2024]);
    });

    it('não deve duplicar o ano vigente quando já existir nas parcelas', async () => {
      repository.getProjectionYears.mockResolvedValue([2027, 2026, 2025]);

      const result = await useCase.getProjectionYears('org-1');

      expect(result).toEqual([2027, 2026, 2025]);
    });
  });
});
