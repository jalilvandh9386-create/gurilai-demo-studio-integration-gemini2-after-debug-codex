import type { AttachmentSocketId, VFXManifest } from '@gurilai/shared-types';
import { Container, Graphics } from 'pixi.js';

export type VFXParticleShape =
  | 'pixel_rect'
  | 'pixel_circle'
  | 'line'
  | 'cross'
  | 'ring'
  | 'star'
  | 'heart'
  | 'note'
  | 'confetti'
  | 'rain'
  | 'snow'
  | 'leaf'
  | 'petal'
  | 'coin'
  | 'bubble'
  | 'lightning'
  | 'sprite';

export interface VFXParticle {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  life: number;
  maxLife: number;
  scale: number;
  alpha: number;
  color: string;
  coreColor?: string;
  size: number;
  rotation: number;
  vRot: number;
  gravity: number;
  friction: number;
  flutter: number;
  phase: number;
  bounceFloor: boolean;
  shape: VFXParticleShape;
  spriteRows?: string[];
  spritePalette?: Record<string, string>;
}

export interface ActiveVFXInstance {
  id: string;
  manifest: VFXManifest;
  anchorSocket: AttachmentSocketId;
  worldX: number;
  worldY: number;
  angleRad: number;
  elapsedMs: number;
  durationMs: number;
  intensity: number;
  scale: number;
  particles: VFXParticle[];
  isComplete: boolean;
  loop?: boolean;
  spawnAccumulator: number;
  spawnMode: NonNullable<VFXManifest['spawnMode']>;
  continuous: boolean;
}

const DEFAULT_COLOR_HEX = 0xf59e0b;

function hexToNum(color: string | undefined, fallback = DEFAULT_COLOR_HEX): number {
  if (!color || typeof color !== 'string') return fallback;
  const cleaned = color.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return fallback;
  return parseInt(cleaned, 16);
}

const STAR_BITMAP = [
  '...X...',
  '..XXX..',
  'XXHXXXX',
  '.XXXXX.',
  '.XX.XX.',
  'X.....X',
];

const LEAF_BITMAP = [
  '....XX.',
  '...XHHX',
  '..XXXX.',
  '.XXXX..',
  'XX.X...',
  'X......',
];

const HEART_BITMAP = [
  '.XX.XX.',
  'XHXXXX.',
  'XXXXXXX',
  '.XXXXX.',
  '..XXX..',
  '...X...',
];

const COIN_BITMAP = [
  '.XXXX.',
  'XHHYYX',
  'XYYYYX',
  'XYYDYX',
  'XYYYYX',
  '.XXXX.',
];

const PETAL_BITMAP = [
  '.XX.',
  'XHXX',
  'XXXX',
  '.XX.',
];

const SNOW_BITMAP = [
  '...X...',
  'H..X..H',
  '.X.X.X.',
  'XXXXXXX',
  '.X.X.X.',
  'H..X..H',
  '...X...',
];

function inferEffectiveSpawnMode(manifest: VFXManifest): NonNullable<VFXManifest['spawnMode']> {
  if (manifest.spawnMode) return manifest.spawnMode;
  switch (manifest.kind) {
    case 'rain':
    case 'snow':
    case 'leaves':
    case 'petals':
    case 'coins':
      return 'sky_rain';
    case 'heart':
    case 'music_notes':
    case 'bubbles':
    case 'smoke':
      return 'rise_up';
    case 'lightning':
      return 'flash';
    case 'muzzle_flash':
    case 'bullet_trail':
    case 'energy_blast':
      return 'stream';
    case 'floating_particles':
    case 'glow':
    case 'wind':
      return 'swirl';
    default:
      return 'burst';
  }
}

export class VFXEngine {
  private container = new Container();
  private graphics = new Graphics();
  private activeInstances: ActiveVFXInstance[] = [];
  private floorY = 0;
  private pixelScale = 3;

  constructor(pixelScale = 3, floorY = 0) {
    this.pixelScale = pixelScale;
    this.floorY = floorY;
    this.container.addChild(this.graphics);
  }

  public getDisplayObject(): Container {
    return this.container;
  }

  public setFloorY(floorY: number): void {
    this.floorY = floorY;
  }

  public getActiveCount(): number {
    return this.activeInstances.length;
  }

  public clear(): void {
    this.activeInstances = [];
    if (!this.graphics.destroyed && this.graphics.context) {
      this.graphics.clear();
    }
  }

  public spawn(
    manifest: VFXManifest,
    worldPos: { x: number; y: number },
    angleRad = 0,
    loop = false
  ): ActiveVFXInstance {
    const spawnMode = inferEffectiveSpawnMode(manifest);
    const continuous =
      manifest.continuous ??
      (spawnMode === 'sky_rain' || spawnMode === 'rise_up' || spawnMode === 'swirl');
    const instance: ActiveVFXInstance = {
      id: `${manifest.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      manifest,
      anchorSocket: manifest.anchorSocket,
      worldX: worldPos.x,
      worldY: worldPos.y,
      angleRad,
      elapsedMs: 0,
      durationMs: Math.max(250, manifest.durationMs),
      intensity: manifest.intensity,
      scale: manifest.scale,
      particles: [],
      isComplete: false,
      loop,
      spawnAccumulator: 0,
      spawnMode,
      continuous,
    };

    this.initParticlesForInstance(instance);
    this.activeInstances.push(instance);
    return instance;
  }

  private resolveSpriteFrame(manifest: VFXManifest): { rows: string[]; palette: Record<string, string> } | null {
    const frames = manifest.pixelFrames;
    if (!Array.isArray(frames) || frames.length === 0) return null;
    const rawRows = frames[0]?.rows;
    if (!Array.isArray(rawRows) || rawRows.length < 3 || rawRows.length > 18) return null;
    const hasPixel = rawRows.some((r) => typeof r === 'string' && /[^.\s]/.test(r));
    if (!hasPixel) return null;
    const palette: Record<string, string> = {
      X: manifest.primaryColor || '#FACC15',
      Y: manifest.primaryColor || '#FACC15',
      S: manifest.secondaryColor || '#92400E',
      H: manifest.glowColor || '#FFFFFF',
      D: '#0F172A',
      ...(manifest.pixelPalette ?? {}),
    };
    return { rows: rawRows, palette };
  }

  private resolveShape(manifest: VFXManifest): VFXParticleShape {
    if (this.resolveSpriteFrame(manifest)) return 'sprite';
    switch (manifest.kind) {
      case 'heart':
        return 'heart';
      case 'music_notes':
        return 'note';
      case 'sound_wave':
      case 'shockwave':
      case 'water_ripple':
        return 'ring';
      case 'star':
        return 'star';
      case 'confetti':
        return 'confetti';
      case 'rain':
        return 'rain';
      case 'snow':
        return 'snow';
      case 'leaves':
        return 'leaf';
      case 'petals':
        return 'petal';
      case 'coins':
        return 'coin';
      case 'bubbles':
        return 'bubble';
      case 'lightning':
        return 'lightning';
      case 'dust_cloud':
      case 'jump_impact':
      case 'footstep':
      case 'smoke':
        return 'pixel_circle';
      case 'bullet_trail':
      case 'energy_blast':
      case 'impact_spark':
      case 'speed_line':
        return 'line';
      default:
        return 'pixel_rect';
    }
  }

  private createSingleParticle(instance: ActiveVFXInstance, index = 0): VFXParticle {
    const { manifest, worldX, worldY, angleRad, scale, spawnMode } = instance;
    const phys = manifest.physics;
    const sprite = this.resolveSpriteFrame(manifest);
    const shape = this.resolveShape(manifest);
    const baseSpeed = phys.speed * scale;
    const paletteChoices = [
      manifest.primaryColor,
      manifest.secondaryColor ?? manifest.primaryColor,
      manifest.glowColor ?? manifest.primaryColor,
    ];
    const color = paletteChoices[index % paletteChoices.length] || '#F59E0B';
    const flutter = phys.flutter ?? (spawnMode === 'sky_rain' && (shape === 'leaf' || shape === 'petal' || shape === 'snow') ? 38 : shape === 'heart' || shape === 'bubble' ? 20 : 0);

    if (spawnMode === 'sky_rain') {
      const spanX = 480;
      const startX = worldX + (Math.random() - 0.5) * spanX;
      const startY = -360 - Math.random() * 90;
      const fallSpeed =
        shape === 'rain'
          ? 7.5 + Math.random() * 2.5
          : shape === 'snow' || shape === 'petal'
            ? 1.1 + Math.random() * 1.1
            : shape === 'leaf'
              ? 1.3 + Math.random() * 1.2
              : 2.8 + Math.random() * 2.2;
      return {
        x: startX,
        y: startY,
        prevX: startX,
        prevY: startY,
        vx: shape === 'rain' ? -0.9 : (Math.random() - 0.5) * 1.2,
        vy: fallSpeed * scale,
        ax: 0,
        ay: 0,
        life: 0,
        maxLife: shape === 'rain' ? 1.4 : shape === 'snow' || shape === 'leaf' || shape === 'petal' ? 4.8 + Math.random() * 1.6 : 2.6 + Math.random() * 1.2,
        scale: shape === 'sprite' ? 1.15 : 1,
        alpha: 1,
        color,
        coreColor: manifest.glowColor ?? '#FFFFFF',
        size: shape === 'rain' ? 3 * this.pixelScale : (shape === 'sprite' ? 2.6 : 3.2) * this.pixelScale,
        rotation: (Math.random() - 0.5) * 1.4,
        vRot: shape === 'rain' ? 0 : (Math.random() - 0.5) * 3.5,
        gravity: shape === 'rain' ? 0.04 : shape === 'snow' || shape === 'leaf' || shape === 'petal' ? 0.012 : Math.max(0.06, Math.min(0.28, phys.gravity)),
        friction: 0.992,
        flutter,
        phase: Math.random() * Math.PI * 2,
        bounceFloor: shape === 'coin' || shape === 'sprite' || shape === 'confetti' ? Boolean(phys.bounce) : false,
        shape,
        ...(sprite ? { spriteRows: sprite.rows, spritePalette: sprite.palette } : {}),
      };
    }

    if (spawnMode === 'flash') {
      const startX = worldX + (Math.random() - 0.5) * 180;
      return {
        x: startX,
        y: -340,
        prevX: startX,
        prevY: -340,
        vx: 0,
        vy: 0,
        ax: 0,
        ay: 0,
        life: 0,
        maxLife: 0.22 + Math.random() * 0.16,
        scale: 1,
        alpha: 1,
        color: manifest.primaryColor || '#FEF08A',
        coreColor: '#FFFFFF',
        size: 3.5 * this.pixelScale,
        rotation: 0,
        vRot: 0,
        gravity: 0,
        friction: 1,
        flutter: 0,
        phase: 0,
        bounceFloor: false,
        shape: 'lightning',
      };
    }

    if (spawnMode === 'rise_up') {
      return {
        x: worldX + (Math.random() - 0.5) * 90,
        y: worldY + (Math.random() - 0.5) * 30,
        prevX: worldX,
        prevY: worldY,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -1.4 - Math.random() * Math.max(1.2, baseSpeed * 0.55),
        ax: 0,
        ay: 0,
        life: 0,
        maxLife: 1.2 + Math.random() * 0.9,
        scale: 1,
        alpha: 1,
        color,
        coreColor: manifest.glowColor ?? '#FFFFFF',
        size: (shape === 'sprite' ? 2.8 : 3.2) * this.pixelScale,
        rotation: 0,
        vRot: (Math.random() - 0.5) * 2,
        gravity: -0.025,
        friction: 0.99,
        flutter: flutter || 24,
        phase: Math.random() * Math.PI * 2,
        bounceFloor: false,
        shape,
        ...(sprite ? { spriteRows: sprite.rows, spritePalette: sprite.palette } : {}),
      };
    }

    if (spawnMode === 'swirl') {
      const ang = (index * 1.7 + Math.random() * Math.PI * 2);
      const r = 38 + Math.random() * 68;
      return {
        x: worldX + Math.cos(ang) * r,
        y: worldY + Math.sin(ang) * r * 0.65,
        prevX: worldX,
        prevY: worldY,
        vx: -Math.sin(ang) * 1.8,
        vy: Math.cos(ang) * 0.9 - 0.5,
        ax: 0,
        ay: 0,
        life: 0,
        maxLife: 1.2 + Math.random() * 0.8,
        scale: 1,
        alpha: 1,
        color,
        coreColor: manifest.glowColor ?? '#FFFFFF',
        size: (shape === 'sprite' ? 2.6 : 3.0) * this.pixelScale,
        rotation: 0,
        vRot: (Math.random() - 0.5) * 3,
        gravity: -0.01,
        friction: 0.985,
        flutter: 32,
        phase: ang,
        bounceFloor: false,
        shape,
        ...(sprite ? { spriteRows: sprite.rows, spritePalette: sprite.palette } : {}),
      };
    }

    if (spawnMode === 'stream') {
      const spread = (Math.random() - 0.5) * phys.spread;
      const spd = baseSpeed * (0.6 + Math.random() * 0.8);
      const angle = angleRad + spread;
      return {
        x: worldX,
        y: worldY,
        prevX: worldX,
        prevY: worldY,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        ax: 0,
        ay: 0,
        life: 0,
        maxLife: manifest.kind === 'muzzle_flash' ? 0.14 + Math.random() * 0.16 : 0.45 + Math.random() * 0.35,
        scale: 1,
        alpha: 1,
        color: index % 2 === 0 ? manifest.primaryColor : (manifest.glowColor ?? '#FEF08A'),
        coreColor: '#FFFFFF',
        size: (2 + Math.random() * 2.5) * this.pixelScale,
        rotation: angle,
        vRot: 0,
        gravity: manifest.kind === 'muzzle_flash' ? 0 : phys.gravity * 0.25,
        friction: manifest.kind === 'muzzle_flash' ? 0.9 : phys.friction,
        flutter: 0,
        phase: 0,
        bounceFloor: false,
        shape: manifest.kind === 'muzzle_flash' ? 'pixel_rect' : shape,
        ...(sprite ? { spriteRows: sprite.rows, spritePalette: sprite.palette } : {}),
      };
    }

    // Default radial burst
    const a = Math.random() * Math.PI * 2;
    const spd = baseSpeed * (0.35 + Math.random() * 1.15);
    return {
      x: worldX,
      y: worldY,
      prevX: worldX,
      prevY: worldY,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - (manifest.kind === 'debris' || manifest.kind === 'confetti' ? 2.2 : 0),
      ax: 0,
      ay: 0,
      life: 0,
      maxLife: 0.4 + Math.random() * 0.55,
      scale: 1,
      alpha: 1,
      color,
      coreColor: manifest.glowColor ?? '#FFFFFF',
      size: (shape === 'sprite' ? 2.8 : 2.6 + Math.random() * 1.6) * this.pixelScale,
      rotation: a,
      vRot: (Math.random() - 0.5) * 6,
      gravity: phys.gravity,
      friction: phys.friction,
      flutter: 0,
      phase: Math.random() * Math.PI * 2,
      bounceFloor: phys.bounce,
      shape,
      ...(sprite ? { spriteRows: sprite.rows, spritePalette: sprite.palette } : {}),
    };
  }

  private initParticlesForInstance(instance: ActiveVFXInstance): void {
    const { manifest, worldX, angleRad, intensity } = instance;
    const pCount = Math.max(1, Math.min(64, Math.round(manifest.particleCount * intensity)));

    // Keep rich muzzle flash casing bonus for combat tests
    if (manifest.kind === 'muzzle_flash') {
      for (let i = 0; i < pCount; i++) {
        instance.particles.push(this.createSingleParticle(instance, i));
      }
      instance.particles.push({
        x: worldX - Math.cos(angleRad) * 4,
        y: instance.worldY - 2,
        prevX: worldX,
        prevY: instance.worldY,
        vx: -Math.cos(angleRad) * 2 + (Math.random() - 0.5) * 1.5,
        vy: -3.5 - Math.random() * 2,
        ax: 0,
        ay: 0,
        life: 0,
        maxLife: 0.65,
        scale: 1,
        alpha: 1,
        color: '#F59E0B',
        size: 2 * this.pixelScale,
        rotation: 0,
        vRot: 14 + Math.random() * 10,
        gravity: 0.35,
        friction: 0.98,
        flutter: 0,
        phase: 0,
        bounceFloor: true,
        shape: 'line',
      });
      return;
    }

    const initialCount = instance.continuous ? Math.min(18, pCount) : pCount;
    for (let i = 0; i < initialCount; i++) {
      const p = this.createSingleParticle(instance, i);
      if (instance.spawnMode === 'sky_rain') {
        // Stagger across sky height so frame 1 already looks lush instead of empty
        p.y = -360 + Math.random() * 260;
      }
      instance.particles.push(p);
    }
  }

  public update(dtSec: number): void {
    if (this.graphics.destroyed || !this.graphics.context) return;
    const dt = Math.min(0.1, Math.max(0.001, dtSec));
    this.graphics.clear();

    for (let i = this.activeInstances.length - 1; i >= 0; i--) {
      const inst = this.activeInstances[i];
      inst.elapsedMs += dt * 1000;

      // Continuous emitter spawns fresh particles during the active window
      if (inst.continuous && (inst.loop || inst.elapsedMs < inst.durationMs)) {
        const ratePerSec =
          inst.spawnMode === 'sky_rain'
            ? Math.max(8, Math.min(36, Math.round(inst.manifest.particleCount * 0.65 * inst.intensity)))
            : Math.max(4, Math.min(16, Math.round(inst.manifest.particleCount * 0.3 * inst.intensity)));
        inst.spawnAccumulator += dt * ratePerSec;
        while (inst.spawnAccumulator >= 1 && inst.particles.length < 72 && this.activeInstances.reduce((s, a) => s + a.particles.length, 0) < 180) {
          inst.spawnAccumulator -= 1;
          inst.particles.push(this.createSingleParticle(inst, inst.particles.length));
        }
      } else if (inst.spawnMode === 'flash' && inst.elapsedMs < inst.durationMs) {
        inst.spawnAccumulator += dt * 2.2;
        if (inst.spawnAccumulator >= 1) {
          inst.spawnAccumulator -= 1;
          inst.particles.push(this.createSingleParticle(inst, inst.particles.length));
        }
      }

      let aliveParticles = 0;
      const nextParticles: VFXParticle[] = [];
      for (const p of inst.particles) {
        p.life += dt;
        if (p.life >= p.maxLife) {
          if (inst.loop && !inst.continuous && !inst.isComplete) {
            p.life = 0;
            p.x = inst.worldX;
            p.y = inst.worldY;
          } else {
            continue;
          }
        }

        aliveParticles++;
        p.prevX = p.x;
        p.prevY = p.y;

        p.vx += p.ax * dt;
        p.vy += (p.ay + p.gravity * 60) * dt;
        p.vx *= Math.pow(p.friction, dt * 60);
        p.vy *= Math.pow(p.friction, dt * 60);

        const swayOffset = p.flutter > 0 ? Math.sin(p.life * 3.4 + p.phase) * p.flutter * dt : 0;
        p.x += p.vx * dt * 60 + swayOffset;
        p.y += p.vy * dt * 60;
        p.rotation += p.vRot * dt;

        // Floor bounce / settle
        if (p.bounceFloor && p.y >= this.floorY) {
          p.y = this.floorY;
          p.vy = -Math.abs(p.vy) * 0.42;
          p.vx *= 0.68;
        }

        const progress = p.life / p.maxLife;
        p.alpha =
          p.shape === 'rain' || p.shape === 'snow' || p.shape === 'leaf' || p.shape === 'petal'
            ? Math.max(0, Math.min(1, progress > 0.85 ? (1 - progress) / 0.15 : 1))
            : Math.max(0, 1 - Math.pow(progress, 1.8));

        if (p.y < this.floorY + 36) {
          this.renderParticle(p);
          nextParticles.push(p);
        }
      }
      inst.particles = nextParticles;

      if (!inst.loop && aliveParticles === 0 && inst.elapsedMs >= inst.durationMs) {
        inst.isComplete = true;
        this.activeInstances.splice(i, 1);
      }
    }
  }

  private drawBitmap(
    x: number,
    y: number,
    rows: string[],
    palette: Record<string, string>,
    unit: number,
    alpha: number,
    outline = true
  ): void {
    const g = this.graphics;
    const h = rows.length;
    const w = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const ox = Math.round(x - (w * unit) / 2);
    const oy = Math.round(y - (h * unit) / 2);

    if (outline) {
      for (let r = 0; r < h; r++) {
        const row = rows[r];
        for (let c = 0; c < row.length; c++) {
          const ch = row[c];
          if (!ch || ch === '.' || ch === ' ') continue;
          g.rect(ox + c * unit - 1, oy + r * unit - 1, unit + 2, unit + 2).fill({
            color: 0x0d0c12,
            alpha: alpha * 0.65,
          });
        }
      }
    }

    for (let r = 0; r < h; r++) {
      const row = rows[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (!ch || ch === '.' || ch === ' ') continue;
        const hex = hexToNum(palette[ch], DEFAULT_COLOR_HEX);
        g.rect(ox + c * unit, oy + r * unit, unit, unit).fill({
          color: hex,
          alpha,
        });
      }
    }
  }

  private renderParticle(p: VFXParticle): void {
    if (p.alpha <= 0.01) return;
    const g = this.graphics;
    const colorHex = hexToNum(p.color, DEFAULT_COLOR_HEX);
    const coreHex = hexToNum(p.coreColor, 0xffffff);
    const half = Math.round(p.size / 2);

    switch (p.shape) {
      case 'sprite': {
        if (p.spriteRows && p.spritePalette) {
          const u = Math.max(2, Math.round(p.size * 0.34));
          this.drawBitmap(p.x, p.y, p.spriteRows, p.spritePalette, u, p.alpha, true);
        }
        break;
      }

      case 'pixel_rect':
        g.rect(Math.round(p.x - half), Math.round(p.y - half), Math.round(p.size), Math.round(p.size)).fill({
          color: colorHex,
          alpha: p.alpha,
        });
        if (p.coreColor && p.size >= 3) {
          g.rect(Math.round(p.x - half + 1), Math.round(p.y - half + 1), Math.round(p.size - 2), Math.round(p.size - 2)).fill({
            color: coreHex,
            alpha: p.alpha,
          });
        }
        break;

      case 'pixel_circle':
        g.circle(Math.round(p.x), Math.round(p.y), Math.max(2, half)).fill({
          color: colorHex,
          alpha: p.alpha,
        });
        break;

      case 'line': {
        const x2 = p.x - p.vx * 2;
        const y2 = p.y - p.vy * 2;
        g.moveTo(p.x, p.y).lineTo(x2, y2).stroke({
          width: Math.max(1, Math.round(this.pixelScale)),
          color: colorHex,
          alpha: p.alpha,
        });
        break;
      }

      case 'ring':
        g.circle(Math.round(p.x), Math.round(p.y), Math.max(2, half)).stroke({
          width: this.pixelScale,
          color: colorHex,
          alpha: p.alpha,
        });
        break;

      case 'star': {
        const u = Math.max(2, Math.round(p.size * 0.3));
        this.drawBitmap(p.x, p.y, STAR_BITMAP, { X: p.color, H: p.coreColor ?? '#FFFFFF' }, u, p.alpha, true);
        break;
      }

      case 'heart': {
        const u = Math.max(2, Math.round(p.size * 0.3));
        this.drawBitmap(p.x, p.y, HEART_BITMAP, { X: p.color, H: p.coreColor ?? '#FFFFFF' }, u, p.alpha, true);
        break;
      }

      case 'leaf': {
        const u = Math.max(2, Math.round(p.size * 0.32));
        this.drawBitmap(p.x, p.y, LEAF_BITMAP, { X: p.color, H: p.coreColor ?? '#FDE047' }, u, p.alpha, true);
        break;
      }

      case 'petal': {
        const u = Math.max(2, Math.round(p.size * 0.3));
        this.drawBitmap(p.x, p.y, PETAL_BITMAP, { X: p.color, H: p.coreColor ?? '#FFE4E6' }, u, p.alpha, false);
        break;
      }

      case 'coin': {
        const u = Math.max(2, Math.round(p.size * 0.3));
        this.drawBitmap(
          p.x,
          p.y,
          COIN_BITMAP,
          { X: '#B45309', Y: p.color || '#FACC15', H: '#FFFFFF', D: '#D97706' },
          u,
          p.alpha,
          true
        );
        break;
      }

      case 'bubble': {
        const r = Math.max(4, Math.round(p.size * 0.65));
        g.circle(Math.round(p.x), Math.round(p.y), r).fill({ color: colorHex, alpha: p.alpha * 0.28 });
        g.circle(Math.round(p.x), Math.round(p.y), r).stroke({ width: 2, color: coreHex, alpha: p.alpha * 0.85 });
        g.rect(Math.round(p.x - r * 0.45), Math.round(p.y - r * 0.45), 3, 3).fill({ color: 0xffffff, alpha: p.alpha });
        break;
      }

      case 'rain': {
        g.moveTo(p.x, p.y).lineTo(p.x + 3, p.y - 16).stroke({
          width: 2.2,
          color: colorHex,
          alpha: p.alpha * 0.9,
        });
        break;
      }

      case 'snow': {
        const u = Math.max(1.5, Math.round(p.size * 0.25));
        this.drawBitmap(p.x, p.y, SNOW_BITMAP, { X: p.color, H: '#BAE6FD' }, u, p.alpha * 0.95, false);
        break;
      }

      case 'lightning': {
        // Jagged dramatic vertical lightning bolt from top of canvas down to floor
        let lx = p.x;
        let ly = -350;
        const segments = 7;
        const stepY = (this.floorY - ly) / segments;
        for (let s = 0; s < segments; s++) {
          const nx = lx + (Math.random() - 0.5) * 44;
          const ny = ly + stepY;
          g.moveTo(lx, ly).lineTo(nx, ny).stroke({ width: 6, color: colorHex, alpha: p.alpha * 0.65 });
          g.moveTo(lx, ly).lineTo(nx, ny).stroke({ width: 2.5, color: 0xffffff, alpha: p.alpha });
          lx = nx;
          ly = ny;
        }
        break;
      }

      case 'note': {
        const u = Math.max(2, Math.round(p.size * 0.28));
        const nx = Math.round(p.x);
        const ny = Math.round(p.y);
        g.ellipse(nx - u, ny + u, u * 1.4, u).fill({ color: colorHex, alpha: p.alpha });
        g.rect(nx, ny - u * 3, u * 0.8, u * 4).fill({ color: colorHex, alpha: p.alpha });
        g.rect(nx, ny - u * 3, u * 2.2, u).fill({ color: colorHex, alpha: p.alpha });
        break;
      }

      case 'confetti': {
        g.rect(Math.round(p.x - half), Math.round(p.y - half * 0.5), Math.round(p.size), Math.round(p.size * 0.55)).fill({
          color: colorHex,
          alpha: p.alpha,
        });
        break;
      }
    }
  }
}
