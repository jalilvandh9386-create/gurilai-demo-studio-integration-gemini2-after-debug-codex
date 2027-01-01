import type {
  AnimationId,
  CharacterMeta,
  Emotion,
  RoleConfig,
} from "../types";
import { getAnimation, isAnimationId } from "../animation/registry";
import { derivePersonalityIntensity } from "./personality";

/**
 * Deterministic emotion → animation mapping.
 *
 * The AI may return `character` metadata, but it is never trusted blindly:
 * every animation id is validated against the shared registry AND the role's
 * allow-list. If the model returns nothing usable we fall back to a local
 * keyword classifier, so no extra (paid) inference call is required.
 */

export const EMOTION_ANIMATION: Record<Emotion, AnimationId> = {
  neutral: "idle",
  happy: "happy",
  sad: "sad",
  angry: "angry",
  offended: "middle_finger",
  surprised: "surprised",
  playful: "tongue_out",
  thinking: "thinking",
  laughing: "laughing",
  dancing: "dance",
  listening: "listening",
  waving: "waving",
  eating: "eating_banana",
  affectionate: "kiss_heart",
  error: "sad",
};

export const EMOTION_LABEL: Record<Emotion, string> = {
  neutral: "آرام",
  happy: "خوشحال",
  sad: "دلجویی",
  angry: "عصبانی",
  offended: "اخم و واکنش تند",
  surprised: "شگفت‌زده",
  playful: "شیطون",
  thinking: "در حال فکر",
  laughing: "خندان",
  dancing: "در حال رقص",
  listening: "در حال گوش دادن",
  waving: "سلام‌کنان",
  eating: "در حال موز خوردن",
  affectionate: "بوس و قلب مهربان",
  error: "خطا در ارتباط",
};

export const EMOTION_EMOJI: Record<Emotion, string> = {
  neutral: "🫧",
  happy: "😄",
  sad: "🥺",
  angry: "😠",
  offended: "😠",
  surprised: "😲",
  playful: "😜",
  thinking: "🤔",
  laughing: "😂",
  dancing: "🕺",
  listening: "👂",
  waving: "👋",
  eating: "🍌",
  affectionate: "😘",
  error: "⚠️",
};

export const ALL_EMOTIONS = Object.keys(EMOTION_ANIMATION) as Emotion[];

export const AFFECTION_REGEX =
  /(قربون|فدات|فدا[ی]?|عزیز[م]?|عشق[م]?|دوست[ت]?\s*دارم|عاشقتم|مهربون[م]?|جیگر|قشنگم|خوشگلم|بوس|ماچ|نازنین|دورت\s*بگردم|نفسم|جونم|خوش‌قلب|❤️|💖|💕|💗|💘|😘|😍|🥰|💋)/i;

export const SEXUAL_PROFANITY_REGEX =
  /(?:^|[\s،.!؟\-_/()])(?:کص|کس\s*(?:ننه|ننت|مادر|مادرت|عمه|عمت|خواهر|خواهرت|کش|کشا|خل)|کصکش|کسکش|کیر(?:م|ت|ش|ی)?|کون(?:ی|ت|م|ده)?|جنده|قحبه|فاحشه|مادر\s*جنده|مادرجنده|خوار\s*کصه|خار\s*کصه|خارکصه|کوس\s*(?:ننه|مادر|کش)|دیوث|بگا(?:یید|م|مت)?|گایید(?:م|مت)?|میگام(?:ت)?|نگایید|ممه|شومبول|ساک\s*بزن|fuck(?:ing|er|ed|you)?|motherfucker|bitch|whore|slut|pussy|dick|cock|asshole|kos+kesh|kos+nanat|kir(?:am|et)?|kooni|jende|madarjende|kharkose|gaidam|begam)(?=$|[\s،.!؟\-_/()])/i;

export function isAffectionateMessage(text: string): boolean {
  return AFFECTION_REGEX.test(text);
}

export function isSexualProfanity(text: string): boolean {
  return SEXUAL_PROFANITY_REGEX.test(text);
}

export function isEmotion(value: unknown): value is Emotion {
  return typeof value === "string" && value in EMOTION_ANIMATION;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * Pick a safe animation for a role. Order of preference:
 *  1. requested animation (registry + role allow-list)
 *  2. animation derived from the emotion
 *  3. role's first allowed animation
 *  4. idle
 */
export function resolveAnimation(
  requested: unknown,
  emotion: Emotion,
  allowed: AnimationId[],
): AnimationId {
  const allow = new Set<AnimationId>(allowed);
  if (isAnimationId(requested) && allow.has(requested)) return requested;

  const mapped = EMOTION_ANIMATION[emotion] ?? "idle";
  if (allow.has(mapped)) return mapped;

  if (allow.has("happy")) return "happy";
  if (allowed.length > 0) return allowed[0];
  return "idle";
}

/** Sanitize an untrusted character payload from the AI. */
export function normalizeCharacterMeta(
  raw: unknown,
  allowed: AnimationId[],
): CharacterMeta {
  const value =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const emotion = isEmotion(value.emotion) ? value.emotion : "neutral";
  const intensity = clamp(
    typeof value.intensity === "number" && Number.isFinite(value.intensity)
      ? value.intensity
      : 0.75,
    0.15,
    1,
  );

  return {
    emotion,
    animation: resolveAnimation(value.animation, emotion, allowed),
    intensity,
  };
}

interface IntentRule {
  emotion: Emotion;
  animation: AnimationId;
  test: RegExp;
}

const INTENT_RULES: IntentRule[] = [
  {
    emotion: "offended",
    animation: "middle_finger",
    test: SEXUAL_PROFANITY_REGEX,
  },
  {
    emotion: "affectionate",
    animation: "kiss_heart",
    test: AFFECTION_REGEX,
  },
  {
    emotion: "dancing",
    animation: "dance",
    test: /(برقص|رقص|بدرقص|dance)/i,
  },
  {
    emotion: "laughing",
    animation: "laughing",
    test: /(جوک|خنده|بامزه|بخند|مسخره|haha|😂|🤣)/i,
  },
  {
    emotion: "playful",
    animation: "tongue_out",
    test: /(زبانت|زبون|شیطون|شوخ|مسخره‌باز)/i,
  },
  {
    emotion: "waving",
    animation: "waving",
    test: /(^|\s)(سلام|درود|های|hi|hello)(\s|!|$)/i,
  },
  {
    emotion: "happy",
    animation: "happy",
    test: /(ممنون|مرسی|سپاس|عالی|دمت گرم|تشکر|thanks)/i,
  },
  {
    emotion: "sad",
    animation: "sad",
    test: /(غمگین|ناراحت|افسرده|تنها|گریه|دلگیر|بی‌حوصله|خسته|استرس|مشکل|بدحال)/i,
  },
  {
    emotion: "angry",
    animation: "angry",
    test: /(عصبانی|حرص|متنفر|کلافه|بی‌اعصاب|خشمگین)/i,
  },
  {
    emotion: "surprised",
    animation: "surprised",
    test: /(واقعاً|واقعا|جدی|شوکه|تعجب|باورم نمی)/i,
  },
];

/**
 * Deterministic fallback used when the model omits character metadata.
 * It only looks at the user message, so it costs nothing.
 */
export function deriveCharacterMeta(
  userMessage: string,
  assistantReply: string,
  role: Pick<RoleConfig, "animations" | "character">,
): CharacterMeta {
  const text = `${userMessage} ${assistantReply}`;
  const personality = role.character.personality;

  for (const rule of INTENT_RULES) {
    if (rule.test.test(text)) {
      return {
        emotion: rule.emotion,
        animation: resolveAnimation(rule.animation, rule.emotion, role.animations),
        intensity: derivePersonalityIntensity(0.75, personality, rule.emotion),
      };
    }
  }

  const isQuestion = /(\?|؟|چطور|چگونه|چرا|آیا|چیست|یعنی)/i.test(userMessage);
  if (isQuestion) {
    return {
      emotion: "thinking",
      animation: resolveAnimation("thinking", "thinking", role.animations),
      intensity: derivePersonalityIntensity(0.72, personality, "thinking"),
    };
  }

  return {
    emotion: "happy",
    animation: resolveAnimation("happy", "happy", role.animations),
    intensity: derivePersonalityIntensity(0.66, personality, "happy"),
  };
}

export function animationHoldMs(animation: AnimationId): number {
  const meta = getAnimation(animation);
  if (meta.loop) return 2600;
  return Math.max(meta.duration, 1400) + 300;
}
