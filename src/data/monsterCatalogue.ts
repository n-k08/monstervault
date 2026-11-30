import { monsterProducts } from './monsters';
import type { MonsterCatalogueRecord } from '../types/monster';

export const monsterCatalogue: MonsterCatalogueRecord[] = monsterProducts.map(product => ({
  id: product.id,
  productName: product.name,
  flavourName: product.flavorProfile,
  category: product.category,
  subcategory: product.productFamily ?? product.category,
  productFamily: product.productFamily ?? product.category,
  region: product.regions ?? [product.region],
  releaseYear: product.releaseYear ?? product.yearIntroduced,
  discontinuedYear: product.discontinuedYear ?? null,
  availabilityStatus: product.availabilityStatus,
  aliases: product.aliases,
  editionName: product.editionName ?? null,
  limitedEdition: product.limitedEdition,
  discontinued: product.discontinued,
  canDesign: product.canDesign ?? null,
  image: product.image ?? null,
  sourceUrls: product.sourceUrls ?? [],
  verificationStatus: product.verificationStatus ?? 'Unverified: no source status recorded',
}));
