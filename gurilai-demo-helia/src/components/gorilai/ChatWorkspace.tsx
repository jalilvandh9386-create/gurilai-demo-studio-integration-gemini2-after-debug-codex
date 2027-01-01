"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  AnimationId,
  CharacterMeta,
  ChatErrorCode,
  ChatTurn,
  RoleConfig,
} from "@/lib/gorilai/types";
import { useRoles } from "@/lib/gorilai/roles/store";
import { getProfessionMeta } from "@/lib/gorilai/roles/presets";
import { getAnimation } from "@/lib/gorilai/animation/registry";
import { OUTFIT_META } from "@/lib/gorilai/character/outfits";
import {
  animationHoldMs,
  EMOTION_EMOJI,
  EMOTION_LABEL,
  isAffectionateMessage,
  isSexualProfanity,
  normalizeCharacterMeta,
} from "@/lib/gorilai/chat/emotion";
import { playDanceCelebrationSound } from "@/lib/gorilai/audio/soundEngine";
import {
  derivePersonalityIntensity,
  PERSONALITY_TRAITS,
} from "@/lib/gorilai/chat/personality";
import { AppHeader } from "./AppHeader";
import { GorillaStage, type GorillaHandle } from "./GorillaStage";
import { ComposerPixels, StagePixels } from "./GorillaInteractionEffects";
import { CollectibleCardModal } from "./CollectibleCardModal";
import { RolePortrait } from "./RolePortrait";
import { OceanLink, useOceanWave } from "./PixelLeafTransition";
import { useTypingReaction } from "@/hooks/useTypingReaction";
import { useIdleLife } from "@/hooks/useIdleLife";
import {
  useMobileKeyboard,
  useTypingActivity,
  type MobileKeyboardState,
} from "@/hooks/useMobileKeyboard";
import { useGorillaInteractions } from "@/hooks/useGorillaInteractions";
import { DeleteSequence, draftChange, HISTORY_GAP, isDownwardPull, LONG_REPLY, type StageReaction } from "@/lib/gorilai/chat/interaction";
import {
  BACKDROP_ASSETS,
  THEME_MODE_OPTIONS,
} from "@/lib/gorilai/environment/timePeriod";
import { useThemeMode } from "@/lib/gorilai/environment/themeStore";
import {
  AgentRoomIcon,
  BananaIcon,
  ChatTabIcon,
  CustomizeToolsIcon,
  DanceSparkIcon,
  EcgWaveformVisual,
  ExploreCompassIcon,
  FloatingHeartsOverlay,
  HeartKissIcon,
  LiveWaveform,
  SendPaperPlaneIcon,
  SuggestionIcon,
  TelegramReactionButton,
  ThemeModeIcon,
  TraitIcon,
  WaveHandIcon,
} from "./AnimatedIcons";

interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface ChatErrorState {
  message: string;
  code: ChatErrorCode;
  retryPrompt: string;
}

type CharacterState =
  | "idle"
  | "listening"
  | "thinking"
  | "eating"
  | "affectionate"
  | "offended"
  | "responding"
  | "happy"
  | "sad"
  | "angry"
  | "laughing"
  | "surprised"
  | "waving"
  | "playful"
  | "error";

const STATE_LABEL: Record<CharacterState, string> = {
  idle: "آماده گفتگو",
  listening: "در حال گوش دادن...",
  thinking: "در حال فکر کردن...",
  eating: "در حال موز خوردن و آماده کردن پاسخ...",
  affectionate: "بوس و قلب مهربان 😘",
  offended: "اخم و واکنش تند 😠",
  responding: "در حال پاسخ‌گویی...",
  happy: "خوشحال",
  sad: "همدل و دلجو",
  angry: "جدی و معترض",
  laughing: "خندان",
  surprised: "شگفت‌زده",
  waving: "سلام‌کنان",
  playful: "شوخ‌طبع",
  error: "خطا در ارتباط با هوش مصنوعی",
};

const STATE_ICON: Record<CharacterState, string> = {
  idle: "🌴",
  listening: "👂",
  thinking: "🤔",
  eating: "🍌",
  affectionate: "😘",
  offended: "😠",
  responding: "💬",
  happy: "😄",
  sad: "🥺",
  angry: "😠",
  laughing: "😂",
  surprised: "😲",
  waving: "👋",
  playful: "😜",
  error: "⚠️",
};

interface LocalTypingMood {
  key: string;
  anim: AnimationId;
  emoji: string;
  status: string;
  charState: CharacterState;
}

const LOCAL_TYPING_MOODS: Array<{
  mood: LocalTypingMood;
  pattern: RegExp;
}> = [
  {
    mood: {
      key: "laugh",
      anim: "laughing",
      emoji: "😂",
      status: "هاهاها! باحال بود! 😂",
      charState: "laughing",
    },
    pattern:
      /(?:هه{2,}|خخ{2,}|خنده|می‌خندم|میخندم|جوک|لطیفه|باحال|بامزه|شوخی|مسخره|جر|پکیدم|haha|hehe|lol|lmao|rofl|[😂🤣😄😆😁])/i,
  },
  {
    mood: {
      key: "love",
      anim: "kiss_heart",
      emoji: "❤️",
      status: "ای جان! قلب و محبت! ❤️",
      charState: "affectionate",
    },
    pattern:
      /(?:دوستت دارم|عاشقت|قربونت|عزیزم|فدات|بوس|دمت گرم|ممنون|مرسی|عالی هستی|محشری|[❤️😍😘🥰💕💖💗💓])/i,
  },
  {
    mood: {
      key: "banana",
      anim: "eating_banana",
      emoji: "🍌",
      status: "به به! دلم خواست! 🍌",
      charState: "eating",
    },
    pattern: /(?:موز|پیتزا|بستنی|همبرگر|گرسنه|غذا|شیرینی|کیک|شکلات|[🍌🍕🍔🍦🍰🍫])/i,
  },
  {
    mood: {
      key: "dance",
      anim: "dance",
      emoji: "🎉",
      status: "ایول! بزن بریم! 🎉",
      charState: "happy",
    },
    pattern: /(?:رقص|برقص|مهمونی|جشن|تبریک|هورا|ایول|دنس|[🎉🥳🕺💃🎶])/i,
  },
  {
    mood: {
      key: "sad",
      anim: "sad",
      emoji: "🥺",
      status: "غم نخور رفیق... 🥺",
      charState: "sad",
    },
    pattern:
      /(?:ناراحت|غمگین|گریه|افسرده|دلم گرفته|خسته|تنها|بی‌حوصله|بی حوصله|بغض|[😢😭😔😞🥺💔])/i,
  },
  {
    mood: {
      key: "surprised",
      anim: "surprised",
      emoji: "😲",
      status: "واااو! جدی میگی؟! 😲",
      charState: "surprised",
    },
    pattern: /(?:واو|یا خدا|یاخدا|جدی|عجب|پشمام|باورنکردنی|شوک|[😮😱🤯😳])/i,
  },
  {
    mood: {
      key: "angry",
      anim: "angry",
      emoji: "😤",
      status: "آروم باش رفیق! 😤",
      charState: "angry",
    },
    pattern: /(?:عصبانی|اعصابم|حرص|بدم میاد|لج|کلافه|دیوونم|[😠😡🤬])/i,
  },
  {
    mood: {
      key: "wave",
      anim: "waving",
      emoji: "👋",
      status: "سلام رفیق! 👋",
      charState: "waving",
    },
    pattern: /(?:^\s*(?:سلام|درود|چطوری|خوبی|سلامتی|های|hi|hey|hello)\b|[👋])/i,
  },
];

function detectLocalTypingMood(text: string): LocalTypingMood | null {
  const trimmed = text.trim();
  if (trimmed.length < 2) return null;
  for (const entry of LOCAL_TYPING_MOODS) {
    if (entry.pattern.test(trimmed)) return entry.mood;
  }
  return null;
}

const ENGLISH_ERROR_LOG: Record<ChatErrorCode, string> = {
  BAD_REQUEST: "Invalid request payload sent to chat API",
  AUTH_ERROR: "AI API authentication failed on server",
  RATE_LIMIT: "AI API rate limit exceeded",
  TIMEOUT: "AI API request timed out",
  SERVICE_UNAVAILABLE: "AI service is unavailable or API key is missing on server",
  UPSTREAM_ERROR: "Upstream AI endpoint returned an error status",
  INVALID_RESPONSE: "AI response payload was empty or malformed",
  STREAM_INTERRUPTED: "SSE response stream interrupted before completion",
  NETWORK_ERROR: "Network failure while communicating with /api/chat",
  CANCELLED: "Chat request aborted by client",
};

let messageCounter = 0;
function uid(): string {
  messageCounter += 1;
  return `msg-${Date.now()}-${messageCounter}`;
}

function getFriendlyNetworkError(_err: unknown, code?: ChatErrorCode): string {
  switch (code) {
    case "RATE_LIMIT":
      return "اوه! خیلی سریع پیام دادیم، سرور یه نفسی بکشه 😅 چند ثانیه صبر کن و دوباره بزن!";
    case "TIMEOUT":
      return "وای! این دفعه یکم طول کشید جواب بیاد 😅 یه بار دیگه بزن!";
    case "AUTH_ERROR":
      return "کلید اتصال الان قهر کرده 😅 به تنظیمات یه سر بزن یا دوباره امتحان کن!";
    case "STREAM_INTERRUPTED":
    case "INVALID_RESPONSE":
      return "وسط حرف زدن ارتباط پرید 😅 یه بار دیگه بزن!";
    default:
      return "ای بابا! الان نت/سرور وصل نشد 😅 یه بار دیگه بزن!";
  }
}

const SHORT_SUGGESTION_LABELS: Record<string, string> = {
  "برای خواب بهتر چه کار کنم؟": "خواب بهتر",
  "چطور استرس روزانه را کم کنم؟": "کاهش استرس",
  "نشانه‌های کم‌آبی بدن چیست؟": "کم‌آبی بدن",
  "چطور بودجه ماهانه ببندم؟": "بودجه ماهانه",
  "قانون ۵۰/۳۰/۲۰ چیست؟": "۵۰/۳۰/۲۰",
  "چقدر صندوق اضطراری لازم دارم؟": "پس‌انداز",
  "این باگ را چطور پیدا کنم؟": "رفع باگ",
  "کد تمیز یعنی چه؟": "کد تمیز",
  "از کجا شروع به یادگیری کنم؟": "شروع یادگیری",
  "یک برنامه مطالعه هفتگی بچین": "برنامه مطالعه",
  "روش مرور فعال چطور کار می‌کند؟": "مرور فعال",
  "برای تمرکز بهتر چه کنم؟": "تمرکز بهتر",
  "یک تمرین خانگی ساده بده": "تمرین خانگی",
  "چقدر پروتئین لازم دارم؟": "پروتئین",
  "چطور انگیزه‌ام را حفظ کنم؟": "حفظ انگیزه",
  "قبل از امضای قرارداد به چه چیزی دقت کنم؟": "نکات قرارداد",
  "بند جریمه یعنی چه؟": "بند جریمه",
  "حق فسخ چیست؟": "حق فسخ",
  "پالت رنگ مناسب چطور انتخاب کنم؟": "انتخاب رنگ",
  "سلسله‌مراتب بصری یعنی چه؟": "چیدمان بصری",
  "این صفحه را چطور ساده‌تر کنم؟": "ساده‌سازی",
  "مخاطب هدف را چطور تعریف کنم؟": "مخاطب هدف",
  "یک ایده کمپین بده": "ایده کمپین",
  "چطور کمپین را بسنجم؟": "سنجش کمپین",
  "یک برنامه روزانه خوب پیشنهاد بده": "برنامه روزانه",
  "چطور تمرکزم را بیشتر کنم؟": "تمرکز بیشتر",
  "یک ایده برای امروز بده": "ایده امروز",
};

function shortSuggestionLabel(text: string): string {
  const mapped = SHORT_SUGGESTION_LABELS[text.trim()];
  if (mapped) return mapped;
  const cleaned = text
    .replace(/؟$/u, "")
    .replace(/^(برای|چطور|چگونه|قبل از|یک|از کجا)\s+/u, "")
    .trim();
  const words = cleaned.split(/\s+/);
  return words.slice(0, 2).join(" ");
}

function NewChatRefreshIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function AgentDiscoveryModal({
  open,
  roles,
  activeRoleId,
  onSelect,
  onClose,
}: {
  open: boolean;
  roles: RoleConfig[];
  activeRoleId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [previewRoleId, setPreviewRoleId] = useState<string | null>(null);

  const previewRole = useMemo(
    () => (previewRoleId ? roles.find((r) => r.id === previewRoleId) ?? null : null),
    [previewRoleId, roles],
  );

  const handleCloseAll = useCallback(() => {
    setPreviewRoleId(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (previewRoleId) {
          setPreviewRoleId(null);
        } else {
          handleCloseAll();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, previewRoleId, handleCloseAll]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter((role) => {
      const prof = getProfessionMeta(role.profession).label.toLowerCase();
      return (
        role.name.toLowerCase().includes(q) ||
        role.tagline.toLowerCase().includes(q) ||
        prof.includes(q)
      );
    });
  }, [roles, query]);

  if (!open) return null;

  const previewMeta = previewRole ? getProfessionMeta(previewRole.profession) : null;
  const previewOutfit = previewRole ? OUTFIT_META[previewRole.character.outfit] : null;
  const previewAccent = previewOutfit?.swatch ?? "#1FD1B6";
  const previewTraits = previewRole
    ? [...PERSONALITY_TRAITS]
        .sort(
          (a, b) =>
            previewRole.character.personality[b.key] -
            previewRole.character.personality[a.key],
        )
        .slice(0, 2)
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="یه گوریل انتخاب کن"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) handleCloseAll();
      }}
    >
      <div
        className="sheet-in relative flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[32px] border sm:rounded-[32px]"
        style={{
          backgroundColor: "var(--g-surface-strong)",
          borderColor: "var(--g-border)",
          boxShadow: "var(--g-shadow)",
          color: "var(--g-text)",
        }}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <div
            className="h-1.5 w-12 rounded-full opacity-25"
            style={{ backgroundColor: "var(--g-text)" }}
          />
        </div>

        <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-2.5 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl">
              یه گوریل انتخاب کن
            </h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--g-text-muted)" }}
            >
              روی هر کارت بزن تا خودش و توضیحش رو ببینی
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseAll}
            aria-label="بستن کشوی دستیارها"
            className="tactile-btn grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-sm font-bold"
            style={{
              backgroundColor: "var(--g-surface-muted)",
              color: "var(--g-text)",
            }}
          >
            ✕
          </button>
        </div>

        <div className="px-4 pb-3 sm:px-6">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="اسم یا کار گوریل رو بنویس..."
            aria-label="جستجوی دستیار"
            className="min-h-[44px] w-full rounded-2xl border px-4 py-2 text-sm outline-none transition focus:ring-2 focus:ring-[#1FD1B6]/40"
            style={{
              backgroundColor: "var(--g-surface-soft)",
              borderColor: "var(--g-border)",
              color: "var(--g-text)",
            }}
          />
        </div>

        <div className="chat-scroll flex-1 overflow-y-auto px-4 pb-6 pt-1 sm:px-6">
          {filtered.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-bold">
                گوریلی با این اسم پیدا نشد
              </p>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="tactile-btn mt-3 min-h-[42px] rounded-2xl px-4 py-2 text-xs font-extrabold"
                style={{
                  backgroundColor: "var(--g-accent-soft)",
                  color: "var(--g-accent-ink)",
                }}
              >
                همه رو نشون بده
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filtered.map((role) => {
                const meta = getProfessionMeta(role.profession);
                const outfit = OUTFIT_META[role.character.outfit];
                const accent = outfit?.swatch ?? "#1FD1B6";
                const isSelected = role.id === activeRoleId;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setPreviewRoleId(role.id)}
                    className="tactile-btn group relative flex flex-col overflow-hidden rounded-[24px] border-2 p-2 text-center"
                    style={{
                      backgroundColor: isSelected
                        ? `color-mix(in srgb, ${accent} 14%, var(--g-surface))`
                        : "var(--g-surface)",
                      borderColor: isSelected
                        ? accent
                        : `color-mix(in srgb, ${accent} 28%, var(--g-border))`,
                      boxShadow: isSelected
                        ? `0 4px 0 ${accent}`
                        : `0 4px 0 color-mix(in srgb, ${accent} 18%, rgba(19,37,51,0.08))`,
                    }}
                  >
                    {/* Unique per-assistant gorilla portrait art window */}
                    <div className="relative aspect-[1.06/1] w-full overflow-hidden rounded-[18px]">
                      <RolePortrait
                        role={role}
                        size={220}
                        className="h-full w-full transition-transform duration-150 group-hover:scale-105"
                      />
                      <span
                        className="absolute end-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-xl text-sm shadow-sm"
                        style={{
                          backgroundColor: "var(--g-surface-strong)",
                        }}
                        aria-hidden="true"
                      >
                        {meta.icon}
                      </span>
                      {isSelected && (
                        <span
                          className="absolute start-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold text-white shadow-sm"
                          style={{ backgroundColor: accent }}
                          aria-label="دستیار فعلی"
                        >
                          ✓
                        </span>
                      )}
                    </div>

                    <h3 className="font-display mt-2 line-clamp-1 text-sm leading-tight sm:text-base">
                      {role.name}
                    </h3>
                    <p
                      className="mb-0.5 mt-0.5 line-clamp-1 text-[11px] font-semibold"
                      style={{ color: "var(--g-text-muted)" }}
                    >
                      {outfit?.label ?? meta.label}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Mini Game Preview Card overlay when user taps any character */}
        {previewRole && previewMeta && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`معرفی ${previewRole.name}`}
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
            onClick={(event) => {
              if (event.target === event.currentTarget) setPreviewRoleId(null);
            }}
          >
            <div
              className="card-pop relative w-full max-w-[320px] rounded-[28px] border-[3px] p-2"
              style={{
                backgroundColor: "var(--g-surface-strong)",
                borderColor: `color-mix(in srgb, ${previewAccent} 70%, var(--g-border-strong))`,
                boxShadow: "0 20px 44px -16px rgba(10, 24, 38, 0.36)",
                color: "var(--g-text)",
              }}
            >
              <div
                className="collectible-sheen relative overflow-hidden rounded-[22px] border p-3.5"
                style={{
                  borderColor: `color-mix(in srgb, ${previewAccent} 28%, var(--g-border))`,
                  backgroundColor: `color-mix(in srgb, ${previewAccent} 7%, var(--g-surface))`,
                }}
              >
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-extrabold"
                    style={{
                      backgroundColor: `color-mix(in srgb, ${previewAccent} 18%, var(--g-surface-strong))`,
                      color: previewAccent,
                    }}
                  >
                    <span aria-hidden="true">{previewMeta.icon}</span>
                    <span className="font-display">{previewMeta.label}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewRoleId(null)}
                    aria-label="برگشت به لیست کارت‌ها"
                    className="tactile-btn grid h-8 w-8 place-items-center rounded-xl text-xs font-bold"
                    style={{
                      backgroundColor: "var(--g-surface-muted)",
                      color: "var(--g-text-secondary)",
                    }}
                  >
                    ✕
                  </button>
                </div>

                {/* Live Animated Gorilla in its real outfit & accessories */}
                <div
                  className="relative z-10 mt-2.5 flex items-center justify-center rounded-[18px] border px-3 pb-4 pt-2"
                  style={{
                    borderColor: `color-mix(in srgb, ${previewAccent} 22%, var(--g-border))`,
                    background: `radial-gradient(ellipse at 50% 42%, color-mix(in srgb, ${previewAccent} 24%, transparent) 0%, transparent 72%), var(--g-surface-strong)`,
                  }}
                >
                  <div className="w-[168px]">
                    <GorillaStage
                      role={previewRole}
                      showIsland
                      className="w-full drop-shadow-[0_10px_16px_rgba(12,28,40,0.18)]"
                    />
                  </div>
                </div>

                <div className="relative z-10 mt-2.5 text-center">
                  <h3 className="font-display text-xl font-extrabold leading-tight">
                    {previewRole.name}
                  </h3>
                  <p
                    className="mt-1 line-clamp-2 text-xs leading-5"
                    style={{ color: "var(--g-text-muted)" }}
                  >
                    {previewRole.tagline || previewMeta.defaultTagline}
                  </p>
                </div>

                {/* 2 top trait badges */}
                <div className="relative z-10 mt-3 grid grid-cols-2 gap-1.5">
                  {previewTraits.map((trait) => {
                    const pct = Math.round(
                      previewRole.character.personality[trait.key] * 100,
                    );
                    return (
                      <div
                        key={trait.key}
                        className="flex items-center justify-between gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: "var(--g-surface-strong)",
                          borderColor: "var(--g-border)",
                        }}
                      >
                        <span className="flex min-w-0 items-center gap-1">
                          <TraitIcon trait={trait.key} className="h-3.5 w-3.5 shrink-0" />
                          <span className="font-display truncate">{trait.label}</span>
                        </span>
                        <span className="tabular-nums opacity-75">{pct}%</span>
                      </div>
                    );
                  })}
                </div>

                <div className="relative z-10 mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(previewRole.id);
                      setPreviewRoleId(null);
                      onClose();
                    }}
                    className="tactile-cta min-h-[44px] flex-1 rounded-2xl px-4 py-2 text-xs font-extrabold"
                  >
                    {previewRole.id === activeRoleId ? "همین عالیه!" : "انتخاب و چت"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewRoleId(null)}
                    className="tactile-btn min-h-[44px] rounded-2xl px-3.5 py-2 text-xs font-bold"
                    style={{
                      backgroundColor: "var(--g-surface-muted)",
                      color: "var(--g-text-secondary)",
                    }}
                  >
                    برگشت
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


function ChatSession({
  activeRole,
  roles,
  onSelectRole,
  onOpenDiscovery,
  keyboard,
  reduceEffects,
  onToggleEffects,
}: {
  activeRole: RoleConfig;
  roles: RoleConfig[];
  onSelectRole: (id: string) => void;
  onOpenDiscovery: () => void;
  keyboard: MobileKeyboardState;
  reduceEffects: boolean;
  onToggleEffects: () => void;
}) {
  const profession = getProfessionMeta(activeRole.profession);
  const outfitAccent = OUTFIT_META[activeRole.character.outfit]?.swatch ?? "#0fa39a";
  const { mode, activePeriod, setMode } = useThemeMode();
  const [mobileThemeOpen, setMobileThemeOpen] = useState(false);
  const mobileThemeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mobileThemeOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        mobileThemeRef.current &&
        !mobileThemeRef.current.contains(event.target as Node)
      ) {
        setMobileThemeOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileThemeOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileThemeOpen]);

  const [messages, setMessages] = useState<UiMessage[]>(() => [
    {
      id: `greeting-${activeRole.id}`,
      role: "assistant",
      content: activeRole.greeting,
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [charState, setCharState] = useState<CharacterState>("idle");
  const [playingAnim, setPlayingAnim] = useState<AnimationId>("idle");
  const [customStatus, setCustomStatus] = useState<string | null>(null);
  const [chatError, setChatError] = useState<ChatErrorState | null>(null);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);
  const [profileCardOpen, setProfileCardOpen] = useState(false);
  const [desktopInputFocused, setDesktopInputFocused] = useState(false);
  const [deleteBurst, setDeleteBurst] = useState(0);
  const [scrollId, setScrollId] = useState<string | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const [mobileGorillaPos, setMobileGorillaPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [keyboardReturnCycle, setKeyboardReturnCycle] = useState(0);
  const [prevKeyboardOpen, setPrevKeyboardOpen] = useState(keyboard.isKeyboardOpen);
  const [isKeyboardReturning, setIsKeyboardReturning] = useState(false);

  const stageRef = useRef<GorillaHandle>(null);
  const mobileStageRef = useRef<GorillaHandle>(null);
  const desktopScrollRef = useRef<HTMLDivElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const mobileRootRef = useRef<HTMLDivElement>(null);
  const mobileGorillaSlotRef = useRef<HTMLDivElement>(null);
  const mobileGorillaRef = useRef<HTMLDivElement>(null);
  const mobileComposerRef = useRef<HTMLFormElement>(null);
  const mobileKeyboardPerchRef = useRef<HTMLDivElement>(null);
  const mobileSuggestionsRef = useRef<HTMLDivElement>(null);
  const prevLocalMoodKeyRef = useRef<string | null>(null);
  const wasKeyboardOpen = useRef(false);
  const keyboardReturnJumping = useRef(false);
  const keyboardReturnTimer = useRef<number | null>(null);
  const lastGorillaRectRef = useRef<{ x: number; y: number; size: number } | null>(null);
  const lastDockedRef = useRef<boolean | null>(null);
  const flightAnimRef = useRef<Animation | null>(null);
  const flightLockUntilRef = useRef(0);
  const scannedOffline = useRef(false);
  const followsLatest = useRef(true);
  const scrollIntent = useRef(-Infinity);
  const pull = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastPull = useRef(-Infinity);
  const deletes = useRef(new DeleteSequence());
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const isComposingRef = useRef(false);
  const suppressPostSendUntilRef = useRef(0);
  const lastSentTextRef = useRef("");
  const postSendRafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const sessionRef = useRef(0);
  const requestRef = useRef<{
    controller: AbortController;
    prompt: string;
    assistantId: string | null;
  } | null>(null);

  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eatingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const playInteraction = useCallback((reaction: StageReaction) => {
    if (reaction !== "keyboard") stageRef.current?.playInteraction(reaction);
    if (!keyboard.isKeyboardOpen) mobileStageRef.current?.playInteraction(reaction);
  }, [keyboard.isKeyboardOpen]);
  const { active: activeReaction, clear: clearReaction, effects, isActive, landscape, offline, reducedMotion, tap, trigger } =
    useGorillaInteractions(reduceEffects, playInteraction);

  if (keyboard.isKeyboardOpen !== prevKeyboardOpen) {
    setPrevKeyboardOpen(keyboard.isKeyboardOpen);
    if (keyboard.isKeyboardOpen) {
      if (isKeyboardReturning) setIsKeyboardReturning(false);
    } else if (effects) {
      if (!isKeyboardReturning) setIsKeyboardReturning(true);
    }
  }
  const playOnStages = useCallback(
    (id: AnimationId, options?: { force?: boolean; intensity?: number }) => {
      setPlayingAnim(id);
      if (id === "idle" && isActive()) return;
      stageRef.current?.play(id, options);
      if (!keyboard.isKeyboardOpen) mobileStageRef.current?.play(id, options);
    },
    [isActive, keyboard.isKeyboardOpen],
  );
  const isKeyboardDocked = keyboard.isKeyboardOpen;
  const { waiting: longDraft } = draftChange("", input);
  // Debounced typing flag (1000ms): true while the user edits, false on pause.
  const typing = useTypingActivity(input, 1000);
  const changeInput = (next: string) => {
    if (performance.now() < suppressPostSendUntilRef.current) {
      const sent = lastSentTextRef.current;
      const trimmedNext = next.trim();
      const isTrailingSentText =
        next.length > 0 &&
        (next === sent ||
          trimmedNext === sent ||
          (sent.length > 1 &&
            trimmedNext.length > 0 &&
            (sent.endsWith(trimmedNext) ||
              sent.startsWith(trimmedNext) ||
              trimmedNext.startsWith(sent))));
      if (isTrailingSentText) {
        if (mobileInputRef.current) mobileInputRef.current.value = "";
        if (inputRef.current) inputRef.current.value = "";
        setInput("");
        return;
      }
      suppressPostSendUntilRef.current = 0;
    }
    if (effects && deletes.current.edit(draftChange(input, next).removed, performance.now())) {
      setDeleteBurst((burst) => burst + 1);
    }
    setInput(next);
  };

  const clearInputAndIme = useCallback(() => {
    suppressPostSendUntilRef.current = performance.now() + 260;
    isComposingRef.current = false;
    setInput("");
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    const mobileEl = mobileInputRef.current;
    if (mobileEl) {
      const hadFocus =
        typeof document !== "undefined" && document.activeElement === mobileEl;
      mobileEl.value = "";
      if (hadFocus) {
        // Brief blur->focus cycle breaks Android/iOS native IME composition spans
        // so the previously sent word clears from the virtual keyboard strip too.
        mobileEl.blur();
        mobileEl.value = "";
        mobileEl.focus({ preventScroll: true });
      }
    }
    if (typeof window !== "undefined") {
      if (postSendRafRef.current !== null) {
        window.cancelAnimationFrame(postSendRafRef.current);
      }
      postSendRafRef.current = window.requestAnimationFrame(() => {
        postSendRafRef.current = null;
        if (
          mobileInputRef.current &&
          performance.now() < suppressPostSendUntilRef.current &&
          mobileInputRef.current.value !== ""
        ) {
          mobileInputRef.current.value = "";
        }
      });
    }
  }, []);

  const typingReaction = useTypingReaction({
    text: input,
    disabled: busy || isKeyboardDocked || longDraft || offline || browsing || activeReaction !== null || !effects,
    onReaction: (reaction) => {
      if (busy || activeReaction || longDraft) return;
      stageRef.current?.playStudioReaction?.(reaction);
      if (!isKeyboardDocked) {
        mobileStageRef.current?.playStudioReaction?.(reaction);
      }
      if (reaction.statusLabel) {
        setCustomStatus(reaction.statusLabel);
        if (reaction.emotion === "crying" || reaction.emotion === "sad") {
          setCharState("listening");
        }
      } else if (reaction.emotion === "crying" || reaction.emotion === "sad") {
        setCharState("listening");
        setCustomStatus("درک احساس غم... 😢");
      } else if (reaction.action === "fly" || reaction.action === "flap_wings") {
        setCustomStatus("در حال پرواز! ✈️");
      } else if (reaction.action === "eat") {
        setCustomStatus("به به! چه خوشمزه! 🍕");
      } else if (reaction.action === "steer") {
        setCustomStatus("در حال رانندگی 🚗");
      } else if (reaction.action === "dance" || reaction.action === "cheer") {
        setCustomStatus("هیجان و شادی! 🎉");
      } else if (reaction.emotion === "laughing") {
        setCustomStatus("خنده و شوخی 😄");
      } else if (reaction.action === "juggle_ball") {
        setCustomStatus("در حال بازی! ⚽");
      } else if (reaction.action === "type_laptop") {
        setCustomStatus("در حال کدنویسی 💻");
      } else if (reaction.action === "swim") {
        setCustomStatus("در حال شنا 🏊");
      } else if (reaction.action === "blow_kiss") {
        setCustomStatus("بوس و عشق! 😘");
      } else if (reaction.action === "wave") {
        setCustomStatus("سلام! 👋");
      }
    },
    onIdle: () => {
      if (busy || isActive() || browsing || longDraft) return;
      playOnStages("idle", { force: true });
      setCharState("idle");
      setCustomStatus(null);
    },
  });

  const clearTimers = useCallback(() => {
    if (statusTimer.current) {
      clearTimeout(statusTimer.current);
      statusTimer.current = null;
    }
    if (eatingTimer.current) {
      clearTimeout(eatingTimer.current);
      eatingTimer.current = null;
    }
  }, []);

  const scheduleIdle = useCallback(
    (ms: number) => {
      if (statusTimer.current) {
        clearTimeout(statusTimer.current);
      }
      statusTimer.current = setTimeout(() => {
        if (!mountedRef.current) return;
        playOnStages("idle", { force: true });
        setCharState("idle");
        setCustomStatus(null);
      }, ms);
    },
    [playOnStages],
  );

  const playTestAnimation = useCallback(
    (id: AnimationId) => {
      if (busy) return;
      clearReaction();
      clearTimers();
      if (id === "dance") {
        playDanceCelebrationSound();
      }
      playOnStages(id, { force: true, intensity: 1 });
      setCharState(
        id === "kiss_heart"
          ? "affectionate"
          : id === "middle_finger"
            ? "offended"
            : id === "waving"
              ? "waving"
              : id === "eating_banana"
                ? "eating"
                : "responding",
      );
      setCustomStatus(getAnimation(id).label);
      if (!getAnimation(id).loop) {
        scheduleIdle(animationHoldMs(id));
      } else {
        scheduleIdle(3600);
      }
    },
    [busy, clearReaction, clearTimers, playOnStages, scheduleIdle],
  );

  const handleGorillaCelebrate = useCallback(() => {
    clearTimers();
    playOnStages("dance", { force: true, intensity: 1 });
    setCharState("happy");
    setCustomStatus("شادی و رقص استوایی! 🍌🥥⭐💗");
    scheduleIdle(3200);
  }, [clearTimers, playOnStages, scheduleIdle]);

  useEffect(() => {
    mountedRef.current = true;
    const waveTimer = setTimeout(() => {
      if (mountedRef.current) {
        playOnStages("waving", { force: true });
        setCharState("waving");
        scheduleIdle(animationHoldMs("waving"));
      }
    }, 240);

    return () => {
      mountedRef.current = false;
      clearTimeout(waveTimer);
      clearTimers();
      requestRef.current?.controller.abort();
    };
  }, [clearTimers, playOnStages, scheduleIdle]);

  useLayoutEffect(() => {
    if (!followsLatest.current) return;
    for (const scroller of [desktopScrollRef.current, mobileScrollRef.current]) {
      if (scroller?.clientHeight) scroller.scrollTop = scroller.scrollHeight;
    }
  }, [messages, busy, chatError, isKeyboardDocked, keyboard.viewportHeight]);

  const markScrollIntent = () => { scrollIntent.current = performance.now(); };
  const trackScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (performance.now() - scrollIntent.current > 1500) return;
    const el = event.currentTarget;
    const atEnd = el.scrollHeight - el.clientHeight - el.scrollTop <= HISTORY_GAP;
    if (atEnd === followsLatest.current) return;
    followsLatest.current = atEnd;
    setBrowsing(!atEnd);
  };

  const isResponding = busy || (playingAnim !== "idle" && charState !== "idle");
  const scrollEvents = {
    onScroll: trackScroll,
    onWheel: markScrollIntent,
    onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) markScrollIntent();
    },
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.pointerType === "mouse") markScrollIntent();
    },
    onTouchStart: (event: React.TouchEvent<HTMLDivElement>) => {
      markScrollIntent();
      const touch = event.touches[0];
      pull.current = event.touches.length === 1 && event.currentTarget.scrollTop <= 2
        ? { x: touch.clientX, y: touch.clientY, time: performance.now() }
        : null;
    },
    onTouchMove: (event: React.TouchEvent<HTMLDivElement>) => {
      markScrollIntent();
      if (event.touches.length !== 1) pull.current = null;
    },
    onTouchCancel: () => { pull.current = null; },
    onTouchEnd: (event: React.TouchEvent<HTMLDivElement>) => {
      markScrollIntent();
      const start = pull.current;
      pull.current = null;
      const end = event.changedTouches[0];
      const now = performance.now();
      if (start && end && now - lastPull.current >= 2000 &&
          isDownwardPull(end.clientX - start.x, end.clientY - start.y, now - start.time) &&
          trigger("hang", isResponding)) lastPull.current = now;
    },
  };

  const resetChat = () => {
    sessionRef.current += 1;
    requestRef.current?.controller.abort();
    requestRef.current = null;
    clearTimers();
    clearReaction();
    followsLatest.current = true;
    setBrowsing(false);
    setScrollId(null);
    setBusy(false);
    setChatError(null);
    setCancelNotice(null);
    setInput("");
    setMessages([
      { id: uid(), role: "assistant", content: activeRole.greeting },
    ]);
    playOnStages("waving", { force: true });
    setCharState("waving");
    setCustomStatus(null);
    scheduleIdle(1500);
  };

  const handleCancel = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    // The composer swaps Stop for a submit button in this same render.
    event.preventDefault();
    const request = requestRef.current;
    if (!request) return;
    sessionRef.current += 1;
    requestRef.current = null;
    request.controller.abort();
    clearTimers();
    setBusy(false);
    if (request.assistantId) {
      setMessages((prev) => prev.filter((message) => message.id !== request.assistantId));
      setScrollId((current) => current === request.assistantId ? null : current);
    }
    setInput((current) => current.trim() ? current : request.prompt);
    setPlayingAnim("idle");
    setCharState("idle");
    setCustomStatus(null);
    setCancelNotice("تولید پاسخ متوقف شد.");
    trigger("pause", true);
  }, [clearTimers, trigger]);

  const handleSend = useCallback(
    async (forced?: string) => {
      const activeEl =
        typeof document !== "undefined" ? document.activeElement : null;
      const mobileEl = mobileInputRef.current;
      const desktopEl = inputRef.current;
      const liveDomValue =
        mobileEl && activeEl === mobileEl
          ? mobileEl.value
          : desktopEl && activeEl === desktopEl
            ? desktopEl.value
            : null;
      const text = (forced ?? liveDomValue ?? input).trim();
      if (!text || busy || requestRef.current) return;

      // A new message resumes following the conversation. Ignore the suggestion
      // tap's scroll intent while the keyboard and message area change size.
      followsLatest.current = true;
      scrollIntent.current = -Infinity;
      setBrowsing(false);

      const session = sessionRef.current;
      const history: ChatTurn[] = messages.slice(-10).map((message) => ({
        role: message.role,
        content: message.content,
      }));
      const userSentAffection = isAffectionateMessage(text);
      const userSentProfanity = isSexualProfanity(text);

      clearTimers();
      clearReaction();
      const hadLiveTypingProp = typingReaction.reset();
      prevLocalMoodKeyRef.current = null;
      setChatError(null);
      setCancelNotice(null);
      setBusy(true);
      if (!hadLiveTypingProp) {
        setCustomStatus(null);
      }
      if (forced === undefined) {
        lastSentTextRef.current = text;
        clearInputAndIme();
      }

      setMessages((prev) => [...prev, { id: uid(), role: "user", content: text }]);

      if (userSentProfanity) {
        playOnStages("middle_finger", { force: true, intensity: 1 });
        setCharState("offended");
        setCustomStatus("اخم و واکنش تند 😠");
      } else if (userSentAffection) {
        playOnStages("kiss_heart", { force: true, intensity: 0.95 });
        setCharState("affectionate");
      } else if (!hadLiveTypingProp) {
        playOnStages("listening", { force: true, intensity: 0.85 });
        setCharState("listening");
      }

      const controller = new AbortController();
      const request = { controller, prompt: text, assistantId: null as string | null };
      requestRef.current = request;

      eatingTimer.current = setTimeout(
        () => {
          if (
            !mountedRef.current ||
            session !== sessionRef.current ||
            controller.signal.aborted ||
            userSentProfanity
          ) {
            return;
          }
          playOnStages("eating_banana", { force: true, intensity: 1 });
          setCharState("eating");
        },
        hadLiveTypingProp ? 2400 : userSentAffection ? 900 : 140,
      );

      let assistantId: string | null = null;
      let showedScroll = false;
      const showLongReply = (id: string, reply: string) => {
        if (!showedScroll && effects && followsLatest.current && reply.length >= LONG_REPLY) {
          showedScroll = true;
          setScrollId(id);
        }
      };

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: activeRole,
            message: text,
            history,
            stream: true,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          let errBody: { error?: string; code?: ChatErrorCode } = {};
          try {
            errBody = (await response.json()) as {
              error?: string;
              code?: ChatErrorCode;
            };
          } catch {
            // Non-JSON upstream error
          }
          const code = errBody.code ?? "UPSTREAM_ERROR";
          const err = new Error(
            errBody.error ||
              "امکان ارتباط با سرویس هوش مصنوعی وجود ندارد. لطفاً دوباره تلاش کنید.",
          ) as Error & { code?: ChatErrorCode; httpStatus?: number };
          err.code = code;
          err.httpStatus = response.status;
          throw err;
        }

        const contentType = response.headers.get("content-type") ?? "";
        let finalReply = "";
        let finalMetaRaw: CharacterMeta | undefined;

        if (contentType.includes("text/event-stream") && response.body) {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let receivedDone = false;

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (!mountedRef.current || session !== sessionRef.current) return;
            if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");

            buffer += decoder.decode(value, { stream: true });
            const chunks = buffer.split("\n\n");
            buffer = chunks.pop() ?? "";

            for (const block of chunks) {
              const line = block
                .split("\n")
                .find((l) => l.startsWith("data:"));
              if (!line) continue;
              const jsonText = line.slice(5).trim();
              if (!jsonText) continue;

              let event: {
                type?: string;
                text?: string;
                reply?: string;
                character?: CharacterMeta;
                error?: string;
                code?: ChatErrorCode;
              };
              try {
                event = JSON.parse(jsonText);
              } catch {
                continue;
              }

              if (event.type === "error") {
                const err = new Error(
                  event.error ||
                    "دریافت پاسخ از سرویس هوش مصنوعی با خطا متوقف شد.",
                ) as Error & { code?: ChatErrorCode };
                err.code = event.code ?? "STREAM_INTERRUPTED";
                throw err;
              }

              if (event.type === "partial" && typeof event.text === "string") {
                if (!assistantId) {
                  assistantId = uid();
                  request.assistantId = assistantId;
                  const newId = assistantId;
                  setMessages((prev) => [
                    ...prev,
                    { id: newId, role: "assistant", content: event.text ?? "" },
                  ]);
                } else {
                  const currentId = assistantId;
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === currentId
                        ? { ...m, content: event.text ?? "" }
                        : m,
                    ),
                  );
                }
                showLongReply(assistantId, event.text);
              }

              if (event.type === "done") {
                receivedDone = true;
                finalReply =
                  typeof event.reply === "string" ? event.reply.trim() : "";
                finalMetaRaw = event.character;
              }
            }
          }

          if (!receivedDone || !finalReply) {
            const err = new Error(
              "ارتباط در میانه‌ی دریافت پاسخ قطع شد. لطفاً دوباره تلاش کنید.",
            ) as Error & { code?: ChatErrorCode };
            err.code = "STREAM_INTERRUPTED";
            throw err;
          }
        } else {
          const data = (await response.json()) as {
            reply?: unknown;
            character?: unknown;
          };
          if (typeof data.reply !== "string" || !data.reply.trim()) {
            const err = new Error(
              "پاسخ دریافتی از سرویس هوش مصنوعی معتبر نبود. لطفاً دوباره تلاش کنید.",
            ) as Error & { code?: ChatErrorCode };
            err.code = "INVALID_RESPONSE";
            throw err;
          }
          finalReply = data.reply.trim();
          finalMetaRaw = data.character as CharacterMeta | undefined;
        }

        if (!mountedRef.current || session !== sessionRef.current) return;
        if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
        clearTimers();

        if (!assistantId) {
          const newId = uid();
          assistantId = newId;
          request.assistantId = newId;
          setMessages((prev) => [
            ...prev,
            { id: newId, role: "assistant", content: finalReply },
          ]);
        } else {
          const currentId = assistantId;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === currentId ? { ...m, content: finalReply } : m,
            ),
          );
        }
        showLongReply(assistantId, finalReply);

        let normalized = normalizeCharacterMeta(
          finalMetaRaw,
          activeRole.animations,
        );
        if (userSentProfanity) {
          normalized = {
            emotion: "offended",
            animation: "middle_finger",
            intensity: 1,
          };
        } else if (
          userSentAffection &&
          activeRole.animations.includes("kiss_heart") &&
          normalized.animation !== "dance"
        ) {
          normalized = {
            emotion: "affectionate",
            animation: "kiss_heart",
            intensity: Math.max(normalized.intensity, 0.9),
          };
        }

        const calibratedIntensity = derivePersonalityIntensity(
          normalized.intensity,
          activeRole.character.personality,
          normalized.emotion,
        );

        playOnStages(normalized.animation, {
          force: true,
          intensity: calibratedIntensity,
        });
        setCharState(
          normalized.emotion === "eating"
            ? "happy"
            : (normalized.emotion as CharacterState),
        );
        setCustomStatus(
          `${EMOTION_EMOJI[normalized.emotion]} ${EMOTION_LABEL[normalized.emotion]}`,
        );

        scheduleIdle(animationHoldMs(normalized.animation));
      } catch (error) {
        if (!mountedRef.current || session !== sessionRef.current) return;
        clearTimers();

        if (assistantId) {
          const incompleteId = assistantId;
          setMessages((prev) => prev.filter((m) => m.id !== incompleteId));
        }

        if (controller.signal.aborted) {
          setInput((current) => (current.trim() ? current : text));
          return;
        }

        const code: ChatErrorCode =
          error && typeof error === "object" && "code" in error
            ? ((error as { code?: ChatErrorCode }).code ?? "NETWORK_ERROR")
            : "NETWORK_ERROR";
        const httpStatus =
          error && typeof error === "object" && "httpStatus" in error
            ? (error as { httpStatus?: number }).httpStatus
            : undefined;

        console.error(
          `[gorilai/chat] Request failed [${code}]${httpStatus ? ` (HTTP ${httpStatus})` : ""}: ${ENGLISH_ERROR_LOG[code] ?? "Unexpected chat failure"}`,
        );

        if (userSentProfanity) {
          playOnStages("middle_finger", { force: true, intensity: 1 });
          setCharState("offended");
          setCustomStatus("اخم و واکنش تند 😠");
        } else {
          playOnStages("sad", { force: true, intensity: 0.85 });
          setCharState("error");
          setCustomStatus(null);
        }

        setChatError({
          message: getFriendlyNetworkError(error, code),
          code,
          retryPrompt: text,
        });
        scheduleIdle(2800);
      } finally {
        if (requestRef.current === request) {
          clearTimeout(eatingTimer.current ?? undefined);
          eatingTimer.current = null;
          requestRef.current = null;
          if (mountedRef.current) setBusy(false);
        }
      }
    },
    [
      activeRole,
      busy,
      clearInputAndIme,
      clearTimers,
      clearReaction,
      effects,
      input,
      messages,
      playOnStages,
      scheduleIdle,
      typingReaction,
    ],
  );

  const lastMessage = messages[messages.length - 1];

  const handleIdleAnimation = useCallback(
    (anim: AnimationId, durationMs: number) => {
      if (busy || isActive()) return;
      playOnStages(anim, { force: false, intensity: 0.72 });
      scheduleIdle(durationMs);
    },
    [busy, isActive, playOnStages, scheduleIdle],
  );

  const idleLife = useIdleLife({
    enabled:
      !busy &&
      !isKeyboardDocked &&
      !browsing && !offline && effects && !activeReaction &&
      !typing.isTyping &&
      input.trim().length === 0 &&
      !profileCardOpen,
    activityKey: `${messages.length}-${activeRole.id}-${input.length}-${charState === "idle" ? "0" : "1"}`,
    onTriggerAnimation: handleIdleAnimation,
  });

  // Instant zero-latency local mood derived directly from input (works offline / even if AI endpoint is rate-limited)
  const localTypingMood = useMemo(
    () => (busy ? null : detectLocalTypingMood(input)),
    [busy, input],
  );

  const showSuggestions = messages.length <= 1 && !busy && !chatError;
  const isMobileHero = showSuggestions && !isKeyboardDocked;
  const showMobileSuggestions =
    isKeyboardDocked && !busy && input.trim().length === 0;
  const activeStatusText =
    offline && !chatError
      ? "بدون اتصال"
      : (!longDraft && effects ? localTypingMood?.status : null) ?? customStatus ?? STATE_LABEL[charState];
  const showHeartsOverlay =
    charState === "affectionate" ||
    playingAnim === "kiss_heart" ||
    localTypingMood?.anim === "kiss_heart";
  const mobileDockStatusText = offline ? "بدون اتصال" : localTypingMood && effects && !longDraft
    ? localTypingMood.status
    : "آروم نشسته و همراهته...";

  const tapGorilla = () => reducedMotion || tap(busy || requestRef.current !== null);

  useEffect(() => {
    if (!scrollId) return;
    const timer = window.setTimeout(() => setScrollId(null), 1200);
    return () => window.clearTimeout(timer);
  }, [scrollId]);

  useEffect(() => {
    const opened = keyboard.isKeyboardOpen && !wasKeyboardOpen.current;
    const closed = !keyboard.isKeyboardOpen && wasKeyboardOpen.current;
    wasKeyboardOpen.current = keyboard.isKeyboardOpen;
    if (opened) {
      keyboardReturnJumping.current = false;
      setPlayingAnim("idle");
      if (keyboardReturnTimer.current !== null) {
        window.clearTimeout(keyboardReturnTimer.current);
        keyboardReturnTimer.current = null;
      }
      mobileStageRef.current?.setInteractionPose("sit", "down");
      return;
    }
    if (!closed) return;

    if (!effects) {
      keyboardReturnTimer.current = window.setTimeout(() => {
        keyboardReturnTimer.current = null;
        setIsKeyboardReturning(false);
        setPlayingAnim("idle");
        setKeyboardReturnCycle((cycle) => cycle + 1);
      }, 0);
      return;
    }

    keyboardReturnJumping.current = true;
    mobileStageRef.current?.setDockBehavior?.("jump_return");
    keyboardReturnTimer.current = window.setTimeout(() => {
      keyboardReturnJumping.current = false;
      keyboardReturnTimer.current = null;
      setIsKeyboardReturning(false);
      setPlayingAnim("idle");
      setKeyboardReturnCycle((cycle) => cycle + 1);
    }, 680);
  }, [effects, keyboard.isKeyboardOpen]);

  useEffect(
    () => () => {
      if (keyboardReturnTimer.current !== null) {
        window.clearTimeout(keyboardReturnTimer.current);
      }
      if (postSendRafRef.current !== null) {
        window.cancelAnimationFrame(postSendRafRef.current);
      }
      flightAnimRef.current?.cancel();
      flightAnimRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (!offline) {
      scannedOffline.current = false;
      if (activeReaction !== "scan") return;
      const timer = window.setTimeout(clearReaction, 0);
      return () => window.clearTimeout(timer);
    }
    if (!effects || scannedOffline.current || busy || activeReaction || playingAnim !== "idle") return;
    const timer = window.setTimeout(() => {
      scannedOffline.current = trigger("scan", Boolean(requestRef.current));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [offline, effects, busy, activeReaction, playingAnim, clearReaction, trigger]);

  useEffect(() => {
    if (!activeReaction || activeReaction === "pause" ||
        (effects && (activeReaction !== "keyboard" || isKeyboardDocked))) return;
    const timer = window.setTimeout(clearReaction, 0);
    return () => window.clearTimeout(timer);
  }, [activeReaction, effects, isKeyboardDocked, clearReaction]);

  // Keep the mobile gorilla stably seated while the keyboard is docked without
  // re-triggering sit transitions on busy, playingAnim, or idle timers.
  useEffect(() => {
    if (!isKeyboardDocked) return;
    mobileStageRef.current?.setInteractionPose(
      "sit",
      typing.isTyping ? "keyboard_typing" : "down",
    );
    prevLocalMoodKeyRef.current = null;
  }, [isKeyboardDocked, typing.isTyping]);

  useEffect(() => {
    if (isKeyboardDocked || keyboardReturnJumping.current || busy || activeReaction || playingAnim !== "idle") {
      prevLocalMoodKeyRef.current = null;
      return;
    }
    const base = browsing ? "history" : landscape ? "landscape" : "idle";
    const desktopPose = longDraft ? "sit" : base;
    const mobilePose = longDraft ? "sit" : base;
    const mood = effects && !longDraft && !browsing && !offline
      ? localTypingMood
      : null;
    const key = mood ? `mood:${mood.key}` : `${desktopPose}:${mobilePose}:${browsing}`;
    if (prevLocalMoodKeyRef.current === key) return;
    prevLocalMoodKeyRef.current = key;
    if (mood) {
      stageRef.current?.play(mood.anim, { force: true, intensity: 1 });
      mobileStageRef.current?.play(mood.anim, { force: true, intensity: 1 });
      return;
    }
    stageRef.current?.setInteractionPose(desktopPose);
    mobileStageRef.current?.setInteractionPose(
      mobilePose,
      browsing ? "up" : undefined,
    );
  }, [activeReaction, browsing, busy, effects, isKeyboardDocked, keyboardReturnCycle, landscape, localTypingMood, longDraft, offline, playingAnim]);

  // Measure resting slot or keyboard composer perch and run GPU parabolic hop/jump arcs on dock transitions.
  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    const root = mobileRootRef.current;
    if (!root) return;
    let raf = 0;

    const launchFlight = (
      from: { x: number; y: number; size: number },
      to: { x: number; y: number; size: number },
      returningHome: boolean,
    ) => {
      const node = mobileGorillaRef.current;
      if (!node || typeof node.animate !== "function") return;
      flightAnimRef.current?.cancel();
      flightAnimRef.current = null;

      const s0 = from.size > 0 && to.size > 0 ? from.size / to.size : 1;
      const fromX = from.x + (from.size - to.size) / 2;
      const fromY = from.y + (from.size - to.size);
      const dx = to.x - fromX;
      const dy = to.y - fromY;
      const dist = Math.hypot(dx, dy);
      if (dist < 4 && Math.abs(s0 - 1) < 0.04) return;

      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
      const dir = dx > 0 ? 1 : -1;

      if (returningHome) {
        const arc = Math.max(52, Math.min(92, dist * 0.26 + 38));
        const peakY = Math.min(fromY, to.y) - arc;
        const duration = 660;
        flightLockUntilRef.current = performance.now() + duration - 40;
        const anim = node.animate(
          [
            {
              offset: 0,
              transform: `translate3d(${fromX}px, ${fromY}px, 0) scale(${(s0 * 1.07).toFixed(3)}, ${(s0 * 0.91).toFixed(3)}) rotate(0deg)`,
              easing: "cubic-bezier(0.3, 0, 0.7, 1)",
            },
            {
              offset: 0.14,
              transform: `translate3d(${lerp(fromX, to.x, 0.1).toFixed(1)}px, ${(lerp(fromY, peakY, 0.48)).toFixed(1)}px, 0) scale(${(lerp(s0, 1, 0.2) * 0.92).toFixed(3)}, ${(lerp(s0, 1, 0.2) * 1.09).toFixed(3)}) rotate(${dir * 5}deg)`,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            },
            {
              offset: 0.48,
              transform: `translate3d(${lerp(fromX, to.x, 0.48).toFixed(1)}px, ${peakY.toFixed(1)}px, 0) scale(${(lerp(s0, 1, 0.56) * 1.01).toFixed(3)}, ${(lerp(s0, 1, 0.56) * 1.03).toFixed(3)}) rotate(${dir * 2}deg)`,
              easing: "cubic-bezier(0.55, 0, 0.85, 0.45)",
            },
            {
              offset: 0.8,
              transform: `translate3d(${lerp(fromX, to.x, 0.9).toFixed(1)}px, ${(to.y - arc * 0.14).toFixed(1)}px, 0) scale(0.95, 1.06) rotate(${dir * -2}deg)`,
              easing: "cubic-bezier(0.2, 0.8, 0.4, 1)",
            },
            {
              offset: 0.9,
              transform: `translate3d(${to.x}px, ${to.y}px, 0) scale(1.09, 0.9) rotate(0deg)`,
              easing: "ease-out",
            },
            {
              offset: 0.96,
              transform: `translate3d(${to.x}px, ${(to.y - 3).toFixed(1)}px, 0) scale(0.98, 1.02) rotate(0deg)`,
              easing: "ease-in-out",
            },
            {
              offset: 1,
              transform: `translate3d(${to.x}px, ${to.y}px, 0) scale(1, 1) rotate(0deg)`,
            },
          ],
          { duration, fill: "none" },
        );
        flightAnimRef.current = anim;
        anim.onfinish = () => {
          if (flightAnimRef.current === anim) flightAnimRef.current = null;
        };
        anim.oncancel = () => {
          if (flightAnimRef.current === anim) flightAnimRef.current = null;
        };
      } else {
        const arc = Math.max(26, Math.min(52, Math.abs(dy) * 0.2 + 22));
        const peakY = Math.min(fromY, to.y) - arc;
        const duration = 420;
        flightLockUntilRef.current = performance.now() + 260;
        const anim = node.animate(
          [
            {
              offset: 0,
              transform: `translate3d(${fromX}px, ${fromY}px, 0) scale(${(s0 * 1.05).toFixed(3)}, ${(s0 * 0.93).toFixed(3)})`,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            },
            {
              offset: 0.38,
              transform: `translate3d(${lerp(fromX, to.x, 0.42).toFixed(1)}px, ${peakY.toFixed(1)}px, 0) scale(${(lerp(s0, 1, 0.48) * 0.95).toFixed(3)}, ${(lerp(s0, 1, 0.48) * 1.06).toFixed(3)})`,
              easing: "cubic-bezier(0.5, 0, 0.85, 0.5)",
            },
            {
              offset: 0.8,
              transform: `translate3d(${to.x}px, ${to.y}px, 0) scale(1.08, 0.91)`,
              easing: "ease-out",
            },
            {
              offset: 0.92,
              transform: `translate3d(${to.x}px, ${(to.y - 2.5).toFixed(1)}px, 0) scale(0.98, 1.02)`,
              easing: "ease-in-out",
            },
            {
              offset: 1,
              transform: `translate3d(${to.x}px, ${to.y}px, 0) scale(1, 1)`,
            },
          ],
          { duration, fill: "none" },
        );
        flightAnimRef.current = anim;
        anim.onfinish = () => {
          if (flightAnimRef.current === anim) flightAnimRef.current = null;
        };
        anim.oncancel = () => {
          if (flightAnimRef.current === anim) flightAnimRef.current = null;
        };
      }
    };

    const measure = () => {
      const rootRect = root.getBoundingClientRect();
      if (rootRect.width === 0 || rootRect.height === 0) return;
      const gorillaNode = mobileGorillaRef.current;
      let next: { x: number; y: number } | null = null;
      let size = gorillaNode?.offsetWidth || 0;

      if (isKeyboardDocked) {
        const perch = mobileKeyboardPerchRef.current;
        const composer = mobileComposerRef.current;
        if (perch) {
          const rect = perch.getBoundingClientRect();
          if (!size) size = Math.round(rect.width);
          const composerTop = composer ? composer.getBoundingClientRect().top : rect.bottom;
          // Seat hips flush on top edge of the composer pill with feet dangling gently over the border
          next = {
            x: Math.round(rect.left - rootRect.left),
            y: Math.round(composerTop + 15 - rootRect.top - size),
          };
        }
      } else {
        const slot = mobileGorillaSlotRef.current;
        if (slot) {
          const rect = slot.getBoundingClientRect();
          if (!size) size = Math.round(rect.width);
          next = {
            x: Math.round(rect.left - rootRect.left),
            y: Math.round(rect.top - rootRect.top),
          };
        }
      }

      if (!next || size <= 0) return;

      const prevRect = lastGorillaRectRef.current;
      const dockedChanged =
        lastDockedRef.current !== null && lastDockedRef.current !== isKeyboardDocked;

      if (dockedChanged && prevRect && effects) {
        launchFlight(prevRect, { x: next.x, y: next.y, size }, !isKeyboardDocked);
      } else if (
        flightAnimRef.current &&
        performance.now() < flightLockUntilRef.current
      ) {
        // Keep the jump arc silky uninterrupted while viewport resize finishes settling.
        lastGorillaRectRef.current = { x: next.x, y: next.y, size };
        lastDockedRef.current = isKeyboardDocked;
        setMobileGorillaPos((prev) =>
          prev && prev.x === next.x && prev.y === next.y ? prev : next,
        );
        return;
      }

      lastGorillaRectRef.current = { x: next.x, y: next.y, size };
      lastDockedRef.current = isKeyboardDocked;

      setMobileGorillaPos((prev) =>
        prev && prev.x === next.x && prev.y === next.y ? prev : next,
      );
    };

    const scheduleMeasure = () => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(measure);
    };

    measure();
    const t1 = window.setTimeout(measure, 120);
    const t2 = window.setTimeout(measure, 380);
    const t3 = window.setTimeout(measure, 580);
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(scheduleMeasure)
        : null;
    observer?.observe(root);
    if (mobileGorillaRef.current) observer?.observe(mobileGorillaRef.current);
    if (mobileKeyboardPerchRef.current) observer?.observe(mobileKeyboardPerchRef.current);
    if (mobileGorillaSlotRef.current) observer?.observe(mobileGorillaSlotRef.current);
    if (mobileComposerRef.current) observer?.observe(mobileComposerRef.current);
    if (mobileSuggestionsRef.current) {
      observer?.observe(mobileSuggestionsRef.current);
    }
    window.addEventListener("resize", scheduleMeasure);
    window.addEventListener("orientationchange", scheduleMeasure);
    mobileScrollRef.current?.addEventListener("scroll", scheduleMeasure);
    const scrollElement = mobileScrollRef.current;

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      observer?.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("orientationchange", scheduleMeasure);
      scrollElement?.removeEventListener("scroll", scheduleMeasure);
    };
  }, [
    effects,
    isKeyboardDocked,
    keyboard.isKeyboardOpen,
    keyboard.viewportHeight,
    keyboard.offsetTop,
    showSuggestions,
    showMobileSuggestions,
    isMobileHero,
    chatError,
    busy,
  ]);

  void roles;
  void onSelectRole;

  return (
    <>
      <main className="gorilla-chat-main mx-auto flex min-h-0 w-full max-w-[1280px] flex-1 flex-col overflow-hidden px-2.5 py-2 sm:px-5 md:block md:flex-none md:overflow-visible md:py-5 md:pb-6">
        <div className="gorilla-chat-flow flex min-h-0 flex-1 flex-col overflow-hidden md:block md:flex-none md:overflow-visible">
          {/* ================================================================
              MOBILE LAYOUT (< md): Frameless playground chat + single floating top bar
             ================================================================ */}
          <div
            ref={mobileRootRef}
            className="gorilla-chat-mobile relative flex min-h-0 flex-1 flex-col gap-1.5 md:hidden"
          >
          {/* Single Lightweight Frameless Top Row (replaces both AppHeader + old gorilla card!) */}
          <header
            aria-label="نوار دستیار"
            className={`relative z-30 flex min-h-[52px] shrink-0 items-center justify-between gap-1.5 px-1 ${
              !isMobileHero && !isKeyboardDocked ? "pb-1 pt-3" : "py-1"
            }`}
            style={{ color: "var(--g-text)" }}
          >
            {/* Right (Start in RTL): Single Avatar / Live Mini-Slot + Clickable Name */}
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              {isMobileHero || isKeyboardDocked ? (
                <button
                  type="button"
                  onClick={() => setProfileCardOpen(true)}
                  aria-label={`کارت کلکسیونی ${activeRole.name}`}
                  title="کارت کلکسیونی"
                  className="toy-btn-icon relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-2xl"
                  style={{
                    backgroundColor: `${outfitAccent}26`,
                    borderColor: outfitAccent,
                  }}
                >
                  <RolePortrait
                    role={activeRole}
                    size={88}
                    className="h-full w-full"
                  />
                </button>
              ) : (
                <div
                  ref={mobileGorillaSlotRef}
                  aria-hidden="true"
                  className="gorilla-mobile-home mt-1 shrink-0"
                />
              )}

              <button
                type="button"
                onClick={onOpenDiscovery}
                aria-label="انتخاب گوریل دیگر"
                className="tactile-btn group flex min-h-[44px] min-w-0 flex-1 items-center gap-1 rounded-2xl px-1 text-start"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1">
                    <span className="font-display truncate text-[17px] leading-tight min-[390px]:text-[19px]">
                      {activeRole.name}
                    </span>
                    <span
                      aria-hidden="true"
                      className="shrink-0 text-xs opacity-70 transition-transform group-hover:translate-y-0.5"
                    >
                      ▾
                    </span>
                  </span>
                  <span
                    className="block truncate text-[11px] font-bold leading-4"
                    style={{
                      color:
                        charState === "error"
                          ? "var(--g-warn-bubble-border)"
                          : outfitAccent,
                    }}
                  >
                    {isKeyboardDocked && !busy
                      ? mobileDockStatusText
                      : activeStatusText}
                  </span>
                </span>
              </button>
            </div>

            {/* Left (End in RTL): Compact New Chat + Day/Night Toggle */}
            <div className="flex shrink-0 items-center gap-1">
              {isKeyboardDocked ? (
                <div className="w-[46px] shrink-0">
                  <EcgWaveformVisual
                    active={busy || typing.isTyping || playingAnim !== "idle"}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={resetChat}
                  aria-label="چت تازه"
                  title="چت تازه"
                  className="toy-btn-icon grid h-10 w-10 shrink-0 place-items-center rounded-2xl"
                >
                  <NewChatRefreshIcon className="h-[17px] w-[17px]" />
                </button>
              )}

              <div ref={mobileThemeRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMobileThemeOpen((prev) => !prev)}
                  aria-expanded={mobileThemeOpen}
                  aria-haspopup="listbox"
                  aria-label="انتخاب تم و ساعت"
                  title={`تم: ${BACKDROP_ASSETS[activePeriod].shortLabel}`}
                  className="toy-btn-icon grid h-10 w-10 shrink-0 place-items-center rounded-2xl"
                >
                  <ThemeModeIcon
                    mode={activePeriod}
                    className="h-[18px] w-[18px]"
                  />
                </button>

                {mobileThemeOpen && (
                  <div
                    role="listbox"
                    aria-label="انتخاب تم صبح، ظهر، بعدازظهر یا شب"
                    className="bubble-in absolute end-0 top-full z-50 mt-2 w-[236px] rounded-[24px] border-2 p-2.5 shadow-xl backdrop-blur-md"
                    style={{
                      backgroundColor: "var(--g-surface-strong)",
                      borderColor: "var(--g-toy-border)",
                      boxShadow: "0 6px 0 var(--g-toy-lip), var(--g-shadow)",
                    }}
                  >
                    <div className="mb-2 grid grid-cols-2 gap-1.5">
                      {(["morning", "noon", "afternoon", "night"] as const).map(
                        (period) => {
                          const asset = BACKDROP_ASSETS[period];
                          const isSelected = mode === period;
                          const isCurrent = activePeriod === period;
                          return (
                            <button
                              key={period}
                              type="button"
                              role="option"
                              aria-selected={isSelected || (mode === "auto" && isCurrent)}
                              onClick={() => {
                                setMode(period);
                                setMobileThemeOpen(false);
                              }}
                              className="tactile-btn relative flex h-[74px] flex-col justify-end overflow-hidden rounded-2xl border-2 bg-cover bg-center p-2 text-start"
                              style={{
                                backgroundImage: `url(${asset.mobile})`,
                                borderColor: isCurrent
                                  ? "var(--g-cta-bg)"
                                  : "rgba(255,255,255,0.45)",
                                boxShadow: isCurrent
                                  ? "0 0 0 2px var(--g-cta-lip)"
                                  : "none",
                              }}
                            >
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-x-0 bottom-0 h-10"
                                style={{
                                  background:
                                    "linear-gradient(to top, rgba(10, 18, 32, 0.72), transparent)",
                                }}
                              />
                              <span className="relative z-10 flex items-center justify-between gap-1 text-[11px] font-extrabold text-white drop-shadow">
                                <span>{asset.shortLabel}</span>
                                {isCurrent && <span>✓</span>}
                              </span>
                            </button>
                          );
                        },
                      )}
                    </div>

                    <button
                      type="button"
                      role="option"
                      aria-selected={mode === "auto"}
                      onClick={() => {
                        setMode("auto");
                        setMobileThemeOpen(false);
                      }}
                      className="tactile-btn flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-bold"
                      style={{
                        backgroundColor:
                          mode === "auto"
                            ? "var(--g-accent-soft)"
                            : "var(--g-surface-muted)",
                        color:
                          mode === "auto"
                            ? "var(--g-accent-ink)"
                            : "var(--g-text-secondary)",
                      }}
                    >
                      <span className="flex items-center gap-1.5">
                        <ThemeModeIcon
                          mode={
                            THEME_MODE_OPTIONS.find((o) => o.id === "auto")?.id ??
                            "auto"
                          }
                          className="h-4 w-4"
                        />
                        <span>خودکار (بر اساس ساعت)</span>
                      </span>
                      {mode === "auto" && <span>✓</span>}
                    </button>
                    <button
                      type="button"
                      aria-pressed={!effects}
                      disabled={reducedMotion}
                      onClick={onToggleEffects}
                      className="tactile-btn mt-1 flex min-h-10 w-full items-center justify-between gap-2 rounded-2xl px-2.5 text-xs font-bold disabled:opacity-60"
                    >
                      کاهش افکت‌ها
                      <span aria-hidden="true">{effects ? "خاموش" : "روشن"}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Mobile Middle Scrollable Content (FLOATS DIRECTLY on dot-grid playground — NO outer white box!) */}
          {showSuggestions ? (
            <div
              ref={mobileScrollRef}
              {...scrollEvents}
              className={`chat-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-1 ${
                isKeyboardDocked ? "pb-2" : "justify-center pb-2"
              }`}
            >
              {/* Playful Centered Hero Gorilla Stage */}
              {isMobileHero && (
                <div className="relative flex flex-col items-center pt-1">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-4 h-44 w-44 rounded-full opacity-35 blur-3xl transition-colors duration-500"
                    style={{ backgroundColor: outfitAccent }}
                  />
                  <div
                    ref={mobileGorillaSlotRef}
                    aria-hidden="true"
                    className="gorilla-hero-size relative z-10"
                  />

                  {/* Toy Speech Greeting Bubble */}
                  {activeRole.greeting && (
                    <div className="toy-bubble-assistant bubble-in relative mt-2 max-w-[92%] rounded-[24px] px-4 py-3 text-center text-[13px] font-semibold leading-6">
                      <span
                        aria-hidden="true"
                        className="absolute -top-2 start-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-s-2 border-t-2 rtl:translate-x-1/2"
                        style={{
                          backgroundColor: "var(--g-assistant-bubble)",
                          borderColor: "var(--g-toy-border)",
                        }}
                      />
                      <span className="relative z-10 line-clamp-2">
                        {activeRole.greeting}
                      </span>
                    </div>
                  )}

                  {/* Tactile 4-Sticker Reaction Bar */}
                  <div className="toy-composer mt-3 flex items-center gap-1.5 rounded-2xl p-1.5">
                    <TelegramReactionButton
                      disabled={busy}
                      active={playingAnim === "waving"}
                      onClick={() => playTestAnimation("waving")}
                      title="سلام"
                      ariaLabel="اجرای انیمیشن سلام"
                      className="h-11 w-11 rounded-xl"
                    >
                      <WaveHandIcon
                        active={playingAnim === "waving"}
                        className="h-5 w-5"
                      />
                    </TelegramReactionButton>
                    <TelegramReactionButton
                      disabled={busy}
                      active={playingAnim === "eating_banana"}
                      onClick={() => playTestAnimation("eating_banana")}
                      title="موز خوردن"
                      ariaLabel="اجرای انیمیشن موز خوردن"
                      className="h-11 w-11 rounded-xl"
                    >
                      <BananaIcon className="h-5 w-5" />
                    </TelegramReactionButton>
                    <TelegramReactionButton
                      disabled={busy}
                      active={playingAnim === "dance"}
                      onClick={() => playTestAnimation("dance")}
                      title="رقص"
                      ariaLabel="اجرای انیمیشن رقص"
                      className="h-11 w-11 rounded-xl"
                    >
                      <DanceSparkIcon
                        active={playingAnim === "dance"}
                        className="h-5 w-5"
                      />
                    </TelegramReactionButton>
                    <TelegramReactionButton
                      disabled={busy}
                      active={playingAnim === "kiss_heart"}
                      onClick={() => playTestAnimation("kiss_heart")}
                      title="بوس و قلب"
                      ariaLabel="اجرای انیمیشن بوس و قلب"
                      accentBorder
                      className="h-11 w-11 rounded-xl"
                    >
                      <HeartKissIcon className="h-5 w-5" />
                    </TelegramReactionButton>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <section
              aria-label="پیام‌های گفتگو"
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <div
                ref={mobileScrollRef}
                {...scrollEvents}
                tabIndex={0}
                className={`chat-scroll min-h-0 flex-1 space-y-3.5 overflow-y-auto px-1 pt-2 ${
                  isKeyboardDocked ? "pb-2.5" : "pb-3"
                }`}
              >
                {messages.map((message) => {
                  const isUser = message.role === "user";
                  const isStreaming =
                    busy &&
                    message.id === lastMessage?.id &&
                    message.role === "assistant";
                  return (
                    <div
                      key={message.id}
                      className={`bubble-in flex flex-col ${
                        isUser ? "items-end" : "items-start"
                      }`}
                    >
                      {!isUser && (
                        <span
                          className="font-display mb-1 ms-1 inline-flex items-center gap-1.5 text-[11px]"
                          style={{ color: outfitAccent }}
                        >
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: outfitAccent }}
                          />
                          <span>{activeRole.name}</span>
                        </span>
                      )}

                      <div
                        className={`relative max-w-[88%] rounded-[22px] px-4 py-2.5 text-[13.5px] leading-6 ${
                          isUser
                            ? "toy-bubble-user rounded-be-md font-bold"
                            : "toy-bubble-assistant rounded-bs-md font-medium"
                        }`}
                      >
                        <p
                          className={`relative z-10 whitespace-pre-wrap break-words ${
                            isStreaming ? "typing-caret" : ""
                          }`}
                        >
                          {message.content}
                        </p>

                        {/* Cute comic speech bubble tail */}
                        {isUser ? (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -bottom-1.5 end-2.5 h-3 w-3 rotate-45 rounded-br-[2px]"
                            style={{
                              background: "var(--g-user-lip)",
                            }}
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -bottom-1.5 start-3 h-3 w-3 rotate-45 border-b-2 border-e-2"
                            style={{
                              backgroundColor: "var(--g-assistant-bubble)",
                              borderColor: "var(--g-toy-border)",
                            }}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}

                {busy && lastMessage?.role === "user" && (
                  <div className="bubble-in flex items-center gap-2 ps-1 text-xs font-bold">
                    <span
                      className="toy-bubble-assistant inline-flex items-center gap-2 rounded-2xl px-3.5 py-2"
                      style={{ color: "var(--g-text-secondary)" }}
                    >
                      <span className="spinner h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent" />
                      <span>دارم فکر می‌کنم...</span>
                    </span>
                  </div>
                )}

                {chatError && (
                  <div className="bubble-in flex flex-col items-start">
                    <span
                      className="font-display mb-1 ms-1 inline-flex items-center gap-1.5 text-[11px]"
                      style={{ color: "var(--g-warn-bubble-border)" }}
                    >
                      <span>{activeRole.name}</span>
                    </span>
                    <div
                      role="alert"
                      className="toy-bubble-warn relative max-w-[92%] rounded-[22px] rounded-bs-md px-4 py-3 text-[13px] leading-6"
                    >
                      <p className="font-bold">{chatError.message}</p>
                      <button
                        type="button"
                        onClick={() => handleSend(chatError.retryPrompt)}
                        className="toy-cta-bold mt-2.5 inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl px-4 py-1.5 text-xs font-extrabold"
                      >
                        <span>دوباره بزن</span>
                      </button>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-1.5 start-3 h-3 w-3 rotate-45 border-b-2 border-e-2"
                        style={{
                          backgroundColor: "var(--g-warn-bubble-bg)",
                          borderColor: "var(--g-warn-bubble-border)",
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Mobile Bottom Composer Dock (floating toy composer directly on dot-grid canvas) */}
          <div className="relative z-30 shrink-0 pb-1 pt-1">
            {cancelNotice && !chatError && (
              <p role="status" className="mb-1 px-2 text-xs font-semibold text-[var(--g-text-secondary)]">
                {cancelNotice}
              </p>
            )}
            <div className="flex items-end gap-2">
            {isKeyboardDocked && (
              <div ref={mobileKeyboardPerchRef} aria-hidden="true" className="gorilla-keyboard-perch shrink-0" />
            )}
            {showMobileSuggestions && (
              <div
                ref={mobileSuggestionsRef}
                aria-label="پیشنهادهای پیام"
                className="mb-2 flex min-w-0 flex-1 flex-col items-stretch gap-1.5"
              >
                {profession.suggestions.slice(0, 3).map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      mobileComposerRef.current?.querySelector("input")?.blur();
                      void handleSend(suggestion);
                    }}
                    title={suggestion}
                    className="toy-suggestion-chip flex min-h-[36px] items-center justify-center gap-1 rounded-2xl px-2.5 py-1 text-[11px] font-bold leading-5"
                  >
                    <SuggestionIcon
                      text={suggestion}
                      className="h-4 w-4 shrink-0"
                    />
                    <span>{shortSuggestionLabel(suggestion)}</span>
                  </button>
                ))}
              </div>
            )}

            </div>
            <form
              ref={mobileComposerRef}
              onSubmit={(event) => {
                event.preventDefault();
                void handleSend();
              }}
              className="toy-composer relative z-20 flex items-center gap-2 rounded-[24px] p-1.5"
            >
              <input
                ref={mobileInputRef}
                type="text"
                enterKeyHint="send"
                value={input}
                onCompositionStart={() => {
                  isComposingRef.current = true;
                }}
                onCompositionEnd={(event) => {
                  isComposingRef.current = false;
                  changeInput(event.currentTarget.value);
                }}
                onChange={(event) => changeInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") {
                    suppressPostSendUntilRef.current = 0;
                  }
                  if (
                    event.key.length === 1 ||
                    event.key === "Backspace" ||
                    event.key === "Delete"
                  ) {
                    typing.markTyping();
                  }
                }}
                placeholder={`به ${activeRole.name} یه چیزی بگو...`}
                maxLength={3000}
                aria-label="متن پیام"
                className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 py-2 text-[16px] font-medium leading-5 outline-none placeholder:text-[13px] placeholder:opacity-65"
                style={{ color: "var(--g-text)" }}
              />
              <ComposerPixels burst={effects ? deleteBurst : 0} />
              {busy ? (
                <button
                  key="stop"
                  type="button"
                  onClick={handleCancel}
                  className="toy-btn-icon min-h-[44px] shrink-0 rounded-2xl px-4 py-2 text-xs font-extrabold"
                  style={{
                    backgroundColor: "var(--g-warn-bubble-bg)",
                    borderColor: "var(--g-warn-bubble-border)",
                    color: "var(--g-warn-bubble-text)",
                  }}
                >
                  توقف
                </button>
              ) : (
                <button
                  key="send"
                  type="submit"
                  disabled={!input.trim()}
                  onMouseDown={(event) => event.preventDefault()}
                  className="toy-cta-bold group flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold disabled:opacity-60"
                >
                  <SendPaperPlaneIcon className="h-4 w-4" />
                  <span>ارسال</span>
                </button>
              )}
            </form>
          </div>

          {/* Single animated Gorilla layer. Glides smoothly via GPU transform between the hero
              slot / top mini slot (keyboard closed) and perched right above the keyboard/composer. */}
          <div
            ref={mobileGorillaRef}
            aria-label="نمایش زنده شخصیت گوریل"
            className={`pointer-events-none absolute left-0 top-0 origin-bottom will-change-transform motion-safe:transition-[opacity] motion-safe:duration-200 ${
              isKeyboardDocked || isKeyboardReturning
                ? isKeyboardDocked
                  ? "gorilla-dock-size z-40"
                  : isMobileHero
                    ? "gorilla-hero-size z-40"
                    : "gorilla-mobile-home z-40"
                : isMobileHero
                  ? "gorilla-hero-size z-20"
                  : "gorilla-mobile-home z-30"
            } ${mobileGorillaPos ? "opacity-100" : "opacity-0"}`}
            style={{
              transformOrigin: "50% 100%",
              transform: mobileGorillaPos
                ? `translate3d(${mobileGorillaPos.x}px, ${mobileGorillaPos.y}px, 0)`
                : "translate3d(0, 0, 0)",
              transition:
                mobileGorillaPos && isKeyboardDocked
                  ? "transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease-out"
                  : "opacity 200ms ease-out",
            }}
          >
            <div className="relative h-full w-full">
              <GorillaStage
                ref={mobileStageRef}
                role={activeRole}
                showIsland={isMobileHero && !isKeyboardReturning}
                keyboardPerch={isKeyboardDocked}
                watchingTyping={isKeyboardDocked && typing.isTyping && !busy}
                onCelebrate={handleGorillaCelebrate}
                onInteractionTap={tapGorilla}
                celebrationEffects={effects}
                allowDrag={false}
                preserveVerticalScroll
                thoughtBubble={isKeyboardDocked ? null : idleLife.thought}
                zoom={isMobileHero ? 1 : isKeyboardDocked ? 1.16 : 0.98}
                className={`h-full w-full bg-transparent drop-shadow-[0_10px_16px_rgba(15,35,50,0.22)] ${mobileGorillaPos ? "pointer-events-auto" : ""}`}
              />
              <StagePixels offline={offline && effects} scrollId={effects ? scrollId : null} />
              {showHeartsOverlay && <FloatingHeartsOverlay />}

              {/* Tiny floating emoji reaction sticker strictly when a clear mood matches */}
              {isKeyboardDocked && localTypingMood && effects && !longDraft && (
                <span
                  aria-hidden="true"
                  className="thought-pop absolute -top-1 start-1 grid h-7 w-7 place-items-center rounded-full border-2 text-sm shadow-sm"
                  style={{
                    backgroundColor: "var(--g-surface)",
                    borderColor: outfitAccent,
                  }}
                >
                  {localTypingMood.emoji}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ================================================================
            TABLET & LAPTOP LAYOUT (md+):
            RIGHT Column: Frameless Floating Comic Chat directly on dot-grid!
            LEFT Column: Open Hero Gorilla standing on a soft oval island!
           ================================================================ */}
        <div className="gorilla-chat-desktop hidden md:grid md:h-[calc(100dvh-6.2rem)] md:grid-cols-[minmax(0,1fr)_330px] md:items-stretch md:gap-8 lg:grid-cols-[minmax(0,1fr)_370px] xl:gap-10">
          {/* ---------------- Frameless Chat Flow (RIGHT in RTL) ---------------- */}
          <section
            aria-label="چت با دستیار"
            className="flex min-h-0 flex-col overflow-hidden"
          >
            {/* Minimal Floating Character Bar */}
            <header className="flex items-center justify-between gap-3 px-2 py-2.5">
              <button
                type="button"
                onClick={onOpenDiscovery}
                title="تغییر گوریل"
                className="tactile-btn group flex min-w-0 items-center gap-3 rounded-2xl px-2 py-1 text-start"
              >
                <span
                  className="toy-btn-icon grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-2xl"
                  style={{
                    backgroundColor: `${outfitAccent}26`,
                    borderColor: outfitAccent,
                  }}
                >
                  <RolePortrait
                    role={activeRole}
                    size={88}
                    className="h-full w-full"
                  />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h1 className="font-display truncate text-xl leading-tight">
                      {activeRole.name}
                    </h1>
                    <span
                      aria-hidden="true"
                      className="text-xs opacity-65 transition-transform group-hover:translate-y-0.5"
                      style={{ color: "var(--g-text-muted)" }}
                    >
                      ▾
                    </span>
                  </div>
                  <p
                    className="truncate text-xs font-semibold"
                    style={{ color: outfitAccent }}
                  >
                    {profession.label}
                    {activeRole.tagline ? ` · ${activeRole.tagline}` : ""}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={resetChat}
                className="toy-btn-icon inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl px-3.5 text-xs font-extrabold"
              >
                <NewChatRefreshIcon className="h-3.5 w-3.5" />
                <span>چت تازه</span>
              </button>
            </header>

            {/* Messages Scroll Area (floating directly on dot-grid playground) */}
            <div
              ref={desktopScrollRef}
              {...scrollEvents}
              tabIndex={0}
              className="chat-scroll flex-1 space-y-4 overflow-y-auto px-3 py-3"
            >
              {messages.map((message) => {
                const isUser = message.role === "user";
                const isStreaming =
                  busy &&
                  message.id === lastMessage?.id &&
                  message.role === "assistant";

                return (
                  <div
                    key={message.id}
                    className={`bubble-in flex flex-col ${
                      isUser ? "items-end" : "items-start"
                    }`}
                  >
                    {!isUser && (
                      <span
                        className="font-display mb-1 ms-12 inline-flex items-center gap-1.5 text-[11px]"
                        style={{ color: outfitAccent }}
                      >
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: outfitAccent }}
                        />
                        <span>{activeRole.name}</span>
                      </span>
                    )}

                    <div
                      className={`flex max-w-[82%] items-end gap-2.5 ${
                        isUser ? "flex-row-reverse" : "flex-row"
                      }`}
                    >
                      {!isUser && (
                        <span
                          className="toy-btn-icon grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl"
                          style={{
                            backgroundColor: `${outfitAccent}24`,
                            borderColor: outfitAccent,
                          }}
                          aria-hidden="true"
                        >
                          <RolePortrait
                            role={activeRole}
                            size={72}
                            alt=""
                            className="h-full w-full"
                          />
                        </span>
                      )}

                      <div
                        className={`relative rounded-[24px] px-4.5 py-3 text-[14px] leading-7 ${
                          isUser
                            ? "toy-bubble-user rounded-be-md font-bold"
                            : "toy-bubble-assistant rounded-bs-md font-medium"
                        }`}
                      >
                        <p
                          className={`relative z-10 whitespace-pre-wrap break-words ${
                            isStreaming ? "typing-caret" : ""
                          }`}
                        >
                          {message.content}
                        </p>

                        {isUser ? (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -bottom-1.5 end-3 h-3 w-3 rotate-45 rounded-br-[2px]"
                            style={{ background: "var(--g-user-lip)" }}
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -bottom-1.5 start-3 h-3 w-3 rotate-45 border-b-2 border-e-2"
                            style={{
                              backgroundColor: "var(--g-assistant-bubble)",
                              borderColor: "var(--g-toy-border)",
                            }}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {busy && lastMessage?.role === "user" && (
                <div className="bubble-in flex items-center gap-2.5 ps-1">
                  <span
                    className="toy-btn-icon anim-float grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm"
                    style={{
                      borderColor: outfitAccent,
                      backgroundColor: "var(--g-accent-soft)",
                    }}
                    aria-hidden="true"
                  >
                    {charState === "affectionate" ? "😘" : "🍌"}
                  </span>
                  <div
                    className="toy-bubble-assistant flex items-center gap-2.5 rounded-2xl rounded-bs-sm px-4 py-2.5 text-xs font-bold"
                    style={{ color: "var(--g-text-secondary)" }}
                  >
                    <span
                      className="spinner h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent"
                      aria-hidden="true"
                    />
                    <span>دارم فکر می‌کنم...</span>
                  </div>
                </div>
              )}

              {chatError && (
                <div className="bubble-in flex flex-col items-start">
                  <span
                    className="font-display mb-1 ms-12 text-[11px]"
                    style={{ color: "var(--g-warn-bubble-border)" }}
                  >
                    {activeRole.name}
                  </span>
                  <div className="flex max-w-[82%] items-end gap-2.5">
                    <span
                      aria-hidden="true"
                      className="toy-btn-icon grid h-9 w-9 shrink-0 place-items-center rounded-xl text-lg"
                      style={{
                        backgroundColor: "var(--g-warn-bubble-bg)",
                        borderColor: "var(--g-warn-bubble-border)",
                      }}
                    >
                      😅
                    </span>
                    <div
                      role="alert"
                      className="toy-bubble-warn relative rounded-[24px] rounded-bs-md px-5 py-3.5"
                    >
                      <p className="text-sm font-bold leading-7">
                        {chatError.message}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSend(chatError.retryPrompt)}
                          className="toy-cta-bold rounded-2xl px-4 py-2 text-xs font-extrabold"
                        >
                          دوباره بزن
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInput(chatError.retryPrompt);
                            setChatError(null);
                            inputRef.current?.focus();
                          }}
                          className="tactile-btn rounded-2xl px-3 py-2 text-xs font-bold opacity-80 hover:opacity-100"
                        >
                          برگردوندن متن
                        </button>
                      </div>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-1.5 start-3 h-3 w-3 rotate-45 border-b-2 border-e-2"
                        style={{
                          backgroundColor: "var(--g-warn-bubble-bg)",
                          borderColor: "var(--g-warn-bubble-border)",
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {cancelNotice && !chatError && (
                <div
                  role="status"
                  className="toy-bubble-assistant bubble-in inline-flex items-center gap-3 rounded-2xl px-4 py-2 text-xs font-bold"
                  style={{ color: "var(--g-text-secondary)" }}
                >
                  <span>{cancelNotice}</span>
                  <button
                    type="button"
                    onClick={() => setCancelNotice(null)}
                    className="underline"
                  >
                    بستن
                  </button>
                </div>
              )}
            </div>

            {/* Chunky Toy Input Composer + Minimal Focus Suggestion Strip */}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void handleSend();
              }}
              className="shrink-0 px-2 pb-3 pt-2"
            >
              {desktopInputFocused && !busy && input.trim().length === 0 && (
                <div
                  aria-label="پیشنهادهای پیام"
                  className="thought-pop mb-2 flex flex-wrap items-center gap-1.5 pb-1"
                >
                  {profession.suggestions.slice(0, 3).map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setDesktopInputFocused(false);
                        void handleSend(suggestion);
                      }}
                      className="toy-btn-icon inline-flex min-h-[34px] items-center gap-1.5 rounded-2xl px-3 py-1 text-[11px] font-bold"
                    >
                      <SuggestionIcon text={suggestion} className="h-[18px] w-[18px] shrink-0" />
                      <span>{suggestion}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="toy-composer relative flex items-end gap-2 rounded-[26px] p-1.5">
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(event) => changeInput(event.target.value)}
                  onFocus={() => setDesktopInputFocused(true)}
                  onBlur={() => setDesktopInputFocused(false)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={`به ${activeRole.name} یه چیزی بگو...`}
                  maxLength={3000}
                  aria-label="متن پیام"
                  className="max-h-32 min-h-[44px] min-w-0 flex-1 resize-none bg-transparent px-3.5 py-2.5 text-sm font-medium leading-6 outline-none placeholder:opacity-65"
                  style={{ color: "var(--g-text)" }}
                />
                <ComposerPixels burst={effects ? deleteBurst : 0} />

                {busy ? (
                  <button
                    key="stop"
                    type="button"
                    onClick={handleCancel}
                    className="toy-btn-icon flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl px-4 text-xs font-extrabold"
                    style={{
                      backgroundColor: "var(--g-warn-bubble-bg)",
                      borderColor: "var(--g-warn-bubble-border)",
                      color: "var(--g-warn-bubble-text)",
                    }}
                  >
                    توقف
                  </button>
                ) : (
                  <button
                    key="send"
                    type="submit"
                    disabled={!input.trim()}
                    className="toy-cta-bold group flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl px-5 text-xs font-extrabold disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <SendPaperPlaneIcon className="h-4 w-4" />
                    <span>ارسال</span>
                  </button>
                )}
              </div>
            </form>
          </section>

          {/* ---------------- Open Hero Gorilla Stage (LEFT in RTL — directly on dot-grid canvas!) ---------------- */}
          <aside className="flex min-h-0 flex-col items-center justify-center px-2 py-2">
            {/* Quiet live speech/status caption floating above the gorilla */}
            <div
              className="bubble-in mb-1 inline-flex max-w-full items-center gap-2 rounded-2xl px-3.5 py-1.5 text-xs font-bold"
              style={{
                backgroundColor: "var(--g-surface)",
                color:
                  charState === "error"
                    ? "var(--g-danger-text)"
                    : "var(--g-text-secondary)",
                boxShadow: "var(--g-card-lip)",
              }}
            >
              <span aria-hidden="true">{STATE_ICON[charState]}</span>
              <span className="truncate">{activeStatusText}</span>
              {(busy || playingAnim !== "idle") && <LiveWaveform active />}
            </div>

            {/* Free-standing Pixel Gorilla on its soft oval island pedestal */}
            <div className="gorilla-desktop-stage relative flex w-full max-w-[300px] items-center justify-center lg:max-w-[330px]">
              <GorillaStage
                ref={stageRef}
                role={activeRole}
                showIsland
                trackCursor
                thoughtBubble={idleLife.thought}
                onCelebrate={handleGorillaCelebrate}
                onInteractionTap={tapGorilla}
                celebrationEffects={effects}
                className="relative mx-auto w-full bg-transparent drop-shadow-[0_10px_18px_rgba(15,35,50,0.14)]"
              />
              <StagePixels offline={offline && effects} scrollId={effects ? scrollId : null} />
              {showHeartsOverlay && <FloatingHeartsOverlay />}
            </div>

            {/* Compact Sticker Reaction Bar right beneath the island */}
            <div
              className="mt-5 flex items-center gap-2 rounded-2xl border p-1.5"
              style={{
                backgroundColor: "var(--g-surface)",
                borderColor: "var(--g-border)",
                boxShadow: "var(--g-card-lip)",
              }}
            >
              <TelegramReactionButton
                disabled={busy}
                active={playingAnim === "waving"}
                onClick={() => playTestAnimation("waving")}
                title="سلام"
                ariaLabel="اجرای انیمیشن سلام"
                className="h-10 w-10"
              >
                <WaveHandIcon
                  active={playingAnim === "waving"}
                  className="h-5 w-5"
                />
              </TelegramReactionButton>

              <TelegramReactionButton
                disabled={busy}
                active={playingAnim === "eating_banana"}
                onClick={() => playTestAnimation("eating_banana")}
                title="موز خوردن"
                ariaLabel="اجرای انیمیشن موز خوردن"
                className="h-10 w-10"
              >
                <BananaIcon className="h-5 w-5" />
              </TelegramReactionButton>

              <TelegramReactionButton
                disabled={busy}
                active={playingAnim === "dance"}
                onClick={() => playTestAnimation("dance")}
                title="رقص"
                ariaLabel="اجرای انیمیشن رقص"
                className="h-10 w-10"
              >
                <DanceSparkIcon
                  active={playingAnim === "dance"}
                  className="h-5 w-5"
                />
              </TelegramReactionButton>

              <TelegramReactionButton
                disabled={busy}
                active={playingAnim === "kiss_heart"}
                onClick={() => playTestAnimation("kiss_heart")}
                title="بوس و قلب"
                ariaLabel="اجرای انیمیشن بوس و قلب"
                accentBorder
                className="h-10 w-10"
              >
                <HeartKissIcon className="h-5 w-5" />
              </TelegramReactionButton>
            </div>

            {/* Minimal Character Identity & Two Quiet Actions */}
            <button
              type="button"
              onClick={() => setProfileCardOpen(true)}
              title="مشاهده کارت کلکسیونی"
              className="tactile-btn mt-4 rounded-2xl px-3 py-1 text-center hover:bg-[var(--g-surface-muted)]"
            >
              <h2 className="font-display text-2xl leading-tight">
                {activeRole.name}
              </h2>
              <p
                className="mt-0.5 text-xs font-semibold"
                style={{ color: "var(--g-text-muted)" }}
              >
                {profession.label} · {OUTFIT_META[activeRole.character.outfit]?.label}
              </p>
            </button>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setProfileCardOpen(true)}
                className="tactile-btn rounded-2xl border px-3.5 py-2 text-xs font-bold"
                style={{
                  backgroundColor: "var(--g-surface)",
                  borderColor: "var(--g-border)",
                  color: "var(--g-text-secondary)",
                  boxShadow: "var(--g-card-lip)",
                }}
              >
                کارت شخصیت
              </button>
              <OceanLink
                href={`/admin?role=${encodeURIComponent(activeRole.id)}`}
                className="tactile-btn inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold"
                style={{
                  backgroundColor: "var(--g-accent-soft)",
                  color: "var(--g-accent-ink)",
                }}
              >
                <CustomizeToolsIcon className="h-3.5 w-3.5" />
                <span>لباس و حرکت</span>
              </OceanLink>
            </div>
          </aside>
        </div>
        </div>
      </main>

      <CollectibleCardModal
        open={profileCardOpen}
        role={activeRole}
        onClose={() => setProfileCardOpen(false)}
      />

      {/* Mobile Bottom Navigation Dock — sits cleanly in flex flow below composer (never overlaps input) */}
      <nav
        aria-label="ناوبری موبایل"
        className={`gorilla-chat-nav glass-panel mobile-no-blur pb-safe z-40 shrink-0 border-t px-2 pt-1.5 md:hidden ${
          keyboard.isKeyboardOpen ? "hidden" : ""
        }`}
        style={{
          backgroundColor: "var(--g-header-bg)",
          borderColor: "var(--g-border)",
        }}
      >
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1 text-[10px] font-bold min-[390px]:text-[11px]">
          <button
            type="button"
            onClick={() => {
              markScrollIntent();
              mobileScrollRef.current?.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" });
            }}
            className="tg-btn group flex min-h-[44px] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl px-1 py-1"
            style={{
              backgroundColor: "var(--g-accent-soft)",
              color: "var(--g-accent-ink)",
            }}
          >
            <ChatTabIcon active className="h-4 w-4" />
            <span>چت</span>
          </button>

          <OceanLink
            href="/room"
            className="tactile-btn group flex min-h-[44px] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl px-1 py-1"
            style={{ color: "var(--g-text-secondary)" }}
          >
            <AgentRoomIcon className="h-4 w-4" />
            <span>دورهمی</span>
          </OceanLink>

          <button
            type="button"
            onClick={onOpenDiscovery}
            className="tactile-btn group flex min-h-[44px] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl px-1 py-1"
            style={{ color: "var(--g-text-secondary)" }}
          >
            <ExploreCompassIcon className="h-4 w-4" />
            <span>دستیارها</span>
          </button>

          <OceanLink
            href={`/admin?role=${encodeURIComponent(activeRole.id)}`}
            className="tactile-btn group flex min-h-[44px] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl px-1 py-1"
            style={{ color: "var(--g-text-secondary)" }}
          >
            <CustomizeToolsIcon className="h-4 w-4" />
            <span>کمد من</span>
          </OceanLink>
        </div>
      </nav>
    </>
  );
}

export function ChatWorkspace({
  requestedRoleId,
}: {
  requestedRoleId?: string;
}) {
  const { triggerLeaf } = useOceanWave();
  const { roles, activeRole, setActiveRole } = useRoles();
  const [discoveryOpen, setDiscoveryOpen] = useState(false);
  const [reduceEffects, setReduceEffects] = useState(false);
  const toggleEffects = () => setReduceEffects((value) => !value);
  const keyboard = useMobileKeyboard();

  const effectiveRole = useMemo(() => {
    if (requestedRoleId) {
      const matched = roles.find((role) => role.id === requestedRoleId);
      if (matched) return matched;
    }
    return activeRole;
  }, [requestedRoleId, roles, activeRole]);

  const handleSelectRole = useCallback(
    (id: string) => {
      if (id === effectiveRole.id) return;
      triggerLeaf(() => {
        setActiveRole(id);
        if (typeof window !== "undefined" && window.location.search.includes("role=")) {
          window.history.replaceState(null, "", `/?role=${encodeURIComponent(id)}`);
        }
      });
    },
    [effectiveRole.id, setActiveRole, triggerLeaf],
  );

  return (
    <div
      className="gorilla-chat-shell relative z-10 flex h-dvh flex-col overflow-hidden max-md:fixed max-md:inset-x-0 max-md:top-[var(--mobile-vv-top,0px)] max-md:h-[var(--mobile-vvh,100dvh)] md:block md:h-auto md:min-h-dvh md:overflow-visible"
      style={
        keyboard.isKeyboardOpen && keyboard.viewportHeight > 0
          ? ({
              "--mobile-vvh": `${keyboard.viewportHeight}px`,
              "--mobile-vv-top": `${keyboard.offsetTop}px`,
            } as React.CSSProperties)
          : undefined
      }
    >
      <AppHeader
        className="gorilla-chat-desktop-header hidden md:block"
        action={
          <div className="flex items-center gap-2">
          <button type="button" aria-pressed={reduceEffects} onClick={toggleEffects}
            className="toy-btn-icon min-h-9 rounded-2xl px-3 text-xs font-bold">
            کاهش افکت‌ها
          </button>
          <OceanLink
            href={`/admin?role=${encodeURIComponent(effectiveRole.id)}`}
            className="tactile-cta shrink-0 whitespace-nowrap rounded-2xl px-4 py-2 text-xs font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1FD1B6]"
          >
            لباس و حرکت
          </OceanLink>
          </div>
        }
      />

      <ChatSession
        key={effectiveRole.id}
        activeRole={effectiveRole}
        roles={roles}
        onSelectRole={handleSelectRole}
        onOpenDiscovery={() => setDiscoveryOpen(true)}
        keyboard={keyboard}
        reduceEffects={reduceEffects}
        onToggleEffects={toggleEffects}
      />

      <AgentDiscoveryModal
        open={discoveryOpen}
        roles={roles}
        activeRoleId={effectiveRole.id}
        onSelect={handleSelectRole}
        onClose={() => setDiscoveryOpen(false)}
      />
    </div>
  );
}
