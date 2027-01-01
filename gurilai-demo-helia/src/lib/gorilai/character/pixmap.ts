/**
 * Tiny software pixel rasterizer.
 *
 * Drawing into a low-resolution Uint32 buffer (instead of rotated canvas
 * shapes) keeps every edge perfectly pixel-aligned. The buffer is blitted to a
 * 192×192 canvas and the browser upscales it with `image-rendering: pixelated`.
 *
 * No external dependency, ~60 fps on a laptop for a handful of limbs.
 */

export type Color = number;

const pack = (r: number, g: number, b: number, a = 255): Color =>
  (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;

export function hex(value: string, alpha = 255): Color {
  const raw = value.replace("#", "").trim();
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  const num = Number.parseInt(full, 16);
  return pack((num >> 16) & 255, (num >> 8) & 255, num & 255, alpha);
}

export function withAlpha(color: Color, alpha: number): Color {
  return ((color & 0x00ffffff) | ((alpha & 255) << 24)) >>> 0;
}

export interface Point {
  x: number;
  y: number;
}

const MSAA_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0.25, 0.25],
  [0.75, 0.25],
  [0.25, 0.75],
  [0.75, 0.75],
];

export class Pixmap {
  readonly width: number;
  readonly height: number;
  readonly data: Uint32Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.data = new Uint32Array(width * height);
  }

  clear(): void {
    this.data.fill(0);
  }

  private blend(index: number, src: Color): void {
    const sa = (src >>> 24) & 255;
    if (sa === 255) {
      this.data[index] = src;
      return;
    }
    if (sa === 0) return;

    const dst = this.data[index];
    const da = (dst >>> 24) & 255;
    if (da === 0) {
      this.data[index] = src;
      return;
    }

    const sw = sa / 255;
    const dw = (da / 255) * (1 - sw);
    const outA = sw + dw;
    if (outA <= 0) return;
    const iw = 1 / outA;

    const r = (((src & 255) * sw + (dst & 255) * dw) * iw) | 0;
    const g = ((((src >>> 8) & 255) * sw + ((dst >>> 8) & 255) * dw) * iw) | 0;
    const b = ((((src >>> 16) & 255) * sw + ((dst >>> 16) & 255) * dw) * iw) | 0;
    const a = (outA * 255) | 0;

    this.data[index] = pack(r, g, b, a);
  }

  set(x: number, y: number, color: Color): void {
    const px = x | 0;
    const py = y | 0;
    if (px < 0 || py < 0 || px >= this.width || py >= this.height) return;
    this.blend(py * this.width + px, color);
  }

  fillRect(x: number, y: number, w: number, h: number, color: Color): void {
    let x0 = Math.round(x);
    let y0 = Math.round(y);
    let x1 = Math.round(x + w);
    let y1 = Math.round(y + h);
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];

    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    x1 = Math.min(this.width, x1);
    y1 = Math.min(this.height, y1);
    if (x0 >= x1 || y0 >= y1) return;

    const alpha = (color >>> 24) & 255;

    for (let yy = y0; yy < y1; yy++) {
      const row = yy * this.width;
      if (alpha === 255) {
        this.data.fill(color, row + x0, row + x1);
      } else {
        for (let xx = x0; xx < x1; xx++) this.blend(row + xx, color);
      }
    }
  }

  fillEllipse(cx: number, cy: number, rx: number, ry: number, color: Color): void {
    if (rx <= 0 || ry <= 0) return;
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(this.width, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(this.height, Math.ceil(cy + ry));
    const irx = 1 / (rx * rx);
    const iry = 1 / (ry * ry);

    for (let y = y0; y < y1; y++) {
      const dy = y + 0.5 - cy;
      const row = y * this.width;
      for (let x = x0; x < x1; x++) {
        const dx = x + 0.5 - cx;
        if (dx * dx * irx + dy * dy * iry <= 1) this.blend(row + x, color);
      }
    }
  }

  fillRotatedEllipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    angle: number,
    color: Color,
  ): void {
    if (rx <= 0 || ry <= 0) return;
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const extent = Math.max(rx, ry) + 1;
    const x0 = Math.max(0, Math.floor(cx - extent));
    const x1 = Math.min(this.width, Math.ceil(cx + extent));
    const y0 = Math.max(0, Math.floor(cy - extent));
    const y1 = Math.min(this.height, Math.ceil(cy + extent));
    const irx = 1 / (rx * rx);
    const iry = 1 / (ry * ry);

    for (let y = y0; y < y1; y++) {
      const dy = y + 0.5 - cy;
      const row = y * this.width;
      for (let x = x0; x < x1; x++) {
        const dx = x + 0.5 - cx;
        const lx = dx * cos - dy * sin;
        const ly = dx * sin + dy * cos;
        if (lx * lx * irx + ly * ly * iry <= 1) this.blend(row + x, color);
      }
    }
  }

  fillRotatedRoundRect(
    cx: number,
    cy: number,
    width: number,
    height: number,
    radius: number,
    angle: number,
    color: Color,
  ): void {
    const hw = width / 2;
    const hh = height / 2;
    const r = Math.max(0, Math.min(radius, hw, hh));
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const extent = Math.hypot(hw, hh) + 1;
    const x0 = Math.max(0, Math.floor(cx - extent));
    const x1 = Math.min(this.width, Math.ceil(cx + extent));
    const y0 = Math.max(0, Math.floor(cy - extent));
    const y1 = Math.min(this.height, Math.ceil(cy + extent));
    const innerX = hw - r;
    const innerY = hh - r;
    const r2 = r * r;

    for (let y = y0; y < y1; y++) {
      const dy = y + 0.5 - cy;
      const row = y * this.width;
      for (let x = x0; x < x1; x++) {
        const dx = x + 0.5 - cx;
        const lx = Math.abs(dx * cos - dy * sin);
        const ly = Math.abs(dx * sin + dy * cos);
        if (lx > hw || ly > hh) continue;

        const qx = lx - innerX;
        const qy = ly - innerY;
        if (qx > 0 && qy > 0) {
          if (qx * qx + qy * qy > r2) continue;
        }
        this.blend(row + x, color);
      }
    }
  }

  fillRotatedEllipseAA(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    angle: number,
    color: Color,
  ): void {
    // 4x supersampled variant used for organic shapes (fur, faces).
    if (rx <= 0 || ry <= 0) return;
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const extent = Math.max(rx, ry) + 1;
    const x0 = Math.max(0, Math.floor(cx - extent));
    const x1 = Math.min(this.width, Math.ceil(cx + extent));
    const y0 = Math.max(0, Math.floor(cy - extent));
    const y1 = Math.min(this.height, Math.ceil(cy + extent));
    const irx = 1 / (rx * rx);
    const iry = 1 / (ry * ry);
    const alpha = (color >>> 24) & 255;

    for (let y = y0; y < y1; y++) {
      const row = y * this.width;
      for (let x = x0; x < x1; x++) {
        let hit = 0;
        for (const [ox, oy] of MSAA_OFFSETS) {
          const dx = x + ox - cx;
          const dy = y + oy - cy;
          const lx = dx * cos - dy * sin;
          const ly = dx * sin + dy * cos;
          if (lx * lx * irx + ly * ly * iry <= 1) hit++;
        }
        if (hit === 0) continue;
        const coverage = hit / MSAA_OFFSETS.length;
        this.blend(
          row + x,
          alpha === 255 ? withAlpha(color, Math.round(coverage * 255)) : color,
        );
      }
    }
  }

  fillCapsule(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    radius: number,
    color: Color,
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);
    if (length < 0.001) {
      this.fillEllipse(x1, y1, radius, radius, color);
      return;
    }
    const angle = Math.atan2(dy, dx);
    this.fillRotatedRoundRect(
      (x1 + x2) / 2,
      (y1 + y2) / 2,
      length + radius * 2,
      radius * 2,
      radius,
      angle,
      color,
    );
  }

  strokePolyline(points: Point[], radius: number, color: Color): void {
    for (let i = 0; i < points.length - 1; i++) {
      this.fillCapsule(
        points[i].x,
        points[i].y,
        points[i + 1].x,
        points[i + 1].y,
        radius,
        color,
      );
    }
  }

  fillPolygon(points: Point[], color: Color): void {
    if (points.length < 3) return;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const pt of points) {
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.height, Math.ceil(maxY));

    for (let y = y0; y < y1; y++) {
      const scan = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        if ((a.y <= scan && b.y > scan) || (b.y <= scan && a.y > scan)) {
          xs.push(a.x + ((scan - a.y) / (b.y - a.y)) * (b.x - a.x));
        }
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const sx = Math.max(0, Math.ceil(xs[i] - 0.5));
        const ex = Math.min(this.width, Math.ceil(xs[i + 1] - 0.5));
        const row = y * this.width;
        for (let x = sx; x < ex; x++) this.blend(row + x, color);
      }
    }
  }
}
