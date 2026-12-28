import { Injectable, Optional } from '@nestjs/common';
import { RecurrenceMaterializationService } from '../recurrences';
import {
  GetPaymentsReportUseCase,
  GetPaymentsReportDetailsUseCase,
  GetInstallmentItemsReportUseCase,
  GetInstallmentItemsGroupedReportUseCase,
  GetInstallmentItemsGroupedByTagReportUseCase,
  GetPendingAccountsReportUseCase,
  GetAccountRankingReportUseCase,
} from './use-cases';
import {
  PaymentsReportFilterDto,
  PaymentsReportResponseDto,
  PaymentsReportDetailsResponseDto,
  InstallmentItemsReportFilterDto,
  InstallmentItemsReportResponseDto,
  InstallmentItemsGroupedResponseDto,
  InstallmentItemsGroupedByTagResponseDto,
  PendingAccountsReportFilterDto,
  PendingAccountsReportResponseDto,
  AccountRankingReportFilterDto,
  AccountRankingReportResponseDto,
} from './dto';

@Injectable()
export class ReportsService {
  constructor(
    private readonly getPaymentsReportUseCase: GetPaymentsReportUseCase,
    private readonly getPaymentsReportDetailsUseCase: GetPaymentsReportDetailsUseCase,
    private readonly getInstallmentItemsReportUseCase: GetInstallmentItemsReportUseCase,
    private readonly getInstallmentItemsGroupedReportUseCase: GetInstallmentItemsGroupedReportUseCase,
    private readonly getInstallmentItemsGroupedByTagReportUseCase: GetInstallmentItemsGroupedByTagReportUseCase,
    private readonly getPendingAccountsReportUseCase: GetPendingAccountsReportUseCase,
    private readonly getAccountRankingReportUseCase: GetAccountRankingReportUseCase,
    @Optional()
    private readonly recurrenceMaterializationService?: RecurrenceMaterializationService
  ) {}

  async getPaymentsReport(
    organizationId: string,
    filters: PaymentsReportFilterDto
  ): Promise<PaymentsReportResponseDto> {
    return this.getPaymentsReportUseCase.execute(organizationId, filters);
  }

  async getPaymentsReportDetails(
    organizationId: string,
    filters: PaymentsReportFilterDto
  ): Promise<PaymentsReportDetailsResponseDto> {
    return this.getPaymentsReportDetailsUseCase.execute(
      organizationId,
      filters
    );
  }

  async getInstallmentItemsReport(
    organizationId: string,
    filters: InstallmentItemsReportFilterDto
  ): Promise<InstallmentItemsReportResponseDto> {
    return this.getInstallmentItemsReportUseCase.execute(
      organizationId,
      filters
    );
  }

  async getInstallmentItemsGroupedReport(
    organizationId: string,
    filters: InstallmentItemsReportFilterDto
  ): Promise<InstallmentItemsGroupedResponseDto> {
    return this.getInstallmentItemsGroupedReportUseCase.execute(
      organizationId,
      filters
    );
  }

  async getInstallmentItemsGroupedByTagReport(
    organizationId: string,
    filters: InstallmentItemsReportFilterDto
  ): Promise<InstallmentItemsGroupedByTagResponseDto> {
    return this.getInstallmentItemsGroupedByTagReportUseCase.execute(
      organizationId,
      filters
    );
  }

  async getPendingAccountsReport(
    organizationId: string,
    filters: PendingAccountsReportFilterDto
  ): Promise<PendingAccountsReportResponseDto> {
    if (this.recurrenceMaterializationService) {
      await this.recurrenceMaterializationService.ensureUpToDate(
        organizationId
      );
    }
    return this.getPendingAccountsReportUseCase.execute(
      organizationId,
      filters
    );
  }

  async getAccountRankingReport(
    organizationId: string,
    filters: AccountRankingReportFilterDto
  ): Promise<AccountRankingReportResponseDto> {
    if (this.recurrenceMaterializationService) {
      await this.recurrenceMaterializationService.ensureUpToDate(
        organizationId
      );
    }
    return this.getAccountRankingReportUseCase.execute(organizationId, filters);
  }
}
