"use client";

import { useEffect, useMemo } from "react";
import type { RoleConfig } from "@/lib/gorilai/types";
import { getProfessionMeta } from "@/lib/gorilai/roles/presets";
import { OUTFIT_META } from "@/lib/gorilai/character/outfits";
import { PERSONALITY_TRAITS } from "@/lib/gorilai/chat/personality";
import { GorillaStage } from "./GorillaStage";
import { OceanLink } from "./PixelLeafTransition";
import {
  ChatTabIcon,
  CustomizeToolsIcon,
  TRAIT_VISUALS,
  TraitIcon,
} from "./AnimatedIcons";

interface CollectibleCardModalProps {
  open: boolean;
  role: RoleConfig;
  onClose: () => void;
  /** Shows a quick CTA to open chat with this assistant (useful from /room). */
  showChatAction?: boolean;
}

/**
 * Game-style collectible trading card modal for any assistant:
 * live animated gorilla stage, archetype/outfit badge, and exactly 2 key traits.
 */
export function CollectibleCardModal({
  open,
  role,
  onClose,
  showChatAction = false,
}: CollectibleCardModalProps) {
  const profession = getProfessionMeta(role.profession);
  const outfit = OUTFIT_META[role.character.outfit];
  const accent = outfit?.swatch ?? "#10B981";

  const topTwoTraits = useMemo(() => {
    return [...PERSONALITY_TRAITS]
      .sort(
        (a, b) =>
          role.character.personality[b.key] -
          role.character.personality[a.key],
      )
      .slice(0, 2);
  }, [role.character.personality]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`کارت کلکسیونی ${role.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[3px]"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="card-pop relative w-full max-w-[340px] rounded-[30px] border-[3px] p-2.5 sm:max-w-[360px]"
        style={{
          backgroundColor: "var(--g-surface-strong)",
          borderColor: `color-mix(in srgb, ${accent} 65%, var(--g-border-strong))`,
          boxShadow: "0 24px 48px -18px rgba(10, 24, 38, 0.34)",
          color: "var(--g-text)",
        }}
      >
        {/* Inner collectible card frame */}
        <div
          className="collectible-sheen relative overflow-hidden rounded-[22px] border p-3.5"
          style={{
            borderColor: `color-mix(in srgb, ${accent} 28%, var(--g-border))`,
            backgroundColor: `color-mix(in srgb, ${accent} 6%, var(--g-surface))`,
          }}
        >
          {/* Card Header: Type badge + Close */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-xl text-base"
                style={{
                  backgroundColor: `color-mix(in srgb, ${accent} 22%, var(--g-surface-strong))`,
                }}
                aria-hidden="true"
              >
                {profession.icon}
              </span>
              <div className="min-w-0">
                <p
                  className="font-display truncate text-[11px] font-extrabold"
                  style={{ color: accent }}
                >
                  {profession.label}
                </p>
                <p
                  className="truncate text-[10px] font-semibold"
                  style={{ color: "var(--g-text-muted)" }}
                >
                  {outfit?.label ?? "استایل ویژه"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="بستن کارت"
              className="tactile-btn grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-bold"
              style={{
                backgroundColor: "var(--g-surface-muted)",
                color: "var(--g-text-secondary)",
              }}
            >
              ✕
            </button>
          </div>

          {/* Live Gorilla Portrait Window */}
          <div
            className="relative z-10 mt-3 flex flex-col items-center justify-center overflow-hidden rounded-[20px] border px-4 pb-4 pt-3"
            style={{
              borderColor: `color-mix(in srgb, ${accent} 24%, var(--g-border))`,
              background: `radial-gradient(ellipse at 50% 42%, color-mix(in srgb, ${accent} 22%, transparent) 0%, transparent 72%), var(--g-surface-strong)`,
            }}
          >
            <div className="w-[190px] sm:w-[210px]">
              <GorillaStage
                role={role}
                showIsland
                trackCursor
                className="w-full drop-shadow-[0_12px_18px_rgba(12,28,40,0.18)]"
              />
            </div>
          </div>

          {/* Name & 1-line Bio */}
          <div className="relative z-10 mt-3 text-center">
            <h2 className="font-display text-2xl font-extrabold leading-tight">
              {role.name}
            </h2>
            {role.tagline && (
              <p
                className="mx-auto mt-1 line-clamp-2 max-w-[260px] text-xs font-medium leading-5"
                style={{ color: "var(--g-text-muted)" }}
              >
                {role.tagline}
              </p>
            )}
          </div>

          {/* Exactly 2 Key Traits */}
          <div className="relative z-10 mt-3.5 grid grid-cols-2 gap-2">
            {topTwoTraits.map((trait) => {
              const pct = Math.round(
                role.character.personality[trait.key] * 100,
              );
              const visual = TRAIT_VISUALS[trait.key];
              return (
                <div
                  key={trait.key}
                  className="rounded-2xl border p-2.5"
                  style={{
                    backgroundColor: "var(--g-surface-strong)",
                    borderColor: "var(--g-border)",
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="flex min-w-0 items-center gap-1 text-[11px] font-bold">
                      <TraitIcon trait={trait.key} className="h-3.5 w-3.5 shrink-0" />
                      <span className="font-display truncate">{trait.label}</span>
                    </span>
                    <span
                      className="text-[11px] font-extrabold tabular-nums"
                      style={{ color: "var(--g-text-secondary)" }}
                    >
                      {pct}%
                    </span>
                  </div>
                  <div
                    className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: "var(--g-surface-muted)" }}
                  >
                    <div
                      className="h-full rounded-full transition-[width] duration-200"
                      style={{
                        width: `${pct}%`,
                        background: visual.gradient,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Actions */}
          <div className="relative z-10 mt-3.5 flex items-center gap-2">
            {showChatAction ? (
              <OceanLink
                href={`/?role=${encodeURIComponent(role.id)}`}
                onClick={onClose}
                className="tactile-cta flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-extrabold"
              >
                <ChatTabIcon className="h-4 w-4" />
                <span>چت باهاش</span>
              </OceanLink>
            ) : (
              <OceanLink
                href={`/admin?role=${encodeURIComponent(role.id)}`}
                onClick={onClose}
                className="tactile-cta flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-extrabold"
              >
                <CustomizeToolsIcon className="h-4 w-4" />
                <span>کمد لباس</span>
              </OceanLink>
            )}

            {showChatAction ? (
              <OceanLink
                href={`/admin?role=${encodeURIComponent(role.id)}`}
                onClick={onClose}
                className="tactile-btn flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs font-bold"
                style={{
                  backgroundColor: "var(--g-surface-strong)",
                  borderColor: "var(--g-border)",
                  color: "var(--g-text-secondary)",
                }}
              >
                <CustomizeToolsIcon className="h-4 w-4" />
                <span>لباس</span>
              </OceanLink>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="tactile-btn min-h-[44px] rounded-2xl px-4 py-2 text-xs font-bold"
                style={{
                  backgroundColor: "var(--g-surface-muted)",
                  color: "var(--g-text-secondary)",
                }}
              >
                بستن
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
