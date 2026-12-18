import React from 'react';
import {
  View,
  FlatList,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  FilterChip,
  AdvancedFilterChip,
  formatMonthYear,
} from './FilterChip';
import { ScreenContainer } from './ScreenContainer';
import { Text } from './Text';
import { EmptyState } from './EmptyState';
import { LoadingState } from './LoadingState';
import { PaymentModal } from './PaymentModal';
import { EditInstallmentSheet } from './EditInstallmentSheet';
import { MonthPickerSheet } from './MonthPickerSheet';
import { SearchablePickerSheet } from './SearchablePickerSheet';
import type {
  PayableInstallment,
  PaymentMethod,
  ReceivableInstallment,
  UpdateInstallmentInput,
} from '@lib/types';

export type AccountStatusFilter = 'ALL' | 'PENDING' | 'PARTIAL' | 'PAID';

export interface AccountListFilterOption {
  value: AccountStatusFilter;
  label: string;
}

interface CounterpartyOption {
  id: string;
  name: string;
}

interface AccountListScreenProps<TItem extends { id: string }> {
  title: string;
  fabColor: string;
  emptyAllDescription: string;
  emptyStatusDescription: (status: AccountStatusFilter) => string;
  filterOptions: AccountListFilterOption[];
  statusFilter: AccountStatusFilter;
  onStatusFilterChange: (status: AccountStatusFilter) => void;
  nextDueMonth: string | null;
  onNextDueMonthChange: (month: string | null) => void;
  monthPickerOpen: boolean;
  onMonthPickerOpenChange: (open: boolean) => void;
  counterpartyFilterLabel: string;
  counterpartyFilter: CounterpartyOption | null;
  onCounterpartyFilterChange: (item: CounterpartyOption | null) => void;
  counterpartyPickerOpen: boolean;
  onCounterpartyPickerOpenChange: (open: boolean) => void;
  counterpartyPickerTitle: string;
  counterpartySearchPlaceholder: string;
  counterpartyItems: CounterpartyOption[];
  counterpartyLoading: boolean;
  onCounterpartySearchChange: (search: string) => void;
  items: TItem[];
  total: number;
  isLoading: boolean;
  isError: boolean;
  isRefetching: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage: boolean;
  onRefetch: () => void;
  onFetchNextPage: () => void;
  renderCard: (item: TItem) => React.ReactNode;
  paymentModalVisible: boolean;
  paymentModalTitle: string;
  paymentModalDefaultAmount?: number;
  paymentModalConfirmLabel: string;
  paymentModalLoading: boolean;
  onPaymentModalClose: () => void;
  onPaymentModalConfirm: (
    amount: number,
    method: PaymentMethod,
    paymentDate: string,
    adjustInstallmentAmount?: boolean
  ) => void;
  editSheetVisible: boolean;
  editingInstallment: PayableInstallment | ReceivableInstallment | null;
  editSheetLoadingDetail: boolean;
  editSheetLoading: boolean;
  onEditSheetClose: () => void;
  onEditSheetSubmit: (data: UpdateInstallmentInput) => void;
  onOpenCreateSheet: () => void;
  createSheet: React.ReactNode;
}

export function AccountListScreen<TItem extends { id: string }>({
  title,
  fabColor,
  emptyAllDescription,
  emptyStatusDescription,
  filterOptions,
  statusFilter,
  onStatusFilterChange,
  nextDueMonth,
  onNextDueMonthChange,
  monthPickerOpen,
  onMonthPickerOpenChange,
  counterpartyFilterLabel,
  counterpartyFilter,
  onCounterpartyFilterChange,
  counterpartyPickerOpen,
  onCounterpartyPickerOpenChange,
  counterpartyPickerTitle,
  counterpartySearchPlaceholder,
  counterpartyItems,
  counterpartyLoading,
  onCounterpartySearchChange,
  items,
  total,
  isLoading,
  isError,
  isRefetching,
  hasNextPage,
  isFetchingNextPage,
  onRefetch,
  onFetchNextPage,
  renderCard,
  paymentModalVisible,
  paymentModalTitle,
  paymentModalDefaultAmount,
  paymentModalConfirmLabel,
  paymentModalLoading,
  onPaymentModalClose,
  onPaymentModalConfirm,
  editSheetVisible,
  editingInstallment,
  editSheetLoadingDetail,
  editSheetLoading,
  onEditSheetClose,
  onEditSheetSubmit,
  onOpenCreateSheet,
  createSheet,
}: AccountListScreenProps<TItem>) {
  const isFiltered =
    statusFilter !== 'ALL' || !!nextDueMonth || !!counterpartyFilter;

  return (
    <ScreenContainer withoutPadding>
      <FlatList
        style={{ flex: 1 }}
        automaticallyAdjustContentInsets={false}
        automaticallyAdjustsScrollIndicatorInsets={false}
        data={isLoading || isError ? [] : items}
        keyExtractor={item => item.id}
        ListHeaderComponent={
          <View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 16,
                paddingTop: 16,
                paddingBottom: 8,
              }}
            >
              <Text
                variant="heading"
                weight="bold"
                className="text-neutral-900"
              >
                {title}
              </Text>
              {!isLoading && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: isFiltered ? '#e3f2fd' : '#f5f5f5',
                    borderRadius: 12,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    gap: 4,
                  }}
                >
                  {isFiltered && (
                    <MaterialCommunityIcons
                      name="filter-check"
                      size={12}
                      color="#1976d2"
                    />
                  )}
                  <Text
                    variant="label"
                    weight="semibold"
                    style={{ color: isFiltered ? '#1976d2' : '#757575' }}
                  >
                    {total} {total === 1 ? 'conta' : 'contas'}
                  </Text>
                </View>
              )}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ height: 50 }}
              contentContainerStyle={{
                paddingHorizontal: 16,
                paddingTop: 8,
                paddingBottom: 8,
              }}
            >
              {filterOptions.map(option => (
                <FilterChip
                  key={option.value}
                  label={option.label}
                  active={statusFilter === option.value}
                  onPress={() => onStatusFilterChange(option.value)}
                />
              ))}
              <View
                style={{
                  width: 1,
                  height: 18,
                  backgroundColor: '#e0e0e0',
                  marginHorizontal: 6,
                  alignSelf: 'center',
                }}
              />
              <AdvancedFilterChip
                icon="calendar-month-outline"
                label={nextDueMonth ? formatMonthYear(nextDueMonth) : 'Mês'}
                active={!!nextDueMonth}
                onPress={() => onMonthPickerOpenChange(true)}
                onClear={() => onNextDueMonthChange(null)}
              />
              <AdvancedFilterChip
                icon="account-outline"
                label={
                  counterpartyFilter
                    ? counterpartyFilter.name
                    : counterpartyFilterLabel
                }
                active={!!counterpartyFilter}
                onPress={() => onCounterpartyPickerOpenChange(true)}
                onClear={() => onCounterpartyFilterChange(null)}
              />
            </ScrollView>
          </View>
        }
        contentContainerStyle={{ paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching && !isFetchingNextPage}
            onRefresh={onRefetch}
            colors={['#1976d2']}
            tintColor="#1976d2"
          />
        }
        renderItem={({ item }) => (
          <View style={{ paddingHorizontal: 16 }}>{renderCard(item)}</View>
        )}
        ListEmptyComponent={
          isLoading ? (
            <LoadingState />
          ) : isError ? (
            <EmptyState
              icon="wifi-off"
              title="Erro ao carregar"
              description="Não foi possível buscar as contas."
              actionLabel="Tentar novamente"
              onAction={onRefetch}
            />
          ) : (
            <EmptyState
              icon="check-circle-outline"
              title="Nenhuma conta encontrada"
              description={
                statusFilter === 'ALL'
                  ? emptyAllDescription
                  : emptyStatusDescription(statusFilter)
              }
            />
          )
        }
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) {
            onFetchNextPage();
          }
        }}
        onEndReachedThreshold={0.3}
        ListFooterComponent={
          isFetchingNextPage ? (
            <LoadingState message="Carregando mais..." />
          ) : null
        }
      />

      <PaymentModal
        visible={paymentModalVisible}
        title={paymentModalTitle}
        defaultAmount={paymentModalDefaultAmount}
        loading={paymentModalLoading}
        onClose={onPaymentModalClose}
        onConfirm={onPaymentModalConfirm}
        confirmLabel={paymentModalConfirmLabel}
      />

      <EditInstallmentSheet
        visible={editSheetVisible}
        installment={editingInstallment}
        loadingDetail={editSheetLoadingDetail}
        loading={editSheetLoading}
        onClose={onEditSheetClose}
        onSubmit={onEditSheetSubmit}
      />

      <TouchableOpacity
        onPress={onOpenCreateSheet}
        activeOpacity={0.85}
        style={{
          position: 'absolute',
          bottom: 28,
          right: 20,
          width: 56,
          height: 56,
          borderRadius: 28,
          backgroundColor: fabColor,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: fabColor,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.35,
          shadowRadius: 8,
          elevation: 8,
        }}
      >
        <MaterialCommunityIcons name="plus" size={28} color="#fff" />
      </TouchableOpacity>

      {createSheet}

      <MonthPickerSheet
        visible={monthPickerOpen}
        value={nextDueMonth}
        onChange={onNextDueMonthChange}
        onClose={() => onMonthPickerOpenChange(false)}
      />

      <SearchablePickerSheet
        visible={counterpartyPickerOpen}
        title={counterpartyPickerTitle}
        items={counterpartyItems}
        isLoading={counterpartyLoading}
        onSelect={item => {
          onCounterpartyFilterChange(item);
          onCounterpartyPickerOpenChange(false);
        }}
        onClose={() => {
          onCounterpartyPickerOpenChange(false);
          onCounterpartySearchChange('');
        }}
        onSearchChange={onCounterpartySearchChange}
        searchPlaceholder={counterpartySearchPlaceholder}
      />
    </ScreenContainer>
  );
}
