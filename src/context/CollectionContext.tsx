import { createContext, useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react';
import type {
  UserCollectionItem,
  CanInstanceEntry,
  Achievement,
  MonsterProduct,
} from '../types/monster';
import { monsterProducts } from '../data/monsters';
import { evaluateAchievements } from '../utils/achievementsEvaluator';
import { mergeProductDetails, normalizeDuplicateProductIds } from '../utils/collectionProductMigration';
import { useAuth } from './AuthContext';
import { supabase } from '../lib/supabase';

type SyncStatus = 'local' | 'loading' | 'syncing' | 'synced' | 'error';

interface CollectionContextType {
  collection: Record<string, UserCollectionItem>;
  customProducts: MonsterProduct[];
  sharedCatalogueProducts: MonsterProduct[];
  deletedCatalogueProducts: MonsterProduct[];
  hiddenCatalogueProducts: MonsterProduct[];
  catalogueSyncError: string | null;
  achievements: Achievement[];
  oledMode: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  retryCloudSync: () => void;
  getAllProducts: () => MonsterProduct[];
  addCustomProduct: (product: MonsterProduct) => void;
  addCatalogueProduct: (product: MonsterProduct) => Promise<void>;
  updateCatalogueProduct: (product: MonsterProduct) => Promise<void>;
  removeCatalogueProduct: (productId: string) => Promise<void>;
  hideCatalogueProduct: (productId: string) => Promise<void>;
  restoreCatalogueProduct: (product: MonsterProduct) => Promise<void>;
  isCatalogueProduct: (productId: string) => boolean;
  toggleOled: () => void;
  getItem: (productId: string) => UserCollectionItem | undefined;
  markCollected: (productId: string, date?: string, location?: string) => void;
  removeFromCollection: (productId: string) => void;
  addDuplicate: (productId: string, date?: string, location?: string) => void;
  removeDuplicate: (productId: string, entryId: string) => void;
  updateRating: (productId: string, rating: number) => void;
  updateNotes: (productId: string, notes: string) => void;
  updatePersonalImage: (productId: string, imageDataUrl: string | null) => void;
  getCollectedProducts: () => MonsterProduct[];
  getUncollectedProducts: () => MonsterProduct[];
  getTotalCollected: () => number;
  getTotalCans: () => number;
  exportJSON: () => string;
  exportCSV: () => string;
  importJSON: (json: string) => boolean;
  resetCollection: () => void;
  resetImages: () => void;
}

export const CollectionContext = createContext<CollectionContextType | undefined>(undefined);

const STORAGE_KEY = 'monster-vault-collection';
const OLED_KEY = 'monster-vault-oled';
const LEGACY_MIGRATED_KEY = 'monster-vault-legacy-migrated';
const CUSTOM_PRODUCTS_KEY = 'monster-vault-custom-products';
const userStorageKey = (userId: string) => `${STORAGE_KEY}:${userId}`;
const userCustomProductsKey = (userId: string) => `${CUSTOM_PRODUCTS_KEY}:${userId}`;

function parseCollection(raw: string | null): Record<string, UserCollectionItem> {
  try {
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return normalizeDuplicateProductIds(parsed as Record<string, UserCollectionItem>);
    }
  } catch (error) {
    console.error('Unable to read Monster Vault collection from browser storage:', error);
  }
  return {};
}

function loadCollection(): Record<string, UserCollectionItem> {
  return parseCollection(localStorage.getItem(STORAGE_KEY));
}

function parseCustomProducts(raw: string | null): MonsterProduct[] {
  try {
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((product): product is MonsterProduct =>
      Boolean(
        product &&
        typeof product === 'object' &&
        'id' in product &&
        'name' in product &&
        'category' in product &&
        'flavorProfile' in product
      )
    );
  } catch (error) {
    console.error('Unable to read Monster Vault custom flavours from browser storage:', error);
    return [];
  }
}

function parseCatalogueRows(value: unknown): Array<{
  id: string;
  product: MonsterProduct;
  isDeleted: boolean;
  isHidden: boolean;
}> {
  if (!Array.isArray(value)) throw new Error('Shared catalogue response was not a list.');

  return value.map((row, index) => {
    if (!row || typeof row !== 'object') {
      throw new Error(`Shared catalogue row ${index + 1} is invalid.`);
    }

    const record = row as Record<string, unknown>;
    if (
      typeof record.id !== 'string' ||
      typeof record.is_deleted !== 'boolean' ||
      typeof record.is_hidden !== 'boolean'
    ) {
      throw new Error(`Shared catalogue row ${index + 1} is missing its ID or status.`);
    }

    const [product] = parseCustomProducts(JSON.stringify([record.product]));
    if (!product || product.id !== record.id) {
      throw new Error(`Shared catalogue product ${record.id} is invalid or has a mismatched ID.`);
    }

    return {
      id: record.id,
      product,
      isDeleted: record.is_deleted,
      isHidden: record.is_hidden,
    };
  });
}

function mergeCustomProducts(...groups: MonsterProduct[][]): MonsterProduct[] {
  const products = new Map<string, MonsterProduct>();
  for (const product of groups.flat()) products.set(product.id, product);
  return [...products.values()];
}

function mergeCollections(
  primary: Record<string, UserCollectionItem>,
  secondary: Record<string, UserCollectionItem>
): Record<string, UserCollectionItem> {
  const merged = { ...primary };
  for (const [productId, incoming] of Object.entries(secondary)) {
    const current = merged[productId];
    if (!current) {
      merged[productId] = incoming;
      continue;
    }
    const entries = [...(current.canEntries ?? [])];
    const entryIds = new Set(entries.map(entry => entry.id));
    for (const entry of incoming.canEntries ?? []) {
      if (!entryIds.has(entry.id)) entries.push(entry);
    }
    merged[productId] = {
      ...incoming,
      ...current,
      quantity: Math.max(current.quantity ?? 0, incoming.quantity ?? 0, entries.length),
      canEntries: entries,
      personalRating: current.personalRating ?? incoming.personalRating,
      personalNotes: current.personalNotes || incoming.personalNotes,
      personalImage: current.personalImage ?? incoming.personalImage,
      mergedProductRecords: mergeProductDetails(
        current.mergedProductRecords,
        incoming.mergedProductRecords
      ),
    };
  }
  return merged;
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
}

export function CollectionProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading, isAdmin } = useAuth();
  const userId = user?.id ?? null;
  const [collection, setCollection] = useState<Record<string, UserCollectionItem>>(
    () => authLoading ? {} : loadCollection()
  );
  const [customProducts, setCustomProducts] = useState<MonsterProduct[]>(
    () => authLoading ? [] : parseCustomProducts(localStorage.getItem(CUSTOM_PRODUCTS_KEY))
  );
  const [sharedCatalogueProducts, setSharedCatalogueProducts] = useState<MonsterProduct[]>([]);
  const [deletedCatalogueProducts, setDeletedCatalogueProducts] = useState<MonsterProduct[]>([]);
  const [hiddenCatalogueProducts, setHiddenCatalogueProducts] = useState<MonsterProduct[]>([]);
  const [catalogueSyncError, setCatalogueSyncError] = useState<string | null>(null);
  const [collectionScope, setCollectionScope] = useState<string | null>(
    () => authLoading ? null : 'anonymous'
  );
  const [oledMode, setOledMode] = useState(() => localStorage.getItem(OLED_KEY) === 'true');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    () => authLoading ? 'loading' : 'local'
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncAttempt, setSyncAttempt] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pendingLegacyMigration = useRef<string | null>(null);
  const syncQueue = useRef<Promise<void>>(Promise.resolve());
  const previousUserId = useRef<string | null>(null);
  const pendingCustomMigration = useRef<string | null>(null);
  const catalogueProductIds = useMemo(
    () => new Set([...monsterProducts, ...sharedCatalogueProducts].map(product => product.id)),
    [sharedCatalogueProducts]
  );
  const allProducts = useMemo(
    () => {
      const excludedIds = new Set([
        ...deletedCatalogueProducts,
        ...hiddenCatalogueProducts,
      ].map(product => product.id));
      const products = new Map<string, MonsterProduct>();
      for (const product of monsterProducts) products.set(product.id, product);
      for (const product of customProducts) products.set(product.id, product);
      for (const product of sharedCatalogueProducts) products.set(product.id, product);
      return [...products.values()].filter(product => !excludedIds.has(product.id));
    },
    [customProducts, deletedCatalogueProducts, hiddenCatalogueProducts, sharedCatalogueProducts]
  );
  const achievements = useMemo(
    () => evaluateAchievements(collection, allProducts),
    [collection, allProducts]
  );

  useEffect(() => {
    if (authLoading) return;
    if (!userId) {
      if (collectionScope === 'anonymous') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(collection));
        localStorage.setItem(CUSTOM_PRODUCTS_KEY, JSON.stringify(customProducts));
      }
      return;
    }
    if (collectionScope === userId) {
      localStorage.setItem(userStorageKey(userId), JSON.stringify(collection));
      localStorage.setItem(userCustomProductsKey(userId), JSON.stringify(customProducts));
    }
  }, [collection, customProducts, collectionScope, authLoading, userId]);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;

    const loadSharedCatalogue = async () => {
      try {
        const { data, error } = await client
          .from('monster_vault_catalogue_products')
          .select('id, product, is_deleted, is_hidden');
        if (error) throw error;
        const rows = parseCatalogueRows(data);
        if (!active) return;
        setSharedCatalogueProducts(rows.filter(row => !row.isDeleted && !row.isHidden).map(row => row.product));
        setDeletedCatalogueProducts(rows.filter(row => row.isDeleted).map(row => row.product));
        setHiddenCatalogueProducts(rows.filter(row => !row.isDeleted && row.isHidden).map(row => row.product));
        setCatalogueSyncError(null);
      } catch (error) {
        if (!active) return;
        console.error('Unable to load shared Monster Vault catalogue products:', error);
        setCatalogueSyncError(error instanceof Error ? error.message : 'Unable to load shared catalogue products.');
      }
    };

    void loadSharedCatalogue();
    const refreshOnFocus = () => { void loadSharedCatalogue(); };
    const intervalId = window.setInterval(() => { void loadSharedCatalogue(); }, 60000);
    window.addEventListener('focus', refreshOnFocus);

    return () => {
      active = false;
      window.removeEventListener('focus', refreshOnFocus);
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (authLoading) {
      setCollectionScope(null);
      setSyncStatus('loading');
      return;
    }
    if (!userId) {
      const signedInScope = previousUserId.current !== null;
      previousUserId.current = null;
      setCollectionScope('anonymous');
      if (signedInScope) {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(CUSTOM_PRODUCTS_KEY);
        setCollection({});
        setCustomProducts([]);
      } else {
        setCollection(loadCollection());
        setCustomProducts(parseCustomProducts(localStorage.getItem(CUSTOM_PRODUCTS_KEY)));
      }
      setSyncStatus('local');
      setSyncError(null);
      return;
    }
    previousUserId.current = userId;
    if (!supabase) {
      setSyncStatus('error');
      setSyncError('Supabase is not configured; account collection sync is unavailable.');
      return;
    }

    let active = true;
    setCollectionScope(null);
    setCollection({});
    setCustomProducts([]);
    setSyncStatus('loading');
    setSyncError(null);
    const accountLocal = parseCollection(localStorage.getItem(userStorageKey(userId)));
    const accountCustom = parseCustomProducts(localStorage.getItem(userCustomProductsKey(userId)));
    const legacy = localStorage.getItem(LEGACY_MIGRATED_KEY) === 'true'
      ? {}
      : loadCollection();
    const legacyCustom = parseCustomProducts(localStorage.getItem(CUSTOM_PRODUCTS_KEY));

    void (async () => {
      const { data, error } = await supabase
        .from('monster_vault_collections')
        .select('collection, custom_products')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;

      const savedCloud = data?.collection && typeof data.collection === 'object'
        ? normalizeDuplicateProductIds(data.collection as Record<string, UserCollectionItem>)
        : {};
      const combined = mergeCollections(mergeCollections(savedCloud, accountLocal), legacy);
      const savedCustom = Array.isArray(data?.custom_products)
        ? parseCustomProducts(JSON.stringify(data.custom_products))
        : [];
      const combinedCustom = mergeCustomProducts(savedCustom, accountCustom, legacyCustom);

      if (!active) return;
      pendingLegacyMigration.current = Object.keys(legacy).length > 0 ? userId : null;
      pendingCustomMigration.current = legacyCustom.length > 0 ? userId : null;
      setCollection(combined);
      setCustomProducts(combinedCustom);
      setCollectionScope(userId);
      setSyncStatus(data ? 'synced' : 'syncing');
      if (!data && Object.keys(combined).length === 0) setSyncStatus('synced');
    })().catch(error => {
      if (!active) return;
      console.error('Unable to load Monster Vault cloud collection:', error);
      pendingLegacyMigration.current = Object.keys(legacy).length > 0 ? userId : null;
      pendingCustomMigration.current = legacyCustom.length > 0 ? userId : null;
      setCollection(mergeCollections(accountLocal, legacy));
      setCustomProducts(mergeCustomProducts(accountCustom, legacyCustom));
      setCollectionScope(userId);
      setSyncStatus('error');
      setSyncError(error instanceof Error ? error.message : 'Unable to load cloud collection.');
    });

    return () => {
      active = false;
    };
  }, [userId, authLoading, loadAttempt]);

  useEffect(() => {
    const client = supabase;
    if (!userId || collectionScope !== userId || !client) return;
    const snapshot = collection;
    const customSnapshot = customProducts;
    const timer = window.setTimeout(() => {
      const save = syncQueue.current.catch(() => undefined).then(async () => {
        setSyncStatus('syncing');
        setSyncError(null);
        const { error } = await client
          .from('monster_vault_collections')
          .upsert(
            {
              user_id: userId,
              collection: snapshot,
              custom_products: customSnapshot,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' }
          );
        if (error) throw error;
        if (pendingLegacyMigration.current === userId) {
          localStorage.setItem(LEGACY_MIGRATED_KEY, 'true');
          localStorage.removeItem(STORAGE_KEY);
          pendingLegacyMigration.current = null;
        }
        if (pendingCustomMigration.current === userId) {
          localStorage.removeItem(CUSTOM_PRODUCTS_KEY);
          pendingCustomMigration.current = null;
        }
        if (userId === user?.id) setSyncStatus('synced');
      });
      syncQueue.current = save.catch(error => {
        console.error('Unable to save Monster Vault cloud collection:', error);
        if (userId === user?.id) {
          setSyncStatus('error');
          setSyncError(error instanceof Error ? error.message : 'Unable to save cloud collection.');
        }
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [collection, customProducts, collectionScope, syncAttempt, userId, user?.id]);

  const retryCloudSync = useCallback(() => {
    setLoadAttempt(attempt => attempt + 1);
    setSyncAttempt(attempt => attempt + 1);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('oled-mode', oledMode);
    localStorage.setItem(OLED_KEY, String(oledMode));
  }, [oledMode]);

  const toggleOled = useCallback(() => setOledMode(o => !o), []);
  const getAllProducts = useCallback(() => allProducts, [allProducts]);
  const isCatalogueProduct = useCallback(
    (productId: string) => catalogueProductIds.has(productId),
    [catalogueProductIds]
  );
  const addCustomProduct = useCallback((product: MonsterProduct) => {
    setCustomProducts(previous => {
      if (previous.some(existing => existing.id === product.id)) return previous;
      return [...previous, product];
    });
  }, []);
  const saveCatalogueProduct = useCallback(async (
    product: MonsterProduct,
    isDeleted: boolean,
    isHidden: boolean,
  ) => {
    if (!isAdmin) throw new Error('Only the configured Monster Vault admin can change the shared catalogue.');
    if (!supabase) throw new Error('Shared catalogue changes require the configured Supabase project.');

    const { error } = await supabase
      .from('monster_vault_catalogue_products')
      .upsert(
        {
          id: product.id,
          product,
          is_deleted: isDeleted,
          is_hidden: isHidden,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
    if (error) throw new Error(`Unable to save shared catalogue product: ${error.message}`);

    setSharedCatalogueProducts(previous => isDeleted || isHidden
      ? previous.filter(item => item.id !== product.id)
      : [...previous.filter(item => item.id !== product.id), product]);
    setDeletedCatalogueProducts(previous => isDeleted
      ? [...previous.filter(item => item.id !== product.id), product]
      : previous.filter(item => item.id !== product.id));
    setHiddenCatalogueProducts(previous => isHidden
      ? [...previous.filter(item => item.id !== product.id), product]
      : previous.filter(item => item.id !== product.id));
    setCatalogueSyncError(null);
  }, [isAdmin]);

  const addCatalogueProduct = useCallback(async (product: MonsterProduct) => {
    if (!isAdmin) throw new Error('Only the configured Monster Vault admin can change the shared catalogue.');
    if (!supabase) throw new Error('Shared catalogue changes require the configured Supabase project.');
    if ([...allProducts, ...deletedCatalogueProducts, ...hiddenCatalogueProducts].some(
      existing => existing.name.trim().toLowerCase() === product.name.trim().toLowerCase()
    )) {
      throw new Error(`"${product.name}" is already in the catalogue.`);
    }

    await saveCatalogueProduct(product, false, false);
  }, [allProducts, deletedCatalogueProducts, hiddenCatalogueProducts, isAdmin, saveCatalogueProduct]);
  const updateCatalogueProduct = useCallback(async (product: MonsterProduct) => {
    if (!isCatalogueProduct(product.id)) {
      throw new Error('This product is not part of the shared catalogue.');
    }
    if ([...allProducts].some(existing =>
      existing.id !== product.id &&
      existing.name.trim().toLowerCase() === product.name.trim().toLowerCase()
    )) {
      throw new Error(`"${product.name}" is already in the catalogue.`);
    }
    await saveCatalogueProduct(product, false, false);
  }, [allProducts, isCatalogueProduct, saveCatalogueProduct]);
  const removeCatalogueProduct = useCallback(async (productId: string) => {
    if (!isAdmin) throw new Error('Only the configured Monster Vault admin can change the shared catalogue.');
    if (!supabase) throw new Error('Shared catalogue changes require the configured Supabase project.');
    const product = allProducts.find(item => item.id === productId);
    if (!product || !catalogueProductIds.has(productId)) {
      throw new Error('This product is not part of the shared catalogue.');
    }

    await saveCatalogueProduct(product, true, false);
  }, [allProducts, catalogueProductIds, isAdmin, saveCatalogueProduct]);
  const hideCatalogueProduct = useCallback(async (productId: string) => {
    const product = allProducts.find(item => item.id === productId);
    if (!product || !catalogueProductIds.has(productId)) {
      throw new Error('This product is not part of the shared catalogue.');
    }
    await saveCatalogueProduct(product, false, true);
  }, [allProducts, catalogueProductIds, saveCatalogueProduct]);
  const restoreCatalogueProduct = useCallback(async (product: MonsterProduct) => {
    await saveCatalogueProduct(product, false, false);
  }, [saveCatalogueProduct]);

  const getItem = useCallback((productId: string) => collection[productId], [collection]);

  const markCollected = useCallback((productId: string, date?: string, location?: string) => {
    setCollection(prev => {
      const existing = prev[productId];
      if (existing?.isCollected) return prev;
      const entry: CanInstanceEntry = {
        id: generateId(),
        collectedDate: date || new Date().toISOString().split('T')[0],
        location: location || '',
      };
      return {
        ...prev,
        [productId]: {
          productId,
          isCollected: true,
          quantity: 1,
          collectionDate: entry.collectedDate,
          personalRating: null,
          personalNotes: '',
          personalImage: null,
          canEntries: [entry],
        },
      };
    });
  }, []);

  const removeFromCollection = useCallback((productId: string) => {
    setCollection(prev => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  }, []);

  const addDuplicate = useCallback((productId: string, date?: string, location?: string) => {
    setCollection(prev => {
      const existing = prev[productId];
      if (!existing) return prev;
      const entry: CanInstanceEntry = {
        id: generateId(),
        collectedDate: date || new Date().toISOString().split('T')[0],
        location: location || '',
      };
      return {
        ...prev,
        [productId]: {
          ...existing,
          quantity: existing.quantity + 1,
          canEntries: [...existing.canEntries, entry],
        },
      };
    });
  }, []);

  const removeDuplicate = useCallback((productId: string, entryId: string) => {
    setCollection(prev => {
      const existing = prev[productId];
      if (!existing) return prev;
      const newEntries = existing.canEntries.filter(e => e.id !== entryId);
      if (newEntries.length === 0) {
        const next = { ...prev };
        delete next[productId];
        return next;
      }
      return {
        ...prev,
        [productId]: {
          ...existing,
          quantity: newEntries.length,
          canEntries: newEntries,
        },
      };
    });
  }, []);

  const updateRating = useCallback((productId: string, rating: number) => {
    setCollection(prev => {
      const existing = prev[productId];
      if (!existing) return prev;
      return { ...prev, [productId]: { ...existing, personalRating: rating } };
    });
  }, []);

  const updateNotes = useCallback((productId: string, notes: string) => {
    setCollection(prev => {
      const existing = prev[productId];
      if (!existing) return prev;
      return { ...prev, [productId]: { ...existing, personalNotes: notes } };
    });
  }, []);

  const updatePersonalImage = useCallback((productId: string, imageDataUrl: string | null) => {
    setCollection(prev => {
      const existing = prev[productId];
      if (!existing) return prev;
      return { ...prev, [productId]: { ...existing, personalImage: imageDataUrl } };
    });
  }, []);

  const getCollectedProducts = useCallback(() => {
    return allProducts.filter(p => collection[p.id]?.isCollected);
  }, [allProducts, collection]);

  const getUncollectedProducts = useCallback(() => {
    return allProducts.filter(p => !collection[p.id]?.isCollected);
  }, [allProducts, collection]);

  const getTotalCollected = useCallback(() => {
    return Object.values(collection).filter(c => c.isCollected).length;
  }, [collection]);

  const getTotalCans = useCallback(() => {
    return Object.values(collection).filter(c => c.isCollected).reduce((s, c) => s + c.quantity, 0);
  }, [collection]);

  const exportJSON = useCallback(() => {
    return JSON.stringify({
      version: 2,
      exportDate: new Date().toISOString(),
      collection,
      customProducts,
    }, null, 2);
  }, [collection, customProducts]);

  const exportCSV = useCallback(() => {
    const headers = ['Product ID','Name','Category','Collected','Quantity','Date','Rating','Notes','Location'];
    const rows = Object.values(collection)
      .filter(c => c.isCollected)
      .map(c => {
        const prod = allProducts.find(p => p.id === c.productId);
        return [
          c.productId,
          `"${prod?.name || ''}"`,
          prod?.category || '',
          'Yes',
          c.quantity,
          c.collectionDate,
          c.personalRating ?? '',
          `"${c.personalNotes.replace(/"/g, '""')}"`,
          `"${c.canEntries.map(e => e.location).filter(Boolean).join('; ')}"`,
        ].join(',');
      });
    return [headers.join(','), ...rows].join('\n');
  }, [allProducts, collection]);

  const importJSON = useCallback((json: string): boolean => {
    try {
      const data = JSON.parse(json);
      if (data.collection && typeof data.collection === 'object') {
        setCollection(normalizeDuplicateProductIds(
          data.collection as Record<string, UserCollectionItem>
        ));
        if (Array.isArray(data.customProducts)) {
          setCustomProducts(parseCustomProducts(JSON.stringify(data.customProducts)));
        }
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const resetCollection = useCallback(() => {
    setCollection({});
  }, []);

  const resetImages = useCallback(() => {
    setCollection(prev => {
      const next: Record<string, UserCollectionItem> = {};
      for (const [k, v] of Object.entries(prev)) {
        next[k] = { ...v, personalImage: null };
      }
      return next;
    });
  }, []);

  return (
    <CollectionContext.Provider
      value={{
        collection, customProducts, sharedCatalogueProducts, deletedCatalogueProducts,
        hiddenCatalogueProducts, catalogueSyncError,
        achievements, oledMode, toggleOled, syncStatus, syncError, retryCloudSync,
        getAllProducts, addCustomProduct, addCatalogueProduct, updateCatalogueProduct,
        removeCatalogueProduct, hideCatalogueProduct,
        restoreCatalogueProduct, isCatalogueProduct,
        getItem, markCollected, removeFromCollection,
        addDuplicate, removeDuplicate,
        updateRating, updateNotes, updatePersonalImage,
        getCollectedProducts, getUncollectedProducts,
        getTotalCollected, getTotalCans,
        exportJSON, exportCSV, importJSON,
        resetCollection, resetImages,
      }}
    >
      {children}
    </CollectionContext.Provider>
  );
}

export { useCollection } from '../hooks/useCollection';
