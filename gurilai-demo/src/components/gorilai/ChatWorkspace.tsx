"use client";

import { playBananaBurst } from "./banana-burst";

import {
  useCallback,
  useEffect,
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
import { useSession } from "@/lib/auth/sessionStore";
import { chatsApi, isPreviewOtpToken } from "@/lib/api/backendClient";
import { GREETING_LIMIT, getProfessionMeta } from "@/lib/gorilai/roles/presets";
import { getAnimation } from "@/lib/gorilai/animation/registry";
import { ACCESSORY_META } from "@/lib/gorilai/character/accessories";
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
import {
  GorillaStage,
  type GorillaHandle,
  type SentMessageReactionPayload,
} from "./GorillaStage";
import { MobileBottomDock } from "./MobileBottomDock";
import { useTypingReaction } from "@/hooks/useTypingReaction";
import { useMobileKeyboard } from "@/hooks/useMobileKeyboard";
import { useViewportBreakpoint } from "@/hooks/useViewportBreakpoint";
import {
  BananaIcon,
  CustomizeToolsIcon,
  DanceSparkIcon,
  FloatingHeartsOverlay,
  HeartKissIcon,
  SendPaperPlaneIcon,
  SuggestionIcon,
  TRAIT_VISUALS,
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

interface ActiveSentContext {
  topicSummary: string;
  outfitName: string | null;
  outfitStyleTag: string | null;
  accessories: string[];
  objects: string[];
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

const ENGLISH_ERROR_LOG: Record<ChatErrorCode, string> = {
  BAD_REQUEST: "Invalid request payload sent to chat API",
  AUTH_ERROR: "OpenAI API authentication failed on server",
  RATE_LIMIT: "OpenAI API rate limit exceeded",
  TIMEOUT: "OpenAI API request timed out",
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

function getFriendlyNetworkError(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "امکان ارتباط با سرویس هوش مصنوعی وجود ندارد. لطفاً دوباره تلاش کنید.";
}


function PersonalityBarsGrid({
  role,
  compact = false,
}: {
  role: RoleConfig;
  compact?: boolean;
}) {
  return (
    <div className={`grid grid-cols-2 ${compact ? "gap-x-3 gap-y-2" : "gap-x-3.5 gap-y-2.5"}`}>
      {PERSONALITY_TRAITS.map((trait) => {
        const value = Math.round(role.character.personality[trait.key] * 100);
        const visual = TRAIT_VISUALS[trait.key];
        return (
          <div key={trait.key} className="group space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span
                className="flex items-center gap-1 truncate"
                style={{ color: "var(--g-text)" }}
              >
                <TraitIcon trait={trait.key} className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate font-bold">{trait.label}</span>
              </span>
              <span
                className="font-extrabold tabular-nums"
                style={{ color: "var(--g-text)" }}
              >
                {value}%
              </span>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full border"
              style={{
                backgroundColor: "var(--g-border)",
                borderColor: "transparent",
              }}
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${value}%`,
                  background: visual.gradient,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function GreetingCloud({ text }: { text: string }) {
  const greeting = text.trim().replace(/\s+/g, " ");
  const shown = greeting.length > GREETING_LIMIT
    ? greeting.slice(0, GREETING_LIMIT - 1).replace(/[\uD800-\uDBFF]$/, "") + "…"
    : greeting;
  if (!text) return null;
  return (
  <div
    className="bubble-in relative z-10 mx-auto mb-8 w-full max-w-[258px] px-5 py-5 text-center text-[11px] font-semibold leading-5 md:text-xs md:leading-6 drop-shadow-lg lg:px-6 lg:text-sm lg:leading-7"
    style={{ color: "var(--g-text)" }}

  >
    <svg aria-hidden="true" className="absolute inset-0 size-full" viewBox="0 0 260 180" preserveAspectRatio="none">
      <path fill="var(--g-surface-strong)" stroke="var(--g-border)" strokeWidth="1.5"
        d="M25 51C16 28 44 9 72 19C89 -2 123 -4 144 13C171 -3 208 6 215 25C241 21 258 44 248 66C264 78 261 106 248 116C261 141 238 163 211 158C200 179 165 181 144 168C118 185 87 179 73 165C43 177 14 158 19 137C-3 126 -4 101 9 87C-3 71 5 55 25 51Z"/>
    </svg>
    <p className={`relative text-balance [overflow-wrap:anywhere] ${shown.length > 80 ? "text-[10px] leading-4 lg:text-xs lg:leading-5" : ""}`} dir="auto">
      {shown}
    </p>
    <span aria-hidden="true" className="absolute -bottom-3 left-[32%] md:left-[59%] size-4 rounded-full bg-[var(--g-surface-strong)]"/>
    <span aria-hidden="true" className="absolute -bottom-6 left-[24%] md:left-[54%] size-2 rounded-full bg-[var(--g-surface-strong)]"/>
  </div>
  );
}

function ChatSession({
  activeRole,
}: {
  activeRole: RoleConfig;
}) {
  const { token: sessionToken, updateWallet, openAuthModal } = useSession();
  const profession = getProfessionMeta(activeRole.profession);
  const conversationIdRef = useRef<string | undefined>(undefined);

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
  const [isSleeping, setIsSleeping] = useState(false);
  const [isWaking, setIsWaking] = useState(false);
  const [isPetting, setIsPetting] = useState(false);
  const [isMobileInputFocused, setIsMobileInputFocused] = useState(false);
  const [sentReactionActive, setSentReactionActive] = useState(false);

  const stageRef = useRef<GorillaHandle>(null);
  const mobileStageRef = useRef<GorillaHandle>(null);
  const desktopScrollRef = useRef<HTMLDivElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mountedRef = useRef(true);
  const sessionRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const sentReactionAbortRef = useRef<AbortController | null>(null);
  const sentContextRef = useRef<ActiveSentContext | null>(null);
  const sentTurnCounterRef = useRef(0);
  const sentReactionAppliedTurnRef = useRef<number | null>(null);

  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eatingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDesktop = useViewportBreakpoint("(min-width: 768px)");
  const keyboard = useMobileKeyboard();

  const isSleepingRef = useRef(isSleeping);
  const isWakingRef = useRef(isWaking);
  const isPettingRef = useRef(isPetting);
  const busyRef = useRef(busy);
  const keyboardOpenRef = useRef(keyboard.isKeyboardOpen || isMobileInputFocused);

  useEffect(() => {
    isSleepingRef.current = isSleeping;
    isWakingRef.current = isWaking;
    isPettingRef.current = isPetting;
    busyRef.current = busy;
    keyboardOpenRef.current = keyboard.isKeyboardOpen || isMobileInputFocused;
  }, [isSleeping, isWaking, isPetting, busy, keyboard.isKeyboardOpen, isMobileInputFocused]);

  const playOnStages = useCallback(
    (id: AnimationId, options?: { force?: boolean; intensity?: number }) => {
      setPlayingAnim(id);
      stageRef.current?.play(id, options);
      mobileStageRef.current?.play(id, options);
    },
    [],
  );

  const resetIdleSleepTimer = useCallback(() => {
    if (sleepTimer.current) {
      clearTimeout(sleepTimer.current);
      sleepTimer.current = null;
    }
    if (
      isSleepingRef.current ||
      isWakingRef.current ||
      isPettingRef.current ||
      busyRef.current ||
      keyboardOpenRef.current
    ) {
      return;
    }
    sleepTimer.current = setTimeout(() => {
      if (
        !mountedRef.current ||
        busyRef.current ||
        isPettingRef.current ||
        isWakingRef.current ||
        keyboardOpenRef.current
      ) {
        return;
      }
      setIsSleeping(true);
      setPlayingAnim("idle");
      setCharState("idle");
      setCustomStatus(null);
      stageRef.current?.enterSleep?.();
      mobileStageRef.current?.enterSleep?.();
    }, 25000);
  }, []);

  const typingReaction = useTypingReaction({
    text: input,
    disabled: keyboard.isKeyboardOpen || busy || isSleeping || isWaking || isPetting,
    authToken: sessionToken,
    onReaction: (reaction) => {
      if (busy || isSleepingRef.current || isWakingRef.current || isPettingRef.current) {
        return;
      }
      resetIdleSleepTimer();
      stageRef.current?.playStudioReaction?.(reaction);
      mobileStageRef.current?.playStudioReaction?.(reaction);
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
      if (busy || isSleepingRef.current || isWakingRef.current || isPettingRef.current) {
        return;
      }
      playOnStages("idle", { force: true });
      setCharState("idle");
      setCustomStatus(null);
      resetIdleSleepTimer();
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
        if (!mountedRef.current || isSleepingRef.current || isPettingRef.current || isWakingRef.current) {
          return;
        }
        setSentReactionActive(false);
        playOnStages("idle", { force: true });
        setCharState("idle");
        setCustomStatus(null);
        resetIdleSleepTimer();
      }, ms);
    },
    [playOnStages, resetIdleSleepTimer, setSentReactionActive],
  );

  const playTestAnimation = useCallback(
    (id: AnimationId) => {
      if (busy) return;
      clearTimers();
      setIsSleeping(false);
      setIsWaking(false);
      setIsPetting(false);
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
      resetIdleSleepTimer();
      if (!getAnimation(id).loop) {
        scheduleIdle(animationHoldMs(id));
      } else {
        scheduleIdle(3600);
      }
    },
    [busy, clearTimers, playOnStages, resetIdleSleepTimer, scheduleIdle],
  );

  const handleGorillaCelebrate = useCallback(() => {
    clearTimers();
    setIsSleeping(false);
    setPlayingAnim("dance");
    setCharState("happy");
    setCustomStatus(null);
    scheduleIdle(3600);
  }, [clearTimers, scheduleIdle]);

  const handleStageUserInteraction = useCallback(() => {
    if (!isSleepingRef.current) {
      resetIdleSleepTimer();
    }
  }, [resetIdleSleepTimer]);

  const handlePettingChange = useCallback(
    (petting: boolean) => {
      setIsPetting(petting);
      if (petting) {
        clearTimers();
        if (sleepTimer.current) {
          clearTimeout(sleepTimer.current);
          sleepTimer.current = null;
        }
        setCharState("affectionate");
        setCustomStatus("ناز و نوازش و لبخند 💗🥹");
      } else {
        setCharState("idle");
        setCustomStatus(null);
        resetIdleSleepTimer();
      }
    },
    [clearTimers, resetIdleSleepTimer],
  );

  const handleWakeUpStart = useCallback(() => {
    clearTimers();
    if (sleepTimer.current) {
      clearTimeout(sleepTimer.current);
      sleepTimer.current = null;
    }
    setIsSleeping(false);
    setIsWaking(true);
    setPlayingAnim("waving");
    setCharState("waving");
    setCustomStatus("در حال بیدار شدن و خمیازه... 🥱");
  }, [clearTimers]);

  const handleWakeUpComplete = useCallback(() => {
    setIsWaking(false);
    setPlayingAnim("idle");
    setCharState("idle");
    setCustomStatus(null);
    resetIdleSleepTimer();
  }, [resetIdleSleepTimer]);

  useEffect(() => {
    mountedRef.current = true;
    const waveTimer = setTimeout(() => {
      if (mountedRef.current) {
        playOnStages("waving", { force: true });
        setCharState("waving");
        scheduleIdle(animationHoldMs("waving"));
      }
    }, 240);
    resetIdleSleepTimer();

    return () => {
      mountedRef.current = false;
      clearTimeout(waveTimer);
      clearTimers();
      if (sleepTimer.current) {
        clearTimeout(sleepTimer.current);
        sleepTimer.current = null;
      }
      abortRef.current?.abort();
      sentReactionAbortRef.current?.abort();
    };
  }, [clearTimers, playOnStages, resetIdleSleepTimer, scheduleIdle]);

  // Reset idle sleep countdown when input/keyboard/focus shifts
  useEffect(() => {
    if (!isSleeping) {
      resetIdleSleepTimer();
    }
  }, [input, keyboard.isKeyboardOpen, isMobileInputFocused, isSleeping, resetIdleSleepTimer]);

  useEffect(() => {
    desktopScrollRef.current?.scrollTo({
      top: desktopScrollRef.current.scrollHeight,
      behavior: "smooth",
    });
    mobileScrollRef.current?.scrollTo({
      top: mobileScrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, busy, chatError]);

  // Load latest saved MariaDB conversation for this user & agent when signed in
  useEffect(() => {
    if (!sessionToken || isPreviewOtpToken(sessionToken)) return;
    if (conversationIdRef.current) return;
    let cancelled = false;
    void chatsApi
      .listConversations(sessionToken, activeRole.id)
      .then(async (listRes) => {
        if (cancelled || !listRes.conversations?.length) return;
        const latest = listRes.conversations[0];
        const msgRes = await chatsApi.getMessages(latest.id, sessionToken);
        if (cancelled || !msgRes.messages?.length) return;
        const dbTurns: UiMessage[] = msgRes.messages
          .filter((m) => (m.role === "user" || m.role === "assistant") && m.content.trim())
          .map((m) => ({
            id: `db-${m.id}`,
            role: m.role === "user" ? "user" : "assistant",
            content: m.content,
          }));
        if (dbTurns.length === 0) return;
        conversationIdRef.current = latest.id;
        setMessages((prev) =>
          prev.length <= 1
            ? [{ id: `greeting-${activeRole.id}`, role: "assistant", content: activeRole.greeting }, ...dbTurns]
            : prev,
        );
      })
      .catch(() => {
        // Non-fatal: fresh chat view stays available
      });
    return () => {
      cancelled = true;
    };
  }, [activeRole.id, activeRole.greeting, sessionToken]);

  const resetChat = () => {
    sessionRef.current += 1;
    conversationIdRef.current = undefined;
    abortRef.current?.abort();
    abortRef.current = null;
    sentReactionAbortRef.current?.abort();
    sentReactionAbortRef.current = null;
    sentContextRef.current = null;
    sentReactionAppliedTurnRef.current = null;
    clearTimers();
    setBusy(false);
    setSentReactionActive(false);
    setIsSleeping(false);
    setIsWaking(false);
    setIsPetting(false);
    setChatError(null);
    setCancelNotice(null);
    setInput("");
    setMessages([
      { id: uid(), role: "assistant", content: activeRole.greeting },
    ]);
    stageRef.current?.clearSentMessageAssets?.();
    mobileStageRef.current?.clearSentMessageAssets?.();
    playOnStages("waving", { force: true });
    setCharState("waving");
    setCustomStatus(null);
    scheduleIdle(1500);
  };

  const handleCancel = useCallback(() => {
    if (!busy) return;
    abortRef.current?.abort();
    sentReactionAbortRef.current?.abort();
    setSentReactionActive(false);
  }, [busy, setSentReactionActive]);

  const sendButtonRef = useRef<HTMLButtonElement>(null);
  const mobileSendRef = useRef<HTMLButtonElement>(null);
  const handleSend = useCallback(
    async (forced?: string) => {
      const text = (forced ?? input).trim();
      if (!text || busy) return;
      const button = mobileSendRef.current?.offsetWidth ? mobileSendRef.current : sendButtonRef.current;
      if (!forced) playBananaBurst(button);
      const session = sessionRef.current;
      sentTurnCounterRef.current += 1;
      const turnId = sentTurnCounterRef.current;
      const history: ChatTurn[] = messages.slice(-10).map((message) => ({
        role: message.role,
        content: message.content,
      }));
      const userSentAffection = isAffectionateMessage(text);
      const userSentProfanity = isSexualProfanity(text);

      clearTimers();
      sentReactionAbortRef.current?.abort();
      sentReactionAbortRef.current = null;
      setSentReactionActive(false);
      if (sleepTimer.current) {
        clearTimeout(sleepTimer.current);
        sleepTimer.current = null;
      }
      setIsSleeping(false);
      setIsWaking(false);
      setIsPetting(false);
      const hadLiveTypingProp = typingReaction.reset();
      setChatError(null);
      setCancelNotice(null);
      setBusy(true);
      if (!hadLiveTypingProp) {
        setCustomStatus(null);
      }
      if (forced === undefined) {
        setInput("");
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
      abortRef.current = controller;

      // Fresh, no-cache analysis of the complete sent message for outfit, accessories, props, action & VFX
      if (!userSentProfanity && sessionToken) {
        const reactionController = new AbortController();
        sentReactionAbortRef.current = reactionController;

        void fetch("/api/ai/message-reaction", {
          method: "POST",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({
            message: text,
            roleName: activeRole.name,
            roleProfession: activeRole.profession,
            previousContext: sentContextRef.current,
          }),
          signal: reactionController.signal,
        })
          .then((res) => (res.ok ? res.json() : null))
          .then(
            (
              payload: {
                ok?: boolean;
                reaction?: SentMessageReactionPayload;
              } | null,
            ) => {
              if (
                !mountedRef.current ||
                session !== sessionRef.current ||
                reactionController.signal.aborted ||
                sentTurnCounterRef.current !== turnId ||
                !payload?.ok ||
                !payload.reaction
              ) {
                return;
              }

              const reaction = payload.reaction;

              if (
                reaction.topicRelation === "neutral_reset" ||
                (reaction.clearPreviousSentAssets && !reaction.hasVisualReaction)
              ) {
                sentContextRef.current = null;
              } else if (reaction.topicRelation === "new_topic") {
                sentContextRef.current = {
                  topicSummary: reaction.topicSummary,
                  outfitName: reaction.outfitSpec?.name ?? null,
                  outfitStyleTag: reaction.outfitSpec?.styleTag ?? null,
                  accessories: reaction.accessoriesToAdd.map((a) => a.name),
                  objects: reaction.objectsToAdd.map((o) => o.name),
                };
              } else if (reaction.hasVisualReaction) {
                const prev = sentContextRef.current;
                const nextAcc = Array.from(
                  new Set([
                    ...(prev?.accessories ?? []),
                    ...reaction.accessoriesToAdd.map((a) => a.name),
                  ]),
                ).slice(-8);
                const nextObj = Array.from(
                  new Set([
                    ...(prev?.objects ?? []),
                    ...reaction.objectsToAdd.map((o) => o.name),
                  ]),
                ).slice(-8);
                sentContextRef.current = {
                  topicSummary:
                    reaction.topicSummary || prev?.topicSummary || "active_scene",
                  outfitName: reaction.outfitSpec?.name ?? prev?.outfitName ?? null,
                  outfitStyleTag:
                    reaction.outfitSpec?.styleTag ?? prev?.outfitStyleTag ?? null,
                  accessories: nextAcc,
                  objects: nextObj,
                };
              }

              stageRef.current?.applySentMessageReaction?.(reaction);
              mobileStageRef.current?.applySentMessageReaction?.(reaction);

              if (reaction.hasVisualReaction) {
                sentReactionAppliedTurnRef.current = turnId;
                if (eatingTimer.current) {
                  clearTimeout(eatingTimer.current);
                  eatingTimer.current = null;
                }
                setSentReactionActive(true);
                setCharState(
                  reaction.emotion === "crying" || reaction.emotion === "sad"
                    ? "sad"
                    : reaction.emotion === "angry"
                      ? "angry"
                      : "responding",
                );
                if (reaction.statusLabel) {
                  setCustomStatus(reaction.statusLabel);
                }
                scheduleIdle(reaction.durationMs ?? 3400);
              }
            },
          )
          .catch(() => {
            // Live chat stream handles reply smoothly even if scene enrichment fails
          });
      }

      eatingTimer.current = setTimeout(
        () => {
          if (
            !mountedRef.current ||
            session !== sessionRef.current ||
            controller.signal.aborted ||
            userSentProfanity ||
            sentReactionAppliedTurnRef.current === turnId
          ) {
            return;
          }
          playOnStages("eating_banana", { force: true, intensity: 1 });
          setCharState("eating");
        },
        hadLiveTypingProp ? 2400 : userSentAffection ? 900 : 140,
      );

      let assistantId: string | null = null;

      try {
        let finalReply = "";
        let finalMetaRaw: CharacterMeta | undefined;

        if (sessionToken && !isPreviewOtpToken(sessionToken)) {
          // Authenticated mode: route strictly through standalone backend -> token wallet -> DB rate limiter -> isolated AI Gateway
          const requestId =
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? `req_${crypto.randomUUID()}`
              : `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

          let data;
          try {
            data = await chatsApi.send(
              {
                conversationId: conversationIdRef.current,
                agentId: activeRole.id,
                message: text,
                requestId,
              },
              sessionToken,
              controller.signal,
            );
          } catch (err) {
            const wrapped = new Error(
              err instanceof Error ? err.message : "خطا در ارسال پیام به سرور.",
            ) as Error & { code?: ChatErrorCode };
            wrapped.code = "NETWORK_ERROR";
            throw wrapped;
          }

          conversationIdRef.current = data.conversationId;
          finalReply = data.reply.trim();
          finalMetaRaw = data.character as CharacterMeta;
          if (data.wallet) {
            updateWallet(data.wallet);
          }
        } else {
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

          if (contentType.includes("text/event-stream") && response.body) {
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          let receivedDone = false;

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (!mountedRef.current || session !== sessionRef.current) return;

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
        }

        if (!mountedRef.current || session !== sessionRef.current) return;
        clearTimers();

        if (!assistantId) {
          const newId = uid();
          assistantId = newId;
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

        const sentReactionAlreadyWon =
          !userSentProfanity &&
          !userSentAffection &&
          sentReactionAppliedTurnRef.current === turnId;

        if (!sentReactionAlreadyWon) {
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
        }
      } catch (error) {
        clearTimers();
        if (!mountedRef.current || session !== sessionRef.current) return;

        if (assistantId) {
          const incompleteId = assistantId;
          setMessages((prev) => prev.filter((m) => m.id !== incompleteId));
        }

        if (controller.signal.aborted) {
          playOnStages("idle", { force: true });
          setCharState("idle");
          setCustomStatus(null);
          setCancelNotice("تولید پاسخ متوقف شد.");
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
          message: getFriendlyNetworkError(error),
          code,
          retryPrompt: text,
        });
        scheduleIdle(2800);
      } finally {
        clearTimeout(eatingTimer.current ?? undefined);
        eatingTimer.current = null;
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        if (mountedRef.current && session === sessionRef.current) {
          setBusy(false);
        }
      }
    },
    [
      activeRole,
      busy,
      clearTimers,
      input,
      messages,
      playOnStages,
      scheduleIdle,
      sessionToken,
      updateWallet,
    ],
  );

  const lastMessage = messages[messages.length - 1];
  const lastAssistantMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === "assistant") return messages[i];
    }
    return messages[0];
  }, [messages]);

  const accessoryLabels = useMemo(
    () =>
      activeRole.character.accessories
        .map((id) => ACCESSORY_META[id]?.label)
        .filter((label): label is string => Boolean(label)),
    [activeRole.character.accessories],
  );

  const showSuggestions = messages.length <= 1 && !busy && !chatError;
  const showHeartsOverlay =
    charState === "affectionate" || playingAnim === "kiss_heart" || isPetting;
  const isKeyboardOrTyping = keyboard.isKeyboardOpen;
  const [gaze, setGaze] = useState({ x: 0, y: .8 });
  function followKey(key: string) {
    const rows = ["1234567890", "ضصثقفغعهخحجچ", "شسیبلاتنمکگ", "ظطزرذدپو", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
    const letter = key.toLowerCase().replace("ي", "ی").replace("ك", "ک");
    const row = rows.findIndex(keys => keys.includes(letter));
    if (row < 0) {
      setGaze({ x: key === "Backspace" ? .95 : 0, y: 1 });
      return;
    }
    const x = rows[row].indexOf(letter) / (rows[row].length - 1);
    setGaze({ x: (x - .5) * 1.85, y: row === 0 ? .36 : .52 + ((row - 1) % 3) * .2 });
  }

  return (
    <>
      <main
        className={`mx-auto flex min-h-0 w-full max-w-[1380px] flex-1 flex-col overflow-hidden px-2 pt-1.5 max-md:pt-safe sm:px-5 md:block md:flex-none md:overflow-visible md:py-3.5 md:pb-4 ${
          keyboard.isKeyboardOpen
            ? "max-md:pb-1.5"
            : "max-md:pb-[calc(0.25rem+env(safe-area-inset-bottom))]"
        }`}
      >
        <div className="flex min-h-0 flex-1 flex-col p-2 sm:p-3 md:block md:flex-none md:p-3.5">
          {/* ================================================================
              MOBILE LAYOUT (< md): Clean Chat-First Shell (no top menu,
              no agent name/personality percentages/accessories/customization)
             ================================================================ */}
          <div className="flex min-h-0 flex-1 flex-col gap-2 md:hidden">
            <button type="button" onClick={resetChat} className="shrink-0 self-start rounded-xl border px-3 py-2 text-xs font-bold" style={{ backgroundColor: "var(--g-header-bg)", borderColor: "var(--g-border)" }}>گفت‌وگوی جدید</button>

          {/* Mobile Middle Scrollable Content (internal scroll only) */}
            <section
              aria-label="پیام‌های گفتگو"
              className="clear-pane flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border"
              style={{
                backgroundColor: "var(--g-messages-pane-bg)",
                borderColor: "var(--g-border)",
              }}
            >

              <div
                ref={mobileScrollRef}
                className="chat-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-3 pb-32"
              >
                {messages.slice(1).map((message) => {
                  const isUser = message.role === "user";
                  const isStreaming =
                    busy &&
                    message.id === lastMessage?.id &&
                    message.role === "assistant";
                  return (
                    <div
                      key={message.id}
                      className={`bubble-in flex ${
                        isUser ? "justify-end" : "justify-start"
                      }`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-6 shadow-md ${
                          isUser
                            ? "rounded-be-sm font-medium"
                            : "rounded-bs-sm border font-medium"
                        }`}
                        style={
                          isUser
                            ? {
                                background: "var(--g-user-bubble-bg)",
                                color: "var(--g-user-bubble-text)",
                              }
                            : {
                                backgroundColor: "var(--g-assistant-bubble)",
                                borderColor: "var(--g-bubble-border)",
                                color: "var(--g-text)",
                              }
                        }
                      >
                        <p
                          className={`whitespace-pre-wrap break-words ${
                            isStreaming ? "typing-caret" : ""
                          }`}
                        >
                          {message.content}
                        </p>
                      </div>
                    </div>
                  );
                })}

                {busy && lastMessage?.role === "user" && (
                  <div className="bubble-in flex items-center gap-2 text-xs">
                    <span className="spinner h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent" />
                    <span style={{ color: "var(--g-text-secondary)" }}>
                      در حال دریافت پاسخ...
                    </span>
                  </div>
                )}

                {chatError && (
                  <div
                    role="alert"
                    className="bubble-in rounded-xl border p-3 text-xs"
                    style={{
                      backgroundColor: "var(--g-chat-error-bg)",
                      borderColor: "var(--g-danger-border)",
                      color: "var(--g-danger-text)",
                    }}
                  >
                    <p className="font-bold">{chatError.message}</p>
                    <button
                      type="button"
                      onClick={() => handleSend(chatError.retryPrompt)}
                      className="mt-2 rounded-lg px-3 py-1.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: "var(--g-cta-bg)",
                        color: "var(--g-cta-text)",
                      }}
                    >
                      تلاش مجدد
                    </button>
                  </div>
                )}
              </div>
            </section>

          <div className="relative z-30 shrink-0 pt-1">
            <div aria-label="نمایش زنده گوریل"
              className={`pointer-events-none absolute bottom-full left-[55px] -translate-x-1/2 -mb-1 transition-[width] duration-200 ${isKeyboardOrTyping ? "w-[122px]" : "w-[164px] sm:w-[184px]"}`}>
              {messages.length === 1 && !isKeyboardOrTyping && (
                <div className="pointer-events-auto absolute bottom-full left-1/2 w-[min(245px,74vw)] -translate-x-[55px]">
                  <GreetingCloud text={activeRole.greeting} />
                </div>
              )}
              <div className="pointer-events-auto relative aspect-square w-full">
                {isDesktop === false && (
                  <GorillaStage
                    ref={mobileStageRef}
                    role={activeRole}
                    onCelebrate={handleGorillaCelebrate}
                    onUserInteraction={handleStageUserInteraction}
                    onPettingChange={handlePettingChange}
                    onWakeUpStart={handleWakeUpStart}
                    onWakeUpComplete={handleWakeUpComplete}
                    isSleeping={isSleeping}
                    typingPeek={isKeyboardOrTyping}
                    typingGlanceX={gaze.x}
                    typingGlanceY={gaze.y}
                    onTickle={() => playTestAnimation("laughing")}
                    zoom={1.08}
                    className="h-full w-full bg-transparent drop-shadow-[0_14px_22px_rgba(0,0,0,0.3)]"
                  />
                )}
                {showHeartsOverlay && <FloatingHeartsOverlay />}
              </div>
            </div>

            {/* Mobile Frosted Composer Bar */}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void handleSend();
              }}
              dir="rtl" className="mr-12 glass-soft relative z-20 flex items-center gap-1.5 rounded-2xl border p-1.5 shadow-lg backdrop-blur-md"
              style={{
                backgroundColor: "var(--g-input-bg)",
                borderColor: "var(--g-border-strong)",
              }}
            >
              <input
                type="text"
                value={input}
                onFocus={() => {
                  setIsMobileInputFocused(true);
                  resetIdleSleepTimer();
                }}
                onBlur={() => setIsMobileInputFocused(false)}
                onChange={(event) => {
                  if (sentReactionActive && event.target.value.trim().length > 0) {
                    setSentReactionActive(false);
                  }
                  const field = event.currentTarget;
                  const cursor = field.selectionStart ?? field.value.length;
                  followKey(field.value.length < input.length ? "Backspace" : field.value.slice(Math.max(0, cursor - 1), cursor));
                  setInput(field.value);
                  resetIdleSleepTimer();
                }}
                placeholder="پیامی بنویس..."
                maxLength={3000}
                aria-label="متن پیام"
                className="min-h-[42px] min-w-0 flex-1 bg-transparent px-2.5 py-2 text-[16px] leading-5 outline-none placeholder:text-[13px] placeholder:opacity-65"
                style={{ color: "var(--g-text)" }}
              />
              {busy ? (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="tg-btn min-h-[42px] w-24 shrink-0 rounded-xl border px-3.5 py-2 text-xs font-bold"
                  style={{
                    backgroundColor: "var(--g-danger-bg)",
                    borderColor: "var(--g-danger-border)",
                    color: "var(--g-danger-text)",
                  }}
                >
                  توقف
                </button>
              ) : (
                <button
                  ref={mobileSendRef}
                  type="submit"
                  disabled={!input.trim()}
                  className="tg-btn group flex min-h-[42px] w-24 justify-center shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-bold disabled:opacity-45"
                  style={{
                    backgroundColor: "var(--g-cta-bg)",
                    color: "var(--g-cta-text)",
                    boxShadow: input.trim()
                      ? "0 6px 16px -4px var(--g-cta-glow)"
                      : "none",
                  }}
                >
                  <SendPaperPlaneIcon className="h-3.5 w-3.5" />
                  <span>ارسال</span>
                </button>
              )}
            </form>
          </div>
        </div>

        {/* ================================================================
            TABLET & LAPTOP LAYOUT (md+):
            RIGHT Column: Chat Workspace + Suggestion Cards + Visual Strip + Composer
            RIGHT Column: Gorilla
           ================================================================ */}
        <div className="hidden md:grid md:h-[calc(100dvh-3.9rem)] md:grid-cols-[min(22%,248px)_minmax(0,1fr)_min(22%,248px)] lg:grid-cols-[270px_minmax(0,1fr)_270px] md:gap-3" dir="rtl">
          {/* ---------------- Main Chat Panel (RIGHT in RTL) ---------------- */}
          <section
            aria-label="گفتگو با دستیار"
            className="col-start-2 row-start-1 clear-pane flex min-h-0 flex-col overflow-hidden rounded-2xl border"
            style={{
              backgroundColor: "var(--g-messages-pane-bg)",
              borderColor: "var(--g-border)",
            }}
          >
            {/* Chat Header */}
            <header
              className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5"
              style={{
                borderColor: "var(--g-border)",
                backgroundColor: "var(--g-header-bg)",
              }}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="tg-btn anim-float grid h-10 w-10 shrink-0 place-items-center rounded-xl border text-lg shadow-sm"
                  style={{
                    borderColor: "var(--g-border-strong)",
                    backgroundColor: "var(--g-assistant-bubble)",
                  }}
                  aria-hidden="true"
                >
                  {profession.icon}
                </span>
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-extrabold sm:text-base">
                    {activeRole.name}
                  </h1>
                  <p
                    className="truncate text-xs font-medium"
                    style={{ color: "var(--g-text-secondary)" }}
                  >
                    {profession.label}
                    {activeRole.tagline ? ` · ${activeRole.tagline}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {(!sessionToken || isPreviewOtpToken(sessionToken)) && (
                  <button
                    type="button"
                    onClick={openAuthModal}
                    className="tg-btn whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-bold"
                    style={{
                      borderColor: "var(--g-border-strong)",
                      backgroundColor: "var(--g-accent-soft)",
                      color: "var(--g-accent-ink)",
                    }}
                  >
                    ورود برای ذخیره گفتگو
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetChat}
                  className="tg-btn whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold"
                  style={{
                    borderColor: "var(--g-border)",
                    backgroundColor: "var(--g-surface-muted)",
                    color: "var(--g-text-secondary)",
                  }}
                >
                  گفتگوی جدید
                </button>
              </div>
            </header>

            {/* Messages Scroll Area */}
            <div
              ref={desktopScrollRef}
              className="chat-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4"
            >
              {messages.slice(1).map((message) => {
                const isUser = message.role === "user";
                const isStreaming =
                  busy &&
                  message.id === lastMessage?.id &&
                  message.role === "assistant";

                return (
                  <div
                    key={message.id}
                    className={`bubble-in flex items-end gap-2.5 ${
                      isUser ? "justify-end" : "justify-start"
                    }`}
                  >
                    {!isUser && (
                      <span
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border text-sm shadow-sm"
                        style={{
                          borderColor: "var(--g-bubble-border)",
                          backgroundColor: "var(--g-assistant-bubble)",
                        }}
                        aria-hidden="true"
                      >
                        🦍
                      </span>
                    )}

                    <div
                      className={`max-w-[78%] rounded-2xl px-4 py-3 text-[13.5px] leading-7 shadow-md ${
                        isUser
                          ? "rounded-be-sm font-medium"
                          : "rounded-bs-sm border font-medium"
                      }`}
                      style={
                        isUser
                          ? {
                              background: "var(--g-user-bubble-bg)",
                              color: "var(--g-user-bubble-text)",
                            }
                          : {
                              backgroundColor: "var(--g-assistant-bubble)",
                              borderColor: "var(--g-bubble-border)",
                              color: "var(--g-text)",
                            }
                      }
                    >
                      <p
                        className={`whitespace-pre-wrap break-words ${
                          isStreaming ? "typing-caret" : ""
                        }`}
                      >
                        {message.content}
                      </p>
                    </div>
                  </div>
                );
              })}

              {busy && lastMessage?.role === "user" && (
                <div className="bubble-in flex items-center gap-2.5">
                  <span
                    className="anim-float grid h-8 w-8 shrink-0 place-items-center rounded-xl border text-sm"
                    style={{
                      borderColor: "var(--g-border-strong)",
                      backgroundColor: "var(--g-accent-soft)",
                    }}
                    aria-hidden="true"
                  >
                    {charState === "affectionate" ? "😘" : "🍌"}
                  </span>
                  <div
                    className="glass-soft flex items-center gap-2.5 rounded-2xl rounded-bs-sm border px-4 py-3 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--g-assistant-bubble)",
                      borderColor: "var(--g-border)",
                      color: "var(--g-text-secondary)",
                    }}
                  >
                    <span
                      className="spinner h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent"
                      aria-hidden="true"
                    />
                    <span>در حال دریافت پاسخ از هوش مصنوعی...</span>
                  </div>
                </div>
              )}

              {chatError && (
                <div
                  role="alert"
                  className="bubble-in glass-soft rounded-2xl border p-4"
                  style={{
                    backgroundColor: "var(--g-chat-error-bg)",
                    borderColor: "var(--g-danger-border)",
                    color: "var(--g-danger-text)",
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 text-base" aria-hidden="true">
                      ⚠️
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-extrabold">
                        خطا در دریافت پاسخ هوش مصنوعی
                      </p>
                      <p className="mt-1 text-xs leading-6">{chatError.message}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSend(chatError.retryPrompt)}
                          className="tg-btn rounded-xl px-3.5 py-2 text-xs font-bold"
                          style={{
                            backgroundColor: "var(--g-cta-bg)",
                            color: "var(--g-cta-text)",
                          }}
                        >
                          تلاش مجدد
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInput(chatError.retryPrompt);
                            setChatError(null);
                            inputRef.current?.focus();
                          }}
                          className="tg-btn rounded-xl border px-3 py-2 text-xs font-semibold"
                          style={{
                            borderColor: "var(--g-danger-border)",
                          }}
                        >
                          بازگردانی متن به کادر پیام
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {cancelNotice && !chatError && (
                <div
                  role="status"
                  className="bubble-in flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                  style={{
                    borderColor: "var(--g-border)",
                    backgroundColor: "var(--g-surface-muted)",
                    color: "var(--g-text-secondary)",
                  }}
                >
                  <span>{cancelNotice}</span>
                  <button
                    type="button"
                    onClick={() => setCancelNotice(null)}
                    className="text-xs font-semibold hover:underline"
                  >
                    بستن
                  </button>
                </div>
              )}

              {/* 3-Card Interactive Suggestion Prompts */}
              {showSuggestions && (
                <div className="mx-auto w-fit py-2">
                  <p
                    className="sr-only"
                    style={{
                      color: "var(--g-text)",
                      backgroundColor: "var(--g-surface-soft)",
                    }}
                  >
                    پیشنهادهای شروع گفتگو:
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {profession.suggestions.slice(0, 3).map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={busy}
                        onClick={() => handleSend(suggestion)}
                        title={suggestion}
                        aria-label={suggestion}
                        className="tg-btn group flex flex-col items-center justify-center size-[72px] gap-0.5 rounded-xl p-1 text-center shadow-sm border transition-transform hover:scale-105 focus-visible:ring-2 disabled:opacity-40 [&_svg]:size-6 [&_svg]:shrink-0"
                        style={{
                          borderColor: "var(--g-border)",
                          backgroundColor: "var(--g-header-bg)",
                          color: "var(--g-text)",
                        }}
                      >
                        <SuggestionIcon text={suggestion} />
                        <span className="line-clamp-3 text-[9px] font-semibold leading-3">
                          {suggestion}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

            </div>

            {/* Input Composer */}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void handleSend();
              }}
              className="shrink-0 border-t px-4 py-3"
              style={{ borderColor: "var(--g-border)" }}
            >
              <div
                className="glass-soft flex items-end gap-2 rounded-2xl border p-1.5 transition focus-within:ring-2 focus-within:ring-[#35D6C8]/40"
                style={{
                  backgroundColor: "var(--g-input-bg)",
                  borderColor: "var(--g-border)",
                }}
              >
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(event) => {
                    if (sentReactionActive && event.target.value.trim().length > 0) {
                      setSentReactionActive(false);
                    }
                    setInput(event.target.value);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={`پیامی برای ${activeRole.name} بنویس...`}
                  maxLength={3000}
                  aria-label="متن پیام"
                  className="max-h-32 min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-sm leading-6 outline-none placeholder:opacity-60"
                  style={{ color: "var(--g-text)" }}
                />

                {busy ? (
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="tg-btn flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-4 text-xs font-bold"
                    style={{
                      backgroundColor: "var(--g-danger-bg)",
                      borderColor: "var(--g-danger-border)",
                      color: "var(--g-danger-text)",
                    }}
                  >
                    توقف
                  </button>
                ) : (
                  <button
                    type="submit"
                    ref={sendButtonRef}
                    disabled={!input.trim()}
                    className="tg-btn group flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45"
                    style={{
                      backgroundColor: "var(--g-cta-bg)",
                      color: "var(--g-cta-text)",
                      boxShadow: input.trim()
                        ? "0 8px 18px -6px var(--g-cta-glow)"
                        : "none",
                    }}
                  >
                    <SendPaperPlaneIcon className="h-4 w-4" />
                    <span>ارسال</span>
                  </button>
                )}
              </div>
            </form>
          </section>

          {/* ---------------- Desktop / Tablet Character Sidebar (RIGHT in RTL) ---------------- */}
          <div className="relative col-start-1 row-start-1 self-end mb-12">
            <GreetingCloud text={activeRole.greeting} />
            {isDesktop === true ? (
              <GorillaStage
                ref={stageRef}
                role={activeRole}
                onCelebrate={handleGorillaCelebrate}
                onUserInteraction={handleStageUserInteraction}
                onPettingChange={handlePettingChange}
                onWakeUpStart={handleWakeUpStart}
                onWakeUpComplete={handleWakeUpComplete}
                isSleeping={isSleeping}
                className="relative mx-auto max-w-[248px] bg-transparent drop-shadow-[0_14px_24px_rgba(0,0,0,0.28)] lg:max-w-[270px]"
              />
            ) : (
              <div className="mx-auto aspect-square max-w-[248px] lg:max-w-[270px]" />
            )}
            {showHeartsOverlay && <FloatingHeartsOverlay />}
          </div>
        </div>
        </div>
      </main>

      {/* Unified Mobile Bottom Dock (houses navigation + Time-of-Day theme switcher) */}
      <MobileBottomDock
        ambientPlaying
        besideComposer
        ariaLabel="منوی اصلی"
        items={[
          {
            id: "chat",
            label: "گفتگو",
            icon: "chat",
            active: true,
            onClick: () =>
              mobileScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" }),
          },
          {
            id: "room",
            label: "ایجنت روم",
            icon: "room",
            href: "/room",
          },
          {
            id: "agents",
            label: "دستیارها",
            icon: "explore",
            href: "/assistants",
          },
          { id: "customize", label: "شخصی‌سازی", icon: "customize", href: `/admin?role=${encodeURIComponent(activeRole.id)}` },
        ]}
      />
    </>
  );
}

export function ChatWorkspace({
  requestedRoleId,
}: {
  requestedRoleId?: string;
}) {
  const { roles, activeRole } = useRoles();
  const keyboard = useMobileKeyboard();

  const effectiveRole = useMemo(() => {
    if (requestedRoleId) {
      const matched = roles.find((role) => role.id === requestedRoleId);
      if (matched) return matched;
    }
    return activeRole;
  }, [requestedRoleId, roles, activeRole]);

  return (
    <div
      className="relative z-10 flex h-dvh flex-col overflow-hidden max-md:fixed max-md:inset-x-0 max-md:top-[var(--mobile-vv-top,0px)] max-md:h-[var(--mobile-vvh,100dvh)] md:block md:h-auto md:min-h-dvh md:overflow-visible"
      style={
        keyboard.isKeyboardOpen && keyboard.viewportHeight > 0
          ? ({
              "--mobile-vvh": `${keyboard.viewportHeight}px`,
              "--mobile-vv-top": `${keyboard.offsetTop}px`,
            } as React.CSSProperties)
          : undefined
      }
    >


      <ChatSession
        key={effectiveRole.id}
        activeRole={effectiveRole}
      />

    </div>
  );
}
