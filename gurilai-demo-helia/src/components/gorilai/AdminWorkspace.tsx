"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AccessoryId,
  AnimationId,
  OutfitId,
  Personality,
  Profession,
  RoleConfig,
} from "@/lib/gorilai/types";
import {
  Check,
  Plus,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { cloneRole, useRoles } from "@/lib/gorilai/roles/store";
import {
  createRoleDraft,
  getProfessionMeta,
  PRESET_ROLES,
} from "@/lib/gorilai/roles/presets";
import { ANIMATION_LIST } from "@/lib/gorilai/animation/registry";
import { animationHoldMs } from "@/lib/gorilai/chat/emotion";
import { ACCESSORY_LIST } from "@/lib/gorilai/character/accessories";
import { OUTFIT_META } from "@/lib/gorilai/character/outfits";
import { ColorSwatchDock, Rack, Tools, compatible, type Look, type SavedStyle } from "./FittingRoom";
import "./fitting.css";
import { AppHeader } from "./AppHeader";
import { AccessoryIcon, MotionStickerIcon, VibeStickerIcon } from "./WardrobeIcons";
import { GorillaStage, type GorillaHandle } from "./GorillaStage";
import { CollectibleCardModal } from "./CollectibleCardModal";
import { RolePortrait } from "./RolePortrait";
import { OceanLink, useOceanWave } from "./PixelLeafTransition";
import { useIdleLife } from "@/hooks/useIdleLife";
import {
  AgentRoomIcon,
  ChatTabIcon,
  CustomizeToolsIcon,
  FloatingHeartsOverlay,
  LiveWaveform,
} from "./AnimatedIcons";
import { UserCharacterCreatorModal } from "./UserCharacterCreatorModal";
import { CreatorStudio } from "./CreatorStudio";

type WardrobeTab = "outfit" | "accessory" | "motion" | "vibe";

interface VibePreset {
  id: string;
  label: string;
  emoji: string;
  subtitle: string;
  color: string;
  previewAnim: AnimationId;
  personality: Personality;
}

const VIBE_PRESETS: VibePreset[] = [
  {
    id: "playful",
    label: "شوخ و باحال",
    emoji: "😄",
    subtitle: "پُر از شوخی و انرژی، اصلاً خشک نیست",
    color: "#F97316",
    previewAnim: "laughing",
    personality: {
      friendliness: 0.85,
      humor: 0.95,
      formality: 0.15,
      energy: 0.85,
      creativity: 0.8,
      empathy: 0.6,
    },
  },
  {
    id: "warm",
    label: "مهربان و رفیق",
    emoji: "🤗",
    subtitle: "گرم و صمیمی، همیشه هواخواه تو",
    color: "#EC4899",
    previewAnim: "kiss_heart",
    personality: {
      friendliness: 0.95,
      humor: 0.55,
      formality: 0.25,
      energy: 0.65,
      creativity: 0.6,
      empathy: 0.95,
    },
  },
  {
    id: "hype",
    label: "پرانرژی",
    emoji: "⚡",
    subtitle: "هیجانی، انگیزه‌بخش و پرشور",
    color: "#10B981",
    previewAnim: "dance",
    personality: {
      friendliness: 0.85,
      humor: 0.65,
      formality: 0.2,
      energy: 1.0,
      creativity: 0.8,
      empathy: 0.65,
    },
  },
  {
    id: "pro",
    label: "جدی و دقیق",
    emoji: "🧠",
    subtitle: "منظم، حرفه‌ای و سر اصل مطلب",
    color: "#3B82F6",
    previewAnim: "thinking",
    personality: {
      friendliness: 0.45,
      humor: 0.15,
      formality: 0.9,
      energy: 0.45,
      creativity: 0.5,
      empathy: 0.4,
    },
  },
  {
    id: "creative",
    label: "خلاق",
    emoji: "🎨",
    subtitle: "ایده‌های تازه و زاویه دید متفاوت",
    color: "#8B5CF6",
    previewAnim: "surprised",
    personality: {
      friendliness: 0.7,
      humor: 0.6,
      formality: 0.3,
      energy: 0.75,
      creativity: 1.0,
      empathy: 0.6,
    },
  },
  {
    id: "chill",
    label: "آروم و خونسرد",
    emoji: "😎",
    subtitle: "راحت، کوتاه و بدون هیاهو",
    color: "#14B8A6",
    previewAnim: "waving",
    personality: {
      friendliness: 0.7,
      humor: 0.45,
      formality: 0.25,
      energy: 0.25,
      creativity: 0.55,
      empathy: 0.75,
    },
  },
];

function detectClosestVibeId(personality: Personality): string | null {
  let bestId: string | null = null;
  let bestDist = Infinity;
  for (const preset of VIBE_PRESETS) {
    const keys: Array<keyof Personality> = [
      "friendliness",
      "humor",
      "formality",
      "energy",
      "creativity",
      "empathy",
    ];
    let dist = 0;
    for (const key of keys) {
      const diff = personality[key] - preset.personality[key];
      dist += diff * diff;
    }
    if (dist < bestDist) {
      bestDist = dist;
      bestId = preset.id;
    }
  }
  return bestDist <= 0.18 ? bestId : null;
}

function buildCustomRoleFromStyle(
  source: RoleConfig,
  name: string,
  look: Look,
): RoleConfig {
  const cleanName = name.trim().slice(0, 80) || source.name || "گوریل من";
  const base = cloneRole(source);
  const now = Date.now();
  return {
    ...base,
    id: `custom-${now}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    isPreset: false,
    linkedCharacterId: undefined,
    characterCategory: "user",
    character: {
      ...base.character,
      outfit: look.outfit,
      fabric: look.fabric,
      accessories: [...look.accessories],
      wardrobeOverride: true,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function AdminWorkspace({
  requestedRoleId,
}: {
  requestedRoleId?: string;
}) {
  const { navigateWithLeaf } = useOceanWave();
  const {
    roles,
    activeRole,
    upsertRole,
    saveAndActivateRole,
    linkCharacterToRole,
    deleteRole,
    resetPresets,
  } = useRoles();

  const initialTarget = useMemo(() => {
    if (requestedRoleId) {
      const found = roles.find((role) => role.id === requestedRoleId);
      if (found) return found;
    }
    return activeRole;
  }, [requestedRoleId, roles, activeRole]);

  const [selectedId, setSelectedId] = useState<string>(() => initialTarget.id);
  const [editedDraft, setEditedDraft] = useState<RoleConfig | null>(null);
  const [studioMode, setStudioMode] = useState(false);
  const [wardrobeTab, setWardrobeTab] = useState<WardrobeTab>("outfit");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [previewStatus, setPreviewStatus] = useState("آماده");
  const [previewAnimId, setPreviewAnimId] = useState<AnimationId>("idle");
  const [userCreatorOpen, setUserCreatorOpen] = useState(false);
  const [profileCardOpen, setProfileCardOpen] = useState(false);

  const previewRef = useRef<GorillaHandle>(null);
  const mobilePreviewRef = useRef<GorillaHandle>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const playOnStages = useCallback(
    (id: AnimationId, options?: { force?: boolean; intensity?: number }) => {
      previewRef.current?.play(id, options);
      mobilePreviewRef.current?.play(id, options);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
  }, []);

  const selectedSource = useMemo(() => {
    return (
      roles.find((role) => role.id === selectedId) ??
      roles.find((role) => role.id === requestedRoleId) ??
      activeRole
    );
  }, [roles, selectedId, requestedRoleId, activeRole]);

  const draft = editedDraft ?? selectedSource;
  const profession = getProfessionMeta(draft.profession);
  const isDirty = editedDraft !== null;
  const activeVibeId = useMemo(
    () => detectClosestVibeId(draft.character.personality),
    [draft.character.personality],
  );

  const wardrobeAnimations = useMemo(
    () => ANIMATION_LIST.filter((anim) => anim.id !== "middle_finger"),
    [],
  );

  function mutateDraft(updater: (current: RoleConfig) => RoleConfig) {
    setEditedDraft((prev) => updater(cloneRole(prev ?? selectedSource)));
    setSaved(null);
  }

  function setField<K extends keyof RoleConfig>(key: K, value: RoleConfig[K]) {
    mutateDraft((current) => ({ ...current, [key]: value }));
  }

  function updateCharacter(patch: Partial<RoleConfig["character"]>) {
    mutateDraft((current) => ({
      ...current,
      character: { ...current.character, ...patch },
    }));
  }

  function setPersonality(key: keyof Personality, value: number) {
    mutateDraft((current) => ({
      ...current,
      character: {
        ...current.character,
        personality: { ...current.character.personality, [key]: value },
      },
    }));
  }

  function resetPersonalityToProfession() {
    const defaults = getProfessionMeta(draft.profession).defaultPersonality;
    updateCharacter({ personality: { ...defaults } });
  }

  function selectRole(role: RoleConfig) {
    setSelectedId(role.id);
    setEditedDraft(null);
    setError(null);
    setSaved(null);
    setPreviewStatus("آماده");
    setPreviewAnimId("idle");
  }

  function handleNewRole() {
    const fresh = createRoleDraft();
    setSelectedId(fresh.id);
    setEditedDraft(fresh);
    setError(null);
    setSaved(null);
    setPreviewStatus("گوریل جدید");
    setPreviewAnimId("waving");
    playOnStages("waving", { force: true, intensity: 1 });
  }

  function handleProfessionChange(next: Profession) {
    const meta = getProfessionMeta(next);
    mutateDraft((current) => ({
      ...current,
      profession: next,
      systemPrompt: meta.defaultPrompt,
      greeting: meta.defaultGreeting,
      tagline: meta.defaultTagline,
      character: {
        ...current.character,
        outfit: meta.defaultOutfit,
        accessories: [...meta.defaultAccessories],
        personality: { ...meta.defaultPersonality },
      },
    }));
    setError(null);
  }

  function toggleAccessory(id: AccessoryId) {
    mutateDraft((current) => {
      const exists = current.character.accessories.includes(id);
      return {
        ...current,
        character: {
          ...current.character,
          wardrobeOverride: true,
          accessories: exists
            ? current.character.accessories.filter((item) => item !== id)
            : compatible(current.character.accessories, id),
        },
      };
    });
  }

  function toggleAnimation(id: AnimationId) {
    mutateDraft((current) => {
      const exists = current.animations.includes(id);
      const next = exists
        ? current.animations.filter((item) => item !== id)
        : [...current.animations, id];
      if (next.length === 0) return current;
      return { ...current, animations: next };
    });
  }

  function setAllAnimations(mode: "all" | "reactions") {
    mutateDraft((current) => ({
      ...current,
      animations:
        mode === "all"
          ? ANIMATION_LIST.map((animation) => animation.id)
          : [
              "idle",
              "listening",
              "thinking",
              "happy",
              "sad",
              "surprised",
              "kiss_heart",
            ],
    }));
  }

  function validate(): RoleConfig | null {
    if (!draft.name.trim()) {
      setError("نام دستیار را وارد کن.");
      return null;
    }
    if (draft.systemPrompt.trim().length < 10) {
      setError("دستور سیستم باید حداقل ۱۰ کاراکتر باشد.");
      return null;
    }
    if (draft.animations.length === 0) {
      setError("حداقل یک انیمیشن مجاز انتخاب کن.");
      return null;
    }
    setError(null);
    return {
      ...cloneRole(draft),
      name: draft.name.trim().slice(0, 80),
      systemPrompt: draft.systemPrompt.trim(),
      greeting: draft.greeting.trim() || profession.defaultGreeting,
      tagline: draft.tagline.trim(),
    };
  }

  function handleSave(): RoleConfig | null {
    const next = validate();
    if (!next) return null;
    const stored = upsertRole(next);
    setSelectedId(stored.id);
    setEditedDraft(null);
    setSaved("ذخیره شد ✓");
    setPreviewStatus("ذخیره شد");
    setPreviewAnimId("happy");
    playOnStages("happy", { force: true });
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => {
      setPreviewStatus("آماده");
      setPreviewAnimId("idle");
    }, 1600);
    return stored;
  }

  function handleUseInChat() {
    const next = validate();
    if (!next) return;
    const activated = saveAndActivateRole(next);
    setEditedDraft(null);
    navigateWithLeaf(`/?role=${encodeURIComponent(activated.id)}`);
  }

  function handleDeleteConfirmed() {
    if (roles.length <= 1) return;
    const remaining = roles.filter((role) => role.id !== draft.id);
    deleteRole(draft.id);
    setEditedDraft(null);
    if (remaining[0]) {
      setSelectedId(remaining[0].id);
    }
  }

  function handleResetConfirmed() {
    resetPresets();
    setEditedDraft(null);
    if (PRESET_ROLES[0]) {
      setSelectedId(PRESET_ROLES[0].id);
    }
    setSaved("همه نقش‌ها به حالت پیش‌فرض بازنشانی شدند.");
  }

  function playPreview(id: AnimationId) {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    playOnStages(id, { force: true, intensity: 1 });
    const label =
      ANIMATION_LIST.find((animation) => animation.id === id)?.label ?? "آماده";
    setPreviewStatus(label);
    setPreviewAnimId(id);
    idleTimer.current = setTimeout(() => {
      setPreviewStatus("آماده");
      setPreviewAnimId("idle");
    }, animationHoldMs(id));
  }

  function handleSaveAsGorilla({
    name,
    look,
    openChat,
  }: {
    name: string;
    look: Look;
    image?: string;
    openChat?: boolean;
  }): RoleConfig {
    const customRole = buildCustomRoleFromStyle(draft, name, look);
    const stored = openChat ? saveAndActivateRole(customRole) : upsertRole(customRole);
    setSelectedId(stored.id);
    setEditedDraft(null);
    setError(null);
    setSaved(`«${stored.name}» ذخیره شد و به لیست دستیارها اضافه شد!`);
    if (openChat) {
      navigateWithLeaf(`/?role=${encodeURIComponent(stored.id)}`);
    } else {
      playPreview("happy");
    }
    return stored;
  }

  function handleChatWithSavedStyle(style: SavedStyle): RoleConfig | null {
    const existing = style.roleId ? roles.find((r) => r.id === style.roleId) : undefined;
    if (existing) {
      const synced = saveAndActivateRole({
        ...cloneRole(existing),
        name: style.name?.trim().slice(0, 80) || existing.name,
        character: {
          ...existing.character,
          outfit: style.outfit,
          fabric: style.fabric,
          accessories: [...style.accessories],
          wardrobeOverride: true,
        },
      });
      setSelectedId(synced.id);
      setEditedDraft(null);
      navigateWithLeaf(`/?role=${encodeURIComponent(synced.id)}`);
      return synced;
    }
    return handleSaveAsGorilla({
      name: style.name || draft.name || "گوریل من",
      look: {
        outfit: style.outfit,
        fabric: style.fabric,
        accessories: style.accessories,
      },
      openChat: true,
    });
  }

  function handleRenameSavedRole(roleId: string, nextName: string) {
    const existing = roles.find((r) => r.id === roleId);
    if (!existing) return;
    upsertRole({ ...cloneRole(existing), name: nextName });
  }

  function handleSelectOutfit(id: OutfitId) {
    updateCharacter({ outfit: id, fabric: undefined, wardrobeOverride: true });
    playPreview("happy");
  }

  function handleSelectMotionInWardrobe(id: AnimationId) {
    if (!draft.animations.includes(id)) {
      mutateDraft((current) => ({
        ...current,
        animations: [...current.animations, id],
      }));
    }
    playPreview(id);
  }

  function handleSelectVibe(preset: VibePreset) {
    updateCharacter({ personality: { ...preset.personality } });
    playPreview(preset.previewAnim);
  }

  const handlePreviewCelebrate = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    playOnStages("dance", { force: true, intensity: 1 });
    setPreviewStatus("رقص و شادی 🎉");
    setPreviewAnimId("dance");
    idleTimer.current = setTimeout(() => {
      setPreviewStatus("آماده");
      setPreviewAnimId("idle");
    }, animationHoldMs("dance"));
  }, [playOnStages]);

  const handleIdleAnimation = useCallback(
    (id: AnimationId, durationMs: number) => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      playOnStages(id, { force: false, intensity: 0.72 });
      idleTimer.current = setTimeout(() => {
        playOnStages("idle", { force: false });
      }, durationMs);
    },
    [playOnStages],
  );

  const idleLife = useIdleLife({
    enabled: !studioMode && !profileCardOpen && previewAnimId === "idle",
    activityKey: `${draft.id}-${wardrobeTab}-${draft.character.outfit}-${draft.character.accessories.join(",")}`,
    onTriggerAnimation: handleIdleAnimation,
  });

  const target = useRef<HTMLDivElement>(null);
  const [compare, setCompare] = useState<Look | null>(null);
  const quiet = false;
  const [change, setChange] = useState(0);
  const [cover, setCover] = useState<RoleConfig | null>(null);
  const wearActionRef = useRef<"dress" | "shy">("dress");
  const visible = compare ? { ...draft, character: { ...draft.character, ...compare, wardrobeOverride: true } } : cover?.id === draft.id && !quiet ? cover : draft;
  function wear(look: Look, animate = true) {
    setCompare(null);
    updateCharacter({ ...look, wardrobeOverride: true });
    const nextAction = look.outfit === "none" ? "shy" : "dress";
    wearActionRef.current = nextAction;
    if (animate && !quiet && !matchMedia("(prefers-reduced-motion: reduce), (update: slow)").matches) {
      setCover(visible);
      setChange((n) => n + 1);
      if (nextAction === "dress") {
        previewRef.current?.dressAction?.("nod");
      }
    } else {
      setCover(null);
      if (nextAction === "shy") {
        previewRef.current?.playShyReaction?.();
      }
    }
  }
  useEffect(() => {
    if (!change) return;
    const isShy = wearActionRef.current === "shy";
    const timer = setTimeout(() => setCover(null), isShy ? 520 : 615);
    const lift = setTimeout(() => {
      if (isShy) {
        previewRef.current?.playShyReaction?.();
      } else if (!quiet) {
        previewRef.current?.dressAction?.("raise_arms");
      }
    }, isShy ? 560 : 710);
    return () => {
      clearTimeout(timer);
      clearTimeout(lift);
    };
  }, [change, quiet]);
  const currentOutfit = OUTFIT_META[visible.character.outfit];

  return (
    <div className="relative z-10 min-h-dvh overflow-x-clip pb-24 lg:pb-12">
      <AppHeader
        action={
          <button
            type="button"
            onClick={handleUseInChat}
            className="tactile-cta min-h-[38px] shrink-0 whitespace-nowrap rounded-2xl px-4 py-1.5 text-xs font-extrabold sm:px-5"
          >
            بریم چت
          </button>
        }
      />

      <main className="mx-auto max-w-[1280px] px-3 pb-4 pt-2 sm:px-6 sm:py-5">
        {/* Compact Game-Hero Avatar Strip + Mini Candy Studio Pill */}
        <div className="fit-topbar mb-1.5 flex items-center gap-2 sm:mb-3 sm:gap-3">
          <div className="fit-role-deck no-scrollbar -mx-3 flex min-w-0 flex-1 items-start gap-2.5 overflow-x-auto px-3 pb-1 pt-0.5 sm:mx-0 sm:gap-3 sm:px-0.5">
            {roles.map((role) => {
              const selected = draft.id === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => selectRole(role)}
                  className="fit-hero-bubble"
                  data-selected={selected ? "true" : "false"}
                  aria-pressed={selected}
                >
                  <span className="fit-hero-ring">
                    <RolePortrait
                      role={role}
                      size={80}
                      className="h-full w-full rounded-full"
                      showRoleBadge={false}
                    />
                    {selected && <i className="fit-hero-dot" aria-hidden="true" />}
                  </span>
                  <span className="fit-hero-name">{role.name}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={handleNewRole}
              aria-label="ساخت گوریل جدید"
              className="fit-hero-bubble is-add"
            >
              <span className="fit-hero-ring">
                <Plus size={18} strokeWidth={2.8} aria-hidden="true" />
              </span>
              <span className="fit-hero-name">جدید</span>
            </button>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={studioMode}
            aria-label="حالت استودیو"
            onClick={() => {
              setCompare(null);
              setStudioMode((prev) => !prev);
            }}
            className="fit-studio-pill shrink-0"
            data-active={studioMode ? "true" : "false"}
          >
            <Sparkles size={13} strokeWidth={2.6} className="fit-studio-spark" aria-hidden="true" />
            <span>استودیو</span>
          </button>
        </div>

        {!studioMode ? (
          /* ================= GAME DRESSING ROOM MODE ================= */
          <div className="fit-room grid grid-cols-1 gap-1.5 lg:grid-cols-[minmax(360px,0.92fr)_minmax(0,1.18fr)] lg:items-start lg:gap-8">
            {/* SIDE 1: Clean Sticky Gorilla Spotlight Stage + Live Color Swatch Dock */}
            <section
              aria-label="صحنه پیش‌نمایش گوریل"
              data-quiet={quiet}
              className="fit-scene sticky top-[56px] z-30 -mx-3 flex shrink-0 flex-col items-center px-3 pb-2 pt-1.5 sm:top-[64px] sm:-mx-6 sm:px-5 lg:top-20 lg:mx-0 lg:px-4 lg:pb-4 lg:pt-3"
            >
              {/* Soft reactive spotlight glow behind gorilla */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-[52%] h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-45 blur-3xl transition-colors duration-500 sm:h-60 sm:w-60 lg:h-80 lg:w-80"
                style={{
                  backgroundColor: draft.character.fabric ?? currentOutfit?.swatch ?? "#35D6C8",
                }}
              />

              {/* Minimal floating nameplate only (zero clutter buttons around the gorilla) */}
              <div className="fit-hud-row relative z-10 flex w-full items-center justify-center">
                <button
                  type="button"
                  onClick={() => setProfileCardOpen(true)}
                  title="مشاهده کارت کلکسیونی"
                  className="fit-hud-name tactile-btn flex max-w-full items-center gap-2 rounded-full px-3.5 py-1 text-center"
                >
                  <h1 className="font-display truncate text-sm font-extrabold leading-tight sm:text-base lg:text-xl">
                    {draft.name || "گوریل بی‌نام"}
                  </h1>
                  {previewAnimId !== "idle" && <LiveWaveform active />}
                  <span className="truncate text-[10.5px] font-bold opacity-75 sm:text-xs">
                    {previewAnimId !== "idle"
                      ? previewStatus
                      : currentOutfit?.label ?? "بدون لباس"}
                  </span>
                </button>
              </div>

              {/* Clean Gorilla Island */}
              <div className="fit-stage-core relative z-20 flex w-full flex-col items-center justify-center">
                <div
                  ref={target}
                  className="fit-target relative flex items-center justify-center"
                >
                  <GorillaStage
                    ref={previewRef}
                    role={visible}
                    onInteractionTap={() => (handlePreviewCelebrate(), true)}
                    celebrationEffects={!quiet}
                    showIsland
                    islandVariant="boutique"
                    trackCursor
                    bubblePlacement="inset"
                    thoughtBubble={idleLife.thought}
                    onCelebrate={handlePreviewCelebrate}
                    className="w-full drop-shadow-[0_14px_24px_rgba(0,0,0,0.22)]"
                  />
                  {!!change && !quiet && (
                    <div key={change} className="fit-curtain" aria-hidden>
                      <i>
                        <b />
                      </i>
                      <i>
                        <b />
                      </i>
                    </div>
                  )}
                  {previewAnimId === "kiss_heart" && <FloatingHeartsOverlay />}
                </div>

                {/* Live Outfit Color Swatch Dock — right under the minimalist wood stage! */}
                {wardrobeTab === "outfit" && (
                  <div className="mt-2 flex w-full justify-center">
                    <ColorSwatchDock
                    outfit={visible.character.outfit}
                    profession={draft.profession}
                    fabric={visible.character.fabric}
                    onChange={(value) => {
                      setCompare(null);
                      updateCharacter({ fabric: value, wardrobeOverride: true });
                    }}
                  />
                  </div>
                )}
              </div>
            </section>

            {/* SIDE 2: Realistic Wooden Wardrobe — flush directly under the live gorilla on mobile */}
            <section
              aria-label="کمد انتخاب ظاهر"
              className="fit-wardrobe-dock relative z-20 flex min-w-0 flex-col overflow-x-clip p-0 lg:min-h-[560px] lg:rounded-[28px] lg:border lg:p-5"
            >
              <div className="flex-1">
                <Rack
                  key={draft.id}
                  role={draft}
                  stage={previewRef}
                  target={target}
                  apply={wear}
                  compare={setCompare}
                  reduced={quiet}
                  changing={!!cover}
                  activeSection={wardrobeTab}
                  onSectionChange={(section) => {
                    setCompare(null);
                    setWardrobeTab(section);
                  }}
                  onSaveAsGorilla={handleSaveAsGorilla}
                  onChatWithSaved={handleChatWithSavedStyle}
                  onRenameSavedRole={handleRenameSavedRole}
                  drawers={{
                    accessory: (
                      <div className="game-cubby-grid grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5">
                        <Tools role={draft} stage={previewRef} />
                        {ACCESSORY_LIST.map((accessory) => {
                          const selected = draft.character.accessories.includes(accessory.id);
                          return (
                            <button
                              key={accessory.id}
                              type="button"
                              onClick={() => toggleAccessory(accessory.id)}
                              aria-pressed={selected}
                              className="game-cubby-slot relative flex min-h-[90px] flex-col items-center justify-center gap-1.5 p-2 text-center sm:min-h-[100px]"
                            >
                              {selected && (
                                <span className="game-coin-check" aria-hidden="true">
                                  <Check size={11} strokeWidth={3.2} />
                                </span>
                              )}
                              <AccessoryIcon id={accessory.id} />
                              <span className="game-cubby-label">{accessory.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    ),
                    motion: (
                      <div className="game-arcade-grid grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                        {wardrobeAnimations.map((animation, index) => {
                          const isPlaying = previewAnimId === animation.id;
                          const isEnabled = draft.animations.includes(animation.id);
                          return (
                            <div
                              key={animation.id}
                              className={`game-arcade-unit fit-tone-${index % 5}`}
                              data-playing={isPlaying ? "true" : "false"}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (idleTimer.current) clearTimeout(idleTimer.current);
                                  handleSelectMotionInWardrobe(animation.id);
                                }}
                                aria-label={`پخش ${animation.label}`}
                                aria-pressed={isPlaying}
                                className="game-keycap"
                              >
                                <span className={`game-keycap-icon${isPlaying ? " is-playing" : ""}`} aria-hidden="true">
                                  <MotionStickerIcon id={animation.id} />
                                  {isPlaying && (
                                    <span className="game-eq-bars" aria-hidden="true">
                                      <i /><i /><i />
                                    </span>
                                  )}
                                </span>
                                <span className="game-keycap-label">{animation.label}</span>
                              </button>
                              <button
                                type="button"
                                className="game-led-switch"
                                aria-label={`${isEnabled ? "غیرفعال کردن" : "فعال کردن"} حرکت ${animation.label}`}
                                aria-pressed={isEnabled}
                                onClick={() => toggleAnimation(animation.id)}
                              >
                                <span className="game-led-dot" aria-hidden="true" />
                                <span>{isEnabled ? "فعال" : "فعال‌سازی"}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ),
                    vibe: (
                      <div className="space-y-3">
                        <div className="game-vibe-grid grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                          {[
                            { id: "kind", label: "مهربان", emoji: "💚", subtitle: "صمیمی و همدل", color: "#14b8a6", previewAnim: "happy" as AnimationId, personality: { ...getProfessionMeta(draft.profession).defaultPersonality, friendliness: 0.9, empathy: 0.9, formality: 0.25, humor: 0.55, energy: 0.65, creativity: 0.7 } },
                            { id: "serious", label: "جدی", emoji: "📘", subtitle: "رسمی و متمرکز", color: "#3b82f6", previewAnim: "thinking" as AnimationId, personality: { ...getProfessionMeta(draft.profession).defaultPersonality, friendliness: 0.45, empathy: 0.6, formality: 0.95, humor: 0.15, energy: 0.4, creativity: 0.55 } },
                            { id: "creative", label: "خلاق", emoji: "✨", subtitle: "کنجکاو و نوآور", color: "#a855f7", previewAnim: "thinking" as AnimationId, personality: { ...getProfessionMeta(draft.profession).defaultPersonality, friendliness: 0.7, empathy: 0.65, formality: 0.35, humor: 0.75, energy: 0.72, creativity: 0.96 } },
                            { id: "calm", label: "آرام", emoji: "🌿", subtitle: "آرام و شنوا", color: "#22c55e", previewAnim: "listening" as AnimationId, personality: { ...getProfessionMeta(draft.profession).defaultPersonality, friendliness: 0.75, empathy: 0.85, formality: 0.45, humor: 0.4, energy: 0.25, creativity: 0.65 } },
                            { id: "energy", label: "پرانرژی", emoji: "⚡", subtitle: "شاد و پرجنب‌وجوش", color: "#f59e0b", previewAnim: "dance" as AnimationId, personality: { ...getProfessionMeta(draft.profession).defaultPersonality, friendliness: 0.8, empathy: 0.65, formality: 0.25, humor: 0.8, energy: 0.98, creativity: 0.75 } },
                          ].map((preset, idx) => {
                            const selected = activeVibeId === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => handleSelectVibe(preset)}
                                data-selected={selected ? "true" : "false"}
                                className={`game-mood-charm relative flex flex-col items-center justify-center gap-1 p-2.5 text-center${idx === 4 ? " col-span-2 sm:col-span-1" : ""}`}
                                style={{ ["--mood-color" as string]: preset.color }}
                              >
                                {selected && (
                                  <span className="game-coin-check" aria-hidden="true">
                                    <Check size={11} strokeWidth={3.2} />
                                  </span>
                                )}
                                <span className="game-mood-gem" aria-hidden="true">
                                  <VibeStickerIcon id={preset.id} />
                                </span>
                                <span className="game-mood-label">{preset.label}</span>
                                <span className="game-mood-sub line-clamp-1">{preset.subtitle}</span>
                                <span className="game-mood-bars" aria-hidden="true">
                                  <span><i style={{ width: `${Math.round(preset.personality.friendliness * 100)}%` }} /></span>
                                  <span><i style={{ width: `${Math.round(preset.personality.energy * 100)}%` }} /></span>
                                  <span><i style={{ width: `${Math.round(preset.personality.creativity * 100)}%` }} /></span>
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="game-nameplate">
                          <span className="game-nameplate-rivet" aria-hidden="true" />
                          <span className="game-nameplate-rivet" aria-hidden="true" />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label htmlFor="wardrobe-gorilla-name" className="game-nameplate-label">
                              اسم گوریل تو
                            </label>
                            <button
                              type="button"
                              className="game-reset-chip"
                              onClick={() => resetPersonalityToProfession()}
                            >
                              <RotateCcw size={12} strokeWidth={2.4} aria-hidden="true" />
                              <span>بازگشت به پیش‌فرض حرفه</span>
                            </button>
                          </div>
                          <input
                            id="wardrobe-gorilla-name"
                            value={draft.name}
                            maxLength={80}
                            onChange={(event) => setField("name", event.target.value)}
                            placeholder="مثلاً کاپیتان موز"
                            className="game-nameplate-input"
                          />
                        </div>
                      </div>
                    ),
                  }}
                />
              </div>

              {/* Clean Single Save Footer */}
              <div
                className="mt-5 flex flex-wrap items-center gap-2 border-t pt-3.5"
                style={{ borderColor: "var(--g-border)" }}
              >
                <button
                  type="button"
                  onClick={handleUseInChat}
                  className="tactile-cta flex min-h-[46px] flex-1 items-center justify-center whitespace-nowrap rounded-2xl px-5 py-2.5 text-sm font-extrabold"
                >
                  ذخیره و بریم چت
                </button>

                {isDirty && (
                  <button
                    type="button"
                    onClick={() => handleSave()}
                    className="tactile-btn min-h-[46px] whitespace-nowrap rounded-2xl border px-4 py-2.5 text-xs font-bold"
                    style={{
                      borderColor: "var(--g-border-strong)",
                      backgroundColor: "var(--g-surface-muted)",
                      color: "var(--g-text)",
                    }}
                  >
                    فقط ذخیره
                  </button>
                )}

                {(error || saved) && (
                  <p
                    className="w-full text-center text-xs font-bold sm:w-auto sm:text-start"
                    style={{
                      color: error
                        ? "var(--g-danger-text)"
                        : "var(--g-accent-ink)",
                    }}
                  >
                    {error ?? saved}
                  </p>
                )}
              </div>
            </section>
          </div>
        ) : (
          <CreatorStudio
            draft={draft}
            rolesCount={roles.length}
            isDirty={isDirty}
            error={error}
            saved={saved}
            previewStatus={previewStatus}
            previewAnimId={previewAnimId}
            activeVibeId={activeVibeId}
            vibePresets={VIBE_PRESETS}
            previewRef={previewRef}
            mobilePreviewRef={mobilePreviewRef}
            onFieldChange={setField}
            onProfessionChange={handleProfessionChange}
            onPersonalityChange={setPersonality}
            onSelectVibe={handleSelectVibe}
            onResetPersonality={resetPersonalityToProfession}
            onSelectOutfit={handleSelectOutfit}
            onFabricChange={(fabric) => updateCharacter({ fabric, wardrobeOverride: true })}
            onToggleAccessory={toggleAccessory}
            onToggleAnimation={toggleAnimation}
            onSetAllAnimations={setAllAnimations}
            onPlayPreview={playPreview}
            onCelebrate={handlePreviewCelebrate}
            onSave={() => {
              handleSave();
            }}
            onUseInChat={handleUseInChat}
            onDelete={handleDeleteConfirmed}
            onResetAll={handleResetConfirmed}
            onOpenPromptCreator={() => setUserCreatorOpen(true)}
            onOpenCard={() => setProfileCardOpen(true)}
          />
        )}
      </main>

      {/* Mobile Bottom Dock */}
      <nav
        aria-label="نوار پایین موبایل"
        className="mobile-no-blur pb-safe fixed inset-x-0 bottom-0 z-40 border-t px-2 pt-1 md:hidden"
        style={{
          backgroundColor: "var(--g-header-bg)",
          borderColor: "var(--g-border)",
        }}
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-1 text-[11px] font-bold">
          <OceanLink
            href="/"
            className="tactile-btn group flex min-h-[44px] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl px-2 py-1"
            style={{ color: "var(--g-text-muted)" }}
          >
            <ChatTabIcon className="h-4 w-4" />
            <span className="font-display">چت</span>
          </OceanLink>
          <OceanLink
            href="/room"
            className="tactile-btn group flex min-h-[44px] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl px-2 py-1"
            style={{ color: "var(--g-text-muted)" }}
          >
            <AgentRoomIcon className="h-4 w-4" />
            <span className="font-display">دورهمی</span>
          </OceanLink>
          <button
            type="button"
            onClick={handleUseInChat}
            className="tactile-btn group flex min-h-[44px] flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl px-2 py-1"
            style={{
              backgroundColor: "var(--g-accent-soft)",
              color: "var(--g-accent-ink)",
            }}
          >
            <CustomizeToolsIcon active className="h-4 w-4" />
            <span className="font-display">بریم چت</span>
          </button>
        </div>
      </nav>

      <UserCharacterCreatorModal
        open={userCreatorOpen}
        role={draft}
        onClose={() => setUserCreatorOpen(false)}
        onSaved={(summary) => {
          linkCharacterToRole(draft.id, summary.id, summary.category);
          setSaved(`کاراکتر سفارشی «${summary.name}» ساخته و متصل شد.`);
        }}
      />

      <CollectibleCardModal
        open={profileCardOpen}
        role={draft}
        onClose={() => setProfileCardOpen(false)}
      />
    </div>
  );
}
