import { strToU8, zipSync } from 'fflate';
import type {
  ImageMappingExport,
  ManagedImageMetadata,
  ProductImageMapping,
} from '../types/imageLibrary';
import { readAllImageBlobs } from '../services/imageLibraryDb';
import { supabase } from '../lib/supabase';

const SHARED_IMAGE_BUCKET = 'monster-vault-shared-images';

export function createImageMappingExport(
  images: ManagedImageMetadata[],
  mappings: ProductImageMapping[],
): ImageMappingExport {
  const imageById = new Map(images.map(image => [image.id, image]));
  const products: ImageMappingExport['products'] = {};

  for (const mapping of mappings) {
    const primary = mapping.primaryImageId ? imageById.get(mapping.primaryImageId) : undefined;
    const alternates = mapping.alternateImageIds.flatMap(imageId => {
      const image = imageById.get(imageId);
      return image ? [{ imageId: image.id, filename: image.filename }] : [];
    });
    if (!primary && alternates.length === 0) continue;
    products[mapping.productId] = {
      imageId: primary?.id ?? null,
      filename: primary?.filename ?? null,
      alternates,
    };
  }

  return { version: 1, exportedAt: new Date().toISOString(), products };
}

export function createImageManifest(
  images: ManagedImageMetadata[],
  mappings: ProductImageMapping[],
  productNames: Map<string, string>,
): string {
  return JSON.stringify({
    version: 1,
    exportedAt: new Date().toISOString(),
    images,
    products: mappings.map(mapping => ({
      ...mapping,
      productName: productNames.get(mapping.productId) ?? null,
    })),
  }, null, 2);
}

function resolveImageId(
  id: unknown,
  filename: unknown,
  imagesById: Map<string, ManagedImageMetadata>,
  imagesByFilename: Map<string, ManagedImageMetadata[]>,
): string | null {
  if (typeof id === 'string' && imagesById.has(id)) return id;
  if (typeof filename !== 'string') return null;
  const matches = imagesByFilename.get(filename) ?? [];
  return matches.length === 1 ? matches[0].id : null;
}

export function parseImageMappingExport(
  input: unknown,
  images: ManagedImageMetadata[],
  validProductIds: Set<string>,
): { mappings: ProductImageMapping[]; warnings: string[] } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('The mapping file must contain a JSON object.');
  }

  const root = input as Record<string, unknown>;
  const productEntries = root.products ?? root.mappings ?? root;
  if (!productEntries || typeof productEntries !== 'object' || Array.isArray(productEntries)) {
    throw new Error('The mapping file does not contain a products object.');
  }

  const imagesById = new Map(images.map(image => [image.id, image]));
  const imagesByFilename = new Map<string, ManagedImageMetadata[]>();
  for (const image of images) {
    const entries = imagesByFilename.get(image.filename) ?? [];
    entries.push(image);
    imagesByFilename.set(image.filename, entries);
  }

  const warnings: string[] = [];
  const mappings: ProductImageMapping[] = [];
  const usedImageIds = new Set<string>();

  for (const [productId, rawValue] of Object.entries(productEntries)) {
    if (!rawValue || typeof rawValue !== 'object' || Array.isArray(rawValue)) {
      warnings.push(`Skipped ${productId}: invalid mapping record.`);
      continue;
    }
    if (!validProductIds.has(productId)) {
      warnings.push(`Skipped ${productId}: product ID is not in this catalogue.`);
      continue;
    }

    const value = rawValue as Record<string, unknown>;
    const primaryId = resolveImageId(
      value.imageId ?? value.primaryImageId,
      value.filename,
      imagesById,
      imagesByFilename,
    );
    if ((value.imageId || value.primaryImageId) && !primaryId) {
      warnings.push(`Skipped the primary image for ${productId}: it is not imported or its filename is ambiguous.`);
    }

    const rawAlternates = value.alternates ?? value.alternateImageIds;
    const alternateItems = Array.isArray(rawAlternates) ? rawAlternates : [];
    const alternateIds: string[] = [];
    for (const alternate of alternateItems) {
      const item = typeof alternate === 'string'
        ? { imageId: alternate, filename: null }
        : alternate && typeof alternate === 'object'
          ? alternate as Record<string, unknown>
          : null;
      if (!item) continue;
      const imageId = resolveImageId(item.imageId, item.filename, imagesById, imagesByFilename);
      if (!imageId) {
        warnings.push(`Skipped an alternate image for ${productId}: it is not imported or its filename is ambiguous.`);
      } else {
        alternateIds.push(imageId);
      }
    }

    const uniqueIds = [primaryId, ...alternateIds].filter((id): id is string => Boolean(id));
    const duplicateId = uniqueIds.find(id => usedImageIds.has(id));
    if (duplicateId) {
      warnings.push(`Skipped ${productId}: an image in its mapping is already assigned to another product.`);
      continue;
    }
    if (uniqueIds.length === 0) continue;
    uniqueIds.forEach(id => usedImageIds.add(id));
    mappings.push({
      productId,
      primaryImageId: primaryId,
      alternateImageIds: [...new Set(alternateIds.filter(id => id !== primaryId))],
    });
  }

  return { mappings, warnings };
}

export async function createImageDatabaseBackup(
  images: ManagedImageMetadata[],
  mappings: ProductImageMapping[],
  productNames: Map<string, string>,
): Promise<Blob> {
  const records = await readAllImageBlobs();
  const blobsById = new Map(records.map(record => [record.id, record.blob]));
  const files: Record<string, Uint8Array> = {
    'manifest.json': strToU8(createImageManifest(images, mappings, productNames)),
    'mapping.json': strToU8(JSON.stringify(createImageMappingExport(images, mappings), null, 2)),
  };

  for (const image of images) {
    let blob = blobsById.get(image.id);
    if (!blob && supabase && image.storagePath) {
      const { data } = supabase.storage.from(SHARED_IMAGE_BUCKET).getPublicUrl(image.storagePath);
      const response = await fetch(data.publicUrl);
      if (!response.ok) {
        throw new Error(`Unable to download shared image ${image.filename} for the backup.`);
      }
      blob = await response.blob();
    }
    if (!blob) throw new Error(`Image data is missing for ${image.filename}.`);
    const safeFilename = image.filename.replace(/[\\/]/g, '_');
    files[`images/${image.id}/${safeFilename}`] = new Uint8Array(await blob.arrayBuffer());
  }

  const archive = zipSync(files, { level: 0 });
  const buffer = archive.buffer.slice(
    archive.byteOffset,
    archive.byteOffset + archive.byteLength,
  ) as ArrayBuffer;
  return new Blob([buffer], { type: 'application/zip' });
}
