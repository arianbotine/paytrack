import { Injectable, Logger } from '@nestjs/common';
import {
  GetDashboardSummaryUseCase,
  GetMonthlyInstallmentsUseCase,
  MonthlyInstallmentType,
} from './use-cases';

/**
 * Application Service: Dashboard
 * Responsabilidade: Coordenar use cases de dashboard
 */
@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);

  constructor(
    private readonly getDashboardSummaryUseCase: GetDashboardSummaryUseCase,
    private readonly getMonthlyInstallmentsUseCase: GetMonthlyInstallmentsUseCase
  ) {}

  async getProjectionYears(organizationId: string) {
    return this.getDashboardSummaryUseCase.getProjectionYears(organizationId);
  }

  async getMonthlyInstallments(
    organizationId: string,
    type: MonthlyInstallmentType
  ) {
    return this.getMonthlyInstallmentsUseCase.execute(organizationId, type);
  }

  async getSummary(
    organizationId: string,
    startDate?: string,
    endDate?: string,
    projectionStartDate?: string,
    projectionEndDate?: string
  ) {
    return this.getDashboardSummaryUseCase.execute(
      organizationId,
      startDate,
      endDate,
      projectionStartDate,
      projectionEndDate
    );
  }
}
