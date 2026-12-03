import argparse
import csv
import difflib
import hashlib
import io
import json
import math
import os
import re
import shutil
import subprocess
import tempfile
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageEnhance, ImageOps, UnidentifiedImageError

if __package__:
    from scripts.match_monster_images import export_products
else:
    from match_monster_images import export_products

try:
    import cv2
    import numpy as np
except ImportError:
    cv2 = None
    np = None


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_IMAGE_DIR = ROOT / 'monster_images'
DEFAULT_UNMATCHED_CSV = ROOT / 'unmatched-images.csv'
DEFAULT_EXISTING_REPORT = ROOT / 'image-matching-report.csv'
DEFAULT_MAP_PATH = ROOT / 'monster-image-map.json'
DEFAULT_REVIEW_PATH = ROOT / 'unmatched-review.csv'
GENERIC_TOKENS = {
    'a',
    'abv',
    'and',
    'beverage',
    'can',
    'calories',
    'edition',
    'energy',
    'fl',
    'for',
    'from',
    'in',
    'monster',
    'net',
    'of',
    'oz',
    'the',
    'this',
    'to',
    'with',
}
TESSERACT_CANDIDATES = (
    r'C:\Program Files\Tesseract-OCR\tesseract.exe',
    r'C:\Program Files (x86)\Tesseract-OCR\tesseract.exe',
)
AUTO_MATCH_THRESHOLD = 85
MINIMUM_MATCH_MARGIN = 12
OCR_TOKEN_CORRECTIONS = {
    'ard': ('hard',),
    'hardbter': ('hard', 'tea'),
}
AMBIGUOUS_SINGLE_TOKEN_IDENTITIES = {'original'}


def normalize_tokens(value):
    value = unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode('ascii').lower()
    return [
        token for token in re.findall(r'[a-z0-9]+', value)
        if len(token) > 1 and not token.isdigit() and token not in GENERIC_TOKENS
    ]


def find_tesseract():
    configured = os.environ.get('TESSERACT_CMD')
    candidates = [configured, shutil.which('tesseract'), *TESSERACT_CANDIDATES]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return candidate
    raise FileNotFoundError(
        'Tesseract was not found. Install Tesseract OCR or set TESSERACT_CMD to its executable.'
    )


def load_tesseract_words(image_path, executable, temp_dir, file_number):
    with Image.open(image_path) as source:
        image = ImageOps.exif_transpose(source).convert('RGB')
    if cv2 is not None and np is not None:
        pixels = np.asarray(image)
        gray = cv2.cvtColor(pixels, cv2.COLOR_RGB2GRAY)
        gray = cv2.resize(
            gray,
            None,
            fx=2,
            fy=2,
            interpolation=cv2.INTER_CUBIC,
        )
        clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8)).apply(gray)
        variants = [
            ('gray', Image.fromarray(gray)),
            ('clahe', Image.fromarray(clahe)),
        ]
    else:
        gray = ImageOps.grayscale(image)
        gray = gray.resize(
            (gray.width * 2, gray.height * 2),
            Image.Resampling.LANCZOS,
        )
        variants = [
            ('gray', gray),
            ('contrast', ImageEnhance.Contrast(gray).enhance(1.8)),
        ]
    words = {}
    best_text = ''
    best_quality = -1

    for variant_name, variant_image in variants:
        temp_image = Path(temp_dir) / f'{file_number}-{variant_name}.png'
        variant_image.save(temp_image, format='PNG')
        for page_segmentation_mode in (6, 11, 12):
            command = [
                executable,
                str(temp_image),
                'stdout',
                '-l',
                'eng',
                '--psm',
                str(page_segmentation_mode),
                'tsv',
            ]
            result = subprocess.run(
                command,
                check=True,
                capture_output=True,
                text=True,
                encoding='utf-8',
                errors='replace',
                timeout=45,
            )
            run_words = []
            reader = csv.DictReader(
                io.StringIO(result.stdout),
                delimiter='\t',
                quoting=csv.QUOTE_NONE,
            )
            for row in reader:
                token = row.get('text', '').strip()
                try:
                    confidence = float(row.get('conf', '-1'))
                except ValueError:
                    continue
                if token and confidence >= 8:
                    run_words.append((token, confidence))
                    normalized = normalize_tokens(token)
                    raw_tokens = re.findall(r'[a-z0-9]+', token.lower())
                    marker_tokens = {
                        word for word in raw_tokens
                        if word in {'abv', 'alc', 'alcohol', 'alcoholic'}
                    }
                    strength = re.search(r'(?<!\d)(\d{1,2})\s*%', token)
                    if strength:
                        marker_tokens.add(f'alcohol_strength_{strength.group(1)}')
                    for word in (
                        *normalized,
                        *marker_tokens,
                        *(
                            correction
                            for word in normalized
                            for correction in OCR_TOKEN_CORRECTIONS.get(word, ())
                        ),
                    ):
                        words[word] = max(words.get(word, 0.0), confidence)

            readable_words = [
                (token, confidence)
                for token, confidence in run_words
                if confidence >= 15
            ]
            quality = sum(
                confidence for _, confidence in readable_words
            ) + len(readable_words) * 5
            if quality > best_quality:
                best_quality = quality
                best_text = ' '.join(token for token, _ in readable_words)

    return {
        'text': best_text,
        'words': words,
        'mean_confidence': round(sum(words.values()) / len(words), 1) if words else 0,
    }


def product_labels(product):
    labels = [product.get('name', ''), *(product.get('aliases') or [])]
    for record in product.get('sourceRecords') or []:
        labels.append(record.get('name', ''))
    return [label for label in labels if label]


def product_family_tokens(product):
    family = ' '.join([
        product.get('productFamily', ''),
        product.get('category', ''),
    ])
    family_tokens = set(normalize_tokens(family))
    labels = normalize_tokens(' '.join(product_labels(product)))
    label_tokens = set(labels)
    if {'nasty', 'beast', 'hard', 'tea'}.issubset(label_tokens):
        family_tokens.update({'nasty', 'beast', 'hard', 'tea'})
    if {'beast', 'unleashed'}.issubset(label_tokens):
        family_tokens.update({'beast', 'unleashed'})
    return family_tokens


def token_matches(token, ocr_words):
    if token in ocr_words:
        return 1.0, ocr_words[token]
    best_ratio = 0.0
    best_confidence = 0.0
    for ocr_token, confidence in ocr_words.items():
        if min(len(token), len(ocr_token)) < 4:
            continue
        ratio = difflib.SequenceMatcher(None, token, ocr_token, autojunk=False).ratio()
        if ratio > best_ratio:
            best_ratio = ratio
            best_confidence = confidence
    if best_ratio >= 0.84 and best_confidence >= 30:
        return best_ratio, best_confidence
    return 0.0, 0.0


def candidate_identity(product, label):
    label_tokens = normalize_tokens(label)
    family_tokens = product_family_tokens(product)
    identity_tokens = [token for token in label_tokens if token not in family_tokens]
    if not identity_tokens:
        identity_tokens = label_tokens
    return label_tokens, identity_tokens, family_tokens


def score_label(product, label, ocr_words, token_frequency):
    label_tokens, identity_tokens, family_tokens = candidate_identity(product, label)
    if not label_tokens:
        return None

    matches = {
        token: token_matches(token, ocr_words)
        for token in set(label_tokens)
    }
    identity_matches = [matches[token] for token in identity_tokens]
    identity_weight = sum(
        1.0 + math.log1p(30 / max(1, token_frequency.get(token, 1)))
        for token in identity_tokens
    )
    matched_weight = 0.0
    exact_identity_matches = 0
    for token, (similarity, _) in zip(identity_tokens, identity_matches):
        weight = 1.0 + math.log1p(30 / max(1, token_frequency.get(token, 1)))
        matched_weight += weight * similarity
        if similarity == 1.0:
            exact_identity_matches += 1
    identity_coverage = matched_weight / identity_weight if identity_weight else 0.0

    identity_token_set = set(identity_tokens)
    family_matches = [
        matches[token]
        for token in family_tokens
        if token in label_tokens and token not in identity_token_set
    ]
    family_coverage = (
        sum(similarity for similarity, _ in family_matches) / len(family_matches)
        if family_matches
        else 0.0
    )
    score = 75 * identity_coverage + 25 * family_coverage

    if identity_tokens and identity_coverage == 1 and len(identity_tokens) >= 2:
        score = max(score, 95)
    elif (
        len(identity_tokens) == 1
        and identity_coverage == 1
        and token_frequency.get(identity_tokens[0], 0) <= 1
        and identity_tokens[0] not in AMBIGUOUS_SINGLE_TOKEN_IDENTITIES
    ):
        score = max(score, 95)

    matched_confidences = [
        confidence
        for token in set(label_tokens)
        for similarity, confidence in [matches[token]]
        if similarity > 0
    ]
    return {
        'score': round(score),
        'identityTokens': identity_tokens,
        'exactIdentityMatches': exact_identity_matches,
        'matchedTokens': [
            token for token in set(label_tokens) if matches[token][0] > 0
        ],
        'meanMatchedConfidence': (
            round(sum(matched_confidences) / len(matched_confidences), 1)
            if matched_confidences else 0
        ),
        'minimumMatchedConfidence': min(matched_confidences, default=0),
    }


def candidate_signature(product, score):
    family = normalize_tokens(product.get('category', ''))
    family_key = ' '.join(family)
    identity_key = ' '.join(sorted(set(score['identityTokens'])))
    return family_key, identity_key


def family_conflicts(product, ocr_words):
    product_text = ' '.join([
        product.get('name', ''),
        product.get('productFamily', ''),
        product.get('category', ''),
        *(product.get('aliases') or []),
    ])
    product_tokens = set(normalize_tokens(product_text))
    if 'hard' in ocr_words and 'hard' not in product_tokens:
        return True
    alcohol_markers = {'abv', 'alc', 'alcohol', 'alcoholic'}
    alcohol_family_tokens = {'hard', 'alcohol', 'alcoholic', 'unleashed'}
    is_alcohol_product = bool(alcohol_family_tokens.intersection(product_tokens))
    if alcohol_markers.intersection(ocr_words) and not is_alcohol_product:
        return True
    observed_strengths = {
        token[len('alcohol_strength_'):]
        for token, confidence in ocr_words.items()
        if token.startswith('alcohol_strength_') and confidence >= 60
    }
    if observed_strengths and is_alcohol_product:
        product_strengths = set(re.findall(r'(?<!\d)(\d{1,2})\s*%', product_text))
        if not product_strengths.intersection(observed_strengths):
            return True
    markers = (
        {'hard', 'tea'},
        {'nitrous'},
        {'mutant'},
        {'m3'},
        {'m100'},
    )
    return any(
        marker.issubset(ocr_words)
        and not marker.issubset(product_tokens)
        for marker in markers
    )


def score_products(products, ocr_words, existing_ids, include_conflicts=False):
    token_frequency = defaultdict(int)
    for product in products:
        seen_tokens = set()
        for label in product_labels(product):
            _, identity_tokens, _ = candidate_identity(product, label)
            seen_tokens.update(identity_tokens)
        for token in seen_tokens:
            token_frequency[token] += 1

    candidates = []
    for product in products:
        has_family_conflict = family_conflicts(product, ocr_words)
        if has_family_conflict and not include_conflicts:
            continue
        best = None
        for label in product_labels(product):
            score = score_label(product, label, ocr_words, token_frequency)
            if score and (best is None or score['score'] > best['score']):
                best = score
        if best and best['score'] > 0:
            candidates.append({
                **best,
                'familyConflict': has_family_conflict,
                'product': product,
            })

    candidates.sort(
        key=lambda item: (
            -item['score'],
            -item['exactIdentityMatches'],
            item['product'].get('id', ''),
        )
    )

    collapsed = []
    by_signature = {}
    for candidate in candidates:
        signature = candidate_signature(candidate['product'], candidate)
        existing = by_signature.get(signature)
        if existing is None:
            by_signature[signature] = candidate
            collapsed.append(candidate)
            continue

        current_product = candidate['product']
        existing_product = existing['product']
        current_is_existing = current_product.get('id') in existing_ids
        existing_is_existing = existing_product.get('id') in existing_ids
        current_is_csv = current_product.get('id', '').startswith('monster-csv-')
        existing_is_csv = existing_product.get('id', '').startswith('monster-csv-')
        if (
            (current_is_existing and not existing_is_existing)
            or (current_is_existing == existing_is_existing and existing_is_csv and not current_is_csv)
        ):
            collapsed[collapsed.index(existing)] = candidate
            by_signature[signature] = candidate

    collapsed.sort(
        key=lambda item: (
            -item['score'],
            -item['exactIdentityMatches'],
            item['product'].get('id', ''),
        )
    )
    return collapsed


def read_csv(path):
    with path.open('r', encoding='utf-8-sig', newline='') as file:
        return list(csv.DictReader(file))


def file_digest(path):
    digest = hashlib.sha256()
    with path.open('rb') as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def load_existing_mappings(report_path, image_dir):
    existing = {}
    hashes = {}
    for row in read_csv(report_path):
        if row.get('Matching status') not in ('primary', 'alternate'):
            continue
        product_id = row.get('Product ID', '')
        filename = row.get('Original filename', '')
        image_path = image_dir / filename
        if not product_id or not image_path.is_file():
            continue
        entry = existing.setdefault(product_id, {'primary': None, 'alternates': []})
        mapping = {
            'originalFilename': filename,
            'assignedImagePath': row.get('Assigned image path', ''),
            'confidenceScore': int(row.get('Confidence score') or 0),
            'matchingMethod': row.get('Matching method', ''),
        }
        if row.get('Matching status') == 'primary':
            if entry['primary'] is None:
                entry['primary'] = mapping
        else:
            entry['alternates'].append(mapping)
        hashes.setdefault(file_digest(image_path), product_id)
    return existing, hashes


def group_unmatched_files(rows, image_dir, existing_hashes):
    groups = {}
    skipped_duplicates = []
    for row in rows:
        filename = row.get('Original filename', '')
        path = image_dir / filename
        if not filename or not path.is_file():
            raise FileNotFoundError(f'Unmatched manifest references a missing image: {path}')
        digest = file_digest(path)
        if digest in existing_hashes:
            skipped_duplicates.append({
                'originalFilename': filename,
                'duplicateOfProductId': existing_hashes[digest],
            })
            continue
        group = groups.setdefault(digest, {'digest': digest, 'rows': [], 'path': path})
        group['rows'].append(row)

    for group in groups.values():
        group['rows'].sort(
            key=lambda row: (
                bool(re.search(r'-\d+$', Path(row['Original filename']).stem)),
                row['Original filename'].casefold(),
            )
        )
        group['representative'] = group['rows'][0]
    return list(groups.values()), skipped_duplicates


def write_review(path, rows):
    fields = [
        'Original filename',
        'Duplicate filenames',
        'OCR text',
        'Suggested flavours',
        'Suggested product IDs',
        'Top match score',
        'Runner-up score',
        'Status',
        'Review reason',
    ]
    with path.open('w', encoding='utf-8-sig', newline='') as file:
        writer = csv.DictWriter(file, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def main():
    parser = argparse.ArgumentParser(
        description='OCR existing unmatched Monster images and create a conservative product-ID map.'
    )
    parser.add_argument('--image-dir', type=Path, default=DEFAULT_IMAGE_DIR)
    parser.add_argument('--unmatched-csv', type=Path, default=DEFAULT_UNMATCHED_CSV)
    parser.add_argument('--existing-report', type=Path, default=DEFAULT_EXISTING_REPORT)
    parser.add_argument('--map-output', type=Path, default=DEFAULT_MAP_PATH)
    parser.add_argument('--review-output', type=Path, default=DEFAULT_REVIEW_PATH)
    args = parser.parse_args()

    image_dir = args.image_dir.resolve()
    executable = find_tesseract()
    products = export_products()
    product_ids = {product['id'] for product in products}
    existing, existing_hashes = load_existing_mappings(args.existing_report, image_dir)
    groups, skipped_duplicates = group_unmatched_files(
        read_csv(args.unmatched_csv),
        image_dir,
        existing_hashes,
    )
    map_data = {
        'schemaVersion': 1,
        'generatedAt': datetime.now(timezone.utc).isoformat(),
        'sourceManifest': str(args.unmatched_csv.name),
        'existingMappingsPreserved': True,
        'existingMappingCount': sum(
            1 + len(entry['alternates'])
            for entry in existing.values()
            if entry['primary'] is not None
        ),
        'newMatchCount': 0,
        'productImages': existing,
        'newMatches': [],
        'skippedDuplicateFiles': skipped_duplicates,
    }
    review_rows = []
    matched_hashes = set()

    with tempfile.TemporaryDirectory(prefix='monster-vault-ocr-') as temp_dir:
        for index, group in enumerate(groups):
            representative = group['representative']
            filename = representative['Original filename']
            image_path = group['path']
            try:
                ocr = load_tesseract_words(image_path, executable, temp_dir, index)
            except UnidentifiedImageError:
                ocr = {'text': '', 'words': {}, 'mean_confidence': 0}
                unreadable_reason = 'Unsupported image format; no OCR text was available.'
            except OSError as error:
                ocr = {'text': '', 'words': {}, 'mean_confidence': 0}
                unreadable_reason = f'Image could not be decoded for OCR: {error}'
            else:
                unreadable_reason = ''

            candidates = score_products(products, ocr['words'], set(existing))
            top = candidates[0] if candidates else None
            runner_up = candidates[1] if len(candidates) > 1 else None
            top_score = top['score'] if top else 0
            runner_score = runner_up['score'] if runner_up else 0
            margin = top_score - runner_score
            can_auto_assign = bool(
                top
                and top_score >= AUTO_MATCH_THRESHOLD
                and margin >= MINIMUM_MATCH_MARGIN
                and top['meanMatchedConfidence'] >= 30
                and top['minimumMatchedConfidence'] >= 30
                and not (
                    len(top['identityTokens']) == 1
                    and top['identityTokens'][0] in AMBIGUOUS_SINGLE_TOKEN_IDENTITIES
                    and not {
                        'hard',
                        'tea',
                        'alc',
                        'abv',
                        'alcohol',
                        'alcoholic',
                    }.intersection(ocr['words'])
                )
            )

            if can_auto_assign:
                product = top['product']
                product_id = product['id']
                if product_id not in product_ids:
                    raise ValueError(f'OCR match used an unknown product ID: {product_id}')
                if group['digest'] in matched_hashes:
                    raise ValueError(f'The same image digest was matched more than once: {filename}')
                matched_hashes.add(group['digest'])

                entry = existing.setdefault(product_id, {'primary': None, 'alternates': []})
                record = {
                    'originalFilename': filename,
                    'ocrText': ocr['text'],
                    'confidenceScore': top_score,
                    'meanMatchedOcrConfidence': top['meanMatchedConfidence'],
                    'matchingMethod': 'Local Tesseract OCR + unique product-name/flavour match',
                    'duplicateFilenames': [
                        row['Original filename']
                        for row in group['rows'][1:]
                    ],
                }
                if entry['primary'] is None:
                    entry['primary'] = {
                        'originalFilename': filename,
                        'assignedImagePath': None,
                        'confidenceScore': top_score,
                        'matchingMethod': record['matchingMethod'],
                    }
                    record['role'] = 'primary'
                else:
                    entry['alternates'].append({
                        'originalFilename': filename,
                        'assignedImagePath': None,
                        'confidenceScore': top_score,
                        'matchingMethod': record['matchingMethod'],
                    })
                    record['role'] = 'alternate'
                map_data['newMatches'].append({
                    'productId': product_id,
                    'productName': product['name'],
                    **record,
                })
                continue

            suggestions = candidates[:3]
            if not suggestions:
                suggestions = score_products(
                    products,
                    ocr['words'],
                    set(existing),
                    include_conflicts=True,
                )[:3]
            reported_top_score = suggestions[0]['score'] if suggestions else top_score
            reported_runner_score = (
                suggestions[1]['score'] if len(suggestions) > 1 else runner_score
            )
            if unreadable_reason:
                reason = unreadable_reason
                status = 'unreadable'
            elif not ocr['words']:
                reason = 'OCR did not detect readable product or flavour text.'
                status = 'unmatched'
            elif suggestions and suggestions[0]['familyConflict'] and not top:
                reason = (
                    'Potential name match conflicts with detected product-family '
                    'or alcohol-strength evidence; verify before assigning.'
                )
                status = 'ambiguous'
            elif top and top_score >= AUTO_MATCH_THRESHOLD and margin < MINIMUM_MATCH_MARGIN:
                reason = 'Another product match scored too closely to assign safely.'
                status = 'ambiguous'
            elif top and top_score >= AUTO_MATCH_THRESHOLD:
                reason = (
                    'The product-name score was high, but supporting OCR confidence '
                    'or name specificity was insufficient for automatic assignment.'
                )
                status = 'ambiguous'
            else:
                reason = 'No unique flavour match reached the high-confidence threshold.'
                status = 'unmatched'

            review_rows.append({
                'Original filename': filename,
                'Duplicate filenames': ' | '.join(
                    row['Original filename'] for row in group['rows'][1:]
                ),
                'OCR text': ocr['text'],
                'Suggested flavours': ' | '.join(
                    candidate['product']['name'] for candidate in suggestions
                ),
                'Suggested product IDs': ' | '.join(
                    candidate['product']['id'] for candidate in suggestions
                ),
                'Top match score': reported_top_score,
                'Runner-up score': reported_runner_score,
                'Status': status,
                'Review reason': reason,
            })

    map_data['newMatchCount'] = len(map_data['newMatches'])
    args.map_output.write_text(
        json.dumps(map_data, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
    write_review(args.review_output, review_rows)

    print(f'Unmatched manifest rows: {sum(len(group["rows"]) for group in groups) + len(skipped_duplicates)}')
    print(f'Unique images available for OCR: {len(groups)}')
    print(f'Existing successful mappings preserved: {map_data["existingMappingCount"]}')
    print(f'New images assigned: {map_data["newMatchCount"]}')
    print(f'Remaining unique images for review: {len(review_rows)}')
    print(f'Existing-image duplicate files skipped: {len(skipped_duplicates)}')
    for match in map_data['newMatches']:
        print(
            f'  {match["originalFilename"]} -> {match["productName"]} '
            f'[{match["productId"]}] ({match["confidenceScore"]}%)'
        )
    print(f'Wrote {args.map_output}')
    print(f'Wrote {args.review_output}')


if __name__ == '__main__':
    main()
