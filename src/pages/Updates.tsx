import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, AlertTriangle, EyeOff, Image as ImageIcon, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useCollection } from '../context/CollectionContext';

interface CatalogueUpdate {
  id: number;
  entity_type: 'flavour' | 'image' | 'image assignment';
  entity_id: string;
  action: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
}

function SnapshotImage({ snapshot }: { snapshot: Record<string, unknown> }) {
  const storagePath = snapshot.storage_path;
  if (!supabase || typeof storagePath !== 'string') return null;
  const { data } = supabase.storage
    .from('monster-vault-shared-images')
    .getPublicUrl(storagePath);
  return (
    <img
      src={data.publicUrl}
      alt={typeof snapshot.filename === 'string' ? snapshot.filename : 'Monster can'}
      loading="lazy"
      className="mt-2 h-28 w-full rounded-lg bg-black/20 object-contain p-1"
    />
  );
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function productSnapshot(update: CatalogueUpdate, snapshot: Record<string, unknown> | null) {
  if (!snapshot) return null;
  if (update.entity_type === 'flavour') return objectValue(snapshot.product);
  return snapshot;
}

function itemName(
  update: CatalogueUpdate,
  snapshot: Record<string, unknown> | null,
  productNames: Map<string, string>,
): string {
  const product = productSnapshot(update, snapshot);
  if (typeof product?.name === 'string') return product.name;
  if (typeof snapshot?.filename === 'string') return snapshot.filename;
  if (typeof snapshot?.product_id === 'string') {
    return `Image pairing for ${productNames.get(snapshot.product_id) ?? snapshot.product_id}`;
  }
  return `${update.entity_type} ${update.entity_id}`;
}

function summary(update: CatalogueUpdate, snapshot: Record<string, unknown> | null): string {
  const product = productSnapshot(update, snapshot);
  if (typeof product?.flavorProfile === 'string') return product.flavorProfile;
  if (typeof product?.category === 'string') return `${product.category} · ${String(product.region ?? 'Region unknown')}`;
  if (typeof snapshot?.mime_type === 'string') {
    return `${snapshot.mime_type} · ${String(snapshot.width ?? '?')} × ${String(snapshot.height ?? '?')}`;
  }
  if (typeof snapshot?.primary_image_id === 'string') return `Primary image ID: ${snapshot.primary_image_id}`;
  return 'Product or image assignment details';
}

function actionColor(action: string): string {
  if (action === 'deleted') return 'border-red-400/20 bg-red-400/[0.06] text-red-300';
  if (action === 'hidden') return 'border-amber-400/20 bg-amber-400/[0.06] text-amber-200';
  if (action === 'restored') return 'border-blue-400/20 bg-blue-400/[0.06] text-blue-200';
  return 'border-[#39FF14]/20 bg-[#39FF14]/[0.05] text-[#a6ff96]';
}

function actionIcon(action: string) {
  if (action === 'deleted') return Trash2;
  if (action === 'hidden') return EyeOff;
  if (action === 'restored') return RotateCcw;
  if (action === 'added') return Plus;
  return ImageIcon;
}

export default function Updates() {
  const { getAllProducts } = useCollection();
  const productNames = new Map(getAllProducts().map(product => [product.id, product.name]));
  const [updates, setUpdates] = useState<CatalogueUpdate[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    let active = true;
    const loadUpdates = async (start = offset, append = start > 0) => {
      if (!supabase) {
        setError('Catalogue updates require the configured Supabase project.');
        setLoading(false);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const { data, error: loadError } = await supabase
          .from('monster_vault_catalogue_updates')
          .select('id, entity_type, entity_id, action, old_data, new_data, created_at')
          .order('created_at', { ascending: false })
          .range(start, start + 99);
        if (!active) return;
        if (loadError) {
          setError(loadError.message);
        } else {
          const page = (data ?? []) as CatalogueUpdate[];
          setUpdates(current => {
            if (!append) return page;
            const existing = new Set(current.map(update => update.id));
            return [...current, ...page.filter(update => !existing.has(update.id))];
          });
          setHasMore(page.length === 100);
          setError(null);
        }
      } catch (loadError) {
        if (!active) return;
        setError(loadError instanceof Error ? loadError.message : String(loadError));
      } finally {
        if (active) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    };

    void loadUpdates(offset, offset > 0);
    const refreshOnFocus = () => {
      if (offset > 0) setOffset(0);
      else void loadUpdates(0, false);
    };
    window.addEventListener('focus', refreshOnFocus);
    const intervalId = window.setInterval(() => {
      if (offset === 0) void loadUpdates(0, false);
    }, 60000);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshOnFocus);
      window.clearInterval(intervalId);
    };
  }, [offset]);

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <motion.header initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
        <p className="mb-1 text-[10px] font-black tracking-[0.25em] text-[#39FF14]">SHARED CATALOGUE</p>
        <h1 className="flex items-center gap-2 text-2xl font-black text-white sm:text-3xl">
          <Activity size={25} className="text-[#39FF14]" /> CATALOGUE UPDATES
        </h1>
        <p className="mt-1 text-xs text-gray-400">
          Shared flavour and can-image changes, including previous and new product details. Browse the full history.
        </p>
      </motion.header>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-3 text-xs text-amber-100">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <span>{error}. Run the latest <code>supabase/schema.sql</code> in Supabase SQL Editor to enable shared history.</span>
        </div>
      )}

      {loading ? (
        <div role="status" className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-12 text-center text-xs text-gray-400">
          Loading shared updates…
        </div>
      ) : updates.length ? (
        <div className="space-y-3">
          {updates.map(update => {
            const Icon = actionIcon(update.action);
            return (
              <article key={update.id} className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-black uppercase ${actionColor(update.action)}`}>
                        <Icon size={12} /> {update.action}
                      </span>
                      <span className="rounded-full border border-white/[0.08] px-2 py-1 text-[9px] font-bold uppercase text-gray-400">
                        {update.entity_type}
                      </span>
                    </div>
                    <h2 className="mt-2 truncate text-sm font-black text-white">
                      {itemName(update, update.new_data ?? update.old_data, productNames)}
                    </h2>
                    <p className="mt-1 text-[10px] text-gray-400">
                      {summary(update, update.new_data ?? update.old_data)}
                    </p>
                  </div>
                  <time className="shrink-0 text-[10px] text-gray-500" dateTime={update.created_at}>
                    {new Date(update.created_at).toLocaleString()}
                  </time>
                </div>
                {(update.old_data || update.new_data) && (
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {update.old_data && (
                      <div className="rounded-xl border border-white/[0.06] bg-black/15 p-3">
                        <p className="text-[9px] font-black uppercase tracking-wider text-gray-500">Previous version</p>
                        <p className="mt-1 truncate text-[11px] font-bold text-gray-300">
                          {itemName(update, update.old_data, productNames)}
                        </p>
                        <p className="mt-1 text-[10px] text-gray-500">
                          {summary(update, update.old_data)}
                        </p>
                        {update.entity_type === 'image' && <SnapshotImage snapshot={update.old_data} />}
                      </div>
                    )}
                    {update.new_data && (
                      <div className="rounded-xl border border-[#39FF14]/10 bg-[#39FF14]/[0.025] p-3">
                        <p className="text-[9px] font-black uppercase tracking-wider text-[#7cbf71]">New version</p>
                        <p className="mt-1 truncate text-[11px] font-bold text-gray-200">
                          {itemName(update, update.new_data, productNames)}
                        </p>
                        <p className="mt-1 text-[10px] text-gray-400">
                          {summary(update, update.new_data)}
                        </p>
                        {update.entity_type === 'image' && <SnapshotImage snapshot={update.new_data} />}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
          {hasMore && (
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => setOffset(updates.length)}
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-xs font-bold text-gray-300 transition hover:border-[#39FF14]/30 hover:text-[#39FF14] disabled:opacity-50"
            >
              {loadingMore ? 'Loading older updates…' : 'Load older updates'}
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-12 text-center">
          <Activity size={24} className="mx-auto text-gray-500" />
          <p className="mt-3 text-sm font-bold text-gray-200">No shared updates yet</p>
          <p className="mt-1 text-xs text-gray-500">Admin changes will appear here after the Supabase schema is applied.</p>
        </div>
      )}
    </div>
  );
}
