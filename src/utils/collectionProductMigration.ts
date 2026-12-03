import { monsterProductIdAliases } from '../data/monsters';
import type {
  CanInstanceEntry,
  MergedProductCollectionRecord,
  UserCollectionItem,
} from '../types/monster';

export function mergeProductDetails(
  ...groups: Array<MergedProductCollectionRecord[] | undefined>
): MergedProductCollectionRecord[] {
  const records = new Map<string, MergedProductCollectionRecord>();
  for (const record of groups.flat()) {
    if (record) records.set(JSON.stringify(record), record);
  }
  return [...records.values()];
}

function mergeDuplicateProductItems(
  productId: string,
  records: Array<{ sourceProductId: string; item: UserCollectionItem }>
): UserCollectionItem {
  const ordered = [...records].sort((left, right) =>
    Number(right.sourceProductId === productId) - Number(left.sourceProductId === productId)
  );
  const primary = ordered[0].item;
  const canEntries: CanInstanceEntry[] = [];
  const entryIds = new Set<string>();
  for (const { item } of ordered) {
    for (const entry of item.canEntries ?? []) {
      if (entryIds.has(entry.id)) continue;
      entryIds.add(entry.id);
      canEntries.push(entry);
    }
  }

  const untrackedQuantity = ordered.reduce(
    (total, { item }) => total + Math.max(0, (item.quantity ?? 0) - (item.canEntries?.length ?? 0)),
    0
  );
  const collectionDates = ordered
    .map(({ item }) => item.collectionDate)
    .filter((date): date is string => Boolean(date))
    .sort();
  const personalRating = ordered.find(({ item }) => item.personalRating !== null)?.item.personalRating ?? null;
  const personalImage = ordered.find(({ item }) => item.personalImage)?.item.personalImage ?? null;
  const personalNotes = [...new Set(
    ordered.map(({ item }) => item.personalNotes).filter(Boolean)
  )].join('\n\n');
  const mergedProductRecords = mergeProductDetails(
    ...ordered.map(({ item }) => item.mergedProductRecords),
    ...ordered.slice(1).map(({ sourceProductId, item }): MergedProductCollectionRecord[] => [{
      sourceProductId,
      collectionDate: item.collectionDate === collectionDates[0] ? '' : item.collectionDate,
      personalRating: item.personalRating === personalRating ? null : item.personalRating,
      personalNotes: item.personalNotes,
      personalImage: item.personalImage === personalImage ? null : item.personalImage,
    }])
  );

  return {
    ...primary,
    productId,
    isCollected: ordered.some(({ item }) => item.isCollected),
    quantity: canEntries.length + untrackedQuantity,
    collectionDate: collectionDates[0] ?? primary.collectionDate,
    personalRating,
    personalNotes,
    personalImage,
    canEntries,
    ...(mergedProductRecords.length > 0 ? { mergedProductRecords } : {}),
  };
}

export function normalizeDuplicateProductIds(
  collection: Record<string, UserCollectionItem>
): Record<string, UserCollectionItem> {
  const groups = new Map<string, Array<{ sourceProductId: string; item: UserCollectionItem }>>();
  for (const [sourceProductId, item] of Object.entries(collection)) {
    let productId = sourceProductId;
    const visited = new Set<string>();
    while (monsterProductIdAliases[productId] && !visited.has(productId)) {
      visited.add(productId);
      productId = monsterProductIdAliases[productId];
    }
    const group = groups.get(productId) ?? [];
    group.push({ sourceProductId, item });
    groups.set(productId, group);
  }

  return Object.fromEntries([...groups].map(([productId, records]) => [
    productId,
    records.length === 1 && records[0].sourceProductId === productId
      ? records[0].item
      : mergeDuplicateProductItems(productId, records),
  ]));
}
