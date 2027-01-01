/**
 * Gorilai shared domain types.
 *
 * The role configuration is the single source of truth for:
 *  - the AI system prompt
 *  - the gorilla outfit / accessories
 *  - the gorilla personality parameters
 *  - the animations the character is allowed to perform
 *
 * Nothing in the renderer hardcodes a profession. Adding a new profession is a
 * configuration-only change (see `roles/presets.ts` and the admin panel).
 */

export type Profession =
  | "doctor"
  | "accountant"
  | "programmer"
  | "teacher"
  | "fitness"
  | "lawyer"
  | "designer"
  | "marketing"
  | "general";

export type Emotion =
  | "neutral"
  | "happy"
  | "sad"
  | "angry"
  | "offended"
  | "surprised"
  | "playful"
  | "thinking"
  | "laughing"
  | "dancing"
  | "listening"
  | "waving"
  | "eating"
  | "affectionate"
  | "error";

export type AnimationId =
  | "idle"
  | "breathing"
  | "blinking"
  | "listening"
  | "thinking"
  | "eating_banana"
  | "kiss_heart"
  | "happy"
  | "dance"
  | "sad"
  | "laughing"
  | "angry"
  | "middle_finger"
  | "surprised"
  | "waving"
  | "tongue_out";

export type OutfitId =
  | "none"
  | "doctor_coat"
  | "business_suit"
  | "hoodie"
  | "teacher_blazer"
  | "hawaiian_shirt"
  | "chef_coat"
  | "astronaut_suit"
  | "sport_jersey"
  | "detective_coat"
  | "royal_robe"
  | "manto_edari";

export type AccessoryId =
  | "stethoscope"
  | "medical_badge"
  | "glasses"
  | "watch"
  | "headphones"
  | "laptop"
  | "book"
  | "calculator"
  | "maghnaeh";

export interface Personality {
  /** 0..1 – drives warmth, welcoming tone, and smile intensity. */
  friendliness: number;
  /** 0..1 – drives playful wording, jokes, and playful animations. */
  humor: number;
  /** 0..1 – drives professionalism, structured explanations, and composed posture. */
  formality: number;
  /** 0..1 – drives enthusiasm and reaction amplitude. */
  energy: number;
  /** 0..1 – drives imaginative examples, metaphors, and creative phrasing. */
  creativity: number;
  /** 0..1 – drives emotional attunement and supportive language. */
  empathy: number;
}

export interface CharacterConfig {
  base: "gorilla";
  outfit: OutfitId;
  accessories: AccessoryId[];
  personality: Personality;
}

export interface RoleConfig {
  id: string;
  name: string;
  profession: Profession;
  /** Sent to the AI provider as the system prompt. */
  systemPrompt: string;
  character: CharacterConfig;
  /** Optional linked character record created through the integrated Gurilai Studio engine. */
  linkedCharacterId?: string;
  preferPresetAppearance?: boolean;
  /** Category of the linked Studio character (base | admin | user). */
  characterCategory?: "base" | "admin" | "user";
  /** Registry-validated animation allow-list for this role. */
  animations: AnimationId[];
  greeting: string;
  tagline: string;
  isPreset?: boolean;
  createdAt: number;
  updatedAt: number;
}

/** Structured metadata returned alongside an assistant reply. */
export interface CharacterMeta {
  emotion: Emotion;
  animation: AnimationId;
  intensity: number;
}

export interface ChatReply {
  reply: string;
  character: CharacterMeta;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export type ChatErrorCode =
  | "SERVICE_UNAVAILABLE"
  | "AUTH_ERROR"
  | "RATE_LIMIT"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "UPSTREAM_ERROR"
  | "INVALID_RESPONSE"
  | "STREAM_INTERRUPTED"
  | "BAD_REQUEST"
  | "CANCELLED";

export interface ChatErrorResponse {
  error: string;
  code: ChatErrorCode;
}
