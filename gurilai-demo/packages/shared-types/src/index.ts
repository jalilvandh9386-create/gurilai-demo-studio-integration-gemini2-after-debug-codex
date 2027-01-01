import { z } from 'zod';

// ============================================================================
// 1. SKELETAL RIG & ATTACHMENT TYPES
// ============================================================================

export const BONE_IDS = [
  // Body & Acrobatic Core
  'root',
  'body_pivot',
  'pelvis',
  'waist',
  'spine',
  'chest',
  'neck',
  'head',
  // Left Arm
  'left_shoulder',
  'left_upper_arm',
  'left_forearm',
  'left_wrist',
  'left_hand',
  'left_thumb',
  'left_index',
  'left_middle',
  'left_ring',
  'left_pinky',
  // Right Arm
  'right_shoulder',
  'right_upper_arm',
  'right_forearm',
  'right_wrist',
  'right_hand',
  'right_thumb',
  'right_index',
  'right_middle',
  'right_ring',
  'right_pinky',
  // Left Leg
  'left_hip',
  'left_thigh',
  'left_lower_leg',
  'left_ankle',
  'left_foot',
  'left_toe',
  // Right Leg
  'right_hip',
  'right_thigh',
  'right_lower_leg',
  'right_ankle',
  'right_foot',
  'right_toe',
  // Wings (articulated upper-back extensions)
  'left_wing',
  'right_wing',
  // Face
  'left_eye',
  'right_eye',
  'left_eyelid',
  'right_eyelid',
  'left_eyebrow',
  'right_eyebrow',
  'mouth',
  'jaw',
] as const;

export type BoneId = (typeof BONE_IDS)[number];

export const ATTACHMENT_SOCKETS = [
  'head_top',
  'eyes_bridge',
  'mouth_target',
  'neck',
  'chest_center',
  'waist',
  'back_wings',
  'left_wrist',
  'right_wrist',
  'left_hand_grip',
  'right_hand_grip',
  'ground_front',
  'ground_left',
  'ground_right',
  'scene_seat',
  'scene_foreground',
] as const;

export type AttachmentSocketId = (typeof ATTACHMENT_SOCKETS)[number];

export interface BoneDefinition {
  id: BoneId;
  parent: BoneId | null;
  x: number;
  y: number;
  length: number;
  defaultAngle: number; // radians
  minAngle: number; // radians
  maxAngle: number; // radians
  allowTranslation?: boolean;
}

export interface BoneTransformState {
  id: BoneId;
  localX: number;
  localY: number;
  localRotation: number; // radians
  worldX: number;
  worldY: number;
  worldRotation: number; // radians
  scaleX: number;
  scaleY: number;
}

export interface IKTarget {
  chain: 'left_arm' | 'right_arm' | 'left_leg' | 'right_leg';
  targetX: number; // world space relative to character root origin or absolute stage
  targetY: number;
  weight: number; // 0..1
  bendDirection: 1 | -1;
}

// ============================================================================
// 2. FACIAL EXPRESSION & EMOTION TYPES
// ============================================================================

export const FACIAL_EXPRESSION_NAMES = [
  'neutral',
  'happy',
  'laughing',
  'sad',
  'crying',
  'angry',
  'surprised',
  'confused',
  'focused',
  'thinking',
  'excited',
  'playful',
  'chewing',
] as const;

export type FacialExpressionName = (typeof FACIAL_EXPRESSION_NAMES)[number];

export type MouthShape = 'neutral' | 'smile' | 'open_laugh' | 'frown' | 'o_shape' | 'chew' | 'smirk';

export const FacialParametersSchema = z.object({
  eyeOpenness: z.number().min(0).max(1.2).default(1),
  leftEyeOpenness: z.number().min(0).max(1.2).optional(),
  rightEyeOpenness: z.number().min(0).max(1.2).optional(),
  blink: z.number().min(0).max(1).default(0),
  eyebrowPosition: z.number().min(-1).max(1).default(0), // -1 furrowed/low, +1 raised
  eyebrowTilt: z.number().min(-1).max(1).default(0), // -1 sad/worried, +1 angry/intense
  eyeDirectionX: z.number().min(-1).max(1).default(0),
  eyeDirectionY: z.number().min(-1).max(1).default(0),
  mouthShape: z.enum(['neutral', 'smile', 'open_laugh', 'frown', 'o_shape', 'chew', 'smirk']).default('smile'),
  jawOpening: z.number().min(0).max(1).default(0),
  smileIntensity: z.number().min(0).max(1).default(0.35),
  frownIntensity: z.number().min(0).max(1).default(0),
  tongueVisibility: z.number().min(0).max(1).default(0),
  tearIntensity: z.number().min(0).max(1).default(0),
  headTilt: z.number().min(-0.5).max(0.5).default(0),
});

export const FacialParameterOverridesSchema = z.object({
  eyeOpenness: z.number().min(0).max(1.2).optional(),
  leftEyeOpenness: z.number().min(0).max(1.2).optional(),
  rightEyeOpenness: z.number().min(0).max(1.2).optional(),
  blink: z.number().min(0).max(1).optional(),
  eyebrowPosition: z.number().min(-1).max(1).optional(),
  eyebrowTilt: z.number().min(-1).max(1).optional(),
  eyeDirectionX: z.number().min(-1).max(1).optional(),
  eyeDirectionY: z.number().min(-1).max(1).optional(),
  mouthShape: z.enum(['neutral', 'smile', 'open_laugh', 'frown', 'o_shape', 'chew', 'smirk']).optional(),
  jawOpening: z.number().min(0).max(1).optional(),
  smileIntensity: z.number().min(0).max(1).optional(),
  frownIntensity: z.number().min(0).max(1).optional(),
  tongueVisibility: z.number().min(0).max(1).optional(),
  tearIntensity: z.number().min(0).max(1).optional(),
  headTilt: z.number().min(-0.5).max(0.5).optional(),
});

export type FacialParameters = z.infer<typeof FacialParametersSchema>;

// ============================================================================
// 3. MOTION PLANNING ENGINE TYPES & SCHEMAS
// ============================================================================

export const HAND_POSE_NAMES = [
  'open',
  'closed',
  'grip',
  'clap',
  'point',
  'peace',
  'thumbs_up',
  'middle_finger',
  'pinch',
] as const;

export type HandPoseName = (typeof HAND_POSE_NAMES)[number];

export const MOTION_ACTION_VERBS = [
  'idle',
  'wave',
  'dance',
  'jump',
  'rotate',
  'sit',
  'stand',
  'walk_in_place',
  'balance_head',
  'eat',
  'pick_up',
  'wear',
  'remove_wearable',
  'hold',
  'clap',
  'hand_gesture',
  'reach_ik',
  'kick',
  'shoot',
  'throw',
  'cheer',
  'think_pose',
  'steer',
  'nod',
  'shake_head',
  'fly',
  'flap_wings',
  'swim',
  'juggle_ball',
  'type_laptop',
  'raise_arms',
  'lower_arms',
  'lift_leg',
  'backflip',
  'frontflip',
  'handstand',
  'cartwheel',
  'split',
  'custom_pose',
  'whistle',
  'stick_tongue',
  'blow_kiss',
  'repair',
  'sleep',
  'yawn',
  'stretch',
  'petted',
  'typing_peek',
  'set_expression',
  'reset_pose',
] as const;

export type MotionActionVerb = (typeof MOTION_ACTION_VERBS)[number];

export const OBJECT_EFFECT_KINDS = [
  'auto',
  'muzzle_flash',
  'throw_arc',
  'magic_burst',
  'slash_arc',
  'flame_thrust',
  'splash',
  'sparkle',
  'music_notes',
  'heart',
  'explosion',
  'smoke',
  'flame',
  'confetti',
  'rain',
  'snow',
  'star',
  'leaves',
  'lightning',
  'bubbles',
] as const;

export type ObjectEffectKind = (typeof OBJECT_EFFECT_KINDS)[number];

export const MotionKeyframeSchema = z.object({
  at: z.number().min(0).max(1),
  boneRotations: z
    .record(z.string(), z.number().transform((n) => Math.max(-6.4, Math.min(6.4, n))))
    .refine((rec) => Object.keys(rec).every((k) => (BONE_IDS as readonly string[]).includes(k)), {
      message: 'Unknown bone ID in keyframe boneRotations',
    })
    .optional(),
  boneOffsets: z
    .record(
      z.string(),
      z.object({
        x: z.number().transform((n) => Math.max(-120, Math.min(120, n))),
        y: z.number().transform((n) => Math.max(-120, Math.min(120, n))),
      })
    )
    .refine((rec) => Object.keys(rec).every((k) => (BONE_IDS as readonly string[]).includes(k)), {
      message: 'Unknown bone ID in keyframe boneOffsets',
    })
    .optional(),
  boneScales: z
    .record(
      z.string(),
      z.object({
        x: z.number().transform((n) => Math.max(0.25, Math.min(1.6, n))),
        y: z.number().transform((n) => Math.max(0.25, Math.min(1.6, n))),
      })
    )
    .refine((rec) => Object.keys(rec).every((k) => (BONE_IDS as readonly string[]).includes(k)), {
      message: 'Unknown bone ID in keyframe boneScales',
    })
    .optional(),
  handGripClosed: z.enum(['left', 'right', 'both']).nullable().optional(),
  leftHandPose: z.enum(HAND_POSE_NAMES).optional(),
  rightHandPose: z.enum(HAND_POSE_NAMES).optional(),
  ikTargets: z
    .array(
      z.object({
        chain: z.enum(['left_arm', 'right_arm', 'left_leg', 'right_leg']),
        offsetX: z.number().min(-360).max(360),
        offsetY: z.number().min(-360).max(360),
        weight: z.number().min(0).max(1).optional(),
      })
    )
    .max(4)
    .optional(),
  expression: z.enum(FACIAL_EXPRESSION_NAMES).optional(),
  facialOverrides: z
    .object({
      eyeOpenness: z.number().transform((n) => Math.max(0, Math.min(1.2, n))).optional(),
      leftEyeOpenness: z.number().transform((n) => Math.max(0, Math.min(1.2, n))).optional(),
      rightEyeOpenness: z.number().transform((n) => Math.max(0, Math.min(1.2, n))).optional(),
      eyebrowPosition: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      eyebrowTilt: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      eyeDirectionX: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      eyeDirectionY: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      jawOpening: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      smileIntensity: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      frownIntensity: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      tongueVisibility: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      tearIntensity: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      headTilt: z.number().transform((n) => Math.max(-0.5, Math.min(0.5, n))).optional(),
    })
    .optional(),
});

export type MotionKeyframe = z.infer<typeof MotionKeyframeSchema>;

export const MotionActionStepSchema = z.object({
  id: z.string().optional(),
  type: z.enum(['motion', 'interaction', 'expression', 'ik', 'pose']).catch('motion'),
  action: z.enum(MOTION_ACTION_VERBS),
  target: z.string().optional(), // bone, socket, or object ID
  expression: z.enum(FACIAL_EXPRESSION_NAMES).optional(),
  facialOverrides: z
    .object({
      eyeOpenness: z.number().transform((n) => Math.max(0, Math.min(1.2, n))).optional(),
      leftEyeOpenness: z.number().transform((n) => Math.max(0, Math.min(1.2, n))).optional(),
      rightEyeOpenness: z.number().transform((n) => Math.max(0, Math.min(1.2, n))).optional(),
      eyebrowPosition: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      eyebrowTilt: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      eyeDirectionX: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      eyeDirectionY: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      jawOpening: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      smileIntensity: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      frownIntensity: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      tongueVisibility: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      tearIntensity: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      headTilt: z.number().transform((n) => Math.max(-0.5, Math.min(0.5, n))).optional(),
    })
    .optional(),
  durationMs: z
    .number()
    .transform((n) => Math.max(100, Math.min(30000, n)))
    .default(1800),
  repetitions: z
    .number()
    .transform((n) => Math.max(1, Math.min(20, Math.round(n))))
    .default(1),
  loop: z.boolean().default(false),
  speed: z
    .number()
    .transform((n) => Math.max(0.25, Math.min(3, n)))
    .default(1),
  intensity: z
    .number()
    .transform((n) => Math.max(0.1, Math.min(2, n)))
    .default(1),
  angle: z.number().min(-720).max(720).optional(),
  boneRotations: z
    .record(z.string(), z.number().transform((n) => Math.max(-6.4, Math.min(6.4, n))))
    .refine((rec) => Object.keys(rec).every((k) => (BONE_IDS as readonly string[]).includes(k)), {
      message: 'Unknown bone ID in boneRotations',
    })
    .optional(),
  boneOffsets: z
    .record(
      z.string(),
      z.object({
        x: z.number().transform((n) => Math.max(-120, Math.min(120, n))),
        y: z.number().transform((n) => Math.max(-120, Math.min(120, n))),
      })
    )
    .refine((rec) => Object.keys(rec).every((k) => (BONE_IDS as readonly string[]).includes(k)), {
      message: 'Unknown bone ID in boneOffsets',
    })
    .optional(),
  boneScales: z
    .record(
      z.string(),
      z.object({
        x: z.number().transform((n) => Math.max(0.25, Math.min(1.6, n))),
        y: z.number().transform((n) => Math.max(0.25, Math.min(1.6, n))),
      })
    )
    .refine((rec) => Object.keys(rec).every((k) => (BONE_IDS as readonly string[]).includes(k)), {
      message: 'Unknown bone ID in boneScales',
    })
    .optional(),
  keyframes: z.array(MotionKeyframeSchema).max(16).optional(),
  ikTarget: z
    .object({
      chain: z.enum(['left_arm', 'right_arm', 'left_leg', 'right_leg']),
      offsetX: z.number().min(-360).max(360),
      offsetY: z.number().min(-360).max(360),
    })
    .optional(),
  leftHandPose: z.enum(HAND_POSE_NAMES).optional(),
  rightHandPose: z.enum(HAND_POSE_NAMES).optional(),
  effect: z.enum(OBJECT_EFFECT_KINDS).optional(),
  blendMs: z
    .number()
    .transform((n) => Math.max(50, Math.min(2000, n)))
    .default(280),
});

export type MotionActionStep = z.infer<typeof MotionActionStepSchema>;

export const MotionGroupStepSchema = z.object({
  id: z.string().optional(),
  mode: z.enum(['sequential', 'parallel']).default('sequential'),
  steps: z.array(MotionActionStepSchema).min(1).max(16),
});

export type MotionGroupStep = z.infer<typeof MotionGroupStepSchema>;

export const MotionPlanSchema = z.object({
  id: z.string(),
  summary: z.string(),
  expression: z.enum(FACIAL_EXPRESSION_NAMES).optional(),
  facialOverrides: z
    .object({
      eyeOpenness: z.number().transform((n) => Math.max(0, Math.min(1.2, n))).optional(),
      eyebrowPosition: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      eyebrowTilt: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      eyeDirectionX: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      eyeDirectionY: z.number().transform((n) => Math.max(-1, Math.min(1, n))).optional(),
      jawOpening: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      smileIntensity: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      frownIntensity: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      tongueVisibility: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      tearIntensity: z.number().transform((n) => Math.max(0, Math.min(1, n))).optional(),
      headTilt: z.number().transform((n) => Math.max(-0.5, Math.min(0.5, n))).optional(),
    })
    .optional(),
  expressionBlendMs: z
    .number()
    .transform((n) => Math.max(50, Math.min(2000, n)))
    .default(300),
  sequence: z.array(MotionActionStepSchema).default([]),
  parallel: z.array(MotionActionStepSchema).default([]),
  interruptCurrent: z.boolean().default(true),
  returnToIdle: z.boolean().default(false),
});

export type MotionPlan = z.infer<typeof MotionPlanSchema>;

// ============================================================================
// 4. OUTFIT, OBJECT, ACCESSORY & SCENE ASSET TYPES
// ============================================================================

export type AssetCategory = 'outfit' | 'accessory' | 'object' | 'environment' | 'variation';

export type OutfitLayerSlot =
  | 'torso'
  | 'skirt'
  | 'left_arm'
  | 'left_forearm'
  | 'right_arm'
  | 'right_forearm'
  | 'left_leg'
  | 'right_leg'
  | 'left_shin'
  | 'right_shin'
  | 'headwear'
  | 'footwear';

export type OutfitTopStyle = 'full' | 'crop' | 'sleeveless' | 'tank';
export type OutfitBottomStyle = 'pants' | 'shorts' | 'skirt' | 'dress' | 'none';

export interface OutfitLayerAsset {
  slot: OutfitLayerSlot;
  boneId: BoneId;
  imageUrl?: string;
  pixelPart?: ArticulatedAssetPart;
  proceduralKind?: string;
  primaryColor: string;
  secondaryColor?: string;
  accentColor?: string;
  pattern?: string;
  details?: string[];
  label: string;
  offsetX: number;
  offsetY: number;
  scale: number;
}

export interface OutfitSpec {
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
  pattern?: string;
  details?: string[];
  layers: OutfitLayerAsset[];
  sourceImageUrl?: string; // optional raw OpenAI image before layer slicing
  createdAt: number;
}

export interface PixelSpriteGrid {
  width: number;
  height: number;
  rows: string[];
  palette: Record<string, string>;
}

export const PixelSpriteGridSchema = z.object({
  width: z.number().int().min(4).max(32),
  height: z.number().int().min(4).max(32),
  rows: z.array(z.string().min(4).max(32)).min(4).max(32),
  palette: z.record(z.string(), z.string()),
});

export const AssetPixelShapeOpSchema = z.object({
  op: z.enum(['rect', 'ellipse', 'line', 'poly', 'pixels']),
  x: z.number().optional(),
  y: z.number().optional(),
  w: z.number().optional(),
  h: z.number().optional(),
  cx: z.number().optional(),
  cy: z.number().optional(),
  rx: z.number().optional(),
  ry: z.number().optional(),
  hollow: z.boolean().optional(),
  thickness: z.number().optional(),
  x1: z.number().optional(),
  y1: z.number().optional(),
  x2: z.number().optional(),
  y2: z.number().optional(),
  width: z.number().optional(),
  points: z.array(z.tuple([z.number(), z.number()])).optional(),
  rows: z.array(z.string()).optional(),
  palette: z.record(z.string(), z.string()).optional(),
  color: z.string().optional(),
});

export type AssetPixelShapeOp = z.infer<typeof AssetPixelShapeOpSchema>;

export const AssetRigPartMotionSchema = z.object({
  type: z.enum(['static', 'spin', 'oscillate', 'pedal_orbit', 'flap', 'follow_character_bone']),
  speed: z.number().min(-30).max(30).default(4),
  amplitude: z.number().min(-64).max(64).default(0.3),
  radiusX: z.number().min(0).max(60).optional(),
  radiusY: z.number().min(0).max(60).optional(),
  phase: z.number().min(-6.4).max(6.4).default(0),
  boneId: z.enum(BONE_IDS).optional(),
  syncWithAction: z.boolean().optional(),
});

export type AssetRigPartMotion = z.infer<typeof AssetRigPartMotionSchema>;

export const AssetIKGripSchema = z.object({
  chain: z.enum(['left_arm', 'right_arm', 'left_leg', 'right_leg']),
  offsetX: z.number().min(-180).max(180).default(0),
  offsetY: z.number().min(-180).max(180).default(0),
  weight: z.number().min(0).max(1).default(1),
  bendDirection: z.union([z.literal(1), z.literal(-1)]).optional(),
});

export type AssetIKGrip = z.infer<typeof AssetIKGripSchema>;

export const ArticulatedAssetPartSchema = z.object({
  id: z.string().min(1),
  parentPartId: z.string().optional(),
  layer: z
    .enum(['behind_character', 'between_legs', 'with_socket', 'in_front_of_character'])
    .default('in_front_of_character'),
  width: z.number().int().min(4).max(112),
  height: z.number().int().min(4).max(112),
  pivotX: z.number().min(0).max(1).default(0.5),
  pivotY: z.number().min(0).max(1).default(0.5),
  x: z.number().min(-480).max(480).default(0),
  y: z.number().min(-480).max(480).default(0),
  rotation: z.number().min(-6.4).max(6.4).default(0),
  outlineColor: z.string().optional(),
  outline: z.boolean().default(true),
  celHighlight: z.boolean().default(true),
  shapes: z.array(AssetPixelShapeOpSchema).min(1).max(64),
  motion: AssetRigPartMotionSchema.optional(),
  ikGrips: z.array(AssetIKGripSchema).max(4).optional(),
});

export type ArticulatedAssetPart = z.infer<typeof ArticulatedAssetPartSchema>;

export const ArticulatedAssetSpecSchema = z.object({
  version: z.literal(1).default(1),
  name: z.string().min(1),
  description: z.string().optional(),
  anchorMode: z.enum(['ground', 'socket', 'seat']).default('ground'),
  defaultScale: z.number().min(0.4).max(2.5).default(1),
  seatOffset: z
    .object({
      x: z.number().min(-120).max(120),
      y: z.number().min(-120).max(120),
    })
    .optional(),
  parts: z.array(ArticulatedAssetPartSchema).min(1).max(24),
});

export type ArticulatedAssetSpec = z.infer<typeof ArticulatedAssetSpecSchema>;

export const ASSET_MANIFEST_ARCHETYPES = [
  'airplane',
  'helicopter',
  'car',
  'truck',
  'ambulance',
  'train',
  'bicycle',
  'motorcycle',
  'boat',
  'rocket',
  'laptop',
  'monitor',
  'desk',
  'chair',
  'sofa',
  'throne',
  'table',
  'piano',
  'guitar',
  'crown',
  'cap',
  'cowboy_hat',
  'beanie',
  'helmet',
  'halo',
  'wings_angel',
  'wings_dragon',
  'wings_bird',
  'wings_mechanical',
  'neck_scarf',
  'bouquet',
  'wine_glass',
  'cup',
  'coffee',
  'bottle',
  'sword',
  'microphone',
  'phone',
  'camera',
  'umbrella',
  'book',
  'trophy',
  'sunglasses',
  'syringe',
  'wrench',
  'gun',
  'marker',
  'chalkboard',
  'car_emblem',
  'fruit_apple',
  'fruit_banana',
  'fruit_watermelon',
  'fruit_orange',
  'fruit_strawberry',
  'fruit_grapes',
  'fruit_pineapple',
  'food_burger',
  'food_pizza',
  'food_ice_cream',
  'dish_plate',
  'dish_bowl',
  'dish_pan',
  'dish_pot',
  'dish_teapot',
  'dish_cutlery',
  'gadget_flashlight',
  'gadget_controller',
  'gadget_dumbbell',
  'gadget_key',
  'gadget_wand',
  'ball_football',
  'ball_basketball',
  'ball_volleyball',
  'ball_generic',
  'fire_extinguisher',
  'water_hose',
  'toolbelt',
  'calculator',
  'headphones',
  'watch',
  'bowtie',
  'necktie',
  'necklace',
  'mask',
  'backpack',
  'earrings',
  'ring',
  'wig',
  'custom_structured',
] as const;

export type AssetManifestArchetype = (typeof ASSET_MANIFEST_ARCHETYPES)[number];

export const ASSET_PART_SHAPE_PROFILES = [
  'sphere',
  'dome',
  'cone',
  'cylinder',
  'arch',
  'ring',
  'frame',
  'tapered_up',
  'tapered_down',
  'box',
  'rod',
  'wing_left',
  'wing_right',
  'disc',
] as const;

export type AssetPartShapeProfile = (typeof ASSET_PART_SHAPE_PROFILES)[number];

export const AssetSpatialManifestPartSchema = z.object({
  partId: z.string().min(1),
  role: z.string().min(1),
  parentPartId: z.string().optional(),
  layer: z
    .enum(['behind_character', 'between_legs', 'with_socket', 'in_front_of_character'])
    .default('in_front_of_character'),
  centerX: z.number().min(-480).max(480).default(0),
  centerY: z.number().min(-480).max(480).default(0),
  widthTexels: z.number().int().min(6).max(112).default(32),
  heightTexels: z.number().int().min(6).max(112).default(24),
  shapeProfile: z.enum(ASSET_PART_SHAPE_PROFILES).optional(),
  colorRole: z.enum(['primary', 'secondary', 'accent', 'metal', 'glass', 'dark', 'glow']).optional(),
  frontSymmetry: z.boolean().optional(),
  detailFeatures: z.array(z.string()).max(8).optional(),
  pixelLayoutPlan: z.string().min(1),
  motionType: z
    .enum(['static', 'spin', 'oscillate', 'pedal_orbit', 'flap', 'follow_character_bone'])
    .optional(),
  ikChains: z.array(z.enum(['left_arm', 'right_arm', 'left_leg', 'right_leg'])).optional(),
});

export const AssetSpatialManifestSchema = z.object({
  itemName: z.string().min(1),
  archetype: z.enum(ASSET_MANIFEST_ARCHETYPES).default('custom_structured'),
  variant: z.string().optional(),
  perspective: z
    .enum(['front_facing_symmetric', 'front_angled_3q', 'upright_socket'])
    .default('front_facing_symmetric'),
  anchorMode: z.enum(['ground', 'socket', 'seat']).default('ground'),
  socket: z.enum(ATTACHMENT_SOCKETS).optional(),
  physicsMode: z.enum(['attached', 'head_balance', 'ground', 'floating', 'juggle']).optional(),
  gorillaStance: z
    .enum([
      'seated_inside',
      'straddling',
      'seated_at_desk',
      'standing_holding',
      'worn_on_head',
      'worn_on_neck',
      'worn_on_waist',
      'worn_on_body',
      'mounted_on_back',
      'standing_beside',
    ])
    .default('standing_beside'),
  seatOffset: z
    .object({
      x: z.number().min(-120).max(120),
      y: z.number().min(-120).max(120),
    })
    .optional(),
  palette: z.object({
    primary: z.string().default('#DC2626'),
    secondary: z.string().default('#E2E8F0'),
    accent: z.string().default('#FACC15'),
    metal: z.string().default('#94A3B8'),
    glass: z.string().default('#7DD3FC'),
    dark: z.string().default('#1E293B'),
    glow: z.string().default('#FEF08A'),
  }),
  frontViewNotes: z.string().optional(),
  structuralSummary: z.string().min(1),
  partsBlueprint: z.array(AssetSpatialManifestPartSchema).min(1).max(16),
});

export type AssetSpatialManifest = z.infer<typeof AssetSpatialManifestSchema>;

export interface AccessorySpec {
  id: string;
  name: string;
  description: string;
  socket: AttachmentSocketId;
  boneId: BoneId;
  imageUrl?: string;
  pixelSprite?: PixelSpriteGrid;
  articulatedAsset?: ArticulatedAssetSpec;
  proceduralKind?: string;
  primaryColor?: string;
  offsetX: number;
  offsetY: number;
  scale: number;
  rotation: number;
  visible: boolean;
}

export interface PropObjectSpec {
  id: string;
  name: string;
  description: string;
  socket: AttachmentSocketId;
  boneId: BoneId | null;
  imageUrl?: string;
  secondaryImageUrl?: string;
  pixelSprite?: PixelSpriteGrid;
  articulatedAsset?: ArticulatedAssetSpec;
  proceduralKind?: string;
  primaryColor?: string;
  secondaryColor?: string;
  anchorX: number;
  anchorY: number;
  offsetX: number;
  offsetY: number;
  scale: number;
  rotation: number;
  physicsMode: 'attached' | 'head_balance' | 'ground' | 'floating' | 'juggle';
  biteProgress?: number; // 0..1 for consumables like banana
  visible: boolean;
}

export interface SceneSpec {
  id: string;
  name: string;
  role: string;
  description: string;
  mood: 'day' | 'stadium' | 'cockpit' | 'clinic' | 'office' | 'night' | 'custom';
  backgroundUrl?: string;
  pixelArtSpec?: ArticulatedAssetSpec;
  proceduralKind?: string;
  palette: {
    skyTop: string;
    skyBottom: string;
    midground: string;
    ground: string;
    accent: string;
  };
  parallaxStrength: number;
  foregroundOverlayKind?: 'cockpit_frame' | 'none';
}

export interface CachedAssetEntry {
  id: string;
  cacheKey: string;
  category: AssetCategory;
  name: string;
  description: string;
  imageUrl?: string;
  proceduralKind?: string;
  metadata: Record<string, unknown>;
  createdAt: number;
  source: 'procedural' | 'openai' | 'reference';
}

// ============================================================================
// 5. PERSISTENT CHARACTER IDENTITY & STATE
// ============================================================================

export interface CharacterIdentitySpec {
  id: string;
  name: string;
  referenceImagePath: string;
  visualLanguage: 'pixel-art';
  proportions: {
    baseHeightPx: number;
    headToBodyRatio: number;
    shoulderWidthPx: number;
    armLengthPx: number;
    legLengthPx: number;
  };
  palette: {
    outline: string;
    furDark: string;
    furMid: string;
    furHighlight: string;
    skinMask: string;
    skinMaskHighlight: string;
    skinShadow: string;
    irisWarm: string;
    irisDark: string;
    sclera: string;
  };
}

export interface CharacterAppearanceConfig {
  role?: string;
  outfitId?: string;
  accessoryIds?: string[];
  expression?: FacialExpressionName;
}

export interface CharacterState {
  characterId: string;
  identity: CharacterIdentitySpec;
  role: string;
  outfit: OutfitSpec | null;
  accessories: AccessorySpec[];
  objects: PropObjectSpec[];
  scene: SceneSpec | null;
  expression: FacialExpressionName;
  facialParams: FacialParameters;
  activeMotionPlan: MotionPlan | null;
  activeActionLabel: string;
  isPlaying: boolean;
  isPaused: boolean;
  bones: Record<BoneId, BoneTransformState>;
  activeIKTargets: IKTarget[];
  lastUpdatedAt: number;
}

// ============================================================================
// 6. AI PLANNING & INCREMENTAL UPDATE CONTRACTS
// ============================================================================

export const AIInterpretationResultSchema = z.object({
  intentSummary: z.string(),
  role: z.string().optional(),
  updateFlags: z.object({
    updateRole: z.boolean().catch(false),
    updateOutfit: z.boolean().catch(false),
    updateAccessories: z.boolean().catch(false),
    updateObjects: z.boolean().catch(false),
    updateScene: z.boolean().catch(false),
    updateExpression: z.boolean().catch(false),
    updateMotion: z.boolean().catch(false),
  }),
  outfitSpec: z
    .object({
      name: z.string(),
      description: z.string(),
      primaryColor: z.string(),
      secondaryColor: z.string(),
      accentColor: z.string().optional(),
      styleTag: z.string(),
      topStyle: z.enum(['full', 'crop', 'sleeveless', 'tank']).optional(),
      bottomStyle: z.enum(['pants', 'shorts', 'skirt', 'dress', 'none']).optional(),
      includeHeadwear: z.boolean().default(false),
      headwearLabel: z.string().optional(),
      footwearColor: z.string().default('#141418'),
      generateVisualAsset: z.boolean().default(false),
      imagePrompt: z.string().optional(),
    })
    .optional(),
  accessoriesToAdd: z
    .array(
      z.object({
        name: z.string(),
        description: z.string(),
        socket: z.enum(ATTACHMENT_SOCKETS),
        boneId: z.enum(BONE_IDS).optional(),
        proceduralKind: z.string().optional(),
        primaryColor: z.string().optional(),
        generateVisualAsset: z.boolean().default(true),
        imagePrompt: z.string().optional(),
        pixelSprite: PixelSpriteGridSchema.optional(),
        articulatedAsset: ArticulatedAssetSpecSchema.optional(),
      })
    )
    .default([]),
  accessoriesToRemove: z.array(z.string()).default([]),
  objectsToAdd: z
    .array(
      z.object({
        name: z.string(),
        description: z.string(),
        socket: z.enum(ATTACHMENT_SOCKETS),
        boneId: z.enum(BONE_IDS).optional(),
        physicsMode: z.enum(['attached', 'head_balance', 'ground', 'floating', 'juggle']).catch('attached'),
        proceduralKind: z.string().optional(),
        primaryColor: z.string().optional(),
        secondaryColor: z.string().optional(),
        generateVisualAsset: z.boolean().default(true),
        imagePrompt: z.string().optional(),
        pixelSprite: PixelSpriteGridSchema.optional(),
        articulatedAsset: ArticulatedAssetSpecSchema.optional(),
      })
    )
    .default([]),
  objectsToRemove: z.array(z.string()).default([]),
  sceneSpec: z
    .object({
      name: z.string(),
      description: z.string(),
      mood: z.enum(['day', 'stadium', 'cockpit', 'clinic', 'office', 'night', 'custom']).catch('custom'),
      proceduralKind: z.string().optional(),
      foregroundOverlayKind: z.enum(['cockpit_frame', 'none']).catch('none'),
      palette: z.object({
        skyTop: z.string(),
        skyBottom: z.string(),
        midground: z.string(),
        ground: z.string(),
        accent: z.string(),
      }),
      generateVisualAsset: z.boolean().default(false),
      imagePrompt: z.string().optional(),
      articulatedAsset: ArticulatedAssetSpecSchema.optional(),
    })
    .optional(),
  expression: z.enum(FACIAL_EXPRESSION_NAMES).optional(),
  facialOverrides: FacialParameterOverridesSchema.optional(),
  motionPlan: MotionPlanSchema.optional(),
  unsupportedNotes: z.array(z.string()).default([]),
});

export type AIInterpretationResult = z.infer<typeof AIInterpretationResultSchema>;

// ============================================================================
// 7. TOKEN & COST ACCOUNTING TYPES
// ============================================================================

export type OperationType =
  | 'motion_planning'
  | 'role_interpretation'
  | 'outfit_generation'
  | 'object_generation'
  | 'environment_generation'
  | 'facial_planning'
  | 'asset_generation';

export interface UsageOperationRecord {
  id: string;
  taskId: string;
  operation: OperationType;
  label: string;
  provider: 'openai' | 'gemini' | 'custom';
  model: string;
  kind: 'text' | 'image';
  status: 'success' | 'failed' | 'retry';
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  imageCount: number;
  imageSize?: string;
  imageQuality?: string;
  costUsd: number | null;
  costBasis: 'configured_table' | 'unavailable';
  errorMessage?: string;
  durationMs?: number;
  timestamp: number;
}

export interface TaskCostSummary {
  taskId: string;
  prompt: string;
  createdAt: number;
  completedAt?: number;
  totalDurationMs?: number;
  operations: UsageOperationRecord[];
  totalInputTokens: number;
  totalOutputTokens: number;
  totalImages: number;
  totalKnownCostUsd: number;
  hasUnavailablePricing: boolean;
  allOperationsSucceeded: boolean;
}

export interface ModelPricingConfig {
  textModels: Record<
    string,
    {
      inputPer1MTokensUsd: number;
      outputPer1MTokensUsd: number;
    }
  >;
  imageModels: Record<
    string,
    Record<
      string,
      number // e.g. "1024x1024:medium" -> USD per image
    >
  >;
}

export interface ValidationCheckItem {
  code: string;
  label: string;
  passed: boolean;
  severity: 'info' | 'warning' | 'error';
  message: string;
  autoCorrected?: boolean;
}

export interface CharacterValidationReport {
  valid: boolean;
  checkedAt: number;
  checks: ValidationCheckItem[];
  errors: string[];
  warnings: string[];
}

// ============================================================================
// 8. MODULAR STUDIO WORKSPACES & MANIFEST-FIRST APPROVAL TYPES
// ============================================================================

export type StudioTabId =
  | 'all'
  | 'clothing'
  | 'objects'
  | 'accessories'
  | 'background'
  | 'animation'
  | 'inspector'
  | 'preview';

export interface AllDomainSelection {
  clothing: boolean;
  objects: boolean;
  accessories: boolean;
  background: boolean;
  animation: boolean;
}

export type AssetApprovalStatus = 'pending' | 'approved' | 'rejected';

export const VFX_KINDS = [
  // Combat & Action
  'muzzle_flash',
  'bullet_trail',
  'impact_spark',
  'explosion',
  'smoke',
  'flame',
  'energy_blast',
  'magic_burst',
  'shockwave',
  'debris',
  // Movement
  'dust_cloud',
  'speed_line',
  'jump_impact',
  'teleport',
  'dash_trail',
  'water_splash',
  'footstep',
  // Environment
  'rain',
  'snow',
  'wind',
  'floating_particles',
  'glow',
  'lightning',
  'water_ripple',
  // Character Interaction / Reaction
  'heart',
  'anger',
  'sweat_drop',
  'surprise',
  'star',
  'confusion',
  'music_notes',
  'sound_wave',
  'confetti',
  'leaves',
  'petals',
  'coins',
  'bubbles',
  'custom_sprite',
] as const;

export type VFXKind = (typeof VFX_KINDS)[number];

export const VFXManifestSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(['combat', 'movement', 'environment', 'reaction']),
  kind: z.enum(VFX_KINDS),
  layer: z.enum(['behind_character', 'with_socket', 'in_front_of_character', 'scene_foreground']).default('in_front_of_character'),
  anchorSocket: z.enum(ATTACHMENT_SOCKETS).default('chest_center'),
  durationMs: z.number().min(100).max(10000).default(1200),
  intensity: z.number().min(0.1).max(3).default(1),
  scale: z.number().min(0.2).max(3).default(1),
  particleCount: z.number().min(1).max(64).default(16),
  primaryColor: z.string().default('#F59E0B'),
  secondaryColor: z.string().optional(),
  glowColor: z.string().optional(),
  spawnMode: z
    .enum(['burst', 'sky_rain', 'rise_up', 'swirl', 'stream', 'flash'])
    .optional(),
  continuous: z.boolean().optional(),
  physics: z.object({
    gravity: z.number().default(0.15),
    speed: z.number().default(4),
    spread: z.number().default(1.2),
    bounce: z.boolean().default(true),
    friction: z.number().default(0.98),
    flutter: z.number().optional(),
  }),
  pixelFrames: z
    .array(
      z.object({
        rows: z.array(z.string()),
        durationRatio: z.number(),
      })
    )
    .optional(),
  pixelPalette: z.record(z.string(), z.string()).optional(),
  description: z.string().default('Procedural pixel effect'),
  approvalStatus: z.enum(['pending', 'approved', 'rejected']).default('pending'),
});

export type VFXManifest = z.infer<typeof VFXManifestSchema>;

export const CLOTHING_COMPONENT_ROLES = [
  'torso',
  'left_upper_arm',
  'right_upper_arm',
  'left_forearm',
  'right_forearm',
  'left_leg',
  'right_leg',
  'headwear',
  'footwear',
  'skirt',
  'cape',
  'belt',
  'accessory_detail',
] as const;

export type ClothingComponentRole = (typeof CLOTHING_COMPONENT_ROLES)[number];

export interface ClothingComponentManifest {
  id: string;
  name: string;
  role: ClothingComponentRole;
  targetBones: BoneId[];
  layer: 'behind_character' | 'with_socket' | 'in_front_of_character';
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  widthTexels: number;
  heightTexels: number;
  pixelLayoutPlan: string;
  shapes: ArticulatedAssetPart['shapes'];
  approvalStatus: AssetApprovalStatus;
  version: number;
}

export interface HierarchicalAssetPart {
  id: string;
  name: string;
  role: string;
  parentId?: string;
  layer: ArticulatedAssetPart['layer'];
  x: number;
  y: number;
  width: number;
  height: number;
  shapes: ArticulatedAssetPart['shapes'];
  motion?: ArticulatedAssetPart['motion'];
  ikGrips?: ArticulatedAssetPart['ikGrips'];
  children?: HierarchicalAssetPart[];
}

export interface AssetStageUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  durationMs: number;
  costUsd: number | null;
  model?: string;
  completedAt?: number;
}

export interface AssetUsageMetrics {
  planning?: AssetStageUsage;
  synthesis?: AssetStageUsage;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalDurationMs: number;
  totalCostUsd: number | null;
  lastUpdatedAt?: number;
}

export interface TokenPricingSettings {
  mode: 'model_default' | 'custom';
  inputPer1MTokensUsd: number;
  outputPer1MTokensUsd: number;
}

export interface MotionHistoryRecord {
  id: string;
  prompt: string;
  summary: string;
  plan: MotionPlan;
  expression?: FacialExpressionName;
  facialOverrides?: Partial<FacialParameters>;
  preferredModel?: string;
  usage?: AssetUsageMetrics;
  createdAt: number;
}

export interface WorkspaceAssetRecord {
  id: string;
  category: 'clothing' | 'object' | 'accessory' | 'background' | 'vfx';
  name: string;
  prompt: string;
  aiInterpretation: string;
  manifest: AssetSpatialManifest | VFXManifest | ClothingComponentManifest;
  manifestSource?: 'ai' | 'fallback';
  manifestDiagnostic?: string;
  manifestEdited?: boolean;
  preferredModel?: string;
  outfitMeta?: {
    styleTag: string;
    topStyle?: OutfitTopStyle;
    bottomStyle?: OutfitBottomStyle;
    footwearColor?: string;
  };
  sceneMeta?: {
    mood?: SceneSpec['mood'];
    palette?: SceneSpec['palette'];
  };
  usage?: AssetUsageMetrics;
  approvalStatus: AssetApprovalStatus;
  version: number;
  versionsHistory: Array<{ version: number; manifest: unknown; timestamp: number }>;
  activeSpec?: ArticulatedAssetSpec | OutfitSpec | AccessorySpec | PropObjectSpec | SceneSpec | VFXManifest;
  validationErrors: string[];
  createdAt: number;
  updatedAt: number;
}

export interface SavedCharacterStatePayload {
  characterId: string;
  role: string;
  outfit: OutfitSpec | null;
  accessories: AccessorySpec[];
  objects: PropObjectSpec[];
  scene: SceneSpec | null;
  expression: FacialExpressionName;
  facialParams: FacialParameters;
  activeMotionPlan: MotionPlan | null;
  activeActionLabel: string;
  isPlaying: boolean;
  isPaused: boolean;
}

export interface SavedCharacterSnapshot {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl?: string;
  character: SavedCharacterStatePayload;
  assets: WorkspaceAssetRecord[];
  motionHistory: MotionHistoryRecord[];
}

export interface SavedCharacterSummary {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  thumbnailDataUrl?: string;
  role: string;
  expression: FacialExpressionName;
  outfitName?: string;
  sceneName?: string;
  objectCount: number;
  accessoryCount: number;
  motionSummary?: string;
}
