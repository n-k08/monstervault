import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Archive,
  Check,
  ChevronDown,
  Download,
  Eye,
  FileImage,
  FolderOpen,
  Image as ImageIcon,
  Link2,
  LoaderCircle,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCollection } from '../context/CollectionContext';
import { useImageLibrary, useProductImage, useStoredImageUrl } from '../context/ImageLibraryContext';
import { useAuth } from '../context/AuthContext';
import type { ManagedImageMetadata, ProductImageMapping } from '../types/imageLibrary';
import type { MonsterProduct } from '../types/monster';
import {
  extractZipImageFiles,
  getImageMimeType,
  prepareImageFile,
  type PreparedImage,
} from '../utils/imageFiles';
import {
  createImageDatabaseBackup,
  createImageManifest,
  createImageMappingExport,
  parseImageMappingExport,
} from '../utils/imageLibraryTransfer';

type ProductFilter = 'all' | 'missing' | 'assigned' | 'india' | 'international' | 'discontinued';
type ImageFilter = 'all' | 'unassigned' | 'assigned';

interface AssignmentTarget {
  imageId: string;
  productId: string;
  mode: 'primary' | 'alternate';
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ProductRow({
  product,
  mapping,
  selected,
  onSelect,
  onDropImage,
  assignedAlternateCount,
}: {
  product: MonsterProduct;
  mapping?: ProductImageMapping;
  selected: boolean;
  onSelect: () => void;
  onDropImage: (event: DragEvent<HTMLDivElement>) => void;
  assignedAlternateCount: number;
}) {
  const imageUrl = useProductImage(product.id, product.image);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect();
        }
      }}
      onDragOver={event => event.preventDefault()}
      onDrop={onDropImage}
      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
        selected
          ? 'border-[#39FF14]/60 bg-[#39FF14]/[0.07]'
          : 'border-white/[0.07] bg-black/10 hover:border-white/[0.16]'
      }`}
    >
      <div className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-black/30">
        {imageUrl && failedUrl !== imageUrl ? (
          <img
            src={imageUrl}
            alt={product.name}
            className="h-full w-full object-contain"
            onError={() => setFailedUrl(imageUrl)}
          />
        ) : (
          <ImageIcon size={18} className="text-gray-600" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold text-white">{product.name}</p>
        <p className="mt-1 truncate text-[10px] text-gray-400">
          {product.category} · {product.region || product.countryAvailability}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {mapping?.primaryImageId ? (
            <span className="rounded-full bg-[#39FF14]/10 px-2 py-0.5 text-[9px] font-bold text-[#39FF14]">
              IMAGE ASSIGNED
            </span>
          ) : assignedAlternateCount > 0 ? (
            <span className="rounded-full bg-blue-400/10 px-2 py-0.5 text-[9px] font-bold text-blue-300">
              ALTERNATE ONLY
            </span>
          ) : product.image ? (
            <span className="rounded-full bg-blue-400/10 px-2 py-0.5 text-[9px] font-bold text-blue-300">
              CATALOGUE IMAGE
            </span>
          ) : (
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] font-bold text-gray-400">
              MISSING IMAGE
            </span>
          )}
          {assignedAlternateCount > 0 && (
            <span className="text-[9px] text-gray-500">{assignedAlternateCount} alternate</span>
          )}
          {product.discontinued && (
            <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold text-amber-300">
              DISCONTINUED
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function ImageTile({
  image,
  assignedProductName,
  selected,
  onSelect,
}: {
  image: ManagedImageMetadata;
  assignedProductName?: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const url = useStoredImageUrl(image.id);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  return (
    <button
      type="button"
      draggable
      onDragStart={event => event.dataTransfer.setData('text/monster-image-id', image.id)}
      onClick={onSelect}
      className={`group overflow-hidden rounded-xl border text-left transition ${
        selected
          ? 'border-[#39FF14] ring-1 ring-[#39FF14]/40'
          : 'border-white/[0.08] hover:border-white/25'
      }`}
      title={`Preview ${image.filename}`}
    >
      <div className="relative flex h-36 items-center justify-center bg-black/30 p-2">
        {url && failedUrl !== url ? (
          <img src={url} alt={image.filename} className="h-full w-full object-contain" onError={() => setFailedUrl(url)} />
        ) : (
          <ImageIcon size={26} className="text-gray-600" />
        )}
        <span className={`absolute right-2 top-2 rounded-full px-2 py-1 text-[8px] font-black ${
          assignedProductName ? 'bg-blue-500/20 text-blue-300' : 'bg-[#39FF14]/15 text-[#39FF14]'
        }`}>
          {assignedProductName ? 'ASSIGNED' : 'UNASSIGNED'}
        </span>
        <span className="absolute bottom-2 right-2 rounded-lg bg-black/70 p-1.5 text-white opacity-0 transition group-hover:opacity-100">
          <Eye size={14} />
        </span>
      </div>
      <div className="space-y-1 p-2.5">
        <p className="truncate text-[10px] font-bold text-gray-200" title={image.filename}>{image.filename}</p>
        <p className="text-[9px] text-gray-500">{image.width} × {image.height} · {formatBytes(image.size)}</p>
        {assignedProductName && (
          <p className="truncate text-[9px] text-blue-300" title={assignedProductName}>{assignedProductName}</p>
        )}
      </div>
    </button>
  );
}

function PreviewModal({
  image,
  url,
  assignedProductName,
  isPending,
  onClose,
  onAssign,
  onReplace,
  onRemove,
  onDelete,
  onRemovePending,
}: {
  image: ManagedImageMetadata;
  url: string | null;
  assignedProductName?: string;
  isPending: boolean;
  onClose: () => void;
  onAssign: () => void;
  onReplace: () => void;
  onRemove: () => void;
  onDelete: () => void;
  onRemovePending: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`Image preview: ${image.filename}`}
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#151a1e] shadow-2xl"
        onMouseDown={event => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-white/[0.08] p-4">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-black text-white">{image.filename}</h2>
            <p className="mt-1 text-[10px] text-gray-400">
              {image.width} × {image.height} · {formatBytes(image.size)} · {image.mimeType}
            </p>
            {assignedProductName && <p className="mt-1 text-[10px] text-[#39FF14]">Assigned to {assignedProductName}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white" aria-label="Close preview">
            <X size={18} />
          </button>
        </header>
        <div className="flex min-h-32 flex-1 items-center justify-center overflow-hidden bg-black/30 p-4">
          {url ? (
            <img src={url} alt={image.filename} className="max-h-full max-w-full object-contain" />
          ) : (
            <LoaderCircle className="animate-spin text-[#39FF14]" />
          )}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 border-t border-white/[0.08] p-4">
          <button type="button" disabled={isPending} onClick={onAssign} className="flex items-center gap-2 rounded-lg bg-[#39FF14] px-3 py-2 text-[10px] font-black text-black disabled:opacity-40">
            <Link2 size={14} /> ASSIGN TO PRODUCT
          </button>
          <button type="button" disabled={isPending || !assignedProductName} onClick={onReplace} className="rounded-lg border border-blue-400/30 px-3 py-2 text-[10px] font-bold text-blue-300 disabled:opacity-40">
            REPLACE IMAGE
          </button>
          <button type="button" disabled={isPending || !assignedProductName} onClick={onRemove} className="rounded-lg border border-amber-400/30 px-3 py-2 text-[10px] font-bold text-amber-300 disabled:opacity-40">
            REMOVE ASSIGNMENT
          </button>
          {isPending ? (
            <button type="button" onClick={onRemovePending} className="ml-auto rounded-lg border border-red-400/30 px-3 py-2 text-[10px] font-bold text-red-300">
              REMOVE FROM IMPORT
            </button>
          ) : (
            <button type="button" onClick={onDelete} className="ml-auto flex items-center gap-1.5 rounded-lg border border-red-400/30 px-3 py-2 text-[10px] font-bold text-red-300">
              <Trash2 size={13} /> DELETE IMAGE
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

export default function ImageManager() {
  const { getAllProducts } = useCollection();
  const { configured } = useAuth();
  const products = getAllProducts();
  const {
    images,
    mappings,
    loading,
    error: libraryError,
    clearError,
    importImages,
    assignImage,
    removeAssignment,
    deleteImage,
    restoreMappings,
    publishLocalLibrary,
  } = useImageLibrary();

  const [productQuery, setProductQuery] = useState('');
  const [imageQuery, setImageQuery] = useState('');
  const [productFilter, setProductFilter] = useState<ProductFilter>('all');
  const [imageFilter, setImageFilter] = useState<ImageFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedImageId, setSelectedImageId] = useState('');
  const [previewImageId, setPreviewImageId] = useState('');
  const [assignmentTarget, setAssignmentTarget] = useState<AssignmentTarget | null>(null);
  const [replacementProductId, setReplacementProductId] = useState('');
  const [preparedImages, setPreparedImages] = useState<PreparedImage[]>([]);
  const [productLimit, setProductLimit] = useState(80);
  const [imageLimit, setImageLimit] = useState(60);
  const [preparedLimit, setPreparedLimit] = useState(48);
  const [importFailures, setImportFailures] = useState<string[]>([]);
  const [mappingRestore, setMappingRestore] = useState<{ mappings: ProductImageMapping[]; warnings: string[] } | null>(null);
  const [actionError, setActionError] = useState('');
  const [isPreparing, setIsPreparing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishProgress, setPublishProgress] = useState<{ completed: number; total: number } | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const mappingInputRef = useRef<HTMLInputElement>(null);
  const preparedImagesRef = useRef<PreparedImage[]>([]);

  useEffect(() => {
    folderInputRef.current?.setAttribute('webkitdirectory', '');
    folderInputRef.current?.setAttribute('directory', '');
  }, []);

  useEffect(() => {
    const activeIds = new Set(preparedImages.map(image => image.metadata.id));
    for (const previous of preparedImagesRef.current) {
      if (!activeIds.has(previous.metadata.id)) URL.revokeObjectURL(previous.previewUrl);
    }
    preparedImagesRef.current = preparedImages;
  }, [preparedImages]);

  useEffect(() => () => {
    preparedImagesRef.current.forEach(image => URL.revokeObjectURL(image.previewUrl));
  }, []);

  const productById = useMemo(() => new Map(products.map(product => [product.id, product])), [products]);
  const imageById = useMemo(() => new Map(images.map(image => [image.id, image])), [images]);
  const assignmentByImageId = useMemo(() => {
    const assigned = new Map<string, string>();
    for (const mapping of Object.values(mappings)) {
      if (mapping.primaryImageId) assigned.set(mapping.primaryImageId, mapping.productId);
      for (const imageId of mapping.alternateImageIds) assigned.set(imageId, mapping.productId);
    }
    return assigned;
  }, [mappings]);
  const categories = useMemo(
    () => [...new Set(products.map(product => product.category))].sort(),
    [products],
  );
  const productNames = useMemo(
    () => new Map(products.map(product => [product.id, product.name])),
    [products],
  );

  const productHasImage = (product: MonsterProduct) =>
    Boolean(
      mappings[product.id]?.primaryImageId ||
      mappings[product.id]?.alternateImageIds.length ||
      product.image,
    );
  const productsWithImages = products.filter(productHasImage).length;
  const completion = products.length
    ? Number(((productsWithImages / products.length) * 100).toFixed(1))
    : 0;
  const unassignedCount = images.filter(image => !assignmentByImageId.has(image.id)).length;

  const filteredProducts = products.filter(product => {
    const query = productQuery.trim().toLowerCase();
    if (query && ![
      product.name,
      product.id,
      product.category,
      product.region,
      ...product.aliases,
    ].some(value => value?.toLowerCase().includes(query))) return false;
    if (categoryFilter !== 'all' && product.category !== categoryFilter) return false;
    if (productFilter === 'missing' && productHasImage(product)) return false;
    if (productFilter === 'assigned' && !productHasImage(product)) return false;
    if (productFilter === 'india' && product.countryAvailability !== 'India') return false;
    if (productFilter === 'international' && product.countryAvailability !== 'International') return false;
    if (productFilter === 'discontinued' && !product.discontinued) return false;
    return true;
  });

  const filteredImages = images.filter(image => {
    const assigned = assignmentByImageId.has(image.id);
    const query = imageQuery.trim().toLowerCase();
    if (query && !`${image.filename} ${image.relativePath ?? ''}`.toLowerCase().includes(query)) return false;
    if (imageFilter === 'unassigned' && assigned) return false;
    if (imageFilter === 'assigned' && !assigned) return false;
    return true;
  });

  const selectedProduct = productById.get(selectedProductId);
  const pendingPreview = preparedImages.find(image => image.metadata.id === previewImageId);
  const storedPreview = imageById.get(previewImageId);
  const previewMetadata = pendingPreview?.metadata ?? storedPreview;
  const storedPreviewUrl = useStoredImageUrl(storedPreview?.id);
  const previewUrl = pendingPreview?.previewUrl ?? storedPreviewUrl;
  const previewAssignedProductId = storedPreview ? assignmentByImageId.get(storedPreview.id) : undefined;
  const previewAssignedProductName = previewAssignedProductId ? productNames.get(previewAssignedProductId) : undefined;

  const stageFiles = async (files: Array<{ file: File; relativePath?: string }>) => {
    setIsPreparing(true);
    setActionError('');
    const prepared: PreparedImage[] = [];
    const failures: string[] = [];
    try {
      for (const entry of files) {
        if (!getImageMimeType(entry.file.name)) {
          failures.push(`${entry.relativePath || entry.file.name}: unsupported format.`);
          continue;
        }
        try {
          prepared.push(await prepareImageFile(entry.file, entry.relativePath));
        } catch (error) {
          failures.push(`${entry.relativePath || entry.file.name}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      setPreparedImages(current => [...current, ...prepared]);
      setImportFailures(current => [...current, ...failures]);
    } finally {
      setIsPreparing(false);
    }
  };

  const handleImageFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    const isFolder = event.currentTarget.hasAttribute('webkitdirectory');
    event.currentTarget.value = '';
    void stageFiles(files.map(file => ({
      file,
      ...(isFolder && file.webkitRelativePath ? { relativePath: file.webkitRelativePath } : {}),
    })));
  };

  const handleZipFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setIsPreparing(true);
    setActionError('');
    try {
      const entries = await extractZipImageFiles(file);
      if (entries.length === 0) {
        setImportFailures(current => [...current, `${file.name}: no supported image files found in the ZIP.`]);
      } else {
        await stageFiles(entries);
      }
    } catch (error) {
      setActionError(`Could not read ${file.name}: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setIsPreparing(false);
    }
  };

  const savePreparedImages = async () => {
    if (!preparedImages.length) return;
    setIsSaving(true);
    setActionError('');
    try {
      await importImages(preparedImages.map(({ metadata, file }) => ({ metadata, blob: file })));
      setPreparedImages([]);
      setImportFailures([]);
    } catch (error) {
      setActionError(`Could not save imported images: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setIsSaving(false);
    }
  };

  const beginAssignment = (imageId: string, preferredProductId = selectedProductId) => {
    setSelectedImageId(imageId);
    setAssignmentTarget({
      imageId,
      productId: preferredProductId,
      mode: 'primary',
    });
  };

  const confirmImageAssignment = async () => {
    if (!assignmentTarget?.productId) {
      setActionError('Choose a product before assigning the image.');
      return;
    }
    setActionError('');
    try {
      await assignImage(assignmentTarget.productId, assignmentTarget.imageId, assignmentTarget.mode);
      setSelectedProductId(assignmentTarget.productId);
      setSelectedImageId('');
      setAssignmentTarget(null);
      setReplacementProductId('');
    } catch (error) {
      setActionError(`Image assignment failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const handleProductDrop = (productId: string, event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const imageId = event.dataTransfer.getData('text/monster-image-id');
    if (imageId && imageById.has(imageId)) {
      setSelectedProductId(productId);
      beginAssignment(imageId, productId);
    }
  };

  const handleDeleteImage = async (image: ManagedImageMetadata) => {
    if (!window.confirm(`Remove "${image.filename}" and its assignment from the shared image library for everyone? Its prior metadata remains in Updates.`)) return;
    setActionError('');
    try {
      await deleteImage(image.id);
      if (previewImageId === image.id) setPreviewImageId('');
      if (selectedImageId === image.id) setSelectedImageId('');
    } catch (error) {
      setActionError(`Could not delete ${image.filename}: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const publishExistingLibrary = async () => {
    if (!window.confirm('Upload the images and assignments currently stored in this browser to shared Supabase storage? This will make them visible to everyone.')) {
      return;
    }
    setIsPublishing(true);
    setPublishProgress({ completed: 0, total: images.length });
    setActionError('');
    try {
      const result = await publishLocalLibrary((completed, total) => {
        setPublishProgress({ completed, total });
      });
      window.alert(`Published ${result.images} images and ${result.mappings} product assignments for everyone.`);
    } catch (error) {
      setActionError(`Could not publish the existing image library: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setIsPublishing(false);
      setPublishProgress(null);
    }
  };

  const handleRemoveAssignment = async (imageId: string) => {
    const productId = assignmentByImageId.get(imageId);
    if (!productId) return;
    const productName = productNames.get(productId) ?? productId;
    if (!window.confirm(`Remove this image assignment from ${productName}? The image file will remain in the library.`)) return;
    setActionError('');
    try {
      await removeAssignment(productId, imageId);
    } catch (error) {
      setActionError(`Could not remove the assignment: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const exportMapping = () => {
    const mapping = createImageMappingExport(images, Object.values(mappings));
    downloadBlob(
      new Blob([JSON.stringify(mapping, null, 2)], { type: 'application/json' }),
      `monster-vault-image-mapping-${new Date().toISOString().slice(0, 10)}.json`,
    );
  };

  const exportManifest = () => {
    const manifest = createImageManifest(images, Object.values(mappings), productNames);
    downloadBlob(
      new Blob([manifest], { type: 'application/json' }),
      `monster-vault-image-manifest-${new Date().toISOString().slice(0, 10)}.json`,
    );
  };

  const exportBackup = async () => {
    setIsExporting(true);
    setActionError('');
    try {
      const backup = await createImageDatabaseBackup(images, Object.values(mappings), productNames);
      downloadBlob(backup, `monster-vault-image-database-${new Date().toISOString().slice(0, 10)}.zip`);
    } catch (error) {
      setActionError(`Could not create image backup: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleMappingImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setActionError('');
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const result = parseImageMappingExport(parsed, images, new Set(products.map(product => product.id)));
      if (!result.mappings.length) {
        setActionError(`No usable mappings found in ${file.name}. Import the referenced images first.`);
        return;
      }
      setMappingRestore(result);
    } catch (error) {
      setActionError(`Could not read mapping file: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const confirmMappingRestore = async () => {
    if (!mappingRestore) return;
    setIsRestoring(true);
    setActionError('');
    try {
      await restoreMappings(mappingRestore.mappings);
      setMappingRestore(null);
    } catch (error) {
      setActionError(`Could not restore image mapping: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setIsRestoring(false);
    }
  };

  const beginReplacement = () => {
    if (!previewAssignedProductId) return;
    setSelectedProductId(previewAssignedProductId);
    setReplacementProductId(previewAssignedProductId);
    setImageFilter('unassigned');
    setPreviewImageId('');
    setSelectedImageId('');
  };

  const removePendingImage = (imageId: string) => {
    setPreparedImages(current => current.filter(image => image.metadata.id !== imageId));
    setPreviewImageId('');
  };

  const assignedProductNameFor = (imageId: string) => {
    const productId = assignmentByImageId.get(imageId);
    return productId ? productNames.get(productId) ?? productId : undefined;
  };

  return (
    <div className="space-y-5 pb-10">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 text-[10px] font-black tracking-[0.25em] text-[#39FF14]">ADMIN / SHARED LIBRARY</p>
          <h1 className="flex items-center gap-2 text-2xl font-black text-white sm:text-3xl">
            <ImageIcon size={26} className="text-[#39FF14]" /> IMAGE PAIRING MANAGER
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-gray-400">
            Match can photos to stable catalogue IDs. New imports and assignments sync through Supabase for all visitors; original filenames are preserved.
          </p>
        </div>
      </header>

      {configured && (
        <section className="flex flex-col gap-3 rounded-2xl border border-[#39FF14]/20 bg-[#39FF14]/[0.035] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xs font-black text-white">PUBLISH EXISTING LOCAL IMAGES</h2>
            <p className="mt-1 text-[10px] leading-relaxed text-gray-400">
              Upload images already stored in this browser’s IndexedDB, plus their assignments, so other devices can see them.
            </p>
            {publishProgress && (
              <p role="status" className="mt-2 text-[10px] font-bold text-[#39FF14]">
                Uploading {publishProgress.completed} / {publishProgress.total} images…
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={isPublishing || loading || images.length === 0}
            onClick={() => { void publishExistingLibrary(); }}
            className="shrink-0 rounded-lg bg-[#39FF14] px-4 py-2.5 text-[10px] font-black text-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isPublishing ? 'PUBLISHING…' : 'PUBLISH EXISTING LIBRARY'}
          </button>
        </section>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[
          { label: 'TOTAL PRODUCTS', value: products.length },
          { label: 'PRODUCTS WITH IMAGES', value: `${productsWithImages} / ${products.length}` },
          { label: 'MISSING IMAGES', value: Math.max(0, products.length - productsWithImages) },
          { label: 'IMPORTED IMAGES', value: images.length },
          { label: 'UNASSIGNED IMAGES', value: unassignedCount },
          { label: 'COMPLETION', value: `${completion}%` },
        ].map(stat => (
          <div key={stat.label} className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
            <p className="text-[8px] font-black tracking-wider text-gray-500">{stat.label}</p>
            <p className="mt-1.5 text-xl font-black text-white">{stat.value}</p>
            {stat.label === 'COMPLETION' && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                <div className="h-full rounded-full bg-[#39FF14] transition-all" style={{ width: `${completion}%` }} />
              </div>
            )}
          </div>
        ))}
      </section>

      {(libraryError || actionError) && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/[0.08] p-3 text-xs text-red-200">
          <span>{actionError || libraryError}</span>
          <button type="button" onClick={() => { setActionError(''); clearError(); }} className="shrink-0 rounded p-1 hover:bg-red-500/10" aria-label="Dismiss error">
            <X size={14} />
          </button>
        </div>
      )}

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111619]">
          <div className="border-b border-white/[0.07] p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-white">MONSTER PRODUCTS</h2>
                <p className="mt-0.5 text-[10px] text-gray-500">{filteredProducts.length} of {products.length} products · drop an image here to pair it</p>
              </div>
              <span className="rounded-lg bg-white/[0.05] px-2 py-1 text-[9px] font-mono text-gray-400">{filteredProducts.length}</span>
            </div>
            <label className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-black/20 px-3 py-2">
              <Search size={14} className="text-gray-500" />
              <input value={productQuery} onChange={event => { setProductQuery(event.target.value); setProductLimit(80); }} placeholder="Search name, ID, alias, region..." className="w-full bg-transparent text-xs text-white outline-none placeholder:text-gray-600" />
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="relative">
                <select value={productFilter} onChange={event => { setProductFilter(event.target.value as ProductFilter); setProductLimit(80); }} className="w-full appearance-none rounded-lg border border-white/[0.08] bg-[#171d20] px-2.5 py-2 pr-7 text-[10px] text-gray-300 outline-none">
                  <option value="all">All products</option>
                  <option value="missing">Missing images</option>
                  <option value="assigned">Images assigned</option>
                  <option value="india">India products</option>
                  <option value="international">International products</option>
                  <option value="discontinued">Discontinued products</option>
                </select>
                <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-2.5 text-gray-500" />
              </label>
              <label className="relative">
                <select value={categoryFilter} onChange={event => { setCategoryFilter(event.target.value); setProductLimit(80); }} className="w-full appearance-none rounded-lg border border-white/[0.08] bg-[#171d20] px-2.5 py-2 pr-7 text-[10px] text-gray-300 outline-none">
                  <option value="all">All categories</option>
                  {categories.map(category => <option key={category} value={category}>{category}</option>)}
                </select>
                <ChevronDown size={12} className="pointer-events-none absolute right-2.5 top-2.5 text-gray-500" />
              </label>
            </div>
          </div>

          {replacementProductId && (
            <div className="flex items-center justify-between gap-2 border-b border-blue-400/20 bg-blue-400/[0.06] px-4 py-2 text-[10px] text-blue-200">
              <span>Select an unassigned image to replace the primary image for {productNames.get(replacementProductId) ?? replacementProductId}.</span>
              <button type="button" onClick={() => setReplacementProductId('')} className="font-bold">Cancel</button>
            </div>
          )}

          {selectedProduct && (
            <div className="flex items-center justify-between gap-2 border-b border-[#39FF14]/15 bg-[#39FF14]/[0.04] px-4 py-2 text-[10px] text-[#b8ffad]">
              <span>Selected product: <strong>{selectedProduct.name}</strong></span>
              <button type="button" onClick={() => setSelectedProductId('')} className="rounded p-1 hover:bg-white/5" aria-label="Clear selected product"><X size={13} /></button>
            </div>
          )}

          <div className="max-h-[650px] space-y-2 overflow-y-auto p-3">
            {filteredProducts.slice(0, productLimit).map(product => (
              <ProductRow
                key={product.id}
                product={product}
                mapping={mappings[product.id]}
                selected={selectedProductId === product.id}
                assignedAlternateCount={mappings[product.id]?.alternateImageIds.length ?? 0}
                onSelect={() => setSelectedProductId(product.id)}
                onDropImage={event => handleProductDrop(product.id, event)}
              />
            ))}
            {!filteredProducts.length && <p className="p-6 text-center text-xs text-gray-500">No products match these filters.</p>}
            {filteredProducts.length > productLimit && (
              <button type="button" onClick={() => setProductLimit(limit => limit + 80)} className="w-full rounded-lg border border-white/[0.08] py-2.5 text-[10px] font-bold text-gray-400 hover:border-white/20 hover:text-white">
                SHOW 80 MORE ({filteredProducts.length - productLimit} remaining)
              </button>
            )}
          </div>
        </div>

        <div className="min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111619]">
          <div className="border-b border-white/[0.07] p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-white">IMAGE LIBRARY</h2>
                <p className="mt-0.5 text-[10px] text-gray-500">{filteredImages.length} shown · shared files in Supabase, browser cache in IndexedDB</p>
              </div>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => imageInputRef.current?.click()} className="rounded-lg bg-[#39FF14] p-2 text-black" title="Import image files"><Upload size={15} /></button>
                <button type="button" onClick={() => zipInputRef.current?.click()} className="rounded-lg border border-white/10 bg-white/[0.04] p-2 text-gray-300 hover:text-white" title="Import ZIP"><Archive size={15} /></button>
                <button type="button" onClick={() => folderInputRef.current?.click()} className="rounded-lg border border-white/10 bg-white/[0.04] p-2 text-gray-300 hover:text-white" title="Import folder"><FolderOpen size={15} /></button>
              </div>
            </div>
            <label className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-black/20 px-3 py-2">
              <Search size={14} className="text-gray-500" />
              <input value={imageQuery} onChange={event => { setImageQuery(event.target.value); setImageLimit(60); }} placeholder="Search original filenames..." className="w-full bg-transparent text-xs text-white outline-none placeholder:text-gray-600" />
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {([
                ['all', 'All images'],
                ['unassigned', `Unassigned (${unassignedCount})`],
                ['assigned', 'Assigned'],
              ] as const).map(([value, label]) => (
                <button key={value} type="button" onClick={() => { setImageFilter(value); setImageLimit(60); }} className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${imageFilter === value ? 'bg-[#39FF14]/15 text-[#39FF14]' : 'bg-white/[0.04] text-gray-400 hover:text-white'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <input ref={imageInputRef} type="file" multiple accept=".png,.jpg,.jpeg,.webp,.avif,image/png,image/jpeg,image/webp,image/avif" className="hidden" onChange={handleImageFiles} />
          <input ref={zipInputRef} type="file" accept=".zip,application/zip" className="hidden" onChange={event => { void handleZipFile(event); }} />
          <input ref={folderInputRef} type="file" multiple accept=".png,.jpg,.jpeg,.webp,.avif,image/png,image/jpeg,image/webp,image/avif" className="hidden" onChange={handleImageFiles} />

          <div className="max-h-[650px] overflow-y-auto p-3">
            {loading ? (
              <div className="flex justify-center p-10"><LoaderCircle className="animate-spin text-[#39FF14]" /></div>
            ) : filteredImages.length ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {filteredImages.slice(0, imageLimit).map(image => (
                  <ImageTile
                    key={image.id}
                    image={image}
                    assignedProductName={assignedProductNameFor(image.id)}
                    selected={selectedImageId === image.id}
                    onSelect={() => { setSelectedImageId(image.id); setPreviewImageId(image.id); }}
                  />
                ))}
                {filteredImages.length > imageLimit && (
                  <button type="button" onClick={() => setImageLimit(limit => limit + 60)} className="col-span-full rounded-lg border border-white/[0.08] py-2.5 text-[10px] font-bold text-gray-400 hover:border-white/20 hover:text-white">
                    SHOW 60 MORE ({filteredImages.length - imageLimit} remaining)
                  </button>
                )}
              </div>
            ) : (
              <div className="flex min-h-48 flex-col items-center justify-center gap-2 text-center">
                <FileImage size={26} className="text-gray-600" />
                <p className="text-xs font-bold text-gray-300">{images.length ? 'No images match this view' : 'No images imported yet'}</p>
                <p className="max-w-xs text-[10px] text-gray-500">Import PNG, JPG, JPEG, WEBP, AVIF files, a ZIP archive, or a folder.</p>
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.07] p-3">
            <button
              type="button"
              disabled={!selectedImageId || !selectedProductId || isSaving}
              onClick={() => beginAssignment(selectedImageId)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#39FF14] px-4 py-3 text-[10px] font-black tracking-wider text-black transition disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Link2 size={14} /> ASSIGN SELECTED IMAGE
            </button>
            <p className="mt-2 text-center text-[9px] text-gray-500">
              Select a product and image, or drag an image onto a product card.
            </p>
          </div>
        </div>
      </section>

      {preparedImages.length > 0 && (
        <section className="rounded-2xl border border-[#39FF14]/20 bg-[#39FF14]/[0.025] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xs font-black text-white">IMPORT PREVIEW · {preparedImages.length} IMAGES</h2>
              <p className="mt-1 text-[10px] text-gray-400">Review thumbnails before saving. Original filenames are preserved.</p>
            </div>
            <button type="button" disabled={isSaving || isPreparing} onClick={() => { void savePreparedImages(); }} className="flex items-center justify-center gap-2 rounded-lg bg-[#39FF14] px-4 py-2.5 text-[10px] font-black text-black disabled:opacity-50">
              {isSaving ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}
              {isSaving ? 'SAVING...' : `SAVE ${preparedImages.length} IMAGES`}
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {preparedImages.slice(0, preparedLimit).map(image => (
              <button key={image.metadata.id} type="button" onClick={() => setPreviewImageId(image.metadata.id)} className="overflow-hidden rounded-lg border border-white/[0.08] text-left hover:border-[#39FF14]/40">
                <img src={image.previewUrl} alt={image.metadata.filename} className="h-24 w-full bg-black/30 object-contain p-1" />
                <span className="block truncate px-2 py-1.5 text-[9px] text-gray-300" title={image.metadata.filename}>{image.metadata.filename}</span>
              </button>
            ))}
          </div>
          {preparedImages.length > preparedLimit && (
            <button type="button" onClick={() => setPreparedLimit(limit => Math.min(limit + 48, preparedImages.length))} className="mt-3 w-full rounded-lg border border-white/[0.08] py-2 text-[10px] font-bold text-gray-400 hover:text-white">
              SHOW NEXT {Math.min(48, preparedImages.length - preparedLimit)} PREVIEWS
            </button>
          )}
        </section>
      )}

      {importFailures.length > 0 && (
        <details className="rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-3">
          <summary className="cursor-pointer text-[10px] font-bold text-amber-200">{importFailures.length} files skipped or not previewable</summary>
          <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-[9px] text-amber-100/70">
            {importFailures.map((failure, index) => <li key={`${failure}-${index}`}>{failure}</li>)}
          </ul>
        </details>
      )}

      {isPreparing && (
        <div role="status" className="fixed bottom-20 right-4 z-40 flex items-center gap-2 rounded-xl border border-[#39FF14]/20 bg-[#151a1e] px-4 py-3 text-[10px] font-bold text-white shadow-xl">
          <LoaderCircle size={14} className="animate-spin text-[#39FF14]" /> Preparing image previews…
        </div>
      )}

      <section className="rounded-2xl border border-white/[0.08] bg-[#111619] p-4">
        <div className="mb-3">
          <h2 className="text-xs font-black text-white">EXPORT & RESTORE</h2>
          <p className="mt-1 text-[10px] text-gray-500">Export mappings or back up shared image binaries and metadata. IndexedDB remains a local cache for this browser.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={exportMapping} className="flex items-center gap-2 rounded-lg border border-[#39FF14]/25 bg-[#39FF14]/[0.06] px-3 py-2.5 text-[9px] font-black text-[#39FF14]"><Download size={13} /> EXPORT IMAGE MAPPING</button>
          <button type="button" onClick={exportManifest} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[9px] font-black text-gray-300"><Download size={13} /> EXPORT IMAGE MANIFEST</button>
          <button type="button" disabled={isExporting} onClick={() => { void exportBackup(); }} className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-[9px] font-black text-gray-300 disabled:opacity-50">
            {isExporting ? <LoaderCircle size={13} className="animate-spin" /> : <Archive size={13} />}
            {isExporting ? 'BUILDING BACKUP…' : 'BACKUP IMAGE DATABASE'}
          </button>
          <button type="button" onClick={() => mappingInputRef.current?.click()} className="flex items-center gap-2 rounded-lg border border-blue-400/25 bg-blue-400/[0.05] px-3 py-2.5 text-[9px] font-black text-blue-300"><Upload size={13} /> IMPORT MAPPING JSON</button>
          <input ref={mappingInputRef} type="file" accept=".json,application/json" className="hidden" onChange={event => { void handleMappingImport(event); }} />
        </div>
        <div className="mt-3 rounded-lg border border-white/[0.06] bg-black/15 p-3 text-[9px] leading-relaxed text-gray-500">
          Mapping restore replaces existing image assignments after confirmation; it never changes collection quantities, notes, ratings, dates, or personal photos.
        </div>
      </section>

      {previewMetadata && (
        <PreviewModal
          image={previewMetadata}
          url={previewUrl}
          assignedProductName={previewAssignedProductName}
          isPending={Boolean(pendingPreview)}
          onClose={() => setPreviewImageId('')}
          onAssign={() => {
            if (previewMetadata && !pendingPreview) {
              setPreviewImageId('');
              beginAssignment(previewMetadata.id);
            }
          }}
          onReplace={beginReplacement}
          onRemove={() => { void handleRemoveAssignment(previewMetadata.id); }}
          onDelete={() => { void handleDeleteImage(previewMetadata); }}
          onRemovePending={() => removePendingImage(previewMetadata.id)}
        />
      )}

      {assignmentTarget && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm" onMouseDown={() => setAssignmentTarget(null)}>
          <section role="dialog" aria-modal="true" aria-label="Confirm image assignment" className="max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#151a1e] p-5 shadow-2xl" onMouseDown={event => event.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-white">CONFIRM IMAGE PAIRING</h2>
              <button type="button" onClick={() => setAssignmentTarget(null)} className="rounded-lg p-1.5 text-gray-400 hover:bg-white/10" aria-label="Close pairing dialog"><X size={16} /></button>
            </div>
            <p className="mt-1 text-[10px] text-gray-400">Confirm the exact product and image; no match is inferred from filenames.</p>
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-black/20 p-3">
              <div className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-black/30">
                {selectedImageId ? <SelectedImagePreview imageId={selectedImageId} /> : <ImageIcon size={18} className="text-gray-600" />}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">{imageById.get(assignmentTarget.imageId)?.filename ?? 'Selected image'}</p>
                <p className="mt-1 text-[9px] text-gray-500">
                  Currently assigned to {assignedProductNameFor(assignmentTarget.imageId) ?? 'no product'}
                </p>
              </div>
            </div>
            <label className="mt-4 block text-[9px] font-bold uppercase tracking-wider text-gray-400">Product</label>
            <select value={assignmentTarget.productId} onChange={event => setAssignmentTarget({ ...assignmentTarget, productId: event.target.value })} className="mt-1 w-full rounded-lg border border-white/10 bg-[#0c1012] px-3 py-2.5 text-xs text-white outline-none focus:border-[#39FF14]/50">
              <option value="">Choose a product…</option>
              {products.map(product => <option key={product.id} value={product.id}>{product.name} · {product.category}</option>)}
            </select>
            <label className="mt-3 block text-[9px] font-bold uppercase tracking-wider text-gray-400">Assignment type</label>
            <select value={assignmentTarget.mode} onChange={event => setAssignmentTarget({ ...assignmentTarget, mode: event.target.value as AssignmentTarget['mode'] })} className="mt-1 w-full rounded-lg border border-white/10 bg-[#0c1012] px-3 py-2.5 text-xs text-white outline-none focus:border-[#39FF14]/50">
              <option value="primary">Primary can image</option>
              <option value="alternate">Alternate can design</option>
            </select>
            {assignmentTarget.productId && assignedProductNameFor(assignmentTarget.imageId) && assignedProductNameFor(assignmentTarget.imageId) !== productNames.get(assignmentTarget.productId) && (
              <p className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/[0.06] p-2.5 text-[10px] leading-relaxed text-amber-200">
                This image is assigned to {assignedProductNameFor(assignmentTarget.imageId)}. Confirming will move its assignment to the selected product.
              </p>
            )}
            {assignmentTarget.productId && assignmentTarget.mode === 'primary' && mappings[assignmentTarget.productId]?.primaryImageId && mappings[assignmentTarget.productId]?.primaryImageId !== assignmentTarget.imageId && (
              <p className="mt-2 rounded-lg border border-blue-400/20 bg-blue-400/[0.05] p-2.5 text-[10px] leading-relaxed text-blue-200">
                The current primary image will be kept as an alternate design.
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setAssignmentTarget(null)} className="rounded-lg px-3 py-2 text-[10px] font-bold text-gray-400 hover:bg-white/5">CANCEL</button>
              <button type="button" disabled={!assignmentTarget.productId} onClick={() => { void confirmImageAssignment(); }} className="flex items-center gap-2 rounded-lg bg-[#39FF14] px-4 py-2 text-[10px] font-black text-black disabled:opacity-40"><Check size={13} /> CONFIRM ASSIGNMENT</button>
            </div>
          </section>
        </div>
      )}

      {mappingRestore && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm" onMouseDown={() => setMappingRestore(null)}>
          <section role="dialog" aria-modal="true" aria-label="Restore image mapping" className="max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#151a1e] p-5 shadow-2xl" onMouseDown={event => event.stopPropagation()}>
            <div className="flex items-center gap-2 text-amber-300"><Upload size={17} /><h2 className="text-sm font-black">RESTORE IMAGE MAPPING</h2></div>
            <p className="mt-3 text-xs leading-relaxed text-gray-300">
              This will replace all current product-to-image assignments with {mappingRestore.mappings.length} valid mappings. Existing image files and your collection data will not be changed.
            </p>
            {mappingRestore.warnings.length > 0 && (
              <details className="mt-3 rounded-lg border border-amber-400/20 p-3">
                <summary className="cursor-pointer text-[10px] font-bold text-amber-200">{mappingRestore.warnings.length} mapping entries need attention</summary>
                <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-[9px] text-amber-100/70">
                  {mappingRestore.warnings.map((warning, index) => <li key={`${warning}-${index}`}>{warning}</li>)}
                </ul>
              </details>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setMappingRestore(null)} className="rounded-lg px-3 py-2 text-[10px] font-bold text-gray-400 hover:bg-white/5">CANCEL</button>
              <button type="button" disabled={isRestoring} onClick={() => { void confirmMappingRestore(); }} className="rounded-lg bg-amber-400 px-4 py-2 text-[10px] font-black text-black disabled:opacity-50">{isRestoring ? 'RESTORING…' : 'REPLACE ASSIGNMENTS'}</button>
            </div>
          </section>
        </div>
      )}

    </div>
  );
}

function SelectedImagePreview({ imageId }: { imageId: string }) {
  const url = useStoredImageUrl(imageId);
  return url ? <img src={url} alt="" className="h-full w-full object-contain" /> : <LoaderCircle size={16} className="animate-spin text-[#39FF14]" />;
}
