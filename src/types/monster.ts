export type Category = 
  | 'Original' 
  | 'Ultra' 
  | 'Juice' 
  | 'Java' 
  | 'Rehab' 
  | 'Reserve' 
  | 'Special / Limited Edition'
  | 'Nitro'
  | 'Import'
  | 'Mixxd'
  | 'Ripper'
  | 'Dragon Tea'
  | 'Hydro'
  | 'Muscle'
  | 'Maxx'
  | 'Super Cola'
  | 'M3'
  | 'Other';

export type CountryAvailability = 
  | 'India' 
  | 'International' 
  | 'Discontinued' 
  | 'Unknown';

export type SugarType = 
  | 'Sugar' 
  | 'Zero Sugar' 
  | 'Unknown';

export interface CanColorConfig {
  main: string;        // Main background hex/gradient (e.g. #000000 or #FFFFFF)
  accent: string;      // Trim/text accent color hex
  claw: string;        // Claw emblem color hex
  topCap?: string;     // Top metallic rim accent
  pattern?: 'smooth' | 'matte' | 'textured' | 'glossy' | 'camo';
}

export interface MonsterProduct {
  id: string;
  name: string;
  brand: string;
  category: Category;
  flavorProfile: string;
  description: string;
  countryAvailability: CountryAvailability;
  availabilityStatus: string;
  canColor: CanColorConfig;
  sugarType: SugarType;
  limitedEdition: boolean;
  discontinued: boolean;
  yearIntroduced: number | null;
  region: string;
  aliases: string[];
  image?: string | null;
  referenceUrl?: string;
  productFamily?: string;
  regions?: string[];
  releaseYear?: number | null;
  discontinuedYear?: number | null;
  editionName?: string | null;
  canDesign?: string | null;
  sourceUrls?: string[];
  verificationStatus?: string;
  historical?: boolean;
  imageStatus?: 'available' | 'missing';
  canEditions?: CanEdition[];
  sourceRecords?: MonsterCsvSourceRecord[];
}

export interface MonsterCsvSourceRecord {
  row: number;
  name: string;
  category: string;
  status: string;
  year: number | null;
  country: string;
  description: string;
  sourceFile: string;
}

export interface MonsterCatalogueRecord {
  id: string;
  productName: string;
  flavourName: string;
  category: string;
  subcategory: string;
  productFamily: string;
  region: string[];
  releaseYear: number | null;
  discontinuedYear: number | null;
  availabilityStatus: string;
  aliases: string[];
  editionName: string | null;
  limitedEdition: boolean;
  discontinued: boolean;
  canDesign: string | null;
  image: string | null;
  sourceUrls: string[];
  verificationStatus: string;
}

export interface CanEdition {
  name: string;
  year: number | null;
  region: string;
  image: string | null;
  sourceRow?: number;
  sourceCategory?: string;
}

export interface CanInstanceEntry {
  id: string;
  collectedDate: string;
  location: string;
  notes?: string;
  condition?: 'Mint' | 'Slight Scratch' | 'Opened' | 'Full Can';
}

export interface MergedProductCollectionRecord {
  sourceProductId: string;
  collectionDate: string;
  personalRating: number | null;
  personalNotes: string;
  personalImage: string | null;
}

export interface UserCollectionItem {
  productId: string;
  isCollected: boolean;
  quantity: number;
  collectionDate: string;
  personalRating: number | null;
  personalNotes: string;
  personalImage: string | null; // Data URL or object URL
  canEntries: CanInstanceEntry[];
  mergedProductRecords?: MergedProductCollectionRecord[];
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  iconName: string;
  category: 'collection' | 'category' | 'special';
  requiredCount: number;
  unlocked: boolean;
  unlockedAt?: string;
  progress: number;
}

export type SortOption = 
  | 'name-asc' 
  | 'name-desc' 
  | 'recent' 
  | 'status' 
  | 'category' 
  | 'rating';

export interface FilterState {
  category: string;
  availability: string;
  collectionStatus: string;
  sugarType: string;
  searchQuery: string;
  sortBy: SortOption;
}
