"use client";

import { useCallback, useMemo, useState, type RefObject } from "react";
import {
  Check,
  Clapperboard,
  Lightbulb,
  Palette,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Wand2,
} from "lucide-react";
import type {
  AccessoryId,
  AnimationId,
  OutfitId,
  Personality,
  Profession,
  RoleConfig,
} from "@/lib/gorilai/types";
import {
  getProfessionMeta,
  PROFESSION_LIST,
} from "@/lib/gorilai/roles/presets";
import { ANIMATION_LIST } from "@/lib/gorilai/animation/registry";
import { PERSONALITY_TRAITS } from "@/lib/gorilai/chat/personality";
import { ACCESSORY_LIST } from "@/lib/gorilai/character/accessories";
import { OUTFIT_LIST, OUTFIT_META } from "@/lib/gorilai/character/outfits";
import { ColorSwatchDock, Shirt } from "./FittingRoom";
import { GorillaStage, type GorillaHandle } from "./GorillaStage";
import { OceanLink } from "./PixelLeafTransition";
import {
  AccessoryIcon,
  MotionStickerIcon,
  VibeStickerIcon,
} from "./WardrobeIcons";
import {
  FloatingHeartsOverlay,
  LiveWaveform,
  TRAIT_VISUALS,
  TraitIcon,
} from "./AnimatedIcons";

export type StudioRoomId = "vibe" | "look" | "moves" | "brain";
type LightPresetId = "theme" | "tropical" | "lagoon" | "sunset";

export interface StudioVibePreset {
  id: string;
  label: string;
  emoji: string;
  subtitle: string;
  color: string;
  previewAnim: AnimationId;
  personality: Personality;
}

const STUDIO_CHANNELS: Array<{
  id: StudioRoomId;
  code: string;
  label: string;
  emoji: string;
  color: string;
  lip: string;
}> = [
  {
    id: "vibe",
    code: "CH 1",
    label: "شخصیت",
    emoji: "🎛️",
    color: "var(--g-coral, #ff7a59)",
    lip: "color-mix(in srgb, var(--g-coral, #ff7a59) 72%, #1e1b2e)",
  },
  {
    id: "look",
    code: "CH 2",
    label: "رخت‌کن",
    emoji: "👕",
    color: "var(--g-teal, #0d9488)",
    lip: "color-mix(in srgb, var(--g-teal, #0d9488) 72%, #091d24)",
  },
  {
    id: "moves",
    code: "CH 3",
    label: "اکشن‌ها",
    emoji: "🎬",
    color: "var(--g-aqua, #20b7ec)",
    lip: "color-mix(in srgb, var(--g-aqua, #20b7ec) 72%, #0e2438)",
  },
  {
    id: "brain",
    code: "CH 4",
    label: "اسکریپت",
    emoji: "🎙️",
    color: "#8B5CF6",
    lip: "#5B21B6",
  },
];

const LIGHT_RIGS: Array<{
  id: LightPresetId;
  label: string;
  keyColor: string;
  rimColor: string;
  boothBg: string;
  swatch: string;
}> = [
  {
    id: "theme",
    label: "همرنگ تم",
    keyColor: "var(--g-warm, #ffd43b)",
    rimColor: "var(--g-teal, #2dd4bf)",
    boothBg: "color-mix(in srgb, var(--g-deep, #0e2c49) 82%, var(--g-teal, #0284c7))",
    swatch: "var(--g-aqua, #20b7ec)",
  },
  {
    id: "tropical",
    label: "طلایی جنگل",
    keyColor: "#FFD43B",
    rimColor: "#2DD4BF",
    boothBg: "#11282b",
    swatch: "#FBBF24",
  },
  {
    id: "lagoon",
    label: "نئون لاگون",
    keyColor: "#38BDF8",
    rimColor: "#FF7A59",
    boothBg: "#0f2234",
    swatch: "#38BDF8",
  },
  {
    id: "sunset",
    label: "غروب استوایی",
    keyColor: "#FB923C",
    rimColor: "#F472B6",
    boothBg: "#261724",
    swatch: "#F97316",
  },
];

const VIBE_ICON_MAP: Record<string, string> = {
  playful: "energy",
  warm: "kind",
  hype: "energy",
  pro: "serious",
  creative: "creative",
  chill: "calm",
};

const GREETING_STARTERS = [
  "سلام رفیق! پایه‌ای بریم سراغ یه گپ باحال؟",
  "هی! من اینجام، هرچی تو سرته رو بریز رو دایره.",
  "چطوری قهرمان؟ بگو از کجا شروع کنیم!",
  "آها، اومدی! امروز چه ماموریتی داریم؟",
];

let sharedAudioCtx: AudioContext | null = null;

function playStudioSfx(kind: "clap" | "switch" | "pad", enabled: boolean) {
  if (!enabled || typeof window === "undefined") return;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtor();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const now = ctx.currentTime;

    if (kind === "clap") {
      // Crisp wooden clapperboard double-snap
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.065);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.075);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "square";
      osc2.frequency.setValueAtTime(1100, now + 0.012);
      osc2.frequency.exponentialRampToValueAtTime(240, now + 0.05);
      gain2.gain.setValueAtTime(0.07, now + 0.012);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.012);
      osc2.stop(now + 0.06);
      return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(kind === "pad" ? 540 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(
      kind === "pad" ? 720 : 510,
      now + 0.04,
    );
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  } catch {
    // Ignore audio context restrictions gracefully
  }
}

interface CreatorStudioProps {
  draft: RoleConfig;
  rolesCount: number;
  isDirty: boolean;
  error: string | null;
  saved: string | null;
  previewStatus: string;
  previewAnimId: AnimationId;
  activeVibeId: string | null;
  vibePresets: StudioVibePreset[];
  previewRef: RefObject<GorillaHandle | null>;
  mobilePreviewRef: RefObject<GorillaHandle | null>;
  onFieldChange: <K extends keyof RoleConfig>(key: K, value: RoleConfig[K]) => void;
  onProfessionChange: (next: Profession) => void;
  onPersonalityChange: (key: keyof Personality, value: number) => void;
  onSelectVibe: (preset: StudioVibePreset) => void;
  onResetPersonality: () => void;
  onSelectOutfit: (id: OutfitId) => void;
  onFabricChange: (fabric?: string) => void;
  onToggleAccessory: (id: AccessoryId) => void;
  onToggleAnimation: (id: AnimationId) => void;
  onSetAllAnimations: (mode: "all" | "reactions") => void;
  onPlayPreview: (id: AnimationId) => void;
  onCelebrate: () => void;
  onSave: () => void;
  onUseInChat: () => void;
  onDelete: () => void;
  onResetAll: () => void;
  onOpenPromptCreator: () => void;
  onOpenCard: () => void;
}

export function CreatorStudio({
  draft,
  rolesCount,
  isDirty,
  error,
  saved,
  previewStatus,
  previewAnimId,
  activeVibeId,
  vibePresets,
  previewRef,
  mobilePreviewRef,
  onFieldChange,
  onProfessionChange,
  onPersonalityChange,
  onSelectVibe,
  onResetPersonality,
  onSelectOutfit,
  onFabricChange,
  onToggleAccessory,
  onToggleAnimation,
  onSetAllAnimations,
  onPlayPreview,
  onCelebrate,
  onSave,
  onUseInChat,
  onDelete,
  onResetAll,
  onOpenPromptCreator,
  onOpenCard,
}: CreatorStudioProps) {
  const [channel, setChannel] = useState<StudioRoomId>("vibe");
  const [lightId, setLightId] = useState<LightPresetId>("theme");
  const [takeNumber, setTakeNumber] = useState(1);
  const [soundOn, setSoundOn] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const profession = useMemo(
    () => getProfessionMeta(draft.profession),
    [draft.profession],
  );
  const currentOutfit = OUTFIT_META[draft.character.outfit];
  const activeChannel =
    STUDIO_CHANNELS.find((c) => c.id === channel) ?? STUDIO_CHANNELS[0];
  const activeLight =
    LIGHT_RIGS.find((l) => l.id === lightId) ?? LIGHT_RIGS[0];

  const studioMotions = useMemo(
    () =>
      ANIMATION_LIST.filter(
        (a) => a.id !== "middle_finger" && a.id !== "idle",
      ),
    [],
  );

  const isOnAir = previewAnimId !== "idle";

  const triggerStageAction = useCallback(
    (forcedAnim?: AnimationId) => {
      setTakeNumber((n) => (n >= 99 ? 1 : n + 1));
      playStudioSfx("clap", soundOn);

      if (forcedAnim) {
        onPlayPreview(forcedAnim);
      } else {
        const enabled = studioMotions.filter((m) =>
          draft.animations.includes(m.id),
        );
        const pool = enabled.length > 0 ? enabled : studioMotions;
        const other = pool.filter((m) => m.id !== previewAnimId);
        const pick = other[Math.floor(Math.random() * other.length)] ?? pool[0];
        if (pick) onPlayPreview(pick.id);
      }
    },
    [draft.animations, onPlayPreview, previewAnimId, soundOn, studioMotions],
  );

  const cycleLightPreset = useCallback(() => {
    playStudioSfx("switch", soundOn);
    setLightId((prev) => {
      const idx = LIGHT_RIGS.findIndex((l) => l.id === prev);
      return LIGHT_RIGS[(idx + 1) % LIGHT_RIGS.length].id;
    });
  }, [soundOn]);

  const takeLabel = `برداشت ${String(takeNumber).padStart(2, "0")}`;

  return (
    <div className="gstudio-root">
      {/* ================= MOBILE STICKY COMPACT SOUNDSTAGE + CONSOLE SWITCHER ================= */}
      <div className="gstudio-mobile-dock lg:hidden">
        <div
          className="gstudio-mini-booth"
          style={
            {
              "--key-light": activeLight.keyColor,
              "--rim-light": activeLight.rimColor,
              "--booth-bg": activeLight.boothBg,
            } as React.CSSProperties
          }
        >
          <div className="gstudio-mini-beam" aria-hidden="true" />
          <div className="gstudio-mini-avatar">
            <GorillaStage
              ref={mobilePreviewRef}
              role={draft}
              zoom={1.16}
              allowDrag={false}
              showIsland
              islandVariant="mini"
              onCelebrate={onCelebrate}
              className="h-full w-full drop-shadow-[0_6px_12px_rgba(0,0,0,0.34)]"
            />
            {previewAnimId === "kiss_heart" && <FloatingHeartsOverlay />}
          </div>

          <div className="relative z-10 min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span
                className="gstudio-onair-pill"
                data-live={isOnAir ? "true" : "false"}
              >
                <i aria-hidden="true" />
                <span>{isOnAir ? "در حال ضبط" : "آماده"}</span>
              </span>
              <span className="gstudio-take-tag">{takeLabel}</span>
            </div>

            <div className="mt-1 flex items-center gap-1.5">
              <h2 className="font-display truncate text-[14px] font-black text-white">
                {draft.name || "گوریل بی‌نام"}
              </h2>
              {isOnAir && <LiveWaveform active />}
            </div>

            <div className="mt-1.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={cycleLightPreset}
                aria-label={`تغییر نور صحنه (${activeLight.label})`}
                className="gstudio-mini-tool"
              >
                <Lightbulb size={12} strokeWidth={2.5} aria-hidden="true" />
                <span>نور: {activeLight.label}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playStudioSfx("switch", soundOn);
                  onOpenPromptCreator();
                }}
                aria-label="ساخت جادویی با پرامپت"
                className="gstudio-mini-magic"
              >
                <Wand2 size={11} strokeWidth={2.6} aria-hidden="true" />
                <span>جادو</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenCard}
            aria-label="کارت کلکسیونی"
            className="gstudio-booth-badge-btn"
          >
            <span aria-hidden="true">🃏</span>
          </button>
        </div>

        {/* Mobile Console Channel Selector */}
        <nav
          role="tablist"
          aria-label="کانال‌های کنسول استودیو"
          className="mt-2 grid grid-cols-4 gap-1.5"
        >
          {STUDIO_CHANNELS.map((ch) => {
            const active = channel === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  playStudioSfx("switch", soundOn);
                  setChannel(ch.id);
                }}
                className="gstudio-ch-btn is-mobile"
                data-active={active ? "true" : "false"}
                style={
                  {
                    "--ch-color": ch.color,
                    "--ch-lip": ch.lip,
                  } as React.CSSProperties
                }
              >
                <span className="gstudio-ch-led" aria-hidden="true" />
                <span className="text-base leading-none" aria-hidden="true">
                  {ch.emoji}
                </span>
                <span className="font-display truncate text-[11px] font-black">
                  {ch.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ================= DESKTOP: REAL PHYSICAL SOUNDSTAGE BOOTH + PRODUCER MIXING CONSOLE ================= */}
      <div className="grid gap-5 lg:grid-cols-[minmax(370px,0.92fr)_minmax(0,1.18fr)] lg:items-start lg:gap-7">
        {/* ZONE 1: PHYSICAL WOOD-TRIMMED SOUNDSTAGE BOOTH (Desktop Sticky) */}
        <aside className="hidden lg:sticky lg:top-20 lg:block lg:self-start">
          <div
            className="gstudio-booth"
            data-live={isOnAir ? "true" : "false"}
            style={
              {
                "--key-light": activeLight.keyColor,
                "--rim-light": activeLight.rimColor,
                "--booth-bg": activeLight.boothBg,
              } as React.CSSProperties
            }
          >
            {/* Top Wooden Cornice Frame (matches Armoire carpentry!) */}
            <div className="gstudio-cornice" aria-hidden="true">
              <span className="gstudio-cornice-cap" />
              <span className="gstudio-cornice-lip" />
            </div>

            <div className="gstudio-booth-cabinet">
              {/* Top Lintel Bar: Backlit ON AIR Sign + Take Slate */}
              <div className="gstudio-booth-lintel">
                <div
                  className="gstudio-onair-sign"
                  data-live={isOnAir ? "true" : "false"}
                >
                  <span className="gstudio-onair-bulb" aria-hidden="true" />
                  <span className="font-display text-xs font-black tracking-wide">
                    {isOnAir ? `در حال ضبط · ${previewStatus}` : "آماده روی صحنه"}
                  </span>
                  <LiveWaveform active={isOnAir} />
                </div>

                <div className="flex items-center gap-2">
                  <span className="gstudio-take-slate tabular-nums">
                    {takeLabel}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenCard}
                    title="کارت کلکسیونی"
                    aria-label="کارت کلکسیونی"
                    className="gstudio-brass-btn"
                  >
                    <span aria-hidden="true">🃏</span>
                  </button>
                </div>
              </div>

              {/* Soundstage Interior */}
              <div className="gstudio-stage-bay">
                {/* Acoustic Foam + Wood Slat Wall Texture */}
                <div className="gstudio-acoustic-wall" aria-hidden="true" />

                {/* Brushed Brass Overhead Lighting Truss + 2 Physical Barn-Door Spotlights */}
                <div className="gstudio-rig-truss" aria-hidden="true">
                  <span className="gstudio-truss-bar" />
                  <div className="gstudio-spot gstudio-spot-left">
                    <span className="gstudio-spot-yoke" />
                    <span className="gstudio-spot-can" />
                    <span className="gstudio-spot-lens" />
                    <span className="gstudio-beam-cone gstudio-beam-cone-left" />
                  </div>
                  <div className="gstudio-spot gstudio-spot-right">
                    <span className="gstudio-spot-yoke" />
                    <span className="gstudio-spot-can" />
                    <span className="gstudio-spot-lens" />
                    <span className="gstudio-beam-cone gstudio-beam-cone-right" />
                  </div>
                </div>

                {/* Suspended Studio Condenser Boom Mic (clickable!) */}
                <button
                  type="button"
                  onClick={() => {
                    playStudioSfx("pad", soundOn);
                    onPlayPreview("waving");
                  }}
                  title="تست میکروفون استودیو"
                  aria-label="تست میکروفون استودیو"
                  className="gstudio-boom-mic"
                  data-active={isOnAir ? "true" : "false"}
                >
                  <svg viewBox="0 0 74 92" fill="none">
                    <path
                      d="M54 0v18L28 38"
                      stroke="#78716c"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                    <circle cx="54" cy="18" r="4" fill="#d6b26f" stroke="#451a03" strokeWidth="1.5" />
                    {/* Shock mount ring */}
                    <ellipse
                      cx="24"
                      cy="45"
                      rx="11"
                      ry="6"
                      transform="rotate(-22 24 45)"
                      stroke="#a8a29e"
                      strokeWidth="2.2"
                    />
                    {/* Condenser mic capsule */}
                    <g transform="rotate(-22 24 45)">
                      <rect
                        x="17"
                        y="32"
                        width="14"
                        height="26"
                        rx="7"
                        fill="#334155"
                        stroke="#cbd5e1"
                        strokeWidth="1.6"
                      />
                      <rect x="19" y="34" width="10" height="11" rx="5" fill="#94a3b8" />
                      <path d="M20 38h8M20 41h8" stroke="#1e293b" strokeWidth="1.2" />
                      <circle cx="24" cy="51" r="1.8" fill="#10b981" />
                    </g>
                    {/* Pop filter */}
                    <circle
                      cx="35"
                      cy="57"
                      r="9.5"
                      fill="rgba(15, 23, 42, 0.72)"
                      stroke="#64748b"
                      strokeWidth="2"
                    />
                    <path
                      d="M27 57h16M29 53h12M29 61h12"
                      stroke="#475569"
                      strokeWidth="0.9"
                    />
                  </svg>
                </button>

                {/* Floor Pool & Gorilla on Minimalist Tropical Disc */}
                <div className="gstudio-stage-floor" aria-hidden="true" />
                <div className="gstudio-floor-spotlight" aria-hidden="true" />

                <div className="relative z-10 mx-auto mt-3 flex w-full max-w-[264px] flex-col items-center">
                  <GorillaStage
                    ref={previewRef}
                    role={draft}
                    showIsland
                    onCelebrate={onCelebrate}
                    className="w-full drop-shadow-[0_14px_20px_rgba(0,0,0,0.42)]"
                  />
                  {previewAnimId === "kiss_heart" && <FloatingHeartsOverlay />}
                </div>

                {/* Lighting Gel Rig Bar on Floor Edge */}
                <div
                  className="gstudio-light-rack"
                  role="group"
                  aria-label="نورپردازی صحنه استودیو"
                >
                  <span className="gstudio-light-rack-label">
                    <Lightbulb size={12} strokeWidth={2.5} aria-hidden="true" />
                    <span>نور صحنه</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {LIGHT_RIGS.map((rig) => {
                      const selected = lightId === rig.id;
                      return (
                        <button
                          key={rig.id}
                          type="button"
                          onClick={() => {
                            playStudioSfx("switch", soundOn);
                            setLightId(rig.id);
                          }}
                          title={rig.label}
                          aria-label={rig.label}
                          aria-pressed={selected}
                          className="gstudio-light-gel"
                          style={{ backgroundColor: rig.swatch }}
                        >
                          {selected && (
                            <Check size={11} strokeWidth={3.4} aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Booth Base Control Ledge: Engraved Nameplate + Quick Stage Triggers */}
              <div className="gstudio-booth-ledge">
                <div className="gstudio-stage-plaque">
                  <h1 className="font-display truncate text-base font-black text-[#fff7e6]">
                    {draft.name || "گوریل بی‌نام"}
                  </h1>
                  <p className="truncate text-[11px] font-bold text-[#f6dfa2]">
                    {profession.icon} {profession.label}
                    {" · "}
                    {currentOutfit?.label ?? "بدون لباس"}
                  </p>
                </div>

                {/* Quick Director Stage Deck */}
                <div className="mt-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => triggerStageAction("eating_banana")}
                    className="gstudio-deck-trigger"
                  >
                    <span aria-hidden="true">🍌</span>
                    <span>موز صحنه</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerStageAction("dance")}
                    className="gstudio-deck-trigger"
                  >
                    <span aria-hidden="true">🕺</span>
                    <span>رقص</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerStageAction("happy")}
                    className="gstudio-deck-trigger"
                  >
                    <span aria-hidden="true">🎉</span>
                    <span>تشویق</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playStudioSfx("switch", soundOn);
                      onOpenPromptCreator();
                    }}
                    className="gstudio-deck-magic"
                    title="ساخت جادویی کاراکتر با یک جمله"
                  >
                    <Wand2 size={13} strokeWidth={2.5} aria-hidden="true" />
                    <span>جادو</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="gstudio-booth-feet" aria-hidden="true">
              <i />
              <i />
            </div>
          </div>
        </aside>

        {/* ZONE 2: THEME-SYNCED PRODUCER MIXING CONSOLE */}
        <section aria-label="کنسول میز کارگردان" className="min-w-0">
          <div
            className="gstudio-console"
            style={
              {
                "--ch-color": activeChannel.color,
                "--ch-lip": activeChannel.lip,
              } as React.CSSProperties
            }
          >
            {/* Top Hardware Console Trim + 4 Illuminated Channel Selectors */}
            <div className="gstudio-console-top hidden lg:block">
              <div className="gstudio-console-header">
                <div className="flex items-center gap-2">
                  <span className="gstudio-screw" aria-hidden="true" />
                  <span className="font-display text-xs font-black tracking-wide text-[var(--g-text)]">
                    میز فرمان استودیو
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSoundOn((prev) => !prev)}
                    aria-label={soundOn ? "بی‌صدا کردن افکت کنسول" : "روشن کردن افکت کنسول"}
                    title={soundOn ? "صدای کنسول روشنه" : "صدای کنسول خاموشه"}
                    className="gstudio-mute-btn"
                    data-on={soundOn ? "true" : "false"}
                  >
                    {soundOn ? (
                      <Volume2 size={13} strokeWidth={2.5} aria-hidden="true" />
                    ) : (
                      <VolumeX size={13} strokeWidth={2.5} aria-hidden="true" />
                    )}
                    <span>{soundOn ? "صدا" : "بی‌صدا"}</span>
                  </button>
                  <span className="gstudio-screw" aria-hidden="true" />
                </div>
              </div>

              <nav
                role="tablist"
                aria-label="کانال‌های کنسول"
                className="mt-2.5 grid grid-cols-4 gap-2"
              >
                {STUDIO_CHANNELS.map((ch) => {
                  const active = channel === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        playStudioSfx("switch", soundOn);
                        setChannel(ch.id);
                      }}
                      className="gstudio-ch-btn"
                      data-active={active ? "true" : "false"}
                      style={
                        {
                          "--ch-color": ch.color,
                          "--ch-lip": ch.lip,
                        } as React.CSSProperties
                      }
                    >
                      <span className="gstudio-ch-led" aria-hidden="true" />
                      <span className="text-lg leading-none" aria-hidden="true">
                        {ch.emoji}
                      </span>
                      <span className="min-w-0 text-start">
                        <span className="font-display block truncate text-xs font-black">
                          {ch.label}
                        </span>
                        <span className="block text-[9.5px] font-bold tracking-wider opacity-70">
                          {ch.code}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Recessed Console Module Bay */}
            <div key={channel} className="gstudio-bay card-pop">
              {/* ---------------- CH 1: CHARACTER & MIXER FADERS ---------------- */}
              {channel === "vibe" && (
                <div className="space-y-5">
                  {/* Engraved Nameplate */}
                  <div className="gstudio-name-plate">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="studio-name" className="gstudio-label">
                          اسم ستاره استودیو
                        </label>
                        <input
                          id="studio-name"
                          type="text"
                          value={draft.name}
                          maxLength={80}
                          onChange={(e) => onFieldChange("name", e.target.value)}
                          placeholder="مثلاً کاپیتان موز"
                          className="gstudio-input"
                        />
                      </div>
                      <div>
                        <label htmlFor="studio-tagline" className="gstudio-label">
                          شعار روی صحنه
                        </label>
                        <input
                          id="studio-tagline"
                          type="text"
                          value={draft.tagline}
                          maxLength={140}
                          onChange={(e) => onFieldChange("tagline", e.target.value)}
                          placeholder="مثلاً همیشه پایه و پرانرژی"
                          className="gstudio-input"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Role Badges */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="gstudio-label mb-0">نقش کاراکتر</span>
                      <span className="text-[11px] font-bold text-[var(--g-text-muted)]">
                        {profession.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {PROFESSION_LIST.map((item) => {
                        const selected = draft.profession === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              playStudioSfx("switch", soundOn);
                              onProfessionChange(item.id);
                            }}
                            className="gstudio-role-pad"
                            data-selected={selected ? "true" : "false"}
                          >
                            <span className="text-xl leading-none" aria-hidden="true">
                              {item.icon}
                            </span>
                            <span className="font-display truncate text-[11px] font-extrabold">
                              {item.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* EQ Vibe Cartridges */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="gstudio-label mb-0">کارتریج حال‌وهوا</span>
                      <button
                        type="button"
                        onClick={() => {
                          playStudioSfx("switch", soundOn);
                          onResetPersonality();
                        }}
                        className="text-[11px] font-bold text-[var(--g-teal)] hover:underline"
                      >
                        بازگشت به حالت پیش‌فرض
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {vibePresets.map((preset) => {
                        const selected = activeVibeId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              playStudioSfx("pad", soundOn);
                              onSelectVibe(preset);
                            }}
                            className="gstudio-eq-cartridge"
                            data-selected={selected ? "true" : "false"}
                            style={
                              {
                                "--vibe-color": preset.color,
                              } as React.CSSProperties
                            }
                          >
                            <span className="shrink-0">
                              <VibeStickerIcon id={VIBE_ICON_MAP[preset.id] ?? "creative"} />
                            </span>
                            <span className="min-w-0 text-start">
                              <span className="font-display block truncate text-xs font-black">
                                {preset.label}
                              </span>
                              <span className="block truncate text-[10px] font-semibold opacity-75">
                                {preset.subtitle}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Physical Studio Mixing Console Faders */}
                  <div>
                    <span className="gstudio-label">فیدرهای میکسر شخصیت</span>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {PERSONALITY_TRAITS.map((trait) => {
                        const pct = Math.round(
                          draft.character.personality[trait.key] * 100,
                        );
                        const visual = TRAIT_VISUALS[trait.key];
                        return (
                          <div
                            key={trait.key}
                            className="gstudio-fader-unit"
                            style={
                              {
                                "--fader-color": visual.color,
                              } as React.CSSProperties
                            }
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <label
                                htmlFor={`gstudio-trait-${trait.key}`}
                                className="font-display flex items-center gap-1.5 text-xs font-extrabold"
                              >
                                <TraitIcon trait={trait.key} className="h-4 w-4" />
                                <span>{trait.label}</span>
                              </label>
                              <span className="gstudio-led-readout tabular-nums">
                                {pct}%
                              </span>
                            </div>

                            <div className="gstudio-fader-groove">
                              <div className="gstudio-fader-ticks" aria-hidden="true">
                                <i /><i /><i /><i /><i />
                              </div>
                              <div
                                className="gstudio-fader-led-bar"
                                style={{
                                  width: `${pct}%`,
                                  background: visual.gradient,
                                }}
                              />
                              <input
                                id={`gstudio-trait-${trait.key}`}
                                type="range"
                                min={0}
                                max={100}
                                step={5}
                                value={pct}
                                onChange={(e) =>
                                  onPersonalityChange(
                                    trait.key,
                                    Number(e.target.value) / 100,
                                  )
                                }
                                className="gstudio-fader-range"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ---------------- CH 2: ON-SET WARDROBE & PROPS ---------------- */}
              {channel === "look" && (
                <div className="space-y-5">
                  {/* Framed Color Dial Strip */}
                  <div className="gstudio-color-deck">
                    <div className="flex items-center gap-1.5">
                      <Palette size={15} strokeWidth={2.5} className="text-[var(--g-teal)]" aria-hidden="true" />
                      <span className="font-display text-xs font-black text-[var(--g-text)]">
                        تنظیم رنگ لباس
                      </span>
                    </div>
                    <ColorSwatchDock
                      outfit={draft.character.outfit}
                      profession={draft.profession}
                      fabric={draft.character.fabric}
                      onChange={onFabricChange}
                    />
                  </div>

                  {/* On-Set Garment Rack using REAL Pixel-Art Garment Sprites */}
                  <div>
                    <span className="gstudio-label">رگال لباس پشت‌صحنه</span>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {OUTFIT_LIST.map((outfit) => {
                        const selected = draft.character.outfit === outfit.id;
                        return (
                          <button
                            key={outfit.id}
                            type="button"
                            onClick={() => {
                              playStudioSfx("pad", soundOn);
                              onSelectOutfit(outfit.id);
                            }}
                            className="gstudio-garment-peg"
                            data-selected={selected ? "true" : "false"}
                            style={
                              {
                                "--tile-swatch": outfit.swatch,
                              } as React.CSSProperties
                            }
                          >
                            <span className="gstudio-peg-hook" aria-hidden="true" />
                            <span className="gstudio-garment-thumb">
                              <Shirt
                                id={outfit.id}
                                color={selected ? draft.character.fabric : undefined}
                              />
                            </span>
                            <span className="font-display w-full truncate text-center text-[11px] font-extrabold">
                              {outfit.label}
                            </span>
                            {selected && (
                              <span className="gstudio-tally-check" aria-hidden="true">
                                <Check size={11} strokeWidth={3.2} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Physical Props Shelf */}
                  <div className="border-t border-[var(--g-border)] pt-4">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="gstudio-label mb-0">قفسه وسایل صحنه</span>
                      <span className="text-[11px] font-bold tabular-nums text-[var(--g-text-muted)]">
                        {draft.character.accessories.length} انتخاب‌شده
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {ACCESSORY_LIST.map((acc) => {
                        const selected = draft.character.accessories.includes(acc.id);
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => {
                              playStudioSfx("switch", soundOn);
                              onToggleAccessory(acc.id);
                            }}
                            className="gstudio-prop-cubby"
                            data-selected={selected ? "true" : "false"}
                          >
                            <AccessoryIcon id={acc.id} />
                            <span className="font-display truncate text-[11px] font-extrabold">
                              {acc.label}
                            </span>
                            {selected && (
                              <span className="gstudio-tally-check" aria-hidden="true">
                                <Check size={11} strokeWidth={3.2} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ---------------- CH 3: ILLUMINATED MPC SOUNDBOARD / ACTION PADS ---------------- */}
              {channel === "moves" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => triggerStageAction()}
                        className="gstudio-pad-master"
                      >
                        <Clapperboard size={13} strokeWidth={2.6} aria-hidden="true" />
                        <span>اجرای تصادفی!</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playStudioSfx("switch", soundOn);
                          onSetAllAnimations("all");
                        }}
                        className="gstudio-hardware-btn"
                      >
                        همه روشن
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playStudioSfx("switch", soundOn);
                          onSetAllAnimations("reactions");
                        }}
                        className="gstudio-hardware-btn"
                      >
                        منتخب
                      </button>
                    </div>
                    <span className="text-[11px] font-bold tabular-nums text-[var(--g-text-muted)]">
                      {draft.animations.length} حرکت فعال
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {studioMotions.map((motion) => {
                      const enabled = draft.animations.includes(motion.id);
                      const playing = previewAnimId === motion.id;
                      return (
                        <div
                          key={motion.id}
                          className="gstudio-mpc-pad"
                          data-enabled={enabled ? "true" : "false"}
                          data-playing={playing ? "true" : "false"}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              playStudioSfx("pad", soundOn);
                              onPlayPreview(motion.id);
                            }}
                            className="flex w-full flex-col items-center gap-1.5 pb-1 pt-1 text-center"
                          >
                            <div className="relative">
                              <MotionStickerIcon id={motion.id} />
                              {playing && (
                                <span className="gstudio-playing-badge" aria-hidden="true">
                                  <Play size={9} fill="currentColor" strokeWidth={0} />
                                </span>
                              )}
                            </div>
                            <span className="font-display truncate text-xs font-black">
                              {motion.label}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              playStudioSfx("switch", soundOn);
                              onToggleAnimation(motion.id);
                            }}
                            aria-pressed={enabled}
                            className="gstudio-rocker-switch"
                            data-on={enabled ? "true" : "false"}
                          >
                            <i className="gstudio-tally-dot" aria-hidden="true" />
                            <span>{enabled ? "روشن تو چت" : "خاموش"}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ---------------- CH 4: DIRECTOR'S TELEPROMPTER & SCRIPT ---------------- */}
              {channel === "brain" && (
                <div className="space-y-4">
                  <div className="gstudio-teleprompter">
                    <div className="mb-2 flex items-center justify-between">
                      <label htmlFor="studio-greeting" className="gstudio-label mb-0">
                        تله‌پرامپتر شروع چت (جمله اول)
                      </label>
                      <span className="gstudio-prompter-badge">PROMPT</span>
                    </div>
                    <textarea
                      id="studio-greeting"
                      rows={3}
                      maxLength={600}
                      value={draft.greeting}
                      onChange={(e) => onFieldChange("greeting", e.target.value)}
                      placeholder="یه سلام خودمونی و باحال بنویس..."
                      className="gstudio-prompter-input"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {GREETING_STARTERS.map((line) => (
                        <button
                          key={line}
                          type="button"
                          onClick={() => {
                            playStudioSfx("switch", soundOn);
                            onFieldChange("greeting", line);
                          }}
                          className="gstudio-starter-chip"
                        >
                          {line}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="gstudio-script-sheet">
                    <label htmlFor="studio-prompt" className="gstudio-label">
                      سناریو و قانون‌های پشت‌صحنه
                    </label>
                    <textarea
                      id="studio-prompt"
                      rows={5}
                      maxLength={6000}
                      value={draft.systemPrompt}
                      onChange={(e) => onFieldChange("systemPrompt", e.target.value)}
                      placeholder="بگو چطور جواب بده، چه لحنی داشته باشه و توی چه موضوعی استاده..."
                      className="gstudio-textarea"
                    />
                  </div>

                  {/* Hardware Utility Tray */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--g-border)] pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <OceanLink
                        href={`/admin/character-studio?role=${encodeURIComponent(draft.id)}`}
                        className="gstudio-hardware-btn"
                      >
                        <Sparkles size={13} strokeWidth={2.4} aria-hidden="true" />
                        <span>کارگاه پیشرفته کاراکتر</span>
                      </OceanLink>

                      {confirmReset ? (
                        <span className="inline-flex items-center gap-2 text-xs font-bold text-[var(--g-danger-text)]">
                          <span>بازنشانی؟</span>
                          <button
                            type="button"
                            onClick={() => {
                              onResetAll();
                              setConfirmReset(false);
                            }}
                            className="underline"
                          >
                            تایید
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmReset(false)}
                            className="opacity-70"
                          >
                            لغو
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmReset(true)}
                          className="gstudio-hardware-btn"
                        >
                          <RotateCcw size={13} strokeWidth={2.4} aria-hidden="true" />
                          <span>بازنشانی</span>
                        </button>
                      )}
                    </div>

                    {confirmDelete ? (
                      <span className="inline-flex items-center gap-2 text-xs font-bold text-[var(--g-danger-text)]">
                        <span>حذف «{draft.name}»؟</span>
                        <button
                          type="button"
                          onClick={() => {
                            onDelete();
                            setConfirmDelete(false);
                          }}
                          className="underline"
                        >
                          بله، حذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="opacity-70"
                        >
                          نه
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={rolesCount <= 1}
                        onClick={() => setConfirmDelete(true)}
                        className="gstudio-hardware-btn is-danger disabled:opacity-40"
                      >
                        <Trash2 size={13} strokeWidth={2.4} aria-hidden="true" />
                        <span>حذف</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Console Master Control Bar */}
            <div className="gstudio-console-footer">
              <button
                type="button"
                onClick={() => {
                  playStudioSfx("clap", soundOn);
                  onUseInChat();
                }}
                className="toy-cta-bold flex min-h-[46px] flex-1 items-center justify-center whitespace-nowrap rounded-2xl px-5 py-2.5 text-sm font-black sm:flex-initial sm:min-w-[196px]"
              >
                ذخیره و بریم چت
              </button>

              {isDirty && (
                <button
                  type="button"
                  onClick={() => {
                    playStudioSfx("pad", soundOn);
                    onSave();
                  }}
                  className="gstudio-hardware-btn min-h-[46px] px-4 text-xs font-extrabold"
                >
                  فقط ذخیره
                </button>
              )}

              {(error || saved || isDirty) && (
                <p
                  className="w-full text-center text-xs font-bold sm:ms-auto sm:w-auto sm:text-start"
                  style={{
                    color: error
                      ? "var(--g-danger-text)"
                      : saved
                        ? "var(--g-accent-ink)"
                        : "var(--g-text-secondary)",
                  }}
                >
                  {error ?? saved ?? "تغییرات ذخیره نشده"}
                </p>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
