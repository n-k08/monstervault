import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Compass, Search, Plus } from 'lucide-react';
import MonsterCard from '../components/collection/MonsterCard';
import SearchInput from '../components/filters/SearchInput';
import AddCustomFlavorModal from '../components/collection/AddCustomFlavorModal';
import { useCollection } from '../context/CollectionContext';
import type { MonsterProduct } from '../types/monster';
import { useAuth } from '../context/AuthContext';

interface Props {
  onOpenDetail: (p: MonsterProduct) => void;
}

export default function Explore({ onOpenDetail }: Props) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [isAddFlavorOpen, setIsAddFlavorOpen] = useState(false);
  const { getAllProducts, addCatalogueProduct } = useCollection();
  const { isAdmin } = useAuth();
  const allProducts = getAllProducts();
  const categories = useMemo(
    () => ['All', ...new Set(allProducts.map(product => product.category))],
    [allProducts]
  );

  const filtered = useMemo(() => {
    let results = [...allProducts];
    if (search.trim()) {
      const q = search.toLowerCase();
      results = results.filter(
        p =>
          p.name.toLowerCase().includes(q) ||
          p.flavorProfile.toLowerCase().includes(q) ||
          p.aliases.some(a => a.toLowerCase().includes(q)) ||
          p.productFamily?.toLowerCase().includes(q) ||
          p.region.toLowerCase().includes(q)
      );
    }
    if (selectedCategory !== 'All') {
      results = results.filter(p => p.category === selectedCategory);
    }
    return results;
  }, [allProducts, search, selectedCategory]);

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl sm:text-3xl font-black text-white flex items-center gap-2.5">
          <Compass size={28} className="text-[#39FF14]" />
          EXPLORE CATALOGUE
        </h1>
        <p className="text-xs sm:text-sm text-gray-400 mt-1">
          Discover detailed flavor profiles, can designs, and regional releases
        </p>
      </motion.div>

      {/* Search Input */}
      <SearchInput value={search} onChange={setSearch} />

      {isAdmin && (
        <section className="flex flex-col gap-3 rounded-2xl border border-[#39FF14]/20 bg-[#39FF14]/[0.035] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-black text-white">CAN’T FIND A FLAVOUR?</h2>
            <p className="mt-1 text-[11px] text-gray-400">
              Add a missing flavour to the shared catalogue. New entries are marked unverified.
            </p>
          </div>
          <button
            onClick={() => setIsAddFlavorOpen(true)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#39FF14] px-4 py-2.5 text-xs font-black text-black transition hover:brightness-110"
          >
            <Plus size={15} strokeWidth={3} /> ADD MISSING FLAVOUR
          </button>
        </section>
      )}

      {/* Category Pills with Counts */}
      <div className="flex gap-2 flex-wrap">
        {categories.map(cat => {
          const count =
            cat === 'All'
              ? allProducts.length
              : allProducts.filter(p => p.category === cat).length;
          const isActive = selectedCategory === cat;

          return (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                isActive
                  ? 'bg-[#39FF14] text-black shadow-md shadow-[#39FF14]/20'
                  : 'bg-white/[0.04] text-gray-400 border border-white/[0.06] hover:text-white hover:border-white/20'
              }`}
            >
              <span>{cat}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  isActive ? 'bg-black/20 text-black' : 'bg-white/[0.08] text-gray-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="text-xs text-gray-400 font-medium">
        Showing {filtered.length} {filtered.length === 1 ? 'flavour' : 'flavours'}
      </div>

      {/* Card Grid */}
      {filtered.length === 0 ? (
        <div
          className="rounded-3xl p-16 text-center border border-white/[0.06]"
          style={{ background: 'var(--bg-card)' }}
        >
          <Search size={36} className="mx-auto text-gray-600 mb-3" />
          <h3 className="text-sm font-bold text-gray-400">No flavours found</h3>
          <p className="text-xs text-gray-500 mt-1">Try a different search term or category.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {filtered.map((p, i) => (
            <MonsterCard key={p.id} product={p} onClick={onOpenDetail} index={i} />
          ))}
        </div>
      )}
      {isAdmin && (
        <AddCustomFlavorModal
          isOpen={isAddFlavorOpen}
          onClose={() => setIsAddFlavorOpen(false)}
          catalogueScope="shared"
          onSave={async product => {
          await addCatalogueProduct(product);
          setSelectedCategory('All');
          setSearch(product.name);
        }}
        />
      )}
    </div>
  );
}
