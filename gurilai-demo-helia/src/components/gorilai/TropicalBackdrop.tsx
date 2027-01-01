"use client";

import type { TimePeriod } from "@/lib/gorilai/environment/timePeriod";
import { useThemeMode } from "@/lib/gorilai/environment/themeStore";

interface BackdropTheme {
  image: string;
  skyGradient: string;
  mobileVeil: string;
  desktopVeil: string;
  topVeil: string;
}

const BACKDROP_THEMES: Record<TimePeriod, BackdropTheme> = {
  morning: {
    image: "/assets/backdrops/morning.png",
    skyGradient:
      "linear-gradient(180deg, #b8e8d4 0%, #d4f1da 44%, #e2efcf 76%, #b9dec3 100%)",
    mobileVeil:
      "linear-gradient(180deg, rgba(244, 255, 248, 0.28) 0%, rgba(240, 253, 245, 0.42) 52%, rgba(232, 249, 236, 0.26) 100%)",
    desktopVeil:
      "radial-gradient(ellipse 68% 72% at 50% 48%, rgba(242, 253, 246, 0.34) 0%, rgba(242, 253, 246, 0.08) 70%, transparent 100%)",
    topVeil:
      "linear-gradient(180deg, rgba(242, 253, 246, 0.56) 0%, transparent 100%)",
  },
  noon: {
    image: "/assets/backdrops/noon.png",
    skyGradient:
      "linear-gradient(180deg, #5eb0fc 0%, #80c5f9 44%, #b6e3f2 78%, #a6d8be 100%)",
    mobileVeil:
      "linear-gradient(180deg, rgba(240, 249, 255, 0.30) 0%, rgba(236, 248, 255, 0.38) 52%, rgba(226, 244, 255, 0.22) 100%)",
    desktopVeil:
      "radial-gradient(ellipse 68% 72% at 50% 48%, rgba(238, 248, 255, 0.36) 0%, rgba(238, 248, 255, 0.08) 72%, transparent 100%)",
    topVeil:
      "linear-gradient(180deg, rgba(235, 247, 255, 0.58) 0%, transparent 100%)",
  },
  afternoon: {
    image: "/assets/backdrops/afternoon.png",
    skyGradient:
      "linear-gradient(180deg, #9c5b8c 0%, #d47176 42%, #eba078 72%, #f4c689 100%)",
    mobileVeil:
      "linear-gradient(180deg, rgba(255, 242, 236, 0.22) 0%, rgba(255, 235, 224, 0.30) 52%, rgba(92, 42, 74, 0.14) 100%)",
    desktopVeil:
      "radial-gradient(ellipse 68% 72% at 50% 48%, rgba(255, 241, 232, 0.28) 0%, rgba(255, 241, 232, 0.06) 72%, transparent 100%)",
    topVeil:
      "linear-gradient(180deg, rgba(255, 244, 238, 0.52) 0%, transparent 100%)",
  },
  night: {
    image: "/assets/backdrops/night.png",
    skyGradient:
      "linear-gradient(180deg, #10243d 0%, #1d385f 48%, #25517f 82%, #132c48 100%)",
    mobileVeil:
      "linear-gradient(180deg, rgba(12, 26, 46, 0.20) 0%, rgba(15, 32, 56, 0.28) 52%, rgba(10, 22, 40, 0.22) 100%)",
    desktopVeil:
      "radial-gradient(ellipse 68% 72% at 50% 48%, rgba(16, 33, 58, 0.26) 0%, transparent 74%)",
    topVeil:
      "linear-gradient(180deg, rgba(12, 24, 44, 0.52) 0%, transparent 100%)",
  },
};

const PERIOD_LIST: TimePeriod[] = ["morning", "noon", "afternoon", "night"];

/**
 * Pixel-art jungle/sky backdrops synced cleanly with the active time of day
 * (morning / noon / afternoon / night) with smooth crossfade transitions.
 *
 * - Mobile (< md): fills the portrait viewport directly so clouds, sunbeams,
 *   bamboo, palms, and fireflies appear intact around the chat.
 * - Desktop (md+): uses the matching sampled sky gradient across the wide
 *   center canvas and anchors crisp edge-feathered pixel-art panels on both
 *   sides so zero stretching or heavy cropping occurs on wide monitors.
 */
export function TropicalBackdrop() {
  const { activePeriod } = useThemeMode();
  const activeTheme = BACKDROP_THEMES[activePeriod];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 select-none overflow-hidden transition-colors duration-700 ease-out"
      style={{ background: activeTheme.skyGradient }}
    >
      {/* Pre-mounted period layers for silky crossfade transitions */}
      {PERIOD_LIST.map((period) => {
        const theme = BACKDROP_THEMES[period];
        const active = period === activePeriod;

        return (
          <div
            key={period}
            className={`absolute inset-0 transition-opacity duration-700 ease-out ${
              active ? "opacity-100" : "opacity-0"
            }`}
            style={{ background: theme.skyGradient }}
          >
            {/* Mobile (< md): crisp full-bleed native portrait panel */}
            <div
              className="absolute inset-0 bg-cover bg-bottom bg-no-repeat md:hidden"
              style={{
                backgroundImage: `url(${theme.image})`,
                imageRendering: "auto",
              }}
            />

            {/* Desktop (md+): crisp feathered left & right jungle framing over open matching sky */}
            <div
              className="absolute inset-y-0 left-0 hidden w-[36vw] min-w-[260px] max-w-[440px] bg-cover bg-left-bottom bg-no-repeat md:block"
              style={{
                backgroundImage: `url(${theme.image})`,
                maskImage:
                  "linear-gradient(to right, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.72) 56%, rgba(0,0,0,0) 100%)",
                WebkitMaskImage:
                  "linear-gradient(to right, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.72) 56%, rgba(0,0,0,0) 100%)",
              }}
            />
            <div
              className="absolute inset-y-0 right-0 hidden w-[36vw] min-w-[260px] max-w-[440px] bg-cover bg-right-bottom bg-no-repeat md:block"
              style={{
                backgroundImage: `url(${theme.image})`,
                maskImage:
                  "linear-gradient(to left, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.72) 56%, rgba(0,0,0,0) 100%)",
                WebkitMaskImage:
                  "linear-gradient(to left, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.72) 56%, rgba(0,0,0,0) 100%)",
              }}
            />

            {/* Soft readability veil over middle lane so chat bubbles stay ultra-legible */}
            <div
              className="absolute inset-0 md:hidden"
              style={{ background: theme.mobileVeil }}
            />
            <div
              className="absolute inset-0 hidden md:block"
              style={{ background: theme.desktopVeil }}
            />

            {/* Soft top strip veil so frameless header text pops on every sky */}
            <div
              className="absolute inset-x-0 top-0 h-28"
              style={{ background: theme.topVeil }}
            />
          </div>
        );
      })}
    </div>
  );
}
