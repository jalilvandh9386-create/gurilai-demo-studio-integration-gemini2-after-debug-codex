import type {
  ArticulatedAssetPart,
  CharacterIdentitySpec,
  FacialParameters,
  HandPoseName,
  OutfitLayerAsset,
  PixelSpriteGrid,
} from '@gurilai/shared-types';
import { Texture } from 'pixi.js';
import type { SegmentedPartTexture } from './SpriteSegmenter';

/**
 * Generates crisp, cel-shaded pixel-art textures on low-res canvases and scales them with
 * nearest-neighbor filtering so every bone segment matches Friendly_Pixel_Gorilla_Sprite_0d6ceeda.png.
 */
function createPixelCanvas(w: number, h: number): {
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

function toNearestTexture(canvas: HTMLCanvasElement): Texture {
  const tex = Texture.from(canvas);
  if (tex.source) {
    tex.source.scaleMode = 'nearest';
  }
  return tex;
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function renderPixelGrid(rows: string[], palette: Record<string, string>): HTMLCanvasElement {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const { canvas, ctx } = createPixelCanvas(w, h);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const col = palette[ch];
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return canvas;
}

function mirrorCanvasX(src: HTMLCanvasElement): HTMLCanvasElement {
  const { canvas, ctx } = createPixelCanvas(src.width, src.height);
  ctx.save();
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  ctx.restore();
  return canvas;
}

function shadeHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return hex;
  const r = (num >> 16) & 0xff;
  const g = (num >> 8) & 0xff;
  const b = num & 0xff;
  const adj = (v: number) =>
    Math.max(0, Math.min(255, Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))));
  return `#${adj(r).toString(16).padStart(2, '0')}${adj(g).toString(16).padStart(2, '0')}${adj(b).toString(16).padStart(2, '0')}`;
}

function drawOutlinedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  outline: string,
  highlight?: string
): void {
  px(ctx, x + 1, y, w - 2, h, outline);
  px(ctx, x, y + 1, w, h - 2, outline);
  px(ctx, x + 1, y + 1, w - 2, h - 2, fill);
  if (highlight) {
    px(ctx, x + 2, y + 1, Math.max(1, w - 4), 2, highlight);
  }
}

export type CelShadedPartTexture = SegmentedPartTexture;

export interface CelShadedGorillaRigTextures {
  torso: CelShadedPartTexture;
  headBase: CelShadedPartTexture;
  leftEye: CelShadedPartTexture;
  rightEye: CelShadedPartTexture;
  leftEyebrow: CelShadedPartTexture;
  rightEyebrow: CelShadedPartTexture;
  mouthSmile: CelShadedPartTexture;
  leftUpperArm: CelShadedPartTexture;
  leftForearm: CelShadedPartTexture;
  leftHand: CelShadedPartTexture;
  leftHandClosed: CelShadedPartTexture;
  leftPalm: CelShadedPartTexture;
  leftHandPoses: Record<HandPoseName, CelShadedPartTexture>;
  rightUpperArm: CelShadedPartTexture;
  rightForearm: CelShadedPartTexture;
  rightHand: CelShadedPartTexture;
  rightHandClosed: CelShadedPartTexture;
  rightPalm: CelShadedPartTexture;
  rightHandPoses: Record<HandPoseName, CelShadedPartTexture>;
  fingerThumb: CelShadedPartTexture;
  fingerIndex: CelShadedPartTexture;
  fingerMiddle: CelShadedPartTexture;
  fingerRing: CelShadedPartTexture;
  fingerPinky: CelShadedPartTexture;
  leftThigh: CelShadedPartTexture;
  leftLowerLeg: CelShadedPartTexture;
  leftFoot: CelShadedPartTexture;
  rightThigh: CelShadedPartTexture;
  rightLowerLeg: CelShadedPartTexture;
  rightFoot: CelShadedPartTexture;
  pelvisBridge: CelShadedPartTexture;
  shoulderCap: CelShadedPartTexture;
  hipCap: CelShadedPartTexture;
  toePad: CelShadedPartTexture;
}

export interface GorillaPartTextures {
  torso: Texture;
  headBase: Texture;
  upperArmLeft: Texture;
  upperArmRight: Texture;
  forearmLeft: Texture;
  forearmRight: Texture;
  handOpen: Texture;
  handClosed: Texture;
  thigh: Texture;
  lowerLeg: Texture;
  foot: Texture;
}

type CachedCelPartEntry = {
  canvas: HTMLCanvasElement;
  anchorX: number;
  anchorY: number;
};

type CachedCelCanvasRig = {
  torso: CachedCelPartEntry;
  headBase: CachedCelPartEntry;
  leftEye: CachedCelPartEntry;
  rightEye: CachedCelPartEntry;
  leftEyebrow: CachedCelPartEntry;
  rightEyebrow: CachedCelPartEntry;
  mouthSmile: CachedCelPartEntry;
  leftUpperArm: CachedCelPartEntry;
  leftForearm: CachedCelPartEntry;
  leftHand: CachedCelPartEntry;
  leftHandClosed: CachedCelPartEntry;
  leftPalm: CachedCelPartEntry;
  leftHandPoses: Record<HandPoseName, CachedCelPartEntry>;
  rightUpperArm: CachedCelPartEntry;
  rightForearm: CachedCelPartEntry;
  rightHand: CachedCelPartEntry;
  rightHandClosed: CachedCelPartEntry;
  rightPalm: CachedCelPartEntry;
  rightHandPoses: Record<HandPoseName, CachedCelPartEntry>;
  fingerThumb: CachedCelPartEntry;
  fingerIndex: CachedCelPartEntry;
  fingerMiddle: CachedCelPartEntry;
  fingerRing: CachedCelPartEntry;
  fingerPinky: CachedCelPartEntry;
  leftThigh: CachedCelPartEntry;
  leftLowerLeg: CachedCelPartEntry;
  leftFoot: CachedCelPartEntry;
  rightThigh: CachedCelPartEntry;
  rightLowerLeg: CachedCelPartEntry;
  rightFoot: CachedCelPartEntry;
  pelvisBridge: CachedCelPartEntry;
  shoulderCap: CachedCelPartEntry;
  hipCap: CachedCelPartEntry;
  toePad: CachedCelPartEntry;
};

const celCanvasRigCache = new Map<string, CachedCelCanvasRig>();

function hydrateCachedCelRig(cached: CachedCelCanvasRig, scale: number): CelShadedGorillaRigTextures {
  const wrap = (entry: CachedCelPartEntry): CelShadedPartTexture => ({
    texture: toNearestTexture(entry.canvas),
    canvas: entry.canvas,
    anchorX: entry.anchorX,
    anchorY: entry.anchorY,
    scale,
  });
  const leftHandOpenPart = wrap(cached.leftHand);
  const leftHandClosedPart = wrap(cached.leftHandClosed);
  const rightHandOpenPart = wrap(cached.rightHand);
  const rightHandClosedPart = wrap(cached.rightHandClosed);

  return {
    torso: wrap(cached.torso),
    headBase: wrap(cached.headBase),
    leftEye: wrap(cached.leftEye),
    rightEye: wrap(cached.rightEye),
    leftEyebrow: wrap(cached.leftEyebrow),
    rightEyebrow: wrap(cached.rightEyebrow),
    mouthSmile: wrap(cached.mouthSmile),
    leftUpperArm: wrap(cached.leftUpperArm),
    leftForearm: wrap(cached.leftForearm),
    leftHand: leftHandOpenPart,
    leftHandClosed: leftHandClosedPart,
    leftPalm: wrap(cached.leftPalm),
    leftHandPoses: {
      open: leftHandOpenPart,
      closed: leftHandClosedPart,
      grip: wrap(cached.leftHandPoses.grip),
      clap: wrap(cached.leftHandPoses.clap),
      point: wrap(cached.leftHandPoses.point),
      peace: wrap(cached.leftHandPoses.peace),
      thumbs_up: wrap(cached.leftHandPoses.thumbs_up),
      middle_finger: wrap(cached.leftHandPoses.middle_finger),
      pinch: wrap(cached.leftHandPoses.pinch),
    },
    rightUpperArm: wrap(cached.rightUpperArm),
    rightForearm: wrap(cached.rightForearm),
    rightHand: rightHandOpenPart,
    rightHandClosed: rightHandClosedPart,
    rightPalm: wrap(cached.rightPalm),
    rightHandPoses: {
      open: rightHandOpenPart,
      closed: rightHandClosedPart,
      grip: wrap(cached.rightHandPoses.grip),
      clap: wrap(cached.rightHandPoses.clap),
      point: wrap(cached.rightHandPoses.point),
      peace: wrap(cached.rightHandPoses.peace),
      thumbs_up: wrap(cached.rightHandPoses.thumbs_up),
      middle_finger: wrap(cached.rightHandPoses.middle_finger),
      pinch: wrap(cached.rightHandPoses.pinch),
    },
    fingerThumb: wrap(cached.fingerThumb),
    fingerIndex: wrap(cached.fingerIndex),
    fingerMiddle: wrap(cached.fingerMiddle),
    fingerRing: wrap(cached.fingerRing),
    fingerPinky: wrap(cached.fingerPinky),
    leftThigh: wrap(cached.leftThigh),
    leftLowerLeg: wrap(cached.leftLowerLeg),
    leftFoot: wrap(cached.leftFoot),
    rightThigh: wrap(cached.rightThigh),
    rightLowerLeg: wrap(cached.rightLowerLeg),
    rightFoot: wrap(cached.rightFoot),
    pelvisBridge: wrap(cached.pelvisBridge),
    shoulderCap: wrap(cached.shoulderCap),
    hipCap: wrap(cached.hipCap),
    toePad: wrap(cached.toePad),
  };
}

/**
 * Builds 100% pure procedural cel-shaded pixel-art textures for every articulated bone
 * of Gurilai, matching Friendly_Pixel_Gorilla_Sprite_0d6ceeda.png on a uniform 3x pixel grid.
 */
export function buildCelShadedGorillaRigTextures(
  identity: CharacterIdentitySpec
): CelShadedGorillaRigTextures {
  const PIXEL_SCALE = 3;
  const p = identity.palette;
  const celPalette: Record<string, string> = {
    K: p.outline || '#08070B',
    D: p.furDark || '#1C1822',
    F: p.furMid || '#312E3C',
    H: p.furHighlight || '#433F54',
    s: p.skinShadow || '#706480',
    M: '#887A98',
    L: p.skinMaskHighlight || '#9886A8',
    p: '#A483B6',
    W: p.sclera || '#FCFCFD',
    a: p.irisDark || '#44260C',
    I: p.irisWarm || '#CD9848',
    g: '#EAC072',
  };

  const paletteCacheKey = `${celPalette.K}|${celPalette.D}|${celPalette.F}|${celPalette.H}|${celPalette.s}|${celPalette.L}|${celPalette.W}|${celPalette.a}|${celPalette.I}`;
  const cachedRig = celCanvasRigCache.get(paletteCacheKey);
  if (cachedRig) {
    return hydrateCachedCelRig(cachedRig, PIXEL_SCALE);
  }

  const makeEntry = (
    canvas: HTMLCanvasElement,
    anchorX: number,
    anchorY: number
  ): CachedCelPartEntry => ({
    canvas,
    anchorX,
    anchorY,
  });

  // 1. HEAD (60x46 texels -> 180x138 stage px, anchor 0.5, 45/46)
  const headCanvas = renderPixelGrid(
    [
      '..........................KKKK..............................',
      '.........................KHHHHK.............................',
      '...........................KFFHK............................',
      '......................KKKKKKFFFHK...........................',
      '...................KKKHHHHHHFFFHHK..........................',
      '..................KKDFFFFFFHHHHHHFFK........................',
      '.................KHFFHHFFFFHHHHHHHHFFK......................',
      '..................KFFFFHHHHHHHHHHHHHHFFK....................',
      '.................KKKKDDFFFHHHHHHHHHHHFFFKK..................',
      '.................KDFFFHFFHHHHHHHHHHFFFFFFHK.................',
      '...............KKHHFFFHHHHHHHHHFHHHHHHFFFHFKK...............',
      '..............KHFHFFFHHHHHHHHHHHHHHHHHHFFFHFHK..............',
      '.............KFFHFFFFFFFHFHHHHHHHHFHFFFFFFFHFFK.............',
      '.............KFHFFFFFFFFFFFFFHHFFFFFFFFFFFFFHFK.............',
      '............KsFFFFFFFFFFFHFFFFFFFFHFFFFFFFFFFFsK............',
      '...........KHHFFFFFFFFFFFKDDDDDDDDKFFFFFFFFFFFHHK...........',
      '...........KHFFFFFFFFFFFFDKssssssKDFFFFFFFFFFFFHK...........',
      '..........KHHFFFFFFFFFFFFDHssssssHDFFFFFFFFFFFFHHK..........',
      '..........KHFFFFFsKKsssssKssssssssKsssssKKsFFFFFHK..........',
      '..........KHFFFFFFssssssssssssssssssssssssFFFFFFHK..........',
      '.........KFFFFFFFMssssssssssssssssssssssssMFFFFFFFK.........',
      '....KKKKKKFFFFFFFssssssssssssssssssssssssssFFFFFFFKKKKKK....',
      '...KsssssHKFFFFFssssssssssssssssssssssssssssFFFFFKHsssssK...',
      '..KssHHHHHHFFFFFssssssssssKssssssKssssssssssFFFFFHHHHHHssK..',
      '.KssHHHHHHHFFFFFsssssssssssKssssKsssssssssssFFFFFHHHHHHHssK.',
      '.KsFFFKDKFFFFFFFsssssssssssKssssKsssssssssssFFFFFFFKDKFFFsK.',
      'KHHFDsppLLFFFFFssssMMMMMMMKssssssKMMMMMMMssssFFFFFLLppsDFHHK',
      'KHFFHspLLLDFFFDssssMMMMMMMsssssssssMMMMMMssssDFFFDLLLpsHFFHK',
      'KHFDssMLpLsFFFssssssKsKKMLLLLLLLLLLMKKsKssssssFFFsLpLMssDFHK',
      'KFFDsssssLsFFDssssssssLLLLLLLLLLLLLLLLssssssssDFFsLsssssDFFK',
      'KFFDssssHssFFDssssssMLLLLLLLLLLLLLLLLLLMssssssDFFssHssssDFFK',
      '.KFFsssssFFFFDsssssLLLLLLLLLLLLLLLLLLLLLLsssssDFFFFsssssFFK.',
      '.KFFFsssssFFFDssssMLLLLLLKKLLLLLLKKLLLLLLMssssDFFFsssssFFFK.',
      '..KFFFsssFFFFDssssLLLLLLLKKKLLLLKKKLLLLLLLssssDFFFFsssFFFK..',
      '..KKFFFFFFDFFFssssLLLLLLLLLLLLLLLLLLLLLLLLssssFFFDFFFFFFKK..',
      '....KKFFFDKFFFssssLLLLLLLLLLLLLLLLLLLLLLLLssssFFFKDFFFKK....',
      '......KKKKKDFFFsssLLLLLLLLLLLLLLLLLLLLLLLLsssFFFDKKKKK......',
      '..........KKFFFFssLLLLLLLLLLLLLLLLLLLLLLLLssFFFFKK..........',
      '...........KKFFFssMLLLLLLLLLLLLLLLLLLLLLLMssFFFKK...........',
      '............KDFFFssLLLLLLLLLLLLLLLLLLLLLLssFFFDK............',
      '.............KDFFFssLMMMMMMMMMMMMMMMMMMLssFFFDK.............',
      '...........KKFKKFFFHsLLLLLLLLLLLLLLLLLLsHFFFKKFKK...........',
      '.........KKHsHFDKKFFFssLLLLLLLLLLLLLLssFFFKKDFHsHKK.........',
      '........KKHsHFFFDDKKFFFsssLLLLLLLLsssFFFKKDDFFFHsHKK........',
      '.......KKHHHFFFFFDDDKKKFFFHssssssHFFFKKKDDDFFFFFHHHKK.......',
      '.......KHHHFFFFFFFFDDDDKKKKKKKKKKKKKKDDDDFFFFFFFFHHHK.......',
    ],
    celPalette
  );

  // 2. EYES (10x9 texels -> 30x27 stage px)
  const leftEyeCanvas = renderPixelGrid(
    [
      '..KKKKKK..',
      '.KWWWWWWK.',
      'KWWKKKKWWK',
      'KWWKWKaWWK',
      'KWWKKKaWWK',
      'KWWaaIgWWK',
      'KWWWIgKWWK',
      '.KWKKKKWK.',
      '..KKKKKK..',
    ],
    celPalette
  );
  const rightEyeCanvas = renderPixelGrid(
    [
      '..KKKKKK..',
      '.KWWWWWWK.',
      'KWWKKKKWWK',
      'KWWKWKaWWK',
      'KWWaKKKWWK',
      'KWWgIaaWWK',
      'KWWKgIWWWK',
      '.KWKKKKWK.',
      '..KKKKKK..',
    ],
    celPalette
  );

  // 3. EYEBROWS (10x5 texels)
  const leftEyebrowCanvas = renderPixelGrid(
    [
      '..KKKKKK..',
      '.KDDDDDDK.',
      'KDDDDDDDDK',
      'KKDDDDDDKK',
      '..KKKKKK..',
    ],
    celPalette
  );
  const rightEyebrowCanvas = mirrorCanvasX(leftEyebrowCanvas);

  // 4. DEFAULT SMILE MOUTH (14x5 texels)
  const mouthSmileCanvas = renderPixelGrid(
    [
      '..............',
      '.K..........K.',
      '..KK......KK..',
      '....KKKKKK....',
      '..............',
    ],
    celPalette
  );

  // 5. TORSO (36x35 texels -> 108x105 stage px, anchor 0.5, 16.5/35)
  const torsoCanvas = renderPixelGrid(
    [
      '....KKKKKKKKKKKKKKKKKKKKKKKKKKKK....',
      '....KDDDDDDDDDDDDDDDDDDDDDDDDDDK....',
      '....KDDDDDDDDDDDDDDDDDDDDDDDDDDK....',
      'KFFFFFFDDDDDDDDDDDDDDDDDDDDDDFFFFFFK',
      'KFFFFFFFFDDDDDDDDDDDDDDDDDDFFFFFFFFK',
      'KFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFK',
      'KFFFFFFFFFDMMMFFFFFFFFMMMDFFFFFFFFFK',
      'KFFFFFFFFDMMMMMMFFFFMMMMMMDFFFFFFFFK',
      '..KFFFFFFMMMMMMMMMMMMMMMMMMFFFFFFK..',
      '..KFFFFFDMMMMMMMMMMMMMMMMMMDFFFFFK..',
      '..KFFFFFMMMMMMMMMMMMMMMMMMMMFFFFFK..',
      '..KFFFFFMMMMMMMMMMMMMMMMMMMMFFFFFK..',
      '...KDFFFMMMMMMMMMMMMMMMMMMMMFFFDK...',
      '...KKFFFHMMMMMMMMMMMMMMMMMMHFFFKK...',
      '...KKDFFHMMMMMMMMMMMMMMMMMMHFFDKK...',
      '....KKFFHHsMMMMssssssMMMMsHHFFKK....',
      '....KKKFFHssssssssssssssssHFFKKK....',
      '....KKDDDFHssssssssssssssHFDDDKK....',
      '....KDDDDssssssssssssssssssDDDDK....',
      '....KDDDFssssssssssssssssssFDDDK....',
      '....KDDDFssssssssssssssssssFDDDK....',
      '....KDDFFFHsssssHHHHsssssHFFFDDK....',
      '....KDDDFFHHssHHHHHHHHssHHFFDDDK....',
      '....KDDFFFHHHHHHHHHHHHHHHHFFFDDK....',
      '....KDDFFFFHHHHHHHHHHHHHHFFFFDDK....',
      '....KDDFFFFHHHHHHHHHHHHHHFFFFDDK....',
      '....KDDFFFFFFHHHHHHHHHHFFFFFFDDK....',
      '....KDDFFFFFFFFFFFFFFFFFFFFFFDDK....',
      '....KDDFFFFFFFFFFFFFFFFFFFFFFDDK....',
      '....KDDDFFFFHHHHHHHHHHHHFFFFDDDK....',
      '....KDDFFFFHHHHHHHHHHHHHHFFFFDDK....',
      '.....FFFFFFFFDDDDDDDDDDFFFFFFFF.....',
      '............KKKKKKKKKKKK............',
      '....................................',
      '....................................',
    ],
    celPalette
  );

  // 6. UPPER ARMS (15x29 texels -> 45x87 stage px, anchor 8.5/15, 6/29)
  const leftUpperArmCanvas = renderPixelGrid(
    [
      '.......KKKK....',
      '.....KKFFFFF...',
      '.....KKHHFFF...',
      '.....KKHHFFF...',
      '.....KHHHFFFF..',
      '....KDHHFFFFF..',
      '...KKHHFFFFFF..',
      '...KDHFFFFFFF..',
      '...KHHFFFFFFF..',
      '...KHFFFFFFFF..',
      '..KHFFFFFFFFF..',
      '..KHFFFFFFFFF..',
      '..KFFFFFFFFFF..',
      '..KFFFFFFFFFK..',
      '.KKFFFFFFFFFK..',
      '.KFHFFFDDFFFK..',
      'KFHHFFFFFKDFK..',
      'HHHFFFFFFFDDK..',
      'HHFFFFFFFFDDK..',
      'HFFFFFFFFFFDK..',
      'HFFFFFFFFFFDK..',
      'FFFFFFFFFFFDK..',
      'FFFFFFFFFFFDK..',
      'FFFFFFFFFFFDK..',
      'FFFFFFFFFFDDK..',
      'FFFFFFFFFFDK...',
      'DDFFFFFDFDDK...',
      'HHDDDDDFDDK....',
      '..KKKKKKKK.....',
    ],
    celPalette
  );
  const rightUpperArmCanvas = mirrorCanvasX(leftUpperArmCanvas);

  // 7. FOREARMS (15x16 texels -> 45x48 stage px, anchor 0.5, 4/16)
  const leftForearmCanvas = renderPixelGrid(
    [
      '.....KKKKKK....',
      '....FFFFFFFF...',
      '...FFFFFFFFFK..',
      '.KHFFFFFFFFFK..',
      'KDFFFFFFFFFFK..',
      'KFFFFFFFFFFFK..',
      'KFFFDKDKFFFFK..',
      'KFDDHHHKKFFFK..',
      'KDKHHHHHHKKKK..',
      'DFHHHHHHHHFKK..',
      'FFHHHHHHHHHFK..',
      'FFHHHHHHHHHFK..',
      '.KFHHHHHsMFK...',
      '.KFFFFFFFFK....',
      '..KKKKKKKK.....',
      '...............',
    ],
    celPalette
  );
  const rightForearmCanvas = mirrorCanvasX(leftForearmCanvas);

  // 8. HANDS OPEN PAW (17x13 texels) & CLOSED FIST (15x12 texels)
  const leftHandCanvas = renderPixelGrid(
    [
      '....KFFFFFFK.....',
      'KFFFFHHHHHsMFF...',
      'KFFFFFLMMMMMMMF..',
      'KFFFHMMMMMMMMMMK.',
      'KDFFMMLLLMssMMMK.',
      '.KFMMMMLMMHKMMMK.',
      '.KssMMMMMMKKKMsK.',
      '.KsHMMFLLLKK.KK..',
      '..DHMMDMMLHK.....',
      '..KFsMFMMMMK.....',
      '...KFssDMMLK.....',
      '....KFHHKssK.....',
      '.....DKKKKKK.....',
    ],
    celPalette
  );
  const rightHandCanvas = mirrorCanvasX(leftHandCanvas);

  const leftHandClosedCanvas = renderPixelGrid(
    [
      '....KKKKKKK....',
      '...KHHHHFFDK...',
      '..KHHFFFFFFDK..',
      '.KDFDDDDDDDDDK.',
      '.KFsLLKLLKLLsK.',
      'KFsLLMKMMKMMMsK',
      'KssMMMMMMMMMMsK',
      '.KssMMMMMMssKK.',
      '..KssssssssKK..',
      '...KKKKKKKKK...',
      '...............',
      '...............',
    ],
    celPalette
  );
  const rightHandClosedCanvas = mirrorCanvasX(leftHandClosedCanvas);

  // 8b. HAND & FINGER GESTURE SPRITES (exact 3x cel-shaded pixel art, anchored at wrist cuff rows 0..3)
  const leftHandGripCanvas = renderPixelGrid(
    [
      '...KKKKKKKK....',
      '..KHHHHFFFFK...',
      '.KHHFFFFFFFDK..',
      '.KFFDDDDDDDDK..',
      'KFsMLKMMKMMsDK.',
      'KFsLLKLLKLLMsK.',
      'KssMMMMMMMMMsK.',
      '.KssLLsMMssLLK.',
      '..KDDKKKKKKDDK.',
      '...KKKKKKKKKK..',
      '...............',
      '...............',
    ],
    celPalette
  );
  const rightHandGripCanvas = mirrorCanvasX(leftHandGripCanvas);

  const leftHandClapCanvas = renderPixelGrid(
    [
      '...KKKKKK....',
      '..KHHFFFFK...',
      '.KHHFFFFMsK..',
      '.KFFFFFMMMsK.',
      '.KFFFFMMLLsK.',
      '.KFFFFMLLLsK.',
      '.KFFFDMLLLsK.',
      '.KFFFDMMLLsK.',
      '.KFFFDMMLLsK.',
      '.KFFFDMMMsK..',
      '..KFFDMMsK...',
      '..KFFDMsK....',
      '...KKDKK.....',
      '....KKK......',
    ],
    celPalette
  );
  const rightHandClapCanvas = mirrorCanvasX(leftHandClapCanvas);

  const leftHandPointCanvas = renderPixelGrid(
    [
      '...KKKKKKKK....',
      '..KHHHHFFFFK...',
      '.KHHFFFFFFFDK..',
      '.KFFDDDDDDDDK..',
      'KFsMLKMMKMMsDK.',
      'KssMKMMKMMMsDK.',
      'KssMMMMMMMMMsK.',
      '.KssMsKKMMssKK.',
      '..KKKssMLLsK...',
      '.....KMLLLsK...',
      '.....KMLLLsK...',
      '.....KMLLLsK...',
      '.....KLLLLsK...',
      '.....KMLLsK....',
      '......KKKK.....',
      '...............',
    ],
    celPalette
  );
  const rightHandPointCanvas = mirrorCanvasX(leftHandPointCanvas);

  const leftHandPeaceCanvas = renderPixelGrid(
    [
      '...KKKKKKKK....',
      '..KHHHHFFFFK...',
      '.KHHFFFFFFFDK..',
      '.KFFDDDDDDDDK..',
      'KFsMMKMMKMMsDK.',
      'KssMMMMMMMMsDK.',
      '.KssMsKKssMsK..',
      '..KKsLLKKMLLsK.',
      '...KMLLKKMLLsK.',
      '...KMLLKKMLLsK.',
      '..KMLLsKK.KLLsK',
      '..KLLsK...KLLsK',
      '..KLLK....KLLK.',
      '...KK......KK..',
      '...............',
      '...............',
    ],
    celPalette
  );
  const rightHandPeaceCanvas = mirrorCanvasX(leftHandPeaceCanvas);

  const leftHandThumbsUpCanvas = renderPixelGrid(
    [
      '...KKKKKKKK....',
      '..KHHHHFFFFK...',
      '.KHHFFFFFFFDK..',
      '.KFFDDDDDDDDK..',
      'KFsLLKLLKLLsK..',
      'KssMMMMMMMMsK..',
      'KssMMKKKKMMsK..',
      '.KssMsK.KMMMsK.',
      '..KKKsK..KLLsK.',
      '....KK....KLLsK',
      '..........KLLsK',
      '..........KMLLK',
      '..........KMLLK',
      '...........KKK.',
      '...............',
      '...............',
    ],
    celPalette
  );
  const rightHandThumbsUpCanvas = mirrorCanvasX(leftHandThumbsUpCanvas);

  const leftHandMiddleFingerCanvas = renderPixelGrid(
    [
      '...KKKKKKKK....',
      '..KHHHHFFFFK...',
      '.KHHFFFFFFFDK..',
      '.KFFDDDDDDDDK..',
      'KFsMKMMKKMMsDK.',
      'KssMMMMMMMMMsK.',
      'KssMsKMMKsMsDK.',
      '.KKKsKMLLsKKKK.',
      '.....KMLLsK....',
      '.....KMLLsK....',
      '.....KLLLLK....',
      '.....KLLLLK....',
      '.....KMLLsK....',
      '.....KMLLsK....',
      '......KKKK.....',
      '...............',
    ],
    celPalette
  );
  const rightHandMiddleFingerCanvas = mirrorCanvasX(leftHandMiddleFingerCanvas);

  const leftHandPinchCanvas = renderPixelGrid(
    [
      '...KKKKKKKK....',
      '..KHHHHFFFFK...',
      '.KHHFFFFFFFDK..',
      '.KFFDDDDDDDDK..',
      'KFsMLKMMKMMsDK.',
      'KssMMMMMMMMMsK.',
      '.KssMsKKsMMsK..',
      '..KssMKKMLLsK..',
      '...KLLssLLsK...',
      '....KMMMMsK....',
      '.....KKKKK.....',
      '...............',
      '...............',
      '...............',
    ],
    celPalette
  );
  const rightHandPinchCanvas = mirrorCanvasX(leftHandPinchCanvas);

  // 9. THIGHS (18x17 texels -> 54x51 stage px, anchor 0.5, 3/17)
  const leftThighCanvas = renderPixelGrid(
    [
      '....FFFFFFFFFF....',
      '...FFFFFFFFFFF....',
      '...FFFFFFFFFFF....',
      '...FFFFFFFFFFFK...',
      '...KKDFFFFFFFDK...',
      '...FKFFFFFFFFFDK..',
      '...FKFFFFFFFFFFK..',
      '...DKFFFFFFFFFFK..',
      '...KFFFFFFFFFFFK..',
      '...KFFFFFFFFFFFK..',
      '..KKFFFFFFFFFFFK..',
      '..KDFFFFFFFFFFFK..',
      '..KFFFFFFFFFFFFK..',
      '..KFFFFFFFFFFFFK..',
      '.KKDFFFFFFFFFFFK..',
      '..KFFFFFFFFFFFFK..',
      '....KKKKKKKKK.....',
    ],
    celPalette
  );
  const rightThighCanvas = mirrorCanvasX(leftThighCanvas);

  // 10. LOWER LEGS (18x15 texels -> 54x45 stage px, anchor 0.5, 3/15)
  const leftLowerLegCanvas = renderPixelGrid(
    [
      '.....FFFFFFFFF....',
      '....FFFFFFFFFFF...',
      '...HDFFFFFFFFFFFK.',
      '..KHDFFFFFFFFFFFK.',
      '..KFDDFFFFFFFFFFK.',
      '..KFDFFFFFFFFFFFK.',
      '..KFFFFFFFFFFFFFK.',
      '..KKFFFFFFFFFFFFK.',
      '...KFFFFFFFFFFFFK.',
      '...KDFFDDDFFFFFDK.',
      '...KDKFFFFDKKFDDK.',
      '..KFFHHHHHHHFKDDK.',
      '.KHFHHHHHHHHHFDDK.',
      'KDFFFFFFFFFFFFFFK.',
      'KFFFFFFFFFFFFFFFD.',
    ],
    celPalette
  );
  const rightLowerLegCanvas = mirrorCanvasX(leftLowerLegCanvas);

  // 11. FEET (21x10 texels -> 63x30 stage px, anchor 11/21, 2/10)
  const leftFootCanvas = renderPixelGrid(
    [
      '.....FFFFFFFFFFFF....',
      '...KHFHHHHHHHHHFDDK..',
      '..KDFFFFFFFFHHFFFDK..',
      '..KFFFFsMMMMMFFFFFDK.',
      '..KsFFMMLLMMMMMFFFDK.',
      '..KssMMMKMMMMKMMFFFK.',
      '..KsDLMLKLLMFKMMFFK..',
      '..KHFsMMsMLMLsLsFKD..',
      '..KKKFssFssssssFKK...',
      '....KKKKKKKKKKKKKK...',
    ],
    celPalette
  );
  const rightFootCanvas = mirrorCanvasX(leftFootCanvas);

  // 8c. ARTICULATED PALM & INDIVIDUAL PIXEL FINGER BONES (3x scale matching gorilla skin #706480/#887A98/#9886A8)
  const leftPalmCanvas = renderPixelGrid(
    [
      '...KKKKKKKK....',
      '..KHHHHFFFFK...',
      '.KHHFFFFFFFDK..',
      '.KFFDDDDDDDDK..',
      'KFsMLMMMMMMMsK.',
      'KssMLLLLLLMMsK.',
      'KssMLLLLLLMMsK.',
      '.KsMLLLLLLMMsK.',
      '.KssMMMMMMssK..',
      '..KssssssssKK..',
      '...KKKKKKKKK...',
    ],
    celPalette
  );
  const rightPalmCanvas = mirrorCanvasX(leftPalmCanvas);

  const fingerThumbCanvas = renderPixelGrid(
    [
      '.KK.',
      'KMLK',
      'KLLK',
      'KMLK',
      'KsMK',
      '.KK.',
    ],
    celPalette
  );
  const fingerIndexCanvas = renderPixelGrid(
    [
      '.KK.',
      'KMLK',
      'KLLK',
      'KLLK',
      'KMLK',
      'KsMK',
      '.KK.',
    ],
    celPalette
  );
  const fingerMiddleCanvas = renderPixelGrid(
    [
      '.KK.',
      'KMLK',
      'KLLK',
      'KLLK',
      'KLLK',
      'KsMK',
      '.KK.',
    ],
    celPalette
  );
  const fingerRingCanvas = renderPixelGrid(
    [
      '.KK.',
      'KMLK',
      'KLLK',
      'KMLK',
      'KsMK',
      '.KK.',
    ],
    celPalette
  );
  const fingerPinkyCanvas = renderPixelGrid(
    [
      '.K.',
      'KLK',
      'KLK',
      'KsK',
      '.K.',
    ],
    celPalette
  );

  const leftHandOpenEntry = makeEntry(leftHandCanvas, 8 / 17, 3 / 13);
  const leftHandClosedEntry = makeEntry(leftHandClosedCanvas, 7.5 / 15, 3 / 12);
  const rightHandOpenEntry = makeEntry(rightHandCanvas, 9 / 17, 3 / 13);
  const rightHandClosedEntry = makeEntry(rightHandClosedCanvas, 7.5 / 15, 3 / 12);

  const builtRig: CachedCelCanvasRig = {
    torso: makeEntry(torsoCanvas, 0.5, 16.5 / 35),
    headBase: makeEntry(headCanvas, 0.5, 45 / 46),
    leftEye: makeEntry(leftEyeCanvas, 0.5, 0.5),
    rightEye: makeEntry(rightEyeCanvas, 0.5, 0.5),
    leftEyebrow: makeEntry(leftEyebrowCanvas, 0.5, 0.5),
    rightEyebrow: makeEntry(rightEyebrowCanvas, 0.5, 0.5),
    mouthSmile: makeEntry(mouthSmileCanvas, 0.5, 0.5),
    leftUpperArm: makeEntry(leftUpperArmCanvas, 8.5 / 15, 6 / 29),
    leftForearm: makeEntry(leftForearmCanvas, 0.5, 4 / 16),
    leftHand: leftHandOpenEntry,
    leftHandClosed: leftHandClosedEntry,
    leftPalm: makeEntry(leftPalmCanvas, 7.5 / 15, 2.5 / 11),
    leftHandPoses: {
      open: leftHandOpenEntry,
      closed: leftHandClosedEntry,
      grip: makeEntry(leftHandGripCanvas, 7.5 / 15, 3 / 12),
      clap: makeEntry(leftHandClapCanvas, 6.5 / 13, 3 / 14),
      point: makeEntry(leftHandPointCanvas, 7.5 / 15, 3 / 16),
      peace: makeEntry(leftHandPeaceCanvas, 7.5 / 15, 3 / 16),
      thumbs_up: makeEntry(leftHandThumbsUpCanvas, 7.5 / 15, 3 / 16),
      middle_finger: makeEntry(leftHandMiddleFingerCanvas, 7.5 / 15, 3 / 16),
      pinch: makeEntry(leftHandPinchCanvas, 7.5 / 15, 3 / 14),
    },
    rightUpperArm: makeEntry(rightUpperArmCanvas, 6.5 / 15, 6 / 29),
    rightForearm: makeEntry(rightForearmCanvas, 0.5, 4 / 16),
    rightHand: rightHandOpenEntry,
    rightHandClosed: rightHandClosedEntry,
    rightPalm: makeEntry(rightPalmCanvas, 7.5 / 15, 2.5 / 11),
    rightHandPoses: {
      open: rightHandOpenEntry,
      closed: rightHandClosedEntry,
      grip: makeEntry(rightHandGripCanvas, 7.5 / 15, 3 / 12),
      clap: makeEntry(rightHandClapCanvas, 6.5 / 13, 3 / 14),
      point: makeEntry(rightHandPointCanvas, 7.5 / 15, 3 / 16),
      peace: makeEntry(rightHandPeaceCanvas, 7.5 / 15, 3 / 16),
      thumbs_up: makeEntry(rightHandThumbsUpCanvas, 7.5 / 15, 3 / 16),
      middle_finger: makeEntry(rightHandMiddleFingerCanvas, 7.5 / 15, 3 / 16),
      pinch: makeEntry(rightHandPinchCanvas, 7.5 / 15, 3 / 14),
    },
    fingerThumb: makeEntry(fingerThumbCanvas, 0.5, 1.2 / 6),
    fingerIndex: makeEntry(fingerIndexCanvas, 0.5, 1.2 / 7),
    fingerMiddle: makeEntry(fingerMiddleCanvas, 0.5, 1.2 / 7),
    fingerRing: makeEntry(fingerRingCanvas, 0.5, 1.2 / 6),
    fingerPinky: makeEntry(fingerPinkyCanvas, 0.5, 1.2 / 5),
    leftThigh: makeEntry(leftThighCanvas, 0.5, 3 / 17),
    leftLowerLeg: makeEntry(leftLowerLegCanvas, 0.5, 3 / 15),
    leftFoot: makeEntry(leftFootCanvas, 11 / 21, 2 / 10),
    rightThigh: makeEntry(rightThighCanvas, 0.5, 3 / 17),
    rightLowerLeg: makeEntry(rightLowerLegCanvas, 0.5, 3 / 15),
    rightFoot: makeEntry(rightFootCanvas, 10 / 21, 2 / 10),
    pelvisBridge: makeEntry(
      renderPixelGrid(
        [
          '....KKKKKKKKKKKKKKKKKK....',
          '..KKHHHHHHHHHHHHHHHHHHKK..',
          '.KHFFFFFFFFFFFFFFFFFFFFDK.',
          '.KFFFFFFFFFFFFFFFFFFFFFFK.',
          'KDFFFFFFFFFFFFFFFFFFFFFFDK',
          'KDFFFFFFFDDDDDDDDFFFFFFFDK',
          'KDDFFFFFFFFFFFFFFFFFFFFDDK',
          '.KDDFFFFFFFFFFFFFFFFFFDDK.',
          '..KKDDDFFFFFFFFFFFFDDDKK..',
          '....KKKKKKKKKKKKKKKKKK....',
        ],
        celPalette
      ),
      0.5,
      0.55
    ),
    shoulderCap: makeEntry(
      renderPixelGrid(
        [
          '..KKKK..',
          '.KHHHHK.',
          'KHFFFFDK',
          'KFFFFFFK',
          'KFFFFDDK',
          'KDFFFFDK',
          '.KDDDDK.',
          '..KKKK..',
        ],
        celPalette
      ),
      0.5,
      0.5
    ),
    hipCap: makeEntry(
      renderPixelGrid(
        [
          '..KKKK..',
          '.KFFFFK.',
          'KFFFFFFK',
          'KFFFFFFK',
          'KDFFFFDK',
          'KDDDDDDK',
          '.KDDDDK.',
          '..KKKK..',
        ],
        celPalette
      ),
      0.5,
      0.5
    ),
    toePad: makeEntry(
      renderPixelGrid(
        [
          '.KKKK.',
          'KsLLsK',
          'KssssK',
          '.KKKK.',
        ],
        celPalette
      ),
      0.5,
      0.5
    ),
  };

  if (celCanvasRigCache.size > 8) celCanvasRigCache.clear();
  celCanvasRigCache.set(paletteCacheKey, builtRig);
  return hydrateCachedCelRig(builtRig, PIXEL_SCALE);
}

export function buildGorillaIdentityTextures(identity: CharacterIdentitySpec): GorillaPartTextures {
  const rig = buildCelShadedGorillaRigTextures(identity);
  return {
    torso: rig.torso.texture,
    headBase: rig.headBase.texture,
    upperArmLeft: rig.leftUpperArm.texture,
    upperArmRight: rig.rightUpperArm.texture,
    forearmLeft: rig.leftForearm.texture,
    forearmRight: rig.rightForearm.texture,
    handOpen: rig.leftHand.texture,
    handClosed: rig.leftHandClosed.texture,
    thigh: rig.leftThigh.texture,
    lowerLeg: rig.leftLowerLeg.texture,
    foot: rig.leftFoot.texture,
  };
}

/**
 * Samples a gorilla body-part canvas onto a pixel-art mask grid (1:1 for native cel-shaded
 * canvases, 8px downsampled for legacy high-res crops).
 */
function samplePartGridMask(
  partCanvas: HTMLCanvasElement,
  stepPx = 8
): { cols: number; rows: number; grid: Uint8Array; cw: number; ch: number } {
  const cw = partCanvas.width;
  const ch = partCanvas.height;
  const cols = Math.max(4, Math.ceil(cw / stepPx));
  const rows = Math.max(4, Math.ceil(ch / stepPx));
  const ctx = partCanvas.getContext('2d')!;
  const imgData = ctx.getImageData(0, 0, cw, ch).data;
  const grid = new Uint8Array(cols * rows);

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const sx = Math.min(cw - 1, gx * stepPx + (stepPx >> 1));
      const sy = Math.min(ch - 1, gy * stepPx + (stepPx >> 1));
      const a = imgData[(sy * cw + sx) * 4 + 3];
      grid[gy * cols + gx] = a > 100 ? 1 : 0;
    }
  }
  return { cols, rows, grid, cw, ch };
}

/**
 * Generates silhouette-fitted cel-shaded pixel-art clothing directly in the exact texel
 * coordinate space (width, height, anchorX, anchorY, scale) of the gorilla body part.
 */
export function buildSilhouetteFittedOutfitLayerTexture(
  basePart: SegmentedPartTexture,
  layer: OutfitLayerAsset
): Texture {
  const step = basePart.scale >= 1.5 ? 1 : 8;
  const { cols, rows, grid, cw, ch } = samplePartGridMask(basePart.canvas, step);
  const { canvas, ctx } = createPixelCanvas(cw, ch);

  const outline = '#0D0C12';
  const primary = layer.primaryColor || '#1D4ED8';
  const primaryDark2 = shadeHex(primary, -0.36);
  const primaryDark = shadeHex(primary, -0.2);
  const primaryLight = shadeHex(primary, 0.18);
  const primaryBright = shadeHex(primary, 0.28);
  const secondary = layer.secondaryColor || '#F8FAFC';
  const secondaryShade = shadeHex(secondary, -0.18);
  const accent = layer.accentColor || '#FACC15';
  const accentDark = shadeHex(accent, -0.26);
  const accentLight = shadeHex(accent, 0.28);
  const kind = layer.proceduralKind ?? 'football_jersey';
  const pattern = layer.pattern ?? '';
  const detailSet = new Set((layer.details ?? []).map((d) => d.toLowerCase()));
  const furCol = '#E7E5E4';
  const furHi = '#FAFAF9';
  const furSh = '#A8A29E';

  const cloth = new Uint8Array(cols * rows);
  const ry = (frac: number) => Math.round((rows - 1) * frac);

  const isCrop = kind === 'crop_top' || kind === 'belly_top';
  const isTank = isCrop || kind === 'tank_top';
  const maxTorsoY = isCrop ? Math.max(12, Math.round((rows - 1) * 0.56)) : rows - 1;

  if (layer.slot === 'torso') {
    const midX = (cols - 1) * 0.5;
    const topStartY = isTank ? Math.max(3, ry(0.1)) : Math.max(2, ry(0.08));
    const neckRows = ry(isTank ? 0.22 : 0.14);
    const armCutRows = ry(0.18);
    const pad = step === 1 ? 0 : 1;

    for (let y = topStartY; y <= maxTorsoY; y++) {
      let minX = cols;
      let maxX = -1;
      for (let x = 0; x < cols; x++) {
        if (grid[y * cols + x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
      if (maxX >= minX) {
        minX = Math.max(0, minX - pad);
        maxX = Math.min(cols - 1, maxX + pad);
        for (let x = minX; x <= maxX; x++) {
          const dx = Math.abs(x - midX);
          const isNeck =
            y <= neckRows &&
            dx < (isTank ? cols * 0.19 - (y - topStartY) * 0.5 : cols * 0.15 - (y - topStartY) * 0.65);
          const isTankShoulderCut = isTank && y <= armCutRows && dx > cols * 0.31;
          if (!isNeck && !isTankShoulderCut) {
            cloth[y * cols + x] = 1;
          }
        }
      }
    }
  } else if (layer.slot === 'left_arm' || layer.slot === 'right_arm') {
    const maxRow = kind === 'short_sleeve' ? Math.round((rows - 1) * 0.7) : rows - 1;
    for (let y = 0; y <= maxRow; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y * cols + x]) {
          cloth[y * cols + x] = 1;
        }
      }
    }
  } else if (layer.slot === 'left_forearm' || layer.slot === 'right_forearm') {
    const maxRow = Math.round((rows - 1) * 0.86);
    for (let y = 0; y <= maxRow; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y * cols + x]) {
          cloth[y * cols + x] = 1;
        }
      }
    }
  } else if (layer.slot === 'left_leg' || layer.slot === 'right_leg') {
    const maxRow = kind === 'football_shorts_sock' ? Math.round((rows - 1) * 0.85) : rows - 1;
    for (let y = 0; y <= maxRow; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y * cols + x]) {
          cloth[y * cols + x] = 1;
        }
      }
    }
  } else if (layer.slot === 'left_shin' || layer.slot === 'right_shin') {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y * cols + x]) {
          cloth[y * cols + x] = 1;
        }
      }
    }
  } else if (layer.slot === 'footwear') {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y * cols + x]) {
          cloth[y * cols + x] = 1;
        }
      }
    }
  }

  const isFilled = (x: number, y: number) =>
    x >= 0 && x < cols && y >= 0 && y < rows && cloth[y * cols + x] === 1;

  for (let y = 0; y < rows; y++) {
    let rowMinX = cols;
    let rowMaxX = -1;
    for (let x = 0; x < cols; x++) {
      if (isFilled(x, y)) {
        if (x < rowMinX) rowMinX = x;
        if (x > rowMaxX) rowMaxX = x;
      }
    }
    if (rowMaxX < rowMinX) continue;
    const rowMidX = (rowMinX + rowMaxX) * 0.5;
    const rowWidth = rowMaxX - rowMinX + 1;
    const ny = y / Math.max(1, rows - 1);

    for (let x = rowMinX; x <= rowMaxX; x++) {
      if (!isFilled(x, y)) continue;
      const onBorder =
        !isFilled(x - 1, y) ||
        !isFilled(x + 1, y) ||
        !isFilled(x, y - 1) ||
        !isFilled(x, y + 1);

      let color = primary;
      if (onBorder) {
        color = outline;
      } else {
        const edgeDist = Math.min(x - rowMinX, rowMaxX - x);
        const isDeepSide = edgeDist <= 1;
        const isSideShade = edgeDist <= (step === 1 ? 2 : 3);
        if (isDeepSide) color = primaryDark2;
        else if (isSideShade) color = primaryDark;
        else if (((x + y) % 7 === 0 || (x - y + 64) % 11 === 0) && ny > 0.25 && ny < 0.85) {
          // Subtle fabric micro-texture fold
          color = primaryLight;
        }

        // Pattern overlay pass (applies beneath focal details like collars, belts, emblems)
        if (pattern && layer.slot !== 'footwear') {
          const pxMod = ((x - rowMinX) % 6 + 6) % 6;
          const pyMod = (y % 6 + 6) % 6;
          if (pattern === 'geometric') {
            const distDiamond = Math.abs((x % 8) - 4) + Math.abs((y % 8) - 4);
            if (distDiamond === 3) color = isSideShade ? secondaryShade : secondary;
            else if (distDiamond === 1) color = isSideShade ? accentDark : accent;
            else if (distDiamond === 0) color = primaryBright;
          } else if (pattern === 'plaid') {
            if (pxMod === 0 || pyMod === 0) color = secondaryShade;
            else if (pxMod === 3 || pyMod === 3) color = isSideShade ? accentDark : accent;
          } else if (pattern === 'pinstripe') {
            if ((x - rowMinX) % 4 === 0) color = isSideShade ? secondaryShade : secondary;
          } else if (pattern === 'striped') {
            const sw = Math.max(3, Math.round(cols / 8));
            if (Math.floor((x - rowMinX) / sw) % 2 === 1) {
              color = isSideShade ? secondaryShade : secondary;
            }
          } else if (pattern === 'polka') {
            const cellX = ((x + (Math.floor(y / 5) % 2) * 2) % 5);
            const cellY = y % 5;
            if (cellX === 1 && cellY === 1) color = secondary;
          } else if (pattern === 'camo') {
            const hVal = Math.sin(x * 0.55 + Math.cos(y * 0.45) * 2.1) + Math.cos(y * 0.5 - x * 0.25);
            if (hVal > 0.85) color = primaryDark2;
            else if (hVal < -0.75) color = secondaryShade;
          } else if (pattern === 'quilted') {
            if ((x + y) % 5 === 0 || (x - y + 64) % 5 === 0) color = primaryDark2;
            else if ((x + y) % 5 === 1 && !isSideShade) color = primaryLight;
          } else if (pattern === 'floral') {
            const fx = (x + (Math.floor(y / 6) % 2) * 3) % 6;
            const fy = y % 6;
            if (fx === 2 && fy === 2) color = accent;
            else if ((fx === 2 && (fy === 1 || fy === 3)) || (fy === 2 && (fx === 1 || fx === 3))) color = secondary;
          } else if (pattern === 'lace') {
            if ((x + y) % 3 === 0) color = secondary;
            else if ((x - y + 64) % 4 === 0) color = primaryLight;
          } else if (pattern === 'circuit') {
            if ((x % 7 === 0 && y % 9 < 5) || (y % 9 === 0 && x % 7 < 4)) {
              color = detailSet.has('neon_glow') ? '#38BDF8' : accent;
            } else if (x % 7 === 3 && y % 9 === 4) {
              color = '#E0F2FE';
            }
          } else if (pattern === 'starry') {
            if ((x * 7 + y * 13) % 29 === 0) color = '#FEF08A';
            else if ((x * 11 + y * 5) % 31 === 0) color = '#FFFFFF';
          } else if (pattern === 'scales') {
            const sy = y % 4;
            const sx = (x + (Math.floor(y / 4) % 2) * 2) % 4;
            if (sy === 3 && sx > 0 && sx < 3) color = primaryDark2;
            else if (sy === 1 && sx === 1 && !isSideShade) color = primaryLight;
          }
        }

        if (layer.slot === 'torso') {
          const dx = Math.abs(x - rowMidX);
          const isNeckBand = ny <= 0.22 && dx <= cols * 0.22 - (y - 2) * 0.55;
          const isPecShadow = y === ry(0.49) && dx >= 2 && dx <= cols * 0.27;
          const isPecHighlight = y >= ry(0.25) && y <= ry(0.41) && dx >= 2 && dx <= cols * 0.22;
          const isAbFold = (y === ry(0.69) || y === ry(0.86)) && dx <= cols * 0.2;

          if (kind === 'football_jersey' || kind === 'striped_jersey') {
            const stripeW = Math.max(3, Math.round(cols / 8));
            const isVerticalStripe =
              kind === 'striped_jersey' && Math.floor((x - rowMinX) / stripeW) % 2 === 1;
            const baseCol = isVerticalStripe
              ? isSideShade
                ? secondaryShade
                : secondary
              : color;
            color = baseCol;

            if (isNeckBand) {
              color = ny <= 0.19 ? secondary : primaryDark;
            } else if (ny <= 0.18 && dx >= rowWidth * 0.25) {
              color = secondary;
            } else if (y >= rows - 4) {
              color = y === rows - 3 ? secondary : primaryDark2;
            } else if (
              y >= ry(0.32) &&
              y <= ry(0.46) &&
              x >= Math.round(rowMidX + cols * 0.11) &&
              x <= Math.round(rowMidX + cols * 0.24)
            ) {
              color =
                y >= ry(0.35) &&
                y <= ry(0.43) &&
                x >= Math.round(rowMidX + cols * 0.14) &&
                x <= Math.round(rowMidX + cols * 0.21)
                  ? secondary
                  : accent;
            } else if (isPecShadow || isAbFold) {
              color = isVerticalStripe ? secondaryShade : primaryDark;
            } else if (isPecHighlight && !isVerticalStripe && !isSideShade) {
              color = primaryLight;
            }
          } else if (kind === 'pilot_jacket') {
            if (dx <= cols * 0.09 && ny <= 0.68) {
              color = dx <= 1.2 && ny >= 0.18 ? '#0F172A' : secondary;
            } else if (ny <= 0.18 && dx >= cols * 0.16) {
              color = accent;
            } else if (
              y >= ry(0.36) &&
              y <= ry(0.44) &&
              x >= Math.round(rowMidX + cols * 0.13) &&
              x <= Math.round(rowMidX + cols * 0.28)
            ) {
              color = accent;
            } else if ((y === ry(0.76) || y === ry(0.9)) && dx <= 1) {
              color = accent;
            } else if (isPecShadow || isAbFold) {
              color = primaryDark2;
            } else if (isPecHighlight && !isSideShade) {
              color = primaryLight;
            }
          } else if (kind === 'medical_coat') {
            const isOpenFront =
              detailSet.has('open_front') ||
              detailSet.has('unbuttoned') ||
              detailSet.has('open_buttons');
            if (isOpenFront) {
              // Unbuttoned open doctor coat revealing contrasting inner shirt/scrubs + lapels + edge buttons
              const innerShirt =
                secondary.toLowerCase() === '#ffffff' || secondary.toLowerCase() === '#f8fafc'
                  ? '#0EA5E9'
                  : secondary;
              const innerShade = shadeHex(innerShirt, -0.22);
              const gapHalf = cols * (0.14 + ny * 0.08);
              const lapelOuter = gapHalf + cols * 0.085;
              if (dx <= gapHalf) {
                color = dx <= gapHalf - 1 ? (isNeckBand ? innerShade : innerShirt) : '#334155';
                if (ny >= 0.12 && ny <= 0.22 && dx <= gapHalf * 0.55) color = innerShade;
              } else if (dx <= lapelOuter && ny <= 0.62) {
                color = '#E2E8F0';
                // Edge buttons along left flap and buttonholes along right flap
                if (
                  x < rowMidX &&
                  Math.abs(dx - (gapHalf + 1.5)) <= 0.9 &&
                  (y === ry(0.36) || y === ry(0.52) || y === ry(0.68))
                ) {
                  color = '#475569';
                } else if (
                  x > rowMidX &&
                  Math.abs(dx - (gapHalf + 1.5)) <= 0.9 &&
                  (y === ry(0.36) || y === ry(0.52) || y === ry(0.68))
                ) {
                  color = '#94A3B8';
                }
              } else {
                color = isDeepSide ? '#94A3B8' : isSideShade ? '#CBD5E1' : '#F8FAFC';
                if (
                  y >= ry(0.34) &&
                  y <= ry(0.45) &&
                  x >= Math.round(rowMidX + gapHalf + 3) &&
                  x <= Math.round(rowMidX + gapHalf + 9)
                ) {
                  color = y === ry(0.34) ? '#EF4444' : '#E2E8F0';
                } else if (
                  x < rowMidX &&
                  Math.abs(dx - (gapHalf + 1.5)) <= 0.9 &&
                  (y === ry(0.68) || y === ry(0.82))
                ) {
                  color = '#475569';
                } else if (ny >= 0.72 && ny <= 0.92 && dx >= gapHalf + 4 && dx <= gapHalf + 11) {
                  color = '#CBD5E1';
                }
              }
            } else {
              color = isDeepSide ? '#94A3B8' : isSideShade ? '#CBD5E1' : '#F8FAFC';
              if (dx <= cols * 0.09 && ny <= 0.65) {
                color = dx <= 1.2 && ny >= 0.2 ? primary : secondary;
              } else if (
                y >= ry(0.36) &&
                y <= ry(0.46) &&
                x >= Math.round(rowMidX + cols * 0.13) &&
                x <= Math.round(rowMidX + cols * 0.26)
              ) {
                color = accent;
              } else if (ny >= 0.72 && ny <= 0.92 && dx >= cols * 0.15 && dx <= cols * 0.28) {
                color = '#E2E8F0';
              }
            }
          } else if (kind === 'angel_robe' || kind === 'wedding_gown') {
            const isBridal = kind === 'wedding_gown';
            color = isDeepSide ? '#CBD5E1' : isSideShade ? '#E2E8F0' : '#FFFFFF';
            if (isNeckBand) {
              color = isBridal ? '#E2E8F0' : accent;
            } else if (isBridal && dx <= cols * 0.14 && ny >= 0.14 && ny <= 0.28) {
              color = '#F8FAFC';
            } else if (isBridal && y >= ry(0.68) && y <= ry(0.75)) {
              color = x % 3 === 0 ? accent : '#F1F5F9';
            } else if (!isBridal && y >= ry(0.68) && y <= ry(0.76)) {
              color = y === ry(0.71) ? '#FEF08A' : accent;
            } else if (y >= rows - 4) {
              color = isBridal ? '#E2E8F0' : y === rows - 3 ? accent : '#E2E8F0';
            } else if (dx <= 1.2 && ny > 0.24 && ny < 0.68) {
              color = isBridal ? '#E2E8F0' : '#F1F5F9';
            } else if (isPecShadow || isAbFold) {
              color = '#E2E8F0';
            }
          } else if (kind === 'astronaut_suit') {
            color = isDeepSide ? '#94A3B8' : isSideShade ? '#CBD5E1' : '#F8FAFC';
            if (isNeckBand) {
              color = '#475569';
            } else if (y >= ry(0.3) && y <= ry(0.52) && dx <= cols * 0.16) {
              color =
                y >= ry(0.35) && y <= ry(0.41) && dx >= 2 && dx <= 4
                  ? '#38BDF8'
                  : y === ry(0.47) && dx <= 2
                    ? '#FACC15'
                    : '#334155';
            } else if (y >= ry(0.7) && y <= ry(0.78)) {
              color = accent;
            } else if (ny <= 0.21 && dx >= rowWidth * 0.22) {
              color = primary;
            }
          } else if (kind === 'knight_armor') {
            const steel = primary;
            const steelHi = shadeHex(steel, 0.32);
            const steelDark = shadeHex(steel, -0.32);
            color = isDeepSide ? steelDark : isSideShade ? primaryDark : steel;
            if (isNeckBand) {
              color = accent;
            } else if (y >= ry(0.25) && y <= ry(0.48) && dx <= cols * 0.24) {
              color = dx <= 1 ? steelHi : ny <= 0.33 ? steelHi : steel;
            } else if (y === ry(0.5) && dx <= cols * 0.26) {
              color = steelDark;
            } else if (y >= ry(0.68) && y <= ry(0.77)) {
              color = dx <= 2 ? accent : '#451A03';
            } else if (y >= ry(0.32) && y <= ry(0.4) && Math.round(dx) === Math.round(cols * 0.21)) {
              color = accent;
            }
          } else if (kind === 'wizard_robe') {
            if (dx <= 2.2 && ny <= 0.92) {
              color = accent;
            } else if (isNeckBand) {
              color = secondary;
            } else if (y >= ry(0.68) && y <= ry(0.76)) {
              color = secondary;
            } else if (y >= rows - 4) {
              color = accent;
            } else if (isPecShadow || isAbFold) {
              color = primaryDark2;
            } else if (isPecHighlight && !isSideShade) {
              color = primaryLight;
            }
          } else if (kind === 'superhero_suit') {
            if (y >= ry(0.28) && y <= ry(0.52) && dx <= cols * 0.18 - Math.abs(ny - 0.4) * cols * 0.45) {
              color =
                y >= ry(0.34) && y <= ry(0.46) && dx <= cols * 0.1 - Math.abs(ny - 0.4) * cols * 0.3
                  ? accent
                  : secondary;
            } else if (y >= ry(0.7) && y <= ry(0.79)) {
              color = dx <= 2 ? '#FEF08A' : accent;
            } else if (isPecShadow || isAbFold) {
              color = primaryDark2;
            } else if (isPecHighlight && !isSideShade) {
              color = primaryLight;
            }
          } else if (kind === 'pirate_coat') {
            if (dx <= 2.2 && ny >= 0.2 && ny <= 0.66) {
              color = '#F8FAFC';
            } else if (
              Math.round(dx) === Math.round(cols * 0.11) &&
              (y === ry(0.32) || y === ry(0.5) || y === ry(0.66))
            ) {
              color = accent;
            } else if (y >= ry(0.7) && y <= ry(0.79)) {
              color = secondary;
            } else if (isPecShadow || isAbFold) {
              color = primaryDark2;
            } else if (isPecHighlight && !isSideShade) {
              color = primaryLight;
            }
          } else if (kind === 'chef_coat') {
            color = isDeepSide ? '#94A3B8' : isSideShade ? '#CBD5E1' : '#F8FAFC';
            if (isNeckBand) {
              color = accent;
            } else if (
              Math.round(dx) === Math.round(cols * 0.11) &&
              (y === ry(0.32) || y === ry(0.48) || y === ry(0.62) || y === ry(0.76))
            ) {
              color = '#1E293B';
            }
          } else if (kind === 'police_uniform') {
            if (dx <= 1.2 && ny >= 0.2 && ny <= 0.66) {
              color = '#0F172A';
            } else if (
              y >= ry(0.34) &&
              y <= ry(0.46) &&
              x >= Math.round(rowMidX + cols * 0.13) &&
              x <= Math.round(rowMidX + cols * 0.26)
            ) {
              color = '#FACC15';
            } else if (y >= ry(0.7) && y <= ry(0.79)) {
              color = dx <= 2 ? '#CBD5E1' : '#0F172A';
            } else if (isPecShadow || isAbFold) {
              color = primaryDark2;
            } else if (isPecHighlight && !isSideShade) {
              color = primaryLight;
            }
          } else if (kind === 'winter_coat') {
            // Plush shearling fur collar, diagonal geometric knit diamonds, wooden toggles & belted waist
            const isFurCollar = ny <= 0.24 && dx <= cols * 0.29 + (x % 2 === 0 ? 1 : 0);
            const isFurHem = y >= rows - 4 - (x % 3 === 0 ? 1 : 0);
            const isFurPlacket = dx <= 2.2 && ny > 0.24 && ny < 0.92;
            const isBeltRow = y >= ry(0.66) && y <= ry(0.75);
            if (isFurCollar) {
              color = (x + y) % 3 === 0 ? furHi : y >= ry(0.2) ? furSh : furCol;
            } else if (isFurHem) {
              color = (x + y) % 4 === 0 ? furHi : y === rows - 2 ? furSh : furCol;
            } else if (isBeltRow) {
              color = dx <= 2 ? accent : dx === Math.round(cols * 0.14) ? '#FEF08A' : '#3F2718';
            } else if (isFurPlacket) {
              color =
                y === ry(0.36) || y === ry(0.5) || y === ry(0.62) || y === ry(0.82)
                  ? '#78350F'
                  : (x + y) % 2 === 0
                    ? furHi
                    : furCol;
            } else if (dx >= 2.3 && dx <= 5.5 && (y === ry(0.36) || y === ry(0.5) || y === ry(0.82))) {
              color = accent;
            } else if (ny >= 0.78 && ny <= 0.9 && dx >= cols * 0.12 && dx <= cols * 0.27) {
              color = ny <= 0.81 ? secondary : primaryDark2;
            } else if (!pattern && ny > 0.24 && !isSideShade) {
              // Signature Scandinavian geometric diamond band across chest & hem
              const bandY = Math.abs(ny - 0.43);
              if (bandY < 0.08 && (Math.abs((x % 6) - 3) + Math.abs((y % 6) - 3) === 2)) {
                color = secondary;
              } else if (bandY < 0.04 && x % 6 === 3) {
                color = accent;
              }
            }
          } else if (kind === 'hoodie_jacket') {
            if (dx <= 1.2 && ny >= 0.2) {
              color = y % 2 === 0 ? '#CBD5E1' : '#64748B';
            } else if (isNeckBand) {
              color = primaryDark2;
            } else if (Math.abs(dx - cols * 0.09) <= 0.7 && ny >= 0.18 && ny <= 0.46) {
              color = ny > 0.42 ? accent : '#F8FAFC';
            } else if (ny >= 0.7 && ny <= 0.89 && dx >= cols * 0.08 && dx <= cols * 0.27) {
              color = ny <= 0.74 ? primaryDark2 : primaryDark;
            } else if (y >= rows - 4) {
              color = x % 2 === 0 ? primaryDark2 : primaryDark;
            } else if (isPecHighlight && !isSideShade && !pattern) {
              color = primaryLight;
            }
          } else if (kind === 'formal_suit') {
            const vWidth = Math.max(1.5, cols * 0.17 - Math.max(0, ny - 0.16) * cols * 0.22);
            const isShirtV = ny <= 0.62 && dx <= vWidth;
            const isLapel = ny >= 0.14 && ny <= 0.62 && dx > vWidth && dx <= vWidth + 2.6;
            const isTie = ny >= 0.2 && ny <= 0.64 && dx <= 1.4;
            const isPocketSq =
              y >= ry(0.32) &&
              y <= ry(0.39) &&
              x >= Math.round(rowMidX + cols * 0.12) &&
              x <= Math.round(rowMidX + cols * 0.25);
            if (isTie) {
              color = y % 3 === 0 ? accentLight : accent;
            } else if (isShirtV) {
              color = dx <= 2.2 ? '#E2E8F0' : '#FFFFFF';
            } else if (isLapel) {
              color = primaryDark2;
            } else if (isPocketSq) {
              color = y <= ry(0.35) ? '#FFFFFF' : accent;
            } else if ((y === ry(0.68) || y === ry(0.79)) && dx <= 1.2) {
              color = '#FACC15';
            } else if (y >= ry(0.74) && y <= ry(0.76) && dx >= cols * 0.11 && dx <= cols * 0.27) {
              color = primaryDark2;
            } else if (isPecShadow || isAbFold) {
              color = primaryDark2;
            } else if (isPecHighlight && !isSideShade && !pattern) {
              color = primaryLight;
            }
          } else if (kind === 'belly_top' || kind === 'crop_top' || kind === 'tank_top') {
            const hemStart = maxTorsoY - 2;
            const isBelly = kind === 'belly_top';
            if (isNeckBand) {
              color = isBelly ? accent : secondary;
            } else if (y >= hemStart) {
              if (isBelly && y === hemStart + 1 && Math.round(x) % 3 === 0) {
                color = '#FEF08A';
              } else {
                color = isBelly ? accent : secondary;
              }
            } else if (isBelly && dx <= 1.1 && ny >= 0.26 && ny <= 0.47) {
              color = accent;
            } else if (isPecShadow || isAbFold) {
              color = primaryDark;
            } else if (isPecHighlight && !isSideShade && !pattern) {
              color = primaryBright;
            }
          } else {
            if (isNeckBand) {
              color = ny <= 0.19 ? secondary : primaryDark;
            } else if (dx <= 1.1 && ny > 0.22 && ny < 0.88) {
              color = y % 5 === 0 ? accent : primaryDark;
            } else if (y >= rows - 4) {
              color = y === rows - 3 ? secondary : primaryDark2;
            } else if (isPecShadow || isAbFold) {
              color = primaryDark;
            } else if (isPecHighlight && !isSideShade && !pattern) {
              color = primaryBright;
            }
          }

          // Dynamic prompt-driven detail overlays on torso (applies cleanly to ANY garment style!)
          if (detailSet.has('fur_trim') && kind !== 'winter_coat') {
            if (ny <= 0.22 && dx <= cols * 0.27) {
              color = (x + y) % 3 === 0 ? furHi : furCol;
            } else if (y >= rows - 3) {
              color = (x + y) % 3 === 0 ? furHi : furCol;
            }
          }
          if (detailSet.has('epaulettes') && ny >= 0.1 && ny <= 0.21 && dx >= cols * 0.21) {
            color = y === ry(0.16) ? '#FEF08A' : accent;
          }
          if (detailSet.has('bowtie') && ny >= 0.19 && ny <= 0.26 && dx <= 3.5) {
            color = dx <= 1 ? accentLight : accent;
          }
          if (detailSet.has('tie') && kind !== 'formal_suit' && ny >= 0.21 && ny <= 0.62 && dx <= 1.3) {
            color = y % 3 === 0 ? accentLight : accent;
          }
          if (detailSet.has('double_breasted') && ny >= 0.34 && ny <= 0.78 && Math.abs(dx - cols * 0.12) <= 0.8) {
            if (y === ry(0.38) || y === ry(0.54) || y === ry(0.7)) color = '#FACC15';
          } else if (
            detailSet.has('buttons') &&
            !detailSet.has('open_front') &&
            dx <= 0.8 &&
            (y === ry(0.34) || y === ry(0.49) || y === ry(0.64) || y === ry(0.79))
          ) {
            color = kind === 'winter_coat' ? '#78350F' : accent;
          }
          if (detailSet.has('zipper') && dx <= 0.7 && ny >= 0.22 && ny <= 0.92) {
            color = y % 2 === 0 ? '#E2E8F0' : '#475569';
          }
          if (detailSet.has('belt') && y >= ry(0.68) && y <= ry(0.76)) {
            color = dx <= 2 ? '#FACC15' : '#292524';
          } else if (detailSet.has('sash') && y >= ry(0.66) && y <= ry(0.76)) {
            color = y === ry(0.71) ? accentLight : accent;
          }
          if (detailSet.has('pockets') && ny >= 0.73 && ny <= 0.87 && dx >= cols * 0.12 && dx <= cols * 0.27) {
            if (ny <= 0.77) color = primaryDark2;
          }
          if (detailSet.has('pocket_square') && y >= ry(0.32) && y <= ry(0.39) && x >= Math.round(rowMidX + cols * 0.12) && x <= Math.round(rowMidX + cols * 0.24)) {
            color = '#FFFFFF';
          }
          if ((detailSet.has('badge') || detailSet.has('emblem')) && y >= ry(0.31) && y <= ry(0.43) && x >= Math.round(rowMidX + cols * 0.12) && x <= Math.round(rowMidX + cols * 0.24)) {
            color = y === ry(0.37) && x === Math.round(rowMidX + cols * 0.18) ? '#FFFFFF' : '#FACC15';
          }
          if (detailSet.has('neon_glow') && (y === ry(0.24) || y === rows - 3 || (dx >= cols * 0.26 && ny >= 0.3 && ny <= 0.8))) {
            color = '#38BDF8';
          }
          if (detailSet.has('sequins') && (x * 5 + y * 9) % 17 === 0 && ny > 0.22) {
            color = '#FEF08A';
          }
          if (detailSet.has('gold_trim') && (y === rows - 3 || isNeckBand)) {
            color = '#FACC15';
          }
        } else if (layer.slot === 'left_arm' || layer.slot === 'right_arm') {
          const maxRow = kind === 'short_sleeve' ? Math.round((rows - 1) * 0.7) : rows - 1;
          if (kind === 'short_sleeve' && y >= maxRow - 2 && y < maxRow) {
            color = secondary;
          } else if (kind === 'short_sleeve' && y === maxRow - 3) {
            color = accent || primaryDark;
          } else if (kind === 'knight_armor') {
            color = ny <= 0.32 ? accent : y === ry(0.6) ? primaryDark2 : isSideShade ? primaryDark2 : shadeHex(primary, 0.18);
          } else if (kind === 'winter_coat') {
            if (ny <= 0.18) color = furCol;
            else if (ny >= 0.76 && !pattern) color = (x + y) % 2 === 0 ? furHi : furCol;
          } else if (kind === 'astronaut_suit') {
            if (ny >= 0.3 && ny <= 0.45 && Math.abs(x - rowMidX) <= 2.5) color = accent;
            else if (y === ry(0.65)) color = '#475569';
          } else if (kind === 'angel_robe' || kind === 'wedding_gown') {
            color = isDeepSide ? '#CBD5E1' : isSideShade ? '#E2E8F0' : '#FFFFFF';
            if (ny <= 0.2) color = kind === 'wedding_gown' ? '#E2E8F0' : accent;
          } else if (
            !pattern &&
            !isSideShade &&
            ((layer.slot === 'left_arm' && x >= rowMinX + 2 && x <= rowMinX + 4) ||
              (layer.slot === 'right_arm' && x <= rowMaxX - 2 && x >= rowMaxX - 4))
          ) {
            color = primaryLight;
          }
          if (detailSet.has('epaulettes') && ny <= 0.2) color = '#FACC15';
          if (detailSet.has('neon_glow') && Math.abs(x - rowMidX) <= 0.8 && ny >= 0.2 && ny <= 0.85) color = '#38BDF8';
          if (detailSet.has('gold_trim') && y >= maxRow - 2) color = '#FACC15';
        } else if (layer.slot === 'left_forearm' || layer.slot === 'right_forearm') {
          const maxRow = Math.round((rows - 1) * 0.86);
          if (kind === 'winter_coat' && y >= maxRow - 4 && y <= maxRow) {
            color = (x + y) % 3 === 0 ? furHi : y === maxRow ? furSh : furCol;
          } else if (detailSet.has('fur_trim') && y >= maxRow - 3 && y <= maxRow) {
            color = (x + y) % 2 === 0 ? furHi : furCol;
          } else if (y >= maxRow - 2 && y <= maxRow) {
            color =
              kind === 'angel_robe' || kind === 'astronaut_suit' || kind === 'wedding_gown'
                ? kind === 'wedding_gown'
                  ? '#CBD5E1'
                  : accent
                : secondary;
          } else if (y === maxRow - 3) {
            color = kind === 'formal_suit' ? '#FFFFFF' : primaryDark;
          } else if (kind === 'angel_robe' || kind === 'wedding_gown') {
            color = isDeepSide ? '#CBD5E1' : isSideShade ? '#E2E8F0' : '#FFFFFF';
          } else if (
            !pattern &&
            !isSideShade &&
            ((layer.slot === 'left_forearm' && x >= rowMinX + 2 && x <= rowMinX + 4) ||
              (layer.slot === 'right_forearm' && x <= rowMaxX - 2 && x >= rowMaxX - 4))
          ) {
            color = primaryLight;
          }
          if (detailSet.has('buttons') && y === maxRow - 4 && Math.abs(x - rowMidX) <= 1) color = '#FACC15';
          if (detailSet.has('neon_glow') && y === maxRow - 2) color = '#38BDF8';
        } else if (layer.slot === 'left_leg' || layer.slot === 'right_leg') {
          const maxLegRow = kind === 'football_shorts_sock' ? Math.round((rows - 1) * 0.85) : rows - 1;
          const isOuterStripe =
            (layer.slot === 'left_leg' && x >= rowMinX + 1 && x <= rowMinX + 2) ||
            (layer.slot === 'right_leg' && x <= rowMaxX - 1 && x >= rowMaxX - 2);
          if (y <= 1) {
            color = primaryDark2;
          } else if (kind === 'football_shorts_sock' && y >= maxLegRow - 2) {
            color = y === maxLegRow - 2 ? accent : secondary;
          } else if (isOuterStripe) {
            color = kind === 'angel_robe' ? accent : kind === 'formal_suit' ? primaryDark2 : secondary;
          } else if (detailSet.has('pockets') && ny >= 0.25 && ny <= 0.55 && Math.abs(x - rowMidX) <= 2) {
            color = primaryDark;
          } else if (!pattern && !isSideShade && Math.abs(x - rowMidX) <= 1.5) {
            color = primaryLight;
          }
        } else if (layer.slot === 'left_shin' || layer.slot === 'right_shin') {
          if (y >= 1 && y <= 2) {
            color = kind === 'angel_robe' ? accent : secondary;
          } else if (y === 3) {
            color = accent || primaryDark;
          } else if (detailSet.has('knee_pads') && ny >= 0.12 && ny <= 0.42 && Math.abs(x - rowMidX) <= 3) {
            color = ny <= 0.22 ? '#64748B' : '#334155';
          } else if (!pattern && !isSideShade && Math.abs(x - rowMidX) <= 1.5) {
            color = primaryLight;
          }
        } else if (layer.slot === 'footwear') {
          if (kind === 'dance_slippers') {
            if (y <= 3) {
              color = Math.abs(x - rowMidX) <= 2 ? accent : primary;
            } else if (y >= rows - 2) {
              color = primaryDark2;
            } else if (y >= 4 && y <= 6) {
              color = primaryLight;
            }
          } else if (y >= rows - 2) {
            color = '#090A0F';
          } else if (y === rows - 3) {
            color = detailSet.has('gold_trim') ? '#FACC15' : '#CBD5E1';
          } else if (y >= 3 && y <= 6 && Math.abs(x - rowMidX) <= 2.5) {
            color = y % 2 === 0 ? secondary : primaryDark;
          } else if (y >= 4 && y <= 5) {
            color = primaryLight;
          }
          if (detailSet.has('metallic_studs') && y === 2 && x % 3 === 0) {
            color = '#CBD5E1';
          }
        }
      }

      px(ctx, x * step, y * step, step, step, color);
    }
  }

  return toNearestTexture(canvas);
}

/**
 * Generates matching cel-shaded shoulder-cap fabric patches so raising arms overhead
 * keeps full-sleeve / bridal / jersey garments continuous without shoulder fur gaps.
 */
export function buildShoulderCapOutfitTexture(
  basePart: SegmentedPartTexture,
  armLayer: OutfitLayerAsset
): Texture {
  const step = basePart.scale >= 1.5 ? 1 : 8;
  const { cols, rows, grid, cw, ch } = samplePartGridMask(basePart.canvas, step);
  const { canvas, ctx } = createPixelCanvas(cw, ch);
  const outline = '#0D0C12';
  const kind = armLayer.proceduralKind ?? '';
  const primary =
    kind === 'angel_robe' || kind === 'wedding_gown'
      ? '#FFFFFF'
      : kind === 'astronaut_suit' || kind === 'chef_coat'
        ? '#F8FAFC'
        : armLayer.primaryColor || '#1D4ED8';
  const light = shadeHex(primary, 0.16);
  const dark = kind === 'wedding_gown' || kind === 'angel_robe' ? '#CBD5E1' : shadeHex(primary, -0.2);

  const isFilled = (x: number, y: number) =>
    x >= 0 && x < cols && y >= 0 && y < rows && grid[y * cols + x] === 1;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!isFilled(x, y)) continue;
      const onBorder =
        !isFilled(x - 1, y) || !isFilled(x + 1, y) || !isFilled(x, y - 1) || !isFilled(x, y + 1);
      let col = primary;
      if (onBorder) col = outline;
      else if (y <= Math.floor(rows * 0.35)) col = light;
      else if (y >= Math.floor(rows * 0.7)) col = dark;
      px(ctx, x * step, y * step, step, step, col);
    }
  }
  return toNearestTexture(canvas);
}

/**
 * Generates matching cel-shaded pelvis-bridge underwear/trouser patch so squats, kicks,
 * and hip-swaying dances never expose bare pelvis fur underneath pants or skirts.
 */
export function buildPelvisBridgeOutfitTexture(
  basePart: SegmentedPartTexture,
  bottomLayer: OutfitLayerAsset
): Texture {
  const step = basePart.scale >= 1.5 ? 1 : 8;
  const { cols, rows, grid, cw, ch } = samplePartGridMask(basePart.canvas, step);
  const { canvas, ctx } = createPixelCanvas(cw, ch);
  const outline = '#0D0C12';
  const kind = bottomLayer.proceduralKind ?? '';
  const primary =
    kind === 'wedding_skirt' || kind === 'wedding_gown' || kind === 'angel_robe'
      ? '#F1F5F9'
      : bottomLayer.primaryColor || '#1D4ED8';
  const dark = kind === 'wedding_skirt' || kind === 'wedding_gown' ? '#CBD5E1' : shadeHex(primary, -0.24);
  const dark2 = kind === 'wedding_skirt' || kind === 'wedding_gown' ? '#94A3B8' : shadeHex(primary, -0.36);

  const isFilled = (x: number, y: number) =>
    x >= 0 && x < cols && y >= 0 && y < rows && grid[y * cols + x] === 1;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!isFilled(x, y)) continue;
      const onBorder =
        !isFilled(x - 1, y) || !isFilled(x + 1, y) || !isFilled(x, y - 1) || !isFilled(x, y + 1);
      let col = primary;
      if (onBorder) col = outline;
      else if (y >= rows - 3) col = dark2;
      else if (x <= 3 || x >= cols - 4) col = dark;
      px(ctx, x * step, y * step, step, step, col);
    }
  }
  return toNearestTexture(canvas);
}

/**
 * Projects an AI-generated front-view garment image onto a specific cel-shaded gorilla bone mask,
 * locking garment colors/patterns 100% to Gurilai's rig.
 */
export function buildGeneratedOutfitProjectedTexture(
  garmentCanvas: HTMLCanvasElement,
  basePart: SegmentedPartTexture,
  layer: OutfitLayerAsset
): Texture {
  const step = basePart.scale >= 1.5 ? 1 : 8;
  const { cols, rows, grid, cw, ch } = samplePartGridMask(basePart.canvas, step);
  const { canvas, ctx } = createPixelCanvas(cw, ch);

  const outline = '#0D0C12';
  const primary = layer.primaryColor || '#F8FAFC';
  const primaryDark = shadeHex(primary, -0.2);

  let region: [number, number, number, number] = [0.28, 0.72, 0.14, 0.56];
  switch (layer.slot) {
    case 'torso':
      region = [0.28, 0.72, 0.14, 0.56];
      break;
    case 'left_arm':
      region = [0.08, 0.3, 0.16, 0.42];
      break;
    case 'left_forearm':
      region = [0.05, 0.27, 0.38, 0.58];
      break;
    case 'right_arm':
      region = [0.7, 0.92, 0.16, 0.42];
      break;
    case 'right_forearm':
      region = [0.73, 0.95, 0.38, 0.58];
      break;
    case 'left_leg':
      region = [0.26, 0.49, 0.54, 0.74];
      break;
    case 'right_leg':
      region = [0.51, 0.74, 0.54, 0.74];
      break;
    case 'left_shin':
      region = [0.26, 0.49, 0.72, 0.88];
      break;
    case 'right_shin':
      region = [0.51, 0.74, 0.72, 0.88];
      break;
    case 'footwear':
      region = [0.24, 0.49, 0.86, 0.98];
      break;
  }

  const gw = garmentCanvas.width;
  const gh = garmentCanvas.height;
  const gData = garmentCanvas.getContext('2d')!.getImageData(0, 0, gw, gh).data;

  let gMinX = gw;
  let gMinY = gh;
  let gMaxX = -1;
  let gMaxY = -1;
  for (let y = 0; y < gh; y++) {
    for (let x = 0; x < gw; x++) {
      if (gData[(y * gw + x) * 4 + 3] > 64) {
        if (x < gMinX) gMinX = x;
        if (y < gMinY) gMinY = y;
        if (x > gMaxX) gMaxX = x;
        if (y > gMaxY) gMaxY = y;
      }
    }
  }
  if (gMaxX <= gMinX || gMaxY <= gMinY) {
    gMinX = 0;
    gMinY = 0;
    gMaxX = gw - 1;
    gMaxY = gh - 1;
  }
  const gBoxW = Math.max(1, gMaxX - gMinX);
  const gBoxH = Math.max(1, gMaxY - gMinY);

  const cloth = new Uint8Array(cols * rows);
  const midX = (cols - 1) * 0.5;
  const layerKind = layer.proceduralKind ?? '';
  const isCropProj = layerKind === 'crop_top' || layerKind === 'belly_top';
  const isTankProj = isCropProj || layerKind === 'tank_top';
  const maxTorsoProjY = isCropProj ? Math.round((rows - 1) * 0.56) : rows - 2;
  const topStartProjY = Math.max(1, Math.round((rows - 1) * 0.06));
  const neckProjRows = Math.round((rows - 1) * (isTankProj ? 0.2 : 0.14));

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!grid[y * cols + x]) continue;
      if (layer.slot === 'torso') {
        const dx = Math.abs(x - midX);
        const topCut = isTankProj
          ? y < topStartProjY ||
            (y <= neckProjRows && dx < cols * 0.19 - (y - topStartProjY) * 0.5) ||
            (y <= Math.round((rows - 1) * 0.16) && dx > cols * 0.31)
          : y < topStartProjY || (y <= neckProjRows && dx < cols * 0.15 - (y - topStartProjY) * 0.65);
        const bottomTrim = y >= maxTorsoProjY;
        if (topCut || bottomTrim) continue;
      } else if (layer.slot === 'left_forearm' || layer.slot === 'right_forearm') {
        if (y > Math.round((rows - 1) * 0.86)) continue;
      } else if (layer.slot === 'left_leg' || layer.slot === 'right_leg') {
        if (y > Math.round((rows - 1) * 0.9)) continue;
      }
      cloth[y * cols + x] = 1;
    }
  }

  const isFilled = (x: number, y: number) =>
    x >= 0 && x < cols && y >= 0 && y < rows && cloth[y * cols + x] === 1;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!isFilled(x, y)) continue;
      const onBorder =
        !isFilled(x - 1, y) ||
        !isFilled(x + 1, y) ||
        !isFilled(x, y - 1) ||
        !isFilled(x, y + 1);
      if (onBorder) {
        px(ctx, x * step, y * step, step, step, outline);
        continue;
      }

      const u = region[0] + (x / Math.max(1, cols - 1)) * (region[1] - region[0]);
      const v = region[2] + (y / Math.max(1, rows - 1)) * (region[3] - region[2]);
      const sx = Math.max(0, Math.min(gw - 1, Math.round(gMinX + u * gBoxW)));
      const sy = Math.max(0, Math.min(gh - 1, Math.round(gMinY + v * gBoxH)));
      const p = (sy * gw + sx) * 4;
      const a = gData[p + 3];

      let col = primary;
      if (a > 120) {
        const r = Math.round(gData[p] / 24) * 24;
        const g = Math.round(gData[p + 1] / 24) * 24;
        const b = Math.round(gData[p + 2] / 24) * 24;
        if (r + g + b > 70) {
          const isRim = x <= 2 || x >= cols - 3;
          col = isRim
            ? `rgb(${Math.round(r * 0.8)},${Math.round(g * 0.8)},${Math.round(b * 0.8)})`
            : `rgb(${Math.min(255, r)},${Math.min(255, g)},${Math.min(255, b)})`;
        } else {
          col = primaryDark;
        }
      } else if (x <= 2 || x >= cols - 3) {
        col = primaryDark;
      }
      px(ctx, x * step, y * step, step, step, col);
    }
  }

  return toNearestTexture(canvas);
}

/**
 * Conforms a live AI-synthesized ArticulatedAssetPart onto Gurilai's exact bone-part silhouette
 * while preserving AI-designed cutouts (V-necks, open jacket fronts, short sleeves, shorts),
 * collars, pockets, buttons, patterns, and 1-texel #0D0C12 cel outline.
 */
export function buildSilhouetteFittedAIOutfitTexture(
  basePart: SegmentedPartTexture,
  aiPart: ArticulatedAssetPart,
  layer: OutfitLayerAsset,
  mirrorHorizontal = false
): Texture {
  const step = basePart.scale >= 1.5 ? 1 : 8;
  const { cols, rows, grid, cw, ch } = samplePartGridMask(basePart.canvas, step);

  const { width: aw, height: ah, pixels: aiPixels } = rasterizeArticulatedPartPixels({
    ...aiPart,
    outline: false,
  });

  // Precompute per-row horizontal spans in aiPixels so we can distinguish intentional interior
  // cutouts (V-neck, open coat front) from minor outer edge width differences, while leaving
  // cropped/short-sleeve empty bottom rows completely bare.
  const rowSpan: Array<{ minAx: number; maxAx: number } | null> = new Array(ah).fill(null);
  let globalMinAx = aw;
  let globalMaxAx = -1;
  let globalMinAy = ah;
  let globalMaxAy = -1;
  for (let ay = 0; ay < ah; ay++) {
    let minAx = aw;
    let maxAx = -1;
    for (let ax = 0; ax < aw; ax++) {
      if (aiPixels[ay * aw + ax] !== null) {
        if (ax < minAx) minAx = ax;
        if (ax > maxAx) maxAx = ax;
      }
    }
    if (maxAx >= minAx) {
      rowSpan[ay] = { minAx, maxAx };
      if (minAx < globalMinAx) globalMinAx = minAx;
      if (maxAx > globalMaxAx) globalMaxAx = maxAx;
      if (ay < globalMinAy) globalMinAy = ay;
      if (ay > globalMaxAy) globalMaxAy = ay;
    }
  }

  if (globalMaxAx < globalMinAx || globalMaxAy < globalMinAy) {
    return buildSilhouetteFittedOutfitLayerTexture(basePart, layer);
  }

  const cloth = new Uint8Array(cols * rows);
  const colors: (string | null)[] = new Array(cols * rows).fill(null);
  const outline = aiPart.outlineColor || '#0D0C12';

  // Map inside the 1-texel inner drawable margin [1..aw-2, 1..ah-2] when padded
  const xPad = aw >= 6 ? 1 : 0;
  const yPad = ah >= 6 ? 1 : 0;
  const spanW = Math.max(1, aw - xPad * 2 - 1);
  const spanH = Math.max(1, ah - yPad * 2 - 1);

  for (let y = 0; y < rows; y++) {
    const ay = Math.max(0, Math.min(ah - 1, yPad + Math.round((y / Math.max(1, rows - 1)) * spanH)));
    const span = rowSpan[ay];
    if (!span) continue; // Keep bare gorilla fur on empty rows (e.g., short sleeve / crop top bottom)

    const aiRowSpanW = span.maxAx - span.minAx + 1;
    if (aiRowSpanW < 2) continue;

    for (let x = 0; x < cols; x++) {
      if (!grid[y * cols + x]) continue;
      const nx = mirrorHorizontal ? 1 - x / Math.max(1, cols - 1) : x / Math.max(1, cols - 1);
      const ax = Math.max(0, Math.min(aw - 1, xPad + Math.round(nx * spanW)));
      const directCol = aiPixels[ay * aw + ax];

      if (directCol) {
        cloth[y * cols + x] = 1;
        colors[y * cols + x] = directCol;
      } else if (ax < span.minAx) {
        // Clamp left garment outer edge cleanly onto Gurilai's torso/limb side silhouette
        cloth[y * cols + x] = 1;
        colors[y * cols + x] = aiPixels[ay * aw + span.minAx];
      } else if (ax > span.maxAx) {
        // Clamp right garment outer edge cleanly onto Gurilai's torso/limb side silhouette
        cloth[y * cols + x] = 1;
        colors[y * cols + x] = aiPixels[ay * aw + span.maxAx];
      }
      // If span.minAx < ax < span.maxAx and directCol is null -> intentional interior cutout (V-neck / open front)! Leave bare.
    }
  }

  let paintedCount = 0;
  for (let i = 0; i < cloth.length; i++) {
    if (cloth[i]) paintedCount++;
  }
  if (paintedCount < 8) {
    return buildSilhouetteFittedOutfitLayerTexture(basePart, layer);
  }

  const { canvas, ctx } = createPixelCanvas(cw, ch);
  const isFilled = (x: number, y: number) =>
    x >= 0 && x < cols && y >= 0 && y < rows && cloth[y * cols + x] === 1;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!isFilled(x, y)) continue;
      const onBorder =
        !isFilled(x - 1, y) ||
        !isFilled(x + 1, y) ||
        !isFilled(x, y - 1) ||
        !isFilled(x, y + 1);
      const col = onBorder ? outline : (colors[y * cols + x] ?? layer.primaryColor ?? '#1D4ED8');
      px(ctx, x * step, y * step, step, step, col);
    }
  }

  return toNearestTexture(canvas);
}

/**
 * Generates crisp cel-shaded headwear, skirts, or fallback clothing on the exact PIXEL_SCALE=3 grid.
 */
export function buildOutfitLayerTexture(layer: OutfitLayerAsset): Texture {
  const outline = '#0D0C12';
  const primary = layer.primaryColor || '#1D4ED8';
  const secondary = layer.secondaryColor || '#F8FAFC';
  const accent = layer.accentColor || '#FACC15';

  if (layer.slot === 'headwear') {
    const { canvas, ctx } = createPixelCanvas(36, 16);
    if (layer.proceduralKind === 'pilot_cap') {
      drawOutlinedBox(ctx, 4, 2, 28, 8, primary, outline, shadeHex(primary, 0.2));
      px(ctx, 15, 3, 6, 4, accent);
      px(ctx, 17, 4, 2, 2, '#FFFFFF');
      px(ctx, 3, 9, 30, 2, accent);
      px(ctx, 2, 11, 32, 4, '#0B0C10');
      px(ctx, 7, 12, 22, 1, '#334155');
    } else {
      px(ctx, 7, 2, 22, 2, outline);
      px(ctx, 5, 4, 26, 7, outline);
      px(ctx, 6, 5, 24, 5, primary);
      px(ctx, 9, 4, 18, 2, shadeHex(primary, 0.22));
      px(ctx, 15, 1, 6, 2, secondary);
      px(ctx, 15, 5, 6, 3, secondary);
      px(ctx, 3, 10, 30, 4, outline);
      px(ctx, 4, 11, 28, 2, shadeHex(primary, -0.25));
      px(ctx, 8, 12, 20, 1, secondary);
    }
    return toNearestTexture(canvas);
  }

  if (layer.slot === 'torso') {
    const { canvas, ctx } = createPixelCanvas(38, 34);
    drawOutlinedBox(ctx, 3, 2, 32, 30, primary, outline, shadeHex(primary, 0.18));
    ctx.clearRect(14, 1, 10, 3);
    px(ctx, 13, 4, 12, 2, secondary);
    px(ctx, 4, 28, 30, 2, secondary);
    return toNearestTexture(canvas);
  }

  if (
    layer.slot === 'left_arm' ||
    layer.slot === 'right_arm' ||
    layer.slot === 'left_forearm' ||
    layer.slot === 'right_forearm'
  ) {
    const isShort = layer.proceduralKind === 'short_sleeve';
    const { canvas, ctx } = createPixelCanvas(15, 17);
    const h = isShort ? 11 : 16;
    drawOutlinedBox(ctx, 1, 0, 13, h, primary, outline, shadeHex(primary, 0.18));
    px(ctx, 2, h - 3, 11, 2, secondary);
    return toNearestTexture(canvas);
  }

  if (layer.slot === 'skirt') {
    return buildSkirtTextureInternal(layer);
  }

  if (
    layer.slot === 'left_leg' ||
    layer.slot === 'right_leg' ||
    layer.slot === 'left_shin' ||
    layer.slot === 'right_shin'
  ) {
    const { canvas, ctx } = createPixelCanvas(15, 14);
    drawOutlinedBox(ctx, 1, 0, 13, 13, primary, outline, shadeHex(primary, 0.16));
    px(ctx, 2, 10, 11, 2, secondary);
    return toNearestTexture(canvas);
  }

  const { canvas, ctx } = createPixelCanvas(16, 9);
  drawOutlinedBox(ctx, 1, 1, 14, 7, primary, outline);
  px(ctx, 3, 2, 10, 2, secondary);
  px(ctx, 2, 7, 12, 1, '#090A0F');
  return toNearestTexture(canvas);
}

function buildSkirtTextureInternal(
  layer: OutfitLayerAsset,
  garmentCanvas?: HTMLCanvasElement
): Texture {
  const kind = (layer.proceduralKind ?? '').toLowerCase();
  const detailSet = new Set((layer.details ?? []).map((d) => d.toLowerCase()));
  const isLong =
    kind.includes('long_skirt') || detailSet.has('skirt_long');
  const isMidi =
    !isLong && (kind.includes('midi_skirt') || detailSet.has('skirt_midi'));
  const isMini =
    !isLong && !isMidi && detailSet.has('skirt_mini');

  // Dynamic texel height (@ PIXEL_SCALE=3):
  // - long/maxi floor-length: 42x34 (126x102 stage px, drapes cleanly from waist to ankles)
  // - midi: 38x25 (114x75 stage px)
  // - mini: 34x14 (102x42 stage px)
  // - default knee/pleated: 36x18 (108x54 stage px)
  const w = isLong ? 42 : isMidi ? 38 : isMini ? 34 : 36;
  const h = isLong ? 34 : isMidi ? 25 : isMini ? 14 : 18;
  const { canvas, ctx } = createPixelCanvas(w, h);
  const outline = '#0D0C12';
  const primary = layer.primaryColor || '#EC4899';
  const primaryDark = shadeHex(primary, -0.24);
  const primaryDark2 = shadeHex(primary, -0.38);
  const primaryLight = shadeHex(primary, 0.24);
  const secondary = layer.secondaryColor || '#F8FAFC';
  const accent = layer.accentColor || '#FACC15';
  const isDance = kind.includes('dance');
  const isWeddingSkirt = kind.includes('wedding');

  const gCtx = garmentCanvas?.getContext('2d');
  const gw = garmentCanvas?.width ?? 0;
  const gh = garmentCanvas?.height ?? 0;
  const gData = gCtx ? gCtx.getImageData(0, 0, gw, gh).data : null;

  const mask = new Uint8Array(w * h);
  const midX = (w - 1) * 0.5;
  const maxBodyY = h - 2;
  const baseHalfW = 12;
  const flareSpan = isLong
    ? isWeddingSkirt
      ? 8.5
      : 7.5
    : isMidi
      ? 6.4
      : isMini
        ? 4.2
        : isWeddingSkirt
          ? 5.8
          : 5;

  for (let y = 1; y <= maxBodyY; y++) {
    const t = Math.min(1, (y - 1) / Math.max(1, maxBodyY - 2));
    const curveT = isLong ? Math.pow(t, 0.88) : t;
    const halfSpan = Math.round(baseHalfW + curveT * flareSpan);
    for (let x = 0; x < w; x++) {
      const dx = Math.abs(x - midX);
      const ruffleAmp = isLong ? 0.95 : 0.8;
      const ruffle = Math.round(Math.sin((x - midX) * 0.72) * ruffleAmp);
      const maxRowY = maxBodyY - 1 + ruffle;
      if (y <= maxRowY && dx <= halfSpan) {
        mask[y * w + x] = 1;
      }
    }
  }

  const isFilled = (x: number, y: number) =>
    x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x] === 1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isFilled(x, y)) continue;
      const border =
        !isFilled(x - 1, y) || !isFilled(x + 1, y) || !isFilled(x, y - 1) || !isFilled(x, y + 1);
      if (border) {
        px(ctx, x, y, 1, 1, outline);
        continue;
      }

      const pleatWave = Math.sin((x - midX) * (isLong ? 0.82 : 0.95));
      let col = isWeddingSkirt
        ? pleatWave > 0.35
          ? '#FFFFFF'
          : pleatWave < -0.45
            ? '#CBD5E1'
            : '#F1F5F9'
        : pleatWave > 0.45
          ? primaryLight
          : pleatWave < -0.5
            ? primaryDark
            : primary;

      if (gData && gw > 4 && gh > 4) {
        const u = 0.22 + (x / (w - 1)) * 0.56;
        const v = 0.52 + ((y - 1) / Math.max(1, maxBodyY - 1)) * 0.36;
        const sx = Math.max(0, Math.min(gw - 1, Math.round(u * (gw - 1))));
        const sy = Math.max(0, Math.min(gh - 1, Math.round(v * (gh - 1))));
        const p = (sy * gw + sx) * 4;
        if (gData[p + 3] > 120 && gData[p] + gData[p + 1] + gData[p + 2] > 65) {
          col =
            pleatWave < -0.55
              ? `rgb(${Math.round(gData[p] * 0.82)},${Math.round(gData[p + 1] * 0.82)},${Math.round(gData[p + 2] * 0.82)})`
              : `rgb(${gData[p]},${gData[p + 1]},${gData[p + 2]})`;
        }
      }

      const pattern = layer.pattern ?? '';
      const detailSet = new Set((layer.details ?? []).map((d) => d.toLowerCase()));
      if (y <= 3) {
        col = isWeddingSkirt
          ? y === 2 && x % 3 === 0
            ? '#FEF08A'
            : '#E2E8F0'
          : isDance
            ? y === 2 && x % 3 === 0
              ? '#FEF08A'
              : accent
            : y === 2 && Math.abs(x - midX) <= 2
              ? accent
              : primaryDark2;
      } else if (!isFilled(x, y + 2)) {
        col = isWeddingSkirt
          ? x % 4 === 0
            ? '#FACC15'
            : '#FFFFFF'
          : isDance
            ? x % 3 === 0
              ? '#FEF08A'
              : accent
            : detailSet.has('gold_trim') || detailSet.has('embroidery')
              ? x % 2 === 0
                ? accent
                : secondary
              : secondary;
      } else if (x <= 6 || x >= w - 7) {
        col = isWeddingSkirt ? '#CBD5E1' : primaryDark;
      } else {
        if (pattern === 'geometric' && Math.abs((x % 6) - 3) + Math.abs((y % 6) - 3) === 2) {
          col = accent;
        } else if (pattern === 'plaid' && (x % 5 === 0 || y % 5 === 0)) {
          col = secondary;
        } else if (pattern === 'striped' && x % 4 === 0) {
          col = secondary;
        } else if (pattern === 'polka' && (x + (Math.floor(y / 4) % 2) * 2) % 4 === 1 && y % 4 === 1) {
          col = secondary;
        } else if (pattern === 'floral' && x % 5 === 2 && y % 5 === 2) {
          col = accent;
        } else if (pattern === 'lace' && (x + y) % 3 === 0) {
          col = '#FFFFFF';
        } else if (pattern === 'starry' && (x * 7 + y * 13) % 19 === 0) {
          col = '#FEF08A';
        }
        if (detailSet.has('sequins') && (x * 5 + y * 11) % 15 === 0) {
          col = '#FEF08A';
        }
        if (detailSet.has('fur_trim') && !isFilled(x, y + 3)) {
          col = (x + y) % 2 === 0 ? '#FAFAF9' : '#E7E5E4';
        }
      }

      px(ctx, x, y, 1, 1, col);
    }
  }

  return toNearestTexture(canvas);
}

export function buildGeneratedSkirtProjectedTexture(
  garmentCanvas: HTMLCanvasElement,
  layer: OutfitLayerAsset
): Texture {
  return buildSkirtTextureInternal(layer, garmentCanvas);
}

/**
 * Generates an articulated single-side cel-shaded pixel-art wing sprite (left or right)
 * anchored cleanly on its inner shoulder-blade edge for flapping & mesh deformation.
 */
export function buildArticulatedWingTexture(
  kind: string,
  side: 'left' | 'right',
  primaryColor = '#F8FAFC',
  secondaryColor = '#FACC15'
): Texture {
  // Large 68x58 texels -> ~212x184 stage px per wing (~450px majestic wingspan across back)
  const w = 68;
  const h = 58;
  const { canvas, ctx } = createPixelCanvas(w, h);
  const outline = '#0D0C12';

  const isDragon = kind.includes('dragon');
  const isMech = kind.includes('mechanical') || kind.includes('cyber') || kind.includes('robot');

  const drawLeftFacingWing = () => {
    if (isDragon) {
      const wingMain = primaryColor && primaryColor !== '#FACC15' ? primaryColor : '#991B1B';
      const wingDark = shadeHex(wingMain, -0.34);
      const wingHi = shadeHex(wingMain, 0.24);
      const wingMembrane = shadeHex(wingMain, 0.14);
      const mask = new Uint8Array(w * h);
      const rootX = w - 4;
      for (let x = 3; x <= rootX; x++) {
        const u = (rootX - x) / (rootX - 3);
        const topY = Math.round(5 + Math.pow(u, 1.45) * 8 - Math.sin(u * Math.PI) * 4);
        const archCut = Math.round(Math.abs(Math.sin(u * Math.PI * 3.0)) * 9);
        const botY = Math.round(48 - u * 16 - archCut);
        for (let y = Math.max(2, topY); y <= Math.min(h - 3, botY); y++) {
          mask[y * w + x] = 1;
        }
      }
      const inWing = (x: number, y: number) =>
        x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x] === 1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (!inWing(x, y)) continue;
          const border = !inWing(x - 1, y) || !inWing(x + 1, y) || !inWing(x, y - 1) || !inWing(x, y + 1);
          if (border) {
            px(ctx, x, y, 1, 1, outline);
          } else {
            const u = (rootX - x) / (rootX - 3);
            let col = wingMembrane;
            if (!inWing(x, y - 4)) col = wingDark;
            else if (Math.abs(u - 0.34) < 0.03 || Math.abs(u - 0.68) < 0.03) col = wingDark;
            else if (y < 14) col = wingHi;
            px(ctx, x, y, 1, 1, col);
          }
        }
      }
    } else if (isMech) {
      const steel = primaryColor && primaryColor !== '#FACC15' ? primaryColor : '#64748B';
      const dark = shadeHex(steel, -0.35);
      const hi = shadeHex(steel, 0.28);
      const glow = secondaryColor || '#38BDF8';
      drawOutlinedBox(ctx, 2, 4, 62, 12, steel, outline, hi);
      drawOutlinedBox(ctx, 8, 16, 56, 11, dark, outline, steel);
      drawOutlinedBox(ctx, 16, 27, 48, 10, dark, outline, steel);
      drawOutlinedBox(ctx, 26, 37, 38, 9, dark, outline);
      px(ctx, 6, 8, 46, 3, glow);
      px(ctx, 13, 20, 38, 3, glow);
      px(ctx, 21, 31, 30, 2, glow);
    } else {
      const feather =
        primaryColor && primaryColor !== '#FACC15' && primaryColor.toLowerCase() !== '#000000'
          ? primaryColor
          : '#FFFFFF';
      const shade = kind.includes('bird') ? shadeHex(feather, -0.2) : '#E2E8F0';
      const deepShade = kind.includes('bird') ? shadeHex(feather, -0.36) : '#CBD5E1';
      const trim = secondaryColor || '#FACC15';

      // Sweeping 3-tier arched angel plumage anchored cleanly at inner edge (x = w - 4)
      const mask = new Uint8Array(w * h);
      const rootX = w - 4;
      for (let x = 2; x <= rootX; x++) {
        const u = (rootX - x) / (rootX - 2); // 0 at shoulder .. 1 at wingtip
        // Graceful S-arch rising above shoulder then sweeping wide & tapering to outer pinions
        const archLift = Math.sin(u * Math.PI * 0.92) * 8;
        const topY = Math.round(12 - archLift + Math.pow(u, 1.8) * 14);
        const pinionNotch = Math.round(Math.abs(Math.sin(u * Math.PI * 6.0)) * (2.5 + u * 3.5));
        const botY = Math.round(51 - Math.pow(u, 0.88) * 28 - pinionNotch);
        for (let y = Math.max(1, topY); y <= Math.min(h - 2, botY); y++) {
          mask[y * w + x] = 1;
        }
      }

      const inWing = (x: number, y: number) =>
        x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x] === 1;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (!inWing(x, y)) continue;
          const border = !inWing(x - 1, y) || !inWing(x + 1, y) || !inWing(x, y - 1) || !inWing(x, y + 1);
          if (border) {
            px(ctx, x, y, 1, 1, outline);
          } else {
            const u = (rootX - x) / (rootX - 2);
            const archLift = Math.sin(u * Math.PI * 0.92) * 8;
            const localTopY = 12 - archLift + Math.pow(u, 1.8) * 14;
            const depthFromTop = y - localTopY;
            const ribSeam = (x + Math.floor(y * 0.45)) % 7 === 0;

            let col = feather;
            if (depthFromTop <= 3.5 && u < 0.78) {
              col = trim;
            } else if (!inWing(x, y + 4) || depthFromTop > 23) {
              col = deepShade;
            } else if (depthFromTop > 13 || ribSeam) {
              col = shade;
            }
            px(ctx, x, y, 1, 1, col);
          }
        }
      }
    }
  };

  if (side === 'left') {
    drawLeftFacingWing();
    return toNearestTexture(canvas);
  }

  drawLeftFacingWing();
  return toNearestTexture(mirrorCanvasX(canvas));
}

/**
 * Generates crisp cel-shaded eyelid overlays on a 12x12 texel grid (rendered at PIXEL_SCALE=3)
 * matching the exact 10x9 eye socket & lavender-gray face mask.
 */
export function buildPixelEyeOverlayTexture(
  openness: number,
  facial: FacialParameters,
  side: 'left' | 'right',
  outlineColor = '#08070B'
): Texture | null {
  const skinBase = '#706480';
  const skinCheek = '#9886A8';
  const skinShadow = '#5C506B';
  const isLaughSquint =
    facial.mouthShape === 'open_laugh' &&
    facial.smileIntensity >= 0.82 &&
    openness < 0.78 &&
    facial.tearIntensity < 0.15;
  const hasTears = facial.tearIntensity > 0.15;

  if (openness >= 0.92 && !hasTears && !isLaughSquint) {
    return null;
  }

  // 12x12 texels @ 3x = 36x36 stage px covering the 30x27 eye socket cleanly
  const { canvas, ctx } = createPixelCanvas(12, 12);

  if (isLaughSquint) {
    for (let x = 1; x <= 10; x++) {
      const dx = (x - 5.5) / 4.8;
      if (dx * dx <= 1.05) {
        const topY = Math.max(1, Math.round(1 + dx * dx * 1.2));
        const botY = Math.min(10, Math.round(10 - dx * dx * 1.2));
        px(ctx, x, topY, 1, 6 - topY, skinBase);
        px(ctx, x, 6, 1, Math.max(1, botY - 6), skinCheek);
      }
    }
    // Crisp happy squinting crescent (^ ^)
    for (let x = 2; x <= 9; x++) {
      const dx = (x - 5.5) / 3.5;
      const archY = Math.round(4 + dx * dx * 2.2);
      px(ctx, x, archY, 1, 1, outlineColor);
      px(ctx, x, archY + 1, 1, 1, skinShadow);
    }
    return toNearestTexture(canvas);
  }

  if (openness < 0.22) {
    for (let x = 1; x <= 10; x++) {
      const dx = (x - 5.5) / 4.8;
      const topY = Math.round(1 + dx * dx * 1.2);
      const botY = Math.round(10 - dx * dx * 1.2);
      px(ctx, x, topY, 1, Math.max(1, botY - topY), skinBase);
    }
    px(ctx, 2, 6, 8, 1, skinShadow);
    for (let x = 2; x <= 9; x++) {
      const dx = (x - 5.5) / 3.5;
      const lashY = Math.round(7 - dx * dx * 1.1);
      px(ctx, x, lashY, 1, 1, outlineColor);
    }
    return toNearestTexture(canvas);
  }

  if (openness < 0.92) {
    const lidAmount = Math.max(0, Math.min(1, (0.92 - openness) / 0.72));
    const baseDrop = Math.round(2 + lidAmount * 5);
    const slantDir =
      facial.eyebrowTilt > 0.25
        ? side === 'left'
          ? 1.2
          : -1.2
        : facial.eyebrowTilt < -0.25 || hasTears
          ? side === 'left'
            ? -1.2
            : 1.2
          : 0;

    for (let x = 1; x <= 10; x++) {
      const nx = (x - 5.5) / 4.5;
      const lidBottom = Math.round(baseDrop + nx * slantDir + Math.abs(nx) * 0.6);
      const topY = Math.round(1 + nx * nx * 1.2);
      if (lidBottom > topY) {
        px(ctx, x, topY, 1, lidBottom - topY, skinBase);
        px(ctx, x, Math.max(topY, lidBottom - 1), 1, 1, skinShadow);
        px(ctx, x, lidBottom, 1, 1, outlineColor);
      }
    }
  }

  if (hasTears) {
    const tearAlpha = Math.min(1, facial.tearIntensity);
    if (tearAlpha > 0.2) {
      px(ctx, 2, 9, 8, 2, '#38BDF8');
      px(ctx, 3, 9, 6, 1, '#BAE6FD');
      px(ctx, 4, 9, 2, 1, '#FFFFFF');
    }
  }

  return toNearestTexture(canvas);
}

/**
 * Generates crisp cel-shaded pixel-art tear droplets on a 10x14 texel grid (PIXEL_SCALE=3).
 */
export function buildPixelTearsTexture(phase: number, intensity: number): Texture {
  const { canvas, ctx } = createPixelCanvas(10, 14);
  const clamped = Math.max(0, Math.min(1, intensity));
  if (clamped < 0.15) return toNearestTexture(canvas);

  const outline = '#0369A1';
  const fill = '#7DD3FC';
  const hi = '#E0F2FE';

  const drops = [
    { x: 2, offset: 0 },
    { x: 6, offset: 0.48 },
  ];

  for (const d of drops) {
    const t = (phase + d.offset) % 1;
    const y = Math.round(t * 10);
    px(ctx, d.x, y + 1, 3, 2, outline);
    px(ctx, d.x + 1, y, 1, 4, outline);
    px(ctx, d.x + 1, y + 1, 1, 2, fill);
    px(ctx, d.x + 1, y + 1, 1, 1, hi);
  }

  return toNearestTexture(canvas);
}

/**
 * Generates crisp cel-shaded pixel-art mouths on an 18x11 texel grid (PIXEL_SCALE=3)
 * fitting strictly inside Gurilai's muzzle above the jawline outline.
 */
export function buildPixelMouthTexture(
  facial: FacialParameters,
  outline = '#0D0C12'
): Texture {
  const { canvas, ctx } = createPixelCanvas(18, 11);
  const inner = '#280814';
  const innerMid = '#4A0D22';
  const teeth = '#FFFFFF';
  const tongue = '#FB7185';
  const tongueHi = '#FDA4AF';
  const chinShade = '#706480';

  const jawDrop = facial.jawOpening;
  const smile = facial.smileIntensity;
  const frown = facial.frownIntensity;

  if (facial.mouthShape === 'open_laugh' || facial.mouthShape === 'chew' || jawDrop > 0.24) {
    const isChew = facial.mouthShape === 'chew';
    const maxHalfW = isChew ? 3 : Math.round(4 + smile * 1.6);
    const maxDepth = Math.max(3, Math.min(5, Math.round(2 + jawDrop * 3.2)));
    const topY = 2;

    if (!isChew && smile > 0.45) {
      px(ctx, 9 - maxHalfW - 1, topY, 1, 1, outline);
      px(ctx, 9 + maxHalfW, topY, 1, 1, outline);
    }

    for (let dy = 0; dy <= maxDepth; dy++) {
      const t = dy / Math.max(1, maxDepth);
      const rowCurve = isChew
        ? Math.sin(t * Math.PI) * maxHalfW
        : Math.sqrt(Math.max(0, 1 - t * t * 0.84)) * maxHalfW;
      const hw = Math.max(1, Math.round(rowCurve));
      const y = topY + dy;
      const xStart = 9 - hw;
      const rowSpan = hw * 2;

      px(ctx, xStart - 1, y, rowSpan + 2, 1, outline);
      if (dy > 0 && dy < maxDepth) {
        px(ctx, xStart, y, rowSpan, 1, dy <= 2 ? inner : innerMid);
      }
    }

    const botY = topY + maxDepth + 1;
    if (botY <= 9) {
      px(ctx, 7, botY, 4, 1, chinShade);
    }

    if (smile > 0.35 && maxDepth >= 3 && !isChew) {
      const tw = Math.max(2, maxHalfW - 1);
      px(ctx, 9 - tw, topY + 1, tw * 2, 1, teeth);
    }

    if (facial.tongueVisibility > 0.15 && maxDepth >= 3) {
      const extLen = Math.max(2, Math.round(1.5 + facial.tongueVisibility * 3.2));
      const tw = Math.max(2, Math.floor(maxHalfW * 0.62));
      const tTop = topY + Math.max(2, maxDepth - 1);
      const tBottom = Math.min(9, tTop + extLen - 1);
      for (let ty = tTop; ty <= tBottom; ty++) {
        const isTip = ty === tBottom;
        const w = isTip ? Math.max(2, tw * 2 - 2) : tw * 2;
        const tx = Math.round(9 - w * 0.5);
        px(ctx, tx - 1, ty, w + 2, 1, outline);
        px(ctx, tx, ty, w, 1, tongue);
        if (!isTip && w >= 2) {
          px(ctx, tx, ty, Math.max(1, w - 2), 1, tongueHi);
        }
      }
      if (tBottom + 1 <= 9) {
        const tipW = Math.max(2, tw * 2 - 2);
        px(ctx, Math.round(9 - tipW * 0.5), tBottom + 1, tipW, 1, outline);
      }
    }
    return toNearestTexture(canvas);
  }

  if (facial.mouthShape === 'o_shape') {
    px(ctx, 7, 2, 4, 5, outline);
    px(ctx, 6, 3, 6, 3, outline);
    px(ctx, 7, 3, 4, 3, inner);
    px(ctx, 8, 4, 2, 1, innerMid);
    return toNearestTexture(canvas);
  }

  if (facial.mouthShape === 'frown' || frown > 0.3) {
    const arch = Math.round(1.5 + frown * 1.4);
    for (let x = 4; x <= 13; x++) {
      const nx = (x - 8.5) / 4.5;
      const y = Math.round(3 + nx * nx * arch);
      px(ctx, x, y, 1, 1, outline);
    }
    if (jawDrop > 0.12) {
      px(ctx, 7, 4, 4, 2, inner);
      px(ctx, 7, 6, 4, 1, outline);
    }
    if (facial.tongueVisibility > 0.25) {
      const extLen = Math.max(2, Math.round(1.5 + facial.tongueVisibility * 2.8));
      const tTop = 5;
      const tBottom = Math.min(9, tTop + extLen - 1);
      for (let ty = tTop; ty <= tBottom; ty++) {
        const isTip = ty === tBottom;
        px(ctx, isTip ? 8 : 7, ty, isTip ? 2 : 4, 1, outline);
        px(ctx, 8, ty, 2, 1, isTip ? tongue : tongueHi);
      }
      if (tBottom + 1 <= 9) px(ctx, 8, tBottom + 1, 2, 1, outline);
    }
    return toNearestTexture(canvas);
  }

  if (facial.mouthShape === 'smirk') {
    for (let x = 4; x <= 13; x++) {
      const t = (x - 4) / 9;
      const y = Math.round(5 - Math.pow(t, 1.8) * 2.2);
      px(ctx, x, y, 1, 1, outline);
    }
    if (facial.tongueVisibility > 0.18) {
      const extLen = Math.max(2, Math.round(1.5 + facial.tongueVisibility * 3.0));
      const tTop = 4;
      const tBottom = Math.min(9, tTop + extLen - 1);
      for (let ty = tTop; ty <= tBottom; ty++) {
        const isTip = ty === tBottom;
        px(ctx, isTip ? 10 : 9, ty, isTip ? 2 : 4, 1, outline);
        px(ctx, 10, ty, 2, 1, tongue);
        if (!isTip) px(ctx, 10, ty, 1, 1, tongueHi);
      }
      if (tBottom + 1 <= 9) px(ctx, 10, tBottom + 1, 2, 1, outline);
    }
    return toNearestTexture(canvas);
  }

  // Smile / neutral with expressive animated tongue sticking out
  for (let x = 4; x <= 13; x++) {
    const nx = (x - 8.5) / 4.5;
    const y = Math.round(5 - nx * nx * 2.0);
    px(ctx, x, y, 1, 1, outline);
  }
  if (facial.tongueVisibility > 0.18) {
    const extLen = Math.max(2, Math.round(1.4 + facial.tongueVisibility * 3.4));
    const tTop = 5;
    const tBottom = Math.min(9, tTop + extLen - 1);
    for (let ty = tTop; ty <= tBottom; ty++) {
      const isTip = ty === tBottom;
      const w = isTip ? 2 : 4;
      const tx = isTip ? 8 : 7;
      px(ctx, tx - 1, ty, w + 2, 1, outline);
      px(ctx, tx, ty, w, 1, tongue);
      if (!isTip) {
        px(ctx, tx, ty, 2, 1, tongueHi);
        px(ctx, tx + 2, ty, 1, 1, '#E11D48');
      }
    }
    if (tBottom + 1 <= 9) {
      px(ctx, 8, tBottom + 1, 2, 1, outline);
    }
  }
  return toNearestTexture(canvas);
}

/**
 * Generates crisp pixel-art rosy blush cheeks (10x6 texel grid) for shy/embarrassed reactions.
 */
export function buildPixelBlushTexture(): Texture {
  const { canvas, ctx } = createPixelCanvas(10, 6);
  const soft = 'rgba(251, 113, 133, 0.48)';
  const deep = '#F43F5E';

  px(ctx, 1, 1, 8, 4, soft);
  px(ctx, 0, 2, 10, 2, soft);

  // 3 crisp diagonal pixel blush lines
  px(ctx, 2, 2, 1, 1, deep);
  px(ctx, 1, 3, 1, 1, deep);

  px(ctx, 5, 2, 1, 1, deep);
  px(ctx, 4, 3, 1, 1, deep);

  px(ctx, 8, 2, 1, 1, deep);
  px(ctx, 7, 3, 1, 1, deep);

  return toNearestTexture(canvas);
}

/**
 * Generates crisp cel-shaded pixel-art prop & accessory textures sized for uniform 3x stage scale.
 */
export function buildPixelGridTexture(grid: PixelSpriteGrid): Texture {
  return toNearestTexture(renderPixelGrid(grid.rows, grid.palette));
}

/**
 * Pure integer pixel rasterizer for live AI-synthesized ArticulatedAssetPart geometries.
 * Zero anti-aliasing: every primitive (rect, ellipse, line, poly, pixels) writes exact texels
 * and optional 1-texel cel-shaded dark outline matching Gurilai's pixel style.
 */
export function rasterizeArticulatedPartPixels(part: ArticulatedAssetPart): {
  width: number;
  height: number;
  pixels: (string | null)[];
} {
  const w = Math.max(4, Math.min(112, Math.round(part.width)));
  const h = Math.max(4, Math.min(112, Math.round(part.height)));
  const buf: (string | null)[] = new Array(w * h).fill(null);

  const setPx = (x: number, y: number, col: string) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix >= 0 && ix < w && iy >= 0 && iy < h && col) {
      buf[iy * w + ix] = col;
    }
  };

  for (const op of part.shapes) {
    const col = op.color ?? '#94A3B8';
    switch (op.op) {
      case 'rect': {
        const x0 = Math.round(op.x ?? 0);
        const y0 = Math.round(op.y ?? 0);
        const rw = Math.max(1, Math.round(op.w ?? 1));
        const rh = Math.max(1, Math.round(op.h ?? 1));
        const hollow = Boolean(op.hollow);
        const thick = Math.max(1, Math.round(op.thickness ?? 1));
        for (let yy = y0; yy < y0 + rh; yy++) {
          for (let xx = x0; xx < x0 + rw; xx++) {
            if (
              !hollow ||
              xx < x0 + thick ||
              xx >= x0 + rw - thick ||
              yy < y0 + thick ||
              yy >= y0 + rh - thick
            ) {
              setPx(xx, yy, col);
            }
          }
        }
        break;
      }
      case 'ellipse': {
        const cx = op.cx ?? w * 0.5;
        const cy = op.cy ?? h * 0.5;
        const rx = Math.max(1, Math.abs(op.rx ?? 3));
        const ry = Math.max(1, Math.abs(op.ry ?? 3));
        const hollow = Boolean(op.hollow);
        const thick = Math.max(1, op.thickness ?? 2);
        const innerRx = Math.max(0, rx - thick);
        const innerRy = Math.max(0, ry - thick);
        const minX = Math.max(0, Math.floor(cx - rx - 1));
        const maxX = Math.min(w - 1, Math.ceil(cx + rx + 1));
        const minY = Math.max(0, Math.floor(cy - ry - 1));
        const maxY = Math.min(h - 1, Math.ceil(cy + ry + 1));
        for (let yy = minY; yy <= maxY; yy++) {
          for (let xx = minX; xx <= maxX; xx++) {
            const dx = xx + 0.5 - cx;
            const dy = yy + 0.5 - cy;
            const dOut = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
            if (dOut <= 1.02) {
              if (!hollow) {
                setPx(xx, yy, col);
              } else if (innerRx <= 0 || innerRy <= 0) {
                setPx(xx, yy, col);
              } else {
                const dIn = (dx * dx) / (innerRx * innerRx) + (dy * dy) / (innerRy * innerRy);
                if (dIn >= 0.92) {
                  setPx(xx, yy, col);
                }
              }
            }
          }
        }
        break;
      }
      case 'line': {
        let x1 = Math.round(op.x1 ?? 0);
        let y1 = Math.round(op.y1 ?? 0);
        const x2 = Math.round(op.x2 ?? 0);
        const y2 = Math.round(op.y2 ?? 0);
        const lw = Math.max(1, Math.round(op.width ?? 1));
        const rLow = -Math.floor((lw - 1) / 2);
        const rHigh = Math.ceil((lw - 1) / 2);
        const dx = Math.abs(x2 - x1);
        const dy = Math.abs(y2 - y1);
        const sx = x1 < x2 ? 1 : -1;
        const sy = y1 < y2 ? 1 : -1;
        let err = dx - dy;
        let guard = (w + h) * 4;
        while (guard-- > 0) {
          for (let oy = rLow; oy <= rHigh; oy++) {
            for (let ox = rLow; ox <= rHigh; ox++) {
              setPx(x1 + ox, y1 + oy, col);
            }
          }
          if (x1 === x2 && y1 === y2) break;
          const e2 = 2 * err;
          if (e2 > -dy) {
            err -= dy;
            x1 += sx;
          }
          if (e2 < dx) {
            err += dx;
            y1 += sy;
          }
        }
        break;
      }
      case 'poly': {
        const pts = op.points ?? [];
        if (pts.length >= 3) {
          if (op.hollow) {
            const lw = Math.max(1, Math.round(op.thickness ?? 1));
            const rLow = -Math.floor((lw - 1) / 2);
            const rHigh = Math.ceil((lw - 1) / 2);
            for (let i = 0; i < pts.length; i++) {
              let x1 = Math.round(pts[i][0]);
              let y1 = Math.round(pts[i][1]);
              const x2 = Math.round(pts[(i + 1) % pts.length][0]);
              const y2 = Math.round(pts[(i + 1) % pts.length][1]);
              const dx = Math.abs(x2 - x1);
              const dy = Math.abs(y2 - y1);
              const sx = x1 < x2 ? 1 : -1;
              const sy = y1 < y2 ? 1 : -1;
              let err = dx - dy;
              let guard = (w + h) * 4;
              while (guard-- > 0) {
                for (let oy = rLow; oy <= rHigh; oy++) {
                  for (let ox = rLow; ox <= rHigh; ox++) {
                    setPx(x1 + ox, y1 + oy, col);
                  }
                }
                if (x1 === x2 && y1 === y2) break;
                const e2 = 2 * err;
                if (e2 > -dy) {
                  err -= dy;
                  x1 += sx;
                }
                if (e2 < dx) {
                  err += dx;
                  y1 += sy;
                }
              }
            }
          } else {
            let minY = h - 1;
            let maxY = 0;
            for (const [, py] of pts) {
              if (py < minY) minY = Math.floor(py);
              if (py > maxY) maxY = Math.ceil(py);
            }
            minY = Math.max(0, minY);
            maxY = Math.min(h - 1, maxY);
            for (let yy = minY; yy <= maxY; yy++) {
              const sy = yy + 0.5;
              const nodes: number[] = [];
              for (let i = 0; i < pts.length; i++) {
                const [ax, ay] = pts[i];
                const [bx, by] = pts[(i + 1) % pts.length];
                if ((ay <= sy && by > sy) || (by <= sy && ay > sy)) {
                  const ix = ax + ((sy - ay) * (bx - ax)) / (by - ay);
                  nodes.push(ix);
                }
              }
              nodes.sort((a, b) => a - b);
              for (let i = 0; i + 1 < nodes.length; i += 2) {
                const xStart = Math.max(0, Math.floor(nodes[i]));
                const xEnd = Math.min(w - 1, Math.ceil(nodes[i + 1] - 0.5));
                for (let xx = xStart; xx <= xEnd; xx++) {
                  setPx(xx, yy, col);
                }
              }
            }
          }
        }
        break;
      }
      case 'pixels': {
        const ox = Math.round(op.x ?? 0);
        const oy = Math.round(op.y ?? 0);
        const rows = op.rows ?? [];
        const pal = op.palette ?? {};
        for (let r = 0; r < rows.length; r++) {
          const row = rows[r];
          for (let c = 0; c < row.length; c++) {
            const ch = row[c];
            if (ch === '.') continue;
            const pCol = pal[ch];
            if (pCol) setPx(ox + c, oy + r, pCol);
          }
        }
        break;
      }
    }
  }

  // 1-texel 4-neighbor exterior dark silhouette outline
  if (part.outline !== false) {
    const outlineCol = part.outlineColor || '#0D0C12';
    const outBuf = [...buf];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (buf[y * w + x] !== null) continue;
        const hasNeighbor =
          (x > 0 && buf[y * w + (x - 1)] !== null) ||
          (x < w - 1 && buf[y * w + (x + 1)] !== null) ||
          (y > 0 && buf[(y - 1) * w + x] !== null) ||
          (y < h - 1 && buf[(y + 1) * w + x] !== null);
        if (hasNeighbor) {
          outBuf[y * w + x] = outlineCol;
        }
      }
    }
    return { width: w, height: h, pixels: outBuf };
  }

  return { width: w, height: h, pixels: buf };
}

/**
 * Computes tight non-transparent pixel bounding box for any ArticulatedAssetPart
 * so headwear (crowns, hats) and hero objects can seat accurately without floating padding.
 */
export function computeArticulatedPartPixelBounds(part: ArticulatedAssetPart): {
  width: number;
  height: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  contentW: number;
  contentH: number;
} {
  const { width, height, pixels } = rasterizeArticulatedPartPixels(part);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[y * width + x] !== null) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return {
      width,
      height,
      minX: 0,
      minY: 0,
      maxX: width - 1,
      maxY: height - 1,
      contentW: width,
      contentH: height,
    };
  }
  return {
    width,
    height,
    minX,
    minY,
    maxX,
    maxY,
    contentW: maxX - minX + 1,
    contentH: maxY - minY + 1,
  };
}

/**
 * Computes responsive scale boost so AI-generated or procedural vehicles and large objects
 * always frame Gurilai at heroic front-facing proportions (~300px tall gorilla).
 */
export function computeHeroObjectScaleMultiplier(
  name: string,
  proceduralKind: string | undefined,
  parts: ArticulatedAssetPart[],
  baseCoordScale = 1
): number {
  if (parts.length === 0) return 1;
  const texPx = 3 * Math.max(0.25, baseCoordScale);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const p of parts) {
    const pxW = p.width * texPx;
    const pxH = p.height * texPx;
    const cx = p.x * baseCoordScale;
    const cy = p.y * baseCoordScale;
    const pivX = p.pivotX ?? 0.5;
    const pivY = p.pivotY ?? 0.5;
    minX = Math.min(minX, cx - pxW * pivX);
    maxX = Math.max(maxX, cx + pxW * (1 - pivX));
    minY = Math.min(minY, cy - pxH * pivY);
    maxY = Math.max(maxY, cy + pxH * (1 - pivY));
  }

  const spanW = Math.max(16, maxX - minX);
  const spanH = Math.max(16, maxY - minY);
  const lower = `${name} ${proceduralKind ?? ''}`.toLowerCase();

  const isAirplane =
    proceduralKind === 'airplane' ||
    /\b(airplane|aircraft|plane|jet|biplane|helicopter|spaceship|rocket)\b/.test(lower) ||
    /(هواپیما|جت|هلیکوپتر|بالگرد|موشک)/.test(lower);
  if (isAirplane) {
    const boost = Math.max(380 / spanW, 200 / spanH);
    return Math.max(1, Math.min(2.1, boost));
  }

  const isCabVehicle =
    proceduralKind === 'car' ||
    proceduralKind === 'truck' ||
    proceduralKind === 'ambulance' ||
    proceduralKind === 'train' ||
    /\b(car|vehicle|convertible|truck|ambulance|paramedic|bus|van|train|locomotive|subway|tram|boat|ship)\b/.test(
      lower
    ) ||
    /(ماشین|خودرو|کامیون|وانت|اتوبوس|امبولانس|آمبولانس|قطار|لوکوموتیو|مترو|کشتی|قایق)/.test(lower);
  if (isCabVehicle) {
    const boost = Math.max(305 / spanW, 175 / spanH);
    return Math.max(1, Math.min(1.9, boost));
  }

  const isTwoWheel =
    proceduralKind === 'bicycle' ||
    proceduralKind === 'motorcycle' ||
    /\b(bicycle|bike|motorcycle|motorbike|scooter)\b/.test(lower) ||
    /(دوچرخه|موتور|اسکوتر)/.test(lower);
  if (isTwoWheel) {
    const boost = Math.max(160 / spanW, 155 / spanH);
    return Math.max(1, Math.min(1.85, boost));
  }

  const isDeskOrTable =
    proceduralKind === 'desk' ||
    proceduralKind === 'table' ||
    /\b(desk|table|workstation)\b/.test(lower) ||
    /میز/.test(lower);
  if (isDeskOrTable) {
    const boost = 280 / spanW;
    return Math.max(1, Math.min(1.4, boost));
  }

  const isLargeFurniture =
    proceduralKind === 'chair' ||
    proceduralKind === 'sofa' ||
    proceduralKind === 'throne' ||
    proceduralKind === 'piano' ||
    /\b(chair|sofa|couch|throne|piano|horse|bed|tent)\b/.test(lower) ||
    /(صندلی|مبل|تخت|پیانو|اسب|چادر)/.test(lower);
  if (isLargeFurniture) {
    const boost = Math.max(200 / spanW, 185 / spanH);
    return Math.max(1, Math.min(1.65, boost));
  }

  return 1;
}

export function buildArticulatedPartTexture(part: ArticulatedAssetPart): Texture {
  const { width, height, pixels } = rasterizeArticulatedPartPixels(part);
  const { canvas, ctx } = createPixelCanvas(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const col = pixels[y * width + x];
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return toNearestTexture(canvas);
}

export function buildProceduralPropTexture(
  kind: string,
  primaryColor = '#FACC15',
  secondaryColor = '#713F12',
  biteProgress = 0,
  pixelSprite?: PixelSpriteGrid
): Texture {
  if (pixelSprite && pixelSprite.rows.length > 0 && Object.keys(pixelSprite.palette).length > 0) {
    return buildPixelGridTexture(pixelSprite);
  }
  const outline = '#0D0C12';

  if (kind === 'banana') {
    const { canvas, ctx } = createPixelCanvas(22, 24);
    const biteSteps = Math.min(3, Math.floor(biteProgress * 3.6));
    const peelMain = primaryColor || '#FFD43B';
    const peelHi = '#FFF3A3';
    const peelShade = shadeHex(peelMain, -0.2);
    const peelDeep = shadeHex(peelMain, -0.34);
    const stem = secondaryColor || '#6B3F1D';
    const cream = '#FFFBEB';
    const creamShade = '#FDE68A';

    // Outer dark outline helper for crisp cel-shaded game look
    const drawBananaShape = (fillOnly: boolean) => {
      const c = (x: number, y: number, w: number, h: number, col: string) => {
        if (!fillOnly) {
          px(ctx, x - 1, y, w + 2, h, outline);
          px(ctx, x, y - 1, w, h + 2, outline);
        } else {
          px(ctx, x, y, w, h, col);
        }
      };

      // Bottom stem & lower unpeeled banana body
      c(10, 19, 3, 2, stem);
      c(9, 17, 5, 2, peelShade);
      c(8, 12, 7, 5, peelMain);
      c(9, 11, 5, 2, peelMain);

      // Three curling golden peel flaps opening outward
      // Left curling flap
      c(4, 10, 5, 3, peelMain);
      c(3, 12, 4, 3, peelShade);
      c(4, 14, 3, 2, peelDeep);
      // Right curling flap
      c(13, 10, 5, 3, peelMain);
      c(15, 12, 4, 3, peelShade);
      c(15, 14, 3, 2, peelDeep);
      // Front mini curled lip
      c(8, 12, 6, 2, peelHi);

      // Exposed creamy edible banana fruit (visibly shortens with bites!)
      if (biteSteps < 3) {
        c(8, 7 + biteSteps * 2, 6, 5 - biteSteps, cream);
        if (biteSteps < 2) {
          c(9, 4 + biteSteps * 2, 5, 4 - biteSteps, cream);
        }
        if (biteSteps === 0) {
          c(10, 2, 4, 3, cream);
        }
      }
    };

    drawBananaShape(false);
    drawBananaShape(true);

    // Extra crisp cel-shading highlights & peel creases
    px(ctx, 11, 19, 1, 1, '#9C6234');
    px(ctx, 8, 13, 2, 3, peelHi);
    px(ctx, 13, 13, 2, 4, peelDeep);
    px(ctx, 10, 17, 2, 1, peelDeep);
    px(ctx, 5, 10, 3, 1, peelHi);
    px(ctx, 14, 10, 3, 1, peelHi);
    if (biteSteps < 3) {
      px(ctx, 12, 7 + biteSteps * 2, 1, Math.max(1, 4 - biteSteps), creamShade);
      px(ctx, 9, 5 + Math.min(2, biteSteps * 2), 1, 2, '#FFFFFF');
    }

    return toNearestTexture(canvas);
  }

  if (kind === 'football') {
    const { canvas, ctx } = createPixelCanvas(20, 20);
    px(ctx, 6, 1, 8, 18, outline);
    px(ctx, 4, 2, 12, 16, outline);
    px(ctx, 2, 4, 16, 12, outline);
    px(ctx, 1, 6, 18, 8, outline);
    px(ctx, 6, 2, 8, 16, '#F8FAFC');
    px(ctx, 4, 3, 12, 14, '#F8FAFC');
    px(ctx, 2, 6, 16, 8, '#F1F5F9');
    px(ctx, 5, 15, 10, 3, '#CBD5E1');
    px(ctx, 14, 5, 3, 10, '#CBD5E1');
    px(ctx, 5, 4, 3, 3, '#FFFFFF');
    // Pentagon patches
    px(ctx, 8, 8, 4, 4, '#111827');
    px(ctx, 8, 2, 4, 2, '#111827');
    px(ctx, 2, 8, 2, 4, '#111827');
    px(ctx, 16, 8, 2, 4, '#111827');
    px(ctx, 8, 16, 4, 2, '#111827');
    px(ctx, 9, 4, 2, 4, '#64748B');
    px(ctx, 4, 9, 4, 2, '#64748B');
    px(ctx, 12, 9, 4, 2, '#64748B');
    px(ctx, 9, 12, 2, 4, '#64748B');
    return toNearestTexture(canvas);
  }

  if (kind === 'laptop') {
    // 36x26 cute modern brushed-aluminum developer laptop with colorful IDE screen
    const { canvas, ctx } = createPixelCanvas(36, 26);
    const body = primaryColor && primaryColor !== '#FACC15' && primaryColor !== '#64748B' ? primaryColor : '#CBD5E1';
    const bodyDark = shadeHex(body, -0.32);
    const bodyMid = shadeHex(body, -0.14);
    const bodyLight = shadeHex(body, 0.22);

    // Outer screen lid
    px(ctx, 5, 1, 26, 16, outline);
    px(ctx, 4, 2, 28, 14, outline);
    px(ctx, 6, 2, 24, 14, body);
    px(ctx, 5, 3, 26, 12, bodyMid);
    px(ctx, 7, 2, 20, 1, bodyLight);
    // Dark vibrant screen bezel + display
    px(ctx, 6, 3, 24, 12, '#0F172A');
    px(ctx, 7, 4, 22, 10, '#132038');
    // Tiny macOS-style window dots
    px(ctx, 8, 5, 2, 1, '#FB7185');
    px(ctx, 11, 5, 2, 1, '#FFD166');
    px(ctx, 14, 5, 2, 1, '#4ADE80');
    // Crisp syntax-highlighted code lines
    px(ctx, 8, 7, 8, 1, '#38BDF8');
    px(ctx, 17, 7, 3, 1, '#C084FC');
    px(ctx, 9, 9, 10, 1, '#4ADE80');
    px(ctx, 9, 11, 6, 1, '#FFD166');
    px(ctx, 16, 11, 4, 1, '#FB7185');
    // Mini banana/preview card widget on screen right
    px(ctx, 22, 6, 6, 6, '#1E3A5F');
    px(ctx, 23, 7, 4, 4, '#38BDF8');
    px(ctx, 24, 8, 2, 2, '#FFD166');
    // Screen diagonal gloss
    px(ctx, 26, 4, 2, 1, 'rgba(255,255,255,0.45)');
    px(ctx, 27, 5, 1, 1, 'rgba(255,255,255,0.3)');
    // Hinge bar
    px(ctx, 6, 16, 24, 2, '#334155');
    px(ctx, 14, 16, 8, 1, '#64748B');
    // Sculpted keyboard base deck
    px(ctx, 2, 18, 32, 6, outline);
    px(ctx, 1, 20, 34, 4, outline);
    px(ctx, 3, 19, 30, 4, body);
    px(ctx, 2, 21, 32, 2, bodyMid);
    px(ctx, 3, 23, 30, 1, bodyDark);
    // Keyboard tray + neat backlit keys
    px(ctx, 5, 19, 26, 2, '#1E293B');
    for (let kx = 6; kx <= 28; kx += 3) {
      px(ctx, kx, 19, 2, 1, '#E2E8F0');
    }
    px(ctx, 11, 20, 14, 1, '#94A3B8');
    // Trackpad + front thumb notch
    px(ctx, 14, 21, 8, 2, '#64748B');
    px(ctx, 15, 21, 6, 1, '#94A3B8');
    px(ctx, 16, 23, 4, 1, '#475569');
    return toNearestTexture(canvas);
  }

  if (kind === 'basketball') {
    const { canvas, ctx } = createPixelCanvas(20, 20);
    px(ctx, 6, 1, 8, 18, outline);
    px(ctx, 3, 3, 14, 14, outline);
    px(ctx, 1, 6, 18, 8, outline);
    px(ctx, 4, 3, 12, 14, '#EA580C');
    px(ctx, 2, 6, 16, 8, '#F97316');
    px(ctx, 5, 4, 4, 3, '#FDBA74');
    px(ctx, 9, 2, 2, 16, '#431407');
    px(ctx, 2, 9, 16, 2, '#431407');
    return toNearestTexture(canvas);
  }

  if (kind === 'sunglasses') {
    // 26x9 cel-shaded sunglasses aligned with left_eye (-18px / -6tx) & right_eye (+18px / +6tx)
    const { canvas, ctx } = createPixelCanvas(26, 9);
    const frame = primaryColor || '#111827';
    px(ctx, 1, 1, 10, 7, outline);
    px(ctx, 15, 1, 10, 7, outline);
    px(ctx, 10, 2, 6, 3, outline);
    px(ctx, 2, 2, 8, 5, frame);
    px(ctx, 16, 2, 8, 5, frame);
    px(ctx, 11, 3, 4, 1, frame);
    px(ctx, 3, 3, 6, 3, '#090D16');
    px(ctx, 17, 3, 6, 3, '#090D16');
    px(ctx, 3, 3, 3, 1, '#93C5FD');
    px(ctx, 4, 4, 2, 1, '#60A5FA');
    px(ctx, 17, 3, 3, 1, '#93C5FD');
    px(ctx, 18, 4, 2, 1, '#60A5FA');
    return toNearestTexture(canvas);
  }

  if (kind === 'microphone') {
    const { canvas, ctx } = createPixelCanvas(14, 22);
    drawOutlinedBox(ctx, 3, 1, 8, 8, '#94A3B8', outline, '#E2E8F0');
    px(ctx, 4, 3, 6, 1, '#475569');
    px(ctx, 4, 6, 6, 1, '#475569');
    px(ctx, 5, 9, 4, 11, outline);
    px(ctx, 6, 9, 2, 10, primaryColor || '#1E293B');
    px(ctx, 5, 12, 4, 2, '#FACC15');
    return toNearestTexture(canvas);
  }

  if (kind === 'glasses' || kind === 'eyeglasses') {
    // 32x13 cute rounded smart eyeglasses with translucent crystal lenses so gorilla eyes shine through!
    const { canvas, ctx } = createPixelCanvas(32, 13);
    const frame = primaryColor || '#1E293B';
    const frameHi = shadeHex(frame, 0.36);

    // Outer rounded dark frames (left lens x=1..14, right lens x=17..30)
    // Temple arms tucked gently at outer corners
    px(ctx, 0, 3, 2, 3, outline);
    px(ctx, 30, 3, 2, 3, outline);
    px(ctx, 1, 4, 1, 1, '#35D6C8');
    px(ctx, 30, 4, 1, 1, '#35D6C8');

    // Left frame outline
    px(ctx, 3, 1, 9, 1, outline);
    px(ctx, 2, 2, 11, 1, outline);
    px(ctx, 1, 3, 13, 7, outline);
    px(ctx, 2, 10, 11, 1, outline);
    px(ctx, 3, 11, 9, 1, outline);
    // Right frame outline
    px(ctx, 20, 1, 9, 1, outline);
    px(ctx, 19, 2, 11, 1, outline);
    px(ctx, 18, 3, 13, 7, outline);
    px(ctx, 19, 10, 11, 1, outline);
    px(ctx, 20, 11, 9, 1, outline);

    // Inner glossy frame body
    px(ctx, 3, 2, 9, 9, frame);
    px(ctx, 2, 3, 11, 7, frame);
    px(ctx, 20, 2, 9, 9, frame);
    px(ctx, 19, 3, 11, 7, frame);
    // Frame specular rim highlights
    px(ctx, 4, 2, 6, 1, frameHi);
    px(ctx, 21, 2, 6, 1, frameHi);

    // Gold nose bridge
    px(ctx, 13, 4, 6, 3, outline);
    px(ctx, 14, 5, 4, 1, '#FFD166');

    // Punch transparent crystal lenses so cute eyes shine through!
    ctx.clearRect(4, 4, 7, 5);
    ctx.clearRect(21, 4, 7, 5);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.30)';
    ctx.fillRect(4, 4, 7, 5);
    ctx.fillRect(21, 4, 7, 5);
    // Crisp white diagonal lens shine glints
    px(ctx, 5, 4, 2, 1, 'rgba(255,255,255,0.85)');
    px(ctx, 4, 5, 1, 1, 'rgba(255,255,255,0.75)');
    px(ctx, 22, 4, 2, 1, 'rgba(255,255,255,0.85)');
    px(ctx, 21, 5, 1, 1, 'rgba(255,255,255,0.75)');
    return toNearestTexture(canvas);
  }

  if (kind === 'badge' || kind === 'medical_badge') {
    // 19x23 cute hospital ID badge with turquoise lanyard clip & red medical heart-cross
    const { canvas, ctx } = createPixelCanvas(19, 23);
    const accent = primaryColor || '#0EA5B7';
    const accentHi = '#67E8F9';

    // Lanyard V-strap + shiny silver clip at top
    px(ctx, 6, 0, 2, 3, outline);
    px(ctx, 11, 0, 2, 3, outline);
    px(ctx, 7, 0, 1, 3, accent);
    px(ctx, 11, 0, 1, 3, accent);
    px(ctx, 7, 2, 5, 3, outline);
    px(ctx, 8, 3, 3, 2, '#CBD5E1');
    px(ctx, 8, 3, 2, 1, '#FFFFFF');

    // Rounded white plastic ID card body
    px(ctx, 2, 5, 15, 17, outline);
    px(ctx, 1, 6, 17, 15, outline);
    px(ctx, 2, 6, 15, 15, '#FFFFFF');
    px(ctx, 2, 19, 15, 2, '#E2E8F0');
    // Colorful hospital header strip
    px(ctx, 2, 6, 15, 4, accent);
    px(ctx, 3, 6, 13, 1, accentHi);
    // Cute red/white medical cross badge on top-left
    px(ctx, 4, 7, 3, 1, '#FFFFFF');
    px(ctx, 5, 6, 1, 3, '#FFFFFF');
    px(ctx, 5, 7, 1, 1, '#F43F5E');
    // Header ID pill bar
    px(ctx, 9, 7, 6, 1, '#E0F2FE');
    // Mini avatar photo box
    px(ctx, 3, 12, 5, 5, '#BAE6FD');
    px(ctx, 4, 13, 3, 2, '#6D4C41');
    px(ctx, 4, 15, 3, 2, '#4E342E');
    // Crisp text lines (name + role)
    px(ctx, 9, 12, 6, 1, '#0F172A');
    px(ctx, 9, 14, 5, 1, accent);
    px(ctx, 9, 16, 4, 1, '#94A3B8');
    // Bottom barcode accent
    px(ctx, 3, 18, 13, 1, '#CBD5E1');
    px(ctx, 4, 18, 2, 1, '#475569');
    px(ctx, 8, 18, 3, 1, '#475569');
    px(ctx, 13, 18, 2, 1, '#475569');
    return toNearestTexture(canvas);
  }

  if (kind === 'watch' || kind === 'smartwatch') {
    // 18x12 cute modern smartwatch wrapped cleanly around the wrist
    const { canvas, ctx } = createPixelCanvas(18, 12);
    const strap = '#1E293B';
    const strapHi = '#475569';

    // Curved silicone wrist band on left & right
    px(ctx, 0, 3, 18, 6, outline);
    px(ctx, 1, 4, 16, 4, strap);
    px(ctx, 1, 4, 16, 1, strapHi);
    px(ctx, 2, 5, 2, 2, '#334155');
    px(ctx, 14, 5, 2, 2, '#334155');

    // Glossy rounded square watch bezel in center
    px(ctx, 5, 1, 8, 10, outline);
    px(ctx, 4, 2, 10, 8, outline);
    px(ctx, 5, 2, 8, 8, '#64748B');
    px(ctx, 6, 2, 6, 1, '#E2E8F0');
    // Tiny metallic digital crown on right edge
    px(ctx, 14, 5, 1, 2, '#CBD5E1');
    // Deep OLED screen
    px(ctx, 6, 3, 6, 6, '#090D16');
    // Vibrant glowing turquoise clock bars + coral heart dot
    px(ctx, 7, 4, 2, 1, '#35D6C8');
    px(ctx, 10, 4, 1, 2, '#35D6C8');
    px(ctx, 7, 6, 3, 1, '#FFD166');
    px(ctx, 10, 7, 1, 1, '#FB7185');
    // Screen corner shine
    px(ctx, 6, 3, 1, 1, '#94A3B8');
    return toNearestTexture(canvas);
  }

  if (kind === 'calculator') {
    // 20x25 adorable pastel-retro pocket calculator with mint LCD & colorful candy keys
    const { canvas, ctx } = createPixelCanvas(20, 25);
    const body = primaryColor && primaryColor !== '#334155' ? primaryColor : '#334155';
    const bodyLight = shadeHex(body, 0.28);
    const bodyDark = shadeHex(body, -0.32);

    // Rounded body shell
    px(ctx, 2, 1, 16, 23, outline);
    px(ctx, 1, 2, 18, 21, outline);
    px(ctx, 2, 2, 16, 21, body);
    px(ctx, 3, 2, 14, 1, bodyLight);
    px(ctx, 2, 21, 16, 2, bodyDark);

    // Glowing soft-mint LCD screen with crisp digits
    px(ctx, 3, 4, 14, 6, outline);
    px(ctx, 4, 5, 12, 4, '#BBF7D0');
    px(ctx, 4, 5, 12, 1, '#DCFCE7');
    px(ctx, 8, 6, 1, 2, '#065F46');
    px(ctx, 10, 6, 2, 1, '#065F46');
    px(ctx, 10, 7, 2, 1, '#10B981');
    px(ctx, 13, 6, 2, 2, '#065F46');

    // Neat 4x4 tactile candy keypad
    const keys: Array<[number, number, string]> = [
      // Row 1: Coral AC + cream numbers/ops
      [4, 12, '#FB7185'], [7, 12, '#F8FAFC'], [10, 12, '#F8FAFC'], [13, 12, '#35D6C8'],
      // Row 2
      [4, 15, '#F8FAFC'], [7, 15, '#F8FAFC'], [10, 15, '#F8FAFC'], [13, 15, '#35D6C8'],
      // Row 3
      [4, 18, '#F8FAFC'], [7, 18, '#F8FAFC'], [10, 18, '#F8FAFC'], [13, 18, '#FFD166'],
    ];
    for (const [kx, ky, col] of keys) {
      px(ctx, kx, ky, 2, 2, col);
      px(ctx, kx, ky, 2, 1, shadeHex(col, 0.22));
    }
    // Tall sunny mango-gold "=" key dot + bottom zero key
    px(ctx, 13, 19, 2, 2, '#F59E0B');
    px(ctx, 4, 21, 5, 1, '#F8FAFC');
    px(ctx, 10, 21, 2, 1, '#F8FAFC');
    px(ctx, 13, 21, 2, 1, '#FFD166');
    return toNearestTexture(canvas);
  }

  if (kind === 'pilot_headset' || kind === 'headphones') {
    // 64x30 plush studio over-ear headphones sculpted to wrap from crown straight down onto the gorilla's ears (x=0..8 & x=52..59)!
    const { canvas, ctx } = createPixelCanvas(64, 30);
    const band = primaryColor || '#0EA5B7';
    const bandHi = shadeHex(band, 0.34);
    const bandDark = shadeHex(band, -0.32);

    // Smooth curved padded headband arc from x=6 to x=57
    for (let x = 6; x <= 57; x++) {
      const nx = (x - 31.5) / 25.5;
      const y = Math.round(13 - Math.sqrt(Math.max(0, 1 - nx * nx)) * 11);
      px(ctx, x, y - 1, 1, 5, outline);
      px(ctx, x, y, 1, 3, band);
      if (Math.abs(nx) < 0.72) {
        px(ctx, x, y, 1, 1, bandHi);
      }
      if (Math.abs(nx) < 0.48) {
        // Soft padded top cushion
        px(ctx, x, y + 3, 1, 1, '#1E293B');
      }
    }

    // Left plush earcup (hugging left ear at x=1..12)
    px(ctx, 1, 12, 10, 15, outline);
    px(ctx, 0, 14, 12, 11, outline);
    px(ctx, 2, 13, 8, 13, band);
    px(ctx, 1, 15, 10, 9, band);
    px(ctx, 2, 13, 5, 2, bandHi);
    px(ctx, 2, 24, 7, 2, bandDark);
    // Golden studio accent ring on outer shell
    px(ctx, 2, 16, 2, 7, '#FFD166');
    px(ctx, 2, 16, 1, 3, '#FEF08A');
    // Dark memory-foam cushion facing the ear
    px(ctx, 8, 14, 3, 11, '#0F172A');
    px(ctx, 9, 15, 2, 9, '#334155');

    // Right plush earcup (hugging right ear at x=52..63)
    px(ctx, 53, 12, 10, 15, outline);
    px(ctx, 52, 14, 12, 11, outline);
    px(ctx, 54, 13, 8, 13, band);
    px(ctx, 53, 15, 10, 9, band);
    px(ctx, 57, 13, 5, 2, bandHi);
    px(ctx, 55, 24, 7, 2, bandDark);
    // Golden studio accent ring on outer shell
    px(ctx, 60, 16, 2, 7, '#FFD166');
    px(ctx, 61, 16, 1, 3, '#FEF08A');
    // Dark memory-foam cushion facing the ear
    px(ctx, 53, 14, 3, 11, '#0F172A');
    px(ctx, 53, 15, 2, 9, '#334155');

    if (kind === 'pilot_headset') {
      px(ctx, 9, 24, 13, 2, outline);
      px(ctx, 10, 24, 11, 1, '#94A3B8');
      px(ctx, 20, 23, 5, 4, outline);
      px(ctx, 21, 24, 3, 2, '#1E293B');
    }
    return toNearestTexture(canvas);
  }

  if (kind === 'stethoscope') {
    // 34x26 realistic cute doctor stethoscope curving around neck collar with glossy chest diaphragm
    const { canvas, ctx } = createPixelCanvas(34, 26);
    const tube = primaryColor || '#0EA5B7';
    const tubeHi = '#67E8F9';
    const tubeDark = shadeHex(tube, -0.3);

    // Shiny silver upper ear-pieces resting neatly on both sides of the neck
    px(ctx, 4, 1, 4, 4, outline);
    px(ctx, 5, 2, 2, 2, '#E2E8F0');
    px(ctx, 26, 1, 4, 4, outline);
    px(ctx, 27, 2, 2, 2, '#E2E8F0');

    // Curved flexible turquoise tubing draping smoothly around the shoulders/chest
    for (let x = 5; x <= 28; x++) {
      const nx = (x - 16.5) / 11.5;
      const y = Math.round(3 + Math.sqrt(Math.max(0, 1 - nx * nx)) * 10);
      px(ctx, x, y - 1, 1, 4, outline);
      px(ctx, x, y, 1, 2, tube);
      if (nx < 0) px(ctx, x, y, 1, 1, tubeHi);
      else px(ctx, x, y + 1, 1, 1, tubeDark);
    }

    // Dangling left ear-tube tip & right chest-piece stem
    px(ctx, 9, 13, 4, 5, outline);
    px(ctx, 10, 13, 2, 4, '#CBD5E1');
    px(ctx, 10, 16, 2, 1, '#FFFFFF');

    px(ctx, 20, 12, 4, 6, outline);
    px(ctx, 21, 12, 2, 5, tube);
    px(ctx, 21, 12, 1, 5, tubeHi);

    // Iconic round shiny silver & sky-blue diaphragm chest disc
    px(ctx, 19, 17, 6, 8, outline);
    px(ctx, 18, 18, 8, 6, outline);
    px(ctx, 19, 18, 6, 6, '#CBD5E1');
    px(ctx, 20, 19, 4, 4, '#38BDF8');
    px(ctx, 20, 19, 2, 2, '#E0F2FE');
    px(ctx, 21, 20, 1, 1, '#FFFFFF');
    return toNearestTexture(canvas);
  }

  if (kind === 'trophy') {
    const { canvas, ctx } = createPixelCanvas(20, 22);
    drawOutlinedBox(ctx, 4, 2, 12, 9, '#FACC15', outline, '#FEF08A');
    px(ctx, 2, 3, 2, 5, outline);
    px(ctx, 16, 3, 2, 5, outline);
    px(ctx, 2, 4, 2, 3, '#EAB308');
    px(ctx, 16, 4, 2, 3, '#EAB308');
    px(ctx, 8, 11, 4, 5, outline);
    px(ctx, 9, 11, 2, 5, '#EAB308');
    drawOutlinedBox(ctx, 5, 16, 10, 4, '#78350F', outline, '#FACC15');
    return toNearestTexture(canvas);
  }

  if (kind === 'book') {
    // 24x20 charming illustrated open hardcover storybook with golden clasps & coral ribbon bookmark
    const { canvas, ctx } = createPixelCanvas(24, 20);
    const cover = primaryColor || '#0284C7';
    const coverHi = shadeHex(cover, 0.28);
    const coverDark = shadeHex(cover, -0.28);

    // Rich hardcover binding
    px(ctx, 1, 2, 22, 15, outline);
    px(ctx, 2, 3, 20, 13, cover);
    px(ctx, 2, 3, 20, 2, coverHi);
    px(ctx, 2, 14, 20, 2, coverDark);
    // Golden corner clasps
    px(ctx, 2, 3, 2, 2, '#FFD166');
    px(ctx, 20, 3, 2, 2, '#FFD166');
    px(ctx, 2, 14, 2, 2, '#FFD166');
    px(ctx, 20, 14, 2, 2, '#FFD166');
    // Cream curved open pages
    px(ctx, 4, 4, 7, 10, '#FFFBEB');
    px(ctx, 13, 4, 7, 10, '#FFFBEB');
    px(ctx, 4, 13, 7, 1, '#FDE68A');
    px(ctx, 13, 13, 7, 1, '#FDE68A');
    // Center spine groove
    px(ctx, 11, 3, 2, 13, '#92400E');
    px(ctx, 11, 4, 1, 11, '#D97706');
    // Tiny cute printed lines on left page
    px(ctx, 5, 6, 5, 1, '#64748B');
    px(ctx, 5, 8, 4, 1, '#64748B');
    px(ctx, 5, 10, 5, 1, '#94A3B8');
    // Cute colorful mini illustration on right page
    px(ctx, 14, 6, 5, 3, '#38BDF8');
    px(ctx, 15, 7, 2, 1, '#FFD166');
    px(ctx, 14, 11, 5, 1, '#64748B');
    // Coral-red silk ribbon bookmark hanging down!
    px(ctx, 11, 15, 2, 5, outline);
    px(ctx, 11, 14, 2, 5, '#FB7185');
    px(ctx, 11, 14, 1, 4, '#FDA4AF');
    return toNearestTexture(canvas);
  }

  if (kind === 'halo') {
    // 32x12 glowing golden halo at 3x scale
    const { canvas, ctx } = createPixelCanvas(32, 12);
    const gold = primaryColor || '#FACC15';
    const hi = '#FEF08A';
    const deep = '#B45309';
    for (let x = 2; x <= 29; x++) {
      const nx = (x - 15.5) / 13.5;
      const arc = Math.sqrt(Math.max(0, 1 - nx * nx));
      const topY = Math.round(5 - arc * 4);
      const botY = Math.round(6 + arc * 4);
      px(ctx, x, topY - 1, 1, 3, outline);
      px(ctx, x, botY - 1, 1, 3, outline);
      px(ctx, x, topY, 1, 2, gold);
      px(ctx, x, botY, 1, 2, deep);
      if (Math.abs(nx) < 0.72) {
        px(ctx, x, topY, 1, 1, hi);
        px(ctx, x, botY, 1, 1, gold);
      }
    }
    px(ctx, 9, 1, 3, 1, '#FFFFFF');
    px(ctx, 20, 1, 3, 1, '#FFFFFF');
    return toNearestTexture(canvas);
  }

  if (kind === 'wings' || kind === 'angel_wings' || kind === 'bird_wings' || kind === 'dragon_wings' || kind === 'mechanical_wings') {
    const { canvas, ctx } = createPixelCanvas(42, 22);
    const feather = primaryColor && primaryColor !== '#FACC15' ? primaryColor : '#F8FAFC';
    const shade = shadeHex(feather, -0.2);
    drawOutlinedBox(ctx, 1, 2, 15, 7, feather, outline, '#FFFFFF');
    drawOutlinedBox(ctx, 4, 9, 11, 5, shade, outline);
    drawOutlinedBox(ctx, 7, 13, 8, 5, shade, outline);
    drawOutlinedBox(ctx, 26, 2, 15, 7, feather, outline, '#FFFFFF');
    drawOutlinedBox(ctx, 27, 9, 11, 5, shade, outline);
    drawOutlinedBox(ctx, 27, 13, 8, 5, shade, outline);
    return toNearestTexture(canvas);
  }

  if (kind === 'volleyball') {
    const { canvas, ctx } = createPixelCanvas(20, 20);
    const blue = '#1D4ED8';
    const blueLight = '#3B82F6';
    const yellow = primaryColor && primaryColor.toLowerCase() !== '#ffffff' ? primaryColor : '#FACC15';
    const yellowShade = shadeHex(yellow, -0.2);

    for (let y = 1; y <= 18; y++) {
      const ny = (y - 9.5) / 8.5;
      if (ny * ny > 1) continue;
      const rSpan = Math.round(Math.sqrt(1 - ny * ny) * 8.5);
      px(ctx, 10 - rSpan - 1, y, rSpan * 2 + 2, 1, outline);
    }
    for (let y = 2; y <= 17; y++) {
      const ny = (y - 9.5) / 7.5;
      if (ny * ny > 1) continue;
      const rSpan = Math.round(Math.sqrt(1 - ny * ny) * 7.5);
      for (let x = 10 - rSpan; x < 10 + rSpan; x++) {
        const nx = (x - 9.5) / 7.5;
        const swirl = nx * 0.7 + Math.sin(ny * 2.4) * 0.45;
        let col = '#F8FAFC';
        if (swirl < -0.28) {
          col = ny > 0.25 ? blue : blueLight;
        } else if (swirl > 0.32) {
          col = ny > 0.35 ? yellowShade : yellow;
        } else if (ny > 0.45 || nx > 0.55) {
          col = '#CBD5E1';
        }
        px(ctx, x, y, 1, 1, col);
      }
    }
    for (let y = 3; y <= 16; y++) {
      const ny = (y - 9.5) / 7.5;
      const seamL = Math.round(9.5 - (0.28 + Math.sin(ny * 2.4) * 0.45) * 7.5 / 0.7);
      const seamR = Math.round(9.5 + (0.32 - Math.sin(ny * 2.4) * 0.45) * 7.5 / 0.7);
      if (seamL >= 3 && seamL <= 16) px(ctx, seamL, y, 1, 1, '#334155');
      if (seamR >= 3 && seamR <= 16) px(ctx, seamR, y, 1, 1, '#334155');
    }
    px(ctx, 6, 4, 3, 2, '#FFFFFF');
    return toNearestTexture(canvas);
  }

  if (kind === 'car') {
    const { canvas, ctx } = createPixelCanvas(86, 46);
    const body = primaryColor || '#DC2626';
    const bodyDark = shadeHex(body, -0.34);
    const bodyMidDark = shadeHex(body, -0.18);
    const bodyLight = shadeHex(body, 0.24);
    const bodyBright = shadeHex(body, 0.45);

    drawOutlinedBox(ctx, 4, 34, 14, 11, '#111827', outline, '#334155');
    drawOutlinedBox(ctx, 68, 34, 14, 11, '#111827', outline, '#334155');
    px(ctx, 8, 38, 6, 3, '#475569');
    px(ctx, 72, 38, 6, 3, '#475569');

    px(ctx, 16, 3, 54, 3, outline);
    px(ctx, 17, 4, 52, 1, bodyLight);
    px(ctx, 13, 5, 5, 14, outline);
    px(ctx, 14, 5, 3, 13, body);
    px(ctx, 68, 5, 5, 14, outline);
    px(ctx, 69, 5, 3, 13, body);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.22)';
    ctx.fillRect(18, 6, 50, 11);
    px(ctx, 38, 6, 10, 2, '#0F172A');

    drawOutlinedBox(ctx, 1, 14, 10, 6, body, outline, bodyLight);
    drawOutlinedBox(ctx, 75, 14, 10, 6, body, outline, bodyLight);

    drawOutlinedBox(ctx, 12, 16, 62, 7, '#1E293B', outline, '#334155');
    px(ctx, 33, 9, 20, 3, outline);
    px(ctx, 31, 11, 4, 7, outline);
    px(ctx, 51, 11, 4, 7, outline);
    px(ctx, 34, 10, 18, 1, '#334155');
    px(ctx, 32, 12, 2, 5, '#334155');
    px(ctx, 52, 12, 2, 5, '#334155');
    px(ctx, 39, 14, 8, 3, '#0F172A');

    px(ctx, 5, 20, 76, 18, outline);
    px(ctx, 3, 23, 80, 14, outline);
    px(ctx, 6, 21, 74, 16, body);
    px(ctx, 4, 24, 78, 12, body);
    px(ctx, 8, 22, 16, 2, bodyLight);
    px(ctx, 62, 22, 16, 2, bodyLight);
    px(ctx, 22, 20, 42, 2, bodyMidDark);
    px(ctx, 25, 22, 36, 2, bodyLight);
    px(ctx, 10, 24, 7, 1, bodyBright);
    px(ctx, 69, 24, 7, 1, bodyBright);
    px(ctx, 24, 21, 2, 9, bodyDark);
    px(ctx, 60, 21, 2, 9, bodyDark);

    drawOutlinedBox(ctx, 8, 25, 13, 7, '#E0F2FE', outline, '#FFFFFF');
    px(ctx, 10, 27, 7, 3, '#FEF08A');
    drawOutlinedBox(ctx, 65, 25, 13, 7, '#E0F2FE', outline, '#FFFFFF');
    px(ctx, 69, 27, 7, 3, '#FEF08A');

    drawOutlinedBox(ctx, 26, 30, 34, 8, '#0F172A', outline, '#334155');
    px(ctx, 28, 32, 30, 1, '#94A3B8');
    px(ctx, 28, 34, 30, 1, '#475569');
    px(ctx, 28, 36, 30, 1, '#94A3B8');
    px(ctx, 38, 32, 10, 4, '#E2E8F0');
    px(ctx, 40, 33, 6, 2, bodyDark);
    px(ctx, 5, 37, 76, 3, '#090A0F');
    return toNearestTexture(canvas);
  }

  if (kind === 'baseball_cap' || kind === 'sports_cap' || kind === 'cap') {
    const { canvas, ctx } = createPixelCanvas(34, 17);
    const fill = primaryColor || '#DC2626';
    const dark = shadeHex(fill, -0.25);
    const light = shadeHex(fill, 0.22);
    const brim = secondaryColor && secondaryColor !== '#713F12' ? secondaryColor : dark;
    px(ctx, 7, 2, 20, 8, outline);
    px(ctx, 4, 4, 26, 7, outline);
    px(ctx, 8, 3, 18, 7, fill);
    px(ctx, 5, 5, 24, 6, fill);
    px(ctx, 10, 3, 14, 2, light);
    px(ctx, 14, 1, 6, 2, outline);
    px(ctx, 15, 1, 4, 1, light);
    px(ctx, 14, 5, 6, 4, '#F8FAFC');
    px(ctx, 15, 6, 4, 2, fill);
    px(ctx, 2, 10, 30, 4, outline);
    px(ctx, 4, 13, 26, 2, outline);
    px(ctx, 3, 11, 28, 2, brim);
    px(ctx, 6, 11, 22, 1, shadeHex(brim, 0.2));
    return toNearestTexture(canvas);
  }

  if (kind === 'cowboy_hat') {
    const { canvas, ctx } = createPixelCanvas(40, 18);
    const fill = primaryColor && primaryColor !== '#FACC15' ? primaryColor : '#92400E';
    const dark = shadeHex(fill, -0.28);
    const light = shadeHex(fill, 0.2);
    drawOutlinedBox(ctx, 10, 2, 20, 9, fill, outline, light);
    px(ctx, 17, 2, 6, 2, dark);
    px(ctx, 11, 9, 18, 2, '#0F172A');
    px(ctx, 17, 8, 6, 3, '#FACC15');
    px(ctx, 2, 11, 36, 4, outline);
    px(ctx, 1, 9, 5, 3, outline);
    px(ctx, 34, 9, 5, 3, outline);
    px(ctx, 3, 12, 34, 2, dark);
    px(ctx, 2, 10, 4, 2, fill);
    px(ctx, 34, 10, 4, 2, fill);
    px(ctx, 7, 12, 26, 1, light);
    return toNearestTexture(canvas);
  }

  if (kind === 'crown') {
    const { canvas, ctx } = createPixelCanvas(28, 16);
    const gold = primaryColor || '#FACC15';
    const goldDark = shadeHex(gold, -0.25);
    const goldHi = '#FEF08A';
    drawOutlinedBox(ctx, 2, 4, 6, 7, gold, outline, goldHi);
    drawOutlinedBox(ctx, 11, 1, 6, 10, gold, outline, goldHi);
    drawOutlinedBox(ctx, 20, 4, 6, 7, gold, outline, goldHi);
    drawOutlinedBox(ctx, 2, 9, 24, 6, goldDark, outline, gold);
    px(ctx, 4, 11, 3, 2, '#EF4444');
    px(ctx, 12, 11, 4, 2, '#38BDF8');
    px(ctx, 21, 11, 3, 2, '#22C55E');
    return toNearestTexture(canvas);
  }

  if (kind === 'beanie') {
    const { canvas, ctx } = createPixelCanvas(32, 18);
    const fill = primaryColor || '#2563EB';
    const light = shadeHex(fill, 0.22);
    const dark = shadeHex(fill, -0.22);
    drawOutlinedBox(ctx, 12, 1, 8, 4, '#F8FAFC', outline, '#FFFFFF');
    drawOutlinedBox(ctx, 4, 4, 24, 9, fill, outline, light);
    px(ctx, 10, 5, 2, 7, dark);
    px(ctx, 20, 5, 2, 7, dark);
    drawOutlinedBox(ctx, 2, 11, 28, 6, dark, outline, fill);
    for (let x = 5; x <= 26; x += 4) px(ctx, x, 12, 1, 4, outline);
    return toNearestTexture(canvas);
  }

  if (kind === 'helmet') {
    const { canvas, ctx } = createPixelCanvas(34, 22);
    const fill = primaryColor || '#EF4444';
    const light = shadeHex(fill, 0.25);
    drawOutlinedBox(ctx, 3, 2, 28, 18, fill, outline, light);
    px(ctx, 14, 3, 6, 7, '#F8FAFC');
    drawOutlinedBox(ctx, 5, 9, 24, 8, '#0F172A', outline, '#38BDF8');
    px(ctx, 7, 11, 6, 2, '#93C5FD');
    return toNearestTexture(canvas);
  }

  if (kind === 'guitar') {
    const { canvas, ctx } = createPixelCanvas(20, 32);
    const fill = primaryColor || '#DC2626';
    const light = shadeHex(fill, 0.2);
    drawOutlinedBox(ctx, 7, 1, 6, 4, '#78350F', outline);
    drawOutlinedBox(ctx, 8, 5, 4, 11, '#92400E', outline);
    drawOutlinedBox(ctx, 3, 15, 14, 7, fill, outline, light);
    drawOutlinedBox(ctx, 2, 21, 16, 10, fill, outline, light);
    px(ctx, 7, 23, 6, 5, '#0F172A');
    px(ctx, 8, 25, 4, 2, '#78350F');
    px(ctx, 9, 6, 1, 20, '#E2E8F0');
    return toNearestTexture(canvas);
  }

  if (kind === 'coffee') {
    const { canvas, ctx } = createPixelCanvas(18, 19);
    const mug = primaryColor && primaryColor !== '#FACC15' ? primaryColor : '#F8FAFC';
    px(ctx, 5, 1, 2, 3, '#CBD5E1');
    px(ctx, 9, 1, 2, 3, '#CBD5E1');
    drawOutlinedBox(ctx, 11, 9, 5, 6, mug, outline);
    px(ctx, 12, 11, 3, 2, '#0B0F17');
    drawOutlinedBox(ctx, 2, 6, 11, 11, mug, outline, '#FFFFFF');
    px(ctx, 4, 7, 7, 2, '#78350F');
    return toNearestTexture(canvas);
  }

  if (kind === 'pizza') {
    const { canvas, ctx } = createPixelCanvas(20, 19);
    drawOutlinedBox(ctx, 2, 2, 16, 4, '#D97706', outline, '#F59E0B');
    for (let y = 5; y <= 16; y++) {
      const half = Math.max(1, Math.round(((17 - y) / 12) * 7));
      px(ctx, 10 - half - 1, y, half * 2 + 2, 1, outline);
      px(ctx, 10 - half, y, half * 2, 1, '#FACC15');
    }
    px(ctx, 8, 8, 2, 2, '#DC2626');
    px(ctx, 11, 10, 2, 2, '#DC2626');
    return toNearestTexture(canvas);
  }

  if (kind === 'chair') {
    const { canvas, ctx } = createPixelCanvas(38, 42);
    const fill = primaryColor || '#7C2D12';
    const light = shadeHex(fill, 0.22);
    drawOutlinedBox(ctx, 6, 3, 26, 20, fill, outline, light);
    drawOutlinedBox(ctx, 4, 22, 30, 7, fill, outline, light);
    px(ctx, 6, 29, 4, 11, outline);
    px(ctx, 28, 29, 4, 11, outline);
    px(ctx, 7, 29, 2, 10, '#475569');
    px(ctx, 29, 29, 2, 10, '#475569');
    return toNearestTexture(canvas);
  }

  if (kind === 'waist_scarf') {
    // 32x16 cel-shaded waist sash fitting the 26-texel waist on a 3x pixel grid
    const { canvas, ctx } = createPixelCanvas(32, 16);
    const main = primaryColor && primaryColor !== '#12131A' ? primaryColor : '#FFFFFF';
    const shade = main.toLowerCase() === '#ffffff' ? '#CBD5E1' : shadeHex(main, -0.22);
    const deep = main.toLowerCase() === '#ffffff' ? '#94A3B8' : shadeHex(main, -0.38);
    const hi = main.toLowerCase() === '#ffffff' ? '#FFFFFF' : shadeHex(main, 0.24);
    const trim = '#FACC15';

    for (let x = 2; x <= 29; x++) {
      const dip = Math.round(Math.sin(((x - 2) / 27) * Math.PI) * 2);
      px(ctx, x, 1 + dip, 1, 6, outline);
      px(ctx, x, 2 + dip, 1, 4, main);
      px(ctx, x, 2 + dip, 1, 1, hi);
      px(ctx, x, 5 + dip, 1, 1, shade);
      if (x % 3 === 0) {
        px(ctx, x, 6 + dip, 1, 2, trim);
      }
    }

    drawOutlinedBox(ctx, 21, 2, 6, 6, hi, outline, main);
    px(ctx, 23, 4, 2, 2, shade);

    for (let y = 7; y <= 14; y++) {
      const t = (y - 7) / 7;
      const lx = Math.round(21 - t * 2);
      const rx = Math.round(25 + t * 3);
      px(ctx, lx - 1, y, 4, 1, outline);
      px(ctx, lx, y, 2, 1, y > 11 ? shade : main);
      px(ctx, rx - 1, y, 4, 1, outline);
      px(ctx, rx, y, 2, 1, y > 11 ? deep : shade);
    }
    px(ctx, 19, 14, 2, 1, trim);
    px(ctx, 28, 14, 2, 1, trim);
    return toNearestTexture(canvas);
  }

  if (kind === 'necklace') {
    const { canvas, ctx } = createPixelCanvas(24, 13);
    const metal = primaryColor && primaryColor !== '#12131A' ? primaryColor : '#FACC15';
    const gem = secondaryColor && secondaryColor !== '#713F12' ? secondaryColor : '#38BDF8';
    for (let x = 3; x <= 20; x++) {
      const nx = (x - 11.5) / 8.5;
      const y = Math.round(7 - nx * nx * 4);
      px(ctx, x, y - 1, 1, 3, outline);
      px(ctx, x, y, 1, 1, x % 2 === 0 ? metal : '#FEF08A');
    }
    drawOutlinedBox(ctx, 10, 6, 4, 5, gem, outline, '#FFFFFF');
    return toNearestTexture(canvas);
  }

  if (kind === 'bracelet') {
    const { canvas, ctx } = createPixelCanvas(13, 7);
    const band = primaryColor && primaryColor !== '#12131A' ? primaryColor : '#FACC15';
    drawOutlinedBox(ctx, 1, 1, 11, 5, band, outline, shadeHex(band, 0.28));
    px(ctx, 5, 2, 3, 3, '#38BDF8');
    return toNearestTexture(canvas);
  }

  if (kind === 'tambourine') {
    const { canvas, ctx } = createPixelCanvas(20, 20);
    const rim = primaryColor || '#B45309';
    for (let y = 2; y <= 17; y++) {
      const ny = (y - 9.5) / 7.5;
      if (ny * ny > 1) continue;
      const r = Math.round(Math.sqrt(1 - ny * ny) * 7.5);
      px(ctx, 10 - r - 1, y, r * 2 + 2, 1, outline);
      px(ctx, 10 - r, y, r * 2, 1, rim);
      const ir = Math.max(0, r - 2);
      if (ir > 0) px(ctx, 10 - ir, y, ir * 2, 1, '#FEF3C7');
    }
    px(ctx, 8, 2, 4, 2, '#FACC15');
    px(ctx, 8, 16, 4, 2, '#FACC15');
    px(ctx, 2, 8, 2, 4, '#FACC15');
    px(ctx, 16, 8, 2, 4, '#FACC15');
    return toNearestTexture(canvas);
  }

  if (kind === 'sword') {
    const { canvas, ctx } = createPixelCanvas(14, 32);
    drawOutlinedBox(ctx, 5, 1, 4, 19, '#E2E8F0', outline, '#FFFFFF');
    px(ctx, 7, 3, 1, 15, '#94A3B8');
    drawOutlinedBox(ctx, 1, 20, 12, 3, primaryColor || '#FACC15', outline, '#FEF08A');
    drawOutlinedBox(ctx, 5, 23, 4, 6, '#78350F', outline);
    drawOutlinedBox(ctx, 4, 28, 6, 3, primaryColor || '#FACC15', outline);
    return toNearestTexture(canvas);
  }

  if (kind === 'flower') {
    const { canvas, ctx } = createPixelCanvas(18, 22);
    const petal = primaryColor && primaryColor !== '#12131A' ? primaryColor : '#F43F5E';
    const petalHi = '#FDA4AF';
    const petalGold = '#FACC15';
    // Kraft paper bouquet wrap & ribbon at bottom (hand grip sits at lower half)
    px(ctx, 5, 13, 8, 7, outline);
    px(ctx, 6, 18, 6, 3, outline);
    px(ctx, 6, 13, 6, 5, '#FDE68A');
    px(ctx, 7, 17, 4, 3, '#D97706');
    px(ctx, 6, 15, 6, 2, '#E11D48');
    // Emerald foliage leaves
    drawOutlinedBox(ctx, 3, 9, 4, 4, '#16A34A', outline, '#4ADE80');
    drawOutlinedBox(ctx, 11, 9, 4, 4, '#16A34A', outline, '#4ADE80');
    // Cluster of rose blooms at top
    drawOutlinedBox(ctx, 2, 4, 6, 6, petal, outline, petalHi);
    drawOutlinedBox(ctx, 10, 4, 6, 6, petal, outline, petalHi);
    drawOutlinedBox(ctx, 6, 2, 6, 6, '#EC4899', outline, '#FBCFE8');
    drawOutlinedBox(ctx, 6, 7, 6, 5, petalGold, outline, '#FEF08A');
    px(ctx, 4, 6, 2, 2, '#FEF08A');
    px(ctx, 12, 6, 2, 2, '#FEF08A');
    px(ctx, 8, 4, 2, 2, '#FEF08A');
    return toNearestTexture(canvas);
  }

  if (kind === 'wine_glass') {
    const { canvas, ctx } = createPixelCanvas(14, 24);
    const liquid = primaryColor && primaryColor !== '#FACC15' ? primaryColor : '#9F1239';
    const liquidHi = shadeHex(liquid, 0.32);
    // Stem & base
    drawOutlinedBox(ctx, 3, 19, 8, 3, '#E2E8F0', outline, '#FFFFFF');
    px(ctx, 6, 12, 2, 7, outline);
    px(ctx, 6, 13, 1, 6, '#E2E8F0');
    // Glass bowl
    px(ctx, 2, 2, 10, 10, outline);
    px(ctx, 3, 3, 8, 8, '#E0F2FE');
    px(ctx, 3, 6, 8, 5, liquid);
    px(ctx, 4, 6, 3, 1, liquidHi);
    px(ctx, 4, 3, 2, 4, '#FFFFFF');
    return toNearestTexture(canvas);
  }

  if (kind === 'glass_cup') {
    const { canvas, ctx } = createPixelCanvas(14, 20);
    const drink = primaryColor && primaryColor !== '#12131A' ? primaryColor : '#38BDF8';
    drawOutlinedBox(ctx, 3, 3, 8, 14, '#E0F2FE', outline, '#FFFFFF');
    px(ctx, 4, 7, 6, 9, drink);
    px(ctx, 5, 7, 2, 2, shadeHex(drink, 0.35));
    px(ctx, 5, 4, 1, 10, '#FFFFFF');
    return toNearestTexture(canvas);
  }

  if (kind === 'bottle') {
    const { canvas, ctx } = createPixelCanvas(12, 24);
    const bottle = primaryColor && primaryColor !== '#FACC15' ? primaryColor : '#15803D';
    const hi = shadeHex(bottle, 0.28);
    drawOutlinedBox(ctx, 4, 1, 4, 3, '#D97706', outline, '#FACC15');
    drawOutlinedBox(ctx, 4, 4, 4, 4, bottle, outline, hi);
    drawOutlinedBox(ctx, 2, 8, 8, 14, bottle, outline, hi);
    px(ctx, 3, 12, 6, 6, secondaryColor || '#FEF3C7');
    px(ctx, 4, 14, 4, 2, '#92400E');
    return toNearestTexture(canvas);
  }

  if (kind === 'bicycle') {
    // True front-facing (از روبرو) pixel bicycle matched to Gurilai's front stance
    const { canvas, ctx } = createPixelCanvas(54, 48);
    const frame = primaryColor && primaryColor !== '#12131A' ? primaryColor : '#EF4444';
    const frameLight = shadeHex(frame, 0.28);
    const frameDark = shadeHex(frame, -0.25);

    // Wide front handlebars + stem + brakes + grips (y=5..13)
    px(ctx, 3, 6, 9, 4, outline);
    px(ctx, 4, 7, 7, 2, '#0F172A');
    px(ctx, 42, 6, 9, 4, outline);
    px(ctx, 43, 7, 7, 2, '#0F172A');
    px(ctx, 11, 7, 32, 3, outline);
    px(ctx, 12, 8, 30, 1, '#E2E8F0');
    px(ctx, 25, 8, 4, 11, outline);
    px(ctx, 26, 9, 2, 9, '#94A3B8');
    // Glowing front headlight on handlebar center
    drawOutlinedBox(ctx, 24, 5, 6, 5, '#FEF08A', outline, '#FFFFFF');
    // Saddle behind top tube
    drawOutlinedBox(ctx, 21, 14, 12, 4, '#1E293B', outline, '#475569');
    // Head tube & fork blades straddling front tire
    drawOutlinedBox(ctx, 24, 17, 6, 8, frame, outline, frameLight);
    px(ctx, 19, 24, 4, 15, outline);
    px(ctx, 31, 24, 4, 15, outline);
    px(ctx, 20, 25, 2, 13, frame);
    px(ctx, 32, 25, 2, 13, frameLight);
    // Front fender
    drawOutlinedBox(ctx, 22, 24, 10, 3, frameDark, outline, frame);
    // Centered tall narrow front-view tire + spokes + hub + floor shadow
    px(ctx, 23, 27, 8, 20, outline);
    px(ctx, 24, 28, 6, 18, '#1E293B');
    px(ctx, 26, 29, 2, 16, '#475569');
    px(ctx, 18, 37, 18, 2, '#94A3B8');
    px(ctx, 24, 36, 6, 4, outline);
    px(ctx, 25, 37, 4, 2, '#CBD5E1');
    // Pedals left & right
    drawOutlinedBox(ctx, 13, 35, 6, 3, '#334155', outline, '#94A3B8');
    drawOutlinedBox(ctx, 35, 39, 6, 3, '#334155', outline, '#94A3B8');
    return toNearestTexture(canvas);
  }

  if (kind === 'motorcycle') {
    // True front-facing (از روبرو) pixel motorcycle with wide cowl, dual mirrors, engine & tall front tire
    const { canvas, ctx } = createPixelCanvas(60, 52);
    const body = primaryColor && primaryColor !== '#12131A' ? primaryColor : '#DC2626';
    const bodyHi = shadeHex(body, 0.28);
    const bodyDark = shadeHex(body, -0.28);

    // Side mirrors + wide front handlebars & handguards
    drawOutlinedBox(ctx, 4, 3, 8, 4, '#334155', outline, '#94A3B8');
    drawOutlinedBox(ctx, 48, 3, 8, 4, '#334155', outline, '#94A3B8');
    px(ctx, 8, 7, 2, 4, outline);
    px(ctx, 50, 7, 2, 4, outline);
    drawOutlinedBox(ctx, 5, 10, 10, 4, '#0F172A', outline, '#475569');
    drawOutlinedBox(ctx, 45, 10, 10, 4, '#0F172A', outline, '#475569');
    px(ctx, 14, 11, 32, 3, outline);
    px(ctx, 15, 12, 30, 1, '#CBD5E1');
    // Windscreen + sculpted front fairing cowl + central round headlight
    drawOutlinedBox(ctx, 21, 6, 18, 8, '#38BDF8', outline, '#E0F2FE');
    drawOutlinedBox(ctx, 16, 13, 28, 13, body, outline, bodyHi);
    drawOutlinedBox(ctx, 24, 16, 12, 9, '#FEF08A', outline, '#FFFFFF');
    px(ctx, 17, 17, 4, 4, '#F97316');
    px(ctx, 39, 17, 4, 4, '#F97316');
    // Suspension forks, side engine cylinder guards & footrest pegs
    px(ctx, 19, 26, 4, 16, outline);
    px(ctx, 37, 26, 4, 16, outline);
    px(ctx, 20, 27, 2, 14, '#CBD5E1');
    px(ctx, 38, 27, 2, 14, '#CBD5E1');
    drawOutlinedBox(ctx, 11, 29, 9, 8, '#475569', outline, '#94A3B8');
    drawOutlinedBox(ctx, 40, 29, 9, 8, '#475569', outline, '#94A3B8');
    px(ctx, 8, 39, 7, 3, outline);
    px(ctx, 45, 39, 7, 3, outline);
    // Front fender & wide centered front motorcycle tire
    drawOutlinedBox(ctx, 22, 26, 16, 4, bodyDark, outline, body);
    px(ctx, 23, 30, 14, 21, outline);
    px(ctx, 24, 31, 12, 19, '#111827');
    px(ctx, 27, 32, 6, 17, '#334155');
    px(ctx, 29, 34, 2, 13, '#475569');
    return toNearestTexture(canvas);
  }

  if (kind === 'truck') {
    const { canvas, ctx } = createPixelCanvas(86, 48);
    const body = primaryColor || '#2563EB';
    const light = shadeHex(body, 0.24);
    const dark = shadeHex(body, -0.28);
    // Wheels
    drawOutlinedBox(ctx, 6, 35, 16, 12, '#111827', outline, '#475569');
    drawOutlinedBox(ctx, 64, 35, 16, 12, '#111827', outline, '#475569');
    px(ctx, 11, 39, 6, 4, '#94A3B8');
    px(ctx, 69, 39, 6, 4, '#94A3B8');
    // Cargo bed & cab frame (open windshield center so Gurilai rides cleanly)
    drawOutlinedBox(ctx, 6, 14, 74, 12, dark, outline, body);
    ctx.fillStyle = 'rgba(147, 197, 253, 0.25)';
    ctx.fillRect(18, 6, 50, 12);
    px(ctx, 14, 5, 4, 15, outline);
    px(ctx, 68, 5, 4, 15, outline);
    px(ctx, 14, 3, 58, 3, outline);
    px(ctx, 16, 4, 54, 1, light);
    // Heavy truck grille & headlights
    drawOutlinedBox(ctx, 3, 21, 80, 16, body, outline, light);
    drawOutlinedBox(ctx, 25, 25, 36, 10, '#0F172A', outline, '#475569');
    for (let gx = 28; gx <= 56; gx += 4) px(ctx, gx, 27, 2, 6, '#CBD5E1');
    drawOutlinedBox(ctx, 7, 25, 12, 6, '#FEF08A', outline, '#FFFFFF');
    drawOutlinedBox(ctx, 67, 25, 12, 6, '#FEF08A', outline, '#FFFFFF');
    return toNearestTexture(canvas);
  }

  if (kind === 'train') {
    const { canvas, ctx } = createPixelCanvas(88, 52);
    const body = primaryColor && primaryColor !== '#12131A' ? primaryColor : '#DC2626';
    const bodyHi = shadeHex(body, 0.24);
    const iron = '#1E293B';
    const ironHi = '#475569';
    const brass = '#FACC15';
    // Railway rails & wooden sleepers at base
    px(ctx, 2, 47, 84, 4, '#451A03');
    px(ctx, 4, 45, 80, 2, '#94A3B8');
    // Engineer cab frame behind/around Gurilai's torso (transparent center window!)
    px(ctx, 16, 4, 56, 3, outline);
    px(ctx, 18, 5, 52, 1, bodyHi);
    px(ctx, 14, 6, 4, 17, outline);
    px(ctx, 70, 6, 4, 17, outline);
    px(ctx, 15, 7, 2, 15, body);
    px(ctx, 71, 7, 2, 15, body);
    // Puffing smoke & iron smokestack on upper left
    drawOutlinedBox(ctx, 20, 7, 7, 4, '#F8FAFC', outline, '#FFFFFF');
    drawOutlinedBox(ctx, 21, 11, 5, 9, iron, outline, ironHi);
    // Cylindrical locomotive boiler & brass bands
    drawOutlinedBox(ctx, 16, 20, 56, 17, iron, outline, ironHi);
    px(ctx, 24, 21, 2, 15, brass);
    px(ctx, 62, 21, 2, 15, brass);
    drawOutlinedBox(ctx, 36, 21, 16, 12, '#0F172A', outline, '#334155');
    // Glowing brass cyclops headlamp
    drawOutlinedBox(ctx, 39, 15, 10, 8, brass, outline, '#FEF08A');
    px(ctx, 42, 17, 4, 4, '#FFFFFF');
    // Red buffer beam & triangular iron cowcatcher grille + flanged steel wheels
    drawOutlinedBox(ctx, 8, 35, 72, 6, body, outline, bodyHi);
    drawOutlinedBox(ctx, 10, 40, 12, 8, '#111827', outline, '#64748B');
    drawOutlinedBox(ctx, 66, 40, 12, 8, '#111827', outline, '#64748B');
    drawOutlinedBox(ctx, 26, 41, 36, 7, ironHi, outline, '#94A3B8');
    for (let cx = 30; cx <= 56; cx += 4) px(ctx, cx, 42, 2, 5, outline);
    return toNearestTexture(canvas);
  }

  if (kind === 'phone') {
    const { canvas, ctx } = createPixelCanvas(12, 20);
    drawOutlinedBox(ctx, 2, 1, 8, 18, primaryColor || '#1E293B', outline, '#475569');
    px(ctx, 3, 3, 6, 13, '#0F172A');
    px(ctx, 4, 4, 4, 10, '#38BDF8');
    px(ctx, 5, 5, 2, 2, '#FFFFFF');
    return toNearestTexture(canvas);
  }

  if (kind === 'camera') {
    const { canvas, ctx } = createPixelCanvas(22, 16);
    drawOutlinedBox(ctx, 7, 2, 8, 3, '#334155', outline);
    drawOutlinedBox(ctx, 2, 4, 18, 11, primaryColor || '#1E293B', outline, '#475569');
    drawOutlinedBox(ctx, 7, 6, 8, 7, '#0F172A', outline, '#38BDF8');
    px(ctx, 9, 8, 2, 2, '#FFFFFF');
    return toNearestTexture(canvas);
  }

  if (kind === 'ambulance') {
    const { canvas, ctx } = createPixelCanvas(86, 48);
    const body = primaryColor && primaryColor !== '#FACC15' && primaryColor !== '#12131A' ? primaryColor : '#F8FAFC';
    const bodyShade = '#CBD5E1';
    const stripe = secondaryColor && secondaryColor !== '#713F12' ? secondaryColor : '#DC2626';
    // Wheels
    drawOutlinedBox(ctx, 6, 35, 16, 12, '#111827', outline, '#475569');
    drawOutlinedBox(ctx, 64, 35, 16, 12, '#111827', outline, '#475569');
    px(ctx, 11, 39, 6, 4, '#94A3B8');
    px(ctx, 69, 39, 6, 4, '#94A3B8');
    // Roof emergency lightbar + open cab windshield so Gurilai rides visibly inside
    drawOutlinedBox(ctx, 20, 1, 14, 4, '#EF4444', outline, '#FCA5A5');
    drawOutlinedBox(ctx, 52, 1, 14, 4, '#3B82F6', outline, '#93C5FD');
    px(ctx, 34, 2, 18, 3, outline);
    px(ctx, 35, 3, 16, 1, '#E2E8F0');
    ctx.fillStyle = 'rgba(147, 197, 253, 0.25)';
    ctx.fillRect(18, 6, 50, 12);
    px(ctx, 14, 5, 4, 15, outline);
    px(ctx, 68, 5, 4, 15, outline);
    // Side mirrors
    drawOutlinedBox(ctx, 1, 14, 10, 6, body, outline, '#FFFFFF');
    drawOutlinedBox(ctx, 75, 14, 10, 6, body, outline, '#FFFFFF');
    // White ambulance body, red medical stripe & cross
    drawOutlinedBox(ctx, 4, 20, 78, 17, body, outline, '#FFFFFF');
    px(ctx, 5, 34, 76, 2, bodyShade);
    px(ctx, 5, 29, 76, 3, stripe);
    // Bold medical cross centered on front hood
    px(ctx, 39, 21, 8, 12, outline);
    px(ctx, 37, 23, 12, 8, outline);
    px(ctx, 40, 22, 6, 10, stripe);
    px(ctx, 38, 24, 10, 6, stripe);
    // Grille & bright headlights
    drawOutlinedBox(ctx, 27, 31, 32, 6, '#0F172A', outline, '#334155');
    for (let gx = 30; gx <= 54; gx += 4) px(ctx, gx, 33, 2, 2, '#94A3B8');
    drawOutlinedBox(ctx, 7, 24, 12, 5, '#FEF08A', outline, '#FFFFFF');
    drawOutlinedBox(ctx, 67, 24, 12, 5, '#FEF08A', outline, '#FFFFFF');
    return toNearestTexture(canvas);
  }

  if (kind === 'airplane' || kind === 'helicopter') {
    const { canvas, ctx } = createPixelCanvas(112, 68);
    const body = primaryColor && primaryColor !== '#FACC15' && primaryColor !== '#12131A' ? primaryColor : '#2563EB';
    const hi = shadeHex(body, 0.28);
    const sh = shadeHex(body, -0.26);
    const accent = secondaryColor && secondaryColor !== '#713F12' ? secondaryColor : '#FACC15';
    if (kind === 'helicopter') {
      px(ctx, 8, 5, 96, 3, outline);
      px(ctx, 10, 6, 92, 1, '#E2E8F0');
      px(ctx, 53, 8, 6, 8, outline);
      px(ctx, 54, 9, 4, 6, '#94A3B8');
      px(ctx, 20, 62, 22, 3, outline);
      px(ctx, 70, 62, 22, 3, outline);
      px(ctx, 34, 52, 4, 10, outline);
      px(ctx, 74, 52, 4, 10, outline);
    } else {
      // Swept wide front-facing wings & landing gear
      drawOutlinedBox(ctx, 2, 28, 36, 8, body, outline, hi);
      drawOutlinedBox(ctx, 74, 28, 36, 8, body, outline, hi);
      px(ctx, 2, 30, 3, 4, '#EF4444');
      px(ctx, 107, 30, 3, 4, '#22C55E');
      px(ctx, 41, 48, 3, 14, outline);
      px(ctx, 68, 48, 3, 14, outline);
      drawOutlinedBox(ctx, 37, 58, 9, 8, '#111827', outline, '#475569');
      drawOutlinedBox(ctx, 66, 58, 9, 8, '#111827', outline, '#475569');
    }
    // Tail fin & cabin canopy frame
    drawOutlinedBox(ctx, 51, 3, 10, 18, body, outline, hi);
    px(ctx, 53, 7, 6, 3, accent);
    px(ctx, 34, 17, 44, 3, outline);
    px(ctx, 35, 18, 42, 1, '#94A3B8');
    // Front nose cowling + spinner + cross propeller
    drawOutlinedBox(ctx, 30, 29, 52, 24, body, outline, hi);
    px(ctx, 32, 46, 48, 5, sh);
    px(ctx, 32, 36, 48, 3, accent);
    drawOutlinedBox(ctx, 45, 34, 22, 14, '#0F172A', outline, '#334155');
    if (kind === 'airplane') {
      px(ctx, 54, 16, 4, 46, outline);
      px(ctx, 55, 17, 2, 44, '#CBD5E1');
      px(ctx, 33, 37, 46, 4, outline);
      px(ctx, 34, 38, 44, 2, '#CBD5E1');
      drawOutlinedBox(ctx, 51, 35, 10, 8, accent, outline, '#FEF08A');
    }
    return toNearestTexture(canvas);
  }

  if (kind === 'boat') {
    const { canvas, ctx } = createPixelCanvas(96, 48);
    const body = primaryColor && primaryColor !== '#FACC15' && primaryColor !== '#12131A' ? primaryColor : '#FFFFFF';
    const stripe = secondaryColor && secondaryColor !== '#713F12' ? secondaryColor : '#2563EB';
    px(ctx, 16, 10, 64, 3, outline);
    px(ctx, 18, 11, 60, 1, '#94A3B8');
    px(ctx, 16, 12, 3, 14, outline);
    px(ctx, 77, 12, 3, 14, outline);
    drawOutlinedBox(ctx, 6, 23, 84, 16, body, outline, '#FFFFFF');
    px(ctx, 8, 29, 80, 4, stripe);
    px(ctx, 4, 38, 88, 6, '#38BDF8');
    px(ctx, 10, 38, 76, 2, '#F8FAFC');
    return toNearestTexture(canvas);
  }

  if (kind === 'rocket') {
    const { canvas, ctx } = createPixelCanvas(68, 72);
    const body = primaryColor && primaryColor !== '#12131A' ? primaryColor : '#F8FAFC';
    const fin = secondaryColor && secondaryColor !== '#713F12' ? secondaryColor : '#DC2626';
    drawOutlinedBox(ctx, 20, 4, 28, 14, fin, outline, shadeHex(fin, 0.25));
    drawOutlinedBox(ctx, 16, 17, 36, 36, body, outline, '#FFFFFF');
    drawOutlinedBox(ctx, 26, 23, 16, 14, '#7DD3FC', outline, '#E0F2FE');
    drawOutlinedBox(ctx, 6, 36, 12, 18, fin, outline);
    drawOutlinedBox(ctx, 50, 36, 12, 18, fin, outline);
    drawOutlinedBox(ctx, 24, 53, 20, 6, '#64748B', outline);
    px(ctx, 27, 59, 14, 9, '#F97316');
    px(ctx, 30, 59, 8, 5, '#FEF08A');
    return toNearestTexture(canvas);
  }

  if (kind === 'desk' || kind === 'table') {
    const { canvas, ctx } = createPixelCanvas(102, 38);
    const wood = primaryColor && primaryColor !== '#FACC15' && primaryColor !== '#12131A' ? primaryColor : '#92400E';
    const woodHi = shadeHex(wood, 0.24);
    const woodSh = shadeHex(wood, -0.32);
    drawOutlinedBox(ctx, 2, 2, 98, 7, wood, outline, woodHi);
    px(ctx, 3, 7, 96, 2, woodSh);
    if (kind === 'table') {
      drawOutlinedBox(ctx, 8, 9, 8, 27, woodSh, outline, wood);
      drawOutlinedBox(ctx, 86, 9, 8, 27, woodSh, outline, wood);
    } else {
      drawOutlinedBox(ctx, 28, 9, 46, 12, woodSh, outline);
      drawOutlinedBox(ctx, 5, 9, 23, 27, wood, outline, woodHi);
      drawOutlinedBox(ctx, 74, 9, 23, 27, wood, outline, woodHi);
      for (const dy of [12, 20, 28]) {
        px(ctx, 7, dy, 19, 6, woodSh);
        px(ctx, 13, dy + 2, 7, 2, '#CBD5E1');
        px(ctx, 76, dy, 19, 6, woodSh);
        px(ctx, 82, dy + 2, 7, 2, '#CBD5E1');
      }
    }
    return toNearestTexture(canvas);
  }

  if (kind === 'monitor') {
    const { canvas, ctx } = createPixelCanvas(56, 40);
    drawOutlinedBox(ctx, 3, 2, 50, 26, '#1E293B', outline, '#475569');
    px(ctx, 6, 5, 44, 20, '#0F172A');
    px(ctx, 8, 7, 16, 3, '#38BDF8');
    px(ctx, 8, 12, 24, 2, '#4ADE80');
    px(ctx, 8, 16, 18, 2, '#FACC15');
    px(ctx, 35, 9, 12, 12, '#0EA5E9');
    drawOutlinedBox(ctx, 24, 28, 8, 7, '#94A3B8', outline);
    drawOutlinedBox(ctx, 16, 34, 24, 4, '#64748B', outline, '#94A3B8');
    return toNearestTexture(canvas);
  }

  if (kind === 'sofa' || kind === 'throne') {
    const w = kind === 'sofa' ? 96 : 64;
    const h = kind === 'throne' ? 76 : 64;
    const { canvas, ctx } = createPixelCanvas(w, h);
    const fill = kind === 'throne' ? '#FACC15' : primaryColor && primaryColor !== '#FACC15' ? primaryColor : '#2563EB';
    const hi = shadeHex(fill, 0.24);
    const sh = shadeHex(fill, -0.28);
    drawOutlinedBox(ctx, 10, 4, w - 20, h - 28, fill, outline, hi);
    if (kind === 'throne') {
      drawOutlinedBox(ctx, 15, 10, w - 30, h - 38, '#DC2626', outline, '#EF4444');
    }
    drawOutlinedBox(ctx, 4, h - 26, w - 8, 13, fill, outline, hi);
    drawOutlinedBox(ctx, 2, h - 34, 11, 16, fill, outline, hi);
    drawOutlinedBox(ctx, w - 13, h - 34, 11, 16, fill, outline, hi);
    px(ctx, 9, h - 13, 7, 11, sh);
    px(ctx, w - 16, h - 13, 7, 11, sh);
    return toNearestTexture(canvas);
  }

  if (kind === 'piano') {
    const { canvas, ctx } = createPixelCanvas(92, 54);
    drawOutlinedBox(ctx, 24, 2, 44, 10, '#111827', outline);
    px(ctx, 32, 3, 28, 7, '#F8FAFC');
    drawOutlinedBox(ctx, 5, 12, 82, 14, '#111827', outline, '#334155');
    px(ctx, 8, 16, 76, 8, '#FFFFFF');
    for (let kx = 12; kx <= 76; kx += 6) {
      px(ctx, kx, 16, 3, 5, '#0F172A');
    }
    drawOutlinedBox(ctx, 8, 26, 10, 26, '#111827', outline);
    drawOutlinedBox(ctx, 74, 26, 10, 26, '#111827', outline);
    px(ctx, 18, 26, 56, 22, '#090D16');
    px(ctx, 40, 47, 12, 4, '#FACC15');
    return toNearestTexture(canvas);
  }

  if (kind === 'umbrella') {
    const { canvas, ctx } = createPixelCanvas(26, 26);
    const canopy = primaryColor || '#EF4444';
    const hi = shadeHex(canopy, 0.25);
    for (let y = 2; y <= 11; y++) {
      const span = Math.round(((y - 1) / 10) * 11);
      px(ctx, 13 - span - 1, y, span * 2 + 2, 1, outline);
      px(ctx, 13 - span, y, span * 2, 1, y < 6 ? hi : canopy);
    }
    px(ctx, 12, 12, 2, 11, outline);
    px(ctx, 12, 12, 1, 10, '#78350F');
    px(ctx, 10, 22, 4, 3, outline);
    return toNearestTexture(canvas);
  }

  // Cel-shaded pixel treasure/prop crate fallback (never an ambiguous white box or circle)
  const { canvas, ctx } = createPixelCanvas(18, 18);
  const fill = primaryColor && primaryColor.toLowerCase() !== '#ffffff' ? primaryColor : '#B45309';
  const hi = shadeHex(fill, 0.28);
  const sh = shadeHex(fill, -0.24);
  const trim = secondaryColor || '#FACC15';
  drawOutlinedBox(ctx, 2, 2, 14, 14, fill, outline, hi);
  px(ctx, 3, 13, 12, 2, sh);
  px(ctx, 8, 3, 2, 12, trim);
  px(ctx, 3, 8, 12, 2, trim);
  px(ctx, 6, 6, 6, 6, outline);
  px(ctx, 7, 7, 4, 4, '#FDE047');
  return toNearestTexture(canvas);
}

