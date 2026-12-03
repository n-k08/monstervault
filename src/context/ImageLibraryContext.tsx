import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  ImageImportAsset,
  ManagedImageMetadata,
  ProductImageMapping,
} from '../types/imageLibrary';
import {
  assignImage as persistImageAssignment,
  deleteStoredImage,
  readAllImageBlobs,
  readImageBlob,
  readImageLibrary,
  readImageMappings,
  replaceImageMappings,
  removeImageAssignment,
  saveImageAssets,
} from '../services/imageLibraryDb';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

const SHARED_IMAGE_BUCKET = 'monster-vault-shared-images';
const IMAGE_TABLE = 'monster_vault_catalogue_images';
const MAPPING_TABLE = 'monster_vault_product_images';

interface ImageLibraryContextValue {
  images: ManagedImageMetadata[];
  mappings: Record<string, ProductImageMapping>;
  loading: boolean;
  error: string | null;
  clearError: () => void;
  reportError: (error: unknown) => void;
  refresh: (showLoading?: boolean) => Promise<void>;
  importImages: (assets: ImageImportAsset[]) => Promise<void>;
  publishLocalLibrary: (onProgress?: (completed: number, total: number) => void) => Promise<{ images: number; mappings: number }>;
  assignImage: (productId: string, imageId: string, mode: 'primary' | 'alternate') => Promise<void>;
  removeAssignment: (productId: string, imageId: string) => Promise<void>;
  deleteImage: (imageId: string) => Promise<void>;
  restoreMappings: (mappings: ProductImageMapping[]) => Promise<void>;
  getImageUrl: (imageId: string) => Promise<string>;
}

const ImageLibraryContext = createContext<ImageLibraryContextValue | undefined>(undefined);

function messageFromError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) return String(error.message);
  return String(error);
}

async function fetchAllRows(
  fetchPage: (start: number, end: number) => Promise<{
    data: unknown[] | null;
    error: { message: string } | null;
  }>,
): Promise<unknown[]> {
  const rows: unknown[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await fetchPage(offset, offset + pageSize - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

function parseSharedImages(value: unknown): Array<{
  metadata: ManagedImageMetadata;
  isDeleted: boolean;
}> {
  if (!Array.isArray(value)) throw new Error('Shared image response was not a list.');

  return value.map((row, index) => {
    if (!row || typeof row !== 'object') {
      throw new Error(`Shared image row ${index + 1} is invalid.`);
    }
    const record = row as Record<string, unknown>;
    if (
      typeof record.id !== 'string' ||
      typeof record.filename !== 'string' ||
      typeof record.mime_type !== 'string' ||
      typeof record.size !== 'number' ||
      typeof record.width !== 'number' ||
      typeof record.height !== 'number' ||
      typeof record.imported_at !== 'string' ||
      typeof record.storage_path !== 'string' ||
      typeof record.is_deleted !== 'boolean'
    ) {
      throw new Error(`Shared image row ${index + 1} is missing required metadata.`);
    }

    return {
      metadata: {
        id: record.id,
        filename: record.filename,
        mimeType: record.mime_type,
        size: record.size,
        width: record.width,
        height: record.height,
        importedAt: record.imported_at,
        storagePath: record.storage_path,
        ...(typeof record.relative_path === 'string' ? { relativePath: record.relative_path } : {}),
      },
      isDeleted: record.is_deleted,
    };
  });
}

function parseSharedMappings(value: unknown): Array<{
  mapping: ProductImageMapping;
  isDeleted: boolean;
}> {
  if (!Array.isArray(value)) throw new Error('Shared image mapping response was not a list.');

  return value.map((row, index) => {
    if (!row || typeof row !== 'object') {
      throw new Error(`Shared image mapping ${index + 1} is invalid.`);
    }
    const record = row as Record<string, unknown>;
    if (
      typeof record.product_id !== 'string' ||
      !(record.primary_image_id === null || typeof record.primary_image_id === 'string') ||
      !Array.isArray(record.alternate_image_ids) ||
      !record.alternate_image_ids.every((id: unknown) => typeof id === 'string') ||
      typeof record.is_deleted !== 'boolean'
    ) {
      throw new Error(`Shared image mapping ${index + 1} is missing required fields.`);
    }

    return {
      mapping: {
        productId: record.product_id,
        primaryImageId: record.primary_image_id,
        alternateImageIds: record.alternate_image_ids,
      },
      isDeleted: record.is_deleted,
    };
  });
}

function imageRow(asset: ImageImportAsset, storagePath: string) {
  return {
    id: asset.metadata.id,
    filename: asset.metadata.filename,
    mime_type: asset.metadata.mimeType,
    size: asset.metadata.size,
    width: asset.metadata.width,
    height: asset.metadata.height,
    imported_at: asset.metadata.importedAt,
    relative_path: asset.metadata.relativePath ?? null,
    storage_path: storagePath,
    is_deleted: false,
    updated_at: new Date().toISOString(),
  };
}

async function uploadSharedImage(asset: ImageImportAsset): Promise<void> {
  if (!supabase) return;
  const storagePath = asset.metadata.storagePath ?? asset.metadata.id;
  const { error: uploadError } = await supabase.storage
    .from(SHARED_IMAGE_BUCKET)
    .upload(storagePath, asset.blob, {
      contentType: asset.metadata.mimeType,
      cacheControl: '31536000',
      upsert: true,
    });
  if (uploadError) throw new Error(`Unable to upload ${asset.metadata.filename}: ${uploadError.message}`);

  const { error } = await supabase
    .from(IMAGE_TABLE)
    .upsert(imageRow(asset, storagePath), { onConflict: 'id' });
  if (error) throw new Error(`Unable to publish ${asset.metadata.filename} metadata: ${error.message}`);
}

async function syncSharedMappings(
  currentMappings: ProductImageMapping[],
  previousMappings: ProductImageMapping[],
): Promise<void> {
  if (!supabase) return;
  const currentByProduct = new Map(currentMappings.map(mapping => [mapping.productId, mapping]));
  const productIds = new Set([
    ...previousMappings.map(mapping => mapping.productId),
    ...currentMappings.map(mapping => mapping.productId),
  ]);
  if (productIds.size === 0) return;

  const rows = [...productIds].map(productId => {
    const mapping = currentByProduct.get(productId);
    return {
      product_id: productId,
      primary_image_id: mapping?.primaryImageId ?? null,
      alternate_image_ids: mapping?.alternateImageIds ?? [],
      is_deleted: !mapping,
      updated_at: new Date().toISOString(),
    };
  });
  const { error } = await supabase
    .from(MAPPING_TABLE)
    .upsert(rows, { onConflict: 'product_id' });
  if (error) throw new Error(`Unable to sync shared image assignments: ${error.message}`);
}

export function ImageLibraryProvider({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth();
  const [images, setImages] = useState<ManagedImageMetadata[]>([]);
  const [mappingList, setMappingList] = useState<ProductImageMapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const imageUrls = useRef(new Map<string, string>());
  const imageUrlPromises = useRef(new Map<string, Promise<string>>());

  const refresh = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const localLibrary = await readImageLibrary();
      setImages(localLibrary.images);
      setMappingList(localLibrary.mappings);

      const client = supabase;
      if (!client) {
        setError(null);
        return;
      }

      const [imageRows, mappingRows] = await Promise.all([
        fetchAllRows(async (start, end) => {
          const { data, error } = await client.from(IMAGE_TABLE).select(
            'id, filename, mime_type, size, width, height, imported_at, relative_path, storage_path, is_deleted',
          ).range(start, end);
          return { data, error };
        }),
        fetchAllRows(async (start, end) => {
          const { data, error } = await client.from(MAPPING_TABLE).select(
            'product_id, primary_image_id, alternate_image_ids, is_deleted',
          ).range(start, end);
          return { data, error };
        }),
      ]);

      const sharedImages = parseSharedImages(imageRows);
      const sharedMappings = parseSharedMappings(mappingRows);
      const deletedImageIds = new Set(sharedImages.filter(item => item.isDeleted).map(item => item.metadata.id));
      const imageById = new Map(
        localLibrary.images
          .filter(image => !deletedImageIds.has(image.id))
          .map(image => [image.id, image]),
      );
      for (const item of sharedImages) {
        if (!item.isDeleted) imageById.set(item.metadata.id, item.metadata);
      }

      const mappingByProduct = new Map(localLibrary.mappings.map(mapping => [mapping.productId, mapping]));
      for (const item of sharedMappings) {
        if (item.isDeleted) mappingByProduct.delete(item.mapping.productId);
        else mappingByProduct.set(item.mapping.productId, item.mapping);
      }

      setImages([...imageById.values()]);
      setMappingList([...mappingByProduct.values()]);
      setError(null);
    } catch (loadError) {
      setError(messageFromError(loadError));
      throw loadError;
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const cachedUrls = imageUrls.current;
    const initialLoadId = window.setTimeout(() => {
      void refresh().catch(() => undefined);
    }, 0);
    const refreshOnFocus = () => { void refresh(false).catch(() => undefined); };
    const intervalId = window.setInterval(() => { void refresh(false).catch(() => undefined); }, 60000);
    window.addEventListener('focus', refreshOnFocus);
    return () => {
      window.clearTimeout(initialLoadId);
      window.removeEventListener('focus', refreshOnFocus);
      window.clearInterval(intervalId);
      cachedUrls.forEach(url => {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      });
      cachedUrls.clear();
    };
  }, [refresh]);

  const mappings = useMemo(
    () => Object.fromEntries(mappingList.map(mapping => [mapping.productId, mapping])),
    [mappingList],
  );

  const reportError = useCallback((reportedError: unknown) => {
    setError(messageFromError(reportedError));
  }, []);

  const getImageUrl = useCallback(async (imageId: string): Promise<string> => {
    const cachedUrl = imageUrls.current.get(imageId);
    if (cachedUrl) return cachedUrl;
    const pendingUrl = imageUrlPromises.current.get(imageId);
    if (pendingUrl) return pendingUrl;

    const loadingUrl = (async () => {
      const blob = await readImageBlob(imageId);
      if (blob) {
        const url = URL.createObjectURL(blob);
        imageUrls.current.set(imageId, url);
        return url;
      }
      const metadata = images.find(image => image.id === imageId);
      if (supabase && metadata?.storagePath) {
        const { data } = supabase.storage.from(SHARED_IMAGE_BUCKET).getPublicUrl(metadata.storagePath);
        imageUrls.current.set(imageId, data.publicUrl);
        return data.publicUrl;
      }
      throw new Error(`Image data is missing for image ${imageId}.`);
    })();

    imageUrlPromises.current.set(imageId, loadingUrl);
    try {
      return await loadingUrl;
    } finally {
      imageUrlPromises.current.delete(imageId);
    }
  }, [images]);

  const importImages = useCallback(async (assets: ImageImportAsset[]) => {
    if (supabase && !isAdmin) throw new Error('Only the configured Monster Vault admin can publish shared images.');
    await saveImageAssets(assets);
    try {
      if (supabase) {
        const publishedAssets: ImageImportAsset[] = [];
        for (const asset of assets) {
          await uploadSharedImage(asset);
          publishedAssets.push({
            ...asset,
            metadata: { ...asset.metadata, storagePath: asset.metadata.storagePath ?? asset.metadata.id },
          });
        }
        await saveImageAssets(publishedAssets);
      }
      await refresh();
    } catch (syncError) {
      await refresh().catch(() => undefined);
      throw syncError;
    }
  }, [isAdmin, refresh]);

  const publishLocalLibrary = useCallback(async (
    onProgress?: (completed: number, total: number) => void,
  ) => {
    if (!supabase) throw new Error('Publishing the local image library requires the configured Supabase project.');
    if (!isAdmin) throw new Error('Only the configured Monster Vault admin can publish shared images.');

    const [library, blobs] = await Promise.all([readImageLibrary(), readAllImageBlobs()]);
    const blobsById = new Map(blobs.map(record => [record.id, record.blob]));
    const assets = library.images.map(metadata => {
      const blob = blobsById.get(metadata.id);
      if (!blob) throw new Error(`Local image data is missing for ${metadata.filename}.`);
      return { metadata, blob };
    });
    const assetsToPublish = assets.filter(asset => !asset.metadata.storagePath);

    let completed = 0;
    onProgress?.(0, assetsToPublish.length);
    for (let index = 0; index < assetsToPublish.length; index += 4) {
      const batch = assetsToPublish.slice(index, index + 4);
      await Promise.all(batch.map(async asset => {
        await uploadSharedImage(asset);
        completed += 1;
        onProgress?.(completed, assetsToPublish.length);
      }));
    }
    if (assetsToPublish.length > 0) {
      await saveImageAssets(assetsToPublish.map(asset => ({
        ...asset,
        metadata: { ...asset.metadata, storagePath: asset.metadata.id },
      })));
    }
    await syncSharedMappings(library.mappings, mappingList);
    await refresh();
    return { images: assetsToPublish.length, mappings: library.mappings.length };
  }, [isAdmin, mappingList, refresh]);

  const assignImage = useCallback(async (
    productId: string,
    imageId: string,
    mode: 'primary' | 'alternate',
  ) => {
    if (supabase && !isAdmin) throw new Error('Only the configured Monster Vault admin can change shared image assignments.');
    const previousMappings = mappingList;
    await persistImageAssignment(productId, imageId, mode);
    if (supabase) await syncSharedMappings(await readImageMappings(), previousMappings);
    await refresh();
  }, [isAdmin, mappingList, refresh]);

  const removeAssignment = useCallback(async (productId: string, imageId: string) => {
    if (supabase && !isAdmin) throw new Error('Only the configured Monster Vault admin can change shared image assignments.');
    const previousMappings = mappingList;
    await removeImageAssignment(productId, imageId);
    if (supabase) await syncSharedMappings(await readImageMappings(), previousMappings);
    await refresh();
  }, [isAdmin, mappingList, refresh]);

  const deleteImage = useCallback(async (imageId: string) => {
    if (supabase && !isAdmin) throw new Error('Only the configured Monster Vault admin can delete shared images.');
    const image = images.find(item => item.id === imageId);
    const updatedMappings = mappingList.flatMap(mapping => {
      if (mapping.primaryImageId !== imageId && !mapping.alternateImageIds.includes(imageId)) return [mapping];
      const next = {
        ...mapping,
        primaryImageId: mapping.primaryImageId === imageId ? null : mapping.primaryImageId,
        alternateImageIds: mapping.alternateImageIds.filter(id => id !== imageId),
      };
      return next.primaryImageId || next.alternateImageIds.length ? [next] : [];
    });

    if (supabase && image?.storagePath) {
      await syncSharedMappings(updatedMappings, mappingList);
      const { error: imageError } = await supabase
        .from(IMAGE_TABLE)
        .update({ is_deleted: true, updated_at: new Date().toISOString() })
        .eq('id', imageId);
      if (imageError) throw new Error(`Unable to remove the shared image: ${imageError.message}`);
    }

    await deleteStoredImage(imageId);
    const url = imageUrls.current.get(imageId);
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    imageUrls.current.delete(imageId);
    await refresh();
  }, [images, isAdmin, mappingList, refresh]);

  const restoreMappings = useCallback(async (restoredMappings: ProductImageMapping[]) => {
    if (supabase && !isAdmin) throw new Error('Only the configured Monster Vault admin can restore shared image assignments.');
    const previousMappings = mappingList;
    await replaceImageMappings(restoredMappings);
    if (supabase) await syncSharedMappings(restoredMappings, previousMappings);
    await refresh();
  }, [isAdmin, mappingList, refresh]);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<ImageLibraryContextValue>(() => ({
    images,
    mappings,
    loading,
    error,
    clearError,
    reportError,
    refresh,
    importImages,
    publishLocalLibrary,
    assignImage,
    removeAssignment,
    deleteImage,
    restoreMappings,
    getImageUrl,
  }), [
    images, mappings, loading, error, clearError, reportError, refresh,
    importImages, publishLocalLibrary, assignImage, removeAssignment,
    deleteImage, restoreMappings, getImageUrl,
  ]);

  return <ImageLibraryContext.Provider value={value}>{children}</ImageLibraryContext.Provider>;
}

export function useImageLibrary(): ImageLibraryContextValue {
  const context = useContext(ImageLibraryContext);
  if (!context) throw new Error('useImageLibrary must be used within ImageLibraryProvider');
  return context;
}

export function useStoredImageUrl(imageId: string | null | undefined): string | null {
  const { getImageUrl, reportError } = useImageLibrary();
  const [loadedImage, setLoadedImage] = useState<{ id: string; url: string } | null>(null);

  useEffect(() => {
    let active = true;
    if (!imageId) return () => { active = false; };
    void getImageUrl(imageId)
      .then(nextUrl => {
        if (active) setLoadedImage({ id: imageId, url: nextUrl });
      })
      .catch(error => {
        if (active) reportError(error);
      });
    return () => {
      active = false;
    };
  }, [imageId, getImageUrl, reportError]);

  return loadedImage && loadedImage.id === imageId ? loadedImage.url : null;
}

export function useProductImage(
  productId: string | null | undefined,
  fallback: string | null | undefined = null,
): string | null {
  const { mappings } = useImageLibrary();
  const imageId = productId ? mappings[productId]?.primaryImageId : null;
  const storedUrl = useStoredImageUrl(imageId);
  return storedUrl ?? fallback ?? null;
}
