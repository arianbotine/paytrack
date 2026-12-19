import { useCallback, useEffect, useMemo, useState } from 'react';

function normalizeForComparison(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeForComparison);
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entryValue]) => entryValue !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return Object.fromEntries(
      entries.map(([key, entryValue]) => [
        key,
        normalizeForComparison(entryValue),
      ])
    );
  }
  return value;
}

function areValuesEqual(left: unknown, right: unknown): boolean {
  return (
    JSON.stringify(normalizeForComparison(left)) ===
    JSON.stringify(normalizeForComparison(right))
  );
}

function countChangedKeys<T extends object>(applied: T, draft: T): number {
  const keys = new Set([
    ...Object.keys(applied as Record<string, unknown>),
    ...Object.keys(draft as Record<string, unknown>),
  ]);

  let count = 0;
  for (const key of keys) {
    const appliedValue = (applied as Record<string, unknown>)[key];
    const draftValue = (draft as Record<string, unknown>)[key];
    if (!areValuesEqual(appliedValue, draftValue)) {
      count += 1;
    }
  }
  return count;
}

export interface UseStagedFiltersOptions<T extends object> {
  applied: T;
  onApply: (next: T) => void;
}

export interface UseStagedFiltersResult<T extends object> {
  draft: T;
  hasPendingChanges: boolean;
  pendingCount: number;
  setDraft: (next: T | ((prev: T) => T)) => void;
  updateDraft: <K extends keyof T>(field: K, value: T[K]) => void;
  apply: () => void;
  discard: () => void;
  applyImmediate: (updater: (prevApplied: T) => T) => void;
}

/**
 * Gerencia o estado em rascunho de filtros em lote (`staged`) separado do estado aplicado.
 *
 * Permite compor múltiplos critérios antes de disparar consultas de rede, enquanto
 * `applyImmediate` remove ou ajusta um filtro já aplicado diretamente em ambos os estados.
 */
export function useStagedFilters<T extends object>({
  applied,
  onApply,
}: UseStagedFiltersOptions<T>): UseStagedFiltersResult<T> {
  const [draft, setDraftState] = useState<T>(applied);

  useEffect(() => {
    setDraftState(applied);
  }, [applied]);

  const pendingCount = useMemo(
    () => countChangedKeys(applied, draft),
    [applied, draft]
  );
  const hasPendingChanges = pendingCount > 0;

  const setDraft = useCallback((next: T | ((prev: T) => T)) => {
    setDraftState(next);
  }, []);

  const updateDraft = useCallback(
    <K extends keyof T>(field: K, value: T[K]) => {
      setDraftState(prev => ({
        ...prev,
        [field]: value,
      }));
    },
    []
  );

  const apply = useCallback(() => {
    onApply(draft);
  }, [draft, onApply]);

  const discard = useCallback(() => {
    setDraftState(applied);
  }, [applied]);

  const applyImmediate = useCallback(
    (updater: (prevApplied: T) => T) => {
      const next = updater(applied);
      setDraftState(next);
      onApply(next);
    },
    [applied, onApply]
  );

  return {
    draft,
    hasPendingChanges,
    pendingCount,
    setDraft,
    updateDraft,
    apply,
    discard,
    applyImmediate,
  };
}
