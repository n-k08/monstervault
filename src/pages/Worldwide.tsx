import { useState } from 'react';
import { motion } from 'framer-motion';
import { Globe, Clock, Sparkles } from 'lucide-react';
import { catalogueAudit, isLimitedProduct } from '../data/catalogueAudit';
import MonsterCard from '../components/collection/MonsterCard';
import { useCollection } from '../context/CollectionContext';
import type { MonsterProduct } from '../types/monster';

interface Props {
  onOpenDetail: (p: MonsterProduct) => void;
}

export default function Worldwide({ onOpenDetail }: Props) {
  const [filter, setFilter] = useState<'all' | 'current' | 'discontinued' | 'historical' | 'limited'>('all');
  const { getAllProducts } = useCollection();
  const allProducts = getAllProducts();

  const discontinued = allProducts.filter(
    p => p.countryAvailability === 'Discontinued' || p.discontinued
  );
  const current = allProducts.filter(p => !p.discontinued);
  const historical = allProducts.filter(p => p.historical);
  const limited = allProducts.filter(isLimitedProduct);

  const displayList = filter === 'current'
    ? current
    : filter === 'discontinued'
    ? discontinued
    : filter === 'historical'
    ? historical
    : filter === 'limited'
    ? limited
    : allProducts;

  return (
    <div className="space-y-8 pb-10">
      {/* Hero */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl p-6 sm:p-8 border border-white/[0.08]"
        style={{
          background: 'linear-gradient(135deg, rgba(24, 29, 35, 0.95) 0%, rgba(10, 12, 14, 0.98) 100%)',
        }}
      >
        <div
          className="absolute -top-24 -right-24 w-72 h-72 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(96, 165, 250, 0.15) 0%, transparent 70%)' }}
        />

        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-[11px] font-bold tracking-wider uppercase mb-1">
            <Globe size={12} /> Global & Rare Releases
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
            WORLDWIDE <span className="text-blue-400">VAULT</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
            Worldwide releases, including India-listed products, regional aliases, limited editions,
            and historical candidates. India availability is tracked separately in the India catalogue.
          </p>
        </div>
      </motion.div>

      <section className="rounded-2xl border border-white/[0.08] p-4 sm:p-5 space-y-3" style={{ background: 'var(--bg-card)' }}>
        <div>
          <h2 className="text-sm font-black text-white">CATALOGUE AUDIT</h2>
          <p className="text-[11px] text-gray-400 mt-1">
            Counts below cover the discovery catalogue only; personal flavours are shown in the list but not counted here.
            Entries are not claimed exhaustive, and research candidates remain visibly unverified.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[
            ['Unique records', catalogueAudit.total],
            ['Not marked discontinued', catalogueAudit.current],
            ['Discontinued', catalogueAudit.discontinued],
            ['Limited editions', catalogueAudit.limitedEditions],
            ['Historical', catalogueAudit.historical],
            ['Need verification', catalogueAudit.needsVerification],
            ['Provided CSV rows', catalogueAudit.csvSourceRows],
          ].map(([label, count]) => (
            <div key={label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <span className="block text-[9px] uppercase font-bold tracking-wider text-gray-500">{label}</span>
              <span className="text-lg font-black text-white">{count}</span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-gray-400">
          {catalogueAudit.missingImages} records have no verified product photograph and use a custom can placeholder.
          {` ${catalogueAudit.regional} records list multiple regions.`}
          {` ${catalogueAudit.csvSourcedProducts} catalogue products represent ${catalogueAudit.csvSourceRows} rows from the supplied CSV; ${catalogueAudit.csvLimitedRows} CSV rows are labelled promotional, athlete, or limited. CSV claims are unverified.`}
        </p>
        <details className="text-[11px] text-gray-400">
          <summary className="cursor-pointer font-bold text-gray-300">Counts by category and region</summary>
          <div className="grid sm:grid-cols-2 gap-3 pt-3">
            <div>
              <h3 className="font-bold text-white mb-1">Category</h3>
              {Object.entries(catalogueAudit.byCategory).map(([name, count]) => <p key={name}>{name}: {count}</p>)}
            </div>
            <div>
              <h3 className="font-bold text-white mb-1">Region</h3>
              {Object.entries(catalogueAudit.byRegion).map(([name, count]) => <p key={name}>{name}: {count}</p>)}
            </div>
          </div>
        </details>
        <details className="text-[11px] text-gray-400">
          <summary className="cursor-pointer font-bold text-gray-300">Research sources and limitations</summary>
          <p className="mt-2">
            Official US, UK and India product pages were attempted as primary sources, but automated access returned HTTP 403.
            The SEC filing index was also attempted but could not be retrieved. The general Monster Energy reference was accessible
            as a high-level discovery source, not individual product evidence. The supplied worldwide-flavours CSV is included as a
            discovery source, but its product, date, and country claims were not independently corroborated. Product claims and current
            market availability remain unverified in this run. No claim is made that this is a complete historical catalogue.
          </p>
          <p className="mt-2">CSV source file: monster_energy_flavors_worldwide.csv</p>
          <ul className="list-disc pl-5 mt-2 space-y-1">
            {catalogueAudit.sourceUrls.map(url => <li key={url}><a href={url} target="_blank" rel="noreferrer" className="text-blue-300 hover:underline break-all">{url}</a></li>)}
          </ul>
        </details>
      </section>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-white/[0.06] pb-4">
        <div className="flex gap-2">
          <button
            onClick={() => setFilter('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              filter === 'all'
                ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            All Worldwide ({allProducts.length})
          </button>
          <button
            onClick={() => setFilter('current')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              filter === 'current'
                ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Globe size={12} /> Not marked discontinued ({current.length})
          </button>
          <button
            onClick={() => setFilter('discontinued')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
              filter === 'discontinued'
                ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Clock size={12} /> Vaulted / Discontinued ({discontinued.length})
          </button>
          <button
            onClick={() => setFilter('historical')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              filter === 'historical'
                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Clock size={12} className="inline mr-1" /> Historical ({historical.length})
          </button>
          <button
            onClick={() => setFilter('limited')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              filter === 'limited'
                ? 'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <Sparkles size={12} className="inline mr-1" /> Limited ({limited.length})
          </button>
        </div>

        <span className="text-xs text-gray-500 font-medium">
          Showing {displayList.length} global flavours
        </span>
      </div>

      {/* Card Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {displayList.map((p, i) => (
          <MonsterCard key={p.id} product={p} onClick={onOpenDetail} index={i} />
        ))}
      </div>
    </div>
  );
}
