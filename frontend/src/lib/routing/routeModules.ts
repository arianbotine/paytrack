import { lazyWithRetry, type LazyRouteComponent } from './lazyWithRetry';

export const LoginPage = lazyWithRetry(() =>
  import('@/features/auth/pages/LoginPage').then(m => ({
    default: m.LoginPage,
  }))
);

export const RegisterPage = lazyWithRetry(() =>
  import('@/features/auth/pages/RegisterPage').then(m => ({
    default: m.RegisterPage,
  }))
);

export const SelectOrganizationPage = lazyWithRetry(() =>
  import('@/features/auth/pages/SelectOrganizationPage').then(m => ({
    default: m.SelectOrganizationPage,
  }))
);

export const ChangePasswordPage = lazyWithRetry(() =>
  import('@/features/auth/pages/ChangePasswordPage').then(m => ({
    default: m.ChangePasswordPage,
  }))
);

export const DashboardPage = lazyWithRetry(() =>
  import('@/features/dashboard/pages/DashboardPage').then(m => ({
    default: m.DashboardPage,
  }))
);

export const AdminDashboardPage = lazyWithRetry(() =>
  import('@/features/admin/pages/AdminDashboardPage').then(m => ({
    default: m.AdminDashboardPage,
  }))
);

export const AdminOrganizationsPage = lazyWithRetry(() =>
  import('@/features/admin/pages/AdminOrganizationsPage').then(m => ({
    default: m.AdminOrganizationsPage,
  }))
);

export const AdminUsersPage = lazyWithRetry(() =>
  import('@/features/admin/pages/AdminUsersPage').then(m => ({
    default: m.AdminUsersPage,
  }))
);

export const AdminInviteCodesPage = lazyWithRetry(() =>
  import('@/features/admin/pages/AdminInviteCodesPage').then(m => ({
    default: m.AdminInviteCodesPage,
  }))
);

export const AdminSystemSettingsPage = lazyWithRetry(() =>
  import('@/features/admin/pages/AdminSystemSettingsPage').then(m => ({
    default: m.AdminSystemSettingsPage,
  }))
);

export const CustomersPage = lazyWithRetry(() =>
  import('@/features/customers/pages/CustomersPage').then(m => ({
    default: m.CustomersPage,
  }))
);

export const VendorsPage = lazyWithRetry(() =>
  import('@/features/vendors/pages/VendorsPage').then(m => ({
    default: m.VendorsPage,
  }))
);

export const CategoriesPage = lazyWithRetry(() =>
  import('@/features/categories/pages/CategoriesPage').then(m => ({
    default: m.CategoriesPage,
  }))
);

export const TagsPage = lazyWithRetry(() =>
  import('@/features/tags/pages/TagsPage').then(m => ({
    default: m.TagsPage,
  }))
);

export const PayablesPage = lazyWithRetry(() =>
  import('@/features/payables/pages/PayablesPage').then(m => ({
    default: m.PayablesPage,
  }))
);

export const ReceivablesPage = lazyWithRetry(() =>
  import('@/features/receivables/pages/ReceivablesPage').then(m => ({
    default: m.ReceivablesPage,
  }))
);

export const PaymentsPage = lazyWithRetry(() =>
  import('@/features/payments/pages/PaymentsPage').then(m => ({
    default: m.PaymentsPage,
  }))
);

export const BatchImportPage = lazyWithRetry(() =>
  import('@/features/batch-import/pages/BatchImportPage').then(m => ({
    default: m.default,
  }))
);

export const UsersPage = lazyWithRetry(() =>
  import('@/features/users/pages/UsersPage').then(m => ({
    default: m.UsersPage,
  }))
);

export const ReportsPage = lazyWithRetry(() =>
  import('@/features/reports/pages/ReportsPage').then(m => ({
    default: m.default,
  }))
);

export const PaymentsReportPage = lazyWithRetry(() =>
  import('@/features/reports/pages/PaymentsReportPage').then(m => ({
    default: m.default,
  }))
);

export const InstallmentItemsReportPage = lazyWithRetry(() =>
  import('@/features/reports/pages/InstallmentItemsReportPage').then(m => ({
    default: m.default,
  }))
);

export const PendingAccountsReportPage = lazyWithRetry(() =>
  import('@/features/reports/pages/PendingAccountsReportPage').then(m => ({
    default: m.default,
  }))
);

export const AccountRankingReportPage = lazyWithRetry(() =>
  import('@/features/reports/pages/AccountRankingReportPage').then(m => ({
    default: m.default,
  }))
);

export const OrganizationSettingsPage = lazyWithRetry(() =>
  import('@/features/organization/pages/OrganizationSettingsPage').then(m => ({
    default: m.OrganizationSettingsPage,
  }))
);

export const IntegrationsPage = lazyWithRetry(() =>
  import('@/features/integrations/pages/IntegrationsPage').then(m => ({
    default: m.IntegrationsPage,
  }))
);

export const AppointmentsPage = lazyWithRetry(() =>
  import('@/features/appointments/pages/AppointmentsPage').then(m => ({
    default: m.AppointmentsPage,
  }))
);

export const TicketsListPage = lazyWithRetry(() =>
  import('@/features/tickets/pages/TicketsListPage').then(m => ({
    default: m.TicketsListPage,
  }))
);

export const TicketDetailPage = lazyWithRetry(() =>
  import('@/features/tickets/pages/TicketDetailPage').then(m => ({
    default: m.TicketDetailPage,
  }))
);

export const AdminTicketsListPage = lazyWithRetry(() =>
  import('@/features/tickets/pages/AdminTicketsListPage').then(m => ({
    default: m.AdminTicketsListPage,
  }))
);

export const AdminTicketDetailPage = lazyWithRetry(() =>
  import('@/features/tickets/pages/AdminTicketDetailPage').then(m => ({
    default: m.AdminTicketDetailPage,
  }))
);

const routeModuleByPath: Record<string, LazyRouteComponent<any>> = {
  '/dashboard': DashboardPage,
  '/payables': PayablesPage,
  '/receivables': ReceivablesPage,
  '/payments': PaymentsPage,
  '/appointments': AppointmentsPage,
  '/reports': ReportsPage,
  '/reports/payments': PaymentsReportPage,
  '/reports/installment-items': InstallmentItemsReportPage,
  '/reports/pending-accounts': PendingAccountsReportPage,
  '/reports/account-ranking': AccountRankingReportPage,
  '/batch-import': BatchImportPage,
  '/customers': CustomersPage,
  '/vendors': VendorsPage,
  '/categories': CategoriesPage,
  '/tags': TagsPage,
  '/users': UsersPage,
  '/organization-settings': OrganizationSettingsPage,
  '/integrations': IntegrationsPage,
  '/tickets': TicketsListPage,
  '/change-password': ChangePasswordPage,
  '/admin': AdminDashboardPage,
  '/admin/organizations': AdminOrganizationsPage,
  '/admin/invite-codes': AdminInviteCodesPage,
  '/admin/tickets': AdminTicketsListPage,
  '/admin/system-settings': AdminSystemSettingsPage,
  '/admin/users': AdminUsersPage,
};

/**
 * Inicia antecipadamente o download do chunk de uma rota conhecida.
 */
export function preloadRoute(path: string): void {
  const normalizedPath = path.split('?')[0];
  const routeModule = routeModuleByPath[normalizedPath];
  if (routeModule && !routeModule.isLoaded()) {
    void routeModule.preload();
  }
}
