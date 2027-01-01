import { Texture } from 'pixi.js';

export const REFERENCE_SPRITE_SCALE = 0.27;

export interface SegmentedPartTexture {
  texture: Texture;
  canvas: HTMLCanvasElement;
  anchorX: number;
  anchorY: number;
  scale: number;
}

export interface SegmentedGorillaRigTextures {
  torso: SegmentedPartTexture;
  headBase: SegmentedPartTexture;
  leftUpperArm: SegmentedPartTexture;
  leftForearm: SegmentedPartTexture;
  leftHand: SegmentedPartTexture;
  rightUpperArm: SegmentedPartTexture;
  rightForearm: SegmentedPartTexture;
  rightHand: SegmentedPartTexture;
  leftThigh: SegmentedPartTexture;
  leftLowerLeg: SegmentedPartTexture;
  leftFoot: SegmentedPartTexture;
  rightThigh: SegmentedPartTexture;
  rightLowerLeg: SegmentedPartTexture;
  rightFoot: SegmentedPartTexture;
  leftEye: SegmentedPartTexture;
  rightEye: SegmentedPartTexture;
  leftEyebrow: SegmentedPartTexture;
  rightEyebrow: SegmentedPartTexture;
  mouthSmile: SegmentedPartTexture;
}

function makeTextureFromCanvas(canvas: HTMLCanvasElement): Texture {
  const tex = Texture.from(canvas);
  if (tex.source) {
    tex.source.scaleMode = 'nearest';
  }
  return tex;
}

function createCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function buildForegroundAlphaMask(imgData: ImageData): Uint8Array {
  const { width: w, height: h, data } = imgData;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const tryPush = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    const i = idx * 4;
    const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
    if (lum >= 138) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  tryPush(0, 0);
  tryPush(w - 1, 0);
  tryPush(0, h - 1);
  tryPush(w - 1, h - 1);
  if (w > 600 && h > 960) {
    tryPush(588, 950);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx / w) | 0;
    if (x > 0) tryPush(x - 1, y);
    if (x < w - 1) tryPush(x + 1, y);
    if (y > 0) tryPush(x, y - 1);
    if (y < h - 1) tryPush(x, y + 1);
  }

  const alphaMask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    alphaMask[i] = visited[i] ? 0 : 255;
  }

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (alphaMask[idx] === 0) continue;
      const hasBgNeighbor =
        visited[idx - 1] || visited[idx + 1] || visited[idx - w] || visited[idx + w];
      if (hasBgNeighbor) {
        const p = idx * 4;
        const lum = (data[p] + data[p + 1] + data[p + 2]) / 3;
        if (lum > 155) {
          alphaMask[idx] = 0;
        }
      }
    }
  }

  return alphaMask;
}

function seamLeftX(y: number): number {
  if (y < 690) return 444;
  if (y < 760) return 454;
  if (y < 850) return 448;
  return 460;
}

function seamRightX(y: number): number {
  if (y < 690) return 724;
  if (y < 760) return 710;
  if (y < 850) return 722;
  return 712;
}

interface JointCapSpec {
  worldX: number;
  worldY: number;
  radius: number;
  fill?: string;
  outline?: string;
}

function drawJointCapsBehind(
  canvas: HTMLCanvasElement,
  x0: number,
  y0: number,
  caps: JointCapSpec[]
): void {
  if (caps.length === 0) return;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  for (const cap of caps) {
    const cx = cap.worldX - x0;
    const cy = cap.worldY - y0;
    ctx.beginPath();
    ctx.arc(cx, cy, cap.radius, 0, Math.PI * 2);
    ctx.fillStyle = cap.fill ?? '#24212C';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = cap.outline ?? '#0D0C12';
    ctx.stroke();
  }
  ctx.restore();
}

function cropMaskedPart(
  srcData: ImageData,
  alphaMask: Uint8Array,
  bounds: { x0: number; y0: number; x1: number; y1: number },
  pivotX: number,
  pivotY: number,
  filterFn?: (x: number, y: number) => boolean,
  jointCaps: JointCapSpec[] = []
): SegmentedPartTexture {
  let bx0 = bounds.x0;
  let by0 = bounds.y0;
  let bx1 = bounds.x1;
  let by1 = bounds.y1;

  for (const cap of jointCaps) {
    const pad = cap.radius + 6;
    bx0 = Math.min(bx0, cap.worldX - pad);
    by0 = Math.min(by0, cap.worldY - pad);
    bx1 = Math.max(bx1, cap.worldX + pad);
    by1 = Math.max(by1, cap.worldY + pad);
  }

  const x0 = Math.max(0, Math.floor(bx0));
  const y0 = Math.max(0, Math.floor(by0));
  const x1 = Math.min(srcData.width, Math.ceil(bx1));
  const y1 = Math.min(srcData.height, Math.ceil(by1));
  const cw = Math.max(1, x1 - x0);
  const ch = Math.max(1, y1 - y0);

  const { canvas, ctx } = createCanvas(cw, ch);
  const out = ctx.createImageData(cw, ch);
  const s = srcData.data;
  const d = out.data;

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const sIdx = y * srcData.width + x;
      if (alphaMask[sIdx] === 0) continue;
      if (filterFn && !filterFn(x, y)) continue;
      const sp = sIdx * 4;
      const dp = ((y - y0) * cw + (x - x0)) * 4;
      d[dp] = s[sp];
      d[dp + 1] = s[sp + 1];
      d[dp + 2] = s[sp + 2];
      d[dp + 3] = alphaMask[sIdx];
    }
  }

  ctx.putImageData(out, 0, 0);
  drawJointCapsBehind(canvas, x0, y0, jointCaps);

  return {
    texture: makeTextureFromCanvas(canvas),
    canvas,
    anchorX: (pivotX - x0) / cw,
    anchorY: (pivotY - y0) / ch,
    scale: REFERENCE_SPRITE_SCALE,
  };
}

function snap8(v: number): number {
  return Math.round(v / 8) * 8;
}

/**
 * Reconstructs clean chunky pixel-art (8px grid) outer leg/hip fur & dark #0D0C12 outline
 * across the zone occluded by the resting arms/hands so lifting arms never leaves a torn gap.
 */
function reconstructOccludedOuterThigh(
  part: SegmentedPartTexture,
  side: 'left' | 'right',
  x0: number,
  y0: number,
  seamCutWorldY = 1012
): void {
  const ctx = part.canvas.getContext('2d');
  if (!ctx) return;
  const cw = part.canvas.width;
  const ch = part.canvas.height;
  const img = ctx.getImageData(0, 0, cw, ch);
  const d = img.data;
  const step = 8;

  const paintBlock = (wx: number, wy: number, hex: string) => {
    const lx = Math.round(wx - x0);
    const ly = Math.round(wy - y0);
    if (lx + step <= 0 || ly + step <= 0 || lx >= cw || ly >= ch) return;
    ctx.fillStyle = hex;
    ctx.fillRect(lx, ly, step, step);
  };

  for (let wy = snap8(y0); wy < seamCutWorldY; wy += step) {
    const t = Math.max(0, Math.min(1, (wy - 890) / (seamCutWorldY - 890)));
    // Smooth outward hip-to-knee curve matching lower leg outer edge (left x=398, right x=778)
    const outerX =
      side === 'left'
        ? snap8(420 - Math.sin(t * Math.PI * 0.5) * 22)
        : snap8(756 + Math.sin(t * Math.PI * 0.5) * 22);

    // Find existing inner solid thigh edge on this row (ignoring transparent space)
    const sy = Math.min(ch - 1, Math.max(0, wy - y0 + 4));
    let meetX = side === 'left' ? 484 : 692;
    if (side === 'left') {
      for (let lx = Math.max(0, 468 - x0); lx < Math.min(cw, 520 - x0); lx += 2) {
        if (d[(sy * cw + lx) * 4 + 3] > 180) {
          meetX = snap8(x0 + lx) + 8;
          break;
        }
      }
      for (let wx = outerX; wx <= meetX; wx += step) {
        const distFromOuter = wx - outerX;
        const col =
          wy <= y0 + step
            ? distFromOuter === 0
              ? '#0D0C12'
              : '#1C1A22'
            : distFromOuter === 0
              ? '#0D0C12'
              : distFromOuter <= step * 2
                ? '#1C1A22'
                : '#26232E';
        paintBlock(wx, wy, col);
      }
    } else {
      for (let lx = Math.min(cw - 1, 708 - x0); lx >= Math.max(0, 656 - x0); lx -= 2) {
        if (d[(sy * cw + lx) * 4 + 3] > 180) {
          meetX = snap8(x0 + lx) - 8;
          break;
        }
      }
      for (let wx = meetX; wx <= outerX; wx += step) {
        const distFromOuter = outerX - wx;
        const col =
          wy <= y0 + step
            ? distFromOuter === 0
              ? '#0D0C12'
              : '#1C1A22'
            : distFromOuter === 0
              ? '#0D0C12'
              : distFromOuter <= step * 2
                ? '#1C1A22'
                : '#26232E';
        paintBlock(wx, wy, col);
      }
    }
  }
  part.texture.source?.update();
}

/**
 * Reconstructs clean chunky pixel-art outer ribcage/waist/hip contour and #0D0C12 outline
 * on the torso so raising both arms reveals a complete muscular torso instead of flat seams.
 */
function reconstructOccludedTorsoSides(
  part: SegmentedPartTexture,
  x0: number,
  y0: number
): void {
  const ctx = part.canvas.getContext('2d');
  if (!ctx) return;
  const cw = part.canvas.width;
  const ch = part.canvas.height;
  const img = ctx.getImageData(0, 0, cw, ch);
  const d = img.data;
  const step = 8;

  for (let wy = snap8(592); wy <= snap8(904); wy += step) {
    const t = Math.max(0, Math.min(1, (wy - 592) / (904 - 592)));
    // Natural gorilla torso taper: ribcage -> slightly narrower waist -> rounded hip flare
    const waistIndent = Math.sin(t * Math.PI) * 14 - Math.pow(t, 2.2) * 18;
    const leftOuter = snap8(440 + waistIndent);
    const rightOuter = snap8(736 - waistIndent);
    const sy = Math.min(ch - 1, Math.max(0, wy - y0 + 4));

    let leftMeet = snap8(seamLeftX(wy) + 8);
    for (let lx = Math.max(0, leftOuter - x0); lx < Math.min(cw, 495 - x0); lx += 2) {
      if (d[(sy * cw + lx) * 4 + 3] > 180) {
        leftMeet = Math.max(leftMeet, snap8(x0 + lx));
        break;
      }
    }
    for (let wx = leftOuter; wx <= leftMeet; wx += step) {
      const dist = wx - leftOuter;
      const col = dist === 0 ? '#0D0C12' : dist <= step * 2 ? '#1C1A22' : '#26232E';
      ctx.fillStyle = col;
      ctx.fillRect(wx - x0, wy - y0, step, step);
    }

    let rightMeet = snap8(seamRightX(wy) - 8);
    for (let lx = Math.min(cw - 1, rightOuter - x0); lx >= Math.max(0, 680 - x0); lx -= 2) {
      if (d[(sy * cw + lx) * 4 + 3] > 180) {
        rightMeet = Math.min(rightMeet, snap8(x0 + lx));
        break;
      }
    }
    for (let wx = rightMeet; wx <= rightOuter; wx += step) {
      const dist = rightOuter - wx;
      const col = dist === 0 ? '#0D0C12' : dist <= step * 2 ? '#1C1A22' : '#26232E';
      ctx.fillStyle = col;
      ctx.fillRect(wx - x0, wy - y0, step, step);
    }
  }
  part.texture.source?.update();
}

/**
 * Seals any exposed cut edge on separated arm/hand sprites with a crisp 8px #0D0C12 outline
 * whenever bright/mid pixels sit directly next to transparent pixels along the inner seam.
 */
function sealSeparatedSeamOutline(part: SegmentedPartTexture): void {
  const ctx = part.canvas.getContext('2d');
  if (!ctx) return;
  const cw = part.canvas.width;
  const ch = part.canvas.height;
  const img = ctx.getImageData(0, 0, cw, ch);
  const d = img.data;
  const step = 6;
  const darkCenters: Array<[number, number]> = [];

  for (let y = 2; y < ch - 2; y += 4) {
    for (let x = 2; x < cw - 2; x += 4) {
      const p = (y * cw + x) * 4;
      if (d[p + 3] < 160) continue;
      const nAlpha =
        d[(y * cw + Math.max(0, x - 5)) * 4 + 3] < 80 ||
        d[(y * cw + Math.min(cw - 1, x + 5)) * 4 + 3] < 80 ||
        d[(Math.max(0, y - 5) * cw + x) * 4 + 3] < 80 ||
        d[(Math.min(ch - 1, y + 5) * cw + x) * 4 + 3] < 80;
      if (!nAlpha) continue;
      const lum = (d[p] + d[p + 1] + d[p + 2]) / 3;
      if (lum > 38) {
        darkCenters.push([x - 2, y - 2]);
      }
    }
  }

  if (darkCenters.length > 0) {
    ctx.fillStyle = '#0D0C12';
    for (const [bx, by] of darkCenters) {
      ctx.fillRect(Math.max(0, bx), Math.max(0, by), step, step);
    }
    part.texture.source?.update();
  }
}

export async function buildSegmentedGorillaTextures(
  referenceImageUrl: string
): Promise<SegmentedGorillaRigTextures> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Unable to load gorilla reference image: ${referenceImageUrl}`));
    el.src = referenceImageUrl;
  });

  const { canvas: srcCanvas, ctx: srcCtx } = createCanvas(img.width, img.height);
  srcCtx.drawImage(img, 0, 0);
  const srcData = srcCtx.getImageData(0, 0, img.width, img.height);
  const alphaMask = buildForegroundAlphaMask(srcData);

  // 1. Extract real pixel-art eyes, eyebrows, and smile directly from the source sprite
  const isEyePixel = (x: number, y: number): boolean => {
    const i = (y * srcData.width + x) * 4;
    const r = srcData.data[i];
    const g = srcData.data[i + 1];
    const b = srcData.data[i + 2];
    const isPurpleFaceSkin = b - r >= 8 && r >= 52 && r <= 160 && g >= 44 && g <= 145;
    return !isPurpleFaceSkin;
  };
  const leftEye = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 462, y0: 298, x1: 554, y1: 386 },
    508,
    343,
    isEyePixel
  );
  const rightEye = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 623, y0: 298, x1: 713, y1: 386 },
    668,
    343,
    isEyePixel
  );
  const isEyebrowPixel = (x: number, y: number): boolean => {
    const i = (y * srcData.width + x) * 4;
    const r = srcData.data[i];
    const g = srcData.data[i + 1];
    const b = srcData.data[i + 2];
    return r <= 38 && g <= 36 && b <= 46;
  };
  const leftEyebrow = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 444, y0: 245, x1: 556, y1: 296 },
    500,
    272,
    isEyebrowPixel
  );
  const rightEyebrow = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 620, y0: 245, x1: 734, y1: 296 },
    677,
    272,
    isEyebrowPixel
  );
  const mouthSmile = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 510, y0: 482, x1: 668, y1: 508 },
    588,
    494,
    (x, y) => {
      const i = (y * srcData.width + x) * 4;
      const r = srcData.data[i];
      const g = srcData.data[i + 1];
      const b = srcData.data[i + 2];
      return r < 72 && g < 72 && b < 84;
    }
  );

  // 2. Prepare Head base (cleanly inpaint eyebrow/eye/smile slots + rounded neck cap so head tilts never detach)
  const headPart = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 256, y0: 70, x1: 920, y1: 536 },
    588,
    520,
    (x, y) => {
      if (y > 522) {
        const dx = (x - 588) / 145;
        return y <= 534 - dx * dx * 12;
      }
      return true;
    },
    [{ worldX: 588, worldY: 506, radius: 52 }]
  );
  {
    const headCanvas = headPart.canvas;
    const hCtx = headCanvas.getContext('2d')!;
    const hx0 = 256;
    const hy0 = 70;

    hCtx.fillStyle = '#2C2935';
    hCtx.fillRect(444 - hx0, 240 - hy0, 114, 18);
    hCtx.fillRect(620 - hx0, 240 - hy0, 114, 18);
    hCtx.fillStyle = '#655A74';
    hCtx.fillRect(446 - hx0, 258 - hy0, 112, 128);
    hCtx.fillRect(620 - hx0, 258 - hy0, 112, 128);

    headPart.texture.source?.update();
  }

  // 3. Torso with true anatomical rounded shoulder/hip/neck socket capsules + reconstructed outer ribcage/waist sides
  const torsoBounds = { x0: 416, y0: 514, x1: 760, y1: 922 };
  const torsoPart = cropMaskedPart(
    srcData,
    alphaMask,
    torsoBounds,
    588,
    703,
    (x, y) => {
      if (y > 576 && y < 912) {
        return x >= seamLeftX(y) + 4 && x <= seamRightX(y) - 4;
      }
      return x >= 442 && x <= 734;
    },
    [
      { worldX: 588, worldY: 545, radius: 74 },
      { worldX: 418, worldY: 584, radius: 48 },
      { worldX: 758, worldY: 584, radius: 48 },
      { worldX: 488, worldY: 882, radius: 48 },
      { worldX: 688, worldY: 882, radius: 48 },
    ]
  );
  reconstructOccludedTorsoSides(torsoPart, torsoBounds.x0 - 0, torsoBounds.y0 - 0);

  // 4. Left & Right Arms (circular shoulder/elbow/wrist capsules + crisp inner seam outline)
  const leftUpperArm = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 295, y0: 530, x1: 472, y1: 762 },
    402,
    578,
    (x, y) => {
      if (x > seamLeftX(y) + 12) return false;
      if (y < 578) {
        return Math.hypot(x - 402, y - 578) <= 64;
      }
      return true;
    },
    [
      { worldX: 402, worldY: 578, radius: 46 },
      { worldX: 372, worldY: 745, radius: 40 },
    ]
  );
  sealSeparatedSeamOutline(leftUpperArm);

  const leftForearm = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 284, y0: 734, x1: 474, y1: 912 },
    372,
    745,
    (x, y) => x <= seamLeftX(y) + 12,
    [
      { worldX: 372, worldY: 745, radius: 40 },
      { worldX: 372, worldY: 898, radius: 38 },
    ]
  );
  sealSeparatedSeamOutline(leftForearm);

  const leftHand = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 288, y0: 888, x1: 476, y1: 1026 },
    372,
    898,
    (x, y) => x <= seamLeftX(y) + 14,
    [{ worldX: 372, worldY: 898, radius: 36 }]
  );
  sealSeparatedSeamOutline(leftHand);

  const rightUpperArm = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 702, y0: 530, x1: 882, y1: 762 },
    774,
    578,
    (x, y) => {
      if (x < seamRightX(y) - 12) return false;
      if (y < 578) {
        return Math.hypot(x - 774, y - 578) <= 64;
      }
      return true;
    },
    [
      { worldX: 774, worldY: 578, radius: 46 },
      { worldX: 804, worldY: 745, radius: 40 },
    ]
  );
  sealSeparatedSeamOutline(rightUpperArm);

  const rightForearm = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 702, y0: 734, x1: 892, y1: 912 },
    804,
    745,
    (x, y) => x >= seamRightX(y) - 12,
    [
      { worldX: 804, worldY: 745, radius: 40 },
      { worldX: 804, worldY: 898, radius: 38 },
    ]
  );
  sealSeparatedSeamOutline(rightForearm);

  const rightHand = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 700, y0: 888, x1: 888, y1: 1026 },
    804,
    898,
    (x, y) => x >= seamRightX(y) - 14,
    [{ worldX: 804, worldY: 898, radius: 36 }]
  );
  sealSeparatedSeamOutline(rightHand);

  // 5. Left & Right Legs + Feet (reconstructed full outer thigh anatomy underneath resting hands)
  const leftThighBounds = { x0: 386, y0: 890, x1: 586, y1: 1044 };
  const leftThigh = cropMaskedPart(
    srcData,
    alphaMask,
    leftThighBounds,
    488,
    905,
    (x, y) => (y < 1012 ? x >= 476 : true),
    [
      { worldX: 488, worldY: 905, radius: 48 },
      { worldX: 482, worldY: 1028, radius: 42 },
    ]
  );
  reconstructOccludedOuterThigh(leftThigh, 'left', leftThighBounds.x0, leftThighBounds.y0, 1012);

  const leftLowerLeg = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 378, y0: 1018, x1: 584, y1: 1132 },
    482,
    1028,
    undefined,
    [
      { worldX: 482, worldY: 1028, radius: 42 },
      { worldX: 478, worldY: 1118, radius: 38 },
    ]
  );
  const leftFoot = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 355, y0: 1106, x1: 584, y1: 1205 },
    478,
    1118,
    undefined,
    [{ worldX: 478, worldY: 1118, radius: 36 }]
  );

  const rightThighBounds = { x0: 590, y0: 890, x1: 794, y1: 1044 };
  const rightThigh = cropMaskedPart(
    srcData,
    alphaMask,
    rightThighBounds,
    688,
    905,
    (x, y) => (y < 1012 ? x <= 700 : true),
    [
      { worldX: 688, worldY: 905, radius: 48 },
      { worldX: 694, worldY: 1028, radius: 42 },
    ]
  );
  reconstructOccludedOuterThigh(rightThigh, 'right', rightThighBounds.x0, rightThighBounds.y0, 1012);

  const rightLowerLeg = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 592, y0: 1018, x1: 800, y1: 1132 },
    694,
    1028,
    undefined,
    [
      { worldX: 694, worldY: 1028, radius: 42 },
      { worldX: 698, worldY: 1118, radius: 38 },
    ]
  );
  const rightFoot = cropMaskedPart(
    srcData,
    alphaMask,
    { x0: 592, y0: 1106, x1: 825, y1: 1205 },
    698,
    1118,
    undefined,
    [{ worldX: 698, worldY: 1118, radius: 36 }]
  );

  return {
    torso: torsoPart,
    headBase: headPart,
    leftUpperArm,
    leftForearm,
    leftHand,
    rightUpperArm,
    rightForearm,
    rightHand,
    leftThigh,
    leftLowerLeg,
    leftFoot,
    rightThigh,
    rightLowerLeg,
    rightFoot,
    leftEye,
    rightEye,
    leftEyebrow,
    rightEyebrow,
    mouthSmile,
  };
}
