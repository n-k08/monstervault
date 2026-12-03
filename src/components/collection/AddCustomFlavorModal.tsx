import { useState, type FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import type { Category, MonsterProduct } from '../../types/monster';

const categories: Category[] = [
  'Original',
  'Ultra',
  'Juice',
  'Java',
  'Rehab',
  'Reserve',
  'Special / Limited Edition',
  'Nitro',
  'Import',
  'Mixxd',
  'Ripper',
  'Dragon Tea',
  'Hydro',
  'Muscle',
  'Maxx',
  'Super Cola',
  'M3',
  'Other',
];
const maxReleaseYear = new Date().getFullYear();

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSave: (product: MonsterProduct) => void | Promise<void>;
  catalogueScope?: 'personal' | 'shared';
  initialProduct?: MonsterProduct | null;
  mode?: 'add' | 'edit';
}

function createId() {
  return `custom-${typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
}

export default function AddCustomFlavorModal({
  isOpen,
  onClose,
  onSave,
  catalogueScope = 'personal',
  initialProduct = null,
  mode = 'add',
}: Props) {
  const [name, setName] = useState(initialProduct?.name ?? '');
  const [flavor, setFlavor] = useState(initialProduct?.flavorProfile ?? '');
  const [category, setCategory] = useState<Category>(initialProduct?.category ?? 'Other');
  const [family, setFamily] = useState(initialProduct?.productFamily ?? '');
  const [region, setRegion] = useState(initialProduct?.regions?.length
    ? initialProduct.regions.join(', ')
    : initialProduct?.region ?? '');
  const [aliases, setAliases] = useState(initialProduct?.aliases.join(', ') ?? '');
  const [year, setYear] = useState(String(initialProduct?.releaseYear ?? initialProduct?.yearIntroduced ?? ''));
  const [color, setColor] = useState(initialProduct?.canColor.main ?? '#39FF14');
  const [discontinued, setDiscontinued] = useState(Boolean(initialProduct?.discontinued || initialProduct?.historical));
  const [limitedEdition, setLimitedEdition] = useState(initialProduct?.limitedEdition ?? false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName('');
    setFlavor('');
    setCategory('Other');
    setFamily('');
    setRegion('');
    setAliases('');
    setYear('');
    setColor('#39FF14');
    setDiscontinued(false);
    setLimitedEdition(false);
    setError('');
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedFlavor = flavor.trim() || 'Flavour details not provided';
    if (!trimmedName) {
      setError('Enter a product name.');
      return;
    }

    const releaseYear = year ? Number(year) : null;
    if (releaseYear !== null && (!Number.isInteger(releaseYear) || releaseYear < 1990 || releaseYear > maxReleaseYear)) {
      setError('Enter a valid release year, or leave it blank if unknown.');
      return;
    }

    const regions = region.split(',').map(value => value.trim()).filter(Boolean);
    const product: MonsterProduct = {
      ...initialProduct,
      id: initialProduct?.id ?? createId(),
      name: trimmedName,
      brand: initialProduct?.brand ?? 'Monster Energy',
      category,
      flavorProfile: trimmedFlavor,
      description: initialProduct?.description ?? (catalogueScope === 'shared'
        ? 'Added to the shared Monster Vault catalogue. Product details and market availability have not been independently verified.'
        : 'Added to your personal catalogue. Product details and market availability have not been independently verified.'),
      countryAvailability: discontinued
        ? 'Discontinued'
        : initialProduct?.countryAvailability === 'Discontinued'
          ? 'Unknown'
          : initialProduct?.countryAvailability ?? 'Unknown',
      availabilityStatus: initialProduct?.availabilityStatus ?? (catalogueScope === 'shared'
        ? 'User-added to shared catalogue; official release and regional availability not verified'
        : 'User-added; official release and regional availability not verified'),
      canColor: {
        main: color,
        accent: initialProduct?.canColor.accent ?? '#D5D9DE',
        claw: color,
        pattern: initialProduct?.canColor.pattern ?? 'glossy',
      },
      sugarType: initialProduct?.sugarType ?? 'Unknown',
      limitedEdition,
      discontinued,
      yearIntroduced: releaseYear ?? initialProduct?.yearIntroduced ?? null,
      region: regions.length ? regions.join(', ') : 'Unknown',
      aliases: aliases.split(',').map(value => value.trim()).filter(Boolean),
      productFamily: family.trim() || category,
      regions,
      releaseYear: releaseYear ?? initialProduct?.releaseYear ?? null,
      discontinuedYear: discontinued ? initialProduct?.discontinuedYear ?? null : null,
      editionName: limitedEdition ? initialProduct?.editionName ?? trimmedName : null,
      canDesign: initialProduct?.canDesign ?? null,
      sourceUrls: initialProduct?.sourceUrls ?? [],
      verificationStatus: initialProduct?.verificationStatus ?? (catalogueScope === 'shared'
        ? 'User-added to shared catalogue; not verified against an official source'
        : 'User-added; not verified against an official source'),
      historical: discontinued,
      image: initialProduct?.image ?? null,
      imageStatus: initialProduct?.imageStatus ?? 'missing',
    };

    setSaving(true);
    try {
      await onSave(product);
      reset();
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this flavour.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <motion.button
            type="button"
            aria-label="Close add flavour dialog"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-flavour-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/10 p-5 sm:p-6 shadow-2xl"
            style={{ background: 'var(--bg-card)' }}
          >
            <button onClick={handleClose} aria-label="Close" className="absolute right-4 top-4 rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white">
              <X size={18} />
            </button>
            <h2 id="add-flavour-title" className="pr-10 text-lg font-black text-white">
              {mode === 'edit' ? 'EDIT SHARED CATALOGUE PRODUCT' : catalogueScope === 'shared' ? 'ADD SHARED CATALOGUE PRODUCT' : 'ADD A MISSING FLAVOUR'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-gray-400">
              {mode === 'edit'
                ? 'Edit this product for every user. Its stable product ID and existing collection records will be preserved.'
                : catalogueScope === 'shared'
                ? 'Add a flavour for every Monster Vault user. Changes are saved to the shared catalogue; details are not presented as officially verified.'
                : 'Add a can that isn’t listed. It will be saved to your personal catalogue, not presented as an officially verified release.'}
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3">
              <label className="block space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Product name *</span>
                <input required maxLength={100} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Monster Energy Mariposa" className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none placeholder:text-gray-600 focus:border-[#39FF14]/50" />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Flavour / description (optional)</span>
                <input maxLength={160} value={flavor} onChange={event => setFlavor(event.target.value)} placeholder="Leave blank if unknown" className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none placeholder:text-gray-600 focus:border-[#39FF14]/50" />
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Product family</span>
                  <input maxLength={80} value={family} onChange={event => setFamily(event.target.value)} placeholder="e.g. Juice Monster" className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none placeholder:text-gray-600 focus:border-[#39FF14]/50" />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Category</span>
                  <select value={category} onChange={event => setCategory(event.target.value as Category)} className="w-full rounded-xl border border-white/10 bg-[#15191e] px-3 py-2.5 text-sm text-white outline-none focus:border-[#39FF14]/50">
                    {categories.map(value => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Region(s)</span>
                  <input maxLength={120} value={region} onChange={event => setRegion(event.target.value)} placeholder="Comma-separated, e.g. Japan, UK" className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none placeholder:text-gray-600 focus:border-[#39FF14]/50" />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Release year</span>
                  <input type="number" min="1990" max={maxReleaseYear} value={year} onChange={event => setYear(event.target.value)} placeholder="Unknown" className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none placeholder:text-gray-600 focus:border-[#39FF14]/50" />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Aliases (optional)</span>
                <input maxLength={160} value={aliases} onChange={event => setAliases(event.target.value)} placeholder="Separate alternate names with commas" className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none placeholder:text-gray-600 focus:border-[#39FF14]/50" />
              </label>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <label className="flex items-center gap-2 text-xs text-gray-300">
                  <input type="checkbox" checked={discontinued} onChange={event => setDiscontinued(event.target.checked)} className="accent-[#39FF14]" />
                  Discontinued / historical
                </label>
                <label className="flex items-center gap-2 text-xs text-gray-300">
                  <input type="checkbox" checked={limitedEdition} onChange={event => setLimitedEdition(event.target.checked)} className="accent-[#39FF14]" />
                  Limited edition
                </label>
                <label className="flex items-center gap-2 text-xs text-gray-300">
                  Can colour
                  <input type="color" aria-label="Can placeholder colour" value={color} onChange={event => setColor(event.target.value)} className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent" />
                </label>
              </div>
              {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={handleClose} className="rounded-xl border border-white/10 px-4 py-2.5 text-xs font-bold text-gray-300 hover:bg-white/[0.05]">CANCEL</button>
                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#39FF14] px-4 py-2.5 text-xs font-black text-black hover:brightness-110 disabled:cursor-wait disabled:opacity-60">
                  <Plus size={14} /> {saving ? 'SAVING…' : mode === 'edit' ? 'SAVE FOR ALL USERS' : catalogueScope === 'shared' ? 'ADD FOR ALL USERS' : 'ADD TO MY CATALOGUE'}
                </button>
              </div>
            </form>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
