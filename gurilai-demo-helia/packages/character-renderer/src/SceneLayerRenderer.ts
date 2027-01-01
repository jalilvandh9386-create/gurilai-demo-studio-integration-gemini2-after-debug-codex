import type { SceneSpec } from '@gurilai/shared-types';
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { buildArticulatedPartTexture } from './PixelArtBuilder';

/**
 * Renders the multi-layer environment behind Gurilai and optional foreground
 * overlays (such as an airplane cockpit window frame + flight yoke).
 */
export class SceneLayerRenderer {
  public readonly backgroundContainer = new Container();
  public readonly foregroundContainer = new Container();

  private bgGraphics = new Graphics();
  private fgGraphics = new Graphics();
  private customBgSprite: Sprite | null = null;
  private customLayerSprites: Sprite[] = [];
  private lastSceneKey = '';

  constructor() {
    this.backgroundContainer.addChild(this.bgGraphics);
    this.foregroundContainer.addChild(this.fgGraphics);
  }

  public renderScene(scene: SceneSpec | null, width: number, height: number, timeSec: number): void {
    const pixelKey = scene?.pixelArtSpec
      ? `${scene.pixelArtSpec.name}_${scene.pixelArtSpec.parts.map((p) => `${p.id}:${p.width}x${p.height}:${p.shapes.length}`).join(',')}`
      : '';
    const key = `${scene?.id ?? 'default'}_${scene?.backgroundUrl ?? ''}_${pixelKey}_${Math.round(width)}_${Math.round(height)}`;
    const sway = Math.sin(timeSec * 0.45) * 6;

    // Subtle parallax offset
    this.backgroundContainer.x = sway * (scene?.parallaxStrength ?? 0.25);

    if (key !== this.lastSceneKey) {
      this.lastSceneKey = key;
      this.redrawStaticScene(scene, width, height);
    }
  }

  private redrawStaticScene(scene: SceneSpec | null, width: number, height: number): void {
    const bg = this.bgGraphics;
    const fg = this.fgGraphics;
    bg.clear();
    fg.clear();

    if (this.customBgSprite) {
      this.backgroundContainer.removeChild(this.customBgSprite);
      this.customBgSprite.destroy();
      this.customBgSprite = null;
    }

    for (const sp of this.customLayerSprites) {
      sp.parent?.removeChild(sp);
      sp.destroy();
    }
    this.customLayerSprites = [];

    const w = Math.max(400, width + 60);
    const h = Math.max(400, height);
    const left = -w / 2;
    const top = -h / 2;

    if (!scene) {
      // No pre-applied background: leave canvas clean until user prompt requests a scene
      return;
    }

    // If AI generated a custom environment image, layer it cleanly with aspect-preserving cover
    if (scene.backgroundUrl) {
      try {
        const tex = Texture.from(scene.backgroundUrl);
        if (tex && tex.source) {
          tex.source.scaleMode = 'nearest';
        }
        const sprite = new Sprite(tex);
        sprite.anchor.set(0.5, 0.5);
        const tw = Math.max(1, tex.width || 1536);
        const th = Math.max(1, tex.height || 1024);
        const coverScale = Math.max(w / tw, h / th);
        sprite.width = tw * coverScale;
        sprite.height = th * coverScale;
        this.customBgSprite = sprite;
        this.backgroundContainer.addChildAt(sprite, 0);
      } catch {
        // Fallback to procedural scene below
      }
    }

    const pal = scene.palette;
    const kind = scene.proceduralKind ?? scene.mood;

    if (!scene.backgroundUrl && scene.pixelArtSpec && scene.pixelArtSpec.parts.length > 0) {
      // Crisp stepped pixel backdrop bands beneath custom pixel-art scenery layers
      bg.rect(left, top, w, h * 0.48).fill(pal.skyTop);
      bg.rect(left, top + h * 0.48, w, h * 0.28).fill(pal.skyBottom);
      bg.rect(left, 112, w, h).fill(pal.ground);
      bg.rect(left, 112, w, 4).fill(pal.midground);

      const stageScale = Math.max(2.6, Math.min(w, h) / 145);
      const specScale = scene.pixelArtSpec.defaultScale ?? 1;

      for (const part of scene.pixelArtSpec.parts) {
        const tex = buildArticulatedPartTexture(part);
        const sprite = new Sprite(tex);
        sprite.anchor.set(part.pivotX ?? 0.5, part.pivotY ?? 0.5);
        sprite.scale.set(stageScale * specScale);
        sprite.x = (part.x * stageScale) / 3;
        sprite.y = (part.y * stageScale) / 3 + Math.round(h * 0.14);
        sprite.rotation = part.rotation ?? 0;

        if (part.layer === 'in_front_of_character') {
          this.foregroundContainer.addChild(sprite);
        } else {
          this.backgroundContainer.addChild(sprite);
        }
        this.customLayerSprites.push(sprite);
      }
      return;
    }

    if (!scene.backgroundUrl) {
      // Sky gradient bands (pixel-art stepped sky)
      bg.rect(left, top, w, h * 0.45).fill(pal.skyTop);
      bg.rect(left, top + h * 0.45, w, h * 0.3).fill(pal.skyBottom);

      if (kind === 'stadium') {
        // Distant stands
        bg.rect(left, 10, w, 120).fill(pal.midground);
        // Crowd pixel dots
        for (let cx = left + 20; cx < left + w - 20; cx += 18) {
          bg.rect(cx, 35, 8, 8).fill('#3B82F6');
          bg.rect(cx + 8, 52, 8, 8).fill('#F8FAFC');
          bg.rect(cx + 3, 72, 8, 8).fill('#60A5FA');
        }
        // Stadium floodlight towers
        bg.rect(-230, -190, 16, 200).fill('#334155');
        bg.rect(-254, -205, 64, 24).fill('#E2E8F0');
        bg.rect(214, -190, 16, 200).fill('#334155');
        bg.rect(190, -205, 64, 24).fill('#E2E8F0');
        // Pitch turf stripes
        bg.rect(left, 118, w, h).fill('#15803D');
        for (let sx = left; sx < left + w; sx += 96) {
          bg.rect(sx, 118, 48, h).fill('#16A34A');
        }
        // White touchline & goalposts
        bg.rect(left, 134, w, 4).fill('#FFFFFF');
        bg.rect(-140, -10, 8, 144).fill('#FFFFFF');
        bg.rect(132, -10, 8, 144).fill('#FFFFFF');
        bg.rect(-140, -10, 280, 8).fill('#FFFFFF');
      } else if (kind === 'cockpit') {
        // High-altitude clouds outside cockpit window
        bg.rect(left, 40, w, 90).fill('#E0F2FE');
        bg.circle(-180, 40, 48).fill('#FFFFFF');
        bg.circle(-130, 32, 58).fill('#FFFFFF');
        bg.circle(150, 48, 52).fill('#FFFFFF');
        bg.circle(200, 38, 44).fill('#FFFFFF');
        // Pilot seat backrest behind Gurilai
        bg.roundRect(-84, -150, 168, 250, 16).fill('#1E293B');
        bg.roundRect(-72, -138, 144, 226, 12).fill('#334155');

        // Foreground cockpit windshield mullions + instrument glareshield + flight yoke
        fg.rect(left, top, 36, h).fill('#0F172A');
        fg.rect(left + w - 36, top, 36, h).fill('#0F172A');
        fg.rect(left, top, w, 34).fill('#0F172A');
        // Angled cockpit struts
        fg.moveTo(left + 36, top + 34).lineTo(-140, 85).stroke({ width: 12, color: '#1E293B' });
        fg.moveTo(left + w - 36, top + 34).lineTo(140, 85).stroke({ width: 12, color: '#1E293B' });
        // Lower avionics instrument console
        fg.rect(left, 118, w, h).fill('#1E293B');
        fg.rect(left, 114, w, 6).fill('#475569');
        // Artificial horizon & flight gauges
        fg.roundRect(-140, 136, 76, 48, 6).fill('#0F172A');
        fg.rect(-132, 144, 60, 16).fill('#0284C7');
        fg.rect(-132, 160, 60, 16).fill('#92400E');
        fg.roundRect(64, 136, 76, 48, 6).fill('#0F172A');
        fg.rect(74, 146, 18, 8).fill('#22C55E');
        fg.rect(98, 146, 32, 8).fill('#38BDF8');
        fg.rect(74, 162, 56, 8).fill('#F59E0B');
        // Flight yoke in center
        fg.rect(-6, 122, 12, 60).fill('#0F172A');
        fg.roundRect(-56, 98, 112, 26, 8).fill('#334155');
        fg.roundRect(-52, 104, 104, 14, 4).fill('#0F172A');
      } else if (kind === 'stage' || scene.mood === 'night') {
        // Twilight groove stage with spotlight cones
        bg.moveTo(-220, top).lineTo(-50, 150).lineTo(90, 150).closePath().fill({ color: '#38BDF8', alpha: 0.1 });
        bg.moveTo(220, top).lineTo(50, 150).lineTo(-90, 150).closePath().fill({ color: '#FACC15', alpha: 0.08 });
        bg.rect(left, 124, w, h).fill(pal.ground);
        bg.rect(left, 124, w, 4).fill(pal.accent);
      } else {
        // Jungle / Day / Clinic / Office clean architectural horizon
        bg.rect(left, 118, w, h).fill(pal.ground);
        bg.rect(left, 118, w, 4).fill(pal.midground);
        bg.circle(-210, 45, 76).fill({ color: pal.midground, alpha: 0.45 });
        bg.circle(215, 55, 88).fill({ color: pal.midground, alpha: 0.45 });
      }
    }
  }
}
