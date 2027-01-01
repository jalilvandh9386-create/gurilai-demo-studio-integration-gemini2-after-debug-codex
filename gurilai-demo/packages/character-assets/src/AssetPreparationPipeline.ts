import type {
  AccessorySpec,
  ArticulatedAssetPart,
  ArticulatedAssetSpec,
  AttachmentSocketId,
  BoneId,
  OutfitBottomStyle,
  OutfitLayerAsset,
  OutfitSpec,
  OutfitTopStyle,
  PixelSpriteGrid,
  PropObjectSpec,
  SceneSpec,
} from '@gurilai/shared-types';

export interface PreparedSpriteResult {
  dataUrl: string;
  width: number;
  height: number;
  anchorX: number;
  anchorY: number;
  transparentBackgroundApplied: boolean;
  foregroundRatio?: number;
  largestComponentRatio?: number;
}

export interface PreparedWingPairResult {
  leftWingUrl: string;
  rightWingUrl: string;
  symmetryScore: number;
  autoMirrored: boolean;
  valid: boolean;
}

/**
 * Prepares generated PNG/JPG assets for skeletal rendering:
 * - Removes solid near-white/checkerboard backdrop pixels via edge flood-fill
 * - Removes anti-aliased fringe halos so sprites never look blurry on dark canvas
 * - Optionally quantizes to chunky pixel-art resolution matching Gurilai's pixel grid
 * - Trims transparent borders to tight sprite bounds & computes QC metrics
 */
export async function prepareTransparentSpriteAsset(
  sourceUrl: string,
  options?: {
    targetMaxDim?: number;
    anchorX?: number;
    anchorY?: number;
    removeLightBackground?: boolean;
    clearVehicleCabinGlass?: boolean;
    enforcePixelArt?: boolean;
    pixelGridMaxDim?: number;
  }
): Promise<PreparedSpriteResult> {
  const anchorX = options?.anchorX ?? 0.5;
  const anchorY = options?.anchorY ?? 0.5;

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return {
      dataUrl: sourceUrl,
      width: 64,
      height: 64,
      anchorX,
      anchorY,
      transparentBackgroundApplied: false,
    };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Failed to load asset image: ${sourceUrl.slice(0, 64)}`));
    el.src = sourceUrl;
  });

  const maxDim = options?.targetMaxDim ?? 128;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(8, Math.round(img.width * scale));
  const h = Math.max(8, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      dataUrl: sourceUrl,
      width: w,
      height: h,
      anchorX,
      anchorY,
      transparentBackgroundApplied: false,
    };
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample 8 border points (4 corners + 4 edge midpoints) to identify studio/solid backdrop
  // reliably even on off-white, cream, pastel, or soft gray studio renders.
  const borderSamples = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4,
    Math.floor(w / 2) * 4,
    ((h - 1) * w + Math.floor(w / 2)) * 4,
    Math.floor(h / 2) * w * 4,
    (Math.floor(h / 2) * w + (w - 1)) * 4,
  ];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumA = 0;
  let brightCornerCount = 0;
  let transparentBorderCount = 0;
  for (const cp of borderSamples) {
    const r = data[cp];
    const g = data[cp + 1];
    const b = data[cp + 2];
    const a = data[cp + 3];
    if (a <= 20) {
      transparentBorderCount++;
      continue;
    }
    sumR += r;
    sumG += g;
    sumB += b;
    sumA += a;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const satSpan = Math.max(r, g, b) - Math.min(r, g, b);
    const isLightBackdrop = lum > 155 && Math.min(r, g, b) > 135 && satSpan <= 58;
    const isChromaKey = (r < 45 && g > 190 && b < 70) || (r > 190 && g < 70 && b > 190);
    if (a > 180 && (isLightBackdrop || isChromaKey)) {
      brightCornerCount++;
    }
  }
  const opaqueSamples = Math.max(1, borderSamples.length - transparentBorderCount);
  const cornerR = Math.round(sumR / opaqueSamples);
  const cornerG = Math.round(sumG / opaqueSamples);
  const cornerB = Math.round(sumB / opaqueSamples);
  const cornerA = Math.round(sumA / opaqueSamples);
  const cornerLum = 0.299 * cornerR + 0.587 * cornerG + 0.114 * cornerB;
  const cornerSpan = Math.max(cornerR, cornerG, cornerB) - Math.min(cornerR, cornerG, cornerB);
  const neutralLight = cornerLum > 155 && Math.min(cornerR, cornerG, cornerB) > 135 && cornerSpan <= 58;
  const isChromaBackdrop =
    (cornerR < 45 && cornerG > 190 && cornerB < 70) ||
    (cornerR > 190 && cornerG < 70 && cornerB > 190);
  const shouldKeyCorner =
    (options?.removeLightBackground ?? true) &&
    cornerA > 180 &&
    brightCornerCount >= 3 &&
    (neutralLight || isChromaBackdrop);

  let keyedAny = false;
  if (shouldKeyCorner) {
    const visited = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let head = 0;
    let tail = 0;

    const tryPush = (pxIdx: number) => {
      if (visited[pxIdx]) return;
      const p = pxIdx * 4;
      const a = data[p + 3];
      if (a <= 20) {
        visited[pxIdx] = 1;
        queue[tail++] = pxIdx;
        return;
      }
      const dist =
        Math.abs(data[p] - cornerR) +
        Math.abs(data[p + 1] - cornerG) +
        Math.abs(data[p + 2] - cornerB);
      if (dist < 82) {
        visited[pxIdx] = 1;
        data[p + 3] = 0;
        keyedAny = true;
        queue[tail++] = pxIdx;
      }
    };

    for (let x = 0; x < w; x++) {
      tryPush(x);
      tryPush((h - 1) * w + x);
    }
    for (let y = 0; y < h; y++) {
      tryPush(y * w);
      tryPush(y * w + (w - 1));
    }

    while (head < tail) {
      const curr = queue[head++];
      const x = curr % w;
      const y = (curr / w) | 0;
      if (x > 0) tryPush(curr - 1);
      if (x < w - 1) tryPush(curr + 1);
      if (y > 0) tryPush(curr - w);
      if (y < h - 1) tryPush(curr + w);
    }

    // Remove 1px bright fringe halo bordering transparent backdrop
    if (neutralLight) {
      const toSoften: number[] = [];
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          const p = idx * 4;
          if (data[p + 3] === 0) continue;
          const hasTransparentNeighbor =
            data[(idx - 1) * 4 + 3] === 0 ||
            data[(idx + 1) * 4 + 3] === 0 ||
            data[(idx - w) * 4 + 3] === 0 ||
            data[(idx + w) * 4 + 3] === 0;
          const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
          if (hasTransparentNeighbor && lum > 175) {
            toSoften.push(p);
          }
        }
      }
      for (const p of toSoften) {
        data[p + 3] = 0;
      }
    }
  }

  // Hard-threshold semi-transparent edge pixels for crisp pixel-art edges when enforcePixelArt is active
  if (options?.enforcePixelArt) {
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      if (data[p + 3] > 0 && data[p + 3] < 140) {
        data[p + 3] = 0;
      } else if (data[p + 3] >= 140) {
        data[p + 3] = 255;
      }
    }
  }

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let fgPixels = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] > 16) {
        fgPixels += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (options?.clearVehicleCabinGlass && maxX > minX && maxY > minY) {
    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const glassMinX = minX + Math.floor(cropW * 0.24);
    const glassMaxX = minX + Math.ceil(cropW * 0.76);
    const glassMinY = minY + Math.floor(cropH * 0.06);
    const glassMaxY = minY + Math.ceil(cropH * 0.38);

    for (let y = glassMinY; y <= glassMaxY; y++) {
      for (let x = glassMinX; x <= glassMaxX; x++) {
        const p = (y * w + x) * 4;
        if (data[p + 3] < 40) continue;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const isSkyGlass = b >= 190 && g >= 165 && r >= 105 && r <= 230 && b - r >= 22;
        const isGlassGlare = r >= 236 && g >= 236 && b >= 236;
        if (isSkyGlass || isGlassGlare) {
          data[p + 3] = isGlassGlare ? 72 : 48;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (maxX >= minX && maxY >= minY) {
    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    const pixelTarget = options?.enforcePixelArt ? (options?.pixelGridMaxDim ?? 42) : 0;
    const outScale = pixelTarget > 0 ? Math.min(1, pixelTarget / Math.max(cropW, cropH)) : 1;
    const finalW = Math.max(8, Math.round(cropW * outScale));
    const finalH = Math.max(8, Math.round(cropH * outScale));

    const trimmed = document.createElement('canvas');
    trimmed.width = finalW;
    trimmed.height = finalH;
    const tCtx = trimmed.getContext('2d');
    if (tCtx) {
      tCtx.imageSmoothingEnabled = false;
      tCtx.drawImage(canvas, minX, minY, cropW, cropH, 0, 0, finalW, finalH);

      // Quantize trimmed pixel grid into crisp cel-shaded color bands + #0D0C12 pixel outline
      if (options?.enforcePixelArt) {
        const outImg = tCtx.getImageData(0, 0, finalW, finalH);
        const od = outImg.data;
        for (let i = 0; i < finalW * finalH; i++) {
          const p = i * 4;
          if (od[p + 3] < 128) {
            od[p + 3] = 0;
          } else {
            od[p + 3] = 255;
            // Snap RGB into clean cel-shaded steps while keeping near-white/near-black crisp
            od[p] = od[p] < 24 ? 13 : od[p] > 236 ? 248 : Math.round(od[p] / 36) * 36;
            od[p + 1] = od[p + 1] < 24 ? 12 : od[p + 1] > 236 ? 248 : Math.round(od[p + 1] / 36) * 36;
            od[p + 2] = od[p + 2] < 24 ? 18 : od[p + 2] > 236 ? 248 : Math.round(od[p + 2] / 36) * 36;
          }
        }
        // Apply 1px dark cel outline (#0D0C12) only on thick body edges so thin stems/handles keep their color
        if (finalW >= 18 && finalH >= 18) {
          const outlinePositions: number[] = [];
          for (let y = 0; y < finalH; y++) {
            for (let x = 0; x < finalW; x++) {
              const idx = y * finalW + x;
              const p = idx * 4;
              if (od[p + 3] === 0) continue;
              const leftOpaque = x > 0 && od[(idx - 1) * 4 + 3] > 0;
              const rightOpaque = x < finalW - 1 && od[(idx + 1) * 4 + 3] > 0;
              const topOpaque = y > 0 && od[(idx - finalW) * 4 + 3] > 0;
              const bottomOpaque = y < finalH - 1 && od[(idx + finalW) * 4 + 3] > 0;
              const opaqueNeighbors =
                (leftOpaque ? 1 : 0) +
                (rightOpaque ? 1 : 0) +
                (topOpaque ? 1 : 0) +
                (bottomOpaque ? 1 : 0);
              const edge = !leftOpaque || !rightOpaque || !topOpaque || !bottomOpaque;
              if (edge && opaqueNeighbors >= 3 && od[p] + od[p + 1] + od[p + 2] > 140) {
                outlinePositions.push(p);
              }
            }
          }
          for (const p of outlinePositions) {
            od[p] = 13;
            od[p + 1] = 12;
            od[p + 2] = 18;
          }
        }
        tCtx.putImageData(outImg, 0, 0);
      }

      const fgRatio = fgPixels / Math.max(1, cropW * cropH);
      return {
        dataUrl: trimmed.toDataURL('image/png'),
        width: finalW,
        height: finalH,
        anchorX,
        anchorY,
        transparentBackgroundApplied: keyedAny || cornerA < 20,
        foregroundRatio: fgRatio,
        largestComponentRatio: 1,
      };
    }
  }

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: w,
    height: h,
    anchorX,
    anchorY,
    transparentBackgroundApplied: keyedAny,
    foregroundRatio: fgPixels / Math.max(1, w * h),
    largestComponentRatio: 1,
  };
}

/**
 * Prepares a generated symmetric wing pair into articulated Left and Right wing sprites
 * with background removal, pixel-art quantization, and automatic symmetry repair if needed.
 */
export async function prepareWingPairAsset(
  sourceUrl: string
): Promise<PreparedWingPairResult> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return {
      leftWingUrl: sourceUrl,
      rightWingUrl: sourceUrl,
      symmetryScore: 1,
      autoMirrored: false,
      valid: true,
    };
  }

  const prepped = await prepareTransparentSpriteAsset(sourceUrl, {
    targetMaxDim: 160,
    enforcePixelArt: true,
    pixelGridMaxDim: 76,
    removeLightBackground: true,
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load prepared wing pair'));
    el.src = prepped.dataUrl;
  });

  const w = img.width;
  const h = img.height;
  if (w < 12 || h < 8) {
    return { leftWingUrl: prepped.dataUrl, rightWingUrl: prepped.dataUrl, symmetryScore: 0, autoMirrored: false, valid: false };
  }

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = w;
  fullCanvas.height = h;
  const fCtx = fullCanvas.getContext('2d')!;
  fCtx.imageSmoothingEnabled = false;
  fCtx.drawImage(img, 0, 0);
  const fData = fCtx.getImageData(0, 0, w, h).data;

  const halfW = Math.floor(w / 2);
  let leftMass = 0;
  let rightMass = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (fData[(y * w + x) * 4 + 3] > 60) {
        if (x < halfW) leftMass += 1;
        else rightMass += 1;
      }
    }
  }

  const maxMass = Math.max(leftMass, rightMass);
  const minMass = Math.min(leftMass, rightMass);
  const symmetryScore = maxMass > 0 ? minMass / maxMass : 0;

  if (maxMass < 24) {
    return { leftWingUrl: prepped.dataUrl, rightWingUrl: prepped.dataUrl, symmetryScore: 0, autoMirrored: false, valid: false };
  }

  const makeFlipped = (srcCanvas: HTMLCanvasElement): string => {
    const mirror = document.createElement('canvas');
    mirror.width = srcCanvas.width;
    mirror.height = srcCanvas.height;
    const mCtx = mirror.getContext('2d')!;
    mCtx.imageSmoothingEnabled = false;
    mCtx.translate(srcCanvas.width, 0);
    mCtx.scale(-1, 1);
    mCtx.drawImage(srcCanvas, 0, 0);
    return mirror.toDataURL('image/png');
  };

  const leftCanvas = document.createElement('canvas');
  leftCanvas.width = halfW;
  leftCanvas.height = h;
  const lCtx = leftCanvas.getContext('2d')!;
  lCtx.imageSmoothingEnabled = false;
  lCtx.drawImage(fullCanvas, 0, 0, halfW, h, 0, 0, halfW, h);

  const rightCanvas = document.createElement('canvas');
  rightCanvas.width = w - halfW;
  rightCanvas.height = h;
  const rCtx = rightCanvas.getContext('2d')!;
  rCtx.imageSmoothingEnabled = false;
  rCtx.drawImage(fullCanvas, halfW, 0, w - halfW, h, 0, 0, w - halfW, h);

  let autoMirrored = false;
  let leftUrl = leftCanvas.toDataURL('image/png');
  let rightUrl = rightCanvas.toDataURL('image/png');

  if (symmetryScore < 0.58) {
    autoMirrored = true;
    if (leftMass >= rightMass) {
      rightUrl = makeFlipped(leftCanvas);
    } else {
      leftUrl = makeFlipped(rightCanvas);
    }
  }

  return {
    leftWingUrl: leftUrl,
    rightWingUrl: rightUrl,
    symmetryScore: Number(symmetryScore.toFixed(2)),
    autoMirrored,
    valid: true,
  };
}

export function extractClothingDetailsFromText(text: string): {
  pattern?: string;
  details: string[];
} {
  const t = text.toLowerCase();
  let pattern: string | undefined;
  if (/\b(geometric|argyle|diamond\s*pattern|chevron|zigzag|aztec|tribal)\b|هندسی|لوزی|زیگزاگ|طرح\s*هندسی/.test(t)) {
    pattern = 'geometric';
  } else if (/\b(plaid|tartan|checkered|checker|gingham|flannel)\b|چهارخانه|شطرنجی/.test(t)) {
    pattern = 'plaid';
  } else if (/\b(pinstripe|pin\s*stripe)\b|راه\s*راه\s*ریز|راه‌راه\s*ریز/.test(t)) {
    pattern = 'pinstripe';
  } else if (/\b(striped|stripe|stripes|persepolis|barcelona)\b|راه\s*راه|راه‌راه|پرسپولیس/.test(t)) {
    pattern = 'striped';
  } else if (/\b(polka|dotted|dots|speckled)\b|خال\s*خالی|خال‌خالی|نقطه/.test(t)) {
    pattern = 'polka';
  } else if (/\b(camo|camouflage|military\s*print)\b|چریکی|استتار/.test(t)) {
    pattern = 'camo';
  } else if (/\b(quilted|puffer|padded|down\s*jacket)\b|کاپشن\s*بادی|بادی|پفی|دوخت\s*لوزی/.test(t)) {
    pattern = 'quilted';
  } else if (/\b(floral|flower\s*pattern|rose\s*print|botanical)\b|گلدار|گل‌دار|طرح\s*گل/.test(t)) {
    pattern = 'floral';
  } else if (/\b(lace|filigree|guipure|embroidered\s*mesh)\b|تور|دانتل|گیپور/.test(t)) {
    pattern = 'lace';
  } else if (/\b(circuit|cyber|futuristic|techwear|matrix|digital)\b|آینده.?نگر|سایبری|مدار|دیجیتال/.test(t)) {
    pattern = 'circuit';
  } else if (/\b(starry|galaxy|cosmic|stars|celestial)\b|ستاره|کهکشانی|نجومی/.test(t)) {
    pattern = 'starry';
  } else if (/\b(scale|scales|dragon\s*scale|mermaid)\b|فلس|پولک\s*ماهی/.test(t)) {
    pattern = 'scales';
  }

  const details = new Set<string>();
  const addIf = (cond: boolean, tag: string) => {
    if (cond) details.add(tag);
  };
  addIf(/\b(fur|furry|shearling|fleece\s*trim|fluffy\s*collar)\b|خز|خزدار|پشمی/.test(t), 'fur_trim');
  addIf(/\b(lapel|lapels|tuxedo|blazer|suit\s*jacket)\b|یقه\s*برگردان|کت\s*و\s*شلوار|تاکسیدو/.test(t), 'lapels');
  addIf(/\b(necktie|red\s*tie|silk\s*tie|\btie\b)\b|کراوات|کروات/.test(t), 'tie');
  addIf(/\b(bow.?tie|bowtie)\b|پاپیون/.test(t), 'bowtie');
  addIf(/\b(pocket\s*square|handkerchief)\b|دستمال\s*جیب|پوشت/.test(t), 'pocket_square');
  addIf(/\b(double.?breasted)\b|دو\s*ردیف\s*دکمه|دودکمه/.test(t), 'double_breasted');
  addIf(
    /\b(open.?front|unbuttoned|open\s+buttons?|open\s+coat|open\s+jacket|open\s+shirt|unfastened)\b|دکمه.?های?\s*باز|دکمه\s*باز|جلو\s*باز|جلوباز|روپوش\s*باز|کت\s*باز/.test(
      t
    ),
    'open_front'
  );
  addIf(/\b(button|buttons|buttoned)\b|دکمه|دکمه‌دار/.test(t), 'buttons');
  addIf(/\b(toggle|toggles|duffle)\b|دکمه\s*چوبی|سگک\s*چوبی/.test(t), 'toggles');
  addIf(/\b(zip|zipper|zipped)\b|زیپ|زیپ‌دار/.test(t), 'zipper');
  addIf(/\b(belt|belted|sash\s*belt|waist\s*belt)\b|کمربند/.test(t), 'belt');
  addIf(/\b(sash|waistband|cummerbund)\b|شال\s*کمر/.test(t), 'sash');
  addIf(/\b(pocket|pockets|cargo)\b|جیب|جیب‌دار/.test(t), 'pockets');
  addIf(/\b(epaulet|epaulette|epaulettes|shoulder\s*guard|pauldron|pauldrons)\b|سرشانه|اپولت|محافظ\s*شانه/.test(t), 'epaulettes');
  addIf(/\b(badge|crest|insignia|patch)\b|نشان|اتیکت|لوگو|آرم/.test(t), 'badge');
  addIf(/\b(emblem|symbol|royal\s*crest)\b|نماد|پرچم|تاج/.test(t), 'emblem');
  addIf(/\b(armor|plate|plated|gauntlet|greaves|knight)\b|زره|فلزی|نقاب/.test(t), 'armor_plates');
  addIf(/\b(neon|glow|glowing|led|luminous|holo)\b|نئون|نورانی|درخشان/.test(t), 'neon_glow');
  addIf(/\b(drawstring|hoodie\s*string|strings)\b|بند\s*هودی/.test(t), 'hoodie_strings');
  addIf(/\b(scarf|high\s*collar|turtleneck|fur\s*collar)\b|یقه\s*اسکی|یقه\s*خز|شال/.test(t), 'scarf_collar');
  addIf(/\b(sequin|sequins|glitter|sparkle|bead|beaded|gem|jewel|pearl|crystal)\b|نگین|پولک|درخشان|مروارید|جواهر|کریستال/.test(t), 'sequins');
  addIf(/\b(embroid|embroidered|ornate|brocade|filigree)\b|گلدوزی|سوزن‌دوزی|طرح‌دار|مجلل/.test(t), 'embroidery');
  addIf(/\b(ribbed|rib|knit|knitted|wool)\b|بافتنی|کشباف|پشمی/.test(t), 'ribs');
  addIf(/\b(strap|straps|harness|buckle)\b|بند|سگک|تسمه/.test(t), 'straps');
  addIf(/\b(jersey\s*number|number|basketball|football|soccer)\b|شماره|ورزشی|بسکتبال|فوتبال/.test(t), 'number');
  addIf(/\b(knee\s*pad|knee\s*pads|reinforced\s*knee)\b|زانوبند|محافظ\s*زانو/.test(t), 'knee_pads');
  addIf(/\b(lace.?up|laces|shoelace)\b|بند\s*کفش/.test(t), 'laces');
  addIf(/\b(gold\s*trim|golden\s*trim|gold\s*accent|gilded)\b|حاشیه\s*طلایی|طلایی|زرین/.test(t), 'gold_trim');
  addIf(/\b(stud|studs|studded|rivet|rivets)\b|میخ‌دوز|پرچ|سنگ‌دوز/.test(t), 'metallic_studs');
  addIf(/\b(vest|waistcoat)\b|جلیقه/.test(t), 'vest');
  addIf(
    /\b(long\s*skirt|maxi|floor.?length|ankle.?length|full.?length|long\s*dress|long\s*gown|ball\s*gown|judge.?s?\s*robe|royal\s*robe|judicial\s*robe)\b|دامن\s*بلند|دامن\s*ماکسی|پیراهن\s*بلند|لباس\s*بلند|ماکسی|تا\s*مچ\s*پا|تا\s*زمین|ردای?\s*قاضی|عبا/.test(
      t
    ),
    'skirt_long'
  );
  addIf(
    /\b(midi|mid.?length|calf.?length|tea.?length)\b|دامن\s*میدی|تا\s*ساق|نیمه\s*بلند/.test(t),
    'skirt_midi'
  );
  addIf(
    /\b(mini\s*skirt|miniskirt|short\s*skirt|tutu)\b|دامن\s*کوتاه|مینی\s*ژوپ|توتو/.test(t),
    'skirt_mini'
  );

  return {
    ...(pattern ? { pattern } : {}),
    details: Array.from(details),
  };
}

/**
 * Resolves the exact finger BoneId for finger-worn items (rings, signets, wedding bands)
 * from English or Persian descriptions. Returns undefined if not a finger ring.
 */
export function inferTargetFingerBoneFromText(text: string): BoneId | undefined {
  const t = text.toLowerCase();
  const isExcluded =
    /\b(earrings?|key\s*rings?|keyring|boxing\s*ring|steering\s*ring|ring\s*light|mood\s*ring\s*lamp|halo|onion\s*ring)\b|گوشواره|گوش\s*واره|جاکلیدی|جا\s*کلیدی|رینگ\s*بوکس|رینگ\s*ماشین|رینگ\s*لایت|هاله/.test(
      t
    );
  if (isExcluded) return undefined;

  const hasFingerCue =
    /\b(thumb|index|pointer|middle|ring\s*finger|pinky|pinkie|little\s*finger)\b|انگشت\s*(?:شست|اشاره|سبابه|وسط|میانی|حلقه|انگشتر|کوچک|کوچیک|خنصر)|شست|سبابه|خنصر/.test(
      t
    );
  const isRingWord =
    /\b(finger\s*ring|wedding\s*ring|engagement\s*ring|signet\s*ring|diamond\s*ring|gold\s*ring|silver\s*ring|ring|band)\b|انگشتر|حلقه\s*(?:ازدواج|نامزدی|طلا|نقره|دست|الماس|نگین)/.test(
      t
    );
  if (!isRingWord && !(hasFingerCue && /\b(jewelry|jewel|gem|gold|silver|diamond)\b|حلقه|نگین|جواهر/.test(t))) {
    return undefined;
  }

  const isRight = /\b(right|right\s*hand|on\s*the\s*right)\b|دست\s*راست|راست/.test(t);
  const isLeft = /\b(left|left\s*hand|on\s*the\s*left)\b|دست\s*چپ|چپ/.test(t);
  const side: 'left' | 'right' = isRight && !isLeft ? 'right' : 'left';

  if (/\b(thumb)\b|شست/.test(t)) return side === 'right' ? 'right_thumb' : 'left_thumb';
  if (/\b(index|pointer|forefinger)\b|اشاره|سبابه/.test(t)) {
    return side === 'right' ? 'right_index' : 'left_index';
  }
  if (/\b(middle)\b|وسط|میانی/.test(t)) return side === 'right' ? 'right_middle' : 'left_middle';
  if (/\b(pinky|pinkie|little\s*finger|smallest)\b|کوچک|کوچیک|خنصر/.test(t)) {
    return side === 'right' ? 'right_pinky' : 'left_pinky';
  }
  return side === 'right' ? 'right_ring' : 'left_ring';
}

/**
 * Builds bone-bound outfit layers from a high-level OutfitSpec definition.
 * Every layer maps explicitly to a GorillaRig bone so clothing deforms/rotates with the skeleton.
 */
export function buildRigCompatibleOutfit(input: {
  id: string;
  name: string;
  role: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  styleTag: string;
  topStyle?: OutfitTopStyle;
  bottomStyle?: OutfitBottomStyle;
  includeHeadwear?: boolean;
  headwearLabel?: string;
  footwearColor?: string;
  sourceImageUrl?: string;
  pixelParts?: ArticulatedAssetPart[];
}): OutfitSpec {
  const footwearColor = input.footwearColor ?? '#15161D';
  const style = input.styleTag.toLowerCase();
  const descLower = `${input.name} ${input.description} ${style}`.toLowerCase();
  const isFootball = style.includes('football') || style.includes('soccer') || input.role.includes('football');
  const isStriped =
    descLower.includes('stripe') ||
    descLower.includes('persepolis') ||
    descLower.includes('پرسپولیس') ||
    descLower.includes('barcelona');
  const isPilot = style.includes('pilot') || input.role.includes('pilot');
  const isDoctor = style.includes('doctor') || style.includes('medical') || input.role.includes('doctor');
  const isAngel = style.includes('angel') || descLower.includes('angel') || descLower.includes('فرشته');
  const isWedding =
    style.includes('wedding') ||
    style.includes('bridal') ||
    /\b(wedding|bridal|bride|princess)\b|عروس|عروش|پرنسس/i.test(descLower);
  const isAstronaut = style.includes('astronaut') || style.includes('space') || descLower.includes('astronaut') || descLower.includes('فضانورد');
  const isArmor = style.includes('armor') || style.includes('knight') || descLower.includes('armor') || descLower.includes('knight') || descLower.includes('samurai') || descLower.includes('زره');
  const isRobe = style.includes('wizard') || style.includes('robe') || style.includes('kimono') || descLower.includes('wizard') || descLower.includes('robe') || descLower.includes('kimono') || descLower.includes('ردا');
  const isSuperhero = style.includes('superhero') || style.includes('hero') || descLower.includes('superhero') || descLower.includes('قهرمان');
  const isPirate = style.includes('pirate') || descLower.includes('pirate') || descLower.includes('دزد دریایی');
  const isChef = style.includes('chef') || descLower.includes('chef') || descLower.includes('آشپز');
  const isPolice = style.includes('police') || style.includes('military') || descLower.includes('police') || descLower.includes('پلیس');
  const isWinterCoat =
    style.includes('winter') ||
    style.includes('coat') ||
    style.includes('parka') ||
    /\b(winter\s*coat|fur\s*coat|parka|trench\s*coat|overcoat|peacoat|duffle\s*coat)\b|پالتو|پالتوی|خزدار|کاپشن\s*زمستانی|اورکت/i.test(
      descLower
    );
  const isJacket =
    !isWinterCoat &&
    (style.includes('hoodie') ||
      style.includes('jacket') ||
      descLower.includes('hoodie') ||
      descLower.includes('jacket') ||
      descLower.includes('coat') ||
      descLower.includes('هودی') ||
      descLower.includes('کاپشن'));
  const isManto =
    style.includes('manto') ||
    /\b(manto|manto_edari)\b|مانتو/i.test(descLower);
  const isFormal =
    !isManto &&
    (style.includes('formal') ||
      style.includes('business') ||
      style.includes('suit') ||
      descLower.includes('suit') ||
      descLower.includes('tuxedo') ||
      descLower.includes('کت'));
  const extractedDetails = extractClothingDetailsFromText(
    `${input.name} ${input.description} ${style}`
  );
  const detailTags = extractedDetails.details;
  const patternTag = extractedDetails.pattern ?? (isStriped ? 'striped' : undefined);
  const hasDetailPayload = {
    ...(patternTag ? { pattern: patternTag } : {}),
    ...(detailTags.length > 0 ? { details: detailTags } : {}),
  };

  const isCropTop =
    input.topStyle === 'crop' ||
    /\b(crop|crop_top|belly_top|halter|bikini|bra)\b|تاپ|نیم.?تنه/i.test(descLower);
  const isSleeveless =
    input.topStyle === 'sleeveless' ||
    input.topStyle === 'tank' ||
    isCropTop ||
    /\b(sleeveless|tank|vest|singlet)\b|تاپ|رکابی|بدون آستین/i.test(descLower);
  const isLongSkirt =
    detailTags.includes('skirt_long') ||
    /\b(long\s*skirt|maxi|floor.?length|ankle.?length|full.?length|long\s*dress|long\s*gown|ball\s*gown)\b|دامن\s*بلند|دامن\s*ماکسی|پیراهن\s*بلند|لباس\s*بلند|ماکسی|تا\s*مچ\s*پا|تا\s*زمین/.test(
      descLower
    );
  const isMidiSkirt =
    !isLongSkirt &&
    (detailTags.includes('skirt_midi') ||
      /\b(midi|mid.?length|calf.?length|tea.?length)\b|دامن\s*میدی|تا\s*ساق|نیمه\s*بلند/.test(
        descLower
      ));
  const isMiniSkirt =
    !isLongSkirt &&
    !isMidiSkirt &&
    (detailTags.includes('skirt_mini') ||
      /\b(mini\s*skirt|miniskirt|short\s*skirt|tutu)\b|دامن\s*کوتاه|مینی\s*ژوپ|توتو/.test(descLower));
  const isSkirt =
    isWedding ||
    isLongSkirt ||
    isMidiSkirt ||
    isMiniSkirt ||
    input.bottomStyle === 'skirt' ||
    input.bottomStyle === 'dress' ||
    /\b(skirt|tutu|dress|gown|belly.?dance|arabic)\b|دامن|پیراهن|عربی|عروس|عروش/i.test(descLower);
  const isShorts =
    !isSkirt &&
    (input.bottomStyle === 'shorts' || isFootball || /\b(shorts)\b|شلوارک/i.test(descLower));
  const isNoBottom = !isWedding && !isSkirt && input.bottomStyle === 'none';
  const isDanceOutfit =
    isSkirt && /\b(dance|belly|arabic|ballet)\b|عربی|رقص|باله/i.test(descLower);

  const primaryColLower = input.primaryColor.toLowerCase();
  const resolvedPrimaryColor =
    isWedding &&
    (primaryColLower === '#9333ea' ||
      primaryColLower === '#7c3aed' ||
      primaryColLower === '#6b21a8' ||
      primaryColLower === '#1d4ed8' ||
      primaryColLower === '#1e293b' ||
      primaryColLower === '#111827')
      ? '#FFFFFF'
      : input.primaryColor;
  const resolvedSecondaryColor = isWedding ? '#E2E8F0' : input.secondaryColor;
  const resolvedAccentColor = isWedding ? input.accentColor ?? '#FACC15' : input.accentColor;

  const resolvedTopStyle: OutfitTopStyle =
    input.topStyle ?? (isCropTop ? 'crop' : isSleeveless ? 'sleeveless' : 'full');
  const resolvedBottomStyle: OutfitBottomStyle = isWedding || isSkirt
    ? input.bottomStyle === 'dress'
      ? 'dress'
      : 'skirt'
    : input.bottomStyle ?? (isShorts ? 'shorts' : 'pants');

  const torsoKind = isWedding
    ? 'wedding_gown'
    : isCropTop
      ? isDanceOutfit
        ? 'belly_top'
        : 'crop_top'
      : isSleeveless
        ? 'tank_top'
        : isFootball
          ? isStriped
            ? 'striped_jersey'
            : 'football_jersey'
          : isArmor
            ? 'knight_armor'
            : isAngel
              ? 'angel_robe'
              : isAstronaut
                ? 'astronaut_suit'
                : isRobe
                  ? 'wizard_robe'
                  : isSuperhero
                    ? 'superhero_suit'
                    : isPirate
                      ? 'pirate_coat'
                      : isChef
                        ? 'chef_coat'
                        : isPolice
                          ? 'police_uniform'
                          : isPilot
                            ? 'pilot_jacket'
                            : isDoctor
                              ? 'medical_coat'
                              : isManto
                                ? 'manto_edari'
                                : isFormal
                                  ? 'formal_suit'
                                  : isWinterCoat
                                    ? 'winter_coat'
                                    : isJacket
                                      ? 'hoodie_jacket'
                                      : 'tailored_shirt';

  const sleeveKind = isWedding
    ? 'wedding_gown'
    : isFootball
      ? 'short_sleeve'
      : isArmor
        ? 'knight_armor'
        : isAngel
          ? 'angel_robe'
          : isAstronaut
            ? 'astronaut_suit'
            : isWinterCoat
              ? 'winter_coat'
              : 'long_sleeve';

  const hasUpperSleeves = !isSleeveless;
  const hasForearmSleeves = hasUpperSleeves && !isFootball && sleeveKind !== 'short_sleeve';

  const layers: OutfitLayerAsset[] = [
    {
      slot: 'torso',
      boneId: 'chest',
      proceduralKind: torsoKind,
      primaryColor: resolvedPrimaryColor,
      secondaryColor: resolvedSecondaryColor,
      accentColor: resolvedAccentColor ?? '#F5C451',
      label: `${input.name} Torso`,
      offsetX: 0,
      offsetY: 0,
      scale: 1,
    },
    ...(hasUpperSleeves
      ? ([
          {
            slot: 'left_arm',
            boneId: 'left_upper_arm',
            proceduralKind: sleeveKind,
            primaryColor: resolvedPrimaryColor,
            secondaryColor: resolvedSecondaryColor,
            accentColor: resolvedAccentColor,
            label: `${input.name} Left Upper Sleeve`,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
          },
          {
            slot: 'right_arm',
            boneId: 'right_upper_arm',
            proceduralKind: sleeveKind,
            primaryColor: resolvedPrimaryColor,
            secondaryColor: resolvedSecondaryColor,
            accentColor: resolvedAccentColor,
            label: `${input.name} Right Upper Sleeve`,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
          },
        ] as OutfitLayerAsset[])
      : []),
    ...(hasForearmSleeves
      ? ([
          {
            slot: 'left_forearm',
            boneId: 'left_forearm',
            proceduralKind: sleeveKind,
            primaryColor: resolvedPrimaryColor,
            secondaryColor: resolvedSecondaryColor,
            accentColor: resolvedAccentColor,
            label: `${input.name} Left Forearm Sleeve`,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
          },
          {
            slot: 'right_forearm',
            boneId: 'right_forearm',
            proceduralKind: sleeveKind,
            primaryColor: resolvedPrimaryColor,
            secondaryColor: resolvedSecondaryColor,
            accentColor: resolvedAccentColor,
            label: `${input.name} Right Forearm Sleeve`,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
          },
        ] as OutfitLayerAsset[])
      : []),
    ...(isManto
      ? ([
          {
            slot: 'left_leg',
            boneId: 'left_thigh',
            proceduralKind: 'formal_suit',
            primaryColor: '#352115',
            secondaryColor: '#24160E',
            accentColor: resolvedAccentColor ?? '#DFC7A7',
            label: `${input.name} Left Trouser`,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
          },
          {
            slot: 'right_leg',
            boneId: 'right_thigh',
            proceduralKind: 'formal_suit',
            primaryColor: '#352115',
            secondaryColor: '#24160E',
            accentColor: resolvedAccentColor ?? '#DFC7A7',
            label: `${input.name} Right Trouser`,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
          },
          {
            slot: 'left_shin',
            boneId: 'left_lower_leg',
            proceduralKind: 'formal_suit',
            primaryColor: '#352115',
            secondaryColor: '#24160E',
            accentColor: resolvedAccentColor ?? '#DFC7A7',
            label: `${input.name} Left Shin`,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
          },
          {
            slot: 'right_shin',
            boneId: 'right_lower_leg',
            proceduralKind: 'formal_suit',
            primaryColor: '#352115',
            secondaryColor: '#24160E',
            accentColor: resolvedAccentColor ?? '#DFC7A7',
            label: `${input.name} Right Shin`,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
          },
          {
            slot: 'skirt',
            boneId: 'pelvis',
            proceduralKind: 'manto_long_coat',
            primaryColor: resolvedPrimaryColor,
            secondaryColor: resolvedSecondaryColor,
            accentColor: resolvedAccentColor ?? '#DFC7A7',
            label: `${input.name} Long Coat Hem`,
            offsetX: 0,
            offsetY: 0,
            scale: 1,
          },
        ] as OutfitLayerAsset[])
      : isSkirt
        ? ([
            {
              slot: 'skirt',
              boneId: 'pelvis',
              proceduralKind: isLongSkirt
                ? isWedding
                  ? 'wedding_long_skirt'
                  : isDanceOutfit
                    ? 'dance_long_skirt'
                    : 'long_skirt'
                : isMidiSkirt
                  ? 'midi_skirt'
                  : isWedding
                    ? 'wedding_skirt'
                    : isDanceOutfit
                      ? 'dance_skirt'
                      : 'pleated_skirt',
              primaryColor: resolvedPrimaryColor,
              secondaryColor: resolvedSecondaryColor,
              accentColor: resolvedAccentColor ?? '#FACC15',
              label: `${input.name} Skirt`,
              offsetX: 0,
              offsetY: 0,
              scale: 1,
            },
          ] as OutfitLayerAsset[])
        : isNoBottom
          ? []
          : ([
              {
                slot: 'left_leg',
                boneId: 'left_thigh',
                proceduralKind: isShorts ? 'football_shorts_sock' : torsoKind,
                primaryColor: isFootball ? resolvedSecondaryColor : resolvedPrimaryColor,
                secondaryColor: resolvedPrimaryColor,
                accentColor: resolvedAccentColor ?? resolvedSecondaryColor,
                label: `${input.name} Left Leg`,
                offsetX: 0,
                offsetY: 0,
                scale: 1,
              },
              {
                slot: 'right_leg',
                boneId: 'right_thigh',
                proceduralKind: isShorts ? 'football_shorts_sock' : torsoKind,
                primaryColor: isFootball ? resolvedSecondaryColor : resolvedPrimaryColor,
                secondaryColor: resolvedPrimaryColor,
                accentColor: resolvedAccentColor ?? resolvedSecondaryColor,
                label: `${input.name} Right Leg`,
                offsetX: 0,
                offsetY: 0,
                scale: 1,
              },
              ...(!isShorts || isFootball
                ? ([
                    {
                      slot: 'left_shin',
                      boneId: 'left_lower_leg',
                      proceduralKind: isFootball ? 'football_socks' : torsoKind,
                      primaryColor: resolvedPrimaryColor,
                      secondaryColor: resolvedSecondaryColor,
                      accentColor: resolvedAccentColor,
                      label: `${input.name} Left Lower Leg`,
                      offsetX: 0,
                      offsetY: 0,
                      scale: 1,
                    },
                    {
                      slot: 'right_shin',
                      boneId: 'right_lower_leg',
                      proceduralKind: isFootball ? 'football_socks' : torsoKind,
                      primaryColor: resolvedPrimaryColor,
                      secondaryColor: resolvedSecondaryColor,
                      accentColor: resolvedAccentColor,
                      label: `${input.name} Right Lower Leg`,
                      offsetX: 0,
                      offsetY: 0,
                      scale: 1,
                    },
                  ] as OutfitLayerAsset[])
                : []),
            ] as OutfitLayerAsset[])),
    {
      slot: 'footwear',
      boneId: 'left_foot',
      proceduralKind: isFootball
        ? 'football_cleats'
        : isDanceOutfit || isSkirt
          ? 'dance_slippers'
          : 'dress_boots',
      primaryColor: isAngel ? '#F5C451' : isDanceOutfit || isSkirt ? resolvedPrimaryColor : footwearColor,
      secondaryColor: resolvedSecondaryColor,
      accentColor: resolvedAccentColor,
      label: isFootball
        ? 'Football Boots'
        : isWedding
          ? 'Bridal Slippers'
          : isAngel
            ? 'Golden Sandals'
            : isDanceOutfit || isSkirt
              ? 'Dance Slippers'
              : 'Uniform Boots',
      offsetX: 0,
      offsetY: 0,
      scale: 1,
    },
  ];

  if (input.includeHeadwear || isPilot) {
    layers.push({
      slot: 'headwear',
      boneId: 'head',
      proceduralKind: isPilot ? 'pilot_cap' : 'sports_cap',
      primaryColor: input.primaryColor,
      secondaryColor: input.accentColor ?? '#F5C451',
      label: input.headwearLabel ?? (isPilot ? 'Pilot Captain Cap' : 'Cap'),
      offsetX: 0,
      offsetY: 0,
      scale: 1,
    });
  }

  if (input.pixelParts && input.pixelParts.length > 0) {
    const slotFromPart = (p: ArticulatedAssetPart): OutfitLayerAsset['slot'] | null => {
      const id = p.id.toLowerCase();
      const bone = p.motion?.boneId?.toLowerCase() ?? '';
      if (id === 'torso' || id.includes('chest') || id.includes('torso') || bone === 'chest' || bone === 'spine') return 'torso';
      if (id === 'left_arm' || id.includes('left_upper_arm') || bone === 'left_upper_arm') return 'left_arm';
      if (id === 'right_arm' || id.includes('right_upper_arm') || bone === 'right_upper_arm') return 'right_arm';
      if (id === 'left_forearm' || bone === 'left_forearm') return 'left_forearm';
      if (id === 'right_forearm' || bone === 'right_forearm') return 'right_forearm';
      if (id === 'left_leg' || id.includes('left_thigh') || bone === 'left_thigh') return 'left_leg';
      if (id === 'right_leg' || id.includes('right_thigh') || bone === 'right_thigh') return 'right_leg';
      if (id === 'left_shin' || id.includes('left_lower_leg') || bone === 'left_lower_leg') return 'left_shin';
      if (id === 'right_shin' || id.includes('right_lower_leg') || bone === 'right_lower_leg') return 'right_shin';
      if (id === 'skirt' || id.includes('skirt') || id.includes('dress') || id.includes('robe_hem')) return 'skirt';
      if (id === 'footwear' || id.includes('foot') || id.includes('shoe') || id.includes('boot') || bone === 'left_foot' || bone === 'right_foot') return 'footwear';
      if (id === 'headwear' || id.includes('hat') || id.includes('cap') || id.includes('helmet') || id.includes('hood') || bone === 'head') return 'headwear';
      return null;
    };

    const partBySlot = new Map<OutfitLayerAsset['slot'], ArticulatedAssetPart>();
    for (const p of input.pixelParts) {
      const slot = slotFromPart(p);
      if (slot && !partBySlot.has(slot)) {
        partBySlot.set(slot, p);
      }
    }

    for (const layer of layers) {
      const matched = partBySlot.get(layer.slot);
      if (matched) {
        layer.pixelPart = matched;
      }
    }

    const skirtPart = partBySlot.get('skirt');
    if (skirtPart && !layers.some((l) => l.slot === 'skirt')) {
      layers.push({
        slot: 'skirt',
        boneId: 'pelvis',
        proceduralKind: torsoKind,
        primaryColor: resolvedPrimaryColor,
        secondaryColor: resolvedSecondaryColor,
        accentColor: resolvedAccentColor ?? '#FACC15',
        label: `${input.name} Skirt`,
        offsetX: 0,
        offsetY: 0,
        scale: 1,
        pixelPart: skirtPart,
      });
    }

    const headPart = partBySlot.get('headwear');
    if (headPart && !layers.some((l) => l.slot === 'headwear')) {
      layers.push({
        slot: 'headwear',
        boneId: 'head',
        proceduralKind: torsoKind,
        primaryColor: resolvedPrimaryColor,
        secondaryColor: resolvedAccentColor ?? '#F5C451',
        label: input.headwearLabel ?? `${input.name} Headwear`,
        offsetX: 0,
        offsetY: 0,
        scale: 1,
        pixelPart: headPart,
      });
    }
  }

  const finalLayers = layers.map((layer) => ({
    ...layer,
    ...(patternTag &&
    layer.slot !== 'footwear' &&
    layer.slot !== 'headwear'
      ? { pattern: patternTag }
      : {}),
    ...(detailTags.length > 0 ? { details: detailTags } : {}),
  }));

  return {
    id: input.id,
    name: input.name,
    role: input.role,
    description: input.description,
    primaryColor: resolvedPrimaryColor,
    secondaryColor: resolvedSecondaryColor,
    accentColor: resolvedAccentColor,
    styleTag: input.styleTag,
    topStyle: resolvedTopStyle,
    bottomStyle: resolvedBottomStyle,
    ...hasDetailPayload,
    layers: finalLayers,
    sourceImageUrl: input.sourceImageUrl,
    createdAt: Date.now(),
  };
}

export function socketToDefaultBone(socket: AttachmentSocketId): PropObjectSpec['boneId'] {
  switch (socket) {
    case 'head_top':
    case 'eyes_bridge':
    case 'mouth_target':
      return 'head';
    case 'neck':
      return 'neck';
    case 'chest_center':
    case 'back_wings':
      return 'chest';
    case 'waist':
    case 'scene_seat':
      return 'pelvis';
    case 'left_wrist':
      return 'left_wrist';
    case 'right_wrist':
      return 'right_wrist';
    case 'left_hand_grip':
      return 'left_hand';
    case 'right_hand_grip':
      return 'right_hand';
    default:
      return 'root';
  }
}

export function buildAccessorySpec(input: {
  id: string;
  name: string;
  description: string;
  socket: AttachmentSocketId;
  boneId?: BoneId;
  proceduralKind?: string;
  primaryColor?: string;
  imageUrl?: string;
  pixelSprite?: PixelSpriteGrid;
  articulatedAsset?: ArticulatedAssetSpec;
}): AccessorySpec {
  const combinedText = `${input.name} ${input.description} ${input.proceduralKind ?? ''}`;
  const inferredFingerBone =
    input.boneId ??
    (input.socket === 'left_hand_grip' ||
    input.socket === 'right_hand_grip' ||
    input.socket === 'left_wrist' ||
    input.socket === 'right_wrist' ||
    /\b(ring|انگشتر|حلقه)\b/i.test(combinedText)
      ? inferTargetFingerBoneFromText(combinedText)
      : undefined);
  const resolvedBoneId: BoneId =
    inferredFingerBone ?? socketToDefaultBone(input.socket) ?? 'head';
  const resolvedSocket: AttachmentSocketId = inferredFingerBone
    ? inferredFingerBone.startsWith('left_')
      ? 'left_hand_grip'
      : 'right_hand_grip'
    : input.socket;

  return {
    id: input.id,
    name: input.name,
    description: input.description,
    socket: resolvedSocket,
    boneId: resolvedBoneId,
    imageUrl: input.imageUrl,
    pixelSprite: input.pixelSprite,
    articulatedAsset: input.articulatedAsset,
    proceduralKind:
      input.proceduralKind ??
      (inferredFingerBone ? 'ring' : inferProceduralKind(input.name)),
    primaryColor: input.primaryColor ?? '#12131A',
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    rotation: 0,
    visible: true,
  };
}

export function buildPropObjectSpec(input: {
  id: string;
  name: string;
  description: string;
  socket: AttachmentSocketId;
  boneId?: BoneId;
  physicsMode?: PropObjectSpec['physicsMode'];
  proceduralKind?: string;
  primaryColor?: string;
  secondaryColor?: string;
  imageUrl?: string;
  secondaryImageUrl?: string;
  pixelSprite?: PixelSpriteGrid;
  articulatedAsset?: ArticulatedAssetSpec;
}): PropObjectSpec {
  const kind = input.proceduralKind ?? inferProceduralKind(input.name);
  const hasExplicitBone = Boolean(input.boneId && input.boneId !== 'root');
  const isVehicle =
    kind === 'car' ||
    kind === 'truck' ||
    kind === 'ambulance' ||
    kind === 'train' ||
    kind === 'bicycle' ||
    kind === 'motorcycle' ||
    kind === 'airplane' ||
    kind === 'helicopter' ||
    kind === 'boat' ||
    kind === 'rocket';
  const isGroundedFurniture =
    kind === 'desk' ||
    kind === 'table' ||
    kind === 'chair' ||
    kind === 'sofa' ||
    kind === 'throne' ||
    kind === 'piano';
  const resolvedSocket: AttachmentSocketId =
    !hasExplicitBone &&
    (isVehicle || isGroundedFurniture) &&
    (input.socket === 'scene_foreground' ||
      input.socket === 'left_hand_grip' ||
      input.socket === 'right_hand_grip')
      ? 'ground_front'
      : input.socket;
  const resolvedPhysics =
    input.physicsMode ??
    (hasExplicitBone
      ? 'attached'
      : isVehicle || isGroundedFurniture
        ? 'ground'
        : resolvedSocket === 'head_top'
          ? 'head_balance'
          : 'attached');

  return {
    id: input.id,
    name: input.name,
    description: input.description,
    socket: resolvedSocket,
    boneId: hasExplicitBone ? input.boneId! : socketToDefaultBone(resolvedSocket),
    imageUrl: input.imageUrl,
    secondaryImageUrl: input.secondaryImageUrl,
    pixelSprite: input.pixelSprite,
    articulatedAsset: input.articulatedAsset,
    proceduralKind: kind,
    primaryColor: input.primaryColor,
    secondaryColor: input.secondaryColor,
    anchorX: 0.5,
    anchorY: isVehicle || isGroundedFurniture ? 0.94 : resolvedSocket === 'head_top' ? 0.92 : 0.5,
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    rotation: 0,
    physicsMode: resolvedPhysics,
    biteProgress: 0,
    visible: true,
  };
}

export function buildSceneSpec(input: {
  id: string;
  name: string;
  role: string;
  description: string;
  mood: SceneSpec['mood'];
  proceduralKind?: string;
  backgroundUrl?: string;
  foregroundOverlayKind?: SceneSpec['foregroundOverlayKind'];
  palette?: SceneSpec['palette'];
  pixelArtSpec?: ArticulatedAssetSpec;
}): SceneSpec {
  return {
    id: input.id,
    name: input.name,
    role: input.role,
    description: input.description,
    mood: input.mood,
    backgroundUrl: input.backgroundUrl,
    proceduralKind: input.proceduralKind ?? input.mood,
    palette: input.palette ?? {
      skyTop: '#0F172A',
      skyBottom: '#1E293B',
      midground: '#334155',
      ground: '#1F2937',
      accent: '#38BDF8',
    },
    ...(input.pixelArtSpec ? { pixelArtSpec: input.pixelArtSpec } : {}),
    parallaxStrength: 0.35,
    foregroundOverlayKind: input.foregroundOverlayKind ?? 'none',
  };
}

export function inferProceduralKind(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('banana') || n.includes('موز')) return 'banana';
  if (n.includes('volleyball') || n.includes('والیبال')) return 'volleyball';
  if (n.includes('basketball') || n.includes('بسکتبال')) return 'basketball';
  if (n.includes('football') || n.includes('soccer') || n.includes('فوتبال')) return 'football';
  if (n.includes('crown') || n.includes('تاج')) return 'crown';
  if (n.includes('cowboy')) return 'cowboy_hat';
  if (n.includes('beanie') || n.includes('winter hat')) return 'beanie';
  if (n.includes('helmet') || n.includes('کلاه ایمنی')) return 'helmet';
  if (n.includes('cap') || n.includes('hat') || n.includes('کلاه')) return 'baseball_cap';
  if (
    n.trim() === 'ball' ||
    n.trim() === 'توپ' ||
    /\b(soccer|football|sports\s+ball|bouncing\s+ball)\b/.test(n) ||
    /توپ\s*(فوتبال|ورزشی)/.test(n)
  ) {
    return 'football';
  }
  if (
    n.includes('motorcycle') ||
    n.includes('motorbike') ||
    n.includes('scooter') ||
    n.includes('vespa') ||
    n.includes('موتور') ||
    n.includes('اسکوتر')
  ) {
    return 'motorcycle';
  }
  if (n.includes('bicycle') || n.includes('bike') || n.includes('دوچرخه')) {
    return 'bicycle';
  }
  if (/\b(helicopter|chopper)\b/.test(n) || n.includes('هلیکوپتر') || n.includes('بالگرد')) {
    return 'helicopter';
  }
  if (
    n.includes('airplane') ||
    n.includes('aircraft') ||
    n.includes('aeroplane') ||
    /\b(plane|jet|biplane)\b/.test(n) ||
    n.includes('هواپیما') ||
    /\bجت\b/.test(n)
  ) {
    return 'airplane';
  }
  if (/\b(rocket|spaceship|shuttle)\b/.test(n) || n.includes('موشک') || n.includes('راکت')) {
    return 'rocket';
  }
  if (/\b(boat|ship|yacht|sailboat)\b/.test(n) || n.includes('کشتی') || n.includes('قایق')) {
    return 'boat';
  }
  if (
    n.includes('ambulance') ||
    n.includes('paramedic') ||
    n.includes('امبولانس') ||
    n.includes('آمبولانس') ||
    n.includes('اورژانس')
  ) {
    return 'ambulance';
  }
  if (
    n.includes('truck') ||
    n.includes('fire truck') ||
    n.includes('lorry') ||
    n.includes('pickup') ||
    n.includes('van') ||
    n.includes('bus') ||
    n.includes('کامیون') ||
    n.includes('وانت') ||
    n.includes('اتوبوس') ||
    n.includes('آتش')
  ) {
    return 'truck';
  }
  if (
    n.includes('train') ||
    n.includes('locomotive') ||
    n.includes('subway') ||
    n.includes('tram') ||
    n.includes('قطار') ||
    n.includes('لوکوموتیو') ||
    n.includes('مترو')
  ) {
    return 'train';
  }
  if (
    n.includes('car') ||
    n.includes('vehicle') ||
    n.includes('convertible') ||
    n.includes('sedan') ||
    n.includes('taxi') ||
    n.includes('jeep') ||
    n.includes('racecar') ||
    n.includes('auto') ||
    n.includes('ماشین') ||
    n.includes('خودرو')
  ) {
    return 'car';
  }
  if (n.includes('sunglass') || n.includes('glasses') || n.includes('shades') || n.includes('عینک')) return 'sunglasses';
  if (n.includes('stethoscope')) return 'stethoscope';
  if (n.includes('microphone') || n.includes('mic') || n.includes('میکروفون')) return 'microphone';
  if (n.includes('laptop') || n.includes('macbook') || n.includes('notebook') || /لپ.?تاپ|لپتاپ/.test(n)) return 'laptop';
  if (/\b(monitor|display|desktop\s*screen|computer\s*screen)\b/.test(n) || n.includes('مانیتور') || n.includes('نمایشگر')) {
    return 'monitor';
  }
  if (/\b(desk|workstation|study\s*table)\b/.test(n) || /میز\s*(کار|تحریر|کامپیوتر|اداری)/.test(n)) {
    return 'desk';
  }
  if (/\btable\b/.test(n) || n.includes('میز')) {
    return 'table';
  }
  if (/\bthrone\b/.test(n) || n.includes('تخت سلطنت')) return 'throne';
  if (/\b(sofa|couch|loveseat)\b/.test(n) || (n.includes('مبل') && !n.includes('دمبل')) || n.includes('کاناپه')) return 'sofa';
  if (/\bpiano\b/.test(n) || n.includes('پیانو')) return 'piano';
  if (
    n.includes('wine') ||
    n.includes('goblet') ||
    n.includes('chalice') ||
    n.includes('champagne') ||
    n.includes('شراب') ||
    n.includes('جام شراب') ||
    n.includes('پیک')
  ) {
    return 'wine_glass';
  }
  if (n.includes('coffee') || n.includes('espresso') || n.includes('latte') || n.includes('قهوه')) return 'coffee';
  if (n.includes('trophy') || n.includes('تندیس') || n.includes('جام قهرمانی') || (n.includes('جام') && !n.includes('شراب'))) {
    return 'trophy';
  }
  if (
    n.includes('glass') ||
    n.includes('cup') ||
    n.includes('mug') ||
    n.includes('tea') ||
    n.includes('juice') ||
    n.includes('cocktail') ||
    n.includes('drink') ||
    n.includes('لیوان') ||
    n.includes('فنجان') ||
    n.includes('چای')
  ) {
    return 'glass_cup';
  }
  if (n.includes('bottle') || n.includes('flask') || n.includes('potion') || n.includes('بطری')) return 'bottle';
  if (n.includes('phone') || n.includes('smartphone') || n.includes('mobile') || n.includes('iphone') || n.includes('موبایل') || n.includes('گوشی')) {
    return 'phone';
  }
  if (n.includes('camera') || n.includes('دوربین')) return 'camera';
  if (n.includes('umbrella') || n.includes('چتر')) return 'umbrella';
  if (n.includes('halo') || n.includes('هاله')) return 'halo';
  const hasWingWord =
    /\b(wing|wings)\b|(?:^|[\s،,.])بال(?:های|‌ها|های|ها|\s*(?:فرشته|اژدها|پرنده|ربات|مکانیک|آهنی)|[\s،,.]|$)/i.test(
      n
    );
  if (n.includes('dragon') && hasWingWord) return 'dragon_wings';
  if ((n.includes('mechanical') || n.includes('robot') || n.includes('cyber')) && hasWingWord) return 'mechanical_wings';
  if (n.includes('angel') && hasWingWord) return 'angel_wings';
  if (n.includes('bird') && hasWingWord) return 'bird_wings';
  if (hasWingWord) return 'angel_wings';
  if (n.includes('headphone')) return 'headphones';
  if (n.includes('calculator')) return 'calculator';
  if (n.includes('guitar') || n.includes('گیتار')) return 'guitar';
  if (n.includes('pizza') || n.includes('پیتزا')) return 'pizza';
  if (n.includes('chair') || n.includes('armchair') || n.includes('stool') || n.includes('صندلی')) return 'chair';
  if (n.includes('book') || n.includes('کتاب')) return 'book';
  if (n.includes('yoke') || n.includes('steering')) return 'flight_yoke';
  if (n.includes('headset')) return 'pilot_headset';
  if (
    n.includes('scarf') ||
    n.includes('sash') ||
    n.includes('belt') ||
    n.includes('kerchief') ||
    n.includes('bandana') ||
    n.includes('دستمال') ||
    n.includes('شال') ||
    n.includes('کمربند')
  ) {
    return 'waist_scarf';
  }
  if (n.includes('necklace') || n.includes('collar') || n.includes('bowtie') || n.includes('گردنبند')) {
    return 'necklace';
  }
  if (n.includes('bracelet') || n.includes('bangle') || n.includes('watch') || n.includes('دستبند') || n.includes('ساعت')) {
    return 'bracelet';
  }
  if (n.includes('tambourine') || n.includes('دف') || n.includes('دایره')) return 'tambourine';
  if (n.includes('sword') || n.includes('شمشیر')) return 'sword';
  if (n.includes('flower') || n.includes('rose') || n.includes('گل')) return 'flower';
  if (n.includes('apple') || n.includes('سیب')) return 'apple';
  if (n.includes('watermelon') || n.includes('هندوانه') || n.includes('هندونه')) return 'watermelon';
  if (n.includes('orange') || n.includes('پرتقال') || n.includes('نارنگی')) return 'orange';
  if (n.includes('strawberry') || n.includes('توت فرنگی')) return 'strawberry';
  if (n.includes('grapes') || n.includes('انگور')) return 'grapes';
  if (n.includes('pineapple') || n.includes('آناناس') || n.includes('اناناس')) return 'pineapple';
  if (n.includes('burger') || n.includes('همبرگر') || n.includes('برگر')) return 'burger';
  if (n.includes('ice cream') || n.includes('بستنی')) return 'ice_cream';
  if (n.includes('plate') || n.includes('بشقاب') || n.includes('دیس')) return 'plate';
  if (n.includes('bowl') || n.includes('کاسه') || n.includes('پیاله')) return 'bowl';
  if (n.includes('pan') || n.includes('ماهیتابه') || n.includes('تابه')) return 'pan';
  if (n.includes('pot') || n.includes('قابلمه') || n.includes('دیگ')) return 'pot';
  if (n.includes('teapot') || n.includes('قوری') || n.includes('کتری')) return 'teapot';
  if (n.includes('fork') || n.includes('spoon') || n.includes('چنگال') || n.includes('قاشق')) return 'cutlery';
  if (n.includes('syringe') || n.includes('سرم') || n.includes('آمپول') || n.includes('امپول')) return 'syringe';
  if (n.includes('wrench') || n.includes('آچار') || n.includes('اچار')) return 'wrench';
  if (n.includes('gun') || n.includes('تفنگ') || n.includes('کلت')) return 'gun';
  if (n.includes('marker') || n.includes('ماژیک')) return 'marker';
  if (n.includes('chalkboard') || n.includes('تخته سیاه') || n.includes('تخته کلاس')) return 'chalkboard';
  if (n.includes('flashlight') || n.includes('چراغ قوه')) return 'flashlight';
  if (n.includes('controller') || n.includes('gamepad') || n.includes('دسته بازی')) return 'gamepad';
  if (n.includes('dumbbell') || n.includes('دمبل')) return 'dumbbell';
  return 'generic_prop';
}
