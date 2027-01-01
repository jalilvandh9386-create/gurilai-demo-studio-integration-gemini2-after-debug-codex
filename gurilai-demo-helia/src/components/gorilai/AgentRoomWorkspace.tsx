"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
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
import { OUTFIT_META } from "@/lib/gorilai/character/outfits";
import {
  animationHoldMs,
  EMOTION_EMOJI,
  EMOTION_LABEL,
  isAffectionateMessage,
  isSexualProfanity,
  normalizeCharacterMeta,
} from "@/lib/gorilai/chat/emotion";
import { derivePersonalityIntensity } from "@/lib/gorilai/chat/personality";
import { playDanceCelebrationSound } from "@/lib/gorilai/audio/soundEngine";
import { useThemeMode } from "@/lib/gorilai/environment/themeStore";
import { AppHeader } from "./AppHeader";
import { GorillaStage, type GorillaHandle } from "./GorillaStage";
import { CollectibleCardModal } from "./CollectibleCardModal";
import { RolePortrait } from "./RolePortrait";
import { OceanLink } from "./PixelLeafTransition";
import {
  FloatingHeartsOverlay,
  HeartKissIcon,
  LiveWaveform,
  SendPaperPlaneIcon,
  SuggestionIcon,
  TelegramReactionButton,
  ThemeModeIcon,
} from "./AnimatedIcons";

const ROOM_STORAGE_KEY = "gorilai.roomAgents.v1";

type RoomAgentState =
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

const ROOM_STATE_ICON: Record<RoomAgentState, string> = {
  idle: "✨",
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
  error: "😅",
};

interface AgentStatusRuntime {
  state: RoomAgentState;
  anim: AnimationId;
  customLabel: string | null;
}

interface RoomMessage {
  id: string;
  sender: "user" | "assistant";
  content: string;
  roleId?: string;
  roleName?: string;
  professionIcon?: string;
  professionLabel?: string;
  outfitSwatch?: string;
  emotionEmoji?: string;
  status?: "streaming" | "done" | "error";
  errorCode?: ChatErrorCode;
  promptForRetry?: string;
}

const ROOM_STARTERS: Array<{ label: string; prompt: string }> = [
  { label: "ایده باحال", prompt: "هر کدوم یه ایده باحال بدین!" },
  { label: "نظم کارها", prompt: "چجوری کارهام رو منظم‌تر کنم؟" },
  { label: "یه شوخی", prompt: "یه شوخی بامزه تعریف کنین 😂" },
];

const ROOM_SIGNATURE_PALETTE = [
  "#0EA5A4", // Playful Teal
  "#FF7A59", // Warm Coral
  "#8B5CF6", // Vivid Violet
  "#F59E0B", // Sunny Amber
  "#3B82F6", // Bright Sky
  "#EC4899", // Berry Pink
];

let roomMsgSeq = 0;
function nextRoomId(prefix = "rm"): string {
  roomMsgSeq += 1;
  return `${prefix}-${Date.now()}-${roomMsgSeq}`;
}

function getFriendlyRoomError(code?: ChatErrorCode): string {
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

function RefreshIcon({ className = "h-4 w-4" }: { className?: string }) {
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

function BackArrowIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function UsersPlusIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.3}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <line x1="19" y1="8" x2="19" y2="14" />
      <line x1="22" y1="11" x2="16" y2="11" />
    </svg>
  );
}

function MultiAgentPickerModal({
  open,
  roles,
  selectedIds,
  onToggle,
  onSelectDefaultPair,
  onClose,
}: {
  open: boolean;
  roles: RoleConfig[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  onSelectDefaultPair: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter((role) => {
      const meta = getProfessionMeta(role.profession);
      return (
        role.name.toLowerCase().includes(q) ||
        role.tagline.toLowerCase().includes(q) ||
        meta.label.toLowerCase().includes(q)
      );
    });
  }, [roles, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مهمون‌های دورهمی"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-2 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="sheet-in flex max-h-[86dvh] w-full max-w-xl flex-col overflow-hidden rounded-[28px] border-2"
        style={{
          backgroundColor: "var(--g-bg-base)",
          borderColor: "var(--g-toy-border)",
          boxShadow: "0 8px 0 var(--g-toy-lip), 0 24px 48px -12px rgba(0,0,0,0.32)",
          color: "var(--g-text)",
        }}
      >
        {/* Modal Handle + Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl">
              مهمون‌های دورهمی
            </h2>
            <p
              className="text-xs font-semibold"
              style={{ color: "var(--g-text-muted)" }}
            >
              {selectedIds.length} گوریل توی جمع هستن
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="toy-btn-icon grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-sm font-extrabold"
          >
            ✕
          </button>
        </div>

        {/* Search + Quick Reset */}
        <div className="flex shrink-0 items-center gap-2 px-5 pb-3">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="اسم یا تیپ گوریل..."
            aria-label="جستجوی دستیار در اتاق"
            className="toy-composer min-h-[42px] w-full flex-1 rounded-2xl px-3.5 py-2 text-sm font-medium outline-none"
            style={{ color: "var(--g-text)" }}
          />
          <button
            type="button"
            onClick={onSelectDefaultPair}
            className="toy-btn-icon min-h-[42px] shrink-0 whitespace-nowrap rounded-2xl px-3 text-xs font-bold"
          >
            ۲ تای اول
          </button>
        </div>

        {/* Playful 2-Column Game Card Grid */}
        <div className="chat-scroll grid flex-1 grid-cols-2 gap-2.5 overflow-y-auto px-5 pb-4 sm:grid-cols-3">
          {filtered.length === 0 ? (
            <div className="col-span-full py-10 text-center">
              <p className="text-sm font-bold">گوریلی با این اسم پیدا نشد 😅</p>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="toy-cta-bold mt-3 rounded-2xl px-4 py-2 text-xs font-extrabold"
              >
                همه رو نشون بده
              </button>
            </div>
          ) : (
            filtered.map((role) => {
              const meta = getProfessionMeta(role.profession);
              const outfit = OUTFIT_META[role.character.outfit];
              const swatch = outfit?.swatch ?? "#0EA5A4";
              const isSelected = selectedIds.includes(role.id);
              const isOnlyOneLeft = isSelected && selectedIds.length <= 1;

              return (
                <button
                  key={role.id}
                  type="button"
                  disabled={isOnlyOneLeft}
                  onClick={() => onToggle(role.id)}
                  aria-pressed={isSelected}
                  className="tactile-btn relative flex flex-col items-center rounded-[22px] border-2 p-3 text-center transition disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: isSelected
                      ? `color-mix(in srgb, ${swatch} 16%, var(--g-surface))`
                      : "var(--g-surface)",
                    borderColor: isSelected ? swatch : "var(--g-toy-border)",
                    boxShadow: isSelected
                      ? `0 4px 0 ${swatch}`
                      : "0 3px 0 var(--g-toy-lip)",
                  }}
                >
                  {/* Selection check */}
                  <span
                    className="absolute end-2 top-2 grid h-6 w-6 place-items-center rounded-xl text-[11px] font-extrabold"
                    style={{
                      backgroundColor: isSelected
                        ? swatch
                        : "var(--g-surface-muted)",
                      color: isSelected ? "#ffffff" : "var(--g-text-muted)",
                    }}
                  >
                    {isSelected ? "✓" : "+"}
                  </span>

                  {/* Unique per-assistant gorilla avatar */}
                  <div className="relative mb-2 h-[72px] w-[72px] overflow-hidden rounded-2xl border-2 border-black/5 shadow-sm">
                    <RolePortrait
                      role={role}
                      size={144}
                      className="h-full w-full"
                      showRoleBadge
                    />
                  </div>

                  <span className="font-display line-clamp-1 text-sm">
                    {role.name}
                  </span>
                  <span
                    className="mt-0.5 line-clamp-1 text-[11px] font-semibold"
                    style={{ color: "var(--g-text-muted)" }}
                  >
                    {meta.label}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Bottom Footer CTA */}
        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-4 pt-2">
          <OceanLink
            href="/admin"
            className="text-xs font-extrabold hover:underline"
            style={{ color: "var(--g-accent-ink)" }}
          >
            + ساخت گوریل جدید
          </OceanLink>
          <button
            type="button"
            onClick={onClose}
            className="toy-cta-bold min-h-[44px] rounded-2xl px-6 py-2 text-xs font-extrabold"
          >
            بریم دورهمی!
          </button>
        </div>
      </div>
    </div>
  );
}

const EMPTY_ROOM_IDS: string[] = [];
const roomListeners = new Set<() => void>();
let cachedRoomRaw: string | null = null;
let cachedRoomParsed: string[] = EMPTY_ROOM_IDS;

function readStoredRoomIds(): string[] {
  if (typeof window === "undefined") return EMPTY_ROOM_IDS;
  try {
    const raw = window.localStorage.getItem(ROOM_STORAGE_KEY);
    if (raw === cachedRoomRaw) return cachedRoomParsed;
    cachedRoomRaw = raw;
    if (!raw) {
      cachedRoomParsed = EMPTY_ROOM_IDS;
      return cachedRoomParsed;
    }
    const parsed = JSON.parse(raw) as unknown;
    cachedRoomParsed = Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : EMPTY_ROOM_IDS;
    return cachedRoomParsed;
  } catch {
    return EMPTY_ROOM_IDS;
  }
}

function getServerRoomIds(): string[] {
  return EMPTY_ROOM_IDS;
}

function subscribeRoomIds(listener: () => void): () => void {
  roomListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === ROOM_STORAGE_KEY) {
      cachedRoomRaw = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    roomListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function writeStoredRoomIds(ids: string[]) {
  try {
    const raw = JSON.stringify(ids);
    cachedRoomRaw = raw;
    cachedRoomParsed = ids;
    window.localStorage.setItem(ROOM_STORAGE_KEY, raw);
  } catch {
    // ignore storage errors
  }
  for (const listener of roomListeners) {
    listener();
  }
}

export function AgentRoomWorkspace() {
  const { roles } = useRoles();
  const { activePeriod, setMode } = useThemeMode();

  const storedIds = useSyncExternalStore(
    subscribeRoomIds,
    readStoredRoomIds,
    getServerRoomIds,
  );

  const [pickerOpen, setPickerOpen] = useState(false);
  const [cardRole, setCardRole] = useState<RoleConfig | null>(null);
  const [targetRoleId, setTargetRoleId] = useState<"all" | string>("all");

  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [input, setInput] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [agentStatuses, setAgentStatuses] = useState<
    Record<string, AgentStatusRuntime>
  >({});

  const stageRefs = useRef<Record<string, GorillaHandle | null>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);
  const abortMapRef = useRef<Record<string, AbortController>>({});
  const idleTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const eatTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const cycleTheme = useCallback(() => {
    setMode(activePeriod === "night" ? "noon" : "night");
  }, [activePeriod, setMode]);

  useEffect(() => {
    mountedRef.current = true;
    const aborts = abortMapRef.current;
    const idleTimers = idleTimersRef.current;
    const eatTimers = eatTimersRef.current;
    return () => {
      mountedRef.current = false;
      Object.values(aborts).forEach((c) => c.abort());
      Object.values(idleTimers).forEach(clearTimeout);
      Object.values(eatTimers).forEach(clearTimeout);
    };
  }, []);

  const validSelectedIds = useMemo(() => {
    const filtered = storedIds.filter((id) => roles.some((r) => r.id === id));
    if (filtered.length > 0) return filtered;
    return roles.slice(0, Math.min(2, roles.length)).map((r) => r.id);
  }, [storedIds, roles]);

  const selectedRoles = useMemo(
    () =>
      validSelectedIds
        .map((id) => roles.find((r) => r.id === id))
        .filter((r): r is RoleConfig => Boolean(r)),
    [validSelectedIds, roles],
  );

  const effectiveTarget = useMemo(() => {
    if (targetRoleId === "all") return "all";
    return selectedRoles.some((r) => r.id === targetRoleId)
      ? targetRoleId
      : "all";
  }, [targetRoleId, selectedRoles]);

  const targetedRoles = useMemo(() => {
    if (effectiveTarget === "all") return selectedRoles;
    return selectedRoles.filter((r) => r.id === effectiveTarget);
  }, [effectiveTarget, selectedRoles]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, busy]);

  const setAgentVisual = useCallback(
    (
      roleId: string,
      anim: AnimationId,
      state: RoomAgentState,
      customLabel: string | null = null,
      intensity = 1,
    ) => {
      stageRefs.current[roleId]?.play(anim, { force: true, intensity });
      setAgentStatuses((prev) => ({
        ...prev,
        [roleId]: { state, anim, customLabel },
      }));
    },
    [],
  );

  const scheduleAgentIdle = useCallback(
    (roleId: string, ms: number) => {
      if (idleTimersRef.current[roleId]) {
        clearTimeout(idleTimersRef.current[roleId]);
      }
      idleTimersRef.current[roleId] = setTimeout(() => {
        if (!mountedRef.current) return;
        setAgentVisual(roleId, "idle", "idle", null, 1);
      }, ms);
    },
    [setAgentVisual],
  );

  const toggleRoleInRoom = useCallback(
    (id: string) => {
      const current = validSelectedIds;
      if (current.includes(id)) {
        if (current.length <= 1) return;
        writeStoredRoomIds(current.filter((item) => item !== id));
      } else {
        writeStoredRoomIds([...current, id]);
      }
    },
    [validSelectedIds],
  );

  const selectDefaultPair = useCallback(() => {
    writeStoredRoomIds(
      roles.slice(0, Math.min(2, roles.length)).map((r) => r.id),
    );
  }, [roles]);

  const handleGorillaCelebrate = useCallback(
    (roleId: string) => {
      if (idleTimersRef.current[roleId]) clearTimeout(idleTimersRef.current[roleId]);
      setAgentVisual(roleId, "dance", "happy", "رقص! 🍌", 1);
      scheduleAgentIdle(roleId, 3000);
    },
    [scheduleAgentIdle, setAgentVisual],
  );

  const handleQuickKissAll = useCallback(() => {
    if (busy) return;
    selectedRoles.forEach((role) => {
      if (idleTimersRef.current[role.id]) clearTimeout(idleTimersRef.current[role.id]);
      setAgentVisual(role.id, "kiss_heart", "affectionate", "😘", 1);
      scheduleAgentIdle(role.id, animationHoldMs("kiss_heart"));
    });
  }, [busy, scheduleAgentIdle, selectedRoles, setAgentVisual]);

  const handleQuickDanceAll = useCallback(() => {
    if (busy) return;
    playDanceCelebrationSound();
    selectedRoles.forEach((role) => {
      if (idleTimersRef.current[role.id]) clearTimeout(idleTimersRef.current[role.id]);
      setAgentVisual(role.id, "dance", "happy", "🎉", 1);
      scheduleAgentIdle(role.id, 3400);
    });
  }, [busy, scheduleAgentIdle, selectedRoles, setAgentVisual]);

  const handleResetRoom = useCallback(() => {
    Object.values(abortMapRef.current).forEach((c) => c.abort());
    abortMapRef.current = {};
    Object.values(eatTimersRef.current).forEach(clearTimeout);
    eatTimersRef.current = {};
    setBusy(false);
    setMessages([]);
    setInput("");
    setTargetRoleId("all");
    selectedRoles.forEach((role) => {
      setAgentVisual(role.id, "waving", "waving", "👋", 1);
      scheduleAgentIdle(role.id, 1400);
    });
  }, [scheduleAgentIdle, selectedRoles, setAgentVisual]);

  const handleStopAll = useCallback(() => {
    Object.values(abortMapRef.current).forEach((c) => c.abort());
    abortMapRef.current = {};
    Object.values(eatTimersRef.current).forEach(clearTimeout);
    eatTimersRef.current = {};
    setBusy(false);
    selectedRoles.forEach((role) => {
      setAgentVisual(role.id, "idle", "idle", null, 1);
    });
  }, [selectedRoles, setAgentVisual]);

  const querySingleAgent = useCallback(
    async (
      role: RoleConfig,
      promptText: string,
      historySnapshot: ChatTurn[],
      placeholderId: string,
      coAgents: RoleConfig[],
    ) => {
      const prof = getProfessionMeta(role.profession);
      const userSentAffection = isAffectionateMessage(promptText);
      const userSentProfanity = isSexualProfanity(promptText);

      if (idleTimersRef.current[role.id]) clearTimeout(idleTimersRef.current[role.id]);
      if (eatTimersRef.current[role.id]) clearTimeout(eatTimersRef.current[role.id]);

      if (userSentProfanity) {
        setAgentVisual(role.id, "middle_finger", "offended", "😠", 1);
      } else if (userSentAffection) {
        setAgentVisual(role.id, "kiss_heart", "affectionate", "😘", 0.95);
      } else {
        setAgentVisual(role.id, "listening", "listening", "👂", 0.85);
      }

      const controller = new AbortController();
      abortMapRef.current[role.id] = controller;

      eatTimersRef.current[role.id] = setTimeout(
        () => {
          if (!mountedRef.current || controller.signal.aborted || userSentProfanity) {
            return;
          }
          setAgentVisual(role.id, "eating_banana", "eating", "🍌", 1);
        },
        userSentAffection ? 900 : 180,
      );

      const otherNames = coAgents
        .filter((item) => item.id !== role.id)
        .map((item) => item.name)
        .join("، ");

      const roomAwareRole: RoleConfig = otherNames
        ? {
            ...role,
            systemPrompt: `${role.systemPrompt}\n\n[زمینه ایجنت روم: تو اکنون در یک گفتگوی گروهی چنددستیاره همراه با ${otherNames} حضور داری. لطفاً از زاویه دید و شخصیت خاص خودت به پرسش کاربر پاسخ روشن، کاربردی و متمایز بده.]`,
          }
        : role;

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: roomAwareRole,
            message: promptText,
            history: historySnapshot,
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
          const err = new Error(
            errBody.error || "Network error",
          ) as Error & { code?: ChatErrorCode };
          err.code = errBody.code ?? "UPSTREAM_ERROR";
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
            if (!mountedRef.current) return;

            buffer += decoder.decode(value, { stream: true });
            const chunks = buffer.split("\n\n");
            buffer = chunks.pop() ?? "";

            for (const block of chunks) {
              const line = block.split("\n").find((l) => l.startsWith("data:"));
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
                const err = new Error(event.error || "Stream error") as Error & {
                  code?: ChatErrorCode;
                };
                err.code = event.code ?? "STREAM_INTERRUPTED";
                throw err;
              }

              if (event.type === "partial" && typeof event.text === "string") {
                const partialText = event.text;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === placeholderId ? { ...m, content: partialText } : m,
                  ),
                );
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
            const err = new Error("Stream interrupted") as Error & {
              code?: ChatErrorCode;
            };
            err.code = "STREAM_INTERRUPTED";
            throw err;
          }
        } else {
          const data = (await response.json()) as {
            reply?: unknown;
            character?: unknown;
          };
          if (typeof data.reply !== "string" || !data.reply.trim()) {
            const err = new Error("Invalid response") as Error & {
              code?: ChatErrorCode;
            };
            err.code = "INVALID_RESPONSE";
            throw err;
          }
          finalReply = data.reply.trim();
          finalMetaRaw = data.character as CharacterMeta | undefined;
        }

        if (!mountedRef.current) return;
        clearTimeout(eatTimersRef.current[role.id]);

        let normalized = normalizeCharacterMeta(finalMetaRaw, role.animations);
        if (userSentProfanity) {
          normalized = {
            emotion: "offended",
            animation: "middle_finger",
            intensity: 1,
          };
        } else if (
          userSentAffection &&
          role.animations.includes("kiss_heart") &&
          normalized.animation !== "dance"
        ) {
          normalized = {
            emotion: "affectionate",
            animation: "kiss_heart",
            intensity: Math.max(normalized.intensity, 0.9),
          };
        }

        const calibrated = derivePersonalityIntensity(
          normalized.intensity,
          role.character.personality,
          normalized.emotion,
        );

        const nextState =
          normalized.emotion === "eating"
            ? "happy"
            : (normalized.emotion as RoomAgentState);

        setAgentVisual(
          role.id,
          normalized.animation,
          nextState,
          `${EMOTION_EMOJI[normalized.emotion]} ${EMOTION_LABEL[normalized.emotion]}`,
          calibrated,
        );
        scheduleAgentIdle(role.id, animationHoldMs(normalized.animation));

        setMessages((prev) =>
          prev.map((m) =>
            m.id === placeholderId
              ? {
                  ...m,
                  content: finalReply,
                  status: "done",
                  emotionEmoji: EMOTION_EMOJI[normalized.emotion],
                  professionIcon: prof.icon,
                  professionLabel: prof.label,
                }
              : m,
          ),
        );
      } catch (error) {
        clearTimeout(eatTimersRef.current[role.id]);
        if (!mountedRef.current) return;

        if (controller.signal.aborted) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === placeholderId && m.status === "streaming"
                ? {
                    ...m,
                    content: m.content || "تولید پاسخ متوقف شد.",
                    status: "done",
                  }
                : m,
            ),
          );
          setAgentVisual(role.id, "idle", "idle", null, 1);
          return;
        }

        const code: ChatErrorCode =
          error && typeof error === "object" && "code" in error
            ? ((error as { code?: ChatErrorCode }).code ?? "NETWORK_ERROR")
            : "NETWORK_ERROR";

        console.error(`[gorilai/room] Agent "${role.id}" request failed [${code}]`);

        if (userSentProfanity) {
          setAgentVisual(role.id, "middle_finger", "offended", "😠", 1);
        } else {
          setAgentVisual(role.id, "sad", "error", "😅", 0.85);
        }
        scheduleAgentIdle(role.id, 2400);

        setMessages((prev) =>
          prev.map((m) =>
            m.id === placeholderId
              ? {
                  ...m,
                  content: getFriendlyRoomError(code),
                  status: "error",
                  errorCode: code,
                  promptForRetry: promptText,
                }
              : m,
          ),
        );
      } finally {
        delete abortMapRef.current[role.id];
      }
    },
    [scheduleAgentIdle, setAgentVisual],
  );

  const handleSend = useCallback(
    async (forced?: string) => {
      const text = (forced ?? input).trim();
      if (!text || busy || targetedRoles.length === 0) return;

      const historySnapshot: ChatTurn[] = messages
        .filter((m) => m.status !== "error" && m.content.trim())
        .slice(-10)
        .map((m) => ({
          role: m.sender,
          content:
            m.sender === "assistant" && m.roleName
              ? `[${m.roleName}]: ${m.content}`
              : m.content,
        }));

      setBusy(true);
      if (forced === undefined) {
        setInput("");
      }

      const userMsg: RoomMessage = {
        id: nextRoomId("usr"),
        sender: "user",
        content: text,
      };

      const placeholders: RoomMessage[] = targetedRoles.map((role) => {
        const meta = getProfessionMeta(role.profession);
        const outfit = OUTFIT_META[role.character.outfit];
        return {
          id: nextRoomId(`ast-${role.id}`),
          sender: "assistant",
          roleId: role.id,
          roleName: role.name,
          professionIcon: meta.icon,
          professionLabel: meta.label,
          outfitSwatch: outfit?.swatch ?? "#0EA5A4",
          content: "",
          status: "streaming",
          promptForRetry: text,
        };
      });

      setMessages((prev) => [...prev, userMsg, ...placeholders]);

      try {
        await Promise.allSettled(
          targetedRoles.map((role, index) =>
            querySingleAgent(
              role,
              text,
              historySnapshot,
              placeholders[index].id,
              selectedRoles,
            ),
          ),
        );
      } finally {
        if (mountedRef.current) {
          setBusy(false);
        }
      }
    },
    [busy, input, messages, querySingleAgent, selectedRoles, targetedRoles],
  );

  const handleRetryCard = useCallback(
    async (msg: RoomMessage) => {
      if (busy || !msg.roleId || !msg.promptForRetry) return;
      const role = selectedRoles.find((r) => r.id === msg.roleId);
      if (!role) return;

      const historySnapshot: ChatTurn[] = messages
        .filter((m) => m.id !== msg.id && m.status !== "error" && m.content.trim())
        .slice(-10)
        .map((m) => ({
          role: m.sender,
          content:
            m.sender === "assistant" && m.roleName
              ? `[${m.roleName}]: ${m.content}`
              : m.content,
        }));

      setBusy(true);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id ? { ...m, content: "", status: "streaming" } : m,
        ),
      );
      try {
        await querySingleAgent(
          role,
          msg.promptForRetry,
          historySnapshot,
          msg.id,
          selectedRoles,
        );
      } finally {
        if (mountedRef.current) {
          setBusy(false);
        }
      }
    },
    [busy, messages, querySingleAgent, selectedRoles],
  );

  const agentColorMap = useMemo(() => {
    const map = new Map<string, string>();
    selectedRoles.forEach((role, idx) => {
      map.set(
        role.id,
        ROOM_SIGNATURE_PALETTE[idx % ROOM_SIGNATURE_PALETTE.length],
      );
    });
    return map;
  }, [selectedRoles]);

  const anyAgentSpeaking = useMemo(() => {
    return selectedRoles.some((role) => {
      const st = agentStatuses[role.id]?.state;
      return (
        st === "responding" ||
        st === "thinking" ||
        st === "eating" ||
        st === "listening"
      );
    });
  }, [selectedRoles, agentStatuses]);

  const isHangoutEmpty = messages.length === 0;
  const focusedRole =
    effectiveTarget !== "all"
      ? selectedRoles.find((r) => r.id === effectiveTarget) ?? null
      : null;

  return (
    <div className="relative z-10 flex h-dvh flex-col overflow-hidden">
      {/* Desktop Top Header (hidden on mobile where one sleek floating row replaces it) */}
      <AppHeader
        className="hidden md:block"
        action={
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="toy-cta-bold inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl px-4 text-xs font-extrabold"
          >
            <UsersPlusIcon className="h-4 w-4" />
            <span>مهمون‌ها ({selectedRoles.length})</span>
          </button>
        }
      />

      {/* Mobile Single Frameless Top Row (clean, minimal, zero nested boxes) */}
      <header
        aria-label="نوار دورهمی"
        className="flex min-h-[56px] shrink-0 items-center justify-between gap-2 px-3 pt-2 md:hidden"
        style={{ color: "var(--g-text)" }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <OceanLink
            href="/"
            aria-label="برگشت به چت"
            className="toy-btn-icon grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
          >
            <BackArrowIcon className="h-5 w-5" />
          </OceanLink>
          <div className="min-w-0">
            <h1 className="font-display truncate text-lg leading-tight">
              دورهمی
            </h1>
            <p
              className="truncate text-[11px] font-bold"
              style={{ color: "var(--g-text-muted)" }}
            >
              {selectedRoles.length} گوریل توی جمع
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleResetRoom}
              aria-label="شروع دوباره"
              title="شروع دوباره"
              className="toy-btn-icon grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
            >
              <RefreshIcon className="h-[18px] w-[18px]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-label="تغییر مهمون‌های دورهمی"
            title="مهمون‌ها"
            className="toy-cta-bold inline-flex h-11 shrink-0 items-center gap-1 rounded-2xl px-3 text-xs font-extrabold"
          >
            <UsersPlusIcon className="h-4 w-4" />
            <span className="tabular-nums">{selectedRoles.length}</span>
          </button>
          <button
            type="button"
            onClick={cycleTheme}
            aria-label={activePeriod === "night" ? "حالت روز" : "حالت شب"}
            title={activePeriod === "night" ? "حالت روز" : "حالت شب"}
            className="toy-btn-icon grid h-11 w-11 shrink-0 place-items-center rounded-2xl"
          >
            <ThemeModeIcon
              mode={activePeriod === "night" ? "night" : "noon"}
              className="h-[18px] w-[18px]"
            />
          </button>
        </div>
      </header>

      {/* Main Open Playground Container */}
      <main className="mx-auto flex min-h-0 w-full max-w-[1040px] flex-1 flex-col overflow-hidden px-3 pb-3 pt-1 sm:px-5 md:pt-3 md:pb-4">
        {/* OPEN SPOTLIGHT STAGE (All gorillas stand side-by-side right on the dot-grid canvas!) */}
        <section
          aria-label="صحنه زنده دورهمی"
          className={`relative shrink-0 transition-all duration-300 ${
            isHangoutEmpty
              ? "flex flex-1 flex-col items-center justify-center py-2"
              : "pt-1 pb-2"
          }`}
        >
          {/* Optional desktop subtle action row right beside stage */}
          {!isHangoutEmpty && (
            <div className="mb-1 hidden items-center justify-end gap-2 md:flex">
              <button
                type="button"
                disabled={busy}
                onClick={handleQuickDanceAll}
                className="toy-btn-icon inline-flex h-9 items-center gap-1.5 rounded-2xl px-3 text-xs font-bold disabled:opacity-45"
              >
                <span aria-hidden="true">🎉</span>
                <span>رقص گروهی</span>
              </button>
              <TelegramReactionButton
                disabled={busy}
                onClick={handleQuickKissAll}
                title="قلب به همه"
                ariaLabel="ارسال قلب به همه"
                className="h-9 w-9 rounded-2xl"
              >
                <HeartKissIcon className="h-4 w-4" />
              </TelegramReactionButton>
              <button
                type="button"
                onClick={handleResetRoom}
                className="toy-btn-icon inline-flex h-9 items-center gap-1.5 rounded-2xl px-3 text-xs font-bold"
              >
                <RefreshIcon className="h-3.5 w-3.5" />
                <span>چت تازه</span>
              </button>
            </div>
          )}

          {/* Side-by-side Gorillas standing on soft oval islands */}
          <div className="chat-scroll flex w-full items-end justify-center gap-2 overflow-x-auto px-2 pb-2 pt-4 snap-x snap-mandatory sm:gap-6">
            {selectedRoles.map((role) => {
              const outfit = OUTFIT_META[role.character.outfit];
              const accent =
                agentColorMap.get(role.id) ?? outfit?.swatch ?? "#0EA5A4";
              const runtime = agentStatuses[role.id] ?? {
                state: "idle" as RoomAgentState,
                anim: "idle" as AnimationId,
                customLabel: null,
              };
              const isTargeted =
                effectiveTarget === "all" || effectiveTarget === role.id;
              const isSpeaking =
                runtime.state === "listening" ||
                runtime.state === "thinking" ||
                runtime.state === "eating" ||
                runtime.state === "responding";
              const showHearts =
                runtime.state === "affectionate" ||
                runtime.anim === "kiss_heart";

              const stepClass = isSpeaking
                ? "z-20 translate-y-1.5 scale-[1.1] opacity-100"
                : anyAgentSpeaking
                  ? "z-0 -translate-y-1 scale-[0.9] opacity-65"
                  : isTargeted
                    ? "z-10 scale-100 opacity-100"
                    : "z-0 scale-[0.9] opacity-45";

              const sizeClass = isHangoutEmpty
                ? selectedRoles.length >= 4
                  ? "w-[100px] sm:w-[136px] md:w-[150px]"
                  : selectedRoles.length === 3
                    ? "w-[108px] sm:w-[152px] md:w-[172px]"
                    : "w-[138px] sm:w-[178px] md:w-[204px]"
                : selectedRoles.length >= 4
                  ? "w-[74px] sm:w-[96px]"
                  : selectedRoles.length === 3
                    ? "w-[82px] sm:w-[104px]"
                    : "w-[92px] sm:w-[114px]";

              return (
                <div
                  key={role.id}
                  className={`relative flex shrink-0 snap-center flex-col items-center rounded-[28px] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${stepClass} ${sizeClass}`}
                  style={
                    isSpeaking
                      ? {
                          filter: `drop-shadow(0 0 12px ${accent}99)`,
                        }
                      : anyAgentSpeaking
                        ? { filter: "saturate(.72)" }
                        : undefined
                  }
                >
                  {/* Floating reaction / speaking bubble right above gorilla head */}
                  {(isSpeaking || runtime.customLabel) && (
                    <div
                      className="thought-pop mb-1 flex max-w-[120px] items-center gap-1 rounded-2xl border-2 px-2.5 py-0.5 text-[10px] font-extrabold shadow-sm"
                      style={{
                        backgroundColor: isSpeaking ? accent : "var(--g-surface)",
                        borderColor: isSpeaking ? accent : "var(--g-toy-border)",
                        color: isSpeaking ? "#ffffff" : "var(--g-text)",
                      }}
                    >
                      <span aria-hidden="true">
                        {ROOM_STATE_ICON[runtime.state]}
                      </span>
                      {isSpeaking && <LiveWaveform active />}
                      {!isSpeaking && runtime.customLabel && (
                        <span className="truncate">{runtime.customLabel}</span>
                      )}
                    </div>
                  )}

                  {/* Island Spotlight + Live PixiJS Gorilla */}
                  <button
                    type="button"
                    onClick={() => setCardRole(role)}
                    aria-label={`مشاهده کارت ${role.name}`}
                    className="relative w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1FD1B6]"
                  >
                    <GorillaStage
                      ref={(instance) => {
                        stageRefs.current[role.id] = instance;
                      }}
                      role={role}
                      allowDrag={false}
                      showIsland
                      islandActive={isSpeaking}
                      islandAccent={accent}
                      onCelebrate={() => handleGorillaCelebrate(role.id)}
                      className="relative z-10 mx-auto w-full drop-shadow-[0_10px_14px_rgba(15,35,50,0.16)]"
                    />
                    {showHearts && <FloatingHeartsOverlay />}
                  </button>

                  {/* Tap name tag to talk ONLY to this gorilla (tap again = back to All) */}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setTargetRoleId(
                        effectiveTarget === role.id ? "all" : role.id,
                      )
                    }
                    className="tactile-btn mt-2 inline-flex max-w-full items-center gap-1.5 rounded-2xl border-2 px-2.5 py-0.5 text-[11px] font-extrabold transition"
                    style={{
                      backgroundColor:
                        effectiveTarget === role.id
                          ? accent
                          : "var(--g-surface)",
                      borderColor:
                        effectiveTarget === role.id
                          ? accent
                          : "var(--g-toy-border)",
                      color:
                        effectiveTarget === role.id
                          ? "#ffffff"
                          : "var(--g-text)",
                      boxShadow:
                        effectiveTarget === role.id
                          ? `0 3px 0 color-mix(in srgb, ${accent} 65%, #000)`
                          : "0 2px 0 var(--g-toy-lip)",
                    }}
                  >
                    {effectiveTarget !== role.id && (
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: accent }}
                      />
                    )}
                    <span className="font-display truncate">{role.name}</span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Empty State: Minimal Playful Title + 2 Fun Group Action Triggers */}
          {isHangoutEmpty && (
            <div className="mt-4 flex flex-col items-center gap-3 text-center">
              <p
                className="font-display text-lg sm:text-2xl"
                style={{ color: "var(--g-text)" }}
              >
                {selectedRoles.length === 1
                  ? `${selectedRoles[0].name} منتظر بقیه‌ست!`
                  : "یه سؤال بپرس، همه‌شون با هم جواب میدن!"}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleQuickDanceAll}
                  className="toy-btn-icon inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold disabled:opacity-45"
                >
                  <span aria-hidden="true">🎉</span>
                  <span>رقص دسته جمعی</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleQuickKissAll}
                  className="toy-btn-icon inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold disabled:opacity-45"
                >
                  <span aria-hidden="true">😘</span>
                  <span>قلب به همه</span>
                </button>
                {selectedRoles.length === 1 && (
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
                    className="toy-cta-bold inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold"
                  >
                    <UsersPlusIcon className="h-4 w-4" />
                    <span>مهمون بیار</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* FRAMELESS CHAT STREAM (Messages float straight over the dot-grid playground!) */}
        {!isHangoutEmpty && (
          <div
            ref={scrollRef}
            className="chat-scroll min-h-0 flex-1 space-y-3.5 overflow-y-auto px-1 py-2 sm:px-3"
          >
            {messages.map((msg) => {
              const isUser = msg.sender === "user";
              if (isUser) {
                return (
                  <div key={msg.id} className="bubble-in flex justify-end">
                    <div className="toy-bubble-user relative max-w-[85%] rounded-[22px] rounded-be-md px-4 py-2.5 text-[13.5px] font-bold leading-6 sm:max-w-[70%] sm:text-[14px]">
                      <p className="relative z-10 whitespace-pre-wrap break-words">
                        {msg.content}
                      </p>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-1.5 end-2.5 h-3 w-3 rotate-45 rounded-br-[2px]"
                        style={{ background: "var(--g-user-lip)" }}
                      />
                    </div>
                  </div>
                );
              }

              const isError = msg.status === "error";
              const isStreaming = msg.status === "streaming";
              const speakerColor =
                (msg.roleId ? agentColorMap.get(msg.roleId) : undefined) ??
                msg.outfitSwatch ??
                "#0EA5A4";

              return (
                <div
                  key={msg.id}
                  className="bubble-in flex flex-col items-start"
                >
                  {/* Signature color name tag above bubble */}
                  <span
                    className="font-display mb-1 ms-11 inline-flex items-center gap-1.5 text-[11px]"
                    style={{
                      color: isError
                        ? "var(--g-warn-bubble-border)"
                        : speakerColor,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: isError
                          ? "var(--g-warn-bubble-border)"
                          : speakerColor,
                      }}
                    />
                    <span>{msg.roleName}</span>
                    {msg.emotionEmoji && !isError && (
                      <span aria-hidden="true">{msg.emotionEmoji}</span>
                    )}
                  </span>

                  <div className="flex max-w-[90%] items-end gap-2 sm:max-w-[78%]">
                    <span
                      aria-hidden="true"
                      className="toy-btn-icon grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl"
                      style={{
                        backgroundColor: isError
                          ? "var(--g-warn-bubble-bg)"
                          : `${speakerColor}22`,
                        borderColor: isError
                          ? "var(--g-warn-bubble-border)"
                          : speakerColor,
                      }}
                    >
                      {isError ? (
                        <span className="text-base">😅</span>
                      ) : (
                        (() => {
                          const speakerRole = roles.find((r) => r.id === msg.roleId);
                          return speakerRole ? (
                            <RolePortrait
                              role={speakerRole}
                              size={72}
                              alt=""
                              className="h-full w-full"
                            />
                          ) : (
                            <span className="text-base" aria-hidden="true">
                              {msg.professionIcon ?? "🦍"}
                            </span>
                          );
                        })()
                      )}
                    </span>

                    <div
                      className={`relative rounded-[22px] rounded-bs-md px-4 py-2.5 text-[13.5px] leading-6 sm:text-[14px] sm:leading-7 ${
                        isError ? "toy-bubble-warn" : "toy-bubble-assistant"
                      }`}
                      style={
                        isError
                          ? undefined
                          : {
                              borderColor: `color-mix(in srgb, ${speakerColor} 58%, var(--g-toy-border))`,
                              boxShadow: `0 4px 0 color-mix(in srgb, ${speakerColor} 28%, var(--g-toy-lip))`,
                            }
                      }
                    >
                      {isStreaming && !msg.content ? (
                        <div
                          className="flex items-center gap-2 py-0.5 text-xs font-bold"
                          style={{ color: "var(--g-text-secondary)" }}
                        >
                          <span
                            className="spinner h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent"
                            aria-hidden="true"
                          />
                          <span>دارم فکر می‌کنم...</span>
                        </div>
                      ) : (
                        <p
                          className={`relative z-10 whitespace-pre-wrap break-words ${
                            isError ? "font-bold" : "font-medium"
                          } ${isStreaming ? "typing-caret" : ""}`}
                        >
                          {msg.content}
                        </p>
                      )}

                      {isError && msg.promptForRetry && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRetryCard(msg)}
                          className="toy-cta-bold mt-2.5 inline-flex min-h-[38px] items-center rounded-2xl px-4 py-1.5 text-xs font-extrabold disabled:opacity-45"
                        >
                          دوباره بزن
                        </button>
                      )}

                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -bottom-1.5 start-3 h-3 w-3 rotate-45 border-b-2 border-e-2"
                        style={{
                          backgroundColor: isError
                            ? "var(--g-warn-bubble-bg)"
                            : "var(--g-assistant-bubble)",
                          borderColor: isError
                            ? "var(--g-warn-bubble-border)"
                            : `color-mix(in srgb, ${speakerColor} 58%, var(--g-toy-border))`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* FLOATING TOY COMPOSER + Minimal Suggestion Strip on Focus */}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void handleSend();
          }}
          className="relative z-30 shrink-0 pt-2"
        >
          {/* Minimal single-row suggestion strip above composer only when typing/focused */}
          {inputFocused && !busy && input.trim().length === 0 && (
            <div
              aria-label="پیشنهادهای پیام"
              className="thought-pop mb-1.5 flex w-full min-w-0 flex-wrap items-stretch gap-1.5 md:items-center"
            >
              {ROOM_STARTERS.map((item) => (
                <button
                  key={item.prompt}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setInputFocused(false);
                    void handleSend(item.prompt);
                  }}
                  title={item.prompt}
                  className="toy-suggestion-chip flex min-h-[36px] flex-auto items-center justify-center gap-1 whitespace-nowrap rounded-2xl px-2.5 py-1 text-[11px] font-bold leading-5 md:flex-none md:px-3"
                >
                  <SuggestionIcon
                    text={item.prompt}
                    className="h-4 w-4 shrink-0 md:h-[18px] md:w-[18px]"
                  />
                  <span className="md:hidden">{item.label}</span>
                  <span className="hidden md:inline">{item.prompt}</span>
                </button>
              ))}
            </div>
          )}

          {/* Optional subtle target indicator when focused on a single gorilla */}
          {focusedRole && (
            <div className="mb-1.5 flex items-center gap-1.5 px-2 text-[11px] font-bold">
              <span style={{ color: "var(--g-text-muted)" }}>فقط به</span>
              <span
                className="font-display"
                style={{
                  color:
                    agentColorMap.get(focusedRole.id) ?? "var(--g-accent-ink)",
                }}
              >
                {focusedRole.name}
              </span>
              <button
                type="button"
                onClick={() => setTargetRoleId("all")}
                className="rounded-lg px-1.5 py-0.5 text-[10px] underline opacity-75 hover:opacity-100"
              >
                برگشت به همه
              </button>
            </div>
          )}

          <div className="toy-composer flex items-center gap-2 rounded-[26px] p-1.5">
            <input
              type="text"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
              placeholder={
                focusedRole
                  ? `فقط به ${focusedRole.name} یه چیزی بگو...`
                  : `به هر ${selectedRoles.length} تا یه چیزی بگو...`
              }
              maxLength={3000}
              aria-label="متن پیام دورهمی"
              className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 py-2 text-[16px] font-medium leading-5 outline-none placeholder:text-[13px] placeholder:opacity-65 sm:text-sm"
              style={{ color: "var(--g-text)" }}
            />

            {busy ? (
              <button
                type="button"
                onClick={handleStopAll}
                className="toy-btn-icon min-h-[44px] shrink-0 whitespace-nowrap rounded-2xl px-4 py-2 text-xs font-extrabold"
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
                type="submit"
                disabled={!input.trim()}
                className="toy-cta-bold group flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl px-4 text-xs font-extrabold disabled:opacity-60 sm:px-5"
              >
                <SendPaperPlaneIcon className="h-4 w-4" />
                <span>ارسال</span>
              </button>
            )}
          </div>
        </form>
      </main>

      <MultiAgentPickerModal
        open={pickerOpen}
        roles={roles}
        selectedIds={validSelectedIds}
        onToggle={toggleRoleInRoom}
        onSelectDefaultPair={selectDefaultPair}
        onClose={() => setPickerOpen(false)}
      />

      {cardRole && (
        <CollectibleCardModal
          open
          role={cardRole}
          showChatAction
          onClose={() => setCardRole(null)}
        />
      )}
    </div>
  );
}
