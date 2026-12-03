import argparse
import csv
import difflib
import hashlib
import json
import posixpath
import re
import shutil
import subprocess
import sys
import unicodedata
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

try:
    from PIL import Image, ImageDraw, ImageFont, ImageOps
except ImportError as error:
    raise SystemExit('Pillow is required to inspect images and create the contact sheet (python -m pip install Pillow).') from error


ROOT = Path(__file__).resolve().parents[1]
CATALOG_URL = 'https://tierlist.beastvault.app/'
HAR_FILENAME = 'tierlist.beastvault.app.har'
IMAGE_ID_PATTERN = re.compile(
    r'^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(?:-\d+)?$'
)
SCRIPT_PAYLOAD_PATTERN = re.compile(
    r'self\.__next_f\.push\(\[1,("(?:\\.|[^"\\])*")\]\)'
)
REGION_TERMS = {
    'australia',
    'brazil',
    'canada',
    'china',
    'france',
    'germany',
    'india',
    'italy',
    'japan',
    'korea',
    'mexico',
    'netherlands',
    'new zealand',
    'scandinavia',
    'spain',
    'united kingdom',
    'united states',
}
GENERIC_CONTAINMENT_TOKENS = {
    'can',
    'energy',
    'lemonade',
    'monster',
    'original',
    'regular',
    'sugar',
    'tea',
    'ultra',
    'zero',
}


def export_products():
    result = subprocess.run(
        ['node', 'scripts/exportMonsterCatalogue.mjs'],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    )
    try:
        products = json.loads(result.stdout)
    except json.JSONDecodeError as error:
        raise RuntimeError('The Vite catalogue exporter did not return valid product JSON.') from error
    if not isinstance(products, list) or not products:
        raise RuntimeError('The resolved Monster Vault product catalogue is empty or invalid.')
    return products


def fetch_source_catalog(url):
    request = Request(url, headers={'User-Agent': 'MonsterVaultImageMatcher/1.0'})
    with urlopen(request, timeout=40) as response:
        if response.status != 200:
            raise RuntimeError(f'BeastVault catalogue request failed with HTTP {response.status}.')
        html = response.read().decode('utf-8')

    decoder = json.JSONDecoder()
    for match in SCRIPT_PAYLOAD_PATTERN.finditer(html):
        payload = json.loads(match.group(1))
        marker = '"catalog":'
        start = payload.find(marker)
        if start < 0:
            continue
        catalog, _ = decoder.raw_decode(payload, start + len(marker))
        if not isinstance(catalog, dict) or not isinstance(catalog.get('lines'), list):
            continue
        variants = [
            {**variant, 'line': line.get('name', '')}
            for line in catalog['lines']
            for variant in line.get('variants', [])
        ]
        if len(variants) != catalog.get('variantCount'):
            raise RuntimeError('The BeastVault source catalogue failed its variant-count integrity check.')
        if any(not v.get('id') or not v.get('names') or not v.get('imageUrl') for v in variants):
            raise RuntimeError('The BeastVault source catalogue contains incomplete image mappings.')
        return catalog, variants

    raise RuntimeError('Could not recover the embedded BeastVault product-to-image catalogue.')


def iter_har_entries(path):
    decoder = json.JSONDecoder()
    chunk_size = 64 * 1024
    with path.open('r', encoding='utf-8') as file:
        buffer = ''
        while '"entries"' not in buffer:
            chunk = file.read(chunk_size)
            if not chunk:
                raise RuntimeError(f'Could not find the entries array in {path}.')
            buffer += chunk

        marker = buffer.index('"entries"')
        array_start = buffer.find('[', marker)
        while array_start < 0:
            chunk = file.read(chunk_size)
            if not chunk:
                raise RuntimeError(f'The entries array in {path} is incomplete.')
            buffer += chunk
            array_start = buffer.find('[', marker)

        buffer = buffer[array_start + 1:]
        position = 0
        while True:
            while position < len(buffer) and (buffer[position].isspace() or buffer[position] == ','):
                position += 1
            if position < len(buffer) and buffer[position] == ']':
                return
            try:
                entry, end = decoder.raw_decode(buffer, position)
            except json.JSONDecodeError as error:
                chunk = file.read(chunk_size)
                if not chunk:
                    raise RuntimeError(f'Could not parse a complete HAR entry in {path}.') from error
                buffer = buffer[position:] + chunk
                position = 0
                continue
            yield entry
            position = end
            if position > chunk_size:
                buffer = buffer[position:]
                position = 0


def har_filenames_to_urls(har_path, image_dir):
    if not har_path.exists():
        print(f'Warning: {har_path.name} is absent; only UUID-named source images can be resolved.', file=sys.stderr)
        return {}

    used_names = set()
    names_to_urls = {}
    image_count = 0
    for entry in iter_har_entries(har_path):
        response = entry.get('response', {})
        content = response.get('content', {})
        if not content.get('mimeType', '').startswith('image/') or not content.get('text'):
            continue

        url = entry.get('request', {}).get('url', '')
        filename = posixpath.basename(urlsplit(url).path) or f'monster-image-{image_count}.png'
        filename = re.sub(r'[^a-zA-Z0-9._-]', '_', filename)
        if filename in used_names:
            stem, extension = posixpath.splitext(filename)
            filename = f'{stem}-{image_count}{extension}'
        used_names.add(filename)
        if (image_dir / filename).is_file():
            names_to_urls[filename] = url
        image_count += 1
    return names_to_urls


def normalize_label(value):
    value = unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode('ascii').lower()
    value = re.sub(r'^(?:juice|java|rehab|reserve|nitro)\s+monster(?:\s+energy)?\s+', '', value)
    value = re.sub(r'^monster(?:\s+energy)?\s+', '', value)
    return re.sub(r'[^a-z0-9]', '', value)


def matching_tokens(value, family):
    value = unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode('ascii').lower()
    for region in REGION_TERMS:
        value = re.sub(rf'\b{re.escape(region)}\b', ' ', value)
    value = re.sub(r'\b(?:edition|abv)\b', ' ', value)
    value = re.sub(r'^(?:juice|java|rehab|reserve|nitro)\s+monster(?:\s+energy)?\s+', '', value)
    value = re.sub(r'^monster(?:\s+energy)?\s+', '', value)
    family = family.lower()
    if 'mutant' in family:
        value = re.sub(r'^mutant(?:\s+super\s+soda)?(?:\s+|$)', '', value)
    if 'java monster' in family:
        value = re.sub(r'^java\s+', '', value)
    if 'rehab' in family:
        value = re.sub(r'^rehab\s+', '', value)
    if 'hydro' in family:
        value = re.sub(r'^hydro\s+', '', value)
    return [token for token in re.findall(r'[a-z0-9]+', value) if token != 'a']


def score_pair(source_label, product_label, family):
    source_tokens = matching_tokens(source_label, family)
    product_tokens = matching_tokens(product_label, family)
    family_tokens = matching_tokens(family, family)
    if not source_tokens or not product_tokens:
        return 0
    family_token_set = set(family_tokens)
    if (
        set(source_tokens).issubset(family_token_set)
        or set(product_tokens).issubset(family_token_set)
    ):
        return 0
    if source_tokens == product_tokens:
        return 100

    shorter, longer = (
        (source_tokens, product_tokens)
        if len(source_tokens) <= len(product_tokens)
        else (product_tokens, source_tokens)
    )
    if len(shorter) >= 2 and any(
        longer[index:index + len(shorter)] == shorter
        for index in range(len(longer) - len(shorter) + 1)
    ):
        if not (len(shorter) == 2 and set(shorter).issubset(GENERIC_CONTAINMENT_TOKENS)):
            return 95

    character_score = difflib.SequenceMatcher(
        None,
        ''.join(source_tokens),
        ''.join(product_tokens),
        autojunk=False,
    ).ratio() * 100
    if len(source_tokens) != len(product_tokens):
        union = set(source_tokens) | set(product_tokens)
        overlap_score = (len(set(source_tokens) & set(product_tokens)) / len(union)) * 100
        character_score = min(character_score, overlap_score)
    return round(character_score)


def formula_specificity_conflict(variant, product):
    source_name = ' '.join(variant.get('names', [])).lower()
    product_names = ' '.join([product.get('name', ''), *product.get('aliases', [])]).lower()
    combined_formula = re.search(r'\bregular\s*(?:&|and|/)\s*zero\s*sugar\b', product_names)
    source_combined = re.search(r'\bregular\s*(?:&|and|/)\s*zero\s*sugar\b', source_name)
    if combined_formula and not source_combined:
        return True

    source_zero_sugar = bool(re.search(r'\bzero\s+sugar\b', source_name))
    source_regular = bool(re.search(r'\bregular\b', source_name))
    product_zero_sugar = bool(
        re.search(r'\bzero\s+sugar\b', product_names)
        or 'zero' in str(product.get('sugarType', '')).lower()
    )
    product_regular = bool(
        re.search(r'\bregular\b', product_names)
        or 'regular' in str(product.get('sugarType', '')).lower()
    )
    return (
        (source_zero_sugar and not product_zero_sugar)
        or (source_regular and product_zero_sugar and not product_regular)
    )


def has_region_conflict(variant, product):
    source_text = ' '.join(variant.get('names', [])).lower()
    source_regions = {region for region in REGION_TERMS if region in source_text}
    if not source_regions:
        return False
    product_text = ' '.join([
        product.get('name', ''),
        product.get('region', ''),
        *(product.get('regions') or []),
    ]).lower()
    product_regions = {region for region in REGION_TERMS if region in product_text}
    return bool(product_regions and source_regions.isdisjoint(product_regions))


def has_family_conflict(variant, product):
    family = variant.get('line', '').lower()
    product_text = ' '.join([
        product.get('name', ''),
        product.get('productFamily', ''),
        *(product.get('aliases') or []),
    ]).lower()
    family_markers = (
        ('nasty beast', 'nasty beast'),
        ('beast tea', 'beast tea'),
        ('the beast unleashed', 'beast unleashed'),
        ('the beast perfect', 'beast perfect'),
    )
    return any(marker in family and product_marker not in product_text for marker, product_marker in family_markers)


def has_identity_marker_conflict(variant, product):
    source_text = normalize_label(' '.join([variant.get('line', ''), *variant.get('names', [])]))
    product_text = normalize_label(' '.join([
        product.get('name', ''),
        product.get('productFamily', ''),
        *(product.get('aliases') or []),
    ]))
    identity_markers = (
        'm3',
        'm100',
        'maxx',
        'nitrous',
        'mutant',
    )
    return any(
        marker in source_text and marker not in product_text
        for marker in identity_markers
    )


def score_products(variant, products):
    source_labels = list(variant.get('names', [])) or [variant.get('slug', '').replace('-', ' ')]
    source_labels = [label for label in source_labels if label]
    scores = []
    for product in products:
        product_labels = [product.get('name', ''), *product.get('aliases', [])]
        product_labels = [label for label in product_labels if label]
        if not product_labels:
            continue
        name_score = max(
            score_pair(source_label, product_label, variant.get('line', ''))
            for source_label in source_labels
            for product_label in [product.get('name', '')]
        )
        alias_score = max(
            (
                score_pair(source_label, product_label, variant.get('line', ''))
                for source_label in source_labels
                for product_label in product.get('aliases', [])
            ),
            default=0,
        )
        score = max(name_score, alias_score)
        if has_family_conflict(variant, product) or has_identity_marker_conflict(variant, product):
            score = 0
            name_score = 0
            alias_score = 0
        scores.append((round(score), round(name_score), round(alias_score), product))

    scores.sort(key=lambda item: (-item[0], -item[1], -item[2], item[3].get('id', '')))
    exact_name_matches = [item for item in scores if item[1] == 100]
    if len(exact_name_matches) == 1:
        selected_id = exact_name_matches[0][3].get('id')
        scores = [
            item for item in scores
            if item[0] < 100 or item[3].get('id') == selected_id
        ]

    exact_matches = [item for item in scores if item[0] == 100]
    if len(exact_matches) > 1:
        curated_matches = [
            item for item in exact_matches
            if not item[3].get('id', '').startswith('monster-csv-')
        ]
        if len(curated_matches) == 1:
            selected_id = curated_matches[0][3].get('id')
            scores = [
                item for item in scores
                if item[0] < 100 or item[3].get('id') == selected_id
            ]
        else:
            source_family = normalize_label(variant.get('line', ''))
            family_matches = [
                item for item in exact_matches
                if normalize_label(item[3].get('productFamily', '')) == source_family
            ]
            if len(family_matches) == 1:
                selected_id = family_matches[0][3].get('id')
                scores = [
                    item for item in scores
                    if item[0] < 100 or item[3].get('id') == selected_id
                ]
    return scores


def read_image_details(path):
    try:
        with Image.open(path) as image:
            return {
                'width': image.width,
                'height': image.height,
                'format': image.format or '',
                'area': image.width * image.height,
                'error': '',
            }
    except Exception as error:
        return {
            'width': '',
            'height': '',
            'format': 'SVG' if path.suffix.lower() == '.svg' else '',
            'area': 0,
            'error': str(error),
        }


def sha256_file(path):
    digest = hashlib.sha256()
    with path.open('rb') as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def image_extension(image_format):
    return {
        'AVIF': '.avif',
        'JPEG': '.jpg',
        'JPG': '.jpg',
        'PNG': '.png',
        'WEBP': '.webp',
    }.get(image_format.upper(), '')


def write_csv(path, rows, fields):
    with path.open('w', encoding='utf-8-sig', newline='') as file:
        writer = csv.DictWriter(file, fieldnames=fields, extrasaction='ignore')
        writer.writeheader()
        writer.writerows(rows)


def render_contact_sheet(path, records):
    cell_width = 220
    cell_height = 290
    columns = 5
    rows = max(1, (len(records) + columns - 1) // columns)
    sheet = Image.new('RGB', (columns * cell_width, rows * cell_height), '#101418')
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()

    for index, record in enumerate(records):
        x = (index % columns) * cell_width
        y = (index // columns) * cell_height
        draw.rounded_rectangle((x + 5, y + 5, x + cell_width - 5, y + cell_height - 5), radius=8, fill='#1b2228')
        image_path = record['file_path']
        try:
            with Image.open(image_path) as source:
                preview = ImageOps.contain(ImageOps.exif_transpose(source).convert('RGB'), (cell_width - 28, 196))
            sheet.paste(preview, (x + (cell_width - preview.width) // 2, y + 12))
        except Exception:
            draw.text((x + 14, y + 24), f"Preview unavailable ({record['image_format'] or 'unknown format'})", fill='#ffb4a2', font=font)

        label = record['original_filename']
        suggestion = record.get('suggested_product_name') or 'No reliable product suggestion'
        draw.text((x + 12, y + 216), label[:33], fill='#e7edf2', font=font)
        draw.text((x + 12, y + 234), label[33:66], fill='#e7edf2', font=font)
        draw.text((x + 12, y + 258), f"Suggestion: {suggestion[:24]}", fill='#95ff3b', font=font)
        draw.text((x + 12, y + 274), suggestion[24:52], fill='#95ff3b', font=font)

    sheet.save(path, quality=88)


def generated_module(assignments):
    lines = [
        'export interface AutoMatchedProductImage {',
        '  primary: string;',
        '  primaryLabel: string;',
        '  alternates: Array<{ image: string; name: string }>;',
        '}',
        '',
        'export const autoMatchedProductImages: Record<string, AutoMatchedProductImage> = {',
    ]
    for product_id in sorted(assignments):
        item = assignments[product_id]
        lines.extend([
            f'  {json.dumps(product_id, ensure_ascii=False)}: {{',
            f'    primary: {json.dumps(item["primary"], ensure_ascii=False)},',
            f'    primaryLabel: {json.dumps(item["primary_label"], ensure_ascii=False)},',
            '    alternates: [',
        ])
        for alternate in item['alternates']:
            lines.append(
                '      { image: '
                + json.dumps(alternate['image'], ensure_ascii=False)
                + ', name: '
                + json.dumps(alternate['name'], ensure_ascii=False)
                + ' },'
            )
        lines.extend(['    ],', '  },'])
    lines.extend(['};', ''])
    return '\n'.join(lines)


def main():
    parser = argparse.ArgumentParser(description='Match downloaded Monster can images using BeastVault source mappings.')
    parser.add_argument('--image-dir', type=Path, default=ROOT / 'monster_images')
    parser.add_argument('--har-file', type=Path, default=ROOT / HAR_FILENAME)
    parser.add_argument('--catalog-url', default=CATALOG_URL)
    args = parser.parse_args()

    image_dir = args.image_dir.resolve()
    if not image_dir.is_dir():
        raise RuntimeError(f'Downloaded image folder does not exist: {image_dir}')

    products = export_products()
    catalog, variants = fetch_source_catalog(args.catalog_url)
    har_urls = har_filenames_to_urls(args.har_file.resolve(), image_dir)
    variants_by_url = {variant['imageUrl']: variant for variant in variants}
    variants_by_id = {variant['id']: variant for variant in variants}
    variant_by_filename = {}
    for filename, url in har_urls.items():
        variant = variants_by_url.get(url)
        if variant:
            variant_by_filename[filename] = variant

    records = []
    for path in sorted(image_dir.iterdir(), key=lambda item: item.name.casefold()):
        if not path.is_file():
            continue
        details = read_image_details(path)
        variant = variant_by_filename.get(path.name)
        source_method = 'BeastVault source URL recovered from HAR'
        id_match = IMAGE_ID_PATTERN.match(path.stem)
        if variant is None and id_match:
            variant = variants_by_id.get(id_match.group(1).lower())
            source_method = 'BeastVault catalogue variant ID from filename'

        record = {
            'file_path': path,
            'original_filename': path.name,
            'image_format': details['format'],
            'width': details['width'],
            'height': details['height'],
            'area': details['area'],
            'image_error': details['error'],
            'source_variant': variant,
            'source_method': source_method if variant else 'No BeastVault source mapping found',
            'source_url': variant.get('imageUrl', '') if variant else '',
            'matched_product_name': '',
            'product_id': '',
            'confidence': 0,
            'matching_method': '',
            'assigned_image_path': '',
            'status': 'unmatched',
            'notes': '',
            'suggested_product_name': '',
            'suggested_product_id': '',
            'digest': '',
        }

        if details['error'] and details['format'] != 'SVG':
            record['notes'] = f'Could not inspect image: {details["error"]}'
        if variant:
            candidates = score_products(variant, products)
            if candidates:
                best_score, _, _, best_product = candidates[0]
                second_score = candidates[1][0] if len(candidates) > 1 else 0
                record['confidence'] = best_score
                record['matched_product_name'] = best_product['name']
                record['product_id'] = best_product['id']
                record['suggested_product_name'] = best_product['name']
                record['suggested_product_id'] = best_product['id']
                exact_match = best_score == 100
                record['matching_method'] = (
                    f'{record["source_method"]} + '
                    f'{"exact" if exact_match else "fuzzy"} product name/alias'
                )
                if best_score >= 85 and (best_score - second_score >= 5 or len(candidates) == 1):
                    if formula_specificity_conflict(variant, best_product):
                        record['status'] = 'suggested'
                        record['notes'] = 'The source image identifies one formula, but the product record combines formulations.'
                    elif has_region_conflict(variant, best_product):
                        record['status'] = 'suggested'
                        record['notes'] = 'The source product and candidate record identify different regions.'
                    else:
                        record['status'] = 'eligible'
                elif best_score >= 60:
                    record['status'] = 'suggested'
                    if best_score >= 85:
                        record['notes'] = 'Several products have similarly strong name matches; review before assigning.'
                else:
                    record['notes'] = 'The source image is known, but its product name did not meet the 60% suggestion threshold.'
            else:
                record['notes'] = 'The source variant did not yield any comparable product name or alias.'

        records.append(record)

    eligible = [record for record in records if record['status'] == 'eligible' and record['area'] > 0]
    for record in eligible:
        record['digest'] = sha256_file(record['file_path'])

    digest_groups = {}
    for record in eligible:
        digest_groups.setdefault(record['digest'], []).append(record)

    deduplicated = []
    for group in digest_groups.values():
        group.sort(key=lambda record: (-record['confidence'], -record['area'], record['original_filename'].casefold()))
        winner = group[0]
        deduplicated.append(winner)
        for duplicate in group[1:]:
            if duplicate['product_id'] == winner['product_id']:
                duplicate['status'] = 'duplicate'
                duplicate['notes'] = f'Byte-identical copy of {winner["original_filename"]}; retained only once.'
            else:
                duplicate['status'] = 'duplicate'
                duplicate['notes'] = (
                    f'Byte-identical image assigned to {winner["matched_product_name"]}; '
                    'not reused for a different product.'
                )

    grouped = {}
    for record in deduplicated:
        grouped.setdefault(record['product_id'], []).append(record)

    output_dir = ROOT / 'public' / 'images' / 'monsters'
    output_dir.mkdir(parents=True, exist_ok=True)
    assignments = {}
    for product_id, product_records in grouped.items():
        product_records.sort(
            key=lambda record: (-record['confidence'], -record['area'], record['original_filename'].casefold())
        )
        product_assignment = {'primary': '', 'primary_label': '', 'alternates': []}
        next_alternate_index = 1
        for record in product_records:
            extension = image_extension(record['image_format'])
            if not extension:
                record['status'] = 'unmatched'
                record['notes'] = f'Unsupported image format for static-site output: {record["image_format"] or "unknown"}.'
                continue
            is_primary = not product_assignment['primary']
            filename = f'{product_id}{extension}' if is_primary else ''
            target = output_dir / filename if filename else None
            if target and target.exists() and sha256_file(target) != record['digest']:
                target = None
            while target is None:
                filename = f'{product_id}--alt-{next_alternate_index}{extension}'
                next_alternate_index += 1
                target = output_dir / filename
                if target.exists() and sha256_file(target) != record['digest']:
                    target = None
            if not target.exists():
                shutil.copy2(record['file_path'], target)
            public_path = f'/images/monsters/{filename}'
            variant_name = record['source_variant'].get('names', [record['matched_product_name']])[0]
            if is_primary:
                product_assignment['primary'] = public_path
                product_assignment['primary_label'] = variant_name
                record['status'] = 'primary'
            else:
                product_assignment['alternates'].append({'image': public_path, 'name': variant_name})
                record['status'] = 'alternate'
            record['assigned_image_path'] = public_path
            record['notes'] = (
                'Primary image selected by confidence, then pixel area.'
                if record['status'] == 'primary'
                else 'Additional distinct source image retained as an alternate can design.'
            )
        if product_assignment['primary']:
            assignments[product_id] = product_assignment

    module_path = ROOT / 'src' / 'data' / 'autoMatchedProductImages.ts'
    module_path.write_text(generated_module(assignments), encoding='utf-8')

    report_rows = [
        {
            'Original filename': record['original_filename'],
            'Matched product name': record['matched_product_name'],
            'Product ID': record['product_id'],
            'Confidence score': record['confidence'],
            'Matching method': record['matching_method'],
            'Assigned image path': record['assigned_image_path'],
            'Matching status': record['status'],
            'Image dimensions': (
                f'{record["width"]}x{record["height"]}'
                if record['width'] and record['height']
                else ''
            ),
            'Source URL': record['source_url'],
            'Notes': record['notes'],
        }
        for record in records
    ]
    output_fields = [
        'Original filename',
        'Matched product name',
        'Product ID',
        'Confidence score',
        'Matching method',
        'Assigned image path',
        'Matching status',
        'Image dimensions',
        'Source URL',
        'Notes',
    ]
    write_csv(ROOT / 'image-matching-report.csv', report_rows, output_fields)

    unmatched = [record for record in records if record['status'] == 'unmatched']
    suggestions = [record for record in records if record['status'] == 'suggested']
    write_csv(
        ROOT / 'unmatched-images.csv',
        [
            {
                'Original filename': record['original_filename'],
                'Suggested product name': record['suggested_product_name'],
                'Suggested product ID': record['suggested_product_id'],
                'Confidence score': record['confidence'],
                'Image dimensions': (
                    f'{record["width"]}x{record["height"]}'
                    if record['width'] and record['height']
                    else ''
                ),
                'Notes': record['notes'],
            }
            for record in unmatched
        ],
        ['Original filename', 'Suggested product name', 'Suggested product ID', 'Confidence score', 'Image dimensions', 'Notes'],
    )
    write_csv(
        ROOT / 'suggested-matches.csv',
        [
            {
                'Original filename': record['original_filename'],
                'Suggested product name': record['suggested_product_name'],
                'Suggested product ID': record['suggested_product_id'],
                'Confidence score': record['confidence'],
                'Matching method': record['matching_method'],
                'Source URL': record['source_url'],
                'Notes': record['notes'],
            }
            for record in suggestions
        ],
        [
            'Original filename',
            'Suggested product name',
            'Suggested product ID',
            'Confidence score',
            'Matching method',
            'Source URL',
            'Notes',
        ],
    )
    render_contact_sheet(ROOT / 'unmatched-images-contact-sheet.jpg', unmatched)

    status_counts = {}
    for record in records:
        status_counts[record['status']] = status_counts.get(record['status'], 0) + 1
    print(f'Products loaded: {len(products)}')
    print(
        f'BeastVault source catalogue: {catalog.get("variantCount")} variants across '
        f'{len(catalog.get("lines", []))} product lines'
    )
    print(f'Input images scanned: {len(records)}')
    print(f'Products assigned: {len(assignments)}')
    print(f'Alternate images retained: {sum(len(item["alternates"]) for item in assignments.values())}')
    print(f'Suggestions requiring review: {status_counts.get("suggested", 0)}')
    print(f'Unmatched images: {status_counts.get("unmatched", 0)}')
    print(f'Duplicate image files skipped: {status_counts.get("duplicate", 0)}')
    print(f'Image reports and contact sheet written under: {ROOT}')


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(f'Image matching failed: {error}', file=sys.stderr)
        raise
