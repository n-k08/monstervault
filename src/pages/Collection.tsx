import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Plus, X, Search } from 'lucide-react';
import { useCollection } from '../context/CollectionContext';
import MonsterCard from '../components/collection/MonsterCard';
import AddCustomFlavorModal from '../components/collection/AddCustomFlavorModal';
import FilterBar from '../components/filters/FilterBar';
import SearchInput from '../components/filters/SearchInput';
import type { MonsterProduct, FilterState } from '../types/monster';
import { useAuth } from '../context/AuthContext';

interface Props {
  onOpenDetail: (p: MonsterProduct) => void;
  onOpenAddCan?: () => void;
}

const defaultFilters: FilterState = {
  category: 'All',
  availability: 'All',
  collectionStatus: 'All',
  sugarType: 'All',
  searchQuery: '',
  sortBy: 'name-asc',
};

export default function Collection({ onOpenDetail, onOpenAddCan }: Props) {
  const [filters, setFilters] = useState<FilterState>(defaultFilters);
  const [isAddFlavorOpen, setIsAddFlavorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<MonsterProduct | null>(null);
  const [catalogueActionError, setCatalogueActionError] = useState<string | null>(null);
  const [catalogueActionMessage, setCatalogueActionMessage] = useState<string | null>(null);
  const {
    getItem,
    getAllProducts,
    addCatalogueProduct,
    updateCatalogueProduct,
    removeCatalogueProduct,
    hideCatalogueProduct,
    restoreCatalogueProduct,
    isCatalogueProduct,
    deletedCatalogueProducts,
    hiddenCatalogueProducts,
    catalogueSyncError,
  } = useCollection();
  const { isAdmin } = useAuth();
  const allProducts = getAllProducts();

  const handleSaveProduct = async (product: MonsterProduct) => {
    if (editingProduct) {
      await updateCatalogueProduct(product);
      setCatalogueActionMessage(`${product.name} was updated for all users.`);
      setEditingProduct(null);
    } else {
      await addCatalogueProduct(product);
      setCatalogueActionMessage(`${product.name} is now in the shared catalogue.`);
    }
    setCatalogueActionError(null);
    setFilters(current => ({ ...current, searchQuery: product.name }));
  };

  const handleHideProduct = async (product: MonsterProduct) => {
    if (!window.confirm(`Hide "${product.name}" from every user's catalogue? It can be restored by an admin later.`)) {
      return;
    }
    setCatalogueActionError(null);
    setCatalogueActionMessage(null);
    try {
      await hideCatalogueProduct(product.id);
      setCatalogueActionMessage(`${product.name} was hidden and can be restored later.`);
    } catch (error) {
      setCatalogueActionError(error instanceof Error ? error.message : 'Unable to hide the catalogue product.');
    }
  };

  const handleDeleteProduct = async (product: MonsterProduct) => {
    if (!window.confirm(`Remove "${product.name}" from the shared catalogue for all users? Existing collection records will be preserved.`)) {
      return;
    }
    setCatalogueActionError(null);
    setCatalogueActionMessage(null);
    try {
      await removeCatalogueProduct(product.id);
      setCatalogueActionMessage(`${product.name} was removed from the shared catalogue.`);
    } catch (error) {
      setCatalogueActionError(error instanceof Error ? error.message : 'Unable to remove the catalogue product.');
    }
  };

  const handleRestoreProduct = async (product: MonsterProduct) => {
    setCatalogueActionError(null);
    setCatalogueActionMessage(null);
    try {
      await restoreCatalogueProduct(product);
      setCatalogueActionMessage(`${product.name} was restored to the shared catalogue.`);
    } catch (error) {
      setCatalogueActionError(error instanceof Error ? error.message : 'Unable to restore the catalogue product.');
    }
  };

  const filtered = useMemo(() => {
    let results = [...allProducts];

    // Search
    if (filters.searchQuery.trim()) {
      const q = filters.searchQuery.toLowerCase();
      results = results.filter(
        p =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.flavorProfile.toLowerCase().includes(q) ||
          p.region.toLowerCase().includes(q) ||
          p.regions?.some(region => region.toLowerCase().includes(q)) ||
          p.productFamily?.toLowerCase().includes(q) ||
          p.aliases.some(a => a.toLowerCase().includes(q))
      );
    }

    // Category
    if (filters.category !== 'All') {
      results = results.filter(p => p.category === filters.category);
    }

    // Availability
    if (filters.availability === 'Current') {
      results = results.filter(p => !p.discontinued);
    } else if (filters.availability === 'Historical') {
      results = results.filter(p => p.historical);
    } else if (filters.availability === 'Limited Edition') {
      results = results.filter(p => p.limitedEdition);
    } else if (filters.availability !== 'All') {
      results = results.filter(p => p.countryAvailability === filters.availability);
    }

    // Collection status
    if (filters.collectionStatus === 'Collected') {
      results = results.filter(p => getItem(p.id)?.isCollected);
    } else if (filters.collectionStatus === 'Not Collected') {
      results = results.filter(p => !getItem(p.id)?.isCollected);
    }

    // Sugar
    if (filters.sugarType !== 'All') {
      results = results.filter(p => p.sugarType === filters.sugarType);
    }

    // Sort
    results.sort((a, b) => {
      const itemA = getItem(a.id);
      const itemB = getItem(b.id);
      switch (filters.sortBy) {
        case 'name-asc':
          return a.name.localeCompare(b.name);
        case 'name-desc':
          return b.name.localeCompare(a.name);
        case 'recent':
          return (itemB?.collectionDate || '').localeCompare(itemA?.collectionDate || '');
        case 'status':
          return (itemB?.isCollected ? 1 : 0) - (itemA?.isCollected ? 1 : 0);
        case 'category':
          return a.category.localeCompare(b.category);
        case 'rating':
          return (itemB?.personalRating || 0) - (itemA?.personalRating || 0);
        default:
          return 0;
      }
    });

    return results;
  }, [filters, getItem, allProducts]);

  const hasActiveFilters =
    filters.category !== 'All' ||
    filters.availability !== 'All' ||
    filters.collectionStatus !== 'All' ||
    filters.sugarType !== 'All' ||
    filters.searchQuery.trim() !== '';

  const handleResetFilters = () => setFilters(defaultFilters);

  return (
    <div className="space-y-6 pb-10">
      {/* Top Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            COLLECTION CHECKLIST
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 mt-1">
            Browse and filter through your entire Monster Energy inventory
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <button
              onClick={() => setIsAddFlavorOpen(true)}
              className="self-start flex items-center gap-2 rounded-xl border border-[#39FF14]/30 px-4 py-2.5 text-xs font-black text-[#39FF14] transition hover:bg-[#39FF14]/10"
            >
              <Plus size={15} strokeWidth={3} />
              <span>ADD SHARED FLAVOUR</span>
            </button>
          )}
          {onOpenAddCan && (
          <button
            onClick={onOpenAddCan}
            className="self-start sm:self-auto flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black text-black transition-all hover:scale-105 shadow-md shadow-[#39FF14]/20"
            style={{ background: 'linear-gradient(135deg, #39FF14, #00E676)' }}
          >
            <Plus size={15} strokeWidth={3} />
            <span>LOG NEW CAN</span>
          </button>
          )}
        </div>
      </motion.div>

      {isAdmin && (
        <section className="space-y-3 rounded-2xl border border-[#39FF14]/20 bg-[#39FF14]/[0.035] p-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xs font-black uppercase tracking-wider text-[#39FF14]">Catalogue Admin</h2>
              <p className="mt-1 text-[11px] text-gray-400">Add, edit, hide, or remove shared products. Updates are visible to everyone and previous versions are recorded.</p>
            </div>
            <span className="w-fit rounded-full border border-[#39FF14]/25 bg-[#39FF14]/10 px-2.5 py-1 text-[9px] font-black text-[#39FF14]">
              ADMIN
            </span>
          </div>
          {(catalogueSyncError || catalogueActionError) && (
            <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/[0.06] p-3 text-xs text-red-300">
              {catalogueActionError ?? `Shared catalogue unavailable: ${catalogueSyncError}`}
            </p>
          )}
          {catalogueActionMessage && (
            <p role="status" className="text-xs text-[#39FF14]">{catalogueActionMessage}</p>
          )}
          {deletedCatalogueProducts.length > 0 && (
            <details className="rounded-xl border border-white/[0.06] bg-black/10 p-3">
              <summary className="cursor-pointer text-[11px] font-bold text-gray-300">
                Removed products ({deletedCatalogueProducts.length}) · Restore
              </summary>
              <div className="mt-3 max-h-48 space-y-2 overflow-y-auto">
                {deletedCatalogueProducts.map(product => (
                  <div key={product.id} className="flex items-center justify-between gap-3 text-xs">
                    <span className="truncate text-gray-300">{product.name}</span>
                    <button
                      type="button"
                      onClick={() => void handleRestoreProduct(product)}
                      className="shrink-0 rounded-lg border border-[#39FF14]/20 px-2.5 py-1 text-[10px] font-bold text-[#39FF14] hover:bg-[#39FF14]/10"
                    >
                      RESTORE
                    </button>
                  </div>
                ))}
              </div>
            </details>
          )}
          {hiddenCatalogueProducts.length > 0 && (
            <details className="rounded-xl border border-amber-500/10 bg-black/10 p-3">
              <summary className="cursor-pointer text-[11px] font-bold text-amber-200">
                Hidden for future use ({hiddenCatalogueProducts.length}) · Restore
              </summary>
              <div className="mt-3 max-h-48 space-y-2 overflow-y-auto">
                {hiddenCatalogueProducts.map(product => (
                  <div key={product.id} className="flex items-center justify-between gap-3 text-xs">
                    <span className="truncate text-gray-300">{product.name}</span>
                    <button
                      type="button"
                      onClick={() => void handleRestoreProduct(product)}
                      className="shrink-0 rounded-lg border border-[#39FF14]/20 px-2.5 py-1 text-[10px] font-bold text-[#39FF14] hover:bg-[#39FF14]/10"
                    >
                      RESTORE
                    </button>
                  </div>
                ))}
              </div>
            </details>
          )}
        </section>
      )}

      {/* Search Input */}
      <SearchInput
        value={filters.searchQuery}
        onChange={v => setFilters(f => ({ ...f, searchQuery: v }))}
      />

      {/* Filter Bar */}
      <FilterBar filters={filters} onChange={setFilters} />

      {/* Results Header with Active Filter Tags */}
      <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-gray-300">
            {filtered.length} {filtered.length === 1 ? 'flavour' : 'flavours'} found
          </span>
          {hasActiveFilters && (
            <button
              onClick={handleResetFilters}
              className="text-[#39FF14] hover:underline text-[11px] font-semibold flex items-center gap-1 ml-2"
            >
              <X size={12} /> Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Grid of Cans */}
      {filtered.length === 0 ? (
        <div
          className="rounded-3xl p-16 text-center border border-white/[0.06]"
          style={{ background: 'var(--bg-card)' }}
        >
          <Search size={36} className="mx-auto text-gray-600 mb-3" />
          <h3 className="text-base font-bold text-gray-300">No Monster Flavours Match</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-4">
            Try adjusting your search terms or clearing your category and availability filters.
          </p>
          <button
            onClick={handleResetFilters}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-white/[0.08] hover:bg-white/[0.12] text-white transition"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {filtered.map((p, i) => (
            <MonsterCard
              key={p.id}
              product={p}
              onClick={onOpenDetail}
              onEditCatalogueProduct={isAdmin && isCatalogueProduct(p.id) ? product => {
                setEditingProduct(product);
                setIsAddFlavorOpen(true);
              } : undefined}
              onHideCatalogueProduct={isAdmin && isCatalogueProduct(p.id) ? handleHideProduct : undefined}
              onDeleteCatalogueProduct={isAdmin && isCatalogueProduct(p.id) ? handleDeleteProduct : undefined}
              index={i}
            />
          ))}
        </div>
      )}
      {isAdmin && (
        <AddCustomFlavorModal
          key={editingProduct?.id ?? 'new-shared-product'}
          isOpen={isAddFlavorOpen}
          onClose={() => {
            setIsAddFlavorOpen(false);
            setEditingProduct(null);
          }}
          onSave={handleSaveProduct}
          catalogueScope="shared"
          initialProduct={editingProduct}
          mode={editingProduct ? 'edit' : 'add'}
        />
      )}
    </div>
  );
}
