'use client';

import { AnimationController } from '@gurilai/character-animation';
import { GorillaCore } from '@gurilai/character-core';
import { FacialController } from '@gurilai/character-face';
import { GurilaiRenderer } from '@gurilai/character-renderer';
import type { SavedCharacterStatePayload } from '@gurilai/shared-types';

export interface WardrobePreviewRequest {
  key: string;
  snapshot: SavedCharacterStatePayload;
  cropMode: 'full' | 'outfit' | 'diff';
}

interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function getOpaqueBounds(canvas: HTMLCanvasElement, minYRatio = 0): Bounds | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const { width, height } = canvas;
  const img = ctx.getImageData(0, 0, width, height).data;
  const startY = Math.max(0, Math.floor(height * minYRatio));
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = startY; y < height; y += 1) {
    const row = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      if (img[row + x * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { minX, minY, maxX, maxY };
}

function getDiffBounds(base: HTMLCanvasElement, target: HTMLCanvasElement): Bounds | null {
  if (base.width !== target.width || base.height !== target.height) {
    return getOpaqueBounds(target);
  }
  const bCtx = base.getContext('2d', { willReadFrequently: true });
  const tCtx = target.getContext('2d', { willReadFrequently: true });
  if (!bCtx || !tCtx) return getOpaqueBounds(target);

  const { width, height } = target;
  const bData = bCtx.getImageData(0, 0, width, height).data;
  const tData = tCtx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const row = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      const idx = row + x * 4;
      const dr = Math.abs(tData[idx] - bData[idx]);
      const dg = Math.abs(tData[idx + 1] - bData[idx + 1]);
      const db = Math.abs(tData[idx + 2] - bData[idx + 2]);
      const da = Math.abs(tData[idx + 3] - bData[idx + 3]);
      if (tData[idx + 3] > 20 && dr + dg + db + da > 44) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return getOpaqueBounds(target);
  return { minX, minY, maxX, maxY };
}

function cropCanvasRegion(
  src: HTMLCanvasElement,
  bounds: Bounds,
  padding: number,
  minSpan: number,
  outSize = 128
): string {
  const out = document.createElement('canvas');
  out.width = outSize;
  out.height = outSize;
  const ctx = out.getContext('2d');
  if (!ctx) return '';

  const rawW = bounds.maxX - bounds.minX + 1;
  const rawH = bounds.maxY - bounds.minY + 1;
  const span = Math.min(Math.max(src.width, src.height), Math.max(minSpan, Math.max(rawW, rawH) + padding * 2));
  const cx = (bounds.minX + bounds.maxX + 1) * 0.5;
  const cy = (bounds.minY + bounds.maxY + 1) * 0.5;

  const sx = Math.max(0, Math.min(Math.max(0, src.width - span), cx - span * 0.5));
  const sy = Math.max(0, Math.min(Math.max(0, src.height - span), cy - span * 0.5));
  const sw = Math.min(span, src.width - sx);
  const sh = Math.min(span, src.height - sy);

  ctx.imageSmoothingEnabled = false;
  const destSize = Math.round(outSize * 0.94);
  const offset = Math.round((outSize - destSize) * 0.5);
  ctx.drawImage(src, sx, sy, sw, sh, offset, offset, destSize, destSize);
  return out.toDataURL('image/png');
}

export async function renderCharacterPreviewBatch(
  baseSnapshot: SavedCharacterStatePayload,
  requests: WardrobePreviewRequest[]
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  if (typeof document === 'undefined' || requests.length === 0) return result;

  const host = document.createElement('div');
  host.style.cssText =
    'position:fixed;left:-9999px;top:0;width:240px;height:300px;pointer-events:none;opacity:0;overflow:hidden;';
  document.body.appendChild(host);

  const core = new GorillaCore('wardrobe-thumb-batch', {
    role: 'default',
    expression: 'happy',
  });
  const facial = new FacialController();
  facial.setExpression('happy');
  const animation = new AnimationController(facial);
  animation.stop();
  animation.pause();

  const renderer = new GurilaiRenderer(core, animation);

  try {
    await renderer.mount(host);
    renderer.setShowScene(false);

    core.restoreSnapshot(baseSnapshot);
    facial.setExpression('happy');
    animation.stop();
    animation.pause();
    const baseCanvas = renderer.captureTransparentCanvas();
    const fullBaseBounds = baseCanvas ? getOpaqueBounds(baseCanvas) : null;

    for (const item of requests) {
      core.restoreSnapshot(item.snapshot);
      facial.setExpression('happy');
      animation.stop();
      animation.pause();
      const canvas = renderer.captureTransparentCanvas();
      if (!canvas) continue;

      const wholeBounds = getOpaqueBounds(canvas) ?? fullBaseBounds;
      if (!wholeBounds) continue;

      if (item.cropMode === 'outfit') {
        const charH = wholeBounds.maxY - wholeBounds.minY + 1;
        const neckCutY = Math.round(wholeBounds.minY + charH * 0.37);
        const outfitBounds =
          getOpaqueBounds(canvas, neckCutY / canvas.height) ?? {
            ...wholeBounds,
            minY: neckCutY,
          };
        result[item.key] = cropCanvasRegion(canvas, outfitBounds, 8, 92, 128);
      } else if (item.cropMode === 'diff' && baseCanvas) {
        const diffBounds = getDiffBounds(baseCanvas, canvas) ?? wholeBounds;
        result[item.key] = cropCanvasRegion(canvas, diffBounds, 14, 84, 128);
      } else {
        result[item.key] = cropCanvasRegion(canvas, wholeBounds, 8, 120, 128);
      }
    }
  } finally {
    renderer.destroy();
    host.remove();
  }

  return result;
}
