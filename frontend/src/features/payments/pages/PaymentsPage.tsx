import React, { useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box } from '@mui/material';
import { AnimatedPage } from '../../../shared/components';
import { PageHeader } from '../../../shared/components/PageHeader';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { PaymentsTable } from '../components/PaymentsTable';
import {
  PaymentFilters,
  EditPaymentDialog,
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
import type { Payment } from '../types';

export const PaymentsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFilters = parsePaymentFiltersFromSearchParams(searchParams);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);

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
      searchParams,
      setSearchParams,
    ]
  );

  const {
    data: payments,
    isLoading,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = usePayments({
    paymentMethod: methodFilter,
    type: typeFilter === 'ALL' ? null : typeFilter,
    vendorId: vendorFilter,
    customerId: customerFilter,
    paymentDateFrom: dateFromFilter,
    paymentDateTo: dateToFilter,
  });

  const { data: vendors = [] } = useVendors();
  const { data: customers = [] } = useCustomers();

  const handleCloseDeleteDialog = useCallback(() => {
    setDeleteDialogOpen(false);
    setSelectedPayment(null);
  }, []);

  const handleCloseEditDialog = useCallback(() => {
    setEditDialogOpen(false);
    setSelectedPayment(null);
  }, []);

  const { deleteMutation, isDeleting } = usePaymentOperations({
    onDeleteSuccess: handleCloseDeleteDialog,
    onUpdateSuccess: handleCloseEditDialog,
  });

  const handleEdit = useCallback((payment: Payment) => {
    setSelectedPayment(payment);
    setEditDialogOpen(true);
  }, []);

  const handleDelete = useCallback((payment: Payment) => {
    setSelectedPayment(payment);
    setDeleteDialogOpen(true);
  }, []);

  const confirmDelete = useCallback(() => {
    if (selectedPayment) {
      deleteMutation.mutate(selectedPayment.id);
    }
  }, [deleteMutation, selectedPayment]);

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

  const handleClearAllFilters = useCallback(() => {
    setMethodFilter([]);
    setTypeFilter('ALL');
    setVendorFilter(null);
    setCustomerFilter(null);
    setDateFromFilter(null);
    setDateToFilter(null);
    syncFiltersToUrl({
      method: [],
      type: 'ALL',
      vendorId: null,
      customerId: null,
      dateFrom: null,
      dateTo: null,
    });
  }, [syncFiltersToUrl]);

  return (
    <AnimatedPage>
      <Box>
        <PageHeader
          title="Pagamentos"
          subtitle="Histórico de pagamentos e recebimentos"
        />

        <PaymentFilters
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
          onClearAll={handleClearAllFilters}
        />

        <PaymentsTable
          payments={payments}
          isLoading={isLoading}
          hasNextPage={hasNextPage}
          isFetchingNextPage={isFetchingNextPage}
          onLoadMore={fetchNextPage}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />

        <EditPaymentDialog
          open={editDialogOpen}
          onClose={handleCloseEditDialog}
          payment={selectedPayment}
        />

        <ConfirmDialog
          open={deleteDialogOpen}
          title="Excluir Pagamento"
          message="Tem certeza que deseja excluir este pagamento? O saldo da conta será restaurado."
          confirmLabel="Excluir"
          onConfirm={confirmDelete}
          onCancel={handleCloseDeleteDialog}
          isLoading={isDeleting}
        />
      </Box>
    </AnimatedPage>
  );
};
