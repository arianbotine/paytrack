import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../lib/stores/authStore';
import {
  buildBatchContextKey,
  toggleBatchSelection,
  type BatchSelectableItem,
} from '../utils/batchSelection';
import {
  getDueDateRangeForPreset,
  parseAccountFiltersFromSearchParams,
  serializeAccountFiltersToSearchParams,
  type AccountListFilterState,
  type DueDatePreset,
} from '../utils/filterSearchParams';
import type { AccountSortBy, AccountSortOrder } from './useAccounts';

type AccountEntityParamKey = 'vendorId' | 'customerId';

/**
 * Gerencia estado de filtros, sincronização com query params, foco via URL
 * e seleção em lote compartilhados entre as páginas de Contas a Pagar e a Receber.
 */
export function useAccountWorkbenchFilters(
  entityParamKey: AccountEntityParamKey
) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFilters = parseAccountFiltersFromSearchParams(
    searchParams,
    entityParamKey
  );

  const [statusFilter, setStatusFilter] = useState<string[]>(
    initialFilters.status
  );
  const [entityFilter, setEntityFilter] = useState<string | null>(
    initialFilters.entityId
  );
  const [categoryFilter, setCategoryFilter] = useState<string | null>(
    initialFilters.categoryId
  );
  const [tagFilters, setTagFilters] = useState<string[]>(initialFilters.tagIds);
  const [duePreset, setDuePreset] = useState<DueDatePreset | null>(
    initialFilters.duePreset
  );
  const [searchFilter, setSearchFilter] = useState<string>(
    initialFilters.search
  );
  const [sortBy, setSortBy] = useState<AccountSortBy>(initialFilters.sortBy);
  const [sortOrder, setSortOrder] = useState<AccountSortOrder>(
    initialFilters.sortOrder
  );
  const [installmentTagFilters, setInstallmentTagFilters] = useState<string[]>(
    initialFilters.installmentTagIds
  );
  const [nextDueMonth, setNextDueMonth] = useState<string | null>(
    initialFilters.nextDueMonth
  );
  const [focusedAccountId, setFocusedAccountId] = useState<string | null>(() =>
    searchParams.get('accountId')
  );
  const [focusedInstallmentId, setFocusedInstallmentId] = useState<
    string | null
  >(() => searchParams.get('installmentId'));

  const [batchSelection, setBatchSelection] = useState<
    Map<string, BatchSelectableItem>
  >(() => new Map());
  const [batchDialogOpen, setBatchDialogOpen] = useState(false);

  const syncFiltersToUrl = useCallback(
    (nextPartial: Partial<AccountListFilterState>, clearFocus = false) => {
      const nextPreset =
        nextPartial.duePreset !== undefined ? nextPartial.duePreset : duePreset;
      const merged: AccountListFilterState = {
        status: nextPartial.status ?? statusFilter,
        entityId:
          nextPartial.entityId !== undefined
            ? nextPartial.entityId
            : entityFilter,
        categoryId:
          nextPartial.categoryId !== undefined
            ? nextPartial.categoryId
            : categoryFilter,
        tagIds: nextPartial.tagIds ?? tagFilters,
        installmentTagIds:
          nextPartial.installmentTagIds ?? installmentTagFilters,
        duePreset: nextPreset,
        nextDueMonth:
          nextPartial.nextDueMonth !== undefined
            ? nextPartial.nextDueMonth
            : nextDueMonth,
        search:
          nextPartial.search !== undefined ? nextPartial.search : searchFilter,
        sortBy: nextPartial.sortBy ?? sortBy,
        sortOrder: nextPartial.sortOrder ?? sortOrder,
      };

      const nextParams = serializeAccountFiltersToSearchParams(
        searchParams,
        merged,
        entityParamKey
      );

      if (clearFocus) {
        nextParams.delete('accountId');
        nextParams.delete('installmentId');
        setFocusedAccountId(null);
        setFocusedInstallmentId(null);
      }

      setSearchParams(nextParams, { replace: true });
    },
    [
      statusFilter,
      entityFilter,
      categoryFilter,
      tagFilters,
      installmentTagFilters,
      duePreset,
      nextDueMonth,
      searchFilter,
      sortBy,
      sortOrder,
      searchParams,
      setSearchParams,
      entityParamKey,
    ]
  );

  useEffect(() => {
    const accountIdParam = searchParams.get('accountId');
    const installmentIdParam = searchParams.get('installmentId');
    const entityIdParam = searchParams.get(entityParamKey);

    if (!accountIdParam && !installmentIdParam) {
      return;
    }

    if (entityIdParam) {
      setEntityFilter(entityIdParam);
    }
    setFocusedAccountId(accountIdParam);
    setFocusedInstallmentId(installmentIdParam);
  }, [searchParams, entityParamKey]);

  const organizationId = useAuthStore(
    state => state.user?.currentOrganization?.id
  );

  const batchContextKey = useMemo(
    () =>
      buildBatchContextKey({
        organizationId,
        status: statusFilter,
        entityId: entityFilter,
        categoryId: categoryFilter,
        tagIds: tagFilters,
        installmentTagIds: installmentTagFilters,
        duePreset,
        nextDueMonth,
        search: searchFilter,
        sortBy,
        sortOrder,
      }),
    [
      organizationId,
      statusFilter,
      entityFilter,
      categoryFilter,
      tagFilters,
      installmentTagFilters,
      duePreset,
      nextDueMonth,
      searchFilter,
      sortBy,
      sortOrder,
    ]
  );

  useEffect(() => {
    setBatchSelection(prev => (prev.size > 0 ? new Map() : prev));
    setBatchDialogOpen(false);
  }, [batchContextKey]);

  const selectedBatchIds = useMemo(
    () => new Set(batchSelection.keys()),
    [batchSelection]
  );
  const selectedBatchItems = useMemo(
    () => Array.from(batchSelection.values()),
    [batchSelection]
  );

  const handleToggleBatchSelect = useCallback((item: BatchSelectableItem) => {
    setBatchSelection(prev => toggleBatchSelection(prev, item));
  }, []);

  const handleClearBatchSelection = useCallback(() => {
    setBatchSelection(new Map());
    setBatchDialogOpen(false);
  }, []);

  const handleStatusChange = useCallback(
    (status: string[]) => {
      setStatusFilter(status);
      syncFiltersToUrl({ status });
    },
    [syncFiltersToUrl]
  );

  const handleEntityChange = useCallback(
    (entityId: string | null) => {
      setEntityFilter(entityId);
      syncFiltersToUrl({ entityId }, true);
    },
    [syncFiltersToUrl]
  );

  const handleCategoryChange = useCallback(
    (categoryId: string | null) => {
      setCategoryFilter(categoryId);
      syncFiltersToUrl({ categoryId });
    },
    [syncFiltersToUrl]
  );

  const handleTagsChange = useCallback(
    (tagIds: string[]) => {
      setTagFilters(tagIds);
      syncFiltersToUrl({ tagIds });
    },
    [syncFiltersToUrl]
  );

  const handleInstallmentTagsChange = useCallback(
    (tagIds: string[]) => {
      setInstallmentTagFilters(tagIds);
      syncFiltersToUrl({ installmentTagIds: tagIds });
    },
    [syncFiltersToUrl]
  );

  const handleDuePresetChange = useCallback(
    (preset: DueDatePreset | null) => {
      setDuePreset(preset);
      if (preset) {
        setNextDueMonth(null);
      }
      syncFiltersToUrl({
        duePreset: preset,
        nextDueMonth: preset ? null : nextDueMonth,
      });
    },
    [nextDueMonth, syncFiltersToUrl]
  );

  const handleSearchChange = useCallback(
    (search: string) => {
      setSearchFilter(search);
      syncFiltersToUrl({ search });
    },
    [syncFiltersToUrl]
  );

  const handleSortChange = useCallback(
    (column: AccountSortBy) => {
      const nextOrder: AccountSortOrder =
        sortBy === column
          ? sortOrder === 'asc'
            ? 'desc'
            : 'asc'
          : column === 'amount' || column === 'createdAt'
            ? 'desc'
            : 'asc';
      setSortBy(column);
      setSortOrder(nextOrder);
      syncFiltersToUrl({ sortBy: column, sortOrder: nextOrder });
    },
    [sortBy, sortOrder, syncFiltersToUrl]
  );

  const handleNextDueMonthChange = useCallback(
    (month: string | null) => {
      setNextDueMonth(month);
      if (month) {
        setDuePreset(null);
      }
      syncFiltersToUrl({
        nextDueMonth: month,
        duePreset: month ? null : duePreset,
      });
    },
    [duePreset, syncFiltersToUrl]
  );

  const handleClearAllFilters = useCallback(() => {
    setStatusFilter([]);
    setEntityFilter(null);
    setCategoryFilter(null);
    setTagFilters([]);
    setInstallmentTagFilters([]);
    setDuePreset(null);
    setSearchFilter('');
    setNextDueMonth(null);
    syncFiltersToUrl(
      {
        status: [],
        entityId: null,
        categoryId: null,
        tagIds: [],
        installmentTagIds: [],
        duePreset: null,
        search: '',
        nextDueMonth: null,
      },
      true
    );
  }, [syncFiltersToUrl]);

  const dueRange = getDueDateRangeForPreset(duePreset);

  return {
    statusFilter,
    entityFilter,
    categoryFilter,
    tagFilters,
    installmentTagFilters,
    duePreset,
    nextDueMonth,
    searchFilter,
    sortBy,
    sortOrder,
    focusedAccountId,
    focusedInstallmentId,
    dueRange,
    batchDialogOpen,
    setBatchDialogOpen,
    selectedBatchIds,
    selectedBatchItems,
    handleToggleBatchSelect,
    handleClearBatchSelection,
    handleStatusChange,
    handleEntityChange,
    handleCategoryChange,
    handleTagsChange,
    handleInstallmentTagsChange,
    handleDuePresetChange,
    handleSearchChange,
    handleSortChange,
    handleNextDueMonthChange,
    handleClearAllFilters,
  };
}
