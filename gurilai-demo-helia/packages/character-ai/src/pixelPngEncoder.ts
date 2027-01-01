import { deflateSync } from 'node:zlib';

export interface PixelGridPayload {
  width: number;
  height: number;
  rows: string[];
  palette: Record<string, string>;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, 'ascii');
  const lenBytes = Buffer.alloc(4);
  lenBytes.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBytes = Buffer.alloc(4);
  crcBytes.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBytes, typeBytes, data, crcBytes]);
}

function parseHexRgba(hex: string): [number, number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3 || clean.length === 4
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  const a = full.length >= 8 ? Number.parseInt(full.slice(6, 8), 16) : 255;
  if ([r, g, b, a].some((v) => Number.isNaN(v))) {
    return [13, 12, 18, 255];
  }
  return [r, g, b, a];
}

export function sanitizePixelGridPayload(raw: unknown): PixelGridPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const inner =
    rec.pixelSprite && typeof rec.pixelSprite === 'object'
      ? (rec.pixelSprite as Record<string, unknown>)
      : rec;

  if (!Array.isArray(inner.rows) || inner.rows.length < 6 || !inner.palette || typeof inner.palette !== 'object') {
    return null;
  }
  const cleanRows = inner.rows
    .filter((r): r is string => typeof r === 'string' && r.trim().length >= 6)
    .slice(0, 32);
  if (cleanRows.length < 6) return null;

  const width = Math.min(32, Math.max(6, Math.max(...cleanRows.map((r) => r.length))));
  const rows = cleanRows.map((r) => r.slice(0, width).padEnd(width, '.'));

  const palette: Record<string, string> = {};
  for (const [key, val] of Object.entries(inner.palette as Record<string, unknown>)) {
    if (key.length !== 1 || key === '.' || typeof val !== 'string') continue;
    const trimmed = val.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) {
      palette[key] = trimmed;
    }
  }
  if (Object.keys(palette).length === 0) return null;

  // Verify at least 12 non-transparent pixels exist so blank grids are rejected
  let filledCount = 0;
  for (const row of rows) {
    for (const ch of row) {
      if (ch !== '.' && palette[ch]) filledCount++;
    }
  }
  if (filledCount < 12) return null;

  return { width, height: rows.length, rows, palette };
}

/**
 * Encodes a PixelGridPayload into an upscaled crisp nearest-neighbor RGBA PNG data URL.
 */
export function encodePixelGridToPngDataUrl(grid: PixelGridPayload, pixelScale = 4): string {
  const scale = Math.max(1, Math.min(8, Math.round(pixelScale)));
  const w = grid.width * scale;
  const h = grid.height * scale;

  const parsedPalette = new Map<string, [number, number, number, number]>();
  for (const [k, hex] of Object.entries(grid.palette)) {
    parsedPalette.set(k, parseHexRgba(hex));
  }

  const stride = 1 + w * 4;
  const raw = Buffer.alloc(stride * h);

  for (let gy = 0; gy < grid.height; gy++) {
    const row = grid.rows[gy] ?? '';
    for (let sy = 0; sy < scale; sy++) {
      const y = gy * scale + sy;
      const rowOffset = y * stride;
      raw[rowOffset] = 0; // PNG filter type: None
      for (let gx = 0; gx < grid.width; gx++) {
        const ch = row[gx] ?? '.';
        const rgba = ch === '.' ? null : parsedPalette.get(ch);
        if (!rgba) continue;
        for (let sx = 0; sx < scale; sx++) {
          const pxOffset = rowOffset + 1 + (gx * scale + sx) * 4;
          raw[pxOffset] = rgba[0];
          raw[pxOffset + 1] = rgba[1];
          raw[pxOffset + 2] = rgba[2];
          raw[pxOffset + 3] = rgba[3];
        }
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const compressed = deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const pngBuffer = Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);

  return `data:image/png;base64,${pngBuffer.toString('base64')}`;
}
