import type {
  AccessorySpec,
  BoneId,
  BoneTransformState,
  CharacterAppearanceConfig,
  CharacterIdentitySpec,
  CharacterState,
  FacialExpressionName,
  FacialParameters,
  MotionPlan,
  OutfitSpec,
  PropObjectSpec,
  SceneSpec,
} from '@gurilai/shared-types';
import { BONE_IDS } from '@gurilai/shared-types';

/**
 * Persistent Visual Identity Specification derived directly from the supplied
 * reference artwork: Friendly_Pixel_Gorilla_Sprite_0d6ceeda.png
 *
 * Pure procedural cel-shaded pixel art: dark charcoal fur (#2A2632),
 * lavender-gray face mask/chest/paws, 2-spike hair tuft, and warm amber eyes.
 */
export const GURILAI_IDENTITY_SPEC: CharacterIdentitySpec = {
  id: 'gurilai-default',
  name: 'Gurilai',
  referenceImagePath: '/assets/aistudio/Friendly_Pixel_Gorilla_Sprite_0d6ceeda.png',
  visualLanguage: 'pixel-art',
  proportions: {
    baseHeightPx: 312,
    headToBodyRatio: 0.44,
    shoulderWidthPx: 120,
    armLengthPx: 96,
    legLengthPx: 90,
  },
  palette: {
    outline: '#08070B',
    furDark: '#1C1822',
    furMid: '#312E3C',
    furHighlight: '#433F54',
    skinMask: '#6F6680',
    skinMaskHighlight: '#9886A8',
    skinShadow: '#706480',
    irisWarm: '#CD9848',
    irisDark: '#44260C',
    sclera: '#FCFCFD',
  },
};

export function createDefaultFacialParameters(): FacialParameters {
  return {
    eyeOpenness: 1,
    blink: 0,
    eyebrowPosition: 0.1,
    eyebrowTilt: 0,
    eyeDirectionX: 0,
    eyeDirectionY: 0,
    mouthShape: 'smile',
    jawOpening: 0,
    smileIntensity: 0.35,
    frownIntensity: 0,
    tongueVisibility: 0,
    tearIntensity: 0,
    headTilt: 0,
  };
}

export function createInitialBoneTransforms(): Record<BoneId, BoneTransformState> {
  const map = {} as Record<BoneId, BoneTransformState>;
  for (const id of BONE_IDS) {
    map[id] = {
      id,
      localX: 0,
      localY: 0,
      localRotation: 0,
      worldX: 0,
      worldY: 0,
      worldRotation: 0,
      scaleX: 1,
      scaleY: 1,
    };
  }
  return map;
}

export function createInitialCharacterState(
  characterId = 'gurilai-default',
  appearance?: CharacterAppearanceConfig
): CharacterState {
  return {
    characterId,
    identity: GURILAI_IDENTITY_SPEC,
    role: appearance?.role ?? 'default',
    outfit: null,
    accessories: [],
    objects: [],
    scene: null,
    expression: appearance?.expression ?? 'happy',
    facialParams: createDefaultFacialParameters(),
    activeMotionPlan: null,
    activeActionLabel: 'Natural Idle',
    isPlaying: true,
    isPaused: false,
    bones: createInitialBoneTransforms(),
    activeIKTargets: [],
    lastUpdatedAt: Date.now(),
  };
}

export type StateListener = (state: CharacterState) => void;

export class GorillaCore {
  private state: CharacterState;
  private listeners = new Set<StateListener>();

  constructor(characterId = 'gurilai-default', appearance?: CharacterAppearanceConfig) {
    this.state = createInitialCharacterState(characterId, appearance);
  }

  public getState(): CharacterState {
    return this.state;
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.state = {
      ...this.state,
      lastUpdatedAt: Date.now(),
    };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  public setRole(role: string): void {
    this.state.role = role;
    this.emit();
  }

  public setOutfit(outfit: OutfitSpec | null): void {
    this.state.outfit = outfit;
    this.emit();
  }

  public updateOutfitColors(primaryColor: string, secondaryColor?: string, accentColor?: string): void {
    if (!this.state.outfit) return;
    const updatedLayers = this.state.outfit.layers.map((layer) => ({
      ...layer,
      primaryColor: layer.slot === 'footwear' ? layer.primaryColor : primaryColor,
      secondaryColor: secondaryColor ?? layer.secondaryColor,
      accentColor: accentColor ?? layer.accentColor,
    }));
    this.state.outfit = {
      ...this.state.outfit,
      primaryColor,
      secondaryColor: secondaryColor ?? this.state.outfit.secondaryColor,
      accentColor: accentColor ?? this.state.outfit.accentColor,
      layers: updatedLayers,
    };
    this.emit();
  }

  public addAccessory(accessory: AccessorySpec): void {
    const filtered = this.state.accessories.filter(
      (item) => item.id !== accessory.id && item.socket !== accessory.socket
    );
    this.state.accessories = [...filtered, accessory];
    this.emit();
  }

  public removeAccessory(nameOrId: string): void {
    const needle = nameOrId.toLowerCase();
    this.state.accessories = this.state.accessories.filter(
      (item) => item.id.toLowerCase() !== needle && !item.name.toLowerCase().includes(needle)
    );
    this.emit();
  }

  public updateAccessory(id: string, patch: Partial<AccessorySpec>): void {
    this.state.accessories = this.state.accessories.map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    this.emit();
  }

  private static readonly SINGLE_SLOT_GROUND_KINDS = new Set([
    'car',
    'truck',
    'ambulance',
    'bicycle',
    'motorcycle',
    'airplane',
    'helicopter',
    'train',
    'boat',
    'rocket',
    'desk',
    'table',
    'chair',
    'sofa',
    'throne',
    'piano',
  ]);

  public addObject(obj: PropObjectSpec): void {
    const isGroundSocket = obj.socket === 'ground_front' || obj.socket === 'scene_foreground';
    const nextKind = obj.proceduralKind ?? '';
    const isSingleSlotKind = GorillaCore.SINGLE_SLOT_GROUND_KINDS.has(nextKind);
    const filtered = this.state.objects.filter((item) => {
      if (item.id === obj.id) return false;
      if (!isGroundSocket && item.socket === obj.socket) return false;
      if (isGroundSocket && item.socket === obj.socket) {
        if (item.name.toLowerCase() === obj.name.toLowerCase()) return false;
        if (isSingleSlotKind && (item.proceduralKind ?? '') === nextKind) return false;
      }
      return true;
    });
    this.state.objects = [...filtered, obj];
    this.emit();
  }

  public removeObject(nameOrId: string): void {
    const needle = nameOrId.toLowerCase();
    this.state.objects = this.state.objects.filter(
      (item) => item.id.toLowerCase() !== needle && !item.name.toLowerCase().includes(needle)
    );
    this.emit();
  }

  public updateObject(id: string, patch: Partial<PropObjectSpec>): void {
    this.state.objects = this.state.objects.map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    this.emit();
  }

  public setScene(scene: SceneSpec | null): void {
    this.state.scene = scene;
    this.emit();
  }

  public setExpression(expression: FacialExpressionName, params?: Partial<FacialParameters>): void {
    this.state.expression = expression;
    if (params) {
      const next: FacialParameters = {
        ...this.state.facialParams,
        ...params,
      };
      if (params.eyeOpenness !== undefined && params.leftEyeOpenness === undefined) {
        delete next.leftEyeOpenness;
      }
      if (params.eyeOpenness !== undefined && params.rightEyeOpenness === undefined) {
        delete next.rightEyeOpenness;
      }
      this.state.facialParams = next;
    }
    this.emit();
  }

  public updateFacialParams(params: FacialParameters, emitEvent = false): void {
    this.state.facialParams = params;
    if (emitEvent) {
      this.emit();
    }
  }

  public setActiveMotionPlan(plan: MotionPlan | null, actionLabel?: string): void {
    this.state.activeMotionPlan = plan;
    if (actionLabel) {
      this.state.activeActionLabel = actionLabel;
    }
    this.emit();
  }

  public setActionLabel(label: string): void {
    if (this.state.activeActionLabel !== label) {
      this.state.activeActionLabel = label;
      this.emit();
    }
  }

  public setPlaybackState(isPlaying: boolean, isPaused: boolean): void {
    this.state.isPlaying = isPlaying;
    this.state.isPaused = isPaused;
    this.emit();
  }

  public updateBoneSnapshot(bones: Record<BoneId, BoneTransformState>): void {
    this.state.bones = bones;
  }

  public restoreSnapshot(snapshot: {
    characterId?: string;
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
  }): void {
    const clone = <T>(val: T): T =>
      typeof structuredClone === 'function' ? structuredClone(val) : JSON.parse(JSON.stringify(val));
    const base = createInitialCharacterState(snapshot.characterId || this.state.characterId);
    this.state = {
      ...base,
      role: snapshot.role || 'default',
      outfit: snapshot.outfit ? clone(snapshot.outfit) : null,
      accessories: Array.isArray(snapshot.accessories) ? clone(snapshot.accessories) : [],
      objects: Array.isArray(snapshot.objects) ? clone(snapshot.objects) : [],
      scene: snapshot.scene ? clone(snapshot.scene) : null,
      expression: snapshot.expression || 'happy',
      facialParams: snapshot.facialParams ? clone(snapshot.facialParams) : createDefaultFacialParameters(),
      activeMotionPlan: snapshot.activeMotionPlan ? clone(snapshot.activeMotionPlan) : null,
      activeActionLabel: snapshot.activeActionLabel || 'Natural Idle',
      isPlaying: Boolean(snapshot.isPlaying),
      isPaused: Boolean(snapshot.isPaused),
      lastUpdatedAt: Date.now(),
    };
    this.emit();
  }

  public reset(): void {
    const prevId = this.state.characterId;
    this.state = createInitialCharacterState(prevId);
    this.emit();
  }
}
