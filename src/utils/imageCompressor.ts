export const MAX_UPLOAD_IMAGE_BYTES = 400 * 1024;
const TARGET_MAX_BYTES = 385 * 1024; // Comfortably below 400 KB server limit
const MAX_DIMENSION = 1000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface CompressedImageResult {
  dataUrl: string;
  mime: 'image/webp' | 'image/jpeg';
  sizeBytes: number;
  originalSizeBytes: number;
  width: number;
  height: number;
  dimensions: string;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma === -1) return 0;
  const b64 = dataUrl.slice(comma + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file. Please select a valid JPEG, PNG, or WebP photo.'));
    };
    img.src = objectUrl;
  });
}

export async function compressProductImage(file: File): Promise<CompressedImageResult> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Only JPEG, PNG, and WebP photos are accepted.');
  }

  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  if (!srcWidth || !srcHeight) {
    throw new Error('Selected image has invalid dimensions.');
  }

  let scale = Math.min(1, MAX_DIMENSION / Math.max(srcWidth, srcHeight));
  let width = Math.max(1, Math.round(srcWidth * scale));
  let height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser image processing is unavailable.');
  }

  const renderAtSize = (w: number, h: number, mime: 'image/webp' | 'image/jpeg', quality: number) => {
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL(mime, quality);
  };

  // Prefer WebP @ 0.8; verify browser actually produced WebP (older browsers return image/png)
  let outputMime: 'image/webp' | 'image/jpeg' = 'image/webp';
  let dataUrl = renderAtSize(width, height, 'image/webp', 0.8);
  if (!dataUrl.startsWith('data:image/webp')) {
    outputMime = 'image/jpeg';
    dataUrl = renderAtSize(width, height, 'image/jpeg', 0.8);
  }

  let sizeBytes = estimateDataUrlBytes(dataUrl);
  let quality = 0.8;

  // Step down quality if still above target threshold
  while (sizeBytes > TARGET_MAX_BYTES && quality > 0.45) {
    quality = Number((quality - 0.1).toFixed(2));
    dataUrl = renderAtSize(width, height, outputMime, quality);
    sizeBytes = estimateDataUrlBytes(dataUrl);
  }

  // Step down dimensions if still too large
  while (sizeBytes > TARGET_MAX_BYTES && Math.max(width, height) > 480) {
    scale *= 0.8;
    width = Math.max(1, Math.round(srcWidth * scale));
    height = Math.max(1, Math.round(srcHeight * scale));
    dataUrl = renderAtSize(width, height, outputMime, quality);
    sizeBytes = estimateDataUrlBytes(dataUrl);
  }

  if (sizeBytes > MAX_UPLOAD_IMAGE_BYTES) {
    throw new Error('Image remains larger than 400 KB after compression. Please pick a smaller image.');
  }

  return {
    dataUrl,
    mime: outputMime,
    sizeBytes,
    originalSizeBytes: file.size,
    width,
    height,
    dimensions: `${width}x${height}`,
  };
}
