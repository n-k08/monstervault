import { monsterProducts } from './monsters';
import type { MonsterProduct } from '../types/monster';

export function isLimitedProduct(product: MonsterProduct): boolean {
  return product.limitedEdition || (product.canEditions ?? []).some(edition =>
    /promotional|sport \/ athlete/i.test(edition.sourceCategory ?? '') ||
    /limited/i.test(edition.name)
  );
}

function countBy(values: string[]): Record<string, number> {
  return values.reduce<Record<string, number>>((counts, value) => {
    counts[value] = (counts[value] ?? 0) + 1;
    return counts;
  }, {});
}

export const catalogueAudit = {
  total: monsterProducts.length,
  current: monsterProducts.filter(product => !product.discontinued).length,
  discontinued: monsterProducts.filter(product => product.discontinued).length,
  regional: monsterProducts.filter(product => (product.regions?.length ?? 0) > 1).length,
  limitedEditions: monsterProducts.filter(isLimitedProduct).length,
  historical: monsterProducts.filter(product => product.historical).length,
  missingImages: monsterProducts.filter(product => !product.image || product.imageStatus === 'missing').length,
  needsVerification: monsterProducts.filter(product => product.verificationStatus?.toLowerCase().includes('unverified')).length,
  csvSourceRows: monsterProducts.reduce((count, product) => count + (product.sourceRecords?.length ?? 0), 0),
  csvSourcedProducts: monsterProducts.filter(product => (product.sourceRecords?.length ?? 0) > 0).length,
  csvLimitedRows: monsterProducts.reduce(
    (count, product) => count + (product.sourceRecords?.filter(record =>
      /promotional|sport \/ athlete/i.test(record.category) ||
      /limited/i.test(`${record.status} ${record.name}`)
    ).length ?? 0),
    0,
  ),
  byCategory: countBy(monsterProducts.map(product => product.category)),
  byRegion: countBy(monsterProducts.flatMap(product => product.regions ?? [product.region])),
  sourceUrls: [...new Set(monsterProducts.flatMap(product => product.sourceUrls ?? []))],
};
