/**
 * Pure TypeScript SVG-to-Crisp-Pixel-Art rasterizer.
 * Converts AI-authored <svg> elements (<path>, <rect>, <circle>, <ellipse>, <polygon>, <polyline>, <line>, <g>)
 * onto Gurilai's exact integer texel grid as crisp non-antialiased { op: 'pixels', x: 0, y: 0, rows, palette }.
 */

export interface PixelGridOp {
  op: 'pixels';
  x: number;
  y: number;
  rows: string[];
  palette: Record<string, string>;
}

const NAMED_COLORS: Record<string, string> = {
  black: '#000000',
  white: '#FFFFFF',
  red: '#DC2626',
  crimson: '#DC143C',
  scarlet: '#EF4444',
  blue: '#2563EB',
  navy: '#1E3A8A',
  skyblue: '#38BDF8',
  cyan: '#06B6D4',
  teal: '#0D9488',
  green: '#16A34A',
  lime: '#84CC16',
  emerald: '#10B981',
  yellow: '#FACC15',
  gold: '#F59E0B',
  orange: '#F97316',
  amber: '#F59E0B',
  purple: '#9333EA',
  violet: '#7C3AED',
  indigo: '#4F46E5',
  pink: '#EC4899',
  magenta: '#D946EF',
  rose: '#F43F5E',
  brown: '#78350F',
  tan: '#D2B48C',
  beige: '#F5F5DC',
  cream: '#FEF3C7',
  silver: '#CBD5E1',
  gray: '#64748B',
  grey: '#64748B',
  lightgray: '#CBD5E1',
  lightgrey: '#CBD5E1',
  darkgray: '#334155',
  darkgrey: '#334155',
  charcoal: '#1E293B',
  slate: '#475569',
};

const PALETTE_SYMBOLS =
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*+-=_~';

function normalizeHexColor(raw: string | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s || s === 'none' || s === 'transparent') return null;
  if (NAMED_COLORS[s]) return NAMED_COLORS[s];
  if (s.startsWith('url(')) return null;
  const hexMatch = s.match(/^#([0-9a-f]{3,8})$/);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3) {
      return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toUpperCase();
    }
    if (h.length === 4) {
      if (h[3] === '0') return null;
      return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toUpperCase();
    }
    if (h.length >= 6) {
      if (h.length === 8 && Number.parseInt(h.slice(6, 8), 16) < 40) return null;
      return `#${h.slice(0, 6)}`.toUpperCase();
    }
  }
  const rgbMatch = s.match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (rgbMatch) {
    if (rgbMatch[4] !== undefined) {
      const aStr = rgbMatch[4];
      const a = aStr.endsWith('%') ? Number.parseFloat(aStr) / 100 : Number.parseFloat(aStr);
      if (Number.isFinite(a) && a < 0.18) return null;
    }
    const r = Math.max(0, Math.min(255, Math.round(Number(rgbMatch[1]))));
    const g = Math.max(0, Math.min(255, Math.round(Number(rgbMatch[2]))));
    const b = Math.max(0, Math.min(255, Math.round(Number(rgbMatch[3]))));
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`.toUpperCase();
  }
  return null;
}

type Pt = [number, number];
type Mat2D = [number, number, number, number, number, number]; // [a, b, c, d, e, f]

function mulMat(m1: Mat2D, m2: Mat2D): Mat2D {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyMat(m: Mat2D, x: number, y: number): Pt {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function parseTransform(raw: string | undefined): Mat2D {
  let m: Mat2D = [1, 0, 0, 1, 0, 0];
  if (!raw) return m;
  const regex = /(translate|scale|rotate|matrix)\s*\(([^)]*)\)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const fn = match[1].toLowerCase();
    const nums = (match[2].match(/-?[\d.]+(?:e[+-]?\d+)?/gi) ?? []).map(Number).filter(Number.isFinite);
    if (fn === 'translate' && nums.length >= 1) {
      m = mulMat(m, [1, 0, 0, 1, nums[0], nums[1] ?? 0]);
    } else if (fn === 'scale' && nums.length >= 1) {
      const sx = nums[0];
      const sy = nums[1] ?? sx;
      m = mulMat(m, [sx, 0, 0, sy, 0, 0]);
    } else if (fn === 'rotate' && nums.length >= 1) {
      const rad = (nums[0] * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const cx = nums[1] ?? 0;
      const cy = nums[2] ?? 0;
      const rot: Mat2D = [cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy];
      m = mulMat(m, rot);
    } else if (fn === 'matrix' && nums.length >= 6) {
      m = mulMat(m, [nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]]);
    }
  }
  return m;
}

function parseAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(attrText)) !== null) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? '';
  }
  if (attrs.style) {
    for (const part of attrs.style.split(';')) {
      const colon = part.indexOf(':');
      if (colon > 0) {
        const k = part.slice(0, colon).trim().toLowerCase();
        const v = part.slice(colon + 1).trim();
        if (k && v) attrs[k] = v;
      }
    }
  }
  return attrs;
}

function sampleCubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, steps = 8): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    out.push([x, y]);
  }
  return out;
}

function sampleQuad(p0: Pt, p1: Pt, p2: Pt, steps = 6): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0];
    const y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
    out.push([x, y]);
  }
  return out;
}

function sampleArc(
  x1: number,
  y1: number,
  rxIn: number,
  ryIn: number,
  phiDeg: number,
  largeArc: number,
  sweep: number,
  x2: number,
  y2: number
): Pt[] {
  if (x1 === x2 && y1 === y2) return [];
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  if (rx < 1e-6 || ry < 1e-6) return [[x2, y2]];
  const phi = (phiDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const dx2 = (x1 - x2) / 2;
  const dy2 = (y1 - y2) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const x1p2 = x1p * x1p;
  const y1p2 = y1p * y1p;
  const num = Math.max(0, rx2 * ry2 - rx2 * y1p2 - ry2 * x1p2);
  const den = rx2 * y1p2 + ry2 * x1p2;
  const factor = den > 0 ? Math.sqrt(num / den) : 0;
  const sign = largeArc === sweep ? -1 : 1;
  const cxp = sign * factor * ((rx * y1p) / ry);
  const cyp = sign * factor * (-(ry * x1p) / rx);
  const cx = cosPhi * cxp - sinPhi * cyp + (x1 + x2) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y1 + y2) / 2;

  const angle = (ux: number, uy: number, vx: number, vy: number) => {
    const dot = ux * vx + uy * vy;
    const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    const ratio = len > 0 ? Math.max(-1, Math.min(1, dot / len)) : 1;
    const a = Math.acos(ratio);
    return ux * vy - uy * vx < 0 ? -a : a;
  };
  const theta1 = angle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dTheta = angle(
    (x1p - cxp) / rx,
    (y1p - cyp) / ry,
    (-x1p - cxp) / rx,
    (-y1p - cyp) / ry
  );
  if (sweep === 0 && dTheta > 0) dTheta -= Math.PI * 2;
  if (sweep === 1 && dTheta < 0) dTheta += Math.PI * 2;

  const steps = Math.max(6, Math.ceil((Math.abs(dTheta) / (Math.PI * 2)) * 20));
  const pts: Pt[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = theta1 + (dTheta * i) / steps;
    const cosT = Math.cos(t);
    const sinT = Math.sin(t);
    pts.push([
      cx + cosPhi * rx * cosT - sinPhi * ry * sinT,
      cy + sinPhi * rx * cosT + cosPhi * ry * sinT,
    ]);
  }
  return pts;
}

function tokenizePathData(d: string): string[] {
  const tokens: string[] = [];
  const re = /([a-zA-Z])|(-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d)) !== null) {
    tokens.push(m[0]);
  }
  return tokens;
}

function pathToSubpaths(d: string): Array<{ pts: Pt[]; closed: boolean }> {
  const tokens = tokenizePathData(d);
  const subpaths: Array<{ pts: Pt[]; closed: boolean }> = [];
  let cur: Pt = [0, 0];
  let start: Pt = [0, 0];
  let lastCtrl: Pt | null = null;
  let lastCmd = '';
  let curPts: Pt[] = [];
  let i = 0;

  const isCmd = (tok: string | undefined) => Boolean(tok && /^[a-zA-Z]$/.test(tok));
  const nextNum = (): number => {
    const val = Number.parseFloat(tokens[i++] ?? '0');
    return Number.isFinite(val) ? val : 0;
  };
  const flush = (closed: boolean) => {
    if (curPts.length > 0) {
      subpaths.push({ pts: curPts, closed });
      curPts = [];
    }
  };

  let activeCmd = 'M';
  while (i < tokens.length) {
    if (isCmd(tokens[i])) {
      activeCmd = tokens[i++];
      if (activeCmd === 'Z' || activeCmd === 'z') {
        cur = [...start];
        flush(true);
        lastCtrl = null;
        lastCmd = activeCmd;
        continue;
      }
    } else if (activeCmd === 'M') {
      activeCmd = 'L';
    } else if (activeCmd === 'm') {
      activeCmd = 'l';
    }

    const rel = activeCmd === activeCmd.toLowerCase();
    const cmdUpper = activeCmd.toUpperCase();

    if (cmdUpper === 'M') {
      flush(false);
      const nx = nextNum() + (rel ? cur[0] : 0);
      const ny = nextNum() + (rel ? cur[1] : 0);
      cur = [nx, ny];
      start = [nx, ny];
      curPts = [cur];
      lastCtrl = null;
      lastCmd = activeCmd;
      activeCmd = rel ? 'l' : 'L';
    } else if (cmdUpper === 'L') {
      const nx = nextNum() + (rel ? cur[0] : 0);
      const ny = nextNum() + (rel ? cur[1] : 0);
      cur = [nx, ny];
      curPts.push(cur);
      lastCtrl = null;
      lastCmd = activeCmd;
    } else if (cmdUpper === 'H') {
      const nx = nextNum() + (rel ? cur[0] : 0);
      cur = [nx, cur[1]];
      curPts.push(cur);
      lastCtrl = null;
      lastCmd = activeCmd;
    } else if (cmdUpper === 'V') {
      const ny = nextNum() + (rel ? cur[1] : 0);
      cur = [cur[0], ny];
      curPts.push(cur);
      lastCtrl = null;
      lastCmd = activeCmd;
    } else if (cmdUpper === 'C') {
      const x1 = nextNum() + (rel ? cur[0] : 0);
      const y1 = nextNum() + (rel ? cur[1] : 0);
      const x2 = nextNum() + (rel ? cur[0] : 0);
      const y2 = nextNum() + (rel ? cur[1] : 0);
      const x = nextNum() + (rel ? cur[0] : 0);
      const y = nextNum() + (rel ? cur[1] : 0);
      curPts.push(...sampleCubic(cur, [x1, y1], [x2, y2], [x, y]));
      cur = [x, y];
      lastCtrl = [x2, y2];
      lastCmd = activeCmd;
    } else if (cmdUpper === 'S') {
      const c1: Pt =
        lastCtrl && (lastCmd === 'C' || lastCmd === 'c' || lastCmd === 'S' || lastCmd === 's')
          ? [2 * cur[0] - lastCtrl[0], 2 * cur[1] - lastCtrl[1]]
          : cur;
      const x2 = nextNum() + (rel ? cur[0] : 0);
      const y2 = nextNum() + (rel ? cur[1] : 0);
      const x = nextNum() + (rel ? cur[0] : 0);
      const y = nextNum() + (rel ? cur[1] : 0);
      curPts.push(...sampleCubic(cur, c1, [x2, y2], [x, y]));
      cur = [x, y];
      lastCtrl = [x2, y2];
      lastCmd = activeCmd;
    } else if (cmdUpper === 'Q') {
      const x1 = nextNum() + (rel ? cur[0] : 0);
      const y1 = nextNum() + (rel ? cur[1] : 0);
      const x = nextNum() + (rel ? cur[0] : 0);
      const y = nextNum() + (rel ? cur[1] : 0);
      curPts.push(...sampleQuad(cur, [x1, y1], [x, y]));
      cur = [x, y];
      lastCtrl = [x1, y1];
      lastCmd = activeCmd;
    } else if (cmdUpper === 'T') {
      const c1: Pt =
        lastCtrl && (lastCmd === 'Q' || lastCmd === 'q' || lastCmd === 'T' || lastCmd === 't')
          ? [2 * cur[0] - lastCtrl[0], 2 * cur[1] - lastCtrl[1]]
          : cur;
      const x = nextNum() + (rel ? cur[0] : 0);
      const y = nextNum() + (rel ? cur[1] : 0);
      curPts.push(...sampleQuad(cur, c1, [x, y]));
      cur = [x, y];
      lastCtrl = c1;
      lastCmd = activeCmd;
    } else if (cmdUpper === 'A') {
      const rx = nextNum();
      const ry = nextNum();
      const rot = nextNum();
      const large = nextNum();
      const sweep = nextNum();
      const x = nextNum() + (rel ? cur[0] : 0);
      const y = nextNum() + (rel ? cur[1] : 0);
      curPts.push(...sampleArc(cur[0], cur[1], rx, ry, rot, large, sweep, x, y));
      cur = [x, y];
      lastCtrl = null;
      lastCmd = activeCmd;
    } else {
      i++;
    }
  }
  flush(false);
  return subpaths;
}

function rectToSubpath(x: number, y: number, w: number, h: number, rx = 0, ry = 0): Pt[] {
  const crx = Math.min(w / 2, Math.max(0, rx || ry));
  const cry = Math.min(h / 2, Math.max(0, ry || rx));
  if (crx < 0.25 && cry < 0.25) {
    return [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ];
  }
  const pts: Pt[] = [];
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let i = 0; i <= 4; i++) {
      const a = a0 + ((a1 - a0) * i) / 4;
      pts.push([cx + Math.cos(a) * crx, cy + Math.sin(a) * cry]);
    }
  };
  arc(x + w - crx, y + cry, -Math.PI / 2, 0);
  arc(x + w - crx, y + h - cry, 0, Math.PI / 2);
  arc(x + crx, y + h - cry, Math.PI / 2, Math.PI);
  arc(x + crx, y + cry, Math.PI, (Math.PI * 3) / 2);
  return pts;
}

function ellipseToSubpath(cx: number, cy: number, rx: number, ry: number): Pt[] {
  const steps = Math.max(12, Math.min(36, Math.round(Math.max(rx, ry) * 1.4)));
  const pts: Pt[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-8) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function isPointInSubpaths(px: number, py: number, subpaths: Pt[][]): boolean {
  let inside = false;
  for (const pts of subpaths) {
    if (pts.length < 3) continue;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0];
      const yi = pts[i][1];
      const xj = pts[j][0];
      const yj = pts[j][1];
      const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
  }
  return inside;
}

function hexDistance(a: string, b: string): number {
  const n1 = Number.parseInt(a.slice(1), 16);
  const n2 = Number.parseInt(b.slice(1), 16);
  const dr = ((n1 >> 16) & 0xff) - ((n2 >> 16) & 0xff);
  const dg = ((n1 >> 8) & 0xff) - ((n2 >> 8) & 0xff);
  const db = (n1 & 0xff) - (n2 & 0xff);
  return dr * dr + dg * dg + db * db;
}

interface DrawCommand {
  subpaths: Array<{ pts: Pt[]; closed: boolean }>;
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
}

export function rasterizeSvgToPixelOp(svgText: string, targetW: number, targetH: number): PixelGridOp | null {
  if (typeof svgText !== 'string' || !/<svg[\s>]/i.test(svgText)) return null;
  const w = Math.max(6, Math.min(128, Math.round(targetW)));
  const h = Math.max(6, Math.min(128, Math.round(targetH)));

  const svgOpen = svgText.match(/<svg\b([^>]*)>/i);
  const svgAttrs = parseAttributes(svgOpen?.[1] ?? '');
  let vbX = 0;
  let vbY = 0;
  let vbW = w;
  let vbH = h;
  if (svgAttrs.viewbox) {
    const nums = (svgAttrs.viewbox.match(/-?[\d.]+/g) ?? []).map(Number).filter(Number.isFinite);
    if (nums.length >= 4 && nums[2] > 0 && nums[3] > 0) {
      [vbX, vbY, vbW, vbH] = nums;
    }
  } else if (svgAttrs.width && svgAttrs.height) {
    const sw = Number.parseFloat(svgAttrs.width);
    const sh = Number.parseFloat(svgAttrs.height);
    if (Number.isFinite(sw) && sw > 0 && Number.isFinite(sh) && sh > 0) {
      vbW = sw;
      vbH = sh;
    }
  }

  // Uniform fit inside [1..w-2, 1..h-2] if dimensions differ, or exact 1:1 if already sized to w×h
  const exactMatch = Math.abs(vbW - w) < 0.01 && Math.abs(vbH - h) < 0.01 && vbX === 0 && vbY === 0;
  const innerW = exactMatch ? w : Math.max(4, w - 2);
  const innerH = exactMatch ? h : Math.max(4, h - 2);
  const fitScale = exactMatch ? 1 : Math.min(innerW / vbW, innerH / vbH);
  const offX = exactMatch ? 0 : (w - vbW * fitScale) * 0.5 - vbX * fitScale;
  const offY = exactMatch ? 0 : (h - vbH * fitScale) * 0.5 - vbY * fitScale;
  const rootMat: Mat2D = [fitScale, 0, 0, fitScale, offX, offY];

  interface StyleFrame {
    mat: Mat2D;
    fill: string | undefined;
    stroke: string | undefined;
    strokeWidth: number;
  }

  const stack: StyleFrame[] = [
    {
      mat: rootMat,
      fill: svgAttrs.fill,
      stroke: svgAttrs.stroke,
      strokeWidth: Number.parseFloat(svgAttrs['stroke-width'] ?? '1') || 1,
    },
  ];

  const commands: DrawCommand[] = [];
  const tagRe = /<\s*(\/?)\s*([a-zA-Z][\w:-]*)([^>]*?)\s*(\/?)\s*>/g;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = tagRe.exec(svgText)) !== null) {
    const isClosing = tagMatch[1] === '/';
    const tag = tagMatch[2].toLowerCase();
    const attrStr = tagMatch[3] ?? '';
    const selfClosing = tagMatch[4] === '/';

    if (tag === 'svg') continue;
    if (isClosing) {
      if (tag === 'g' && stack.length > 1) stack.pop();
      continue;
    }

    const parent = stack[stack.length - 1];
    const attrs = parseAttributes(attrStr);
    const localMat = attrs.transform ? mulMat(parent.mat, parseTransform(attrs.transform)) : parent.mat;
    const fillAttr = attrs.fill !== undefined ? attrs.fill : parent.fill;
    const strokeAttr = attrs.stroke !== undefined ? attrs.stroke : parent.stroke;
    const swAttr =
      attrs['stroke-width'] !== undefined
        ? Number.parseFloat(attrs['stroke-width']) || parent.strokeWidth
        : parent.strokeWidth;

    if (tag === 'g') {
      if (!selfClosing) {
        stack.push({
          mat: localMat,
          fill: fillAttr,
          stroke: strokeAttr,
          strokeWidth: swAttr,
        });
      }
      continue;
    }

    const fillHex = fillAttr === undefined ? '#000000' : normalizeHexColor(fillAttr);
    const strokeHex = strokeAttr === undefined ? null : normalizeHexColor(strokeAttr);
    const opacity = attrs.opacity !== undefined ? Number.parseFloat(attrs.opacity) : 1;
    if (Number.isFinite(opacity) && opacity <= 0.12) continue;

    let rawSubpaths: Array<{ pts: Pt[]; closed: boolean }> = [];
    if (tag === 'path' && attrs.d) {
      rawSubpaths = pathToSubpaths(attrs.d);
    } else if (tag === 'rect') {
      const rx = Number.parseFloat(attrs.x ?? '0') || 0;
      const ry = Number.parseFloat(attrs.y ?? '0') || 0;
      const rw = Number.parseFloat(attrs.width ?? '0') || 0;
      const rh = Number.parseFloat(attrs.height ?? '0') || 0;
      const crx = Number.parseFloat(attrs.rx ?? '0') || 0;
      const cry = Number.parseFloat(attrs.ry ?? '0') || 0;
      if (rw > 0 && rh > 0) {
        rawSubpaths = [{ pts: rectToSubpath(rx, ry, rw, rh, crx, cry), closed: true }];
      }
    } else if (tag === 'circle') {
      const cx = Number.parseFloat(attrs.cx ?? '0') || 0;
      const cy = Number.parseFloat(attrs.cy ?? '0') || 0;
      const r = Number.parseFloat(attrs.r ?? '0') || 0;
      if (r > 0) {
        rawSubpaths = [{ pts: ellipseToSubpath(cx, cy, r, r), closed: true }];
      }
    } else if (tag === 'ellipse') {
      const cx = Number.parseFloat(attrs.cx ?? '0') || 0;
      const cy = Number.parseFloat(attrs.cy ?? '0') || 0;
      const rx = Number.parseFloat(attrs.rx ?? '0') || 0;
      const ry = Number.parseFloat(attrs.ry ?? '0') || 0;
      if (rx > 0 && ry > 0) {
        rawSubpaths = [{ pts: ellipseToSubpath(cx, cy, rx, ry), closed: true }];
      }
    } else if (tag === 'polygon' || tag === 'polyline') {
      const nums = (attrs.points?.match(/-?[\d.]+/g) ?? []).map(Number).filter(Number.isFinite);
      const pts: Pt[] = [];
      for (let k = 0; k + 1 < nums.length; k += 2) {
        pts.push([nums[k], nums[k + 1]]);
      }
      if (pts.length >= 2) {
        rawSubpaths = [{ pts, closed: tag === 'polygon' }];
      }
    } else if (tag === 'line') {
      const x1 = Number.parseFloat(attrs.x1 ?? '0') || 0;
      const y1 = Number.parseFloat(attrs.y1 ?? '0') || 0;
      const x2 = Number.parseFloat(attrs.x2 ?? '0') || 0;
      const y2 = Number.parseFloat(attrs.y2 ?? '0') || 0;
      rawSubpaths = [{ pts: [[x1, y1], [x2, y2]], closed: false }];
    }

    if (rawSubpaths.length === 0) continue;

    const transformed = rawSubpaths.map((sp) => ({
      pts: sp.pts.map(([px, py]) => applyMat(localMat, px, py)),
      closed: sp.closed,
    }));

    const effectiveStrokeWidth = Math.max(0.65, swAttr * fitScale);
    commands.push({
      subpaths: transformed,
      fill: tag === 'line' || tag === 'polyline' ? null : fillHex,
      stroke: strokeHex,
      strokeWidth: effectiveStrokeWidth,
    });
  }

  if (commands.length === 0) return null;

  // Rasterize with 3x3 supersampling per texel onto [w x h] buffer (topmost opaque color wins)
  const buf: Array<string | null> = new Array(w * h).fill(null);
  const subOffsets = [0.22, 0.5, 0.78];

  for (const cmd of commands) {
    let minX = w - 1;
    let maxX = 0;
    let minY = h - 1;
    let maxY = 0;
    for (const sp of cmd.subpaths) {
      for (const [px, py] of sp.pts) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
    }
    const pad = Math.ceil(cmd.stroke ? cmd.strokeWidth : 1);
    const x0 = Math.max(0, Math.floor(minX - pad));
    const x1 = Math.min(w - 1, Math.ceil(maxX + pad));
    const y0 = Math.max(0, Math.floor(minY - pad));
    const y1 = Math.min(h - 1, Math.ceil(maxY + pad));

    const closedPaths = cmd.fill ? cmd.subpaths.filter((sp) => sp.pts.length >= 3).map((sp) => sp.pts) : [];
    const halfStroke = Math.max(0.45, cmd.strokeWidth * 0.5);

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        let fillHits = 0;
        let strokeHits = 0;

        for (const oy of subOffsets) {
          for (const ox of subOffsets) {
            const sx = px + ox;
            const sy = py + oy;
            if (cmd.fill && closedPaths.length > 0 && isPointInSubpaths(sx, sy, closedPaths)) {
              fillHits++;
            }
            if (cmd.stroke) {
              let onStroke = false;
              for (const sp of cmd.subpaths) {
                const n = sp.pts.length;
                if (n < 2) continue;
                const edgeCount = sp.closed ? n : n - 1;
                for (let e = 0; e < edgeCount; e++) {
                  const a = sp.pts[e];
                  const b = sp.pts[(e + 1) % n];
                  if (distToSegment(sx, sy, a[0], a[1], b[0], b[1]) <= halfStroke) {
                    onStroke = true;
                    break;
                  }
                }
                if (onStroke) break;
              }
              if (onStroke) strokeHits++;
            }
          }
        }

        if (cmd.fill && fillHits >= 4) {
          buf[py * w + px] = cmd.fill;
        }
        if (cmd.stroke && strokeHits >= 4) {
          buf[py * w + px] = cmd.stroke;
        }
      }
    }
  }

  // Convert color buffer to indexed palette + ASCII rows
  const colorCounts = new Map<string, number>();
  for (const col of buf) {
    if (col) colorCounts.set(col, (colorCounts.get(col) ?? 0) + 1);
  }
  if (colorCounts.size === 0) return null;

  const sortedColors = [...colorCounts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  const maxColors = PALETTE_SYMBOLS.length;
  const activeColors = sortedColors.slice(0, maxColors);
  const colorToSym = new Map<string, string>();
  const palette: Record<string, string> = {};
  for (let idx = 0; idx < activeColors.length; idx++) {
    const sym = PALETTE_SYMBOLS[idx];
    const col = activeColors[idx];
    colorToSym.set(col, sym);
    palette[sym] = col;
  }

  const resolveSym = (col: string): string => {
    const exact = colorToSym.get(col);
    if (exact) return exact;
    let best = activeColors[0];
    let bestDist = Infinity;
    for (const candidate of activeColors) {
      const d = hexDistance(col, candidate);
      if (d < bestDist) {
        bestDist = d;
        best = candidate;
      }
    }
    return colorToSym.get(best) ?? 'a';
  };

  const rows: string[] = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) {
      const col = buf[y * w + x];
      row += col ? resolveSym(col) : '.';
    }
    rows.push(row);
  }

  return {
    op: 'pixels',
    x: 0,
    y: 0,
    rows,
    palette,
  };
}

/**
 * Hydrates any raw ArticulatedAssetSpec parts containing an `svg` string into native
 * crisp integer `{ op: 'pixels', x: 0, y: 0, rows, palette }` shapes prior to sanitization.
 */
export function hydrateSpecSvgParts(rawSpec: unknown): unknown {
  if (!rawSpec || typeof rawSpec !== 'object') return rawSpec;
  const spec = rawSpec as Record<string, unknown>;
  if (!Array.isArray(spec.parts)) return rawSpec;

  const hydratedParts = spec.parts.map((rawPart) => {
    if (!rawPart || typeof rawPart !== 'object') return rawPart;
    const part = rawPart as Record<string, unknown>;
    const svgStr = typeof part.svg === 'string' ? part.svg.trim() : '';
    if (!svgStr) return rawPart;

    const w = Math.max(6, Math.min(112, Math.round(Number(part.width) || 32)));
    const h = Math.max(6, Math.min(112, Math.round(Number(part.height) || 32)));
    const pixelOp = rasterizeSvgToPixelOp(svgStr, w, h);
    const nextPart = { ...part };
    delete nextPart.svg;

    if (pixelOp) {
      const existingShapes = Array.isArray(part.shapes) ? part.shapes : [];
      // Put rasterized SVG pixel bitmap first; keep any explicit fine vector overlays if provided
      nextPart.shapes = existingShapes.length > 0 ? [pixelOp, ...existingShapes] : [pixelOp];
    }
    return nextPart;
  });

  return {
    ...spec,
    parts: hydratedParts,
  };
}
