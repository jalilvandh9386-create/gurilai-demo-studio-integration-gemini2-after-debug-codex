"use client";

import { playBananaBurst } from "./banana-burst";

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
import { useSession } from "@/lib/auth/sessionStore";
import { chatsApi, isPreviewOtpToken } from "@/lib/api/backendClient";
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
import { GorillaStage, type GorillaHandle } from "./GorillaStage";
import { MobileBottomDock } from "./MobileBottomDock";
import {
  SendPaperPlaneIcon,
} from "./AnimatedIcons";
import {
  getCachedPreferences,
  savePreferencePatch,
  subscribePreferences,
} from "@/lib/preferences/dbPreferences";
import "./agent-room.css";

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

const ROOM_STATE_LABEL: Record<RoomAgentState, string> = {
  idle: "",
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
  error: "خطا در پاسخ",
};

const ROOM_STATE_ICON: Record<RoomAgentState, string> = {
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
  roleSnapshot?: RoleConfig;
  roleName?: string;
  professionIcon?: string;
  professionLabel?: string;
  outfitSwatch?: string;
  emotionEmoji?: string;
  status?: "streaming" | "done" | "error";
  errorCode?: ChatErrorCode;
  promptForRetry?: string;
}

let roomMsgSeq = 0;
function nextRoomId(prefix = "rm"): string {
  roomMsgSeq += 1;
  return `${prefix}-${Date.now()}-${roomMsgSeq}`;
}

function BranchAgent({ role, selected, status, onToggle, register }: {
  role: RoleConfig;
  selected: boolean;
  status?: AgentStatusRuntime;
  onToggle: () => void;
  register: (instance: GorillaHandle | null) => void;
}) {
  const perch = useRef<HTMLDivElement>(null);
  const stage = useRef<GorillaHandle>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = perch.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={perch} className="branch-agent" data-selected={selected}>
      <div className="branch-limb" aria-hidden="true">
        <i className="branch-leaf branch-leaf-first" />
        <i className="branch-leaf branch-leaf-second" />
        <i className="branch-leaf branch-leaf-third" />
        <i className="branch-leaf branch-leaf-fourth" />
        <i className="branch-leaf branch-leaf-fifth" />
        {selected && <span className="branch-bananas" />}
      </div>
      <div className="branch-rope" aria-hidden="true" />
      <div className="branch-gorilla" inert aria-hidden="true">
        {visible && <GorillaStage ref={instance => { stage.current = instance; register(instance); }} role={role} />}
      </div>
      <button type="button" className="branch-control" aria-pressed={selected} onClick={() => {
        if (!selected) stage.current?.play("waving", { force: true });
        onToggle();
      }}>
        <span>{role.name}{selected && status && (status.customLabel || status.state !== "idle") && (
          <small>{status.customLabel ?? `${ROOM_STATE_ICON[status.state]} ${ROOM_STATE_LABEL[status.state]}`}</small>
        )}</span>
        <span aria-hidden="true">{selected ? "✓" : "+"}</span>
      </button>
    </div>
  );
}

function RoomMessagePortrait({ role }: { role?: RoleConfig }) {
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!frame.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={frame} className="room-message-portrait" inert aria-hidden="true">
      {visible && role && <div className="room-portrait-stage"><GorillaStage role={role} zoom={0.92} /></div>}
    </div>
  );
}

const EMPTY_ROOM_IDS: string[] = [];
const roomListeners = new Set<() => void>();
let cachedRoomParsed: string[] = EMPTY_ROOM_IDS;

function readStoredRoomIds(): string[] {
  const fromPrefs = getCachedPreferences().roomAgentIds;
  if (Array.isArray(fromPrefs) && fromPrefs.length > 0) {
    cachedRoomParsed = fromPrefs;
  }
  return cachedRoomParsed;
}

function getServerRoomIds(): string[] {
  return EMPTY_ROOM_IDS;
}

function subscribeRoomIds(listener: () => void): () => void {
  roomListeners.add(listener);
  const unsubscribePrefs = subscribePreferences((prefs) => {
    cachedRoomParsed = Array.isArray(prefs.roomAgentIds) ? prefs.roomAgentIds : EMPTY_ROOM_IDS;
    listener();
  });
  return () => {
    roomListeners.delete(listener);
    unsubscribePrefs();
  };
}

function writeStoredRoomIds(ids: string[]) {
  cachedRoomParsed = ids;
  savePreferencePatch({ roomAgentIds: ids });
  for (const listener of roomListeners) {
    listener();
  }
}

export function AgentRoomWorkspace() {
  const { roles } = useRoles();
  const { token: sessionToken, updateWallet, openAuthModal } = useSession();

  const storedIds = useSyncExternalStore(
    subscribeRoomIds,
    readStoredRoomIds,
    getServerRoomIds,
  );

  const forestRef = useRef<HTMLElement>(null);
  const forestScrollRef = useRef<HTMLDivElement>(null);
  const scrollForest = (direction: number) => {
    const list = forestScrollRef.current;
    if (!list) return;
    list.scrollBy({
      left: direction * Math.max(100, list.clientWidth * .72),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };
  const [forestWidth, setForestWidth] = useState<number>();
  const resizeForest = (width: number) => {
    setForestWidth(Math.round(Math.min(420, window.innerWidth * .4, Math.max(184, width))));
  };
  useEffect(() => {
    if (forestWidth === undefined) return;
    document.documentElement.style.setProperty("--room-forest-user-width", `${forestWidth}px`);
    return () => {
      document.documentElement.style.removeProperty("--room-forest-user-width");
    };
  }, [forestWidth]);
  const focusForest = () => {
    forestRef.current?.scrollIntoView({ block: "nearest" });
    forestRef.current?.focus({ preventScroll: true });
  };

  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [agentStatuses, setAgentStatuses] = useState<
    Record<string, AgentStatusRuntime>
  >({});

  const stageRefs = useRef<Record<string, GorillaHandle | null>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const sendButtonRef = useRef<HTMLButtonElement>(null);
  const mountedRef = useRef(true);
  const abortMapRef = useRef<Record<string, AbortController>>({});
  const roomConvIdsRef = useRef<Record<string, string>>({});
  const retryRun = useRef<symbol | null>(null);
  const idleTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const eatTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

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
    if (storedIds !== EMPTY_ROOM_IDS) return filtered;
    return roles.slice(0, Math.min(2, roles.length)).map((r) => r.id);
  }, [storedIds, roles]);

  const selectedRoles = useMemo(
    () =>
      validSelectedIds
        .map((id) => roles.find((r) => r.id === id))
        .filter((r): r is RoleConfig => Boolean(r)),
    [validSelectedIds, roles],
  );

  const targetedRoles = selectedRoles;

  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) return;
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
        writeStoredRoomIds(current.filter((item) => item !== id));
      } else {
        writeStoredRoomIds([...current, id]);
      }
    },
    [validSelectedIds],
  );

  const handleResetRoom = useCallback(() => {
    retryRun.current = null;
    roomConvIdsRef.current = {};
    Object.values(abortMapRef.current).forEach((c) => c.abort());
    abortMapRef.current = {};
    Object.values(eatTimersRef.current).forEach(clearTimeout);
    eatTimersRef.current = {};
    setBusy(false);
    setMessages([]);
    setInput("");
    selectedRoles.forEach((role) => {
      setAgentVisual(role.id, "waving", "waving", null, 1);
      scheduleAgentIdle(role.id, 1500);
    });
  }, [scheduleAgentIdle, selectedRoles, setAgentVisual]);

  const handleStopAll = useCallback(() => {
    retryRun.current = null;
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
        setAgentVisual(role.id, "middle_finger", "offended", "اخم و واکنش تند 😠", 1);
      } else if (userSentAffection) {
        setAgentVisual(role.id, "kiss_heart", "affectionate", "بوس و قلب مهربان 😘", 0.95);
      } else {
        setAgentVisual(role.id, "listening", "listening", null, 0.85);
      }

      const controller = new AbortController();
      abortMapRef.current[role.id] = controller;

      eatTimersRef.current[role.id] = setTimeout(
        () => {
          if (!mountedRef.current || controller.signal.aborted || userSentProfanity) {
            return;
          }
          setAgentVisual(role.id, "eating_banana", "eating", null, 1);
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
        let finalReply = "";
        let finalMetaRaw: CharacterMeta | undefined;

        if (sessionToken && !isPreviewOtpToken(sessionToken)) {
          const requestId =
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? `req_${crypto.randomUUID()}`
              : `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

          const data = await chatsApi.send(
            {
              conversationId: roomConvIdsRef.current[role.id],
              agentId: role.id,
              message: promptText,
              requestId,
            },
            sessionToken,
            controller.signal,
          );
          roomConvIdsRef.current[role.id] = data.conversationId;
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
              errBody.error ||
                "امکان دریافت پاسخ از سرویس هوش مصنوعی وجود ندارد.",
            ) as Error & { code?: ChatErrorCode };
            err.code = errBody.code ?? "UPSTREAM_ERROR";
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
                  const err = new Error(
                    event.error || "دریافت پاسخ با خطا متوقف شد.",
                  ) as Error & { code?: ChatErrorCode };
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
              const err = new Error("ارتباط پیش از تکمیل پاسخ قطع شد.") as Error & {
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
              const err = new Error("پاسخ دریافتی معتبر نبود.") as Error & {
                code?: ChatErrorCode;
              };
              err.code = "INVALID_RESPONSE";
              throw err;
            }
            finalReply = data.reply.trim();
            finalMetaRaw = data.character as CharacterMeta | undefined;
          }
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
        const msg =
          error instanceof Error && error.message
            ? error.message
            : "خطا در برقراری ارتباط با سرویس هوش مصنوعی.";

        console.error(
          `[gorilai/room] Agent "${role.id}" request failed [${code}]: ${msg}`,
        );

        if (userSentProfanity) {
          setAgentVisual(
            role.id,
            "middle_finger",
            "offended",
            "اخم و واکنش تند 😠",
            1,
          );
        } else {
          setAgentVisual(role.id, "sad", "error", "خطا در دریافت پاسخ", 0.85);
        }
        scheduleAgentIdle(role.id, 2600);

        setMessages((prev) =>
          prev.map((m) =>
            m.id === placeholderId
              ? {
                  ...m,
                  content: msg,
                  status: "error",
                  errorCode: code,
                  promptForRetry: promptText,
                }
              : m,
          ),
        );
      } finally {
        if (abortMapRef.current[role.id] === controller) delete abortMapRef.current[role.id];
      }
    },
    [scheduleAgentIdle, sessionToken, setAgentVisual, updateWallet],
  );

  const handleSend = useCallback(
    async (forced?: string) => {
      const text = (forced ?? input).trim();
      if (!text || busy || targetedRoles.length === 0) return;
      if (!forced) playBananaBurst(sendButtonRef.current);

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
          roleSnapshot: role,
          roleName: role.name,
          professionIcon: meta.icon,
          professionLabel: meta.label,
          outfitSwatch: outfit?.swatch ?? "#35D6C8",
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
    async () => {
      if (busy || retryRun.current) return;
      const retries = messages.flatMap((message, index) => {
        if (message.status !== "error" || !message.promptForRetry) return [];
        const role = roles.find(candidate => candidate.id === message.roleId) ?? message.roleSnapshot;
        if (!role) return [];
        const userIndex = messages.slice(0, index).findLastIndex(item => item.sender === "user");
        const history: ChatTurn[] = messages.slice(0, Math.max(0, userIndex))
          .filter(item => item.status !== "error" && item.content.trim())
          .slice(-10)
          .map(item => ({
            role: item.sender,
            content: item.sender === "assistant" && item.roleName ? `[${item.roleName}]: ${item.content}` : item.content,
          }));
        return [{ role, history, id: message.id, prompt: message.promptForRetry }];
      });
      if (!retries.length) return;
      const run = Symbol();
      retryRun.current = run;
      setBusy(true);
      try {
        const perAgent = new Map<string, typeof retries>();
        for (const retry of retries) {
          const queue = perAgent.get(retry.role.id) ?? [];
          queue.push(retry);
          perAgent.set(retry.role.id, queue);
        }
        await Promise.allSettled([...perAgent.values()].map(async queue => {
          for (const retry of queue) {
            if (!mountedRef.current || retryRun.current !== run) break;
            setMessages(prev => prev.map(item => item.id === retry.id
              ? { ...item, content: "", status: "streaming", errorCode: undefined }
              : item));
            await querySingleAgent(retry.role, retry.prompt, retry.history, retry.id, selectedRoles);
          }
        }));
      } finally {
        if (retryRun.current === run) {
          retryRun.current = null;
          if (mountedRef.current) setBusy(false);
        }
      }
    },
    [busy, messages, querySingleAgent, roles, selectedRoles],
  );


  return (
    <div className="agent-room relative z-10 min-h-dvh">


      <main className="room-shell">
        <aside ref={forestRef} tabIndex={-1} aria-labelledby="room-forest-title" className="room-forest">
          <h1 id="room-forest-title" className="forest-leaf-title">ایجنت روم</h1>
          <div ref={forestScrollRef} className="forest-scroll">
            {[...selectedRoles, ...roles.filter(role => !validSelectedIds.includes(role.id))].map(role => (
              <BranchAgent key={role.id} role={role} selected={validSelectedIds.includes(role.id)}
                status={agentStatuses[role.id]}
                register={instance => { stageRefs.current[role.id] = instance; }}
                onToggle={() => toggleRoleInRoom(role.id)} />
            ))}
          </div>
          <div className="forest-footer">
            <button type="button" onClick={() => scrollForest(-1)} aria-label="دستیارهای بعدی">‹</button>
            <span>{selectedRoles.length.toLocaleString("fa-IR")} دستیار فعال</span>
            <button type="button" onClick={() => scrollForest(1)} aria-label="دستیارهای قبلی">›</button>
          </div>
        </aside>
        <div className="forest-resize" role="separator" aria-label="تغییر عرض پنل دستیارها"
          aria-orientation="vertical" aria-valuemin={184} aria-valuemax={420} aria-valuenow={forestWidth ?? 240}
          tabIndex={0}
          onPointerDown={event => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
            resizeForest(window.innerWidth - event.clientX);
          }}
          onKeyDown={event => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            resizeForest((forestRef.current?.offsetWidth ?? 240) + (event.key === "ArrowLeft" ? 16 : -16));
          }} />
        <div className="room-frame">
          <div className="room-actions flex flex-wrap items-center gap-2">
              {(!sessionToken || isPreviewOtpToken(sessionToken)) && (
                <button
                  type="button"
                  onClick={openAuthModal}
                  className="tg-btn min-h-[40px] whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-bold"
                  style={{
                    borderColor: "var(--g-border-strong)",
                    backgroundColor: "var(--g-accent-soft)",
                    color: "var(--g-accent-ink)",
                  }}
                >
                  ورود برای ذخیره پیام‌ها در دیتابیس
                </button>
              )}
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleResetRoom}
                  className="tg-btn min-h-[40px] whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold"
                  style={{
                    borderColor: "var(--g-border)",
                    backgroundColor: "var(--g-surface-muted)",
                    color: "var(--g-text-secondary)",
                  }}
                >
                  پاک کردن گفتگو
                </button>
              )}
          </div>

          {selectedRoles.length === 1 && (
            <div
              className="room-single-notice flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs"
              style={{
                borderColor: "var(--g-border-strong)",
                backgroundColor: "var(--g-accent-soft)",
                color: "var(--g-accent-ink)",
              }}
            >
              <span className="font-semibold">
                اکنون فقط ۱ دستیار در اتاق است؛ برای گفتگوی چنددستیاره یک یا چند دستیار دیگر اضافه کن.
              </span>
              <button
                type="button"
                onClick={focusForest}
                className="tg-btn min-h-[36px] whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-extrabold"
                style={{
                  backgroundColor: "var(--g-cta-bg)",
                  color: "var(--g-cta-text)",
                }}
              >
                افزودن دستیار
              </button>
            </div>
          )}

          <div className="room-layout">
          {/* ROOM CONVERSATION FEED + COMPOSER */}
          <section
            aria-label="گفتگوی گروهی با دستیارها"
            className="room-conversation room-panel"
            style={{
              borderColor: "var(--g-border)",
            }}
          >
            <div className={`room-conversation-header room-guide${messages.length ? " hidden md:block" : ""}`}>
              <div className="room-guide-copy">
                <p>
                  {selectedRoles.length
                    ? `سؤالت را بنویس تا ${selectedRoles.length.toLocaleString("fa-IR")} دستیار انتخاب‌شده ${selectedRoles.length > 1 ? "هم‌زمان " : ""}با استایل و شخصیت خودشان پاسخ دهند!`
                    : "برای شروع گفتگو یک دستیار انتخاب کن."}
                </p>
                <p>می‌توانی دستیارهای ساخته‌شده در استودیو یا دستیارهای پیش‌فرض را کنار هم بگذاری و نظرشان را مقایسه کنی.</p>
              </div>
            </div>
            <div ref={scrollRef} className="room-messages chat-scroll space-y-3.5 p-3 sm:p-5">
              {(
                messages.map((msg) => {
                  const isUser = msg.sender === "user";
                  if (isUser) {
                    return (
                      <div key={msg.id} className="bubble-in flex justify-end">
                        <div
                          className="max-w-[86%] rounded-2xl rounded-be-sm px-4 py-2.5 text-xs font-medium leading-6 shadow-sm sm:max-w-[74%] sm:text-[13.5px] sm:leading-7"
                          style={{
                            background: "var(--g-user-bubble-bg)",
                            color: "var(--g-user-bubble-text)",
                          }}
                        >
                          <p className="whitespace-pre-wrap break-words">
                            {msg.content}
                          </p>
                        </div>
                      </div>
                    );
                  }

                  const isError = msg.status === "error";
                  const isStreaming = msg.status === "streaming";
                  return (
                    <div
                      key={msg.id}
                      className="bubble-in flex items-start gap-2.5"
                    >
                      <RoomMessagePortrait role={msg.roleSnapshot ?? roles.find(role => role.id === msg.roleId)} />

                      <div
                        className="min-w-0 max-w-[88%] flex-1 rounded-2xl rounded-bs-sm border px-3.5 py-2.5 shadow-md sm:max-w-[82%] sm:px-4 sm:py-3"
                        style={{
                          backgroundColor: isError
                            ? "var(--g-chat-error-bg)"
                            : "var(--g-assistant-bubble)",
                          borderColor: isError
                            ? "var(--g-danger-border)"
                            : "var(--g-bubble-border)",
                          color: isError
                            ? "var(--g-danger-text)"
                            : "var(--g-text)",
                        }}
                      >
                        <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20"
                              style={{
                                backgroundColor: msg.outfitSwatch ?? "#35D6C8",
                              }}
                              aria-hidden="true"
                            />
                            <span
                              className="truncate font-extrabold"
                              style={{
                                color: isError
                                  ? "var(--g-danger-text)"
                                  : "var(--g-accent-ink)",
                              }}
                            >
                              {msg.roleName}
                            </span>
                            {msg.professionLabel && (
                              <span
                                className="hidden truncate sm:inline"
                                style={{ color: "var(--g-text-muted)" }}
                              >
                                · {msg.professionLabel}
                              </span>
                            )}
                          </div>
                          {msg.emotionEmoji && (
                            <span aria-hidden="true">{msg.emotionEmoji}</span>
                          )}
                        </div>

                        {isStreaming && !msg.content ? (
                          <div className="flex items-center gap-2 py-1 text-xs">
                            <span
                              className="spinner h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent"
                              aria-hidden="true"
                            />
                            <span style={{ color: "var(--g-text-secondary)" }}>
                              در حال آماده‌سازی پاسخ...
                            </span>
                          </div>
                        ) : (
                          <p
                            className={`whitespace-pre-wrap break-words text-xs leading-6 sm:text-[13.5px] sm:leading-7 ${
                              isStreaming ? "typing-caret" : ""
                            }`}
                          >
                            {msg.content}
                          </p>
                        )}

                        {isError && msg.promptForRetry && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRetryCard()}
                            className="tg-btn mt-2.5 min-h-[36px] rounded-xl px-3 py-1.5 text-[11px] font-bold disabled:opacity-45"
                            style={{
                              backgroundColor: "var(--g-cta-bg)",
                              color: "var(--g-cta-text)",
                            }}
                          >
                            تلاش مجدد برای همهٔ پاسخ‌های ناموفق
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Room Input Composer */}
            <div className="room-sea-menu">
              <MobileBottomDock
                ambientPlaying
                ariaLabel="منوی اصلی"
                items={[
                  {
                    id: "chat",
                    label: "گفتگو",
                    icon: "chat",
                    href: "/",
                  },
                  {
                    id: "room",
                    label: "ایجنت روم",
                    icon: "room",
                    active: true,
                    onClick: () => window.scrollTo({ top: 0, behavior: "smooth" }),
                  },
                  {
                    id: "agents",
                    label: "دستیارها",
                    icon: "explore",
                    href: "/assistants",
                  },
                  {
                    id: "customize",
                    label: "شخصی‌سازی",
                    icon: "customize",
                    href: "/admin",
                  },
                ]}
              />
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void handleSend();
              }}
              className="room-composer shrink-0 pt-2"
            >
              <div
                className="flex items-center gap-1.5 rounded-2xl border p-1.5"
                style={{
                  backgroundColor: "#fff",
                  borderColor: "var(--g-border-strong)",
                }}
              >
                <input
                  type="text"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={`سؤال از ${selectedRoles.length.toLocaleString("fa-IR")} دستیار در اتاق…`}
                  maxLength={3000}
                  aria-label="متن سؤال برای ایجنت روم"
                  className="min-h-[44px] min-w-0 flex-1 bg-transparent px-2.5 py-2 text-base outline-none placeholder:opacity-65"
                  style={{ color: "#143747" }}
                />

                {busy ? (
                  <button
                    type="button"
                    onClick={handleStopAll}
                    className="tg-btn min-h-[42px] shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-bold"
                    style={{
                      backgroundColor: "var(--g-danger-bg)",
                      borderColor: "var(--g-danger-border)",
                      color: "var(--g-danger-text)",
                    }}
                  >
                    توقف همه
                  </button>
                ) : (
                  <button
                    type="submit"
                    ref={sendButtonRef}
                    disabled={!input.trim() || targetedRoles.length === 0}
                    className="tg-btn group flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-bold disabled:opacity-45"
                    style={{
                      backgroundColor: "var(--g-cta-bg)",
                      color: "var(--g-cta-text)",
                      boxShadow: input.trim()
                        ? "0 6px 16px -4px var(--g-cta-glow)"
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
          </div>
        </div>
      </main>


    </div>
  );
}
