import { deflateSync } from 'node:zlib';

/**
 * Pure-Node PNG studio image generator for initial seeded catalog products.
 * Produces real binary image/png buffers (zero external URLs, zero external dependencies).
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * clamped),
    Math.round(a[1] + (b[1] - a[1]) * clamped),
    Math.round(a[2] + (b[2] - a[2]) * clamped),
  ];
}

export type SeedMotif =
  | 'phone'
  | 'tablet'
  | 'laptop'
  | 'headphones'
  | 'watch'
  | 'shirt'
  | 'bag'
  | 'coffee'
  | 'bottle'
  | 'lamp'
  | 'pillow'
  | 'serum';

export function generateSeedProductPng(
  motif: SeedMotif,
  bgHex: string,
  accentHex: string,
  secondaryHex: string
): Buffer {
  const size = 400;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const bg = hexToRgb(bgHex);
  const bgEdge = mixRgb(bg, [226, 232, 240], 0.45);
  const accent = hexToRgb(accentHex);
  const secondary = hexToRgb(secondaryHex);
  const dark: [number, number, number] = [24, 24, 30];
  const white: [number, number, number] = [255, 255, 255];

  const setPixel = (x: number, y: number, rgb: [number, number, number]) => {
    const rowOffset = y * (size * 4 + 1) + 1;
    const idx = rowOffset + x * 4;
    raw[idx] = rgb[0];
    raw[idx + 1] = rgb[1];
    raw[idx + 2] = rgb[2];
    raw[idx + 3] = 255;
  };

  const inRoundedRect = (
    px: number,
    py: number,
    x0: number,
    y0: number,
    w: number,
    h: number,
    r: number
  ) => {
    if (px < x0 || px > x0 + w || py < y0 || py > y0 + h) return false;
    const cx = px < x0 + r ? x0 + r : px > x0 + w - r ? x0 + w - r : px;
    const cy = py < y0 + r ? y0 + r : py > y0 + h - r ? y0 + h - r : py;
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy <= r * r;
  };

  const inCircle = (px: number, py: number, cx: number, cy: number, r: number) => {
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy <= r * r;
  };

  const inEllipse = (px: number, py: number, cx: number, cy: number, rx: number, ry: number) => {
    const dx = (px - cx) / rx;
    const dy = (py - cy) / ry;
    return dx * dx + dy * dy <= 1;
  };

  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // PNG filter type 0
    for (let x = 0; x < size; x++) {
      // Soft radial studio backdrop
      const dist = Math.hypot(x - 200, y - 185) / 260;
      let color = mixRgb(bg, bgEdge, dist);

      // Subtle floor shadow under product
      if (inEllipse(x, y, 200, 325, 105, 16)) {
        color = mixRgb(color, [15, 23, 42], 0.16);
      }

      // Draw crisp product silhouette by motif
      if (motif === 'phone') {
        if (inRoundedRect(x, y, 130, 62, 140, 256, 22)) color = dark;
        if (inRoundedRect(x, y, 138, 72, 124, 236, 16)) {
          color = mixRgb(accent, secondary, (y - 72) / 236);
        }
        if (inRoundedRect(x, y, 178, 80, 44, 10, 5)) color = dark;
        if (inCircle(x, y, 200, 195, 28)) color = mixRgb(white, accent, 0.2);
      } else if (motif === 'tablet') {
        if (inRoundedRect(x, y, 92, 74, 216, 240, 18)) color = dark;
        if (inRoundedRect(x, y, 104, 86, 192, 216, 10)) {
          color = mixRgb(secondary, accent, (x - 104) / 192);
        }
        if (inCircle(x, y, 200, 194, 34)) color = white;
      } else if (motif === 'laptop') {
        if (inRoundedRect(x, y, 76, 86, 248, 166, 12)) color = dark;
        if (inRoundedRect(x, y, 88, 98, 224, 142, 6)) {
          color = mixRgb(accent, secondary, (x + y - 186) / 366);
        }
        if (inRoundedRect(x, y, 48, 256, 304, 22, 8)) color = mixRgb(dark, white, 0.35);
        if (inRoundedRect(x, y, 165, 260, 70, 6, 3)) color = dark;
      } else if (motif === 'headphones') {
        const ringDist = Math.hypot(x - 200, y - 185);
        if (ringDist >= 72 && ringDist <= 96 && y <= 200) color = dark;
        if (inRoundedRect(x, y, 100, 170, 36, 86, 16)) color = accent;
        if (inRoundedRect(x, y, 264, 170, 36, 86, 16)) color = accent;
        if (inRoundedRect(x, y, 112, 184, 16, 58, 8)) color = secondary;
        if (inRoundedRect(x, y, 272, 184, 16, 58, 8)) color = secondary;
      } else if (motif === 'watch') {
        if (inRoundedRect(x, y, 166, 58, 68, 280, 18)) color = secondary;
        if (inRoundedRect(x, y, 134, 126, 132, 146, 30)) color = dark;
        if (inRoundedRect(x, y, 144, 136, 112, 126, 22)) color = mixRgb(dark, accent, 0.25);
        if (inCircle(x, y, 200, 199, 32)) color = accent;
      } else if (motif === 'shirt') {
        if (
          inRoundedRect(x, y, 130, 92, 140, 212, 16) ||
          inRoundedRect(x, y, 78, 92, 68, 76, 14) ||
          inRoundedRect(x, y, 254, 92, 68, 76, 14)
        ) {
          color = (Math.floor(y / 24) + Math.floor(x / 24)) % 2 === 0 ? accent : secondary;
        }
        if (inCircle(x, y, 200, 92, 26)) color = bg;
      } else if (motif === 'bag') {
        const handleDist = Math.hypot(x - 200, y - 122);
        if (handleDist >= 32 && handleDist <= 46 && y <= 128) color = dark;
        if (inRoundedRect(x, y, 112, 122, 176, 186, 24)) color = accent;
        if (inRoundedRect(x, y, 132, 180, 136, 98, 14)) color = secondary;
        if (inRoundedRect(x, y, 186, 164, 28, 20, 6)) color = white;
      } else if (motif === 'coffee') {
        if (inRoundedRect(x, y, 126, 78, 148, 232, 18)) color = accent;
        if (inRoundedRect(x, y, 126, 78, 148, 30, 8)) color = secondary;
        if (inRoundedRect(x, y, 148, 144, 104, 96, 12)) color = white;
        if (inCircle(x, y, 200, 192, 22)) color = secondary;
      } else if (motif === 'bottle') {
        if (inRoundedRect(x, y, 178, 66, 44, 46, 8)) color = dark;
        if (inRoundedRect(x, y, 142, 110, 116, 200, 28)) color = accent;
        if (inRoundedRect(x, y, 152, 164, 96, 96, 10)) color = white;
        if (inRoundedRect(x, y, 168, 194, 64, 34, 6)) color = secondary;
      } else if (motif === 'lamp') {
        if (inRoundedRect(x, y, 146, 284, 108, 22, 10)) color = dark;
        if (inRoundedRect(x, y, 192, 180, 16, 110, 6)) color = dark;
        if (y >= 88 && y <= 186 && Math.abs(x - 200) <= 44 + (y - 88) * 0.48) {
          color = mixRgb(accent, secondary, (y - 88) / 98);
        }
      } else if (motif === 'pillow') {
        if (inRoundedRect(x, y, 96, 104, 208, 194, 42)) color = accent;
        if (inRoundedRect(x, y, 130, 138, 140, 126, 24)) color = secondary;
        if (inCircle(x, y, 200, 201, 26)) color = white;
      } else if (motif === 'serum') {
        if (inRoundedRect(x, y, 184, 64, 32, 34, 12)) color = dark;
        if (inRoundedRect(x, y, 174, 96, 52, 24, 6)) color = secondary;
        if (inRoundedRect(x, y, 146, 120, 108, 186, 20)) color = accent;
        if (inRoundedRect(x, y, 156, 164, 88, 102, 8)) color = white;
      }

      setPixel(x, y, color);
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(raw, { level: 6 });

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}
