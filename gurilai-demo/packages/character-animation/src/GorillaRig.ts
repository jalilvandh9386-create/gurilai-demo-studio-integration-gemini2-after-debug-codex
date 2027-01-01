import type {
  AttachmentSocketId,
  BoneDefinition,
  BoneId,
  BoneTransformState,
} from '@gurilai/shared-types';
import { BONE_IDS } from '@gurilai/shared-types';

/**
 * Canonical 46-bone acrobatic hierarchy matching Gurilai's 3x cel-shaded pixel rig
 * including center-of-mass body_pivot, waist hinge, articulated ankles/toes, and 10 finger bones.
 * Coordinate system: character origin (0, 0) is ground-center directly between feet.
 * Negative Y is UP.
 */
export const GORILLA_SKELETON_DEFINITIONS: Record<BoneId, BoneDefinition> = {
  root: {
    id: 'root',
    parent: null,
    x: 0,
    y: 0,
    length: 0,
    defaultAngle: 0,
    minAngle: -Math.PI * 2,
    maxAngle: Math.PI * 2,
    allowTranslation: true,
  },
  body_pivot: {
    id: 'body_pivot',
    parent: 'root',
    x: 0,
    y: -90,
    length: 3,
    defaultAngle: 0,
    minAngle: -Math.PI * 2,
    maxAngle: Math.PI * 2,
    allowTranslation: true,
  },
  pelvis: {
    id: 'pelvis',
    parent: 'body_pivot',
    x: 0,
    y: 3,
    length: 12,
    defaultAngle: 0,
    minAngle: -1.35,
    maxAngle: 1.35,
    allowTranslation: true,
  },
  waist: {
    id: 'waist',
    parent: 'pelvis',
    x: 0,
    y: -12,
    length: 12,
    defaultAngle: 0,
    minAngle: -1.1,
    maxAngle: 1.1,
    allowTranslation: true,
  },
  spine: {
    id: 'spine',
    parent: 'waist',
    x: 0,
    y: -12,
    length: 27,
    defaultAngle: 0,
    minAngle: -1.0,
    maxAngle: 1.0,
    allowTranslation: true,
  },
  chest: {
    id: 'chest',
    parent: 'spine',
    x: 0,
    y: -27,
    length: 24,
    defaultAngle: 0,
    minAngle: -1.0,
    maxAngle: 1.0,
    allowTranslation: true,
  },
  neck: {
    id: 'neck',
    parent: 'chest',
    x: 0,
    y: -24,
    length: 15,
    defaultAngle: 0,
    minAngle: -0.65,
    maxAngle: 0.65,
    allowTranslation: true,
  },
  head: {
    id: 'head',
    parent: 'neck',
    x: 0,
    y: -15,
    length: 129,
    defaultAngle: 0,
    minAngle: -1.05,
    maxAngle: 1.05,
    allowTranslation: true,
  },

  // Left arm (-X side, axis-aligned resting geometry matching reference sprite)
  left_shoulder: {
    id: 'left_shoulder',
    parent: 'chest',
    x: -39,
    y: -33,
    length: 18,
    defaultAngle: 0,
    minAngle: -1.2,
    maxAngle: 1.2,
    allowTranslation: true,
  },
  left_upper_arm: {
    id: 'left_upper_arm',
    parent: 'left_shoulder',
    x: -18,
    y: 0,
    length: 56,
    defaultAngle: 0,
    minAngle: -2.6,
    maxAngle: 3.35,
  },
  left_forearm: {
    id: 'left_forearm',
    parent: 'left_upper_arm',
    x: -15,
    y: 54,
    length: 27,
    defaultAngle: 0,
    minAngle: -2.75,
    maxAngle: 2.75,
  },
  left_wrist: {
    id: 'left_wrist',
    parent: 'left_forearm',
    x: -4.5,
    y: 27,
    length: 3,
    defaultAngle: 0,
    minAngle: -1.35,
    maxAngle: 1.35,
  },
  left_hand: {
    id: 'left_hand',
    parent: 'left_wrist',
    x: 0,
    y: 3,
    length: 14,
    defaultAngle: 0,
    minAngle: -1.1,
    maxAngle: 1.1,
  },
  left_thumb: {
    id: 'left_thumb',
    parent: 'left_hand',
    x: 13.5,
    y: 9,
    length: 10,
    defaultAngle: -0.45,
    minAngle: -2.2,
    maxAngle: 2.2,
    allowTranslation: true,
  },
  left_index: {
    id: 'left_index',
    parent: 'left_hand',
    x: 7.5,
    y: 17.5,
    length: 12,
    defaultAngle: -0.08,
    minAngle: -2.4,
    maxAngle: 2.4,
    allowTranslation: true,
  },
  left_middle: {
    id: 'left_middle',
    parent: 'left_hand',
    x: 1.5,
    y: 19,
    length: 13,
    defaultAngle: 0,
    minAngle: -2.4,
    maxAngle: 2.4,
    allowTranslation: true,
  },
  left_ring: {
    id: 'left_ring',
    parent: 'left_hand',
    x: -4.5,
    y: 18,
    length: 11.5,
    defaultAngle: 0.08,
    minAngle: -2.4,
    maxAngle: 2.4,
    allowTranslation: true,
  },
  left_pinky: {
    id: 'left_pinky',
    parent: 'left_hand',
    x: -10.5,
    y: 15.5,
    length: 9.5,
    defaultAngle: 0.22,
    minAngle: -2.4,
    maxAngle: 2.4,
    allowTranslation: true,
  },

  // Right arm (+X side)
  right_shoulder: {
    id: 'right_shoulder',
    parent: 'chest',
    x: 39,
    y: -33,
    length: 18,
    defaultAngle: 0,
    minAngle: -1.2,
    maxAngle: 1.2,
    allowTranslation: true,
  },
  right_upper_arm: {
    id: 'right_upper_arm',
    parent: 'right_shoulder',
    x: 18,
    y: 0,
    length: 56,
    defaultAngle: 0,
    minAngle: -3.35,
    maxAngle: 2.6,
  },
  right_forearm: {
    id: 'right_forearm',
    parent: 'right_upper_arm',
    x: 15,
    y: 54,
    length: 27,
    defaultAngle: 0,
    minAngle: -2.75,
    maxAngle: 2.75,
  },
  right_wrist: {
    id: 'right_wrist',
    parent: 'right_forearm',
    x: 4.5,
    y: 27,
    length: 3,
    defaultAngle: 0,
    minAngle: -1.35,
    maxAngle: 1.35,
  },
  right_hand: {
    id: 'right_hand',
    parent: 'right_wrist',
    x: 0,
    y: 3,
    length: 14,
    defaultAngle: 0,
    minAngle: -1.1,
    maxAngle: 1.1,
  },
  right_thumb: {
    id: 'right_thumb',
    parent: 'right_hand',
    x: -13.5,
    y: 9,
    length: 10,
    defaultAngle: 0.45,
    minAngle: -2.2,
    maxAngle: 2.2,
    allowTranslation: true,
  },
  right_index: {
    id: 'right_index',
    parent: 'right_hand',
    x: -7.5,
    y: 17.5,
    length: 12,
    defaultAngle: 0.08,
    minAngle: -2.4,
    maxAngle: 2.4,
    allowTranslation: true,
  },
  right_middle: {
    id: 'right_middle',
    parent: 'right_hand',
    x: -1.5,
    y: 19,
    length: 13,
    defaultAngle: 0,
    minAngle: -2.4,
    maxAngle: 2.4,
    allowTranslation: true,
  },
  right_ring: {
    id: 'right_ring',
    parent: 'right_hand',
    x: 4.5,
    y: 18,
    length: 11.5,
    defaultAngle: -0.08,
    minAngle: -2.4,
    maxAngle: 2.4,
    allowTranslation: true,
  },
  right_pinky: {
    id: 'right_pinky',
    parent: 'right_hand',
    x: 10.5,
    y: 15.5,
    length: 9.5,
    defaultAngle: -0.22,
    minAngle: -2.4,
    maxAngle: 2.4,
    allowTranslation: true,
  },

  // Left leg (-X side)
  left_hip: {
    id: 'left_hip',
    parent: 'pelvis',
    x: -31.5,
    y: -3,
    length: 4,
    defaultAngle: 0,
    minAngle: -1.4,
    maxAngle: 1.4,
    allowTranslation: true,
  },
  left_thigh: {
    id: 'left_thigh',
    parent: 'left_hip',
    x: 0,
    y: 0,
    length: 36,
    defaultAngle: 0,
    minAngle: -2.6,
    maxAngle: 2.6,
    allowTranslation: true,
  },
  left_lower_leg: {
    id: 'left_lower_leg',
    parent: 'left_thigh',
    x: -3,
    y: 36,
    length: 30,
    defaultAngle: 0,
    minAngle: -2.6,
    maxAngle: 2.6,
  },
  left_ankle: {
    id: 'left_ankle',
    parent: 'left_lower_leg',
    x: 0,
    y: 30,
    length: 2,
    defaultAngle: 0,
    minAngle: -1.25,
    maxAngle: 1.25,
    allowTranslation: true,
  },
  left_foot: {
    id: 'left_foot',
    parent: 'left_ankle',
    x: 0,
    y: 0,
    length: 24,
    defaultAngle: 0,
    minAngle: -0.95,
    maxAngle: 0.95,
  },
  left_toe: {
    id: 'left_toe',
    parent: 'left_foot',
    x: -6,
    y: 12,
    length: 8,
    defaultAngle: 0,
    minAngle: -1.0,
    maxAngle: 1.0,
    allowTranslation: true,
  },

  // Right leg (+X side)
  right_hip: {
    id: 'right_hip',
    parent: 'pelvis',
    x: 31.5,
    y: -3,
    length: 4,
    defaultAngle: 0,
    minAngle: -1.4,
    maxAngle: 1.4,
    allowTranslation: true,
  },
  right_thigh: {
    id: 'right_thigh',
    parent: 'right_hip',
    x: 0,
    y: 0,
    length: 36,
    defaultAngle: 0,
    minAngle: -2.6,
    maxAngle: 2.6,
    allowTranslation: true,
  },
  right_lower_leg: {
    id: 'right_lower_leg',
    parent: 'right_thigh',
    x: 3,
    y: 36,
    length: 30,
    defaultAngle: 0,
    minAngle: -2.6,
    maxAngle: 2.6,
  },
  right_ankle: {
    id: 'right_ankle',
    parent: 'right_lower_leg',
    x: 0,
    y: 30,
    length: 2,
    defaultAngle: 0,
    minAngle: -1.25,
    maxAngle: 1.25,
    allowTranslation: true,
  },
  right_foot: {
    id: 'right_foot',
    parent: 'right_ankle',
    x: 0,
    y: 0,
    length: 24,
    defaultAngle: 0,
    minAngle: -0.95,
    maxAngle: 0.95,
  },
  right_toe: {
    id: 'right_toe',
    parent: 'right_foot',
    x: 6,
    y: 12,
    length: 8,
    defaultAngle: 0,
    minAngle: -1.0,
    maxAngle: 1.0,
    allowTranslation: true,
  },

  // Articulated upper-back wing attachments (layered behind torso & arms)
  left_wing: {
    id: 'left_wing',
    parent: 'chest',
    x: -20,
    y: -24,
    length: 145,
    defaultAngle: 0,
    minAngle: -1.15,
    maxAngle: 1.15,
    allowTranslation: true,
  },
  right_wing: {
    id: 'right_wing',
    parent: 'chest',
    x: 20,
    y: -24,
    length: 145,
    defaultAngle: 0,
    minAngle: -1.15,
    maxAngle: 1.15,
    allowTranslation: true,
  },

  // Facial bones (children of head @ chin pivot y=-177; 3x pixel scale matching 60x46 head texels)
  left_eye: {
    id: 'left_eye',
    parent: 'head',
    x: -24,
    y: -63,
    length: 22,
    defaultAngle: 0,
    minAngle: -0.2,
    maxAngle: 0.2,
    allowTranslation: true,
  },
  right_eye: {
    id: 'right_eye',
    parent: 'head',
    x: 24,
    y: -63,
    length: 22,
    defaultAngle: 0,
    minAngle: -0.2,
    maxAngle: 0.2,
    allowTranslation: true,
  },
  left_eyelid: {
    id: 'left_eyelid',
    parent: 'left_eye',
    x: 0,
    y: 0,
    length: 12,
    defaultAngle: 0,
    minAngle: -0.2,
    maxAngle: 0.2,
    allowTranslation: true,
  },
  right_eyelid: {
    id: 'right_eyelid',
    parent: 'right_eye',
    x: 0,
    y: 0,
    length: 12,
    defaultAngle: 0,
    minAngle: -0.2,
    maxAngle: 0.2,
    allowTranslation: true,
  },
  left_eyebrow: {
    id: 'left_eyebrow',
    parent: 'head',
    x: -24,
    y: -85.5,
    length: 16,
    defaultAngle: 0,
    minAngle: -0.5,
    maxAngle: 0.5,
    allowTranslation: true,
  },
  right_eyebrow: {
    id: 'right_eyebrow',
    parent: 'head',
    x: 24,
    y: -85.5,
    length: 16,
    defaultAngle: 0,
    minAngle: -0.5,
    maxAngle: 0.5,
    allowTranslation: true,
  },
  mouth: {
    id: 'mouth',
    parent: 'head',
    x: 0,
    y: -21,
    length: 24,
    defaultAngle: 0,
    minAngle: -0.25,
    maxAngle: 0.25,
    allowTranslation: true,
  },
  jaw: {
    id: 'jaw',
    parent: 'head',
    x: 0,
    y: -15,
    length: 12,
    defaultAngle: 0,
    minAngle: -0.2,
    maxAngle: 0.2,
    allowTranslation: true,
  },
};

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export class GorillaRig {
  private definitions = GORILLA_SKELETON_DEFINITIONS;
  private transforms: Record<BoneId, BoneTransformState>;
  private orderedBones: BoneId[];

  constructor() {
    this.orderedBones = this.computeTopologicalOrder();
    this.transforms = {} as Record<BoneId, BoneTransformState>;
    this.resetToDefaultPose();
  }

  private computeTopologicalOrder(): BoneId[] {
    const visited = new Set<BoneId>();
    const order: BoneId[] = [];
    const visit = (id: BoneId) => {
      if (visited.has(id)) return;
      const def = this.definitions[id];
      if (def.parent) {
        visit(def.parent);
      }
      visited.add(id);
      order.push(id);
    };
    for (const id of BONE_IDS) {
      visit(id);
    }
    return order;
  }

  public getDefinitions(): Record<BoneId, BoneDefinition> {
    return this.definitions;
  }

  public getOrderedBoneIds(): BoneId[] {
    return this.orderedBones;
  }

  public resetToDefaultPose(): void {
    for (const id of this.orderedBones) {
      const def = this.definitions[id];
      this.transforms[id] = {
        id,
        localX: def.x,
        localY: def.y,
        localRotation: def.defaultAngle,
        worldX: 0,
        worldY: 0,
        worldRotation: 0,
        scaleX: 1,
        scaleY: 1,
      };
    }
    this.solveForwardKinematics();
  }

  public setBoneLocalRotation(id: BoneId, angleRad: number): void {
    const def = this.definitions[id];
    const t = this.transforms[id];
    if (!def || !t) return;
    t.localRotation = clamp(angleRad, def.minAngle, def.maxAngle);
  }

  public setBoneLocalOffset(id: BoneId, dx: number, dy: number): void {
    const def = this.definitions[id];
    const t = this.transforms[id];
    if (!def || !t) return;
    if (def.allowTranslation) {
      t.localX = def.x + dx;
      t.localY = def.y + dy;
    }
  }

  public setBoneScale(id: BoneId, scaleX: number, scaleY: number): void {
    const t = this.transforms[id];
    if (!t) return;
    t.scaleX = clamp(scaleX, 0.3, 1.6);
    t.scaleY = clamp(scaleY, 0.3, 1.6);
  }

  public getBoneTransform(id: BoneId): BoneTransformState {
    return this.transforms[id];
  }

  public getAllTransforms(): Record<BoneId, BoneTransformState> {
    const copy = {} as Record<BoneId, BoneTransformState>;
    for (const id of this.orderedBones) {
      copy[id] = { ...this.transforms[id] };
    }
    return copy;
  }

  public solveForwardKinematics(): void {
    for (const id of this.orderedBones) {
      const def = this.definitions[id];
      const t = this.transforms[id];
      if (!def.parent) {
        t.worldX = t.localX;
        t.worldY = t.localY;
        t.worldRotation = t.localRotation;
      } else {
        const p = this.transforms[def.parent];
        const cos = Math.cos(p.worldRotation);
        const sin = Math.sin(p.worldRotation);
        const sx = t.localX * p.scaleX;
        const sy = t.localY * p.scaleY;
        t.worldX = p.worldX + sx * cos - sy * sin;
        t.worldY = p.worldY + sx * sin + sy * cos;
        t.worldRotation = p.worldRotation + t.localRotation;
      }
    }
  }

  public getSocketWorldTransform(socket: AttachmentSocketId): {
    x: number;
    y: number;
    rotation: number;
    boneId: BoneId;
  } {
    const head = this.transforms.head;
    const neck = this.transforms.neck;
    const chest = this.transforms.chest;
    const pelvis = this.transforms.pelvis;
    const lWrist = this.transforms.left_wrist;
    const rWrist = this.transforms.right_wrist;
    const lHand = this.transforms.left_hand;
    const rHand = this.transforms.right_hand;
    const root = this.transforms.root;

    const projectFrom = (bone: BoneTransformState, ox: number, oy: number) => {
      const cos = Math.cos(bone.worldRotation);
      const sin = Math.sin(bone.worldRotation);
      return {
        x: bone.worldX + ox * cos - oy * sin,
        y: bone.worldY + ox * sin + oy * cos,
        rotation: bone.worldRotation,
        boneId: bone.id,
      };
    };

    switch (socket) {
      case 'head_top':
        return projectFrom(head, 0, -128);
      case 'eyes_bridge':
        return projectFrom(head, 0, -63);
      case 'mouth_target':
        return projectFrom(head, 0, -21);
      case 'neck':
        return projectFrom(neck, 0, -4);
      case 'chest_center':
        return projectFrom(chest, 0, -12);
      case 'waist':
        return projectFrom(pelvis, 0, -15);
      case 'back_wings':
        return projectFrom(chest, 0, -22);
      case 'left_wrist':
        return projectFrom(lWrist, 0, 0);
      case 'right_wrist':
        return projectFrom(rWrist, 0, 0);
      case 'left_hand_grip':
        return projectFrom(lHand, 0, 12);
      case 'right_hand_grip':
        return projectFrom(rHand, 0, 12);
      case 'ground_front':
        return { x: root.worldX, y: 0, rotation: 0, boneId: 'root' };
      case 'ground_left':
        return { x: root.worldX - 64, y: 0, rotation: 0, boneId: 'root' };
      case 'ground_right':
        return { x: root.worldX + 64, y: 0, rotation: 0, boneId: 'root' };
      case 'scene_seat':
        return { x: root.worldX, y: -42, rotation: 0, boneId: 'pelvis' };
      case 'scene_foreground':
        return { x: root.worldX, y: -20, rotation: 0, boneId: 'root' };
    }
  }
}
