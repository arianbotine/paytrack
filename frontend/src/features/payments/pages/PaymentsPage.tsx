import React, { useState, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button } from '@mui/material';
import { AnimatedPage } from '../../../shared/components';
import { PageHeader } from '../../../shared/components/PageHeader';
import { useAuthStore } from '../../../lib/stores/authStore';
import { useUIStore } from '../../../lib/stores/uiStore';
import { PaymentsTable } from '../components/PaymentsTable';
import {
  DeletePaymentDialog,
  EditPaymentDialog,
  PaymentFilters,
  PaymentSummaryBar,
  type PaymentTypeFilter,
} from '../components';
import { usePayments, usePaymentOperations } from '../hooks/usePayments';
import { useVendors } from '../../payables/hooks/usePayables';
import { useCustomers } from '../../receivables/hooks/useReceivables';
import {
  parsePaymentFiltersFromSearchParams,
  serializePaymentFiltersToSearchParams,
  type PaymentListFilterState,
} from '../../../shared/utils/filterSearchParams';
import { exportPaymentsCsv } from '../utils/exportPaymentsCsv';
import { buildAccountDeepLink } from '../utils/paymentVisuals';
import type { Payment, PaymentSortBy, PaymentSortOrder } from '../types';

const EDIT_ROLES = new Set(['OWNER', 'ADMIN', 'ACCOUNTANT']);
const DELETE_ROLES = new Set(['OWNER', 'ADMIN']);

export const PaymentsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showNotification } = useUIStore();
  const role = useAuthStore(state => state.user?.currentOrganization?.role);
  const canEdit = Boolean(role && EDIT_ROLES.has(role));
  const canDelete = Boolean(role && DELETE_ROLES.has(role));

  const initialFilters = parsePaymentFiltersFromSearchParams(searchParams);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [postDeleteLink, setPostDeleteLink] = useState<string | null>(null);

  const [searchFilter, setSearchFilter] = useState<string>(
    initialFilters.search
  );
  const [sortBy, setSortBy] = useState<PaymentSortBy>(initialFilters.sortBy);
  const [sortOrder, setSortOrder] = useState<PaymentSortOrder>(
    initialFilters.sortOrder
  );
  const [methodFilter, setMethodFilter] = useState<string[]>(
    initialFilters.method
  );
  const [typeFilter, setTypeFilter] = useState<PaymentTypeFilter>(
    initialFilters.type
  );
  const [vendorFilter, setVendorFilter] = useState<string | null>(
    initialFilters.vendorId
  );
  const [customerFilter, setCustomerFilter] = useState<string | null>(
    initialFilters.customerId
  );
  const [dateFromFilter, setDateFromFilter] = useState<string | null>(
    initialFilters.dateFrom
  );
  const [dateToFilter, setDateToFilter] = useState<string | null>(
    initialFilters.dateTo
  );

  const syncFiltersToUrl = useCallback(
    (nextPartial: Partial<PaymentListFilterState>) => {
      const merged: PaymentListFilterState = {
        method: nextPartial.method ?? methodFilter,
        type: nextPartial.type ?? typeFilter,
        vendorId:
          nextPartial.vendorId !== undefined
            ? nextPartial.vendorId
            : vendorFilter,
        customerId:
          nextPartial.customerId !== undefined
            ? nextPartial.customerId
            : customerFilter,
        dateFrom:
          nextPartial.dateFrom !== undefined
            ? nextPartial.dateFrom
            : dateFromFilter,
        dateTo:
          nextPartial.dateTo !== undefined ? nextPartial.dateTo : dateToFilter,
        search:
          nextPartial.search !== undefined ? nextPartial.search : searchFilter,
        sortBy: nextPartial.sortBy ?? sortBy,
        sortOrder: nextPartial.sortOrder ?? sortOrder,
      };
      setSearchParams(
        serializePaymentFiltersToSearchParams(searchParams, merged),
        { replace: true }
      );
    },
    [
      methodFilter,
      typeFilter,
      vendorFilter,
      customerFilter,
      dateFromFilter,
      dateToFilter,
      searchFilter,
      sortBy,
      sortOrder,
      searchParams,
      setSearchParams,
    ]
  );

  const queryParams = useMemo(
    () => ({
      paymentMethod: methodFilter,
      type: typeFilter === 'ALL' ? null : typeFilter,
      vendorId: vendorFilter,
      customerId: customerFilter,
      paymentDateFrom: dateFromFilter,
      paymentDateTo: dateToFilter,
      search: searchFilter || null,
      sortBy,
      sortOrder,
    }),
    [
      methodFilter,
      typeFilter,
      vendorFilter,
      customerFilter,
      dateFromFilter,
      dateToFilter,
      searchFilter,
      sortBy,
      sortOrder,
    ]
  );

  const {
    data: payments,
    total,
    summary,
    isLoading,
    isError,
    isFetching,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    refetch,
  } = usePayments(queryParams);

  const { data: vendors = [] } = useVendors();
  const { data: customers = [] } = useCustomers();

  const handleCloseDeleteDialog = useCallback(() => {
    setDeleteDialogOpen(false);
  }, []);

  const handleCloseEditDialog = useCallback(() => {
    setEditDialogOpen(false);
  }, []);

  const handleDialogExited = useCallback(() => {
    setSelectedPayment(null);
  }, []);

  const { deleteMutation, isDeleting } = usePaymentOperations({
    onDeleteSuccess: () => {
      const accountLink = buildAccountDeepLink(selectedPayment?.allocations[0]);
      setPostDeleteLink(accountLink);
      handleCloseDeleteDialog();
    },
    onUpdateSuccess: handleCloseEditDialog,
  });

  const handleEdit = useCallback((payment: Payment) => {
    setSelectedPayment(payment);
    setEditDialogOpen(true);
  }, []);

  const handleDelete = useCallback((payment: Payment) => {
    setPostDeleteLink(null);
    setSelectedPayment(payment);
    setDeleteDialogOpen(true);
  }, []);

  const confirmDelete = useCallback(() => {
    if (selectedPayment) {
      deleteMutation.mutate(selectedPayment.id);
    }
  }, [deleteMutation, selectedPayment]);

  const handleSearchChange = useCallback(
    (search: string) => {
      setSearchFilter(search);
      syncFiltersToUrl({ search });
    },
    [syncFiltersToUrl]
  );

  const handleSortChange = useCallback(
    (nextSortBy: PaymentSortBy, nextSortOrder: PaymentSortOrder) => {
      setSortBy(nextSortBy);
      setSortOrder(nextSortOrder);
      syncFiltersToUrl({ sortBy: nextSortBy, sortOrder: nextSortOrder });
    },
    [syncFiltersToUrl]
  );

  const handleMethodChange = useCallback(
    (methods: string[]) => {
      setMethodFilter(methods);
      syncFiltersToUrl({ method: methods });
    },
    [syncFiltersToUrl]
  );

  const handleTypeChange = useCallback(
    (type: PaymentTypeFilter) => {
      setTypeFilter(type);
      syncFiltersToUrl({ type });
    },
    [syncFiltersToUrl]
  );

  const handleVendorChange = useCallback(
    (vendorId: string | null) => {
      setVendorFilter(vendorId);
      syncFiltersToUrl({ vendorId });
    },
    [syncFiltersToUrl]
  );

  const handleCustomerChange = useCallback(
    (customerId: string | null) => {
      setCustomerFilter(customerId);
      syncFiltersToUrl({ customerId });
    },
    [syncFiltersToUrl]
  );

  const handleDateFromChange = useCallback(
    (date: string | null) => {
      setDateFromFilter(date);
      syncFiltersToUrl({ dateFrom: date });
    },
    [syncFiltersToUrl]
  );

  const handleDateToChange = useCallback(
    (date: string | null) => {
      setDateToFilter(date);
      syncFiltersToUrl({ dateTo: date });
    },
    [syncFiltersToUrl]
  );

  const handleDateRangeChange = useCallback(
    (from: string | null, to: string | null) => {
      setDateFromFilter(from);
      setDateToFilter(to);
      syncFiltersToUrl({ dateFrom: from, dateTo: to });
    },
    [syncFiltersToUrl]
  );

  const handleClearAllFilters = useCallback(() => {
    setSearchFilter('');
    setSortBy('paymentDate');
    setSortOrder('desc');
    setMethodFilter([]);
    setTypeFilter('ALL');
    setVendorFilter(null);
    setCustomerFilter(null);
    setDateFromFilter(null);
    setDateToFilter(null);
    syncFiltersToUrl({
      search: '',
      sortBy: 'paymentDate',
      sortOrder: 'desc',
      method: [],
      type: 'ALL',
      vendorId: null,
      customerId: null,
      dateFrom: null,
      dateTo: null,
    });
  }, [syncFiltersToUrl]);

  const handleExportCsv = useCallback(async () => {
    setIsExporting(true);
    try {
      const result = await exportPaymentsCsv(queryParams);
      if (result.truncated) {
        showNotification(
          `CSV exportado com os primeiros ${result.exportedCount} registros. Refine os filtros para exportar o restante.`,
          'warning'
        );
      } else {
        showNotification(
          `${result.exportedCount} movimentações exportadas em CSV.`,
          'success'
        );
      }
    } catch {
      showNotification('Erro ao exportar movimentações em CSV.', 'error');
    } finally {
      setIsExporting(false);
    }
  }, [queryParams, showNotification]);

  const hasActiveFilters = Boolean(
    searchFilter.trim() ||
    methodFilter.length > 0 ||
    typeFilter !== 'ALL' ||
    vendorFilter ||
    customerFilter ||
    dateFromFilter ||
    dateToFilter
  );

  return (
    <AnimatedPage>
      <Box>
        <PageHeader
          title="Pagamentos"
          subtitle="Extrato operacional de pagamentos e recebimentos realizados"
        />

        {postDeleteLink && (
          <Alert
            severity="success"
            onClose={() => setPostDeleteLink(null)}
            sx={{ mb: 2 }}
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => navigate(postDeleteLink)}
                sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}
              >
                Ir para a conta
              </Button>
            }
          >
            Movimentação estornada com sucesso. O saldo da conta foi restaurado.
          </Alert>
        )}

        <PaymentFilters
          searchFilter={searchFilter}
          onSearchChange={handleSearchChange}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={handleSortChange}
          methodFilter={methodFilter}
          onMethodChange={handleMethodChange}
          typeFilter={typeFilter}
          onTypeChange={handleTypeChange}
          vendorFilter={vendorFilter}
          onVendorChange={handleVendorChange}
          vendors={vendors}
          customerFilter={customerFilter}
          onCustomerChange={handleCustomerChange}
          customers={customers}
          dateFromFilter={dateFromFilter}
          onDateFromChange={handleDateFromChange}
          dateToFilter={dateToFilter}
          onDateToChange={handleDateToChange}
          onDateRangeChange={handleDateRangeChange}
          onClearAll={handleClearAllFilters}
        />

        <PaymentSummaryBar
          summary={summary}
          loadedCount={payments.length}
          totalCount={total}
          isLoading={isLoading}
          isRefreshing={isFetching && !isLoading && !isFetchingNextPage}
          isExporting={isExporting}
          onRefresh={() => refetch()}
          onExportCsv={handleExportCsv}
        />

        <PaymentsTable
          payments={payments}
          isLoading={isLoading}
          isError={isError}
          hasActiveFilters={hasActiveFilters}
          canEdit={canEdit}
          canDelete={canDelete}
          hasNextPage={hasNextPage}
          isFetchingNextPage={isFetchingNextPage}
          onLoadMore={fetchNextPage}
          onRetry={() => refetch()}
          onClearFilters={handleClearAllFilters}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />

        <EditPaymentDialog
          open={editDialogOpen}
          onClose={handleCloseEditDialog}
          onExited={handleDialogExited}
          payment={selectedPayment}
        />

        <DeletePaymentDialog
          open={deleteDialogOpen}
          payment={selectedPayment}
          isDeleting={isDeleting}
          onConfirm={confirmDelete}
          onCancel={handleCloseDeleteDialog}
          onExited={handleDialogExited}
        />
      </Box>
    </AnimatedPage>
  );
};
