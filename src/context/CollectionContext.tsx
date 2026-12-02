import { createContext, useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react';
import type { UserCollectionItem, CanInstanceEntry, Achievement, MonsterProduct } from '../types/monster';
import { monsterProducts } from '../data/monsters';
import { evaluateAchievements } from '../utils/achievementsEvaluator';
import { useAuth } from './AuthContext';
import { supabase } from '../lib/supabase';

type SyncStatus = 'local' | 'loading' | 'syncing' | 'synced' | 'error';

interface CollectionContextType {
  collection: Record<string, UserCollectionItem>;
  customProducts: MonsterProduct[];
  achievements: Achievement[];
  oledMode: boolean;
  syncStatus: SyncStatus;
  syncError: string | null;
  retryCloudSync: () => void;
  getAllProducts: () => MonsterProduct[];
  addCustomProduct: (product: MonsterProduct) => void;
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
      return parsed as Record<string, UserCollectionItem>;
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
    };
  }
  return merged;
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
}

export function CollectionProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const [collection, setCollection] = useState<Record<string, UserCollectionItem>>(
    () => authLoading ? {} : loadCollection()
  );
  const [customProducts, setCustomProducts] = useState<MonsterProduct[]>(
    () => authLoading ? [] : parseCustomProducts(localStorage.getItem(CUSTOM_PRODUCTS_KEY))
  );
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
  const allProducts = useMemo(
    () => [...monsterProducts, ...customProducts],
    [customProducts]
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
        ? data.collection as Record<string, UserCollectionItem>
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
  const addCustomProduct = useCallback((product: MonsterProduct) => {
    setCustomProducts(previous => {
      if (previous.some(existing => existing.id === product.id)) return previous;
      return [...previous, product];
    });
  }, []);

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
        setCollection(data.collection);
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
        collection, customProducts, achievements, oledMode, toggleOled, syncStatus, syncError, retryCloudSync,
        getAllProducts, addCustomProduct,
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
