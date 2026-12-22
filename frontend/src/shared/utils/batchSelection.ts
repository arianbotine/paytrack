export interface BatchSelectableItem {
  accountId: string;
  installmentId: string;
  installmentNumber: number;
  totalInstallments: number;
  counterpartyName: string;
  dueDate: string;
  remainingAmount: number;
}

/**
 * Soma os saldos selecionados em centavos inteiros para evitar divergência
 * de ponto flutuante frente ao contrato `Decimal(15,2)`.
 */
export function sumBatchAmountCents(
  items: readonly BatchSelectableItem[]
): number {
  return items.reduce(
    (acc, item) => acc + Math.max(0, Math.round(item.remainingAmount * 100)),
    0
  );
}

/**
 * Converte um total em centavos inteiros para número decimal com 2 casas.
 */
export function centsToAmount(cents: number): number {
  return Math.round(cents) / 100;
}

/**
 * Alterna a presença de uma parcela/conta no mapa de seleção em lote.
 */
export function toggleBatchSelection(
  current: ReadonlyMap<string, BatchSelectableItem>,
  item: BatchSelectableItem
): Map<string, BatchSelectableItem> {
  const next = new Map(current);
  if (next.has(item.installmentId)) {
    next.delete(item.installmentId);
  } else {
    next.set(item.installmentId, item);
  }
  return next;
}

function sortStrings(values: readonly string[]): string[] {
  return [...values].sort((a, b) => a.localeCompare(b));
}

/**
 * Retorna uma chave serializada representando o contexto atual de filtros,
 * ordenação e organização para invalidar automaticamente seleções obsoletas.
 */
export function buildBatchContextKey(parts: {
  organizationId?: string | null;
  status: readonly string[];
  entityId?: string | null;
  categoryId?: string | null;
  tagIds: readonly string[];
  installmentTagIds: readonly string[];
  duePreset?: string | null;
  nextDueMonth?: string | null;
  search?: string;
  sortBy?: string;
  sortOrder?: string;
}): string {
  return JSON.stringify({
    org: parts.organizationId ?? '',
    status: sortStrings(parts.status),
    entity: parts.entityId ?? '',
    category: parts.categoryId ?? '',
    tags: sortStrings(parts.tagIds),
    instTags: sortStrings(parts.installmentTagIds),
    preset: parts.duePreset ?? '',
    month: parts.nextDueMonth ?? '',
    search: (parts.search ?? '').trim(),
    sortBy: parts.sortBy ?? '',
    sortOrder: parts.sortOrder ?? '',
  });
}
