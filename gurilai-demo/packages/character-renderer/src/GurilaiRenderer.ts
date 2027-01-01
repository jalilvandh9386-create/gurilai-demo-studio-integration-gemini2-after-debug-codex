import type { AnimationController } from '@gurilai/character-animation';
import type { GorillaCore } from '@gurilai/character-core';
import type {
  AccessorySpec,
  ArticulatedAssetPart,
  ArticulatedAssetSpec,
  BoneId,
  BoneTransformState,
  CharacterState,
  FacialParameters,
  IKTarget,
  PropObjectSpec,
  VFXManifest,
} from '@gurilai/shared-types';
import { BONE_IDS } from '@gurilai/shared-types';
import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { VFXEngine } from './VFXEngine';
import {
  createDeformableWingMesh,
  updateDeformableWingMesh,
  type DeformableWingMeshHandle,
} from './DeformableMesh';
import {
  buildArticulatedPartTexture,
  buildArticulatedWingTexture,
  buildCelShadedGorillaRigTextures,
  buildGeneratedOutfitProjectedTexture,
  buildGeneratedSkirtProjectedTexture,
  buildGorillaIdentityTextures,
  buildOutfitLayerTexture,
  buildPelvisBridgeOutfitTexture,
  buildPixelEyeOverlayTexture,
  buildPixelMouthTexture,
  buildPixelTearsTexture,
  buildProceduralPropTexture,
  buildShoulderCapOutfitTexture,
  buildSilhouetteFittedAIOutfitTexture,
  buildSilhouetteFittedOutfitLayerTexture,
  computeArticulatedPartPixelBounds,
  computeHeroObjectScaleMultiplier,
  type CelShadedGorillaRigTextures,
  type CelShadedPartTexture,
  type GorillaPartTextures,
} from './PixelArtBuilder';
import { SceneLayerRenderer } from './SceneLayerRenderer';

const PIXEL_SCALE = 3;

interface HipSyncEntry {
  baseRot: number;
  pelvisYOffset: number;
  userOffsetX: number;
  userOffsetY: number;
  isSeatedSkirtAdapt?: boolean;
}

export interface RendererInteractionCallbacks {
  onAssetMoved?: (kind: 'object' | 'accessory', id: string, offsetX: number, offsetY: number) => void;
}

interface ActiveDragState {
  kind: 'object' | 'accessory';
  id: string;
  startGlobalX: number;
  startGlobalY: number;
  startOffsetX: number;
  startOffsetY: number;
  parentRotation: number;
}

interface DynamicProjectile {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  coreColor: string;
  radius: number;
  kind:
    | 'bullet'
    | 'magic_orb'
    | 'casing'
    | 'spark'
    | 'smoke'
    | 'flame'
    | 'music_note'
    | 'sound_wave'
    | 'heart'
    | 'confetti'
    | 'rain'
    | 'snow';
  gravity: number;
  rot: number;
  vRot: number;
  bounceFloor?: boolean;
}

interface ThrowFlightState {
  stepKey: string;
  launched: boolean;
  settled: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  bounces: number;
  trail: Array<{ x: number; y: number }>;
}

export class GurilaiRenderer {
  private core: GorillaCore;
  private animationController: AnimationController;
  private callbacks: RendererInteractionCallbacks;
  private app: Application | null = null;
  private mountEl: HTMLElement | null = null;

  private stageRoot = new Container();
  private sceneRenderer = new SceneLayerRenderer();
  private characterContainer = new Container();
  private shadowGraphics = new Graphics();
  private vehicleBackrestGraphics = new Graphics();
  private behindAssetsContainer = new Container();
  private betweenLegsContainer = new Container();
  private frontAssetsContainer = new Container();

  private boneContainers = {} as Record<BoneId, Container>;
  private outfitContainers = new Map<string, Container>();
  private outfitRigMeta = new Map<
    string,
    { slot: string; boneId: BoneId; isHipSynced?: boolean; isHelperCap?: boolean }
  >();
  private accessorySprites = new Map<string, { container: Container; sprite: Sprite; key: string }>();
  private objectSprites = new Map<string, { container: Container; sprite: Sprite; key: string }>();
  private articulatedAssets = new Map<
    string,
    {
      specKey: string;
      parts: Map<string, { part: ArticulatedAssetPart; container: Container; sprite: Sprite }>;
    }
  >();
  private hipSyncedContainers = new Map<Container, HipSyncEntry>();

  // Pixel-art dynamic face sprites & texture caches
  private mouthSprite: Sprite | null = null;
  private leftIris: Sprite | null = null;
  private rightIris: Sprite | null = null;
  private leftEyeSprite: Sprite | null = null;
  private rightEyeSprite: Sprite | null = null;
  private leftEyeOverlaySprite: Sprite | null = null;
  private rightEyeOverlaySprite: Sprite | null = null;
  private leftTearSprite: Sprite | null = null;
  private rightTearSprite: Sprite | null = null;
  private leftHandSprite: Sprite | null = null;
  private rightHandSprite: Sprite | null = null;
  private leftHandBaseScale = PIXEL_SCALE;
  private rightHandBaseScale = PIXEL_SCALE;

  private faceTextureCache = new Map<string, Texture>();
  private tearTextureCache = new Map<string, Texture>();

  private segmentedTextures: CelShadedGorillaRigTextures | null = null;
  private fallbackTextures: GorillaPartTextures | null = null;
  private externalTextureCache = new Map<string, Texture>();
  private garmentCanvasCache = new Map<
    string,
    { status: 'loading' | 'ready' | 'error'; canvas?: HTMLCanvasElement }
  >();
  private wingMeshes: {
    left?: DeformableWingMeshHandle;
    right?: DeformableWingMeshHandle;
    key: string;
  } = { key: '' };

  private dragState: ActiveDragState | null = null;

  private effectGraphics = new Graphics();
  private vfxEngine = new VFXEngine(3, 0);
  private lastFrameDtSec = 0.016;
  private lastReplayEpoch = -1;
  private projectiles: DynamicProjectile[] = [];
  private firedShotKeys = new Set<string>();
  private throwFlights = new Map<string, ThrowFlightState>();
  private muzzleFlashLife = 0;
  private muzzleFlashPos = { x: 0, y: 0, angle: 0, isMagic: false };

  public spawnVFX(manifest: VFXManifest, loop = false): void {
    const transforms = this.animationController.getBoneTransforms();
    const anchor = manifest.anchorSocket;
    let worldPos = { x: 0, y: -155 };
    if (anchor === 'mouth_target' || anchor === 'eyes_bridge' || anchor === 'head_top') {
      const h = transforms.head;
      worldPos = { x: (h?.worldX ?? 0) + (anchor === 'mouth_target' ? 10 : 0), y: (h?.worldY ?? -185) - (anchor === 'head_top' ? 50 : 20) };
    } else if (anchor === 'right_hand_grip' || anchor === 'right_wrist') {
      const rh = transforms.right_hand;
      worldPos = { x: rh?.worldX ?? 42, y: rh?.worldY ?? -140 };
    } else if (anchor === 'left_hand_grip' || anchor === 'left_wrist') {
      const lh = transforms.left_hand;
      worldPos = { x: lh?.worldX ?? -42, y: lh?.worldY ?? -140 };
    } else if (anchor === 'ground_front') {
      worldPos = { x: 0, y: -12 };
    } else {
      const c = transforms.chest;
      worldPos = { x: c?.worldX ?? 0, y: c?.worldY ?? -145 };
    }
    this.vfxEngine.spawn(manifest, worldPos, 0, loop);
  }

  public clearVFX(): void {
    this.vfxEngine.clear();
  }

  public captureSnapshotDataUrl(maxDim = 320): string | null {
    if (!this.app || this.disposed) return null;
    try {
      this.app.renderer.render(this.app.stage);
      const src = this.app.renderer.extract.canvas(this.app.stage) as HTMLCanvasElement;
      if (!src || !src.width || !src.height) return null;
      const scale = Math.min(1, maxDim / Math.max(src.width, src.height));
      const outW = Math.max(1, Math.round(src.width * scale));
      const outH = Math.max(1, Math.round(src.height * scale));
      const out = document.createElement('canvas');
      out.width = outW;
      out.height = outH;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#0B111E';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(src, 0, 0, outW, outH);
      return out.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  public captureTransparentCanvas(): HTMLCanvasElement | null {
    if (!this.app || this.disposed) return null;
    try {
      this.elapsedSec = 0;
      this.animationController.update(0);
      this.renderFrame();
      this.app.renderer.render(this.app.stage);
      const src = this.app.renderer.extract.canvas({
        target: this.app.stage,
        frame: this.app.screen,
        resolution: 1,
      }) as HTMLCanvasElement;
      if (!src || !src.width || !src.height) return null;
      return src;
    } catch {
      return null;
    }
  }

  private debugGraphics = new Graphics();
  private showDebugBones = false;
  private showScene = true;
  private zoom = 1;
  private panX = 0;
  private panY = 0;
  private elapsedSec = 0;
  private disposed = false;
  private visibilityHandler: (() => void) | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    core: GorillaCore,
    animationController: AnimationController,
    callbacks: RendererInteractionCallbacks = {}
  ) {
    this.core = core;
    this.animationController = animationController;
    this.callbacks = callbacks;
  }

  public async mount(containerEl: HTMLElement): Promise<void> {
    this.mountEl = containerEl;
    this.disposed = false;

    const app = new Application();
    await app.init({
      resizeTo: containerEl,
      backgroundAlpha: 0,
      antialias: false,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    if (this.disposed) {
      app.destroy({ removeView: true, releaseGlobalResources: false }, { children: true });
      return;
    }

    this.app = app;
    containerEl.innerHTML = '';
    app.canvas.style.display = 'block';
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';
    containerEl.appendChild(app.canvas);

    // Enable stage-level pointer tracking for smooth object/accessory dragging
    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    app.stage.on('pointermove', this.handleStagePointerMove);
    app.stage.on('pointerup', this.handleStagePointerUp);
    app.stage.on('pointerupoutside', this.handleStagePointerUp);

    const identity = this.core.getState().identity;
    this.segmentedTextures = buildCelShadedGorillaRigTextures(identity);

    if (this.disposed) {
      if (this.app === app) {
        this.app = null;
      }
      app.destroy({ removeView: true, releaseGlobalResources: false }, { children: true });
      return;
    }

    this.buildSceneGraph();
    this.syncStageLayout();

    this.visibilityHandler = () => {
      if (!this.app) return;
      if (document.hidden) {
        this.app.ticker.stop();
      } else {
        this.app.ticker.start();
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.syncStageLayout());
      this.resizeObserver.observe(containerEl);
    }

    app.ticker.add((ticker) => {
      if (this.disposed) return;
      const dtSec = Math.min(0.05, Math.max(0.001, ticker.deltaMS / 1000));
      this.lastFrameDtSec = dtSec;
      this.elapsedSec += dtSec;
      this.animationController.update(dtSec);
      this.renderFrame();
    });
  }

  private handleStagePointerMove = (e: { global: { x: number; y: number } }): void => {
    if (!this.dragState || !this.app) return;
    const scale = Math.max(0.25, this.stageRoot.scale.x || 1);
    const rawDx = (e.global.x - this.dragState.startGlobalX) / scale;
    const rawDy = (e.global.y - this.dragState.startGlobalY) / scale;

    const cos = Math.cos(-this.dragState.parentRotation);
    const sin = Math.sin(-this.dragState.parentRotation);
    const localDx = rawDx * cos - rawDy * sin;
    const localDy = rawDx * sin + rawDy * cos;

    const nextX = Math.round(this.dragState.startOffsetX + localDx);
    const nextY = Math.round(this.dragState.startOffsetY + localDy);

    if (this.dragState.kind === 'object') {
      this.core.updateObject(this.dragState.id, { offsetX: nextX, offsetY: nextY });
    } else {
      this.core.updateAccessory(this.dragState.id, { offsetX: nextX, offsetY: nextY });
    }
    this.callbacks.onAssetMoved?.(this.dragState.kind, this.dragState.id, nextX, nextY);
  };

  private handleStagePointerUp = (): void => {
    if (!this.dragState) return;
    const entry =
      this.dragState.kind === 'object'
        ? this.objectSprites.get(this.dragState.id)
        : this.accessorySprites.get(this.dragState.id);
    if (entry) {
      entry.container.cursor = 'grab';
    }
    this.dragState = null;
  };

  private buildSceneGraph(): void {
    if (!this.app) return;

    this.stageRoot.removeChildren();
    this.app.stage.addChild(this.stageRoot);

    this.stageRoot.addChild(this.sceneRenderer.backgroundContainer);
    this.stageRoot.addChild(this.characterContainer);
    this.stageRoot.addChild(this.sceneRenderer.foregroundContainer);
    this.stageRoot.addChild(this.debugGraphics);

    this.shadowGraphics.clear();
    this.shadowGraphics.ellipse(0, 2, 76, 13).fill({ color: '#0B0F17', alpha: 0.22 });
    this.characterContainer.addChild(this.shadowGraphics);

    this.vehicleBackrestGraphics.clear();
    this.vehicleBackrestGraphics.visible = false;
    this.characterContainer.addChild(this.vehicleBackrestGraphics);

    this.behindAssetsContainer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.behindAssetsContainer.sortableChildren = true;
    this.characterContainer.addChild(this.behindAssetsContainer);

    const defs = this.animationController.rig.getDefinitions();
    const order = this.animationController.rig.getOrderedBoneIds();

    for (const id of order) {
      const c = new Container();
      c.label = id;
      this.boneContainers[id] = c;
    }

    for (const id of order) {
      const def = defs[id];
      const c = this.boneContainers[id];
      if (!def.parent) {
        this.characterContainer.addChild(c);
      } else {
        this.boneContainers[def.parent].addChild(c);
      }
    }

    this.betweenLegsContainer.removeChildren().forEach((c) => c.destroy({ children: true }));
    if (this.boneContainers.pelvis && this.boneContainers.waist) {
      this.boneContainers.pelvis.addChild(this.betweenLegsContainer);
      // Enforce Z-order on pelvis: legs (left_hip, right_hip) -> betweenLegsContainer -> waist/spine/torso/arms
      this.boneContainers.pelvis.setChildIndex(
        this.waistOrSpine(this.boneContainers),
        this.boneContainers.pelvis.children.length - 1
      );
    }

    this.frontAssetsContainer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.frontAssetsContainer.sortableChildren = true;
    this.characterContainer.addChild(this.frontAssetsContainer);

    this.effectGraphics.clear();
    this.characterContainer.addChild(this.effectGraphics);
    this.characterContainer.addChild(this.vfxEngine.getDisplayObject());

    if (this.segmentedTextures) {
      const s = this.segmentedTextures;
      const addSeg = (bone: BoneId, part: CelShadedPartTexture, atBottom = false): Sprite => {
        const sp = new Sprite(part.texture);
        sp.anchor.set(part.anchorX, part.anchorY);
        sp.scale.set(part.scale);
        if (atBottom) {
          this.boneContainers[bone].addChildAt(sp, 0);
        } else {
          this.boneContainers[bone].addChild(sp);
        }
        return sp;
      };

      addSeg('pelvis', s.pelvisBridge, true);
      addSeg('left_hip', s.hipCap, true);
      addSeg('right_hip', s.hipCap, true);
      addSeg('left_thigh', s.leftThigh, true);
      addSeg('left_lower_leg', s.leftLowerLeg, true);
      addSeg('left_foot', s.leftFoot, true);
      addSeg('left_toe', s.toePad, true);

      addSeg('right_thigh', s.rightThigh, true);
      addSeg('right_lower_leg', s.rightLowerLeg, true);
      addSeg('right_foot', s.rightFoot, true);
      addSeg('right_toe', s.toePad, true);

      addSeg('chest', s.torso, true);
      addSeg('left_shoulder', s.shoulderCap, true);
      addSeg('right_shoulder', s.shoulderCap, true);

      // Keep articulated wing bone containers strictly behind torso, arms, and outfits
      if (this.boneContainers.chest && this.boneContainers.left_wing && this.boneContainers.right_wing) {
        this.boneContainers.chest.setChildIndex(this.boneContainers.left_wing, 0);
        this.boneContainers.chest.setChildIndex(this.boneContainers.right_wing, 1);
      }

      addSeg('left_upper_arm', s.leftUpperArm, true);
      addSeg('left_forearm', s.leftForearm, true);
      this.leftHandSprite = addSeg('left_hand', s.leftPalm, true);
      this.leftHandBaseScale = s.leftPalm.scale;
      addSeg('left_thumb', s.fingerThumb, true);
      addSeg('left_index', s.fingerIndex, true);
      addSeg('left_middle', s.fingerMiddle, true);
      addSeg('left_ring', s.fingerRing, true);
      addSeg('left_pinky', s.fingerPinky, true);

      addSeg('right_upper_arm', s.rightUpperArm, true);
      addSeg('right_forearm', s.rightForearm, true);
      this.rightHandSprite = addSeg('right_hand', s.rightPalm, true);
      this.rightHandBaseScale = s.rightPalm.scale;
      addSeg('right_thumb', s.fingerThumb, true);
      addSeg('right_index', s.fingerIndex, true);
      addSeg('right_middle', s.fingerMiddle, true);
      addSeg('right_ring', s.fingerRing, true);
      addSeg('right_pinky', s.fingerPinky, true);

      addSeg('head', s.headBase, true);

      // Draw the eye white first, then the iris, then the eyelid bone.
      this.leftIris = addSeg('left_eye', s.leftIris, true);
      this.rightIris = addSeg('right_eye', s.rightIris, true);
      this.leftEyeSprite = addSeg('left_eye', s.leftEye, true);
      this.rightEyeSprite = addSeg('right_eye', s.rightEye, true);

      this.leftEyeOverlaySprite = new Sprite(Texture.EMPTY);
      this.leftEyeOverlaySprite.anchor.set(0.5, 0.5);
      this.leftEyeOverlaySprite.scale.set(PIXEL_SCALE);
      this.leftEyeOverlaySprite.visible = false;
      this.boneContainers.left_eyelid.addChild(this.leftEyeOverlaySprite);

      this.rightEyeOverlaySprite = new Sprite(Texture.EMPTY);
      this.rightEyeOverlaySprite.anchor.set(0.5, 0.5);
      this.rightEyeOverlaySprite.scale.set(PIXEL_SCALE);
      this.rightEyeOverlaySprite.visible = false;
      this.boneContainers.right_eyelid.addChild(this.rightEyeOverlaySprite);

      this.leftTearSprite = new Sprite(Texture.EMPTY);
      this.leftTearSprite.anchor.set(0.5, 0);
      this.leftTearSprite.scale.set(PIXEL_SCALE);
      this.leftTearSprite.y = 9;
      this.leftTearSprite.visible = false;
      this.boneContainers.left_eyelid.addChild(this.leftTearSprite);

      this.rightTearSprite = new Sprite(Texture.EMPTY);
      this.rightTearSprite.anchor.set(0.5, 0);
      this.rightTearSprite.scale.set(PIXEL_SCALE);
      this.rightTearSprite.y = 9;
      this.rightTearSprite.visible = false;
      this.boneContainers.right_eyelid.addChild(this.rightTearSprite);

      addSeg('left_eyebrow', s.leftEyebrow, true);
      addSeg('right_eyebrow', s.rightEyebrow, true);

      this.mouthSprite = addSeg('mouth', s.mouthSmile, true);
    } else if (this.fallbackTextures) {
      const t = this.fallbackTextures;
      const addPart = (bone: BoneId, tex: Texture, ax: number, ay: number, ox = 0, oy = 0): Sprite => {
        const sp = new Sprite(tex);
        sp.anchor.set(ax, ay);
        sp.scale.set(PIXEL_SCALE);
        sp.x = ox;
        sp.y = oy;
        this.boneContainers[bone].addChild(sp);
        return sp;
      };
      addPart('left_thigh', t.thigh, 0.5, 0.08);
      addPart('left_lower_leg', t.lowerLeg, 0.5, 0.05);
      addPart('left_foot', t.foot, 0.5, 0.2);
      addPart('right_thigh', t.thigh, 0.5, 0.08);
      addPart('right_lower_leg', t.lowerLeg, 0.5, 0.05);
      addPart('right_foot', t.foot, 0.5, 0.2);
      addPart('chest', t.torso, 0.5, 0.52, 0, -4);
      addPart('left_upper_arm', t.upperArmLeft, 0.5, 0.12);
      addPart('left_forearm', t.forearmLeft, 0.5, 0.08);
      this.leftHandSprite = addPart('left_hand', t.handOpen, 0.5, 0.25);
      this.leftHandBaseScale = PIXEL_SCALE;
      addPart('right_upper_arm', t.upperArmRight, 0.5, 0.12);
      addPart('right_forearm', t.forearmRight, 0.5, 0.08);
      this.rightHandSprite = addPart('right_hand', t.handOpen, 0.5, 0.25);
      this.rightHandBaseScale = PIXEL_SCALE;
      addPart('head', t.headBase, 0.5, 0.88, 0, 8);

      this.mouthSprite = new Sprite(Texture.EMPTY);
      this.mouthSprite.anchor.set(0.5, 0.42);
      this.mouthSprite.scale.set(PIXEL_SCALE);
      this.mouthSprite.y = 0;
      this.boneContainers.mouth.addChild(this.mouthSprite);
    }
  }

  public setZoom(zoom: number): void {
    this.zoom = Math.max(0.5, Math.min(2.4, zoom));
    this.syncStageLayout();
  }

  public getZoom(): number {
    return this.zoom;
  }

  public setPan(x: number, y: number): void {
    this.panX = x;
    this.panY = y;
    this.syncStageLayout();
  }

  public resetView(): void {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.syncStageLayout();
  }

  public setDebugBones(enabled: boolean): void {
    this.showDebugBones = enabled;
    if (!enabled) {
      this.debugGraphics.clear();
    }
  }

  public setShowScene(enabled: boolean): void {
    this.showScene = enabled;
    this.sceneRenderer.backgroundContainer.visible = enabled;
    this.sceneRenderer.foregroundContainer.visible = enabled;
    this.shadowGraphics.visible = enabled;
    this.syncStageLayout();
  }

  private syncStageLayout(): void {
    if (!this.app) return;
    const w = this.app.screen.width;
    const h = this.app.screen.height;
    if (w <= 0 || h <= 0) return;
    this.app.stage.hitArea = this.app.screen;

    if (!this.showScene) {
      // Transparent standalone character framing (Chat, Agent Room, Admin cards, modals)
      const fitScale = Math.min(w / 280, h / 360);
      const scale = Math.max(0.14, Math.min(1.42, fitScale)) * this.zoom;
      this.stageRoot.x = w / 2 + this.panX;
      this.stageRoot.y = h * 0.92 + this.panY;
      this.stageRoot.scale.set(scale);
      this.characterContainer.y = 0;
      return;
    }

    const baseFit = Math.min(w / 580, h / 455);
    const scale = Math.max(0.6, Math.min(1.42, baseFit)) * this.zoom;

    this.stageRoot.x = w / 2 + this.panX;
    this.stageRoot.y = h * 0.56 + this.panY;
    this.stageRoot.scale.set(scale);

    // Keep character feet grounded nicely at y = +148 in stage space
    this.characterContainer.y = 148;
  }

  private waistOrSpine(containers: Record<BoneId, Container>): Container {
    return containers.waist ?? containers.spine;
  }

  public getInteractiveZoneAtClientPoint(
    clientX: number,
    clientY: number
  ): 'face' | 'left_arm' | 'right_arm' | 'body' | null {
    if (!this.app || this.disposed) return null;
    const canvas = this.app.canvas;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const px = clientX - rect.left;
    const py = clientY - rect.top;

    const hitsBones = (boneIds: BoneId[], pad: number): boolean => {
      for (const id of boneIds) {
        const c = this.boneContainers[id];
        if (!c) continue;
        try {
          const b = c.getBounds();
          if (
            px >= b.minX - pad &&
            px <= b.maxX + pad &&
            py >= b.minY - pad &&
            py <= b.maxY + pad
          ) {
            return true;
          }
        } catch {
          // Ignore if bounds unavailable before first frame
        }
      }
      return false;
    };

    if (hitsBones(['head', 'left_eye', 'right_eye', 'mouth', 'jaw'], 14)) {
      return 'face';
    }
    if (hitsBones(['left_hand', 'left_wrist', 'left_forearm', 'left_upper_arm'], 18)) {
      return 'left_arm';
    }
    if (hitsBones(['right_hand', 'right_wrist', 'right_forearm', 'right_upper_arm'], 18)) {
      return 'right_arm';
    }
    if (hitsBones(['chest', 'waist', 'pelvis', 'left_thigh', 'right_thigh'], 12)) {
      return 'body';
    }
    return null;
  }

  private renderFrame(): void {
    if (!this.app) return;
    const state = this.core.getState();

    const currentEpoch = this.animationController.getReplayEpoch();
    if (currentEpoch !== this.lastReplayEpoch) {
      this.lastReplayEpoch = currentEpoch;
      this.projectiles = [];
      this.firedShotKeys.clear();
      this.throwFlights.clear();
      this.muzzleFlashLife = 0;
      this.effectGraphics.clear();
    }

    if (this.showScene) {
      this.sceneRenderer.backgroundContainer.visible = true;
      this.sceneRenderer.foregroundContainer.visible = true;
      this.sceneRenderer.renderScene(
        state.scene,
        this.app.screen.width / Math.max(0.5, this.stageRoot.scale.x),
        this.app.screen.height / Math.max(0.5, this.stageRoot.scale.y),
        this.elapsedSec
      );
    } else {
      this.sceneRenderer.backgroundContainer.visible = false;
      this.sceneRenderer.foregroundContainer.visible = false;
    }

    const preTransforms = this.animationController.getBoneTransforms();
    this.updateThrowPhysics(this.lastFrameDtSec, state, preTransforms);
    const articulatedPoses = this.computeAllArticulatedPoses(state, preTransforms);

    // Couple active articulated asset rigs (handlebars, pedals, flight yokes) directly to Gurilai's IK chains
    const coupledTargets: IKTarget[] = [];
    let pelvisSeatOffset: { x: number; y: number } | undefined;
    let foreshortenSeatedLegs = false;
    let leftGripPose: 'grip' | undefined;
    let rightGripPose: 'grip' | undefined;

    for (const pose of articulatedPoses.values()) {
      if (pose.spec.seatOffset && !pelvisSeatOffset) {
        pelvisSeatOffset = {
          x: pose.spec.seatOffset.x * pose.coordScale,
          y: pose.spec.seatOffset.y * pose.coordScale,
        };
        foreshortenSeatedLegs = true;
      }
      if (pose.spec.anchorMode === 'ground' || pose.spec.anchorMode === 'seat') {
        for (const ik of pose.ikTargets) {
          coupledTargets.push(ik);
          if (ik.chain === 'left_arm') leftGripPose = 'grip';
          if (ik.chain === 'right_arm') rightGripPose = 'grip';
        }
      }
    }
    if (coupledTargets.length > 0 || pelvisSeatOffset) {
      this.animationController.applyCoupledAssetIK(coupledTargets, {
        pelvisOffset: pelvisSeatOffset,
        foreshortenSeatedLegs,
        leftHandPose: leftGripPose,
        rightHandPose: rightGripPose,
      });
    }

    const transforms = this.animationController.getBoneTransforms();
    for (const id of BONE_IDS) {
      const c = this.boneContainers[id];
      const t = transforms[id];
      if (!c || !t) continue;
      c.x = t.localX;
      c.y = t.localY;
      c.rotation = t.localRotation;
      c.scale.set(t.scaleX, t.scaleY);
    }

    const rootLift = Math.max(0, -transforms.root.worldY);
    const shadowScale = Math.max(0.45, 1 - rootLift / 180);
    this.shadowGraphics.scale.set(shadowScale, shadowScale);
    this.shadowGraphics.alpha = Math.max(0.15, 0.85 - rootLift / 160);

    const playback = this.animationController.getPlaybackStatus();
    const facial =
      playback.isPlaying && !playback.isPaused
        ? this.animationController.getFacialParameters()
        : this.core.getState().facialParams;
    this.drawDynamicFaceOverlay(facial);

    // Fingers animate via the 10 articulated finger bones; subtly slim palm width during side-on clapping
    const handPoses = this.animationController.getHandPoses();
    if (this.leftHandSprite && this.segmentedTextures) {
      const palmScale = this.segmentedTextures.leftPalm.scale;
      this.leftHandSprite.scale.set(
        handPoses.left === 'clap' ? palmScale * 0.85 : palmScale,
        palmScale
      );
    }
    if (this.rightHandSprite && this.segmentedTextures) {
      const palmScale = this.segmentedTextures.rightPalm.scale;
      this.rightHandSprite.scale.set(
        handPoses.right === 'clap' ? palmScale * 0.85 : palmScale,
        palmScale
      );
    }

    this.hipSyncedContainers.clear();
    this.syncWings(state);
    this.syncOutfitLayers(state);
    this.syncAccessories(state.accessories);
    this.syncObjects(state.objects);
    this.syncArticulatedAssets(state, transforms, articulatedPoses);
    this.updateAndRenderDynamicEffects(this.lastFrameDtSec, state, transforms, articulatedPoses);

    // Sync hip-mounted chest layers (skirt, waist scarf) 100% rigidly to pelvis world coordinates
    // while keeping them inside chest container behind Gurilai's arms & shoulders
    const pelvisT = transforms.pelvis;
    const chestT = transforms.chest;
    if (pelvisT && chestT) {
      const invChestCos = Math.cos(-chestT.worldRotation);
      const invChestSin = Math.sin(-chestT.worldRotation);
      const chestSX = Math.max(0.25, chestT.scaleX);
      const chestSY = Math.max(0.25, chestT.scaleY);
      const pCos = Math.cos(pelvisT.worldRotation);
      const pSin = Math.sin(pelvisT.worldRotation);
      const leftThighRot = transforms.left_thigh?.localRotation ?? 0;
      const rightThighRot = transforms.right_thigh?.localRotation ?? 0;
      const seatedSplay = Math.max(
        0,
        Math.min(1, (Math.min(leftThighRot, -rightThighRot) - 0.16) / 0.72)
      );
      for (const [container, sync] of this.hipSyncedContainers.entries()) {
        const localX = sync.userOffsetX;
        const localY =
          sync.pelvisYOffset + sync.userOffsetY - (sync.isSeatedSkirtAdapt ? seatedSplay * 2 : 0);
        const worldTargetX = pelvisT.worldX + (localX * pCos - localY * pSin);
        const worldTargetY = pelvisT.worldY + (localX * pSin + localY * pCos);
        const dx = worldTargetX - chestT.worldX;
        const dy = worldTargetY - chestT.worldY;
        container.x = (dx * invChestCos - dy * invChestSin) / chestSX;
        container.y = (dx * invChestSin + dy * invChestCos) / chestSY;
        container.rotation = sync.baseRot + (pelvisT.worldRotation - chestT.worldRotation);
        const splaySX = sync.isSeatedSkirtAdapt ? 1 + seatedSplay * 0.24 : 1;
        const splaySY = sync.isSeatedSkirtAdapt ? 1 - seatedSplay * 0.2 : 1;
        container.scale.set(splaySX / chestSX, splaySY / chestSY);
      }
    }

    if (this.showDebugBones) {
      this.drawDebugOverlay(state, transforms, articulatedPoses);
    }

    this.core.updateBoneSnapshot(transforms);
    this.core.updateFacialParams(facial, false);
  }

  private drawDynamicFaceOverlay(facial: FacialParameters): void {
    const p = this.core.getState().identity.palette;
    const rawLeft = facial.leftEyeOpenness ?? facial.eyeOpenness;
    const rawRight = facial.rightEyeOpenness ?? facial.eyeOpenness;
    const leftOpenness = Math.max(0.02, rawLeft * (1 - facial.blink));
    const rightOpenness = Math.max(0.02, rawRight * (1 - facial.blink));

    // Keep the iris inside the fixed white of the eye, including at diagonal extremes.
    const gazeX = Math.max(-1, Math.min(1, facial.eyeDirectionX));
    const gazeY = Math.max(-1, Math.min(1, facial.eyeDirectionY));
    const irisX = gazeX * (5.5 - 2.5 * Math.abs(gazeY));
    // Match the closed-lid threshold in buildPixelEyeOverlayTexture.
    if (this.leftIris) this.leftIris.visible = leftOpenness >= 0.22;
    if (this.rightIris) this.rightIris.visible = rightOpenness >= 0.22;
    if (this.leftEyeSprite) this.leftEyeSprite.visible = leftOpenness >= 0.22;
    if (this.rightEyeSprite) this.rightEyeSprite.visible = rightOpenness >= 0.22;
    this.leftIris?.position.set(irisX, gazeY * 3);
    this.rightIris?.position.set(irisX, gazeY * 3);

    // Keep cel-shaded eyeballs un-squished on the 3x pixel grid
    if (this.leftEyeSprite && this.rightEyeSprite) {
      const baseScale = this.segmentedTextures?.leftEye.scale ?? PIXEL_SCALE;
      this.leftEyeSprite.scale.set(baseScale, baseScale);
      this.rightEyeSprite.scale.set(baseScale, baseScale);
    }

    // 1. Crisp pixel-art eyelid overlay & tear pool (independent left/right support)
    const tiltDir = facial.eyebrowTilt > 0.25 ? 1 : facial.eyebrowTilt < -0.25 ? -1 : 0;
    const tearStep = Math.round(facial.tearIntensity * 5);

    const syncLid = (sprite: Sprite | null, side: 'left' | 'right', sideOpenness: number) => {
      if (!sprite) return;
      const openStep = sideOpenness < 0.22 ? 0 : Math.round(sideOpenness * 14);
      const laughFlag =
        facial.mouthShape === 'open_laugh' &&
        facial.smileIntensity >= 0.82 &&
        sideOpenness < 0.78 &&
        facial.tearIntensity < 0.15
          ? 1
          : 0;
      const key = `${side}_${openStep}_${tiltDir}_${laughFlag}_${tearStep}`;
      let tex = this.faceTextureCache.get(key);
      if (tex === undefined) {
        const built = buildPixelEyeOverlayTexture(sideOpenness, facial, side, p.outline);
        if (built) {
          this.faceTextureCache.set(key, built);
          tex = built;
        }
      }
      if (tex) {
        sprite.texture = tex;
        sprite.visible = true;
      } else {
        sprite.visible = false;
      }
    };

    syncLid(this.leftEyeOverlaySprite, 'left', leftOpenness);
    syncLid(this.rightEyeOverlaySprite, 'right', rightOpenness);

    // 2. Animated pixel-art falling tears when crying/tearing
    if (this.leftTearSprite && this.rightTearSprite) {
      const showTears = facial.tearIntensity > 0.15;
      this.leftTearSprite.visible = showTears;
      this.rightTearSprite.visible = showTears;
      if (showTears) {
        const frame = Math.floor(((this.elapsedSec * 1.9) % 1) * 12);
        const tKey = `tear_${frame}_${tearStep}`;
        let tex = this.tearTextureCache.get(tKey);
        if (!tex) {
          tex = buildPixelTearsTexture(frame / 12, facial.tearIntensity);
          this.tearTextureCache.set(tKey, tex);
        }
        this.leftTearSprite.texture = tex;
        this.rightTearSprite.texture = tex;
      }
    }

    // 3. Crisp pixel-art dynamic mouth (uses native pixel smile at rest)
    const jawDrop = facial.jawOpening * 14;
    const useDynamicMouth =
      facial.mouthShape !== 'smile' && facial.mouthShape !== 'neutral'
        ? true
        : jawDrop > 2.0 || facial.frownIntensity > 0.25 || facial.tongueVisibility > 0.18;

    if (this.mouthSprite) {
      if (!useDynamicMouth && this.segmentedTextures?.mouthSmile) {
        this.mouthSprite.texture = this.segmentedTextures.mouthSmile.texture;
        this.mouthSprite.anchor.set(this.segmentedTextures.mouthSmile.anchorX, this.segmentedTextures.mouthSmile.anchorY);
        this.mouthSprite.scale.set(this.segmentedTextures.mouthSmile.scale);
        this.mouthSprite.x = 0;
        this.mouthSprite.y = 0;
      } else {
        const mKey = `mouth_${facial.mouthShape}_${Math.round(facial.jawOpening * 8)}_${Math.round(
          facial.smileIntensity * 5
        )}_${Math.round(facial.frownIntensity * 5)}_${Math.round(facial.tongueVisibility * 5)}`;
        let tex = this.faceTextureCache.get(mKey);
        if (!tex) {
          tex = buildPixelMouthTexture(facial, p.outline);
          this.faceTextureCache.set(mKey, tex);
        }
        this.mouthSprite.texture = tex;
        this.mouthSprite.anchor.set(0.5, 0.42);
        this.mouthSprite.scale.set(PIXEL_SCALE);
        this.mouthSprite.x = 0;
        this.mouthSprite.y = 0;
      }
    }
  }

  private getOrLoadTexture(url: string): Texture {
    if (!url) return Texture.EMPTY;
    const existing = this.externalTextureCache.get(url);
    if (existing) return existing;

    const placeholder = Texture.EMPTY;
    this.externalTextureCache.set(url, placeholder);

    if (typeof Image !== 'undefined' && typeof document !== 'undefined') {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(16, img.width || 128);
          canvas.height = Math.max(16, img.height || 128);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const tex = Texture.from(canvas);
            if (tex && tex.source) {
              tex.source.scaleMode = 'nearest';
            }
            this.externalTextureCache.set(url, tex);
          }
        } catch {
          // keep placeholder
        }
      };
      img.onerror = () => {
        // keep placeholder
      };
      img.src = url;
    }
    return placeholder;
  }

  private getOrLoadGarmentCanvas(url: string): HTMLCanvasElement | null {
    const cached = this.garmentCanvasCache.get(url);
    if (cached?.status === 'ready' && cached.canvas) {
      return cached.canvas;
    }
    if (cached?.status === 'loading' || cached?.status === 'error') {
      return null;
    }

    this.garmentCanvasCache.set(url, { status: 'loading' });
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      this.garmentCanvasCache.set(url, { status: 'error' });
      return null;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(1, img.width, img.height));
        const w = Math.max(16, Math.round(img.width * scale));
        const h = Math.max(16, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) {
          this.garmentCanvasCache.set(url, { status: 'error' });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        // Strip outer solid white backdrop from AI-generated garment sheets before projection
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        const cr = d[0];
        const cg = d[1];
        const cb = d[2];
        const ca = d[3];
        if (ca > 200 && cr > 220 && cg > 220 && cb > 220) {
          const visited = new Uint8Array(w * h);
          const q = new Int32Array(w * h);
          let head = 0;
          let tail = 0;
          const push = (idx: number) => {
            if (visited[idx]) return;
            const p = idx * 4;
            if (d[p + 3] <= 20) {
              visited[idx] = 1;
              q[tail++] = idx;
              return;
            }
            if (Math.abs(d[p] - cr) + Math.abs(d[p + 1] - cg) + Math.abs(d[p + 2] - cb) < 58) {
              visited[idx] = 1;
              d[p + 3] = 0;
              q[tail++] = idx;
            }
          };
          for (let x = 0; x < w; x++) {
            push(x);
            push((h - 1) * w + x);
          }
          for (let y = 0; y < h; y++) {
            push(y * w);
            push(y * w + (w - 1));
          }
          while (head < tail) {
            const cur = q[head++];
            const x = cur % w;
            const y = (cur / w) | 0;
            if (x > 0) push(cur - 1);
            if (x < w - 1) push(cur + 1);
            if (y > 0) push(cur - w);
            if (y < h - 1) push(cur + w);
          }
          ctx.putImageData(imgData, 0, 0);
        }
        this.garmentCanvasCache.set(url, { status: 'ready', canvas: c });
      } catch {
        this.garmentCanvasCache.set(url, { status: 'error' });
      }
    };
    img.onerror = () => {
      this.garmentCanvasCache.set(url, { status: 'error' });
    };
    img.src = url;
    return null;
  }

  private resolveSegmentedBasePart(
    slot: CharacterState['outfit'] extends infer O
      ? O extends { layers: Array<{ slot: infer S }> }
        ? S
        : never
      : never
  ): CelShadedPartTexture | null {
    const s = this.segmentedTextures;
    if (!s) return null;
    switch (slot) {
      case 'torso':
        return s.torso;
      case 'left_arm':
        return s.leftUpperArm;
      case 'left_forearm':
        return s.leftForearm;
      case 'right_arm':
        return s.rightUpperArm;
      case 'right_forearm':
        return s.rightForearm;
      case 'left_leg':
        return s.leftThigh;
      case 'right_leg':
        return s.rightThigh;
      case 'left_shin':
        return s.leftLowerLeg;
      case 'right_shin':
        return s.rightLowerLeg;
      case 'footwear':
        return s.leftFoot;
      default:
        return null;
    }
  }

  private syncWings(state: CharacterState): void {
    const isWingItem = (item: { proceduralKind?: string; name: string; socket: string; visible: boolean }) =>
      item.visible &&
      (item.socket === 'back_wings' ||
        (item.proceduralKind ?? '').includes('wing') ||
        /\b(wing|wings)\b|(?:^|[\s،,.])بال(?:های|‌ها|های|ها|\s*(?:فرشته|اژدها|پرنده|ربات|مکانیک|آهنی)|[\s،,.]|$)/i.test(
          item.name
        ));

    const wingObj = state.objects.find(isWingItem);
    const wingAcc = !wingObj ? state.accessories.find(isWingItem) : undefined;
    const wingSpec = wingObj ?? wingAcc;
    const hasArticulatedWings = Boolean(
      wingSpec?.articulatedAsset && wingSpec.articulatedAsset.parts.length > 0
    );

    const leftContainer = this.boneContainers.left_wing;
    const rightContainer = this.boneContainers.right_wing;
    if (!leftContainer || !rightContainer) return;

    if (!wingSpec || hasArticulatedWings) {
      if (this.wingMeshes.key !== '') {
        leftContainer.removeChildren().forEach((c) => c.destroy({ children: true }));
        rightContainer.removeChildren().forEach((c) => c.destroy({ children: true }));
        this.wingMeshes = { key: '' };
      }
      return;
    }

    const kind = wingSpec.proceduralKind ?? 'angel_wings';
    const primary = wingSpec.primaryColor ?? '#F8FAFC';
    const secondary = (wingObj?.secondaryColor) ?? '#FACC15';
    const leftUrl = wingSpec.imageUrl;
    const rightUrl = wingObj?.secondaryImageUrl ?? wingSpec.imageUrl;

    const leftTex = leftUrl
      ? this.getOrLoadTexture(leftUrl)
      : buildArticulatedWingTexture(kind, 'left', primary, secondary);
    const rightTex = rightUrl
      ? this.getOrLoadTexture(rightUrl)
      : buildArticulatedWingTexture(kind, 'right', primary, secondary);

    const meshKey = `${wingSpec.id}_${kind}_${primary}_${secondary}_${leftUrl ?? ''}_${rightUrl ?? ''}_${leftTex.width}x${leftTex.height}_${rightTex.width}x${rightTex.height}`;

    if (this.wingMeshes.key !== meshKey) {
      leftContainer.removeChildren().forEach((c) => c.destroy({ children: true }));
      rightContainer.removeChildren().forEach((c) => c.destroy({ children: true }));

      const wingScale = wingSpec.scale ?? 1;
      const leftMesh = createDeformableWingMesh(leftTex, 'left', 212 * wingScale, 184 * wingScale);
      const rightMesh = createDeformableWingMesh(rightTex, 'right', 212 * wingScale, 184 * wingScale);

      leftContainer.addChild(leftMesh.mesh);
      rightContainer.addChild(rightMesh.mesh);
      this.wingMeshes = {
        left: leftMesh,
        right: rightMesh,
        key: meshKey,
      };
    }

    const activeActions = this.animationController.getActiveActionInfo().actions;
    const isFlapping = activeActions.some((a) => a.action === 'fly' || a.action === 'flap_wings');
    const flapSpeed = isFlapping ? 8.4 : 2.6;
    const flapAmplitude = isFlapping ? 1.0 : 0.28;

    if (this.wingMeshes.left) {
      updateDeformableWingMesh(this.wingMeshes.left, this.elapsedSec, flapSpeed, flapAmplitude);
    }
    if (this.wingMeshes.right) {
      updateDeformableWingMesh(this.wingMeshes.right, this.elapsedSec, flapSpeed, flapAmplitude);
    }
  }

  private getChestInsertIndexBeforeArms(): number {
    const chest = this.boneContainers.chest;
    if (!chest) return 0;
    let idx = chest.children.length;
    for (const childBone of [
      this.boneContainers.neck,
      this.boneContainers.left_shoulder,
      this.boneContainers.right_shoulder,
    ]) {
      if (childBone && childBone.parent === chest) {
        const ci = chest.getChildIndex(childBone);
        if (ci >= 0 && ci < idx) idx = ci;
      }
    }
    return idx;
  }

  private syncOutfitLayers(state: CharacterState): void {
    const desiredIds = new Set<string>();

    if (state.outfit) {
      const garmentCanvas = state.outfit.sourceImageUrl
        ? this.getOrLoadGarmentCanvas(state.outfit.sourceImageUrl)
        : null;
      const garmentMode = garmentCanvas ? 'proj' : 'base';

      for (const layer of state.outfit.layers) {
        const pixelPartSig = layer.pixelPart
          ? `${layer.pixelPart.width}x${layer.pixelPart.height}_${layer.pixelPart.shapes.length}_${JSON.stringify(layer.pixelPart.shapes)}`
          : '';
        const key = `${state.outfit.id}_${layer.slot}_${layer.proceduralKind ?? ''}_${layer.primaryColor}_${layer.secondaryColor ?? ''}_${layer.accentColor ?? ''}_${layer.pattern ?? ''}_${(layer.details ?? []).join(',')}_${layer.imageUrl ?? ''}_${state.outfit.sourceImageUrl ?? ''}_${garmentMode}_${pixelPartSig}`;
        desiredIds.add(key);

        if (!this.outfitContainers.has(key)) {
          const basePart = !layer.imageUrl ? this.resolveSegmentedBasePart(layer.slot) : null;
          const tex = layer.imageUrl
            ? this.getOrLoadTexture(layer.imageUrl)
            : layer.pixelPart && basePart
              ? buildSilhouetteFittedAIOutfitTexture(basePart, layer.pixelPart, layer, false)
              : layer.pixelPart
                ? buildArticulatedPartTexture(layer.pixelPart)
                : layer.slot === 'skirt'
                  ? garmentCanvas
                    ? buildGeneratedSkirtProjectedTexture(garmentCanvas, layer)
                    : buildOutfitLayerTexture(layer)
                  : basePart && garmentCanvas
                    ? buildGeneratedOutfitProjectedTexture(garmentCanvas, basePart, layer)
                    : basePart
                      ? buildSilhouetteFittedOutfitLayerTexture(basePart, layer)
                      : buildOutfitLayerTexture(layer);

          const container = new Container();
          const sprite = new Sprite(tex);

          if (layer.pixelPart && !layer.imageUrl && !basePart) {
            const px = layer.pixelPart.pivotX ?? 0.5;
            const py =
              layer.pixelPart.pivotY ??
              (layer.slot === 'skirt'
                ? 0.15
                : layer.slot === 'headwear'
                  ? 0.88
                  : layer.slot === 'torso'
                    ? 16.5 / 35
                    : 0.22);
            sprite.anchor.set(px, py);
            sprite.scale.set(PIXEL_SCALE * layer.scale);
            sprite.x = layer.offsetX;
            sprite.y = layer.offsetY;

            if (layer.slot === 'skirt') {
              container.x = layer.offsetX;
              container.y = 36 + layer.offsetY;
              sprite.x = 0;
              sprite.y = 0;
            } else if (layer.slot === 'headwear') {
              sprite.y = -112 + layer.offsetY;
            }
          } else if (basePart && !layer.imageUrl) {
            // Exact silhouette match: share the exact pivot & native scale of the underlying gorilla bone sprite
            sprite.anchor.set(basePart.anchorX, basePart.anchorY);
            sprite.scale.set(basePart.scale * layer.scale);
            sprite.x = layer.offsetX;
            sprite.y = layer.offsetY;

            if (layer.slot === 'footwear' && this.segmentedTextures?.rightFoot) {
              const rPart = this.segmentedTextures.rightFoot;
              const rTex = layer.pixelPart
                ? buildSilhouetteFittedAIOutfitTexture(rPart, layer.pixelPart, layer, true)
                : garmentCanvas
                  ? buildGeneratedOutfitProjectedTexture(garmentCanvas, rPart, layer)
                  : buildSilhouetteFittedOutfitLayerTexture(rPart, layer);
              const rightBoot = new Sprite(rTex);
              rightBoot.anchor.set(rPart.anchorX, rPart.anchorY);
              rightBoot.scale.set(rPart.scale * layer.scale);
              rightBoot.x = layer.offsetX;
              rightBoot.y = layer.offsetY;
              const rightKey = `${key}__right`;
              desiredIds.add(rightKey);
              const rWrap = new Container();
              rWrap.addChild(rightBoot);
              const rFoot = this.boneContainers.right_foot;
              rFoot?.addChildAt(rWrap, Math.min(1, rFoot.children.length));
              this.outfitContainers.set(rightKey, rWrap);
              this.outfitRigMeta.set(rightKey, {
                slot: 'footwear_right',
                boneId: 'right_foot',
              });
            }
          } else if (layer.slot === 'skirt') {
            const texH = Math.max(12, sprite.texture.height);
            sprite.anchor.set(0.5, Math.min(0.22, 2.5 / texH));
            sprite.scale.set(PIXEL_SCALE * layer.scale);
            container.x = layer.offsetX;
            container.y = 36 + layer.offsetY;
          } else if (layer.slot === 'headwear') {
            sprite.anchor.set(0.5, 0.88);
            sprite.scale.set(PIXEL_SCALE * layer.scale);
            sprite.x = layer.offsetX;
            sprite.y = -112 + layer.offsetY;
          } else if (layer.slot === 'torso') {
            sprite.anchor.set(0.5, 16.5 / 35);
            sprite.scale.set(PIXEL_SCALE * layer.scale);
            sprite.x = layer.offsetX;
            sprite.y = layer.offsetY;
          } else if (layer.slot === 'left_arm' || layer.slot === 'left_forearm') {
            sprite.anchor.set(0.5, 0.22);
            sprite.scale.set(PIXEL_SCALE * layer.scale);
            sprite.x = layer.offsetX;
            sprite.y = layer.offsetY;
          } else if (layer.slot === 'right_arm' || layer.slot === 'right_forearm') {
            sprite.anchor.set(0.5, 0.22);
            sprite.scale.set(PIXEL_SCALE * layer.scale);
            sprite.x = layer.offsetX;
            sprite.y = layer.offsetY;
          } else if (
            layer.slot === 'left_leg' ||
            layer.slot === 'right_leg' ||
            layer.slot === 'left_shin' ||
            layer.slot === 'right_shin'
          ) {
            sprite.anchor.set(0.5, 0.16);
            sprite.scale.set(PIXEL_SCALE * layer.scale);
            sprite.x = layer.offsetX;
            sprite.y = layer.offsetY;
          } else if (layer.slot === 'footwear') {
            sprite.anchor.set(0.52, 0.2);
            sprite.scale.set(PIXEL_SCALE * layer.scale);
            const rightBoot = new Sprite(tex);
            rightBoot.anchor.set(0.48, 0.2);
            rightBoot.scale.set(PIXEL_SCALE * layer.scale);
            const rightKey = `${key}__right`;
            desiredIds.add(rightKey);
            const rWrap = new Container();
            rWrap.addChild(rightBoot);
            const rFoot = this.boneContainers.right_foot;
            rFoot?.addChildAt(rWrap, Math.min(1, rFoot.children.length));
            this.outfitContainers.set(rightKey, rWrap);
            this.outfitRigMeta.set(rightKey, {
              slot: 'footwear_right',
              boneId: 'right_foot',
            });
          }

          container.addChild(sprite);
          if (layer.slot === 'skirt') {
            // Mount skirt on chest BEFORE shoulders/arms so arms swing freely in front of the skirt
            const chest = this.boneContainers.chest;
            chest?.addChildAt(container, this.getChestInsertIndexBeforeArms());
          } else {
            const targetBone = this.boneContainers[layer.boneId] ?? this.boneContainers.chest;
            const insertIdx =
              layer.boneId === 'chest'
                ? this.getChestInsertIndexBeforeArms()
                : Math.min(1, targetBone.children.length);
            targetBone?.addChildAt(container, insertIdx);
          }
          this.outfitContainers.set(key, container);
          this.outfitRigMeta.set(key, {
            slot: layer.slot,
            boneId: layer.slot === 'skirt' ? 'pelvis' : layer.boneId,
            isHipSynced: layer.slot === 'skirt',
          });
        } else if (layer.slot === 'footwear') {
          desiredIds.add(`${key}__right`);
        }

        if (layer.slot === 'skirt') {
          const existing = this.outfitContainers.get(key);
          if (existing) {
            this.hipSyncedContainers.set(existing, {
              baseRot: 0,
              pelvisYOffset: -15,
              userOffsetX: layer.offsetX,
              userOffsetY: layer.offsetY,
              isSeatedSkirtAdapt: true,
            });
          }
        }
      }

      // Automatically seal shoulder caps and pelvis bridge under matching sleeves/pants/skirts
      // so arms raised 180 deg or deep dance squats never expose bare fur seams
      if (this.segmentedTextures) {
        const s = this.segmentedTextures;
        const leftArmLayer = state.outfit.layers.find((l) => l.slot === 'left_arm');
        if (leftArmLayer && !leftArmLayer.imageUrl) {
          const capKey = `${state.outfit.id}__left_shoulder_cap_${leftArmLayer.primaryColor}_${leftArmLayer.proceduralKind ?? ''}`;
          desiredIds.add(capKey);
          if (!this.outfitContainers.has(capKey)) {
            const wrap = new Container();
            const sp = new Sprite(buildShoulderCapOutfitTexture(s.shoulderCap, leftArmLayer));
            sp.anchor.set(s.shoulderCap.anchorX, s.shoulderCap.anchorY);
            sp.scale.set(s.shoulderCap.scale * leftArmLayer.scale);
            wrap.addChild(sp);
            const bone = this.boneContainers.left_shoulder;
            bone?.addChildAt(wrap, Math.min(1, bone.children.length));
            this.outfitContainers.set(capKey, wrap);
            this.outfitRigMeta.set(capKey, {
              slot: 'left_shoulder_cap',
              boneId: 'left_shoulder',
              isHelperCap: true,
            });
          }
        }

        const rightArmLayer = state.outfit.layers.find((l) => l.slot === 'right_arm');
        if (rightArmLayer && !rightArmLayer.imageUrl) {
          const capKey = `${state.outfit.id}__right_shoulder_cap_${rightArmLayer.primaryColor}_${rightArmLayer.proceduralKind ?? ''}`;
          desiredIds.add(capKey);
          if (!this.outfitContainers.has(capKey)) {
            const wrap = new Container();
            const sp = new Sprite(buildShoulderCapOutfitTexture(s.shoulderCap, rightArmLayer));
            sp.anchor.set(s.shoulderCap.anchorX, s.shoulderCap.anchorY);
            sp.scale.set(s.shoulderCap.scale * rightArmLayer.scale);
            wrap.addChild(sp);
            const bone = this.boneContainers.right_shoulder;
            bone?.addChildAt(wrap, Math.min(1, bone.children.length));
            this.outfitContainers.set(capKey, wrap);
            this.outfitRigMeta.set(capKey, {
              slot: 'right_shoulder_cap',
              boneId: 'right_shoulder',
              isHelperCap: true,
            });
          }
        }

        const bottomLayer = state.outfit.layers.find(
          (l) => l.slot === 'skirt' || l.slot === 'left_leg' || l.slot === 'right_leg'
        );
        if (bottomLayer && state.outfit.bottomStyle !== 'none' && !bottomLayer.imageUrl) {
          const pelvKey = `${state.outfit.id}__pelvis_bridge_${bottomLayer.primaryColor}_${bottomLayer.proceduralKind ?? ''}`;
          desiredIds.add(pelvKey);
          if (!this.outfitContainers.has(pelvKey)) {
            const wrap = new Container();
            const sp = new Sprite(buildPelvisBridgeOutfitTexture(s.pelvisBridge, bottomLayer));
            sp.anchor.set(s.pelvisBridge.anchorX, s.pelvisBridge.anchorY);
            sp.scale.set(s.pelvisBridge.scale * bottomLayer.scale);
            wrap.addChild(sp);
            const bone = this.boneContainers.pelvis;
            bone?.addChildAt(wrap, Math.min(1, bone.children.length));
            this.outfitContainers.set(pelvKey, wrap);
            this.outfitRigMeta.set(pelvKey, {
              slot: 'pelvis_bridge',
              boneId: 'pelvis',
              isHelperCap: true,
            });
          }
        }
      }
    }

    for (const [k, c] of this.outfitContainers.entries()) {
      if (!desiredIds.has(k)) {
        this.hipSyncedContainers.delete(c);
        c.parent?.removeChild(c);
        c.destroy({ children: true });
        this.outfitContainers.delete(k);
        this.outfitRigMeta.delete(k);
      }
    }
  }

  private syncAccessories(accessories: AccessorySpec[]): void {
    const desired = new Set<string>();
    for (const acc of accessories) {
      if (!acc.visible) continue;
      if (acc.articulatedAsset && acc.articulatedAsset.parts.length > 0) continue;
      const isWing = this.isWingArticulatedItem(acc.name, acc.socket, acc.proceduralKind);
      if (isWing) continue;

      desired.add(acc.id);
      const isHalo = acc.proceduralKind === 'halo' || /\bhalo\b|هاله/i.test(acc.name);
      const isHelmet = acc.proceduralKind === 'helmet' || /\bhelmet\b|کلاه ایمنی/i.test(acc.name);
      const isWaist = acc.socket === 'waist';
      const isNeck = acc.socket === 'neck';
      const isWrist = acc.socket === 'left_wrist' || acc.socket === 'right_wrist';
      const key = `${acc.id}_${acc.imageUrl ?? (acc.pixelSprite ? JSON.stringify(acc.pixelSprite.rows) : '')}_${acc.proceduralKind ?? ''}_${acc.primaryColor ?? ''}_${acc.socket}_${acc.boneId}`;
      let entry = this.accessorySprites.get(acc.id);

      if (!entry || entry.key !== key) {
        if (entry) {
          this.hipSyncedContainers.delete(entry.container);
          entry.container.parent?.removeChild(entry.container);
          entry.container.destroy({ children: true });
        }
        const loadedTex = acc.imageUrl ? this.getOrLoadTexture(acc.imageUrl) : null;
        const tex = acc.imageUrl
          ? loadedTex ?? Texture.EMPTY
          : buildProceduralPropTexture(
              acc.proceduralKind ?? 'sunglasses',
              acc.primaryColor,
              undefined,
              0,
              acc.pixelSprite
            );
        const container = new Container();
        container.eventMode = 'static';
        container.cursor = 'grab';
        const sprite = new Sprite(tex);
        const isWigAcc =
          (acc.proceduralKind ?? '').includes('wig') ||
          /\bwig\b|کلاه\s*گیس|کلاه‌گیس/i.test(acc.name);
        const isMaghnaehAcc =
          acc.proceduralKind === 'maghnaeh' || /maghnaeh|مقنعه/i.test(acc.name);
        const isHeadphonesAcc =
          acc.proceduralKind === 'headphones' ||
          acc.proceduralKind === 'pilot_headset' ||
          /\b(headphone|headphones|headset)\b|هدفون|هدست/i.test(acc.name);
        const anchorY = isWaist
          ? 0.35
          : acc.socket === 'head_top' && !isHalo
            ? isMaghnaehAcc
              ? 47 / 70
              : isHeadphonesAcc
                ? 0
                : isWigAcc
                  ? 0.34
                  : isHelmet
                    ? 0.72
                    : 0.88
            : 0.5;
        sprite.anchor.set(0.5, anchorY);
        container.addChild(sprite);

        container.on('pointerdown', (e) => {
          e.stopPropagation();
          const latest = this.core.getState().accessories.find((item) => item.id === acc.id);
          if (!latest) return;
          const transforms = this.animationController.getBoneTransforms();
          const boneRot = isWaist
            ? transforms.pelvis?.worldRotation ?? 0
            : transforms[latest.boneId]?.worldRotation ?? 0;
          container.cursor = 'grabbing';
          this.dragState = {
            kind: 'accessory',
            id: acc.id,
            startGlobalX: e.global.x,
            startGlobalY: e.global.y,
            startOffsetX: latest.offsetX,
            startOffsetY: latest.offsetY,
            parentRotation: boneRot,
          };
        });

        if (isWaist) {
          // Keep waist scarves/belts above torso/skirt and behind shoulders/arms
          const chest = this.boneContainers.chest;
          chest.addChildAt(container, this.getChestInsertIndexBeforeArms());
        } else {
          const parentBone = this.boneContainers[acc.boneId] ?? this.boneContainers.head;
          parentBone.addChild(container);
        }
        entry = { container, sprite, key };
        this.accessorySprites.set(acc.id, entry);
      }

      // Swap in external texture as soon as async Image decode completes & update scale live
      const latestAccTex = acc.imageUrl ? this.getOrLoadTexture(acc.imageUrl) : null;
      const hasExternalAccTex = Boolean(latestAccTex && latestAccTex !== Texture.EMPTY);
      if (hasExternalAccTex && entry.sprite.texture !== latestAccTex) {
        entry.sprite.texture = latestAccTex!;
      }

      if (hasExternalAccTex) {
        const texMax = Math.max(1, entry.sprite.texture.width, entry.sprite.texture.height);
        const desiredPx = isHalo
          ? 96
          : isWaist
            ? 96
            : isNeck
              ? 64
              : isWrist
                ? 36
                : acc.socket === 'head_top'
                  ? 106
                  : acc.socket === 'eyes_bridge'
                    ? 78
                    : 64;
        entry.sprite.scale.set((desiredPx / texMax) * acc.scale);
      } else {
        entry.sprite.scale.set(PIXEL_SCALE * acc.scale);
      }

      const wearOff = this.computeLiveWearOffset(acc.id, acc.name, acc.socket, acc.proceduralKind);
      const isMaghnaehAccPos =
        acc.proceduralKind === 'maghnaeh' || /maghnaeh|مقنعه/i.test(acc.name);
      const isHeadphonesAccPos =
        acc.proceduralKind === 'headphones' ||
        acc.proceduralKind === 'pilot_headset' ||
        /\b(headphone|headphones|headset)\b|هدفون|هدست/i.test(acc.name);
      if (isMaghnaehAccPos && this.boneContainers.neck?.parent === this.boneContainers.chest) {
        // Lift neck (which contains head, maghnaeh & glasses) above shoulders and sleeves
        // so the maghnaeh drape sits cleanly OVER the upper arms and manto sleeves
        this.boneContainers.chest.setChildIndex(
          this.boneContainers.neck,
          this.boneContainers.chest.children.length - 1
        );
      }
      if (acc.socket === 'eyes_bridge') {
        entry.container.x = acc.offsetX + wearOff.dx;
        entry.container.y = -63 + acc.offsetY + wearOff.dy;
        const p = entry.container.parent;
        if (p) p.setChildIndex(entry.container, p.children.length - 1);
      } else if (acc.socket === 'head_top') {
        entry.container.x = acc.offsetX + wearOff.dx;
        if (isHalo) {
          entry.container.y = -142 + Math.sin(this.elapsedSec * 3.1) * 3.2 + acc.offsetY + wearOff.dy;
          const p = entry.container.parent;
          if (p) p.setChildIndex(entry.container, p.children.length - 1);
        } else if (isMaghnaehAccPos) {
          entry.container.y = acc.offsetY + wearOff.dy;
        } else if (isHeadphonesAccPos) {
          entry.container.y = -132 + acc.offsetY + wearOff.dy;
        } else {
          entry.container.y = (isHelmet ? -107 : -112) + acc.offsetY + wearOff.dy;
        }
      } else if (isNeck) {
        entry.container.x = acc.offsetX + wearOff.dx;
        entry.container.y = -4 + acc.offsetY + wearOff.dy;
      } else if (isWaist) {
        this.hipSyncedContainers.set(entry.container, {
          baseRot: acc.rotation + wearOff.dRot,
          pelvisYOffset: -12,
          userOffsetX: acc.offsetX + wearOff.dx,
          userOffsetY: acc.offsetY + wearOff.dy,
        });
      } else if (isWrist) {
        entry.container.x = acc.offsetX + wearOff.dx;
        entry.container.y = -2 + acc.offsetY + wearOff.dy;
      } else if (/_(thumb|index|middle|ring|pinky)$/.test(acc.boneId)) {
        entry.container.x = acc.offsetX + wearOff.dx;
        entry.container.y = 6 + acc.offsetY + wearOff.dy;
      } else if (acc.socket === 'chest_center') {
        entry.container.x = acc.offsetX + wearOff.dx;
        entry.container.y = -12 + acc.offsetY + wearOff.dy;
      } else {
        entry.container.x = acc.offsetX + wearOff.dx;
        entry.container.y = acc.offsetY + wearOff.dy;
      }
      if (!isWaist) {
        entry.container.rotation = acc.rotation + wearOff.dRot;
      }
      entry.container.alpha = wearOff.alpha;
    }

    for (const [id, entry] of this.accessorySprites.entries()) {
      if (!desired.has(id)) {
        this.hipSyncedContainers.delete(entry.container);
        entry.container.parent?.removeChild(entry.container);
        entry.container.destroy({ children: true });
        this.accessorySprites.delete(id);
      }
    }

    const hasMaghnaehEquipped = accessories.some(
      (a) => a.visible && (a.proceduralKind === 'maghnaeh' || /maghnaeh|مقنعه/i.test(a.name))
    );
    if (!hasMaghnaehEquipped && this.boneContainers.neck?.parent === this.boneContainers.chest) {
      const targetIdx = Math.min(
        this.getChestInsertIndexBeforeArms(),
        Math.max(0, this.boneContainers.chest.children.length - 1)
      );
      if (this.boneContainers.chest.getChildIndex(this.boneContainers.neck) > targetIdx) {
        this.boneContainers.chest.setChildIndex(this.boneContainers.neck, targetIdx);
      }
    }
  }

  private syncObjects(objects: PropObjectSpec[]): void {
    const desired = new Set<string>();
    const rig = this.animationController.rig;
    const activeInfo = this.animationController.getActiveActionInfo();
    const juggleAction = activeInfo.actions.find((a) => a.action === 'juggle_ball');
    const eatAction = activeInfo.actions.find((a) => a.action === 'eat');
    const isTypingLaptop = activeInfo.actions.some((a) => a.action === 'type_laptop');
    const kickAction = activeInfo.actions.find((a) => a.action === 'kick');
    const volleyAction = activeInfo.actions.find(
      (a) => a.action === 'cheer' || a.action === 'jump' || a.action === 'raise_arms'
    );

    let hasCabVehicle = false;

    for (const obj of objects) {
      if (!obj.visible) continue;
      if (obj.articulatedAsset && obj.articulatedAsset.parts.length > 0) continue;
      const kind = obj.proceduralKind ?? 'generic_prop';
      const isWing =
        obj.socket === 'back_wings' ||
        kind.includes('wing') ||
        /\b(wing|wings)\b|(?:^|[\s،,.])بال(?:های|‌ها|های|ها|\s*(?:فرشته|اژدها|پرنده|ربات|مکانیک|آهنی)|[\s،,.]|$)/i.test(
          obj.name
        );
      if (isWing) continue;

      desired.add(obj.id);
      const isCabVehicle =
        kind === 'car' ||
        kind === 'truck' ||
        kind === 'ambulance' ||
        kind === 'train' ||
        kind === 'airplane' ||
        kind === 'helicopter' ||
        kind === 'boat' ||
        kind === 'rocket' ||
        /\b(car|vehicle|convertible|truck|ambulance|paramedic|fire\s*truck|police\s*car|auto|jeep|taxi|racecar|van|bus|train|locomotive|subway|tram|airplane|aircraft|plane|helicopter|boat|ship|rocket)\b/i.test(obj.name) ||
        /(ماشین|خودرو|کامیون|وانت|اتوبوس|امبولانس|آمبولانس|اورژانس|آتش|قطار|لوکوموتیو|مترو|هواپیما|هلیکوپتر|کشتی|قایق|موشک)/.test(obj.name);
      const isTwoWheel =
        kind === 'bicycle' ||
        kind === 'motorcycle' ||
        /\b(bicycle|bike|motorcycle|motorbike|scooter)\b/i.test(obj.name) ||
        /(دوچرخه|موتور|اسکوتر)/.test(obj.name);
      const isVehicle = isCabVehicle || isTwoWheel;
      const isSeatFurniture = kind === 'chair' || kind === 'sofa' || kind === 'throne';
      const isDeskOrPiano = kind === 'desk' || kind === 'table' || kind === 'piano';
      if (isCabVehicle) hasCabVehicle = true;

      const isWaistObj = obj.socket === 'waist' || kind === 'waist_scarf';
      const biteStep = Math.floor((obj.biteProgress ?? 0) * 5);
      const key = `${obj.id}_${obj.imageUrl ?? (obj.pixelSprite ? JSON.stringify(obj.pixelSprite.rows) : kind)}_${obj.primaryColor ?? ''}_${obj.secondaryColor ?? ''}_${obj.socket}_${biteStep}`;
      let entry = this.objectSprites.get(obj.id);

      if (!entry || entry.key !== key) {
        if (entry) {
          this.hipSyncedContainers.delete(entry.container);
          entry.container.parent?.removeChild(entry.container);
          entry.container.destroy({ children: true });
        }
        const loadedTex = obj.imageUrl ? this.getOrLoadTexture(obj.imageUrl) : null;
        const tex = obj.imageUrl
          ? loadedTex ?? Texture.EMPTY
          : buildProceduralPropTexture(
              kind,
              obj.primaryColor,
              obj.secondaryColor,
              obj.biteProgress ?? 0,
              obj.pixelSprite
            );
        const container = new Container();
        container.eventMode = 'static';
        container.cursor = 'grab';
        const sprite = new Sprite(tex);
        sprite.anchor.set(
          isVehicle || isSeatFurniture || isDeskOrPiano ? 0.5 : obj.anchorX,
          isVehicle || isSeatFurniture || isDeskOrPiano ? 0.94 : isWaistObj ? 0.25 : obj.anchorY
        );
        container.addChild(sprite);

        container.on('pointerdown', (e) => {
          e.stopPropagation();
          const latest = this.core.getState().objects.find((item) => item.id === obj.id);
          if (!latest) return;
          const transforms = this.animationController.getBoneTransforms();
          const boneRot = isWaistObj
            ? transforms.pelvis?.worldRotation ?? 0
            : latest.boneId && transforms[latest.boneId]
              ? transforms[latest.boneId].worldRotation
              : 0;
          container.cursor = 'grabbing';
          this.dragState = {
            kind: 'object',
            id: obj.id,
            startGlobalX: e.global.x,
            startGlobalY: e.global.y,
            startOffsetX: latest.offsetX,
            startOffsetY: latest.offsetY,
            parentRotation: boneRot,
          };
        });

        // Chairs, sofas, thrones & wings layer cleanly behind the gorilla torso; waist props attach inside chest before arms
        const behindCharacter = isSeatFurniture || kind === 'wings';
        if (isWaistObj) {
          this.boneContainers.chest.addChildAt(container, this.getChestInsertIndexBeforeArms());
        } else if (behindCharacter) {
          this.characterContainer.addChildAt(
            container,
            Math.min(2, this.characterContainer.children.length)
          );
        } else {
          this.characterContainer.addChild(container);
        }
        entry = { container, sprite, key };
        this.objectSprites.set(obj.id, entry);
      }

      // Swap in async external texture as soon as Image decode finishes
      const latestObjTex = obj.imageUrl ? this.getOrLoadTexture(obj.imageUrl) : null;
      const hasExternalObjTex = Boolean(latestObjTex && latestObjTex !== Texture.EMPTY);
      if (hasExternalObjTex && entry.sprite.texture !== latestObjTex) {
        entry.sprite.texture = latestObjTex!;
      }

      // Category-aware scale normalization so both procedural & AI-generated sprites fit Gurilai on the 3x pixel grid
      if (isVehicle) {
        const texW = Math.max(1, entry.sprite.texture.width);
        const texH = Math.max(1, entry.sprite.texture.height);
        const isAir = kind === 'airplane' || kind === 'helicopter';
        const maxWidthScale = (isAir ? 410 : isCabVehicle ? 328 : 178) / texW;
        const maxHeightScale = (isAir ? 230 : isCabVehicle ? 192 : 162) / texH;
        const fitScale = Math.min(maxWidthScale, maxHeightScale) * obj.scale;
        entry.sprite.scale.set(fitScale);
      } else if (hasExternalObjTex) {
        const texMax = Math.max(1, entry.sprite.texture.width, entry.sprite.texture.height);
        const desiredPx =
          isSeatFurniture
            ? 172
            : kind === 'wings'
              ? 212
              : isWaistObj
                ? 96
                : kind === 'laptop' || kind === 'guitar' || kind === 'umbrella'
                  ? 96
                  : 66;
        entry.sprite.scale.set((desiredPx / texMax) * obj.scale);
      } else {
        entry.sprite.scale.set(PIXEL_SCALE * obj.scale);
      }

      const sock = rig.getSocketWorldTransform(obj.socket);
      const objLower = obj.name.trim().toLowerCase();
      const isBall =
        kind === 'football' ||
        kind === 'volleyball' ||
        kind === 'basketball' ||
        objLower === 'ball' ||
        objLower === 'توپ' ||
        /\b(soccer|football|basketball|volleyball|sports\s+ball)\b|توپ\s*(فوتبال|والیبال|بسکتبال)/i.test(
          objLower
        );
      const isUprightHandheld =
        kind === 'wine_glass' ||
        kind === 'glass_cup' ||
        kind === 'coffee' ||
        kind === 'bottle' ||
        kind === 'trophy' ||
        kind === 'banana' ||
        kind === 'pizza' ||
        kind === 'microphone' ||
        kind === 'flower' ||
        kind === 'phone' ||
        kind === 'book' ||
        kind === 'camera' ||
        kind === 'umbrella' ||
        /\b(wine|glass|cup|mug|bottle|drink|coffee|tea|trophy|banana|pizza|phone|camera|umbrella)\b/i.test(obj.name) ||
        /(شراب|لیوان|فنجان|بطری|قهوه|چای|جام|موز|پیتزا|موبایل|گوشی|دوربین|چتر)/.test(obj.name);

      const throwFlight = this.throwFlights.get(obj.id);
      if (throwFlight?.launched) {
        entry.container.x = throwFlight.x;
        entry.container.y = throwFlight.y;
        entry.container.rotation = throwFlight.rot;
      } else if (isWaistObj) {
        this.hipSyncedContainers.set(entry.container, {
          baseRot: obj.rotation,
          pelvisYOffset: -12,
          userOffsetX: obj.offsetX,
          userOffsetY: obj.offsetY,
        });
      } else if (isVehicle) {
        const steerBounce = Math.sin(this.elapsedSec * 14) * 1.2;
        entry.container.x = obj.offsetX;
        entry.container.y = (isTwoWheel ? 14 : 10) + steerBounce + obj.offsetY;
        entry.container.rotation = obj.rotation;
      } else if (isSeatFurniture || isDeskOrPiano) {
        entry.container.x = obj.offsetX;
        entry.container.y = 6 + obj.offsetY;
        entry.container.rotation = obj.rotation;
      } else if ((obj.physicsMode === 'juggle' || juggleAction) && isBall && (juggleAction || obj.physicsMode === 'juggle')) {
        if (kind === 'volleyball' && volleyAction && !juggleAction) {
          // Animated volleyball volleying above Gurilai's arms/head
          const t = volleyAction.elapsedSec * volleyAction.speed;
          const arc = Math.abs(Math.sin(t * 3.1));
          entry.container.x = Math.sin(t * 1.55) * 34 + obj.offsetX;
          entry.container.y = -185 - arc * 68 + obj.offsetY;
          entry.container.rotation = t * 4.2 + obj.rotation;
        } else {
          // Synchronized foot keepy-uppy bounce
          const t = juggleAction ? juggleAction.elapsedSec * juggleAction.speed : this.elapsedSec;
          const cycle = (t * 2.0) % 1;
          const isRightTap = cycle < 0.5;
          const subPhase = isRightTap ? cycle * 2 : (cycle - 0.5) * 2;
          const rFoot = rig.getBoneTransform('right_foot');
          const lFoot = rig.getBoneTransform('left_foot');

          const activeFootX = isRightTap ? rFoot.worldX : lFoot.worldX;
          const activeFootY = isRightTap ? rFoot.worldY : lFoot.worldY;
          const otherFootX = isRightTap ? lFoot.worldX : rFoot.worldX;

          let bx: number;
          let by: number;
          if (subPhase < 0.5) {
            const fall = subPhase / 0.5;
            const prevMidX = (activeFootX + otherFootX) * 0.5;
            bx = prevMidX + (activeFootX - prevMidX) * fall;
            by = activeFootY - 6 - (1 - fall * fall) * 44;
          } else {
            const launch = (subPhase - 0.5) / 0.5;
            const nextMidX = (activeFootX + otherFootX) * 0.5;
            bx = activeFootX + (nextMidX - activeFootX) * launch;
            by = activeFootY - 6 - Math.sin(launch * Math.PI * 0.5) * 44;
          }

          entry.container.x = bx + obj.offsetX;
          entry.container.y = by + obj.offsetY;
          entry.container.rotation = t * 4.5 + obj.rotation;
        }
      } else if (isBall && kickAction) {
        const t = kickAction.elapsedSec * kickAction.speed;
        const arc = Math.abs(Math.sin(t * 3.8));
        entry.container.x = 34 + Math.sin(t * 1.9) * 18 + obj.offsetX;
        entry.container.y = -24 - arc * 52 + obj.offsetY;
        entry.container.rotation = t * 5 + obj.rotation;
      } else if (isBall && volleyAction) {
        const t = volleyAction.elapsedSec * volleyAction.speed;
        const arc = Math.abs(Math.sin(t * 3.1));
        entry.container.x = Math.sin(t * 1.55) * 34 + obj.offsetX;
        entry.container.y = -185 - arc * 68 + obj.offsetY;
        entry.container.rotation = t * 4.2 + obj.rotation;
      } else if (obj.physicsMode === 'head_balance') {
        entry.container.x = sock.x + obj.offsetX;
        entry.container.y = sock.y - 2 + obj.offsetY;
        entry.container.rotation = sock.rotation * 0.25 + Math.sin(this.elapsedSec * 5) * 0.08 + obj.rotation;
      } else if (isTypingLaptop && kind === 'laptop') {
        const rHand = rig.getBoneTransform('right_hand');
        const lHand = rig.getBoneTransform('left_hand');
        const midX = (rHand.worldX + lHand.worldX) * 0.5;
        const baseDeskY = -74;
        entry.container.x = midX + obj.offsetX;
        entry.container.y = baseDeskY + obj.offsetY;
        entry.container.rotation = obj.rotation;
      } else if (obj.physicsMode === 'ground') {
        entry.container.x = obj.socket === 'ground_front' ? obj.offsetX : sock.x + obj.offsetX;
        entry.container.y = kind === 'laptop' || kind === 'monitor' ? -94 + obj.offsetY : obj.offsetY;
        entry.container.rotation = obj.rotation;
      } else if (
        eatAction &&
        (obj.socket === 'right_hand_grip' || obj.socket === 'left_hand_grip')
      ) {
        const isRightGrip = obj.socket === 'right_hand_grip';
        entry.container.x = sock.x + (isRightGrip ? -2 : 2) + obj.offsetX;
        entry.container.y = sock.y - 6 + obj.offsetY;
        entry.container.rotation = (isRightGrip ? -0.25 : 0.25) + obj.rotation;
      } else if (isUprightHandheld && (obj.socket === 'right_hand_grip' || obj.socket === 'left_hand_grip')) {
        entry.container.x = sock.x + obj.offsetX;
        entry.container.y = sock.y - 8 + obj.offsetY;
        entry.container.rotation = Math.max(-0.28, Math.min(0.28, Math.sin(sock.rotation) * 0.22)) + obj.rotation;
      } else if (obj.boneId && obj.boneId !== 'root') {
        const bt = rig.getBoneTransform(obj.boneId);
        entry.container.x = bt.worldX + obj.offsetX;
        entry.container.y = bt.worldY + obj.offsetY;
        entry.container.rotation = bt.worldRotation + obj.rotation;
      } else {
        entry.container.x = sock.x + obj.offsetX;
        entry.container.y = sock.y + obj.offsetY;
        entry.container.rotation = sock.rotation + obj.rotation;
      }
    }

    // Draw/hide car seat headrests & backrest behind Gurilai when driving a car/truck
    this.vehicleBackrestGraphics.clear();
    if (hasCabVehicle) {
      this.vehicleBackrestGraphics.visible = true;
      this.vehicleBackrestGraphics.roundRect(-72, -162, 144, 152, 16).fill('#1E293B');
      this.vehicleBackrestGraphics.roundRect(-62, -150, 124, 132, 12).fill('#334155');
      this.vehicleBackrestGraphics.roundRect(-52, -186, 44, 28, 10).fill('#0F172A');
      this.vehicleBackrestGraphics.roundRect(8, -186, 44, 28, 10).fill('#0F172A');
    } else {
      this.vehicleBackrestGraphics.visible = false;
    }

    for (const [id, entry] of this.objectSprites.entries()) {
      if (!desired.has(id)) {
        this.hipSyncedContainers.delete(entry.container);
        entry.container.parent?.removeChild(entry.container);
        entry.container.destroy({ children: true });
        this.objectSprites.delete(id);
      }
    }
  }

  private getSocketBaseOffset(socket: AccessorySpec['socket']): { x: number; y: number } {
    switch (socket) {
      case 'eyes_bridge':
        return { x: 0, y: -63 };
      case 'head_top':
        return { x: 0, y: -115 };
      case 'neck':
        return { x: 0, y: -4 };
      case 'waist':
        return { x: 0, y: 36 };
      case 'left_wrist':
      case 'right_wrist':
        return { x: 0, y: -2 };
      case 'left_hand_grip':
      case 'right_hand_grip':
        return { x: 0, y: 8 };
      case 'chest_center':
        return { x: 0, y: -12 };
      case 'back_wings':
        return { x: 0, y: -16 };
      default:
        return { x: 0, y: 0 };
    }
  }

  private computeLiveWearOffset(
    id: string,
    name: string,
    socket: AccessorySpec['socket'],
    proceduralKind?: string
  ): { dx: number; dy: number; dRot: number; alpha: number } {
    const wear = this.animationController.getActiveWearState();
    if (!wear) return { dx: 0, dy: 0, dRot: 0, alpha: 1 };

    const target = (wear.target ?? '').toLowerCase();
    const idLow = id.toLowerCase();
    const nameLow = name.toLowerCase();
    const kindLow = (proceduralKind ?? '').toLowerCase();

    const matchesExplicit =
      Boolean(target) &&
      (idLow === target ||
        nameLow.includes(target) ||
        kindLow.includes(target) ||
        (/\b(glass|sunglass|shade)\b|عینک/.test(target) &&
          (socket === 'eyes_bridge' || /glass|shade|عینک/.test(`${nameLow} ${kindLow}`))) ||
        (/\b(hat|cap|crown|wig|helmet)\b|کلاه|تاج/.test(target) &&
          (socket === 'head_top' || /hat|cap|crown|wig|helmet|کلاه|تاج/.test(`${nameLow} ${kindLow}`))) ||
        (/\b(scarf|tie|bowtie|necklace)\b|شال|دستمال|کراوات|پاپیون|گردنبند/.test(target) &&
          socket === 'neck') ||
        (/\b(belt|waist|sash)\b|کمربند|کمر/.test(target) && socket === 'waist') ||
        (/\b(watch|bracelet|wrist)\b|ساعت|دستبند|مچ/.test(target) &&
          (socket === 'left_wrist' || socket === 'right_wrist')) ||
        (/\b(chest|badge|medal|pin)\b|سینه|نشان|مدال/.test(target) && socket === 'chest_center'));

    const matchesDefault =
      !target &&
      (socket === 'eyes_bridge' ||
        socket === 'head_top' ||
        socket === 'neck' ||
        socket === 'waist' ||
        socket === 'chest_center' ||
        socket === 'left_wrist' ||
        socket === 'right_wrist');

    if (!matchesExplicit && !matchesDefault) {
      return { dx: 0, dy: 0, dRot: 0, alpha: 1 };
    }

    const startDrop =
      socket === 'eyes_bridge'
        ? 98
        : socket === 'head_top'
          ? 142
          : socket === 'waist'
            ? -28
            : socket === 'chest_center'
              ? 36
              : socket === 'left_wrist' || socket === 'right_wrist'
                ? 24
                : 48;
    const p = wear.progress01;
    if (wear.action === 'wear') {
      if (p < 0.28) {
        const k = p / 0.28;
        const e = 0.5 - 0.5 * Math.cos(k * Math.PI);
        return {
          dx: 0,
          dy: startDrop * (1 - 0.08 * e),
          dRot: -0.14 * (1 - e),
          alpha: Math.min(1, 0.35 + 0.65 * e),
        };
      }
      if (p < 0.76) {
        const k = (p - 0.28) / 0.48;
        const e = 0.5 - 0.5 * Math.cos(k * Math.PI);
        return {
          dx: 0,
          dy: startDrop * 0.92 * (1 - e),
          dRot: -0.04 * (1 - e),
          alpha: 1,
        };
      }
      // Subtle crisp settle click on eyes/head
      const settle = Math.sin(((p - 0.76) / 0.24) * Math.PI);
      return { dx: 0, dy: -2 * settle, dRot: 0, alpha: 1 };
    }

    // remove_wearable reverse motion
    if (p < 0.24) {
      return { dx: 0, dy: -4 * (p / 0.24), dRot: 0, alpha: 1 };
    }
    if (p < 0.78) {
      const k = (p - 0.24) / 0.54;
      const e = 0.5 - 0.5 * Math.cos(k * Math.PI);
      return {
        dx: 0,
        dy: startDrop * e,
        dRot: 0.12 * e,
        alpha: 1,
      };
    }
    const fade = Math.max(0.15, 1 - (p - 0.78) / 0.22);
    return { dx: 0, dy: startDrop + 12 * ((p - 0.78) / 0.22), dRot: 0.12, alpha: fade };
  }

  private isWingArticulatedItem(name: string, socket: string, proceduralKind?: string): boolean {
    const isBackpack =
      (proceduralKind ?? '').includes('backpack') ||
      /\b(backpack|rucksack|knapsack|school\s*bag|daypack|jetpack)\b|کوله|کیف\s*پشتی/i.test(name);
    if (isBackpack) return false;
    return (
      socket === 'back_wings' ||
      (proceduralKind ?? '').includes('wing') ||
      /\b(wing|wings)\b|(?:^|[\s،,.])بال(?:های|‌ها|های|ها|\s*(?:فرشته|اژدها|پرنده|ربات|مکانیک|آهنی)|[\s،,.]|$)/i.test(
        name
      )
    );
  }

  private computeAllArticulatedPoses(
    state: CharacterState,
    transforms: Record<BoneId, BoneTransformState>
  ): Map<
    string,
    {
      kind: 'object' | 'accessory';
      id: string;
      name: string;
      proceduralKind?: string;
      isWing: boolean;
      spec: ArticulatedAssetSpec;
      socket: AccessorySpec['socket'];
      boneId: BoneId;
      offsetX: number;
      offsetY: number;
      rotation: number;
      coordScale: number;
      partWorld: Map<string, { x: number; y: number; rot: number }>;
      ikTargets: IKTarget[];
    }
  > {
    const out = new Map<
      string,
      {
        kind: 'object' | 'accessory';
        id: string;
        name: string;
        proceduralKind?: string;
        isWing: boolean;
        spec: ArticulatedAssetSpec;
        socket: AccessorySpec['socket'];
        boneId: BoneId;
        offsetX: number;
        offsetY: number;
        rotation: number;
        coordScale: number;
        partWorld: Map<string, { x: number; y: number; rot: number }>;
        ikTargets: IKTarget[];
      }
    >();

    const evaluateItem = (
      kind: 'object' | 'accessory',
      id: string,
      name: string,
      proceduralKind: string | undefined,
      spec: ArticulatedAssetSpec,
      socket: AccessorySpec['socket'],
      boneId: BoneId,
      offsetX: number,
      offsetY: number,
      itemScale: number,
      itemRotation: number
    ) => {
      const isWing = this.isWingArticulatedItem(name, socket, proceduralKind);
      const isSocketed =
        !isWing &&
        (spec.anchorMode === 'socket' ||
          (socket !== 'ground_front' && socket !== 'scene_foreground' && socket !== 'scene_seat'));
      const isHeadTop = isSocketed && socket === 'head_top';
      const isHalo = proceduralKind === 'halo' || /\bhalo\b|هاله/i.test(name);
      const isWig =
        (proceduralKind ?? '').includes('wig') || /\bwig\b|کلاه\s*گیس|کلاه‌گیس/i.test(name);
      const isFingerBone = /_(thumb|index|middle|ring|pinky)$/.test(boneId);

      let coordScale = spec.defaultScale * itemScale;
      if (isWing) {
        let maxWingSpanPx = 0;
        for (const p of spec.parts) {
          maxWingSpanPx = Math.max(
            maxWingSpanPx,
            Math.max(p.width, p.height) * PIXEL_SCALE * coordScale
          );
        }
        if (maxWingSpanPx > 0 && maxWingSpanPx < 192) {
          coordScale *= Math.min(2.3, 200 / maxWingSpanPx);
        }
      } else if (isFingerBone && spec.parts.length > 0) {
        let maxDimPx = 0;
        for (const p of spec.parts) {
          const b = computeArticulatedPartPixelBounds(p);
          maxDimPx = Math.max(maxDimPx, Math.max(b.contentW, b.contentH) * PIXEL_SCALE * coordScale);
        }
        if (maxDimPx > 20) {
          coordScale *= Math.max(0.32, 16 / maxDimPx);
        } else if (maxDimPx > 0 && maxDimPx < 11) {
          coordScale *= Math.min(1.8, 14 / maxDimPx);
        }
      } else if (isHeadTop && !isHalo && spec.parts.length > 0) {
        const isHeadphones =
          (proceduralKind ?? '').includes('headphone') ||
          /\b(headphone|headphones|headset|earmuffs)\b|هدفون|هدست/i.test(name);
        let minHW = Infinity;
        let maxHW = -Infinity;
        for (const p of spec.parts) {
          const b = computeArticulatedPartPixelBounds(p);
          const halfW = (b.contentW * PIXEL_SCALE * coordScale) * 0.5;
          const cx = p.x * coordScale;
          minHW = Math.min(minHW, cx - halfW);
          maxHW = Math.max(maxHW, cx + halfW);
        }
        const totalHeadwearW = Math.max(16, maxHW - minHW);
        const minTargetW = isWig ? 124 : isHeadphones ? 114 : 76;
        const idealTargetW = isWig ? 138 : isHeadphones ? 128 : 86;
        const maxTargetW = isWig ? 156 : isHeadphones ? 148 : 118;
        const maxAllowedW = isWig ? 146 : isHeadphones ? 136 : 108;
        if (totalHeadwearW < minTargetW) {
          coordScale *= Math.min(2.2, idealTargetW / totalHeadwearW);
        } else if (totalHeadwearW > maxTargetW) {
          coordScale *= Math.max(0.55, maxAllowedW / totalHeadwearW);
        }
      } else if (!isSocketed) {
        coordScale *= computeHeroObjectScaleMultiplier(name, proceduralKind, spec.parts, coordScale);
      }

      const partMap = new Map<string, ArticulatedAssetPart>();
      for (const p of spec.parts) partMap.set(p.id, p);

      const orderedParts: ArticulatedAssetPart[] = [];
      const visited = new Set<string>();
      const visiting = new Set<string>();
      const visit = (p: ArticulatedAssetPart) => {
        if (visited.has(p.id) || visiting.has(p.id)) return;
        visiting.add(p.id);
        if (p.parentPartId && partMap.has(p.parentPartId)) {
          visit(partMap.get(p.parentPartId)!);
        }
        visiting.delete(p.id);
        visited.add(p.id);
        orderedParts.push(p);
      };
      for (const p of spec.parts) visit(p);

      const partWorld = new Map<string, { x: number; y: number; rot: number }>();
      const ikTargets: IKTarget[] = [];
      const sockOff = isFingerBone
        ? { x: 0, y: 6 }
        : isSocketed
          ? this.getSocketBaseOffset(socket)
          : { x: 0, y: 0 };
      if (isHeadTop) {
        sockOff.y = isHalo ? -142 : isWig ? -98 : -112;
      }
      const chestT = transforms.chest;
      const isHandGrip = socket === 'left_hand_grip' || socket === 'right_hand_grip';
      const isUprightProp =
        isHandGrip &&
        (/\b(flower|rose|bouquet|wine|glass|goblet|cup|mug|bottle|trophy|sword|torch|candle|umbrella|drink|coffee|tea)\b/i.test(
          name
        ) ||
          /(گل|دسته|شراب|لیوان|فنجان|بطری|جام|شمشیر|شمع|چتر|قهوه|چای)/.test(name));
      const isAimedHorizontalProp =
        isHandGrip &&
        (proceduralKind === 'gun' ||
          /\b(gun|pistol|rifle|blaster|revolver|handgun|weapon|flashlight|megaphone)\b|تفنگ|کلت|اسلحه/i.test(
            name
          ));
      const boneWorldRot = transforms[boneId]?.worldRotation ?? 0;

      for (const p of orderedParts) {
        let dx = 0;
        let dy = 0;
        let dRot = 0;
        const m = p.motion;
        if (m) {
          const phase = m.phase ?? 0;
          const speed = m.speed ?? 4;
          const amp = m.amplitude ?? 0.3;
          switch (m.type) {
            case 'spin':
              dRot = speed * this.elapsedSec + phase;
              break;
            case 'oscillate':
              dRot = Math.sin(this.elapsedSec * speed + phase) * amp;
              break;
            case 'flap':
              dRot = Math.sin(this.elapsedSec * speed + phase) * amp;
              dy = Math.cos(this.elapsedSec * speed + phase) * 2;
              break;
            case 'pedal_orbit': {
              const rx = (m.radiusX ?? 8) * coordScale;
              const ry = (m.radiusY ?? 11) * coordScale;
              const ang = this.elapsedSec * speed + phase;
              dx = Math.cos(ang) * rx;
              dy = Math.sin(ang) * ry;
              break;
            }
            case 'follow_character_bone': {
              const targetBone = m.boneId ? transforms[m.boneId] : undefined;
              if (targetBone) {
                dRot = targetBone.localRotation * amp;
              }
              break;
            }
            default:
              break;
          }
        } else if (isWing) {
          const isLeftWingPart = p.x < 0 || /left|چپ/i.test(p.id);
          const wingBeat = Math.sin(this.elapsedSec * 3.4) * 0.14;
          dRot = isLeftWingPart ? wingBeat : -wingBeat;
        }

        let localX = p.x * coordScale + dx;
        let localY = p.y * coordScale + dy;
        const localRot = p.rotation + dRot;

        let wx: number;
        let wy: number;
        let wRot: number;

        const throwFlight = kind === 'object' ? this.throwFlights.get(id) : undefined;
        if (throwFlight?.launched && !isWing) {
          const fCos = Math.cos(throwFlight.rot);
          const fSin = Math.sin(throwFlight.rot);
          if (p.parentPartId && partWorld.has(p.parentPartId)) {
            const parentW = partWorld.get(p.parentPartId)!;
            const pCos = Math.cos(parentW.rot);
            const pSin = Math.sin(parentW.rot);
            wx = parentW.x + (localX * pCos - localY * pSin);
            wy = parentW.y + (localX * pSin + localY * pCos);
            wRot = parentW.rot + localRot;
          } else {
            wx = throwFlight.x + (localX * fCos - localY * fSin);
            wy = throwFlight.y + (localX * fSin + localY * fCos);
            wRot = throwFlight.rot + localRot;
          }
        } else if (p.parentPartId && partWorld.has(p.parentPartId)) {
          const parentW = partWorld.get(p.parentPartId)!;
          const cos = Math.cos(parentW.rot);
          const sin = Math.sin(parentW.rot);
          wx = parentW.x + (localX * cos - localY * sin);
          wy = parentW.y + (localX * sin + localY * cos);
          wRot = parentW.rot + localRot;
        } else if (isWing && chestT) {
          // Anchor large wings squarely onto upper back shoulder blades behind arms/head
          if (spec.anchorMode !== 'socket' && localY < -80) {
            localY += 155;
          }
          const isLeftWingPart = localX < 0 || /left|چپ/i.test(p.id);
          localX = isLeftWingPart ? Math.min(-14, localX) : Math.max(14, localX);
          localY = Math.max(-32, Math.min(24, localY - 12));
          const cos = Math.cos(chestT.worldRotation);
          const sin = Math.sin(chestT.worldRotation);
          const ox = localX + offsetX;
          const oy = localY + offsetY;
          wx = chestT.worldX + (ox * cos - oy * sin);
          wy = chestT.worldY + (ox * sin + oy * cos);
          wRot = chestT.worldRotation + itemRotation + localRot;
        } else if (isSocketed) {
          if (isHeadTop) {
            // Keep crowns & hats seated squarely on cranium even if LLM specified large Y offsets
            localX = Math.max(-20, Math.min(20, localX));
            localY = Math.max(-24, Math.min(10, localY));
          } else if (socket === 'waist') {
            localY = Math.max(-18, Math.min(18, localY));
          } else if (socket === 'neck') {
            localX = Math.max(-20, Math.min(20, localX));
            localY = Math.max(-12, Math.min(26, localY));
          } else if (socket === 'chest_center') {
            localX = Math.max(-24, Math.min(24, localX));
            localY = Math.max(-18, Math.min(26, localY));
          }
          const wearOff =
            kind === 'accessory'
              ? this.computeLiveWearOffset(id, name, socket, proceduralKind)
              : { dx: 0, dy: 0, dRot: 0, alpha: 1 };
          wx = sockOff.x + offsetX + localX + wearOff.dx;
          wy = sockOff.y + offsetY + localY + wearOff.dy;
          wRot = isAimedHorizontalProp
            ? itemRotation + localRot + wearOff.dRot - boneWorldRot * 0.88
            : isUprightProp
              ? itemRotation + localRot + wearOff.dRot - boneWorldRot * 0.82
              : itemRotation + localRot + wearOff.dRot;
        } else {
          const cos = Math.cos(itemRotation);
          const sin = Math.sin(itemRotation);
          wx = offsetX + (localX * cos - localY * sin);
          wy = offsetY + (localX * sin + localY * cos);
          wRot = itemRotation + localRot;
        }

        partWorld.set(p.id, { x: wx, y: wy, rot: wRot });

        if (!isSocketed && !isWing && p.ikGrips && p.ikGrips.length > 0) {
          const cos = Math.cos(wRot);
          const sin = Math.sin(wRot);
          for (const grip of p.ikGrips) {
            const gx = grip.offsetX * coordScale;
            const gy = grip.offsetY * coordScale;
            let rawX = wx + (gx * cos - gy * sin);
            let rawY = wy + (gx * sin + gy * cos);
            // Keep IK hand/foot grips within Gurilai's anatomical reach even when vehicle body scales up
            if (grip.chain === 'left_arm') {
              rawX = Math.max(-76, Math.min(-14, rawX));
              rawY = Math.max(-195, Math.min(-52, rawY));
            } else if (grip.chain === 'right_arm') {
              rawX = Math.max(14, Math.min(76, rawX));
              rawY = Math.max(-195, Math.min(-52, rawY));
            } else if (grip.chain === 'left_leg') {
              rawX = Math.max(-52, Math.min(-14, rawX));
              rawY = Math.max(-64, Math.min(-4, rawY));
            } else if (grip.chain === 'right_leg') {
              rawX = Math.max(14, Math.min(52, rawX));
              rawY = Math.max(-64, Math.min(-4, rawY));
            }
            ikTargets.push({
              chain: grip.chain,
              targetX: rawX,
              targetY: rawY,
              weight: grip.weight ?? 1,
              bendDirection:
                grip.bendDirection ??
                (grip.chain === 'left_arm' || grip.chain === 'left_leg' ? 1 : -1),
            });
          }
        }
      }

      out.set(`${kind}:${id}`, {
        kind,
        id,
        name,
        proceduralKind,
        isWing,
        spec,
        socket,
        boneId,
        offsetX,
        offsetY,
        rotation: itemRotation,
        coordScale,
        partWorld,
        ikTargets,
      });
    };

    for (const acc of state.accessories) {
      if (!acc.visible || !acc.articulatedAsset || acc.articulatedAsset.parts.length === 0) continue;
      evaluateItem(
        'accessory',
        acc.id,
        acc.name,
        acc.proceduralKind,
        acc.articulatedAsset,
        acc.socket,
        acc.boneId,
        acc.offsetX,
        acc.offsetY,
        acc.scale,
        acc.rotation
      );
    }

    for (const obj of state.objects) {
      if (!obj.visible || !obj.articulatedAsset || obj.articulatedAsset.parts.length === 0) continue;
      const fallbackBone: BoneId =
        obj.socket === 'head_top' || obj.socket === 'eyes_bridge' || obj.socket === 'mouth_target'
          ? 'head'
          : obj.socket === 'neck'
            ? 'neck'
            : obj.socket === 'chest_center' || obj.socket === 'back_wings'
              ? 'chest'
              : obj.socket === 'waist' || obj.socket === 'scene_seat'
                ? 'pelvis'
                : obj.socket === 'left_wrist'
                  ? 'left_wrist'
                  : obj.socket === 'right_wrist'
                    ? 'right_wrist'
                    : obj.socket === 'left_hand_grip'
                      ? 'left_hand'
                      : obj.socket === 'right_hand_grip'
                        ? 'right_hand'
                        : 'root';
      evaluateItem(
        'object',
        obj.id,
        obj.name,
        obj.proceduralKind,
        obj.articulatedAsset,
        obj.socket,
        obj.boneId ?? fallbackBone,
        obj.offsetX,
        obj.offsetY,
        obj.scale,
        obj.rotation
      );
    }

    return out;
  }

  private computeFrontAssetZIndex(
    proceduralKind: string | undefined,
    name: string,
    worldY: number
  ): number {
    const key = `${proceduralKind ?? ''} ${name}`.toLowerCase();
    if (/\b(desk|table|piano|chair|sofa|couch|throne|chalkboard)\b|میز|پیانو|صندلی|مبل|کاناپه|تخت/.test(key)) {
      return 10;
    }
    if (/\b(car|truck|ambulance|train|airplane|helicopter|bicycle|motorcycle|boat|rocket)\b|ماشین|کامیون|امبولانس|قطار|هواپیما|هلیکوپتر|دوچرخه|موتور|کشتی|موشک/.test(key)) {
      return 20;
    }
    if (/\b(monitor|display|screen|tv)\b|مانیتور|نمایشگر/.test(key)) {
      return 32;
    }
    if (/\b(laptop|macbook|notebook)\b|لپ.?تاپ|لپتاپ/.test(key)) {
      return 35;
    }
    if (worldY <= -70) {
      return 38;
    }
    return 25;
  }

  private syncArticulatedAssets(
    _state: CharacterState,
    transforms: Record<BoneId, BoneTransformState>,
    poses: ReturnType<GurilaiRenderer['computeAllArticulatedPoses']>
  ): void {
    const desired = new Set<string>();

    for (const [assetKey, pose] of poses.entries()) {
      desired.add(assetKey);
      const isSocketed =
        !pose.isWing &&
        (pose.spec.anchorMode === 'socket' ||
          (pose.socket !== 'ground_front' &&
            pose.socket !== 'scene_foreground' &&
            pose.socket !== 'scene_seat'));
      const isHeadTop = isSocketed && pose.socket === 'head_top';
      const isHalo = pose.proceduralKind === 'halo' || /\bhalo\b|هاله/i.test(pose.name);

      const specKey = JSON.stringify({
        parts: pose.spec.parts.map((p) => ({
          id: p.id,
          layer: pose.isWing ? 'behind_character' : isSocketed ? 'with_socket' : p.layer,
          width: p.width,
          height: p.height,
          pivotX: p.pivotX,
          pivotY: p.pivotY,
          outline: p.outline,
          outlineColor: p.outlineColor,
          shapes: p.shapes,
        })),
        anchorMode: isSocketed ? 'socket' : pose.spec.anchorMode,
        boneId: pose.boneId,
        isWing: pose.isWing,
        socket: pose.socket,
      });

      let record = this.articulatedAssets.get(assetKey);
      if (!record || record.specKey !== specKey) {
        if (record) {
          for (const pe of record.parts.values()) {
            this.hipSyncedContainers.delete(pe.container);
            pe.container.parent?.removeChild(pe.container);
            pe.container.destroy({ children: true });
          }
        }
        const partsMap = new Map<
          string,
          { part: ArticulatedAssetPart; container: Container; sprite: Sprite }
        >();
        for (const p of pose.spec.parts) {
          const effectiveLayer = pose.isWing
            ? 'behind_character'
            : isSocketed
              ? 'with_socket'
              : p.layer;
          const tex = buildArticulatedPartTexture(p);
          const container = new Container();
          container.eventMode = 'static';
          container.cursor = 'grab';
          const sprite = new Sprite(tex);

          const isWigPart =
            (pose.proceduralKind ?? '').includes('wig') ||
            /\bwig\b|کلاه\s*گیس|کلاه‌گیس/i.test(pose.name);
          if (isHeadTop && !isHalo && !isWigPart && !p.parentPartId) {
            const b = computeArticulatedPartPixelBounds(p);
            const autoPivotX = ((b.minX + b.maxX + 1) * 0.5) / Math.max(1, b.width);
            const autoPivotY = (b.maxY + 0.5) / Math.max(1, b.height);
            sprite.anchor.set(autoPivotX, autoPivotY);
          } else {
            sprite.anchor.set(p.pivotX ?? 0.5, p.pivotY ?? 0.5);
          }
          container.addChild(sprite);

          container.on('pointerdown', (e) => {
            e.stopPropagation();
            const current =
              pose.kind === 'object'
                ? this.core.getState().objects.find((item) => item.id === pose.id)
                : this.core.getState().accessories.find((item) => item.id === pose.id);
            if (!current) return;
            const liveTransforms = this.animationController.getBoneTransforms();
            const parentRot =
              !pose.isWing && isSocketed && current.boneId && liveTransforms[current.boneId]
                ? liveTransforms[current.boneId].worldRotation
                : 0;
            container.cursor = 'grabbing';
            this.dragState = {
              kind: pose.kind,
              id: pose.id,
              startGlobalX: e.global.x,
              startGlobalY: e.global.y,
              startOffsetX: current.offsetX,
              startOffsetY: current.offsetY,
              parentRotation: parentRot,
            };
          });

          if (effectiveLayer === 'behind_character') {
            container.zIndex = /chair|sofa|throne|chalkboard/i.test(pose.proceduralKind || pose.name) ? 10 : 20;
            this.behindAssetsContainer.addChild(container);
          } else if (effectiveLayer === 'between_legs' && this.betweenLegsContainer.parent) {
            this.betweenLegsContainer.addChild(container);
          } else if (effectiveLayer === 'with_socket') {
            if (pose.socket === 'waist') {
              this.boneContainers.chest.addChildAt(container, this.getChestInsertIndexBeforeArms());
            } else {
              const parentBone = this.boneContainers[pose.boneId] ?? this.boneContainers.head;
              parentBone.addChild(container);
            }
          } else {
            container.zIndex = this.computeFrontAssetZIndex(pose.proceduralKind, pose.name, p.y);
            this.frontAssetsContainer.addChild(container);
          }

          partsMap.set(p.id, { part: { ...p, layer: effectiveLayer }, container, sprite });
        }

        record = { specKey, parts: partsMap };
        this.articulatedAssets.set(assetKey, record);
      }

      const pelvisT = transforms.pelvis;
      const texScale = PIXEL_SCALE * pose.coordScale;
      const activeThrow = pose.kind === 'object' ? this.throwFlights.get(pose.id) : undefined;
      const wearAlpha =
        pose.kind === 'accessory'
          ? this.computeLiveWearOffset(pose.id, pose.name, pose.socket, pose.proceduralKind).alpha
          : 1;
      for (const [partId, pe] of record.parts.entries()) {
        const wPose = pose.partWorld.get(partId);
        if (!wPose) continue;
        pe.sprite.scale.set(texScale);
        pe.container.alpha = wearAlpha;
        if (pe.part.layer === 'in_front_of_character') {
          pe.container.zIndex = this.computeFrontAssetZIndex(pose.proceduralKind, pose.name, wPose.y);
        }
        if (activeThrow?.launched && isSocketed) {
          // Convert character-space flight pose back into the socket parent bone's local coordinates
          const boneT = transforms[pose.boneId] ?? pelvisT;
          if (boneT) {
            const dx = wPose.x - boneT.worldX;
            const dy = wPose.y - boneT.worldY;
            const bCos = Math.cos(-boneT.worldRotation);
            const bSin = Math.sin(-boneT.worldRotation);
            pe.container.x = (dx * bCos - dy * bSin) / Math.max(0.25, boneT.scaleX);
            pe.container.y = (dx * bSin + dy * bCos) / Math.max(0.25, boneT.scaleY);
            pe.container.rotation = wPose.rot - boneT.worldRotation;
          }
        } else if (pe.part.layer === 'between_legs' && !isSocketed && pelvisT) {
          // Convert character-space world pose into pelvis-local coords so it stays grounded while rendering between legs and torso
          const dx = wPose.x - pelvisT.worldX;
          const dy = wPose.y - pelvisT.worldY;
          const cos = Math.cos(-pelvisT.worldRotation);
          const sin = Math.sin(-pelvisT.worldRotation);
          pe.container.x = dx * cos - dy * sin;
          pe.container.y = dx * sin + dy * cos;
          pe.container.rotation = wPose.rot - pelvisT.worldRotation;
        } else if (pe.part.layer === 'with_socket' && pose.socket === 'waist') {
          this.hipSyncedContainers.set(pe.container, {
            baseRot: wPose.rot,
            pelvisYOffset: -12,
            userOffsetX: pose.offsetX,
            userOffsetY: pose.offsetY,
          });
        } else {
          pe.container.x = wPose.x;
          pe.container.y = wPose.y;
          pe.container.rotation = wPose.rot;
        }
      }
    }

    for (const [assetKey, record] of this.articulatedAssets.entries()) {
      if (!desired.has(assetKey)) {
        for (const pe of record.parts.values()) {
          this.hipSyncedContainers.delete(pe.container);
          pe.container.parent?.removeChild(pe.container);
          pe.container.destroy({ children: true });
        }
        this.articulatedAssets.delete(assetKey);
      }
    }
  }

  private drawDashedLine(
    g: Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    width = 1.2,
    alpha = 0.75,
    dash = 4,
    gap = 3
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const step = Math.max(2, dash + gap);
    const maxSegments = Math.min(64, Math.ceil(len / step));
    const ux = dx / len;
    const uy = dy / len;
    for (let i = 0; i < maxSegments; i++) {
      const start = i * step;
      if (start >= len) break;
      const end = Math.min(len, start + dash);
      g.moveTo(x1 + ux * start, y1 + uy * start)
        .lineTo(x1 + ux * end, y1 + uy * end)
        .stroke({ width, color, alpha });
    }
  }

  private drawDiamondMarker(
    g: Graphics,
    x: number,
    y: number,
    size: number,
    fillColor: string,
    strokeColor = '#FFFFFF',
    alpha = 0.9
  ): void {
    g.poly([x, y - size, x + size, y, x, y + size, x - size, y])
      .fill({ color: fillColor, alpha })
      .stroke({ width: 1.2, color: strokeColor, alpha });
  }

  private drawOrientedRigBox(
    g: Graphics,
    sprite: Sprite,
    color: string,
    width = 1.2,
    alpha = 0.76
  ): { pivotX: number; pivotY: number; radius: number } | null {
    const pivotLocal = this.stageRoot.toLocal({ x: 0, y: 0 }, sprite);
    const tex = sprite.texture;
    if (!tex || tex === Texture.EMPTY || tex.width <= 1 || tex.height <= 1) {
      return { pivotX: pivotLocal.x, pivotY: pivotLocal.y, radius: 10 };
    }

    const w = tex.width;
    const h = tex.height;
    const ax = sprite.anchor.x;
    const ay = sprite.anchor.y;
    const tl = this.stageRoot.toLocal({ x: -ax * w, y: -ay * h }, sprite);
    const tr = this.stageRoot.toLocal({ x: (1 - ax) * w, y: -ay * h }, sprite);
    const br = this.stageRoot.toLocal({ x: (1 - ax) * w, y: (1 - ay) * h }, sprite);
    const bl = this.stageRoot.toLocal({ x: -ax * w, y: (1 - ay) * h }, sprite);

    g.poly([tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y]).stroke({
      width,
      color,
      alpha,
    });

    // Draw crisp pivot crosshair inside bounding frame
    const cross = 4;
    g.moveTo(pivotLocal.x - cross, pivotLocal.y)
      .lineTo(pivotLocal.x + cross, pivotLocal.y)
      .stroke({ width: 1.2, color, alpha: 0.95 });
    g.moveTo(pivotLocal.x, pivotLocal.y - cross)
      .lineTo(pivotLocal.x, pivotLocal.y + cross)
      .stroke({ width: 1.2, color, alpha: 0.95 });

    const edgeW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
    const edgeH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
    return {
      pivotX: pivotLocal.x,
      pivotY: pivotLocal.y,
      radius: Math.max(8, Math.min(edgeW, edgeH) * 0.45),
    };
  }

  private drawDeformableWingRig(
    g: Graphics,
    handle: DeformableWingMeshHandle,
    bonePt: { x: number; y: number },
    color: string
  ): void {
    const posBuffer = handle.mesh.geometry.getBuffer('aPosition');
    const data = posBuffer.data as Float32Array;
    const { verticesX, verticesY, side } = handle;
    const rootIx = side === 'left' ? verticesX - 1 : 0;

    const ptAt = (ix: number, iy: number) => {
      const idx = (iy * verticesX + ix) * 2;
      return this.stageRoot.toLocal({ x: data[idx], y: data[idx + 1] }, handle.mesh);
    };

    // Draw feather spar rows (leading edge, mid spar, trailing edge)
    for (const iy of [0, Math.floor(verticesY / 2), verticesY - 1]) {
      let prev = ptAt(0, iy);
      for (let ix = 1; ix < verticesX; ix++) {
        const cur = ptAt(ix, iy);
        g.moveTo(prev.x, prev.y)
          .lineTo(cur.x, cur.y)
          .stroke({ width: iy === 0 ? 1.6 : 1.1, color, alpha: iy === 0 ? 0.9 : 0.6 });
        prev = cur;
      }
    }

    // Draw vertical feather ribs along span
    for (let ix = 0; ix < verticesX; ix += 2) {
      let prev = ptAt(ix, 0);
      for (let iy = 1; iy < verticesY; iy++) {
        const cur = ptAt(ix, iy);
        g.moveTo(prev.x, prev.y)
          .lineTo(cur.x, cur.y)
          .stroke({ width: 1, color, alpha: 0.48 });
        prev = cur;
      }
    }

    // Draw shoulder-blade root anchor spine
    const rootTop = ptAt(rootIx, 0);
    const rootBot = ptAt(rootIx, verticesY - 1);
    g.moveTo(rootTop.x, rootTop.y)
      .lineTo(rootBot.x, rootBot.y)
      .stroke({ width: 2.2, color: '#FDE68A', alpha: 0.95 });
    const rootMidX = (rootTop.x + rootBot.x) * 0.5;
    const rootMidY = (rootTop.y + rootBot.y) * 0.5;
    this.drawDashedLine(g, bonePt.x, bonePt.y, rootMidX, rootMidY, '#FDE68A', 1.3, 0.85, 3, 3);
    this.drawDiamondMarker(g, rootMidX, rootMidY, 4.5, color);
  }

  private drawArticulatedMotionGizmo(
    g: Graphics,
    part: ArticulatedAssetPart,
    pivotPt: { x: number; y: number },
    radius: number,
    coordScale: number,
    transforms: Record<BoneId, BoneTransformState>,
    charOriginX: number,
    charOriginY: number,
    color: string
  ): void {
    const m = part.motion;
    if (!m) return;
    if (m.type === 'spin') {
      const r = Math.max(10, Math.min(24, radius * 0.75));
      const speed = m.speed ?? 4;
      const phase = m.phase ?? 0;
      const ang = speed * this.elapsedSec + phase;
      g.circle(pivotPt.x, pivotPt.y, r).stroke({ width: 1.2, color, alpha: 0.75 });
      g.moveTo(pivotPt.x, pivotPt.y)
        .lineTo(pivotPt.x + Math.cos(ang) * r, pivotPt.y + Math.sin(ang) * r)
        .stroke({ width: 1.6, color: '#FFFFFF', alpha: 0.85 });
    } else if (m.type === 'oscillate' || m.type === 'flap') {
      const r = Math.max(12, Math.min(26, radius * 0.8));
      const amp = Math.max(0.25, m.amplitude ?? 0.35);
      g.arc(pivotPt.x, pivotPt.y, r, -amp - Math.PI * 0.5, amp - Math.PI * 0.5).stroke({
        width: 1.3,
        color,
        alpha: 0.75,
      });
    } else if (m.type === 'pedal_orbit') {
      const rx = Math.max(6, (m.radiusX ?? 8) * coordScale);
      const ry = Math.max(6, (m.radiusY ?? 11) * coordScale);
      g.ellipse(pivotPt.x, pivotPt.y, rx, ry).stroke({ width: 1.2, color, alpha: 0.7 });
    } else if (m.type === 'follow_character_bone' && m.boneId && transforms[m.boneId]) {
      const bt = transforms[m.boneId];
      this.drawDashedLine(
        g,
        charOriginX + bt.worldX,
        charOriginY + bt.worldY,
        pivotPt.x,
        pivotPt.y,
        color,
        1.2,
        0.75
      );
    }
  }

  private drawDebugOverlay(
    state: CharacterState,
    transforms: Record<BoneId, BoneTransformState>,
    articulatedPoses: ReturnType<GurilaiRenderer['computeAllArticulatedPoses']>
  ): void {
    const g = this.debugGraphics;
    g.clear();

    const defs = this.animationController.rig.getDefinitions();
    const rig = this.animationController.rig;
    const charOriginX = this.characterContainer.x;
    const charOriginY = this.characterContainer.y;

    const boneStagePos = (boneId: BoneId): { x: number; y: number } => {
      const bt = transforms[boneId] ?? transforms.pelvis;
      return {
        x: charOriginX + (bt?.worldX ?? 0),
        y: charOriginY + (bt?.worldY ?? 0),
      };
    };

    const socketStagePos = (socket: AccessorySpec['socket'], fallbackBoneId: BoneId): { x: number; y: number } => {
      if (socket === 'ground_front' || socket === 'scene_foreground' || socket === 'scene_seat') {
        const rootPos = boneStagePos('root');
        return { x: rootPos.x, y: charOriginY };
      }
      if (socket === 'waist') {
        return boneStagePos('pelvis');
      }
      const sock = rig.getSocketWorldTransform(socket);
      if (sock) {
        return { x: charOriginX + sock.x, y: charOriginY + sock.y };
      }
      return boneStagePos(fallbackBoneId);
    };

    // 1. Clothing Rig (Pink #F472B6): bound garment silhouettes, pivots, and bone connectors
    const CLOTHING_COLOR = '#F472B6';
    for (const [key, container] of this.outfitContainers.entries()) {
      const meta = this.outfitRigMeta.get(key);
      const sprite = container.children.find((ch): ch is Sprite => ch instanceof Sprite);
      if (!sprite) continue;
      const box = this.drawOrientedRigBox(
        g,
        sprite,
        CLOTHING_COLOR,
        meta?.isHelperCap ? 0.9 : 1.25,
        meta?.isHelperCap ? 0.42 : 0.78
      );
      if (!box) continue;

      if (meta) {
        const bonePt = boneStagePos(meta.boneId);
        const dist = Math.hypot(box.pivotX - bonePt.x, box.pivotY - bonePt.y);
        if (dist > 4) {
          this.drawDashedLine(
            g,
            bonePt.x,
            bonePt.y,
            box.pivotX,
            box.pivotY,
            CLOTHING_COLOR,
            1.1,
            meta.isHelperCap ? 0.45 : 0.75,
            3,
            3
          );
        }
        if (!meta.isHelperCap) {
          g.rect(box.pivotX - 3, box.pivotY - 3, 6, 6)
            .fill({ color: CLOTHING_COLOR, alpha: 0.92 })
            .stroke({ width: 1, color: '#FFFFFF', alpha: 0.9 });
        }
      }
    }

    // 2. Gurilai 50-Bone Skeleton (Sky #38BDF8 + Yellow #FACC15 joints)
    for (const id of BONE_IDS) {
      const def = defs[id];
      const t = transforms[id];
      if (!def || !t) continue;
      const isFinger =
        id.endsWith('_thumb') ||
        id.endsWith('_index') ||
        id.endsWith('_middle') ||
        id.endsWith('_ring') ||
        id.endsWith('_pinky');
      const wx = charOriginX + t.worldX;
      const wy = charOriginY + t.worldY;

      if (def.parent) {
        const p = transforms[def.parent];
        g.moveTo(charOriginX + p.worldX, charOriginY + p.worldY)
          .lineTo(wx, wy)
          .stroke({ width: isFinger ? 1.1 : 1.5, color: isFinger ? '#67E8F9' : '#38BDF8', alpha: 0.78 });
      }
      g.circle(wx, wy, isFinger ? 1.8 : 3).fill(isFinger ? '#FDE047' : '#FACC15');
    }

    // 3. Deformable Wing Mesh Rigs (Amber #F59E0B)
    const ACCESSORY_COLOR = '#F59E0B';
    const OBJECT_COLOR = '#10B981';
    const IK_GRIP_COLOR = '#E879F9';

    if (this.wingMeshes.left) {
      this.drawDeformableWingRig(g, this.wingMeshes.left, boneStagePos('left_wing'), ACCESSORY_COLOR);
    }
    if (this.wingMeshes.right) {
      this.drawDeformableWingRig(g, this.wingMeshes.right, boneStagePos('right_wing'), ACCESSORY_COLOR);
    }

    // 4. Single-sprite Accessories Rig (Amber #F59E0B)
    for (const acc of state.accessories) {
      if (!acc.visible) continue;
      const entry = this.accessorySprites.get(acc.id);
      if (!entry) continue;
      const box = this.drawOrientedRigBox(g, entry.sprite, ACCESSORY_COLOR, 1.35, 0.85);
      if (!box) continue;
      const sockPt = socketStagePos(acc.socket, acc.boneId);
      this.drawDiamondMarker(g, sockPt.x, sockPt.y, 4, ACCESSORY_COLOR);
      this.drawDashedLine(g, sockPt.x, sockPt.y, box.pivotX, box.pivotY, ACCESSORY_COLOR, 1.2, 0.8, 3, 3);
      g.circle(box.pivotX, box.pivotY, 3.8)
        .fill(ACCESSORY_COLOR)
        .stroke({ width: 1.4, color: '#FFFFFF' });
    }

    // 5. Single-sprite Objects Rig (Emerald #10B981)
    for (const obj of state.objects) {
      if (!obj.visible) continue;
      const entry = this.objectSprites.get(obj.id);
      if (!entry) continue;
      const box = this.drawOrientedRigBox(g, entry.sprite, OBJECT_COLOR, 1.35, 0.85);
      if (!box) continue;
      const anchorPt =
        obj.physicsMode === 'ground' || obj.socket === 'ground_front' || obj.socket === 'scene_seat'
          ? { x: charOriginX + obj.offsetX, y: charOriginY + obj.offsetY }
          : socketStagePos(obj.socket, obj.boneId ?? 'root');
      this.drawDiamondMarker(g, anchorPt.x, anchorPt.y, 4, OBJECT_COLOR);
      this.drawDashedLine(g, anchorPt.x, anchorPt.y, box.pivotX, box.pivotY, OBJECT_COLOR, 1.2, 0.8, 3, 3);
      g.circle(box.pivotX, box.pivotY, 4)
        .fill(OBJECT_COLOR)
        .stroke({ width: 1.4, color: '#FFFFFF' });
    }

    // 6. Articulated Accessories & Objects Rig: part bounds, pivots, hierarchy, motion gizmos & IK grips
    for (const [assetKey, record] of this.articulatedAssets.entries()) {
      const pose = articulatedPoses.get(assetKey);
      const isAcc = pose?.kind === 'accessory' || assetKey.startsWith('accessory:');
      const primaryColor = isAcc ? ACCESSORY_COLOR : OBJECT_COLOR;
      const boneLineColor = isAcc ? '#FBBF24' : '#34D399';

      const anchorPt = pose
        ? pose.isWing
          ? boneStagePos('chest')
          : pose.spec.anchorMode === 'ground' || pose.spec.anchorMode === 'seat'
            ? { x: charOriginX + pose.offsetX, y: charOriginY + pose.offsetY }
            : socketStagePos(pose.socket, pose.boneId)
        : null;

      if (anchorPt) {
        this.drawDiamondMarker(g, anchorPt.x, anchorPt.y, 4.5, primaryColor);
      }

      if (pose?.spec.seatOffset) {
        const seatPt = {
          x: charOriginX + pose.offsetX + pose.spec.seatOffset.x * pose.coordScale,
          y: charOriginY + pose.offsetY + pose.spec.seatOffset.y * pose.coordScale,
        };
        const pelvisPt = boneStagePos('pelvis');
        this.drawDiamondMarker(g, seatPt.x, seatPt.y, 4.5, '#A3E635');
        this.drawDashedLine(g, seatPt.x, seatPt.y, pelvisPt.x, pelvisPt.y, '#A3E635', 1.2, 0.8, 3, 3);
      }

      for (const [, pe] of record.parts.entries()) {
        const box = this.drawOrientedRigBox(g, pe.sprite, primaryColor, 1.25, 0.82);
        const pivotPt = this.stageRoot.toLocal({ x: 0, y: 0 }, pe.container);

        if (pe.part.parentPartId) {
          const parentPe = record.parts.get(pe.part.parentPartId);
          if (parentPe) {
            const pLocal = this.stageRoot.toLocal({ x: 0, y: 0 }, parentPe.container);
            g.moveTo(pLocal.x, pLocal.y)
              .lineTo(pivotPt.x, pivotPt.y)
              .stroke({ width: 1.9, color: boneLineColor, alpha: 0.9 });
          }
        } else if (anchorPt) {
          this.drawDashedLine(
            g,
            anchorPt.x,
            anchorPt.y,
            pivotPt.x,
            pivotPt.y,
            boneLineColor,
            1.2,
            0.78,
            3,
            3
          );
        }

        if (pose) {
          this.drawArticulatedMotionGizmo(
            g,
            pe.part,
            pivotPt,
            box?.radius ?? 14,
            pose.coordScale,
            transforms,
            charOriginX,
            charOriginY,
            boneLineColor
          );

          if (!pose.isWing && pe.part.ikGrips && pe.part.ikGrips.length > 0) {
            for (const grip of pe.part.ikGrips) {
              const gripPt = this.stageRoot.toLocal(
                {
                  x: grip.offsetX * pose.coordScale,
                  y: grip.offsetY * pose.coordScale,
                },
                pe.container
              );
              const effectorBone: BoneId =
                grip.chain === 'left_arm'
                  ? 'left_hand'
                  : grip.chain === 'right_arm'
                    ? 'right_hand'
                    : grip.chain === 'left_leg'
                      ? 'left_foot'
                      : 'right_foot';
              const effPt = boneStagePos(effectorBone);
              this.drawDashedLine(
                g,
                gripPt.x,
                gripPt.y,
                effPt.x,
                effPt.y,
                IK_GRIP_COLOR,
                1.4,
                0.85,
                3,
                2
              );
              g.circle(gripPt.x, gripPt.y, 4)
                .fill(IK_GRIP_COLOR)
                .stroke({ width: 1.2, color: '#FFFFFF' });
            }
          }
        }

        g.circle(pivotPt.x, pivotPt.y, 4).fill(primaryColor).stroke({ width: 1.5, color: '#FFFFFF' });
      }
    }

    // 7. Active IK Targets (Rose #F43F5E)
    for (const ik of this.animationController.getActiveIKTargets()) {
      if (ik.weight <= 0.05) continue;
      const tx = charOriginX + ik.targetX;
      const ty = charOriginY + ik.targetY;
      g.circle(tx, ty, 7).stroke({ width: 2, color: '#F43F5E' });
      g.moveTo(tx - 10, ty).lineTo(tx + 10, ty).stroke({ width: 1.5, color: '#F43F5E' });
      g.moveTo(tx, ty - 10).lineTo(tx, ty + 10).stroke({ width: 1.5, color: '#F43F5E' });
    }
  }

  private resolveThrowableObject(
    objects: PropObjectSpec[],
    targetHint?: string
  ): PropObjectSpec | null {
    const visible = objects.filter(
      (o) =>
        o.visible &&
        o.socket !== 'back_wings' &&
        !(o.proceduralKind ?? '').includes('wing')
    );
    if (visible.length === 0) return null;
    if (targetHint) {
      const hint = targetHint.toLowerCase().trim();
      if (hint !== 'left' && hint !== 'right') {
        const match = visible.find(
          (o) =>
            o.id.toLowerCase() === hint ||
            o.name.toLowerCase().includes(hint) ||
            (o.proceduralKind ?? '').toLowerCase().includes(hint)
        );
        if (match) return match;
      }
    }
    const handHeld = visible.find(
      (o) => o.socket === 'right_hand_grip' || o.socket === 'left_hand_grip'
    );
    if (handHeld) return handHeld;
    return (
      visible.find((o) =>
        ['football', 'volleyball', 'basketball', 'baseball', 'tennis_ball'].includes(
          o.proceduralKind ?? ''
        ) || /\bball\b|توپ/i.test(o.name)
      ) ?? visible[0]
    );
  }

  private updateThrowPhysics(
    dtSec: number,
    state: CharacterState,
    transforms: Record<BoneId, BoneTransformState>
  ): void {
    const activeActions = this.animationController.getActiveActionInfo().actions;
    const pickUpAction = activeActions.find((a) => a.action === 'pick_up');
    if (pickUpAction) {
      const picked = this.resolveThrowableObject(state.objects, pickUpAction.target);
      if (picked && this.throwFlights.has(picked.id)) {
        this.throwFlights.delete(picked.id);
      }
    }

    const throwAction = activeActions.find(
      (a) => a.action === 'throw' || a.effect === 'throw_arc'
    );

    if (throwAction) {
      const obj = this.resolveThrowableObject(state.objects, throwAction.target);
      if (obj) {
        const tgtLow = (throwAction.target ?? '').toLowerCase();
        const useLeft = tgtLow.includes('left')
          ? true
          : tgtLow.includes('right')
            ? false
            : obj.socket === 'left_hand_grip';
        const releaseThreshold = 0.42;
        const existing = this.throwFlights.get(obj.id);

        if (throwAction.progress01 < releaseThreshold) {
          if (existing && existing.stepKey === throwAction.stepKey) {
            this.throwFlights.delete(obj.id);
          }
        } else if (!existing || existing.stepKey !== throwAction.stepKey) {
          const handT = transforms[useLeft ? 'left_hand' : 'right_hand'];
          const startX = (handT?.worldX ?? (useLeft ? -55 : 55)) + obj.offsetX;
          const startY = (handT?.worldY ?? -185) + obj.offsetY;
          const dir = useLeft ? -1 : 1;
          this.throwFlights.set(obj.id, {
            stepKey: throwAction.stepKey,
            launched: true,
            settled: false,
            x: startX,
            y: startY,
            vx: dir * 195,
            vy: -285,
            rot: obj.rotation,
            vRot: dir * 11.5,
            bounces: 0,
            trail: [{ x: startX, y: startY }],
          });
          // Launch burst particles
          for (let i = 0; i < 6; i++) {
            const ang = Math.atan2(-285, dir * 195) + (Math.random() - 0.5) * 0.9;
            const spd = 65 + Math.random() * 80;
            this.projectiles.push({
              x: startX,
              y: startY,
              prevX: startX,
              prevY: startY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 0.28,
              maxLife: 0.28,
              color: '#BAE6FD',
              coreColor: '#FFFFFF',
              radius: 2.5,
              kind: 'spark',
              gravity: 120,
              rot: 0,
              vRot: 0,
            });
          }
        }
      }
    }

    // Advance all active throw trajectories (gravity, visible wall + floor bounce, spin, trail)
    const activeIds = new Set(state.objects.filter((o) => o.visible).map((o) => o.id));
    for (const [objId, flight] of this.throwFlights.entries()) {
      if (!activeIds.has(objId)) {
        this.throwFlights.delete(objId);
        continue;
      }
      if (!flight.launched || flight.settled) continue;

      flight.vy += 780 * dtSec;
      flight.x += flight.vx * dtSec;
      flight.y += flight.vy * dtSec;
      flight.rot += flight.vRot * dtSec;

      // Keep thrown object bouncing inside visible stage bounds so it never flies off-screen permanently
      const wallX = 210;
      if (flight.x > wallX) {
        flight.x = wallX;
        flight.vx = -Math.abs(flight.vx) * 0.62;
        flight.vRot *= -0.7;
      } else if (flight.x < -wallX) {
        flight.x = -wallX;
        flight.vx = Math.abs(flight.vx) * 0.62;
        flight.vRot *= -0.7;
      }

      if (Math.abs(flight.vx) > 12 || Math.abs(flight.vy) > 18) {
        flight.trail.push({ x: flight.x, y: flight.y });
        if (flight.trail.length > 14) flight.trail.shift();
      }

      const floorY = -14;
      if (flight.y >= floorY && flight.vy > 0) {
        flight.y = floorY;
        flight.bounces += 1;
        flight.vy = -flight.vy * 0.56;
        flight.vx *= 0.72;
        flight.vRot *= 0.65;

        // Ground impact dust puffs
        for (let i = 0; i < 5; i++) {
          this.projectiles.push({
            x: flight.x + (Math.random() - 0.5) * 12,
            y: -2,
            prevX: flight.x,
            prevY: -2,
            vx: (Math.random() - 0.5) * 95,
            vy: -25 - Math.random() * 45,
            life: 0.34,
            maxLife: 0.34,
            color: '#CBD5E1',
            coreColor: '#F8FAFC',
            radius: 3.5,
            kind: 'smoke',
            gravity: 60,
            rot: 0,
            vRot: 0,
          });
        }

        if (flight.bounces >= 4 || Math.abs(flight.vy) < 42) {
          flight.vy = 0;
          flight.vx = 0;
          flight.vRot = 0;
          flight.settled = true;
        }
      }
    }
  }

  private updateAndRenderDynamicEffects(
    dtSec: number,
    state: CharacterState,
    transforms: Record<BoneId, BoneTransformState>,
    articulatedPoses: ReturnType<GurilaiRenderer['computeAllArticulatedPoses']>
  ): void {
    const g = this.effectGraphics;
    g.clear();

    const activeActions = this.animationController.getActiveActionInfo().actions;
    const shootAction = activeActions.find(
      (a) =>
        a.action === 'shoot' ||
        a.effect === 'muzzle_flash' ||
        a.effect === 'magic_burst'
    );

    if (shootAction) {
      const targetHint = (shootAction.target ?? '').toLowerCase();
      const gunObj =
        state.objects.find(
          (o) =>
            o.visible &&
            ((targetHint &&
              targetHint !== 'left' &&
              targetHint !== 'right' &&
              o.name.toLowerCase().includes(targetHint)) ||
              o.socket === 'right_hand_grip' ||
              o.socket === 'left_hand_grip')
        ) ?? null;

      const useLeft =
        targetHint.includes('left') || gunObj?.socket === 'left_hand_grip';
      const handBoneId: BoneId = useLeft ? 'left_hand' : 'right_hand';
      const forearmBoneId: BoneId = useLeft ? 'left_forearm' : 'right_forearm';
      const handT = transforms[handBoneId];
      const forearmT = transforms[forearmBoneId];
      const dir = useLeft ? -1 : 1;

      const aimAngle =
        handT && forearmT
          ? Math.atan2(handT.worldY - forearmT.worldY, handT.worldX - forearmT.worldX)
          : useLeft
            ? Math.PI
            : 0;

      // Compute exact muzzle coordinate from held articulated weapon or hand bone
      let muzzleX = (handT?.worldX ?? dir * 68) + Math.cos(aimAngle) * 28;
      let muzzleY = (handT?.worldY ?? -150) + Math.sin(aimAngle) * 28 - 6;

      if (gunObj && handT) {
        const pose = articulatedPoses.get(`object:${gunObj.id}`);
        if (pose && pose.partWorld.size > 0) {
          let bestLocalX = 0;
          let bestLocalY = -4;
          let bestPartRot = 0;
          let bestScore = -Infinity;
          for (const [partId, pw] of pose.partWorld.entries()) {
            const isTipPart = /barrel|muzzle|tip|nozzle|wand|gem|crystal|flame/i.test(partId);
            const score = pw.x * dir + (isTipPart ? 200 : 0);
            if (score > bestScore) {
              bestScore = score;
              bestLocalX = pw.x;
              bestLocalY = pw.y;
              bestPartRot = pw.rot;
            }
          }
          const bCos = Math.cos(handT.worldRotation);
          const bSin = Math.sin(handT.worldRotation);
          const partWorldX = handT.worldX + (bestLocalX * bCos - bestLocalY * bSin);
          const partWorldY = handT.worldY + (bestLocalX * bSin + bestLocalY * bCos);
          const totalRot = handT.worldRotation + bestPartRot;
          const rCos = Math.cos(totalRot);
          const rSin = Math.sin(totalRot);
          const barrelDx = 36 * dir * pose.coordScale;
          const barrelDy = -18 * pose.coordScale;
          muzzleX = partWorldX + (barrelDx * rCos - barrelDy * rSin);
          muzzleY = partWorldY + (barrelDx * rSin + barrelDy * rCos);
        }
      }

      const isMagic =
        shootAction.effect === 'magic_burst' ||
        /\b(wand|staff|magic|spell|wizard)\b|جادو|عصا/i.test(
          `${gunObj?.name ?? ''} ${gunObj?.description ?? ''}`
        );

      const reps = Math.max(1, shootAction.repetitions || 3);
      const cycleCount = shootAction.loop
        ? Math.floor((shootAction.elapsedSec * 1000) / Math.max(200, shootAction.durationMs))
        : 0;
      const shotIdx = Math.min(reps - 1, Math.floor(shootAction.progress01 * reps));
      const shotPhase = (shootAction.progress01 * reps) % 1;
      const shotKey = `${this.lastReplayEpoch}_${shootAction.stepKey}_${cycleCount}_${shotIdx}`;

      if (!this.firedShotKeys.has(shotKey) && shotPhase < 0.45) {
        this.firedShotKeys.add(shotKey);
        this.muzzleFlashLife = 0.14;
        this.muzzleFlashPos = {
          x: muzzleX,
          y: muzzleY,
          angle: aimAngle,
          isMagic,
        };

        const cosA = Math.cos(aimAngle);
        const sinA = Math.sin(aimAngle);

        if (isMagic) {
          for (let i = 0; i < 3; i++) {
            const spread = (i - 1) * 0.12;
            const spd = 420 + i * 35;
            this.projectiles.push({
              x: muzzleX,
              y: muzzleY,
              prevX: muzzleX,
              prevY: muzzleY,
              vx: Math.cos(aimAngle + spread) * spd,
              vy: Math.sin(aimAngle + spread) * spd,
              life: 0.72,
              maxLife: 0.72,
              color: i % 2 === 0 ? '#38BDF8' : '#E879F9',
              coreColor: '#FFFFFF',
              radius: 5,
              kind: 'magic_orb',
              gravity: -35,
              rot: 0,
              vRot: 8,
            });
          }
          for (let i = 0; i < 8; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 60 + Math.random() * 110;
            this.projectiles.push({
              x: muzzleX,
              y: muzzleY,
              prevX: muzzleX,
              prevY: muzzleY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 0.36,
              maxLife: 0.36,
              color: '#FDE047',
              coreColor: '#FFFFFF',
              radius: 2.5,
              kind: 'spark',
              gravity: 80,
              rot: 0,
              vRot: 0,
            });
          }
        } else {
          // High-velocity pixel tracer bullet
          const bulletSpeed = 760;
          this.projectiles.push({
            x: muzzleX,
            y: muzzleY,
            prevX: muzzleX,
            prevY: muzzleY,
            vx: cosA * bulletSpeed,
            vy: sinA * bulletSpeed,
            life: 0.55,
            maxLife: 0.55,
            color: '#F97316',
            coreColor: '#FEF08A',
            radius: 3.5,
            kind: 'bullet',
            gravity: 0,
            rot: aimAngle,
            vRot: 0,
          });

          // Brass shell casing ejecting backward & bouncing on ground
          this.projectiles.push({
            x: muzzleX - cosA * 18,
            y: muzzleY - sinA * 18 - 4,
            prevX: muzzleX - cosA * 18,
            prevY: muzzleY - sinA * 18 - 4,
            vx: -dir * (48 + Math.random() * 42),
            vy: -125 - Math.random() * 55,
            life: 0.95,
            maxLife: 0.95,
            color: '#FACC15',
            coreColor: '#FEF08A',
            radius: 2.5,
            kind: 'casing',
            gravity: 540,
            rot: 0,
            vRot: -dir * 16,
            bounceFloor: true,
          });

          // Muzzle sparks + smoke puff
          for (let i = 0; i < 6; i++) {
            const ang = aimAngle + (Math.random() - 0.5) * 0.75;
            const spd = 120 + Math.random() * 140;
            this.projectiles.push({
              x: muzzleX,
              y: muzzleY,
              prevX: muzzleX,
              prevY: muzzleY,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 0.22,
              maxLife: 0.22,
              color: '#FB923C',
              coreColor: '#FEF9C3',
              radius: 2,
              kind: 'spark',
              gravity: 160,
              rot: 0,
              vRot: 0,
            });
          }
          for (let i = 0; i < 3; i++) {
            this.projectiles.push({
              x: muzzleX + cosA * 6,
              y: muzzleY + sinA * 6,
              prevX: muzzleX,
              prevY: muzzleY,
              vx: cosA * (25 + Math.random() * 25),
              vy: -32 - Math.random() * 28,
              life: 0.48,
              maxLife: 0.48,
              color: '#94A3B8',
              coreColor: '#E2E8F0',
              radius: 4.5,
              kind: 'smoke',
              gravity: -25,
              rot: 0,
              vRot: 0,
            });
          }
        }
      }
    }

    // Rocket thruster flames when riding a rocket or flame_thrust effect is active
    const rocketObj = state.objects.find(
      (o) =>
        o.visible &&
        (o.proceduralKind === 'rocket' || /\b(rocket|spaceship)\b|موشک/i.test(o.name))
    );
    const hasFlameEffect = activeActions.some((a) => a.effect === 'flame_thrust');
    if ((rocketObj || hasFlameEffect) && Math.random() < 0.75) {
      const rx = (rocketObj?.offsetX ?? 0) - 24;
      const ry = (rocketObj?.offsetY ?? 0) - 6;
      this.projectiles.push({
        x: rx + (Math.random() - 0.5) * 8,
        y: ry,
        prevX: rx,
        prevY: ry,
        vx: -80 - Math.random() * 55,
        vy: 35 + Math.random() * 45,
        life: 0.28,
        maxLife: 0.28,
        color: '#F97316',
        coreColor: '#FDE047',
        radius: 4.5,
        kind: 'flame',
        gravity: -40,
        rot: 0,
        vRot: 0,
      });
    }

    // Whistle musical notes & acoustic wave puffs streaming out from Gurilai's mouth
    const whistleAction = activeActions.find(
      (a) => a.action === 'whistle' || a.effect === 'music_notes'
    );
    if (whistleAction) {
      const headT = transforms.head;
      const mouthWorldX = (headT?.worldX ?? 0) + 14;
      const mouthWorldY = (headT?.worldY ?? -177) - 34;
      const beatBucket = Math.floor(this.elapsedSec * 4.5);
      const whistleKey = `whistle_${this.lastReplayEpoch}_${whistleAction.stepKey}_${beatBucket}`;
      if (!this.firedShotKeys.has(whistleKey)) {
        this.firedShotKeys.add(whistleKey);
        const dir = beatBucket % 2 === 0 ? 1 : -1;
        this.projectiles.push({
          x: mouthWorldX + dir * 4,
          y: mouthWorldY,
          prevX: mouthWorldX,
          prevY: mouthWorldY,
          vx: 36 + dir * 18 + Math.random() * 14,
          vy: -58 - Math.random() * 24,
          life: 1.25,
          maxLife: 1.25,
          color: beatBucket % 3 === 0 ? '#38BDF8' : beatBucket % 3 === 1 ? '#FACC15' : '#A855F7',
          coreColor: '#FFFFFF',
          radius: 4.5,
          kind: 'music_note',
          gravity: -10,
          rot: (Math.random() - 0.5) * 0.25,
          vRot: dir * 0.35,
        });
        this.projectiles.push({
          x: mouthWorldX + 6,
          y: mouthWorldY - 2,
          prevX: mouthWorldX,
          prevY: mouthWorldY,
          vx: 44,
          vy: -16,
          life: 0.45,
          maxLife: 0.45,
          color: '#7DD3FC',
          coreColor: '#E0F2FE',
          radius: 5,
          kind: 'sound_wave',
          gravity: 0,
          rot: 0,
          vRot: 0,
        });
      }
    }

    // Blow-kiss / Love heart VFX streaming gracefully from Gurilai's lips & right palm
    const heartAction = activeActions.find(
      (a) => a.action === 'blow_kiss' || a.effect === 'heart'
    );
    if (heartAction) {
      const headT = transforms.head;
      const rightHandT = transforms.right_hand;
      const usePalm = heartAction.action === 'blow_kiss' && heartAction.progress01 >= 0.56;
      const originX = usePalm ? (rightHandT?.worldX ?? (headT?.worldX ?? 0) + 28) : (headT?.worldX ?? 0) + 12;
      const originY = usePalm ? (rightHandT?.worldY ?? -200) - 8 : (headT?.worldY ?? -177) - 34;
      const beatBucket = Math.floor(this.elapsedSec * 4.2);
      const heartKey = `heart_${this.lastReplayEpoch}_${heartAction.stepKey}_${beatBucket}`;
      if (!this.firedShotKeys.has(heartKey)) {
        this.firedShotKeys.add(heartKey);
        const colors = ['#F43F5E', '#EC4899', '#FB7185', '#EF4444'];
        const count = usePalm ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const sway = (Math.random() - 0.5) * 38;
          this.projectiles.push({
            x: originX + (Math.random() - 0.5) * 10,
            y: originY + (Math.random() - 0.5) * 6,
            prevX: originX,
            prevY: originY,
            vx: 32 + sway,
            vy: -56 - Math.random() * 26,
            life: 1.45,
            maxLife: 1.45,
            color: colors[(beatBucket + i) % colors.length],
            coreColor: '#FFFFFF',
            radius: 3 + ((beatBucket + i) % 2) * 1.1,
            kind: 'heart',
            gravity: -18,
            rot: 0,
            vRot: 0,
          });
        }
      }
    }

    // Live ambient/reaction VFX emitters requested via step.effect (sparkle, confetti, smoke, rain, snow)
    const liveFxAction = activeActions.find(
      (a) =>
        a.effect === 'sparkle' ||
        a.effect === 'confetti' ||
        a.effect === 'smoke' ||
        a.effect === 'rain' ||
        a.effect === 'snow' ||
        a.effect === 'explosion'
    );
    if (liveFxAction) {
      const fxBucket = Math.floor(this.elapsedSec * 8);
      const fxKey = `fx_${this.lastReplayEpoch}_${liveFxAction.stepKey}_${fxBucket}`;
      if (!this.firedShotKeys.has(fxKey)) {
        this.firedShotKeys.add(fxKey);
        const chestT = transforms.chest;
        const cx = chestT?.worldX ?? 0;
        const cy = chestT?.worldY ?? -140;
        if (liveFxAction.effect === 'confetti') {
          const palette = ['#F43F5E', '#FACC15', '#38BDF8', '#4ADE80', '#A855F7'];
          for (let i = 0; i < 4; i++) {
            this.projectiles.push({
              x: cx + (Math.random() - 0.5) * 90,
              y: cy - 85 + (Math.random() - 0.5) * 20,
              prevX: cx,
              prevY: cy,
              vx: (Math.random() - 0.5) * 90,
              vy: -60 - Math.random() * 60,
              life: 1.8,
              maxLife: 1.8,
              color: palette[(fxBucket + i) % palette.length],
              coreColor: '#FFFFFF',
              radius: 5,
              kind: 'confetti',
              gravity: 140,
              rot: Math.random() * 6,
              vRot: (Math.random() - 0.5) * 10,
              bounceFloor: true,
            });
          }
        } else if (liveFxAction.effect === 'sparkle') {
          for (let i = 0; i < 3; i++) {
            const ang = Math.random() * Math.PI * 2;
            const r = 35 + Math.random() * 55;
            this.projectiles.push({
              x: cx + Math.cos(ang) * r,
              y: cy + Math.sin(ang) * r * 0.7 - 20,
              prevX: cx,
              prevY: cy,
              vx: (Math.random() - 0.5) * 24,
              vy: -24 - Math.random() * 20,
              life: 0.75,
              maxLife: 0.75,
              color: '#FDE047',
              coreColor: '#FFFFFF',
              radius: 5,
              kind: 'spark',
              gravity: -10,
              rot: 0,
              vRot: 0,
            });
          }
        } else if (liveFxAction.effect === 'smoke') {
          this.projectiles.push({
            x: cx + (Math.random() - 0.5) * 40,
            y: -10,
            prevX: cx,
            prevY: -10,
            vx: (Math.random() - 0.5) * 30,
            vy: -42 - Math.random() * 25,
            life: 1.3,
            maxLife: 1.3,
            color: '#94A3B8',
            coreColor: '#E2E8F0',
            radius: 8,
            kind: 'smoke',
            gravity: -18,
            rot: 0,
            vRot: 0,
          });
        } else if (liveFxAction.effect === 'explosion') {
          for (let i = 0; i < 6; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 80 + Math.random() * 140;
            this.projectiles.push({
              x: cx,
              y: cy,
              prevX: cx,
              prevY: cy,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              life: 0.55,
              maxLife: 0.55,
              color: i % 2 === 0 ? '#EF4444' : '#F97316',
              coreColor: '#FEF08A',
              radius: 7,
              kind: 'flame',
              gravity: 40,
              rot: 0,
              vRot: 0,
            });
          }
        } else if (liveFxAction.effect === 'rain') {
          for (let i = 0; i < 5; i++) {
            this.projectiles.push({
              x: cx + (Math.random() - 0.5) * 280,
              y: -310,
              prevX: cx,
              prevY: -310,
              vx: -24,
              vy: 340 + Math.random() * 60,
              life: 1.0,
              maxLife: 1.0,
              color: '#60A5FA',
              coreColor: '#BAE6FD',
              radius: 2,
              kind: 'rain',
              gravity: 0,
              rot: 0,
              vRot: 0,
            });
          }
        } else if (liveFxAction.effect === 'snow') {
          for (let i = 0; i < 3; i++) {
            this.projectiles.push({
              x: cx + (Math.random() - 0.5) * 280,
              y: -310,
              prevX: cx,
              prevY: -310,
              vx: (Math.random() - 0.5) * 24,
              vy: 42 + Math.random() * 24,
              life: 6.5,
              maxLife: 6.5,
              color: '#F8FAFC',
              coreColor: '#FFFFFF',
              radius: 3.5,
              kind: 'snow',
              gravity: 0,
              rot: 0,
              vRot: 0,
            });
          }
        }
      }
    }

    // Render throw motion trail behind airborne objects
    for (const flight of this.throwFlights.values()) {
      if (!flight.launched || flight.settled || flight.trail.length < 2) continue;
      for (let i = 1; i < flight.trail.length; i++) {
        const ptA = flight.trail[i - 1];
        const ptB = flight.trail[i];
        const alpha = (i / flight.trail.length) * 0.55;
        g.moveTo(ptA.x, ptA.y)
          .lineTo(ptB.x, ptB.y)
          .stroke({ width: 3 * (i / flight.trail.length), color: '#7DD3FC', alpha });
      }
    }

    // Update & render muzzle flash burst
    if (this.muzzleFlashLife > 0) {
      this.muzzleFlashLife = Math.max(0, this.muzzleFlashLife - dtSec);
      const t = this.muzzleFlashLife / 0.14;
      const { x, y, angle, isMagic } = this.muzzleFlashPos;
      const rOuter = (18 + (1 - t) * 10) * t;
      const rInner = rOuter * 0.55;
      const outerColor = isMagic ? '#38BDF8' : '#FB923C';
      const innerColor = isMagic ? '#F0ABFC' : '#FEF08A';

      // Starburst spikes along aim cone
      for (let i = 0; i < 6; i++) {
        const a = angle + (i - 2.5) * 0.34;
        const len = rOuter * (i === 2 || i === 3 ? 1.45 : 0.85);
        g.moveTo(x, y)
          .lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
          .stroke({ width: 3, color: outerColor, alpha: t * 0.95 });
      }
      g.circle(x, y, Math.max(2, rInner)).fill({ color: outerColor, alpha: t });
      g.circle(x, y, Math.max(1.5, rInner * 0.55)).fill({ color: '#FFFFFF', alpha: t });
      g.circle(x, y, Math.max(2, rOuter * 0.42)).stroke({
        width: 2,
        color: innerColor,
        alpha: t * 0.7,
      });
    }

    // Step and draw all projectiles & particles
    const nextProjectiles: DynamicProjectile[] = [];
    for (const p of this.projectiles) {
      p.life -= dtSec;
      if (p.life <= 0) continue;
      p.prevX = p.x;
      p.prevY = p.y;
      p.vy += p.gravity * dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.rot += p.vRot * dtSec;

      if (p.bounceFloor && p.y >= -2 && p.vy > 0) {
        p.y = -2;
        p.vy = -p.vy * 0.45;
        p.vx *= 0.75;
      }

      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));

      if (p.kind === 'bullet') {
        const tailX = p.x - p.vx * 0.032;
        const tailY = p.y - p.vy * 0.032;
        g.moveTo(tailX, tailY)
          .lineTo(p.x, p.y)
          .stroke({ width: 4, color: p.color, alpha: 0.9 });
        g.moveTo(p.x - p.vx * 0.016, p.y - p.vy * 0.016)
          .lineTo(p.x, p.y)
          .stroke({ width: 2, color: '#FFFFFF', alpha: 1 });
        g.rect(p.x - 3, p.y - 2, 6, 4).fill({ color: p.coreColor, alpha: 1 });
      } else if (p.kind === 'magic_orb') {
        g.moveTo(p.prevX, p.prevY)
          .lineTo(p.x, p.y)
          .stroke({ width: p.radius * 1.4, color: p.color, alpha: alpha * 0.55 });
        g.circle(p.x, p.y, p.radius).fill({ color: p.color, alpha });
        g.circle(p.x, p.y, p.radius * 0.45).fill({ color: p.coreColor, alpha });
      } else if (p.kind === 'casing') {
        g.rect(p.x - 2.5, p.y - 1.5, 5, 3).fill({ color: p.color, alpha });
      } else if (p.kind === 'smoke') {
        const r = p.radius + (1 - alpha) * 5;
        g.circle(p.x, p.y, r).fill({ color: p.color, alpha: alpha * 0.5 });
      } else if (p.kind === 'flame') {
        g.circle(p.x, p.y, p.radius * alpha + 1).fill({ color: p.color, alpha: alpha * 0.85 });
        g.circle(p.x, p.y, p.radius * 0.5 * alpha).fill({ color: p.coreColor, alpha });
      } else if (p.kind === 'music_note') {
        // Pixel-art eighth/beamed musical note silhouette floating upward
        const nx = p.x + Math.sin((p.maxLife - p.life) * 6) * 5;
        const ny = p.y;
        g.ellipse(nx - 2, ny + 4, 4.2, 3).fill({ color: p.color, alpha });
        g.rect(nx + 1, ny - 8, 2.5, 12).fill({ color: p.color, alpha });
        g.rect(nx + 1, ny - 8, 7, 3).fill({ color: p.color, alpha });
        g.circle(nx - 2.5, ny + 3.5, 1.5).fill({ color: p.coreColor, alpha: alpha * 0.8 });
      } else if (p.kind === 'sound_wave') {
        const waveR = p.radius + (1 - alpha) * 18;
        g.arc(p.x, p.y, waveR, -0.55, 0.55).stroke({
          width: 2.2,
          color: p.color,
          alpha: alpha * 0.85,
        });
      } else if (p.kind === 'heart') {
        // Crisp 7x6 outlined pixel-art heart floating with gentle sway
        const hx = p.x + Math.sin((p.maxLife - p.life) * 5.2) * 8;
        const hy = p.y;
        const u = Math.max(2.2, p.radius);
        const ox = Math.round(hx - u * 3.5);
        const oy = Math.round(hy - u * 3);
        const rows = [
          '.XX.XX.',
          'XHXXXX.',
          'XXXXXXX',
          '.XXXXX.',
          '..XXX..',
          '...X...',
        ];
        // Subtle dark pixel border behind heart
        for (let r = 0; r < rows.length; r++) {
          for (let c = 0; c < rows[r].length; c++) {
            if (rows[r][c] === '.') continue;
            g.rect(ox + c * u - 1, oy + r * u - 1, u + 2, u + 2).fill({
              color: '#0D0C12',
              alpha: alpha * 0.72,
            });
          }
        }
        for (let r = 0; r < rows.length; r++) {
          for (let c = 0; c < rows[r].length; c++) {
            const ch = rows[r][c];
            if (ch === '.') continue;
            g.rect(ox + c * u, oy + r * u, u, u).fill({
              color: ch === 'H' ? p.coreColor : p.color,
              alpha,
            });
          }
        }
      } else if (p.kind === 'confetti') {
        g.rect(p.x - 3, p.y - 2, 6, 4).fill({ color: p.color, alpha });
      } else if (p.kind === 'rain') {
        g.moveTo(p.x, p.y)
          .lineTo(p.x + 2, p.y - 12)
          .stroke({ width: 2, color: p.color, alpha: alpha * 0.85 });
      } else if (p.kind === 'snow') {
        g.circle(p.x + Math.sin((p.maxLife - p.life) * 3) * 6, p.y, p.radius).fill({
          color: p.color,
          alpha: alpha * 0.9,
        });
      } else {
        g.rect(p.x - p.radius * 0.5, p.y - p.radius * 0.5, p.radius, p.radius).fill({
          color: p.coreColor,
          alpha,
        });
      }

      if (Math.abs(p.x) < 420 && p.y > -420 && p.y < 120) {
        nextProjectiles.push(p);
      }
    }
    this.projectiles = nextProjectiles;
    this.vfxEngine.update(dtSec);
  }

  public destroy(): void {
    this.disposed = true;
    this.dragState = null;
    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.vfxEngine.clear();
    if (this.app) {
      const app = this.app;
      this.app = null;
      try {
        app.ticker?.stop();
      } catch {
        // Ignore if ticker was already torn down
      }
      // Never pass releaseGlobalResources: true when multiple PixiJS stages coexist
      // (desktop + mobile stages / React Strict Mode), or GlobalResourceRegistry.release()
      // nulls pooled Batch.textures out from under active renderers.
      app.destroy({ removeView: true, releaseGlobalResources: false }, { children: true });
    }
    this.outfitContainers.clear();
    this.outfitRigMeta.clear();
    this.accessorySprites.clear();
    this.objectSprites.clear();
    this.articulatedAssets.clear();
    this.externalTextureCache.clear();
    this.garmentCanvasCache.clear();
    this.wingMeshes = { key: '' };
    this.faceTextureCache.clear();
    this.tearTextureCache.clear();
    this.projectiles = [];
    this.throwFlights.clear();
    this.firedShotKeys.clear();
    if (this.mountEl) {
      this.mountEl.innerHTML = '';
      this.mountEl = null;
    }
  }
}
