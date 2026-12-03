import type {
  ImageImportAsset,
  ManagedImageMetadata,
  ProductImageMapping,
} from '../types/imageLibrary';

const DATABASE_NAME = 'monster-vault-image-library';
const DATABASE_VERSION = 1;
const METADATA_STORE = 'imageMetadata';
const BLOB_STORE = 'imageBlobs';
const MAPPING_STORE = 'productImageMappings';

interface StoredImageBlob {
  id: string;
  blob: Blob;
}

let databasePromise: Promise<IDBDatabase> | null = null;

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function transactionResult(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction was aborted.'));
  });
}

export function openImageLibraryDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('This browser does not support IndexedDB image storage.'));
  }
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(METADATA_STORE)) {
        database.createObjectStore(METADATA_STORE, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(BLOB_STORE)) {
        database.createObjectStore(BLOB_STORE, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(MAPPING_STORE)) {
        database.createObjectStore(MAPPING_STORE, { keyPath: 'productId' });
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => {
      databasePromise = null;
      reject(request.error ?? new Error('Unable to open IndexedDB image storage.'));
    };
    request.onblocked = () => {
      databasePromise = null;
      reject(new Error('Image storage is blocked by another open tab. Close other Monster Vault tabs and retry.'));
    };
  });

  return databasePromise;
}

export async function readImageLibrary(): Promise<{
  images: ManagedImageMetadata[];
  mappings: ProductImageMapping[];
}> {
  const database = await openImageLibraryDatabase();
  const transaction = database.transaction([METADATA_STORE, MAPPING_STORE], 'readonly');
  const completed = transactionResult(transaction);
  const images = await requestResult(transaction.objectStore(METADATA_STORE).getAll()) as ManagedImageMetadata[];
  const mappings = await requestResult(transaction.objectStore(MAPPING_STORE).getAll()) as ProductImageMapping[];
  await completed;
  return { images, mappings };
}

export async function readImageBlob(imageId: string): Promise<Blob | null> {
  const database = await openImageLibraryDatabase();
  const transaction = database.transaction(BLOB_STORE, 'readonly');
  const completed = transactionResult(transaction);
  const record = await requestResult(transaction.objectStore(BLOB_STORE).get(imageId)) as StoredImageBlob | undefined;
  await completed;
  return record?.blob ?? null;
}

export async function readAllImageBlobs(): Promise<StoredImageBlob[]> {
  const database = await openImageLibraryDatabase();
  const transaction = database.transaction(BLOB_STORE, 'readonly');
  const completed = transactionResult(transaction);
  const records = await requestResult(transaction.objectStore(BLOB_STORE).getAll()) as StoredImageBlob[];
  await completed;
  return records;
}

export async function saveImageAssets(assets: ImageImportAsset[]): Promise<void> {
  if (assets.length === 0) return;
  const database = await openImageLibraryDatabase();
  const transaction = database.transaction([METADATA_STORE, BLOB_STORE], 'readwrite');
  const completed = transactionResult(transaction);
  const metadataStore = transaction.objectStore(METADATA_STORE);
  const blobStore = transaction.objectStore(BLOB_STORE);

  for (const asset of assets) {
    metadataStore.put(asset.metadata);
    blobStore.put({ id: asset.metadata.id, blob: asset.blob } satisfies StoredImageBlob);
  }

  await completed;
}

export async function readImageMappings(): Promise<ProductImageMapping[]> {
  const database = await openImageLibraryDatabase();
  const transaction = database.transaction(MAPPING_STORE, 'readonly');
  const completed = transactionResult(transaction);
  const mappings = await requestResult(transaction.objectStore(MAPPING_STORE).getAll()) as ProductImageMapping[];
  await completed;
  return mappings;
}

export async function assignImage(
  productId: string,
  imageId: string,
  mode: 'primary' | 'alternate',
): Promise<void> {
  const database = await openImageLibraryDatabase();
  const transaction = database.transaction(MAPPING_STORE, 'readwrite');
  const completed = transactionResult(transaction);
  const store = transaction.objectStore(MAPPING_STORE);
  const existingMappings = await requestResult(store.getAll()) as ProductImageMapping[];
  const mappings = new Map(existingMappings.map(mapping => [mapping.productId, {
    ...mapping,
    alternateImageIds: [...mapping.alternateImageIds],
  }]));

  for (const mapping of mappings.values()) {
    if (mapping.productId === productId) continue;
    if (mapping.primaryImageId === imageId) mapping.primaryImageId = null;
    mapping.alternateImageIds = mapping.alternateImageIds.filter(id => id !== imageId);
  }

  const current = mappings.get(productId) ?? {
    productId,
    primaryImageId: null,
    alternateImageIds: [],
  };

  if (mode === 'primary') {
    if (current.primaryImageId && current.primaryImageId !== imageId) {
      current.alternateImageIds = [...new Set([...current.alternateImageIds, current.primaryImageId])];
    }
    current.primaryImageId = imageId;
    current.alternateImageIds = current.alternateImageIds.filter(id => id !== imageId);
  } else if (current.primaryImageId !== imageId && !current.alternateImageIds.includes(imageId)) {
    current.alternateImageIds.push(imageId);
  }

  for (const mapping of mappings.values()) {
    if (mapping.productId === productId || mapping.primaryImageId || mapping.alternateImageIds.length > 0) {
      store.put(mapping);
    } else {
      store.delete(mapping.productId);
    }
  }
  store.put(current);
  await completed;
}

export async function removeImageAssignment(productId: string, imageId: string): Promise<void> {
  const database = await openImageLibraryDatabase();
  const transaction = database.transaction(MAPPING_STORE, 'readwrite');
  const completed = transactionResult(transaction);
  const store = transaction.objectStore(MAPPING_STORE);
  const mapping = await requestResult(store.get(productId)) as ProductImageMapping | undefined;
  if (!mapping) {
    await completed;
    return;
  }
  if (mapping.primaryImageId === imageId) mapping.primaryImageId = null;
  mapping.alternateImageIds = mapping.alternateImageIds.filter(id => id !== imageId);
  if (mapping.primaryImageId || mapping.alternateImageIds.length > 0) store.put(mapping);
  else store.delete(productId);
  await completed;
}

export async function deleteStoredImage(imageId: string): Promise<void> {
  const database = await openImageLibraryDatabase();
  const transaction = database.transaction([METADATA_STORE, BLOB_STORE, MAPPING_STORE], 'readwrite');
  const completed = transactionResult(transaction);
  const mappingStore = transaction.objectStore(MAPPING_STORE);
  const mappings = await requestResult(mappingStore.getAll()) as ProductImageMapping[];
  transaction.objectStore(METADATA_STORE).delete(imageId);
  transaction.objectStore(BLOB_STORE).delete(imageId);

  for (const mapping of mappings) {
    if (mapping.primaryImageId === imageId) mapping.primaryImageId = null;
    mapping.alternateImageIds = mapping.alternateImageIds.filter(id => id !== imageId);
    if (mapping.primaryImageId || mapping.alternateImageIds.length > 0) mappingStore.put(mapping);
    else mappingStore.delete(mapping.productId);
  }
  await completed;
}

export async function replaceImageMappings(mappings: ProductImageMapping[]): Promise<void> {
  const database = await openImageLibraryDatabase();
  const transaction = database.transaction(MAPPING_STORE, 'readwrite');
  const completed = transactionResult(transaction);
  const store = transaction.objectStore(MAPPING_STORE);
  store.clear();
  for (const mapping of mappings) store.put(mapping);
  await completed;
}
