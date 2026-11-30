import { monsterProducts } from './monsters';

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
  limitedEditions: monsterProducts.filter(product => product.limitedEdition).length,
  historical: monsterProducts.filter(product => product.historical).length,
  missingImages: monsterProducts.filter(product => !product.image || product.imageStatus === 'missing').length,
  needsVerification: monsterProducts.filter(product => product.verificationStatus?.startsWith('Unverified')).length,
  byCategory: countBy(monsterProducts.map(product => product.category)),
  byRegion: countBy(monsterProducts.flatMap(product => product.regions ?? [product.region])),
  sourceUrls: [...new Set(monsterProducts.flatMap(product => product.sourceUrls ?? []))],
};
