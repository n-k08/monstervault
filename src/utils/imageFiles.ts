import { unzipSync } from 'fflate';
import type { ManagedImageMetadata } from '../types/imageLibrary';

const imageMimeTypes: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
};

export interface PreparedImage {
  metadata: ManagedImageMetadata;
  file: File;
  previewUrl: string;
}

export function getImageMimeType(filename: string): string | null {
  const extension = filename.split('.').pop()?.toLowerCase();
  return extension ? imageMimeTypes[extension] ?? null : null;
}

function createImageId(): string {
  return globalThis.crypto?.randomUUID?.() ??
    `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function getImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        reject(new Error('The image has no readable dimensions.'));
        return;
      }
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => reject(new Error('The browser could not decode this image.'));
    image.src = url;
  });
}

export async function prepareImageFile(file: File, relativePath?: string): Promise<PreparedImage> {
  const mimeType = getImageMimeType(file.name);
  if (!mimeType) throw new Error('Unsupported file type. Use PNG, JPG, JPEG, WEBP, or AVIF.');

  const previewUrl = URL.createObjectURL(file);
  try {
    const dimensions = await getImageDimensions(previewUrl);
    return {
      metadata: {
        id: createImageId(),
        filename: file.name,
        mimeType,
        size: file.size,
        ...dimensions,
        importedAt: new Date().toISOString(),
        ...(relativePath ? { relativePath } : {}),
      },
      file,
      previewUrl,
    };
  } catch (error) {
    URL.revokeObjectURL(previewUrl);
    throw error;
  }
}

export async function extractZipImageFiles(zipFile: File): Promise<Array<{ file: File; relativePath: string }>> {
  const archive = new Uint8Array(await zipFile.arrayBuffer());
  const contents = unzipSync(archive);
  const extracted: Array<{ file: File; relativePath: string }> = [];

  for (const [path, bytes] of Object.entries(contents)) {
    const filename = path.split('/').pop() ?? '';
    const mimeType = getImageMimeType(filename);
    if (!filename || !mimeType || path.endsWith('/')) continue;
    const buffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buffer).set(bytes);
    extracted.push({
      file: new File([buffer], filename, { type: mimeType }),
      relativePath: path,
    });
  }

  return extracted;
}
