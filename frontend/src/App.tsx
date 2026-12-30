import { Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuthStore, isAuthenticated } from './lib/stores/authStore';
import {
  resolvePostAuthRoute,
  sanitizeReturnPath,
} from './features/auth/utils/resolvePostAuthRoute';
import { useAuthBootstrap } from './lib/hooks/useAuthBootstrap';
import { useServerKeepAlive } from './lib/hooks/useServerKeepAlive';
import { useOrganizationChangeHandler } from './lib/hooks/useOrganizationChangeHandler';
import { useOrganizationSettings } from './features/organization/hooks/useOrganizationSettings';
import { MainLayout } from './shared/components/Layout/MainLayout';
import { AdminLayout } from './shared/components/Layout/AdminLayout';
import { GlobalNotification } from './shared/components/GlobalNotification';
import { LoadingOverlay } from './shared/components';
import { ErrorBoundary } from './shared/components/ErrorBoundary';
import { ServerWakeupDialog } from './shared/components/ServerWakeupDialog';
import {
  AccountRankingReportPage,
  AdminDashboardPage,
  AdminInviteCodesPage,
  AdminOrganizationsPage,
  AdminSystemSettingsPage,
  AdminTicketDetailPage,
  AdminTicketsListPage,
  AdminUsersPage,
  AppointmentsPage,
  BatchImportPage,
  CategoriesPage,
  ChangePasswordPage,
  CustomersPage,
  DashboardPage,
  InstallmentItemsReportPage,
  IntegrationsPage,
  LoginPage,
  OrganizationSettingsPage,
  PayablesPage,
  PaymentsPage,
  PaymentsReportPage,
  PendingAccountsReportPage,
  ReceivablesPage,
  RegisterPage,
  ReportsPage,
  SelectOrganizationPage,
  TagsPage,
  TicketDetailPage,
  TicketsListPage,
  UsersPage,
  VendorsPage,
} from './lib/routing/routeModules';

function getTopLevelBoundaryKey(pathname: string): string {
  if (
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/select-organization'
  ) {
    return pathname;
  }
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return 'admin';
  }
  return 'app';
}

function PrivateRoute({ children }: Readonly<{ children: React.ReactNode }>) {
  const location = useLocation();
  const isBootstrapping = useAuthStore(state => state.isBootstrapping);
  const authenticated = useAuthStore(isAuthenticated);
  const user = useAuthStore(state => state.user);

  if (isBootstrapping) {
    return <LoadingOverlay open />;
  }

  if (!authenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (!user.currentOrganization) {
    const destination = resolvePostAuthRoute(user);
    const intendedPath = sanitizeReturnPath(
      `${location.pathname}${location.search}`,
      ''
    );

    return (
      <Navigate
        to={destination}
        replace
        state={intendedPath ? { from: intendedPath } : undefined}
      />
    );
  }

  return <>{children}</>;
}

function AdminRoute({ children }: Readonly<{ children: React.ReactNode }>) {
  const isBootstrapping = useAuthStore(state => state.isBootstrapping);
  const authenticated = useAuthStore(isAuthenticated);
  const user = useAuthStore(state => state.user);

  if (isBootstrapping) {
    return <LoadingOverlay open />;
  }

  if (!authenticated) {
    return <Navigate to="/login" />;
  }

  if (!user?.isSystemAdmin) {
    return <Navigate to="/dashboard" />;
  }

  return <>{children}</>;
}

function SchedulingRoute({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { data: orgSettings, isLoading } = useOrganizationSettings();

  if (isLoading) {
    return <LoadingOverlay open />;
  }

  if (!orgSettings?.schedulingEnabled) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

function App() {
  const location = useLocation();
  const topLevelBoundaryKey = getTopLevelBoundaryKey(location.pathname);

  useAuthBootstrap();
  useServerKeepAlive();
  useOrganizationChangeHandler();

  return (
    <ErrorBoundary>
      <GlobalNotification />
      <ServerWakeupDialog />
      <Suspense key={topLevelBoundaryKey} fallback={<LoadingOverlay open />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/select-organization"
            element={<SelectOrganizationPage />}
          />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminLayout />
              </AdminRoute>
            }
          >
            <Route index element={<AdminDashboardPage />} />
            <Route path="organizations" element={<AdminOrganizationsPage />} />
            <Route path="invite-codes" element={<AdminInviteCodesPage />} />
            <Route path="tickets" element={<AdminTicketsListPage />} />
            <Route path="tickets/:id" element={<AdminTicketDetailPage />} />
            <Route
              path="system-settings"
              element={<AdminSystemSettingsPage />}
            />
            <Route path="users" element={<AdminUsersPage />} />
          </Route>
          <Route
            path="/"
            element={
              <PrivateRoute>
                <MainLayout />
              </PrivateRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="change-password" element={<ChangePasswordPage />} />
            <Route path="integrations" element={<IntegrationsPage />} />
            <Route
              path="organization-settings"
              element={<OrganizationSettingsPage />}
            />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="reports/payments" element={<PaymentsReportPage />} />
            <Route
              path="reports/installment-items"
              element={<InstallmentItemsReportPage />}
            />
            <Route
              path="reports/pending-accounts"
              element={<PendingAccountsReportPage />}
            />
            <Route
              path="reports/account-ranking"
              element={<AccountRankingReportPage />}
            />
            <Route path="payables" element={<PayablesPage />} />
            <Route path="receivables" element={<ReceivablesPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route
              path="appointments"
              element={
                <SchedulingRoute>
                  <AppointmentsPage />
                </SchedulingRoute>
              }
            />
            <Route path="batch-import" element={<BatchImportPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="vendors" element={<VendorsPage />} />
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="tags" element={<TagsPage />} />
            <Route path="tickets" element={<TicketsListPage />} />
            <Route path="tickets/:id" element={<TicketDetailPage />} />
            <Route path="users" element={<UsersPage />} />
          </Route>
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default App;
