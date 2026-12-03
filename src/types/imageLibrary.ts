export interface ManagedImageMetadata {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  width: number;
  height: number;
  importedAt: string;
  relativePath?: string;
  storagePath?: string;
}

export interface ProductImageMapping {
  productId: string;
  primaryImageId: string | null;
  alternateImageIds: string[];
}

export interface ImageImportAsset {
  metadata: ManagedImageMetadata;
  blob: Blob;
}

export interface ImageMappingExport {
  version: 1;
  exportedAt: string;
  products: Record<string, {
    imageId: string | null;
    filename: string | null;
    alternates: Array<{ imageId: string; filename: string }>;
  }>;
}
