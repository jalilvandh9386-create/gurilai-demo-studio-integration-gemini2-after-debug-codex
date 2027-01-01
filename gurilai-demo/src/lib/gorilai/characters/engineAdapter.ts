import {
  buildAccessorySpec,
  buildPropObjectSpec,
  buildRigCompatibleOutfit,
} from "@gurilai/character-assets";
import { createDefaultFacialParameters, GURILAI_IDENTITY_SPEC } from "@gurilai/character-core";
import type {
  AccessorySpec,
  FacialExpressionName,
  MotionActionVerb,
  OutfitSpec,
  PropObjectSpec,
  SavedCharacterStatePayload,
} from "@gurilai/shared-types";
import type { AccessoryId, AnimationId, Emotion, OutfitId, RoleConfig } from "../types";

/**
 * Map Demo AnimationId to supported Gurilai Studio MotionActionVerb + facial expression.
 * Uses only actions supported by the integrated Studio 46-bone engine.
 */
export function mapDemoAnimationToStudio(id: AnimationId): {
  action: MotionActionVerb;
  expression: FacialExpressionName;
  loop?: boolean;
  durationMs?: number;
} {
  switch (id) {
    case "waving":
      return { action: "wave", expression: "happy", durationMs: 2200, loop: false };
    case "dance":
      return { action: "dance", expression: "happy", durationMs: 3600, loop: false };
    case "eating_banana":
      return { action: "eat", expression: "happy", durationMs: 2800, loop: false };
    case "kiss_heart":
      return { action: "blow_kiss", expression: "happy", durationMs: 2200, loop: false };
    case "happy":
      return { action: "cheer", expression: "happy", durationMs: 2000, loop: false };
    case "laughing":
      return { action: "cheer", expression: "laughing", durationMs: 2400, loop: false };
    case "sad":
      return { action: "set_expression", expression: "crying", durationMs: 2600, loop: false };
    case "angry":
      return { action: "hand_gesture", expression: "angry", durationMs: 2000, loop: false };
    case "surprised":
      return { action: "jump", expression: "surprised", durationMs: 1400, loop: false };
    case "thinking":
      return { action: "think_pose", expression: "thinking", durationMs: 2800, loop: true };
    case "listening":
      return { action: "nod", expression: "focused", durationMs: 1800, loop: true };
    case "tongue_out":
      return { action: "stick_tongue", expression: "playful", durationMs: 2200, loop: false };
    case "middle_finger":
      return { action: "hand_gesture", expression: "angry", durationMs: 1800, loop: false };
    case "blinking":
    case "breathing":
    case "idle":
    default:
      return { action: "idle", expression: "happy", loop: true };
  }
}

export function mapDemoEmotionToStudioExpression(emotion: Emotion): FacialExpressionName {
  switch (emotion) {
    case "happy":
    case "affectionate":
    case "dancing":
    case "eating":
    case "waving":
      return "happy";
    case "laughing":
      return "laughing";
    case "sad":
    case "error":
      return "sad";
    case "angry":
    case "offended":
      return "angry";
    case "surprised":
      return "surprised";
    case "thinking":
      return "thinking";
    case "playful":
      return "playful";
    case "listening":
      return "focused";
    case "neutral":
    default:
      return "neutral";
  }
}

export function mapOutfitIdToStudioSpec(outfit: OutfitId, role: string): OutfitSpec | null {
  switch (outfit) {
    case "doctor_coat":
      return buildRigCompatibleOutfit({
        id: "demo_outfit_doctor",
        name: "Doctor Coat",
        role,
        description: "Crisp white medical lab coat over a teal scrub shirt",
        primaryColor: "#F8FAFC",
        secondaryColor: "#0EA5B7",
        accentColor: "#087F8C",
        styleTag: "doctor",
      });
    case "business_suit":
      return buildRigCompatibleOutfit({
        id: "demo_outfit_suit",
        name: "Business Suit",
        role,
        description: "Tailored navy suit jacket with white shirt and crisp tie",
        primaryColor: "#1E293B",
        secondaryColor: "#F8FAFC",
        accentColor: "#0EA5E9",
        styleTag: "suit",
      });
    case "hoodie":
      return buildRigCompatibleOutfit({
        id: "demo_outfit_hoodie",
        name: "Developer Hoodie",
        role,
        description: "Relaxed dark slate hoodie with accent drawstrings",
        primaryColor: "#1F2937",
        secondaryColor: "#334155",
        accentColor: "#35D6C8",
        styleTag: "hoodie",
      });
    case "teacher_blazer":
      return buildRigCompatibleOutfit({
        id: "demo_outfit_blazer",
        name: "Teacher Blazer",
        role,
        description: "Warm tweed blazer over a soft collared shirt",
        primaryColor: "#78350F",
        secondaryColor: "#FEF3C7",
        accentColor: "#D97706",
        styleTag: "blazer",
      });
    case "hawaiian_shirt":
      return buildRigCompatibleOutfit({
        id: "demo_outfit_hawaiian",
        name: "Tropical Hawaiian Shirt",
        role,
        description: "Breezy turquoise tropical shirt with floral accents",
        primaryColor: "#0D9488",
        secondaryColor: "#FDE68A",
        accentColor: "#F97316",
        styleTag: "hawaiian",
      });
    case "chef_coat":
      return buildRigCompatibleOutfit({
        id: "demo_outfit_chef",
        name: "Chef Coat",
        role,
        description: "Double-breasted chef jacket with red neckerchief",
        primaryColor: "#FFFFFF",
        secondaryColor: "#E2E8F0",
        accentColor: "#EF4444",
        styleTag: "chef",
      });
    case "astronaut_suit":
      return buildRigCompatibleOutfit({
        id: "demo_outfit_astronaut",
        name: "Astronaut Suit",
        role,
        description: "White EVA spacesuit with orange mission stripes",
        primaryColor: "#F1F5F9",
        secondaryColor: "#475569",
        accentColor: "#F97316",
        styleTag: "astronaut",
      });
    case "sport_jersey":
      return buildRigCompatibleOutfit({
        id: "demo_outfit_sport",
        name: "Athletic Jersey",
        role,
        description: "Breathable sporty jersey with bright stripes",
        primaryColor: "#0284C7",
        secondaryColor: "#E0F2FE",
        accentColor: "#FACC15",
        styleTag: "sport",
      });
    case "detective_coat":
      return buildRigCompatibleOutfit({
        id: "demo_outfit_detective",
        name: "Detective Trench Coat",
        role,
        description: "Classic tan trench coat with dark lapel accents",
        primaryColor: "#B45309",
        secondaryColor: "#78350F",
        accentColor: "#FDE68A",
        styleTag: "trench_coat",
      });
    case "royal_robe":
      return buildRigCompatibleOutfit({
        id: "demo_outfit_royal",
        name: "Royal Robe",
        role,
        description: "Regal crimson cape robe with gold trim",
        primaryColor: "#991B1B",
        secondaryColor: "#FEF08A",
        accentColor: "#F59E0B",
        styleTag: "royal",
      });
    case "manto_edari":
      return buildRigCompatibleOutfit({
        id: "demo_outfit_manto_edari",
        name: "Manto Edari",
        role,
        description: "Long formal warm brown Iranian office coat (مانتو اداری بلند قهوه‌ای) with crisp collar, buttons, long sleeves, and matching dark brown trousers",
        primaryColor: "#6B4226",
        secondaryColor: "#F5EFE6",
        accentColor: "#DFC7A7",
        styleTag: "manto_edari",
      });
    case "none":
    default:
      return null;
  }
}

export function mapDemoAccessoriesToStudio(accessoryIds: AccessoryId[]): {
  accessories: AccessorySpec[];
  objects: PropObjectSpec[];
} {
  const accessories: AccessorySpec[] = [];
  const objects: PropObjectSpec[] = [];

  for (const id of accessoryIds) {
    switch (id) {
      case "stethoscope":
        accessories.push(
          buildAccessorySpec({
            id: "demo_acc_stethoscope",
            name: "Stethoscope",
            description: "Medical stethoscope draped around the neck",
            socket: "neck",
            proceduralKind: "stethoscope",
            primaryColor: "#0EA5B7",
          }),
        );
        break;
      case "medical_badge":
        accessories.push(
          buildAccessorySpec({
            id: "demo_acc_badge",
            name: "Medical ID Badge",
            description: "Hospital ID badge clipped to the chest",
            socket: "chest_center",
            proceduralKind: "badge",
            primaryColor: "#38BDF8",
          }),
        );
        break;
      case "glasses":
        accessories.push(
          buildAccessorySpec({
            id: "demo_acc_glasses",
            name: "Glasses",
            description: "Smart gold-framed reading glasses",
            socket: "eyes_bridge",
            proceduralKind: "glasses",
            primaryColor: "#D9A441",
          }),
        );
        break;
      case "maghnaeh":
        accessories.push(
          buildAccessorySpec({
            id: "demo_acc_maghnaeh",
            name: "Maghnaeh",
            description: "Classic matte dark charcoal formal teacher maghnaeh framing the face and draping over the shoulders",
            socket: "head_top",
            proceduralKind: "maghnaeh",
            primaryColor: "#181E2A",
          }),
        );
        break;
      case "headphones":
        accessories.push(
          buildAccessorySpec({
            id: "demo_acc_headphones",
            name: "Headphones",
            description: "Over-ear studio headphones",
            socket: "head_top",
            proceduralKind: "headphones",
            primaryColor: "#0EA5B7",
          }),
        );
        break;
      case "watch":
        accessories.push(
          buildAccessorySpec({
            id: "demo_acc_watch",
            name: "Wrist Watch",
            description: "Modern smartwatch on the left wrist",
            socket: "left_wrist",
            proceduralKind: "watch",
            primaryColor: "#334155",
          }),
        );
        break;
      case "laptop":
        objects.push(
          buildPropObjectSpec({
            id: "demo_obj_laptop",
            name: "Laptop",
            description: "Compact silver developer laptop",
            socket: "right_hand_grip",
            physicsMode: "attached",
            proceduralKind: "laptop",
            primaryColor: "#64748B",
          }),
        );
        break;
      case "book":
        objects.push(
          buildPropObjectSpec({
            id: "demo_obj_book",
            name: "Book",
            description: "Hardcover reference book",
            socket: "right_hand_grip",
            physicsMode: "attached",
            proceduralKind: "book",
            primaryColor: "#0284C7",
          }),
        );
        break;
      case "calculator":
        objects.push(
          buildPropObjectSpec({
            id: "demo_obj_calculator",
            name: "Calculator",
            description: "Pocket financial calculator",
            socket: "right_hand_grip",
            physicsMode: "attached",
            proceduralKind: "calculator",
            primaryColor: "#334155",
          }),
        );
        break;
    }
  }

  return { accessories, objects };
}

/**
 * Convert a Demo RoleConfig into a full Studio character snapshot.
 * Used as the baseline rig whenever a role has not yet been customized in Studio.
 */
export function buildStudioSnapshotFromRole(role: RoleConfig): SavedCharacterStatePayload {
  const outfit = mapOutfitIdToStudioSpec(role.character.outfit, role.profession);
  const { accessories, objects } = mapDemoAccessoriesToStudio(role.character.accessories);

  return {
    characterId: GURILAI_IDENTITY_SPEC.id,
    role: role.profession,
    outfit,
    accessories,
    objects,
    scene: null,
    expression: "happy",
    facialParams: createDefaultFacialParameters(),
    activeMotionPlan: null,
    activeActionLabel: "Natural Idle",
    isPlaying: true,
    isPaused: false,
  };
}

export function createBaseGorillaSnapshot(): SavedCharacterStatePayload {
  return {
    characterId: GURILAI_IDENTITY_SPEC.id,
    role: "default",
    outfit: null,
    accessories: [],
    objects: [],
    scene: null,
    expression: "happy",
    facialParams: createDefaultFacialParameters(),
    activeMotionPlan: null,
    activeActionLabel: "Natural Idle",
    isPlaying: true,
    isPaused: false,
  };
}
