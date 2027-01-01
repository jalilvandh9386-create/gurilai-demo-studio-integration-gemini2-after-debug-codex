import type { AnimationId, RoleConfig } from "../types";
import { getAnimation, isAnimationId } from "../animation/registry";
import { loadAccessories, type AccessoryAsset } from "./accessories";
import { loadOutfit, type OutfitDraw } from "./outfits";
import { Pixmap } from "./pixmap";
import { renderCharacter } from "./renderer";
import {
  CANVAS_SIZE,
  computeSkeleton,
  lerpPose,
  mergePose,
  NEUTRAL_POSE,
  type Pose,
} from "./skeleton";

const TARGET_FPS = 30;
const FRAME_MS = 1000 / TARGET_FPS;
const BLINK_DURATION = 150;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export interface PlayOptions {
  intensity?: number;
  /** Ignore the priority guard (used by the animation test buttons). */
  force?: boolean;
}

export interface CharacterControllerOptions {
  onAnimationChange?: (id: AnimationId) => void;
}

interface AssetBundle {
  outfit: OutfitDraw | null;
  accessories: AccessoryAsset[];
}

/**
 * Owns the canvas, the rAF loop, the current animation, the cross-fade and the
 * lazy-loaded outfit/accessory draw functions.
 *
 * React never re-renders per frame: the component only calls `play()` /
 * `setRole()` through an imperative handle.
 */
export class CharacterController {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pixmap: Pixmap;
  private readonly imageData: ImageData;

  private role: RoleConfig | null = null;
  private assets: AssetBundle = { outfit: null, accessories: [] };
  private assetVersion = 0;
  private assetKey = "";

  private currentId: AnimationId = "idle";
  private currentStart = 0;
  private intensity = 1;
  private fromPose: Pose = { ...NEUTRAL_POSE };
  private transitionStart = 0;
  private transitionDur = 0;

  private raf = 0;
  private lastFrame = 0;
  private paused = false;
  private destroyed = false;

  private nextBlinkAt = 0;
  private blinkStart: number | null = null;

  private readonly onAnimationChange?: (id: AnimationId) => void;

  constructor(canvas: HTMLCanvasElement, options: CharacterControllerOptions = {}) {
    this.canvas = canvas;
    this.onAnimationChange = options.onAnimationChange;

    this.canvas.width = CANVAS_SIZE;
    this.canvas.height = CANVAS_SIZE;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) throw new Error("[gorilai] 2D canvas context is unavailable");
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;

    this.pixmap = new Pixmap(CANVAS_SIZE, CANVAS_SIZE);
    this.imageData = new ImageData(
      new Uint8ClampedArray(this.pixmap.data.buffer as ArrayBuffer),
      CANVAS_SIZE,
      CANVAS_SIZE,
    );

    const now = performance.now();
    this.currentStart = now;
    this.nextBlinkAt = now + 2200 + Math.random() * 2200;

    document.addEventListener("visibilitychange", this.handleVisibility);
    this.draw(now);
    this.start();
  }

  /** Update outfit / accessories. The base gorilla stays visible while loading. */
  setRole(role: RoleConfig): void {
    this.role = role;

    const key = `${role.character.outfit}|${role.character.accessories.join(",")}`;
    if (key === this.assetKey) return;
    this.assetKey = key;

    const version = ++this.assetVersion;
    this.assets = { outfit: null, accessories: [] };

    const accessories =
      role.character.accessories.length > 0
        ? loadAccessories(role.character.accessories)
        : Promise.resolve([]);

    Promise.all([loadOutfit(role.character.outfit), accessories]).then(
      ([outfit, loadedAccessories]) => {
        if (this.destroyed || version !== this.assetVersion) return;
        this.assets = { outfit, accessories: loadedAccessories };
        this.lastFrame = 0;
        this.draw(performance.now());
      },
    );
  }

  /**
   * Play an animation. Returns false when the animation is unknown or when a
   * higher-priority animation is still active.
   */
  play(id: AnimationId, options: PlayOptions = {}): boolean {
    if (!isAnimationId(id) || this.destroyed) return false;

    const now = performance.now();
    const incoming = getAnimation(id);
    const current = getAnimation(this.currentId);
    const elapsed = now - this.currentStart;
    const currentActive = current.loop || elapsed < current.duration;

    const force = options.force ?? false;
    if (!force && id !== "idle" && this.currentId !== "idle" && currentActive) {
      if (incoming.priority < current.priority) return false;
    }

    this.fromPose = this.samplePose(now);
    this.transitionStart = now;
    this.transitionDur = incoming.transition;

    this.currentId = id;
    this.currentStart = now;
    this.intensity = clamp(options.intensity ?? 1, 0.15, 1);

    // Restart the blink schedule so a reaction starts with open eyes.
    this.blinkStart = null;
    this.nextBlinkAt = now + 2400 + Math.random() * 2600;

    this.onAnimationChange?.(id);
    return true;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.stop();
    } else {
      this.lastFrame = 0;
      this.start();
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.stop();
    document.removeEventListener("visibilitychange", this.handleVisibility);
  }

  get animation(): AnimationId {
    return this.currentId;
  }

  get currentRole(): RoleConfig | null {
    return this.role;
  }

  private handleVisibility = (): void => {
    this.setPaused(document.hidden);
  };

  private start(): void {
    if (this.raf || this.destroyed) return;
    this.raf = requestAnimationFrame(this.frame);
  }

  private stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private frame = (now: number): void => {
    if (this.destroyed) return;
    if (this.paused) {
      this.raf = 0;
      return;
    }

    this.raf = requestAnimationFrame(this.frame);

    if (now - this.lastFrame < FRAME_MS) return;
    this.lastFrame = now;

    const current = getAnimation(this.currentId);
    if (!current.loop && this.currentId !== "idle") {
      if (now - this.currentStart >= current.duration) {
        this.play("idle", { force: true });
      }
    }

    this.draw(now);
  };

  private blinkFactor(now: number): number {
    if (this.paused) return 1;

    if (this.blinkStart === null) {
      if (now < this.nextBlinkAt) return 1;
      this.blinkStart = now;
    }

    const progress = (now - this.blinkStart) / BLINK_DURATION;
    if (progress >= 1) {
      this.blinkStart = null;
      this.nextBlinkAt = now + 2600 + Math.random() * 3200;
      return 1;
    }

    return 1 - Math.sin(progress * Math.PI) * 0.96;
  }

  private samplePose(now: number): Pose {
    const def = getAnimation(this.currentId);
    const elapsed = Math.max(0, now - this.currentStart);
    const t = def.loop
      ? (elapsed % def.duration) / def.duration
      : Math.min(1, elapsed / def.duration);

    let pose = mergePose(NEUTRAL_POSE, def.sample(t));

    if (this.intensity < 1 && def.priority >= 30) {
      pose = lerpPose(NEUTRAL_POSE, pose, 0.35 + 0.65 * this.intensity);
    }

    const blink = this.blinkFactor(now);
    if (blink < 1) pose.eyeOpen = Math.min(pose.eyeOpen, blink);

    if (this.transitionDur > 0) {
      const progress = clamp((now - this.transitionStart) / this.transitionDur, 0, 1);
      const eased = progress * progress * (3 - 2 * progress);
      pose = lerpPose(this.fromPose, pose, eased);
      if (progress >= 1) this.transitionDur = 0;
    }

    return pose;
  }

  private draw(now: number): void {
    const pose = this.samplePose(now);
    const skeleton = computeSkeleton(pose);
    renderCharacter(
      this.pixmap,
      skeleton,
      this.assets,
      this.currentId,
      now,
    );
    this.ctx.putImageData(this.imageData, 0, 0);
  }
}

export const RENDERER_CONFIG = { targetFps: TARGET_FPS, frameMs: FRAME_MS };
