import type { Category, MonsterProduct } from '../types/monster';

type CatalogueCandidate = {
  id: string;
  name: string;
  family: string;
  category: Category;
  flavor: string;
  regions: string[];
  year: number | null;
  discontinued?: boolean;
  limited?: boolean;
  historical?: boolean;
  aliases?: string[];
  color: string;
  accent: string;
};

const sourceUrls = [
  'https://www.monsterenergy.com/en-us/products/',
  'https://www.monsterenergy.com/en-gb/products/',
  'https://www.monsterenergy.com/en-in/products/',
  'https://en.wikipedia.org/wiki/Monster_Energy',
  'https://www.sec.gov/edgar/browse/?CIK=865752&owner=exclude',
];

const candidates: CatalogueCandidate[] = [
  { id: 'monster-zero-sugar-original', name: 'Monster Energy Zero Sugar', family: 'Monster Energy Original', category: 'Original', flavor: 'Original Monster flavour, zero sugar', regions: ['United States', 'Canada'], year: 2023, aliases: ['Monster Zero Sugar', 'Green Zero Sugar'], color: '#151515', accent: '#39FF14' },
  { id: 'monster-m3-super-concentrate', name: 'Monster M3 Super Concentrate', family: 'Monster M3', category: 'M3', flavor: 'Concentrated original energy blend', regions: ['Japan'], year: 2014, discontinued: true, historical: true, aliases: ['M3', 'M3 Energy'], color: '#111111', accent: '#B9D531' },
  { id: 'monster-export', name: 'Monster Export', family: 'Monster Energy', category: 'Import', flavor: 'Original Monster Energy blend', regions: ['United States'], year: 2014, discontinued: true, historical: true, aliases: ['Export'], color: '#111111', accent: '#39FF14' },
  { id: 'monster-bfc', name: 'Monster BFC', family: 'Monster Energy Special', category: 'Special / Limited Edition', flavor: 'Original Monster Energy blend', regions: ['United States'], year: 2005, discontinued: true, limited: true, historical: true, aliases: ['Big F***ing Can', 'BFC Monster'], color: '#111111', accent: '#39FF14' },
  { id: 'monster-ubermonster', name: 'Monster Ubermonster', family: 'Monster Energy', category: 'Original', flavor: 'Original Monster Energy blend', regions: ['United States'], year: 2008, discontinued: true, historical: true, aliases: ['Uber Monster'], color: '#111111', accent: '#39FF14' },
  { id: 'monster-heavy-metal', name: 'Monster Heavy Metal', family: 'Monster Energy', category: 'Original', flavor: 'Original Monster Energy blend', regions: ['United States'], year: 2006, discontinued: true, historical: true, aliases: ['Heavy Metal Monster'], color: '#111111', accent: '#B0B0B0' },
  { id: 'monster-nitrous-killer-b', name: 'Monster Nitrous Killer-B', family: 'Monster Nitrous', category: 'Nitro', flavor: 'Berry energy blend', regions: ['United States'], year: 2009, discontinued: true, historical: true, aliases: ['Killer B', 'Killer-B'], color: '#202020', accent: '#D11C2C' },
  { id: 'monster-nitrous-super-dry', name: 'Monster Nitrous Super Dry', family: 'Monster Nitrous', category: 'Nitro', flavor: 'Dry, crisp original energy blend', regions: ['United States'], year: 2009, discontinued: true, historical: true, aliases: ['Super Dry Nitrous'], color: '#202020', accent: '#C6D6D8' },
  { id: 'monster-nitrous-anti-gravity', name: 'Monster Nitrous Anti-Gravity', family: 'Monster Nitrous', category: 'Nitro', flavor: 'Citrus energy blend', regions: ['United States'], year: 2009, discontinued: true, historical: true, aliases: ['Anti Gravity'], color: '#202020', accent: '#E4D928' },
  { id: 'monster-nitrous-black-ice', name: 'Monster Nitrous Black Ice', family: 'Monster Nitrous', category: 'Nitro', flavor: 'Berry energy blend', regions: ['United States'], year: 2009, discontinued: true, historical: true, aliases: ['Black Ice Nitrous'], color: '#171717', accent: '#55A9D6' },
  { id: 'monster-nitro-super-dry', name: 'Monster Nitro Super Dry', family: 'Monster Nitro', category: 'Nitro', flavor: 'Crisp citrus energy blend', regions: ['United States', 'Canada'], year: 2021, aliases: ['Nitro Super Dry'], color: '#141414', accent: '#E3E3E3' },
  { id: 'monster-nitro-cosmic-peach', name: 'Monster Nitro Cosmic Peach', family: 'Monster Nitro', category: 'Nitro', flavor: 'Peach', regions: ['United States', 'Canada'], year: 2022, aliases: ['Cosmic Peach Nitro'], color: '#E8A984', accent: '#F3D0B8' },
  { id: 'monster-ultra-citron', name: 'Monster Ultra Citron', family: 'Monster Ultra', category: 'Ultra', flavor: 'Citrus, lemon', regions: ['United States', 'Europe'], year: 2015, discontinued: true, historical: true, aliases: ['Ultra Lemon', 'Citron'], color: '#D9D625', accent: '#F4F1A2' },
  { id: 'monster-ultra-vice-guava', name: 'Monster Ultra Vice Guava', family: 'Monster Ultra', category: 'Ultra', flavor: 'Guava', regions: ['United States'], year: 2024, aliases: ['Vice Guava'], color: '#2EA680', accent: '#A8E5CD' },
  { id: 'monster-ultra-blue-hawaiian', name: 'Monster Ultra Blue Hawaiian', family: 'Monster Ultra', category: 'Ultra', flavor: 'Tropical fruit, coconut', regions: ['United States'], year: 2025, aliases: ['Ultra Blue Hawaiian'], color: '#23A8D4', accent: '#C7F3F3' },
  { id: 'monster-ultra-wild-passion', name: 'Monster Ultra Wild Passion', family: 'Monster Ultra', category: 'Ultra', flavor: 'Passion fruit', regions: ['United States'], year: 2024, aliases: ['Ultra Wild Passion'], color: '#A82C8D', accent: '#F3A8CF' },
  { id: 'monster-ultra-red-white-blue-ripper', name: 'Monster Ultra Red, White & Blue Razz', family: 'Monster Ultra', category: 'Ultra', flavor: 'Raspberry, cherry and citrus', regions: ['United States'], year: 2025, limited: true, aliases: ['Ultra Red White and Blue Razz'], color: '#3559AA', accent: '#E8D9FA' },
  { id: 'monster-ultra-punk-punch', name: 'Monster Ultra Punk Punch', family: 'Monster Ultra', category: 'Ultra', flavor: 'Mixed fruit', regions: ['Japan'], year: 2025, limited: true, aliases: ['Punk Punch'], color: '#A83072', accent: '#F2A5D1' },
  { id: 'monster-juice-papillon-monarch', name: 'Juice Monster Papillon / Monarch', family: 'Juice Monster', category: 'Juice', flavor: 'Peach and nectarine', regions: ['United States', 'United Kingdom', 'Europe'], year: 2019, aliases: ['Papillon', 'Monarch'], color: '#E8B79C', accent: '#E8D4C0' },
  { id: 'monster-juice-khaos', name: 'Juice Monster Khaos', family: 'Juice Monster', category: 'Juice', flavor: 'Orange and tropical fruit juice', regions: ['United States', 'Japan'], year: 2005, discontinued: true, historical: true, aliases: ['Khaos', 'Monster Khaos'], color: '#F07A26', accent: '#F8C249' },
  { id: 'monster-juice-m80', name: 'Juice Monster M-80', family: 'Juice Monster', category: 'Juice', flavor: 'Mango and tropical fruit', regions: ['United States'], year: 2014, discontinued: true, historical: true, aliases: ['M80', 'M-80'], color: '#DAB52C', accent: '#F4E36D' },
  { id: 'monster-juice-mixxd-punch', name: 'Juice Monster Mixxd Punch', family: 'Monster Mixxd', category: 'Mixxd', flavor: 'Fruit punch', regions: ['United Kingdom', 'Europe'], year: 2009, discontinued: true, historical: true, aliases: ['Mixxd', 'Mixxd Punch'], color: '#871D5A', accent: '#E14A91' },
  { id: 'monster-juice-ripper', name: 'Juice Monster Ripper', family: 'Monster Ripper', category: 'Ripper', flavor: 'Tropical fruit and passion fruit', regions: ['United Kingdom', 'Europe', 'New Zealand'], year: 2008, discontinued: true, historical: true, aliases: ['Ripper', 'Monster Ripper'], color: '#E2C52B', accent: '#F3EB74' },
  { id: 'monster-juice-mad-dog', name: 'Juice Monster Mad Dog', family: 'Juice Monster', category: 'Juice', flavor: 'Fruit punch', regions: ['United States'], year: 2013, discontinued: true, historical: true, limited: true, aliases: ['Mad Dog'], color: '#801A28', accent: '#DA353D' },
  { id: 'monster-juice-ballers-blend', name: 'Juice Monster Ballers Blend', family: 'Juice Monster', category: 'Juice', flavor: 'Fruit juice blend', regions: ['United States'], year: 2013, discontinued: true, historical: true, limited: true, aliases: ['Ballers Blend'], color: '#4C842E', accent: '#B5D748' },
  { id: 'monster-juice-viking-berry', name: 'Juice Monster Viking Berry', family: 'Juice Monster', category: 'Juice', flavor: 'Mixed berries', regions: ['United States'], year: 2024, aliases: ['Viking Berry'], color: '#4E245D', accent: '#CA6CA4' },
  { id: 'monster-juice-bad-apple', name: 'Juice Monster Bad Apple', family: 'Juice Monster', category: 'Juice', flavor: 'Apple', regions: ['United Kingdom', 'Europe'], year: 2024, aliases: ['Bad Apple'], color: '#BB2529', accent: '#8FC44B' },
  { id: 'monster-juice-reserve-orange-dreamsicle', name: 'Monster Reserve Orange Dreamsicle', family: 'Monster Reserve', category: 'Reserve', flavor: 'Orange and vanilla cream', regions: ['United States'], year: 2022, aliases: ['Reserve Orange Dreamsicle'], color: '#D77D29', accent: '#F3D4A5' },
  { id: 'monster-juice-reserve-kiwi-strawberry', name: 'Monster Reserve Kiwi Strawberry', family: 'Monster Reserve', category: 'Reserve', flavor: 'Kiwi and strawberry', regions: ['United States'], year: 2023, aliases: ['Reserve Kiwi Strawberry'], color: '#A5364B', accent: '#8ECA67' },
  { id: 'monster-juice-reserve-peaches-creme', name: 'Monster Reserve Peaches n Creme', family: 'Monster Reserve', category: 'Reserve', flavor: 'Peach and cream', regions: ['United States'], year: 2024, aliases: ['Reserve Peaches and Cream'], color: '#E3A46F', accent: '#F4DBB9' },
  { id: 'monster-java-irish-blend', name: 'Java Monster Irish Blend', family: 'Java Monster', category: 'Java', flavor: 'Irish cream coffee', regions: ['United States', 'Canada'], year: 2007, discontinued: true, historical: true, aliases: ['Irish Blend'], color: '#574431', accent: '#C4A87C' },
  { id: 'monster-java-kona-blend', name: 'Java Monster Kona Blend', family: 'Java Monster', category: 'Java', flavor: 'Kona coffee and cream', regions: ['United States'], year: 2007, discontinued: true, historical: true, aliases: ['Kona Blend'], color: '#4B3525', accent: '#B8915D' },
  { id: 'monster-java-toffee', name: 'Java Monster Toffee', family: 'Java Monster', category: 'Java', flavor: 'Toffee coffee', regions: ['United States'], year: 2008, discontinued: true, historical: true, aliases: ['Toffee'], color: '#754C24', accent: '#D9AF70' },
  { id: 'monster-java-salted-caramel', name: 'Java Monster Salted Caramel', family: 'Java Monster', category: 'Java', flavor: 'Salted caramel coffee', regions: ['United States'], year: 2015, discontinued: true, historical: true, aliases: ['Salted Caramel'], color: '#805628', accent: '#E4C087' },
  { id: 'monster-java-farmers-oats', name: 'Java Monster Farmer Oats', family: 'Java Monster', category: 'Java', flavor: 'Coffee, oats and cream', regions: ['United States'], year: 2017, discontinued: true, historical: true, aliases: ['Farmer Oats', 'Farmer Oats'], color: '#B3975D', accent: '#E4D5A6' },
  { id: 'monster-java-cold-brew-sweet-black', name: 'Java Monster Cold Brew Sweet Black', family: 'Java Monster', category: 'Java', flavor: 'Sweet black cold brew coffee', regions: ['United States'], year: 2019, discontinued: true, historical: true, aliases: ['Cold Brew Sweet Black'], color: '#251D19', accent: '#A77B5A' },
  { id: 'monster-java-cold-brew-latte', name: 'Java Monster Cold Brew Latte', family: 'Java Monster', category: 'Java', flavor: 'Cold brew coffee and milk', regions: ['United States'], year: 2019, discontinued: true, historical: true, aliases: ['Cold Brew Latte'], color: '#60462D', accent: '#CDB58B' },
  { id: 'monster-java-triple-shot-mocha', name: 'Java Monster Triple Shot Mocha', family: 'Java Monster', category: 'Java', flavor: 'Mocha coffee', regions: ['United States'], year: 2020, aliases: ['Triple Shot Mocha'], color: '#4D2B20', accent: '#B57C58' },
  { id: 'monster-java-triple-shot-french-vanilla', name: 'Java Monster Triple Shot French Vanilla', family: 'Java Monster', category: 'Java', flavor: 'French vanilla coffee', regions: ['United States'], year: 2020, aliases: ['Triple Shot French Vanilla'], color: '#BFA36B', accent: '#EFE0B6' },
  { id: 'monster-java-espresso-monster', name: 'Espresso Monster', family: 'Java Monster', category: 'Java', flavor: 'Espresso coffee', regions: ['Japan'], year: 2013, discontinued: true, historical: true, aliases: ['Monster Espresso'], color: '#38261D', accent: '#B78B60' },
  { id: 'monster-java-chai-hai', name: 'Java Monster Chai Hai', family: 'Java Monster', category: 'Java', flavor: 'Chai tea and coffee', regions: ['United States'], year: 2008, discontinued: true, historical: true, aliases: ['Chai Hai'], color: '#A77B43', accent: '#E0C18C' },
  { id: 'monster-rehab-rojo-tea', name: 'Monster Rehab Rojo Tea', family: 'Monster Rehab', category: 'Rehab', flavor: 'Red tea and lemonade', regions: ['United States'], year: 2012, discontinued: true, historical: true, aliases: ['Rojo Tea'], color: '#9B2B32', accent: '#D89155' },
  { id: 'monster-rehab-green-tea', name: 'Monster Rehab Green Tea', family: 'Monster Rehab', category: 'Rehab', flavor: 'Green tea and citrus', regions: ['United States'], year: 2012, discontinued: true, historical: true, aliases: ['Green Tea Rehab'], color: '#4A742F', accent: '#BDD768' },
  { id: 'monster-rehab-orangeade', name: 'Monster Rehab Orangeade', family: 'Monster Rehab', category: 'Rehab', flavor: 'Orangeade', regions: ['United States'], year: 2013, discontinued: true, historical: true, aliases: ['Orangeade Rehab'], color: '#D87D25', accent: '#F6C159' },
  { id: 'monster-rehab-raspberry-tea', name: 'Monster Rehab Raspberry Tea', family: 'Monster Rehab', category: 'Rehab', flavor: 'Raspberry iced tea', regions: ['United States'], year: 2014, discontinued: true, historical: true, aliases: ['Raspberry Tea Rehab'], color: '#822A51', accent: '#D380A1' },
  { id: 'monster-rehab-watermelon', name: 'Monster Rehab Watermelon', family: 'Monster Rehab', category: 'Rehab', flavor: 'Watermelon', regions: ['United States'], year: 2017, discontinued: true, historical: true, aliases: ['Watermelon Rehab'], color: '#BF334A', accent: '#6E9C45' },
  { id: 'monster-rehab-white-dragon-tea', name: 'Monster Rehab White Dragon Tea', family: 'Monster Rehab', category: 'Dragon Tea', flavor: 'White tea and dragon fruit', regions: ['United States'], year: 2020, aliases: ['Rehab Dragon Tea'], color: '#E4D4C9', accent: '#BD6D86' },
  { id: 'monster-rehab-protean', name: 'Monster Rehab Protean', family: 'Monster Rehab', category: 'Rehab', flavor: 'Tea and energy blend', regions: ['United States'], year: 2013, discontinued: true, historical: true, aliases: ['Protean'], color: '#C6A647', accent: '#E8DBA2' },
  { id: 'monster-dragon-tea-green', name: 'Monster Dragon Tea Green Tea', family: 'Monster Dragon Tea', category: 'Dragon Tea', flavor: 'Green tea', regions: ['United States'], year: 2022, aliases: ['Dragon Tea Green'], color: '#47743D', accent: '#B9D58B' },
  { id: 'monster-dragon-tea-white', name: 'Monster Dragon Tea White Tea', family: 'Monster Dragon Tea', category: 'Dragon Tea', flavor: 'White tea', regions: ['United States'], year: 2022, aliases: ['Dragon Tea White'], color: '#E5D8C6', accent: '#B2946E' },
  { id: 'monster-hydro-tropical-thunder', name: 'Monster Hydro Tropical Thunder', family: 'Monster Hydro', category: 'Hydro', flavor: 'Tropical fruit', regions: ['United States'], year: 2017, discontinued: true, historical: true, aliases: ['Hydro Tropical Thunder'], color: '#167E8A', accent: '#64D5D5' },
  { id: 'monster-hydro-purple-passion', name: 'Monster Hydro Purple Passion', family: 'Monster Hydro', category: 'Hydro', flavor: 'Grape and berry', regions: ['United States'], year: 2017, discontinued: true, historical: true, aliases: ['Hydro Purple Passion'], color: '#65428A', accent: '#C39BE3' },
  { id: 'monster-hydro-blue-ice', name: 'Monster Hydro Blue Ice', family: 'Monster Hydro', category: 'Hydro', flavor: 'Blue raspberry', regions: ['United States'], year: 2017, discontinued: true, historical: true, aliases: ['Hydro Blue Ice'], color: '#2167A8', accent: '#83D4F5' },
  { id: 'monster-hydro-mean-green', name: 'Monster Hydro Mean Green', family: 'Monster Hydro', category: 'Hydro', flavor: 'Citrus', regions: ['United States'], year: 2017, discontinued: true, historical: true, aliases: ['Hydro Mean Green'], color: '#54852E', accent: '#B7DC52' },
  { id: 'monster-hydro-super-sport-blue-streak', name: 'Monster Hydro Super Sport Blue Streak', family: 'Monster Hydro', category: 'Hydro', flavor: 'Blue raspberry', regions: ['United States'], year: 2019, discontinued: true, historical: true, aliases: ['Blue Streak'], color: '#255AA2', accent: '#75C7EF' },
  { id: 'monster-hydro-super-sport-red-dawg', name: 'Monster Hydro Super Sport Red Dawg', family: 'Monster Hydro', category: 'Hydro', flavor: 'Fruit punch', regions: ['United States'], year: 2019, discontinued: true, historical: true, aliases: ['Red Dawg'], color: '#9F2431', accent: '#E87478' },
  { id: 'monster-muscle-vanilla', name: 'Muscle Monster Vanilla Protein Shake', family: 'Monster Muscle', category: 'Muscle', flavor: 'Vanilla protein shake', regions: ['United States'], year: 2013, discontinued: true, historical: true, aliases: ['Muscle Monster Vanilla'], color: '#D5C9A4', accent: '#F1E9D1' },
  { id: 'monster-muscle-chocolate', name: 'Muscle Monster Chocolate Protein Shake', family: 'Monster Muscle', category: 'Muscle', flavor: 'Chocolate protein shake', regions: ['United States'], year: 2013, discontinued: true, historical: true, aliases: ['Muscle Monster Chocolate'], color: '#4A3025', accent: '#A8785B' },
  { id: 'monster-muscle-strawberry', name: 'Muscle Monster Strawberry Protein Shake', family: 'Monster Muscle', category: 'Muscle', flavor: 'Strawberry protein shake', regions: ['United States'], year: 2013, discontinued: true, historical: true, aliases: ['Muscle Monster Strawberry'], color: '#B74E68', accent: '#F0B2C0' },
  { id: 'monster-muscle-banana-cream', name: 'Muscle Monster Banana Cream Protein Shake', family: 'Monster Muscle', category: 'Muscle', flavor: 'Banana cream protein shake', regions: ['United States'], year: 2014, discontinued: true, historical: true, aliases: ['Banana Cream'], color: '#D9B83E', accent: '#F2E083' },
  { id: 'monster-maxx-eclipse', name: 'Monster Maxx Eclipse', family: 'Monster Maxx', category: 'Maxx', flavor: 'Citrus energy blend', regions: ['United States', 'Canada'], year: 2017, discontinued: true, historical: true, aliases: ['Maxx Eclipse'], color: '#171717', accent: '#A32EA6' },
  { id: 'monster-maxx-solaris', name: 'Monster Maxx Solaris', family: 'Monster Maxx', category: 'Maxx', flavor: 'Citrus energy blend', regions: ['United States', 'Canada'], year: 2017, discontinued: true, historical: true, aliases: ['Maxx Solaris'], color: '#171717', accent: '#E6B942' },
  { id: 'monster-maxx-super-dry', name: 'Monster Maxx Super Dry', family: 'Monster Maxx', category: 'Maxx', flavor: 'Dry citrus energy blend', regions: ['United States', 'Canada'], year: 2017, discontinued: true, historical: true, aliases: ['Maxx Super Dry'], color: '#171717', accent: '#9CC8D2' },
  { id: 'monster-super-cola-japan', name: 'Monster Super Cola', family: 'Monster Super Cola', category: 'Super Cola', flavor: 'Cola', regions: ['Japan'], year: 2018, discontinued: true, historical: true, aliases: ['Super Cola'], color: '#9A151D', accent: '#D79D41' },
  { id: 'monster-energy-unleaded', name: 'Monster Energy Unleaded', family: 'Monster Energy', category: 'Original', flavor: 'Non-caffeinated original-style energy drink', regions: ['United States'], year: 2014, discontinued: true, historical: true, aliases: ['Unleaded Monster'], color: '#161616', accent: '#39FF14' },
  { id: 'monster-energy-extra-strength', name: 'Monster Energy Extra Strength', family: 'Monster Energy', category: 'Original', flavor: 'Extra-strength original energy blend', regions: ['United States'], year: 2005, discontinued: true, historical: true, aliases: ['Extra Strength Monster'], color: '#111111', accent: '#39FF14' },
  { id: 'monster-mutant-super-soda', name: 'Mutant Super Soda', family: 'Mutant', category: 'Other', flavor: 'Citrus soda', regions: ['United States'], year: 2017, discontinued: true, historical: true, aliases: ['Monster Mutant'], color: '#1C6F31', accent: '#C1E54D' },
  { id: 'monster-lewis-hamilton-zero-sugar', name: 'Monster Energy Lewis Hamilton Zero Sugar', family: 'Monster Energy Special', category: 'Special / Limited Edition', flavor: 'Zero-sugar energy blend', regions: ['United Kingdom', 'Europe'], year: 2023, limited: true, aliases: ['Lewis Hamilton Zero Sugar', 'LH44 Zero Sugar'], color: '#181818', accent: '#D2A747' },
];

const familyColors: Record<string, string> = {
  Original: '#101010',
  Ultra: '#D8D8D8',
  Juice: '#C94B31',
  Java: '#62452F',
  Rehab: '#BBA24B',
  Reserve: '#285938',
  Nitro: '#303030',
  Import: '#101010',
  Mixxd: '#732451',
  Ripper: '#D5B62C',
  'Dragon Tea': '#537542',
  Hydro: '#247B91',
  Muscle: '#785C40',
  Maxx: '#252525',
  'Super Cola': '#932529',
  M3: '#202020',
  Other: '#344E32',
  'Special / Limited Edition': '#292929',
};

export const expandedMonsterProducts: MonsterProduct[] = candidates.map(candidate => {
  const familyColor = familyColors[candidate.category] ?? '#171717';
  return {
    id: candidate.id,
    name: candidate.name,
    brand: 'Monster Energy',
    category: candidate.category,
    flavorProfile: candidate.flavor,
    description: `${candidate.name} is recorded as a ${candidate.family} catalogue candidate. Can imagery is a custom colour-coded placeholder until product photography is verified.`,
    countryAvailability: candidate.discontinued ? 'Discontinued' : 'International',
    availabilityStatus: candidate.discontinued
      ? 'Reported discontinued; date and market availability require verification'
      : 'Reported release; current market availability requires verification',
    canColor: { main: candidate.color || familyColor, accent: candidate.accent, claw: candidate.accent, pattern: 'glossy' },
    sugarType: 'Unknown',
    limitedEdition: candidate.limited ?? false,
    discontinued: candidate.discontinued ?? false,
    yearIntroduced: candidate.year,
    region: candidate.regions.join(', '),
    aliases: candidate.aliases ?? [],
    productFamily: candidate.family,
    regions: candidate.regions,
    releaseYear: candidate.year,
    discontinuedYear: null,
    editionName: candidate.limited ? candidate.name : null,
    canDesign: null,
    sourceUrls,
    verificationStatus: 'Unverified: candidate requires product-level source confirmation',
    historical: candidate.historical ?? false,
    image: null,
    imageStatus: 'missing',
  };
});
