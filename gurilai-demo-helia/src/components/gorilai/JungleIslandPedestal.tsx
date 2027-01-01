"use client";

import { useId } from "react";

export type IslandVariant = "jungle" | "boutique" | "mini";

interface JungleIslandPedestalProps {
  variant?: IslandVariant;
  /** Subtle accent glow when the gorilla is speaking or actively focused */
  accentColor?: string;
  active?: boolean;
  className?: string;
}

/**
 * Classy, low-profile architectural stage pedestal shared across Hangout (دورهمی),
 * Chat (چت), Closet (کمد من), Studio, and collectible cards.
 *
 * Uses theme-matched `--g-ped-*` tokens from globals.css so the plinth adapts
 * automatically and harmoniously to Morning, Noon, Afternoon, and Night themes.
 */
export function JungleIslandPedestal({
  variant = "jungle",
  accentColor,
  active = false,
  className = "",
}: JungleIslandPedestalProps) {
  const uid = useId().replace(/:/g, "");
  const isBoutique = variant === "boutique";

  const baseGradId = `ped-base-${uid}`;
  const bevelGradId = `ped-bevel-${uid}`;
  const topGradId = `ped-top-${uid}`;
  const sheenGradId = `ped-sheen-${uid}`;

  if (variant === "mini") {
    return (
      <div
        aria-hidden="true"
        className={`gorilla-pedestal gorilla-pedestal-mini pointer-events-none select-none ${className}`}
      >
        <svg
          viewBox="0 0 96 20"
          className="block h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={baseGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--g-ped-base-deep)" />
              <stop offset="50%" stopColor="var(--g-ped-base-mid)" />
              <stop offset="100%" stopColor="var(--g-ped-base-deep)" />
            </linearGradient>
            <radialGradient id={topGradId} cx="50%" cy="32%" r="68%">
              <stop offset="0%" stopColor="var(--g-ped-top-hi)" />
              <stop offset="65%" stopColor="var(--g-ped-top-mid)" />
              <stop offset="100%" stopColor="var(--g-ped-top-edge)" />
            </radialGradient>
          </defs>
          <ellipse cx="48" cy="15.4" rx="35" ry="3.6" fill="var(--g-ped-shadow)" />
          <ellipse cx="48" cy="11.6" rx="36" ry="5.5" fill={`url(#${baseGradId})`} />
          <ellipse cx="48" cy="9.4" rx="36" ry="5.1" fill="var(--g-ped-bevel-lo)" />
          <ellipse cx="48" cy="8.2" rx="35.6" ry="4.9" fill={`url(#${topGradId})`} />
          <ellipse
            cx="48"
            cy="8.2"
            rx="31.5"
            ry="3.7"
            fill="none"
            stroke="var(--g-ped-inlay)"
            strokeWidth="0.75"
            opacity="0.6"
          />
          <ellipse cx="48" cy="8.1" rx="18" ry="2.1" fill="var(--g-ped-contact)" />
        </svg>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      data-variant={variant}
      data-active={active ? "true" : "false"}
      className={`gorilla-pedestal pointer-events-none relative select-none ${className}`}
      style={
        active && accentColor
          ? { ["--g-isl-active-glow" as string]: accentColor }
          : undefined
      }
    >
      {/* Clean subtle accent halo only when the gorilla is actively speaking */}
      {active && (
        <div
          className="gorilla-pedestal-ring absolute inset-x-[4%] bottom-[6%] top-[6%] rounded-[100%]"
          style={{
            background: accentColor
              ? `radial-gradient(ellipse at 50% 50%, color-mix(in srgb, ${accentColor} 54%, transparent) 0%, transparent 72%)`
              : undefined,
          }}
        />
      )}

      <svg
        viewBox="0 0 112 24"
        className="relative z-10 block h-full w-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={baseGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop
              offset="0%"
              stopColor={isBoutique ? "var(--g-ped-boutique-base)" : "var(--g-ped-base-deep)"}
            />
            <stop
              offset="30%"
              stopColor={isBoutique ? "var(--g-ped-boutique-mid)" : "var(--g-ped-base-mid)"}
            />
            <stop
              offset="70%"
              stopColor={isBoutique ? "var(--g-ped-boutique-mid)" : "var(--g-ped-base-mid)"}
            />
            <stop
              offset="100%"
              stopColor={isBoutique ? "var(--g-ped-boutique-base)" : "var(--g-ped-base-deep)"}
            />
          </linearGradient>

          <linearGradient id={bevelGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--g-ped-bevel-lo)" />
            <stop offset="28%" stopColor="var(--g-ped-bevel-hi)" />
            <stop offset="72%" stopColor="var(--g-ped-bevel-hi)" />
            <stop offset="100%" stopColor="var(--g-ped-bevel-lo)" />
          </linearGradient>

          <radialGradient id={topGradId} cx="50%" cy="30%" r="72%">
            <stop
              offset="0%"
              stopColor={isBoutique ? "var(--g-ped-boutique-top-hi)" : "var(--g-ped-top-hi)"}
            />
            <stop
              offset="62%"
              stopColor={isBoutique ? "var(--g-ped-boutique-top-mid)" : "var(--g-ped-top-mid)"}
            />
            <stop
              offset="100%"
              stopColor={isBoutique ? "var(--g-ped-boutique-top-edge)" : "var(--g-ped-top-edge)"}
            />
          </radialGradient>

          <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.42" />
            <stop offset="55%" stopColor="#ffffff" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Soft ambient grounding shadow */}
        <ellipse
          cx="56"
          cy="18.2"
          rx="42.5"
          ry="4.7"
          fill="var(--g-ped-shadow)"
        />

        {/* Lower architectural plinth body */}
        <ellipse
          cx="56"
          cy="13.4"
          rx="44"
          ry="7.6"
          fill={`url(#${baseGradId})`}
        />

        {/* Precision metallic/theme-colored bevel collar */}
        <ellipse
          cx="56"
          cy="11.1"
          rx="44"
          ry="7.2"
          fill={`url(#${bevelGradId})`}
        />

        {/* Satin top deck matched to active theme */}
        <ellipse
          cx="56"
          cy="9.2"
          rx="43.4"
          ry="6.7"
          fill={`url(#${topGradId})`}
        />

        {/* Soft front-top specular luster */}
        <ellipse
          cx="56"
          cy="7.8"
          rx="34"
          ry="4.1"
          fill={`url(#${sheenGradId})`}
        />

        {/* Fine gold / champagne hairline inlay ring */}
        <ellipse
          cx="56"
          cy="9.15"
          rx="38.5"
          ry="5.2"
          fill="none"
          stroke={isBoutique ? "var(--g-ped-boutique-rim)" : "var(--g-ped-inlay)"}
          strokeWidth="0.95"
          opacity="0.72"
        />

        {/* Crisp inner studio stage ring */}
        <ellipse
          cx="56"
          cy="9.15"
          rx="29"
          ry="3.6"
          fill="none"
          stroke="var(--g-ped-bevel-hi)"
          strokeWidth="0.6"
          opacity="0.34"
        />

        {/* Soft foot contact shadow grounding the gorilla cleanly */}
        <ellipse
          cx="56"
          cy="8.9"
          rx="20.5"
          ry="2.65"
          fill="var(--g-ped-contact)"
        />
        <ellipse
          cx="56"
          cy="8.9"
          rx="12"
          ry="1.5"
          fill="var(--g-ped-contact)"
          opacity="0.72"
        />
      </svg>
    </div>
  );
}
