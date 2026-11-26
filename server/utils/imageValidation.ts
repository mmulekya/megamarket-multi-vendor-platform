export const MAX_IMAGE_BYTES = 400 * 1024; // 400 KB strict limit per stored image
export const MAX_PRODUCT_IMAGES = 4;

export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

/**
 * Inspect binary magic bytes to determine the true image format.
 * Never trusts client-supplied Content-Type or file extensions.
 */
export function detectImageMimeFromBytes(buf: Buffer): AllowedImageMime | null {
  if (!buf || buf.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" (0..3) + "WEBP" (8..11)
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

/**
 * Decode a base64 string or data:image/...;base64,... URL into validated image bytes + mime.
 */
export function parseAndValidateUploadedImage(
  rawInput: string
): { ok: true; buffer: Buffer; mime: AllowedImageMime; sizeBytes: number } | { ok: false; error: string } {
  if (typeof rawInput !== 'string' || !rawInput.trim()) {
    return { ok: false, error: 'Image payload cannot be empty.' };
  }

  let base64Part = rawInput.trim();
  if (base64Part.startsWith('data:')) {
    const commaIndex = base64Part.indexOf(',');
    if (commaIndex === -1) {
      return { ok: false, error: 'Malformed image data URL.' };
    }
    const header = base64Part.slice(0, commaIndex).toLowerCase();
    if (!header.includes(';base64')) {
      return { ok: false, error: 'Uploaded images must be base64 encoded.' };
    }
    base64Part = base64Part.slice(commaIndex + 1).trim();
  }

  // Quick encoded-length guard before decoding huge buffers
  const estimatedDecodedBytes = Math.floor((base64Part.length * 3) / 4);
  if (estimatedDecodedBytes > MAX_IMAGE_BYTES + 256) {
    return { ok: false, error: 'Image exceeds the maximum allowed size of 400 KB.' };
  }

  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(base64Part)) {
    return { ok: false, error: 'Invalid base64 image encoding.' };
  }

  const buffer = Buffer.from(base64Part, 'base64');
  if (buffer.length === 0) {
    return { ok: false, error: 'Uploaded image file is empty.' };
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    return { ok: false, error: `Image exceeds the 400 KB limit (${Math.round(buffer.length / 1024)} KB received).` };
  }

  const detectedMime = detectImageMimeFromBytes(buffer);
  if (!detectedMime) {
    return { ok: false, error: 'Unsupported or invalid image format. Only real JPEG, PNG, or WebP files are accepted.' };
  }

  return {
    ok: true,
    buffer,
    mime: detectedMime,
    sizeBytes: buffer.length,
  };
}
