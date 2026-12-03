import type { Category, MonsterCsvSourceRecord, MonsterProduct } from '../types/monster';
import { autoMatchedProductImages } from './autoMatchedProductImages';
import { worldwideMonsterCsvRecords } from './worldwideMonsterCsvRecords';

const colors: Record<Category, { main: string; accent: string }> = {
  Original: { main: '#111111', accent: '#39FF14' },
  Ultra: { main: '#252525', accent: '#D8D8D8' },
  Juice: { main: '#A63D1B', accent: '#F2A13A' },
  Java: { main: '#3B2A20', accent: '#C79A61' },
  Rehab: { main: '#2D5637', accent: '#9CCB78' },
  Reserve: { main: '#4C2546', accent: '#D7A6CF' },
  'Special / Limited Edition': { main: '#252525', accent: '#D8B74A' },
  Nitro: { main: '#242424', accent: '#B9D0D6' },
  Import: { main: '#151515', accent: '#39FF14' },
  Mixxd: { main: '#542344', accent: '#E14A91' },
  Ripper: { main: '#D2B51C', accent: '#F3EB74' },
  'Dragon Tea': { main: '#263B32', accent: '#83B29A' },
  Hydro: { main: '#12658B', accent: '#67D6EA' },
  Muscle: { main: '#323232', accent: '#D4B943' },
  Maxx: { main: '#292929', accent: '#E34B49' },
  'Super Cola': { main: '#5D251F', accent: '#D49A57' },
  M3: { main: '#242424', accent: '#B9D531' },
  Other: { main: '#333333', accent: '#AFAFAF' },
};

const flavorTerms = [
  'passion fruit', 'watermelon', 'strawberry', 'blue raspberry', 'raspberry', 'peachy',
  'black cherry', 'cherry', 'pineapple', 'grapefruit', 'lemonade', 'lemon',
  'lime', 'orange', 'peach', 'nectarine', 'mango', 'apple', 'grape', 'berry',
  'tropical', 'coconut', 'vanilla', 'caramel', 'mocha', 'chocolate', 'coffee',
  'cola', 'tea', 'citrus', 'fruit punch',
];

function classify(name: string, sourceCategory: string): Category {
  const value = `${name} ${sourceCategory}`.toLowerCase();
  if (sourceCategory.includes('Mutant') || sourceCategory.includes('Hard / Alcoholic')) return 'Other';
  if (value.includes('ultra')) return 'Ultra';
  if (value.includes('java') || value.includes('coffee') || value.includes('espresso') || value.includes('x-presso')) return 'Java';
  if (value.includes('dragon tea')) return 'Dragon Tea';
  if (value.includes('rehab') || value.includes('tea')) return 'Rehab';
  if (value.includes('reserve')) return 'Reserve';
  if (value.includes('nitro') || value.includes('nitrous')) return 'Nitro';
  if (value.includes('hydro') || value.includes('super fuel')) return 'Hydro';
  if (value.includes('tropical thunder')) return 'Hydro';
  if (value.includes('muscle')) return 'Muscle';
  if (value.includes('maxx') || value.includes('m-100')) return 'Maxx';
  if (value.includes('super cola')) return 'Super Cola';
  if (/\bm3\b/.test(value)) return 'M3';
  if (value.includes('mixxd')) return 'Mixxd';
  if (value.includes('ripper')) return 'Ripper';
  if (value.includes('import')) return 'Import';
  if (/juice|punch|khaos|khaotic|mango loco|pipeline|monarch|papillon|ripper/.test(value)) return 'Juice';
  if (sourceCategory.includes('Promotional') || sourceCategory.includes('Sport / Athlete')) return 'Special / Limited Edition';
  return 'Original';
}

function normalizedName(value: string): string {
  const suffix = value.match(/\s*\(([^()]*)\)\s*$/);
  const formulaOrRecipeChange = /\b(?:formula|reformulat(?:ed|ion)?|low[\s-]*sugar|zero[\s-]*sugar|non[\s-]*carbonated|sugar[\s-]*free)\b/i;
  const canOrArtworkDescriptor = /\b(?:edition|can|bottle|packaging)\b/i;
  const withoutCanDescriptor = suffix
    && canOrArtworkDescriptor.test(suffix[1])
    && !formulaOrRecipeChange.test(suffix[1])
    ? value.slice(0, suffix.index)
    : value.replace(/\s+(?:Japan|South Korea|Korea|China|India|UK|United Kingdom|Europe|US|USA|Australia|Canada)\s+(?:limited\s+)?edition\b\s*$/i, '');

  return withoutCanDescriptor
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(?:19|20)\d{2}\b/g, ' ')
    .replace(/^(?:juice\s+monster|monster\s+energy|monster|juice)\b/, ' ')
    .replace(/[^a-z0-9]/g, '');
}

function hasCanEditionDescriptor(name: string): boolean {
  const suffix = name.match(/\s*\(([^()]*)\)\s*$/);
  return Boolean(
    suffix
    && /\b(?:edition|can|bottle|packaging)\b/i.test(suffix[1])
    && !/\b(?:formula|reformulat(?:ed|ion)?|low[\s-]*sugar|zero[\s-]*sugar|non[\s-]*carbonated|sugar[\s-]*free)\b/i.test(suffix[1]),
  );
}

function regionsFromCountry(country: string): string[] {
  const aliases: Record<string, string> = {
    US: 'United States',
    UK: 'United Kingdom',
    EU: 'Europe',
    NZ: 'New Zealand',
    Worldwide: 'Worldwide',
    'Latin America': 'Latin America',
  };
  return country.split(',').map(part => {
    const trimmed = part.trim();
    return aliases[trimmed] ?? trimmed;
  });
}

function describe(name: string): string {
  const lowerName = name.toLowerCase();
  const foundTerms = flavorTerms.filter(term => new RegExp(`\\b${term}\\b`).test(lowerName));
  const matches = foundTerms.filter(term => !foundTerms.some(other => other !== term && other.includes(term)));
  if (matches.length > 0) {
    return `Monster Energy flavour named for ${matches.join(' and ')}. The supplied CSV does not include further tasting notes.`;
  }
  if (lowerName.includes('original')) {
    return 'Classic original Monster Energy blend. The supplied CSV does not include further tasting notes.';
  }
  return `Monster Energy release listed as ${name}; the supplied CSV does not include specific tasting notes.`;
}

function sourceRecord(record: typeof worldwideMonsterCsvRecords[number]): MonsterCsvSourceRecord {
  const year = Number.parseInt(record.Year_Released, 10);
  return {
    row: Number.parseInt(record.Number, 10),
    name: record.Name,
    category: record.Category,
    status: record.Status,
    year: Number.isNaN(year) ? null : year,
    country: record.Country,
    description: describe(record.Name),
    sourceFile: 'monster_energy_flavors_worldwide.csv',
  };
}

const sourceProductTargetsByRow: Record<number, string> = {
  1: 'monster-original-green',
  65: 'monster-lewis-hamilton-44',
  67: 'monster-valentino-rossi-vr46',
  69: 'monster-gronk',
  302: 'monster-csv-135',
  303: 'monster-csv-136',
};

const canEditionTargetsByRow: Record<number, string> = {
  70: 'monster-zero-sugar-original',
  242: 'monster-bfc',
  243: 'monster-heavy-metal',
  244: 'monster-original-green',
  245: 'monster-original-green',
  246: 'monster-lo-carb',
  247: 'monster-ultra-zero',
  248: 'monster-mango-loco',
  249: 'monster-original-green',
  250: 'monster-original-green',
  251: 'monster-lo-carb',
  252: 'monster-absolutely-zero',
  253: 'monster-original-green',
  254: 'monster-original-green',
  255: 'monster-original-green',
  260: 'monster-ubermonster',
  261: 'monster-ubermonster',
  280: 'monster-original-green',
  281: 'monster-zero-sugar-original',
  282: 'monster-original-green',
  283: 'monster-ultra-zero',
  284: 'monster-original-green',
  285: 'monster-lo-carb',
  286: 'monster-original-green',
  287: 'monster-original-green',
  288: 'monster-original-green',
  289: 'monster-original-green',
  290: 'monster-original-green',
  291: 'monster-original-green',
  292: 'monster-original-green',
  293: 'monster-original-green',
  294: 'monster-juice-mad-dog',
  295: 'monster-juice-ballers-blend',
};

function createProduct(record: typeof worldwideMonsterCsvRecords[number]): MonsterProduct {
  const source = sourceRecord(record);
  const imageAssignment = autoMatchedProductImages[`monster-csv-${source.row}`];
  const category = classify(record.Name, record.Category);
  const productColor = colors[category];
  const discontinued = /discontinued/i.test(record.Status);
  const fullyDiscontinued = /^discontinued/i.test(record.Status);
  const limitedEdition = /limited|promotional|sport \/ athlete/i.test(`${record.Status} ${record.Category}`);
  const regions = regionsFromCountry(record.Country);

  return {
    id: `monster-csv-${source.row}`,
    name: record.Name,
    brand: 'Monster Energy',
    category,
    flavorProfile: source.description,
    description: source.description,
    countryAvailability: fullyDiscontinued ? 'Discontinued' : 'International',
    availabilityStatus: `CSV reports: ${record.Status}`,
    canColor: { ...productColor, claw: productColor.accent, pattern: 'glossy' },
    sugarType: 'Unknown',
    limitedEdition,
    discontinued,
    yearIntroduced: source.year,
    region: record.Country,
    aliases: [],
    productFamily: record.Category,
    regions,
    releaseYear: source.year,
    discontinuedYear: null,
    sourceUrls: [],
    verificationStatus: 'Unverified: imported from the provided CSV; claims not independently corroborated',
    historical: fullyDiscontinued || (source.year !== null && source.year < 2010),
    image: imageAssignment?.primary ?? null,
    imageStatus: imageAssignment ? 'available' : 'missing',
    sourceRecords: [source],
  };
}

function canEditionFromSource(source: MonsterCsvSourceRecord): NonNullable<MonsterProduct['canEditions']>[number] {
  return {
    name: source.name,
    year: source.year,
    region: source.country,
    image: autoMatchedProductImages[`monster-csv-${source.row}`]?.primary ?? null,
    sourceRow: source.row,
    sourceCategory: source.category,
  };
}

export function mergeWorldwideCsvProducts(products: MonsterProduct[]): MonsterProduct[] {
  const byName = new Map<string, number>();
  const byId = new Map<string, number>();
  const additions: MonsterProduct[] = [];
  const productAtIndex = (index: number) => index < products.length
    ? products[index]
    : additions[index - products.length];
  const indexName = (label: string, index: number) => {
    const key = normalizedName(label);
    if (key.length < 2) return;
    const currentIndex = byName.get(key);
    if (
      currentIndex === undefined ||
      (!productAtIndex(currentIndex)?.image && productAtIndex(index)?.image)
    ) {
      byName.set(key, index);
    }
  };

  products.forEach((product, index) => {
    byId.set(product.id, index);
    for (const label of [product.name, ...product.aliases]) indexName(label, index);
  });

  const mergedProducts = products.map(product => ({ ...product }));

  for (const record of worldwideMonsterCsvRecords) {
    const source = sourceRecord(record);
    const targetId = sourceProductTargetsByRow[source.row] ?? canEditionTargetsByRow[source.row];
    const matchIndex = targetId
      ? byId.get(targetId)
      : byName.get(normalizedName(record.Name));
    if (matchIndex === undefined) {
      const product = createProduct(record);
      const index = products.length + additions.length;
      additions.push(product);
      byId.set(product.id, index);
      indexName(record.Name, index);
      continue;
    }
    let existing = matchIndex < products.length
      ? mergedProducts[matchIndex]
      : additions[matchIndex - products.length];
    if (!existing) {
      additions.push(createProduct(record));
      continue;
    }

    const imageAssignment = autoMatchedProductImages[`monster-csv-${source.row}`];
    if (!existing.image && imageAssignment) {
      if (matchIndex >= products.length) {
        const previous = existing;
        const promoted = createProduct(record);
        promoted.sourceRecords = [...(previous.sourceRecords ?? []), source];
        promoted.aliases = [...new Set([...(previous.aliases ?? []), previous.name])];
        promoted.regions = [...new Set([...(previous.regions ?? []), ...regionsFromCountry(record.Country)])];
        promoted.canEditions = [
          ...(previous.canEditions ?? []),
          ...(previous.sourceRecords ?? [])
            .filter(previousSource => hasCanEditionDescriptor(previousSource.name))
            .map(canEditionFromSource),
        ];
        additions[matchIndex - products.length] = promoted;
        byId.delete(previous.id);
        byId.set(promoted.id, matchIndex);
        indexName(previous.name, matchIndex);
        existing = promoted;
      } else {
        existing.image = imageAssignment.primary;
        existing.imageStatus = 'available';
      }
    }

    if (!existing.sourceRecords?.some(existingSource => existingSource.row === source.row)) {
      existing.sourceRecords = [...(existing.sourceRecords ?? []), source];
    }
    if (!existing.aliases.some(alias => alias.trim().toLowerCase() === record.Name.trim().toLowerCase())) {
      existing.aliases = [...existing.aliases, record.Name];
    }
    existing.regions = [...new Set([...(existing.regions ?? []), ...regionsFromCountry(record.Country)])];
    existing.verificationStatus = 'Existing catalogue record with an unverified claim from the provided CSV';
    if (canEditionTargetsByRow[source.row] || hasCanEditionDescriptor(record.Name)) {
      existing.canEditions = [
        ...(existing.canEditions ?? []),
        canEditionFromSource(source),
      ];
    }
  }

  return [...mergedProducts, ...additions];
}
