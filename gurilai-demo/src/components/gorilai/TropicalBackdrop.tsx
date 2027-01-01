"use client";

import { useEffect, useRef, useState } from "react";
import {
  BACKDROP_ASSETS,
  getNextTimePeriod,
  type TimePeriod,
} from "@/lib/gorilai/environment/timePeriod";
import { useThemeMode } from "@/lib/gorilai/environment/themeStore";

const MOBILE_MEDIA_QUERY =
  "(max-width: 767px), (max-width: 1024px) and (orientation: portrait)";

function pickViewportAsset(period: TimePeriod, isMobileViewport: boolean): string {
  const pair = BACKDROP_ASSETS[period];
  return isMobileViewport ? pair.mobile : pair.laptop;
}

function preloadAsset(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });
}

function BackdropLayer({
  period,
  opacityClass,
  onImageError,
  failed,
}: {
  period: TimePeriod;
  opacityClass: string;
  onImageError: (period: TimePeriod) => void;
  failed: boolean;
}) {
  const pair = BACKDROP_ASSETS[period];

  return (
    <div
      className={`absolute inset-0 transition-opacity duration-700 ease-out motion-reduce:transition-none ${opacityClass}`}
      style={{ backgroundImage: pair.fallbackGradient }}
    >
      {!failed && (
        <picture>
          <source media={MOBILE_MEDIA_QUERY} srcSet={pair.mobile} />
          <img
            src={pair.laptop}
            alt={`پس‌زمینه ساحل هاوایی - ${pair.label}`}
            decoding="async"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            onError={() => onImageError(period)}
            className="h-full w-full object-cover object-center"
          />
        </picture>
      )}
    </div>
  );
}

/**
 * Full-bleed responsive Hawaiian backdrop synchronized with ThemeProvider
 * (Auto system clock or user-selected Morning / Noon / Afternoon / Night),
 * with preloaded cross-fades, soft atmospheric blur, and CSS gradient fallback.
 */
export function TropicalBackdrop({ inline = false }: { inline?: boolean } = {}) {
  const { activePeriod: targetPeriod, hydrated } = useThemeMode();
  const [renderedPeriod, setRenderedPeriod] = useState<TimePeriod>("noon");
  const [incomingPeriod, setIncomingPeriod] = useState<TimePeriod | null>(null);
  const [incomingVisible, setIncomingVisible] = useState(false);
  const [failedPeriods, setFailedPeriods] = useState<Record<string, boolean>>({});

  const initializedRef = useRef(false);
  const currentPeriodRef = useRef<TimePeriod>("noon");

  useEffect(() => {
    if (!hydrated) return;

    let cancelled = false;
    let fadeTimer: ReturnType<typeof setTimeout> | null = null;
    const mediaQuery = window.matchMedia(MOBILE_MEDIA_QUERY);

    const next = getNextTimePeriod(targetPeriod);
    void preloadAsset(pickViewportAsset(next, mediaQuery.matches));

    if (!initializedRef.current) {
      queueMicrotask(() => {
        if (cancelled) return;
        initializedRef.current = true;
        currentPeriodRef.current = targetPeriod;
        setRenderedPeriod(targetPeriod);
        setIncomingPeriod(null);
        setIncomingVisible(false);
      });
      return () => {
        cancelled = true;
      };
    }

    if (currentPeriodRef.current === targetPeriod) {
      return;
    }

    currentPeriodRef.current = targetPeriod;

    const startTransition = async () => {
      const src = pickViewportAsset(targetPeriod, mediaQuery.matches);
      const loaded = await preloadAsset(src);
      if (cancelled) return;

      if (!loaded) {
        console.error(
          `[gorilai/backdrop] Failed to preload background asset for period="${targetPeriod}" src="${src}"`,
        );
        setFailedPeriods((prev) => ({ ...prev, [targetPeriod]: true }));
      }

      setIncomingPeriod(targetPeriod);
      setIncomingVisible(false);

      requestAnimationFrame(() => {
        if (cancelled) return;
        setIncomingVisible(true);
      });

      fadeTimer = setTimeout(() => {
        if (cancelled) return;
        setRenderedPeriod(targetPeriod);
        setIncomingPeriod(null);
        setIncomingVisible(false);
      }, 720);
    };

    void startTransition();

    return () => {
      cancelled = true;
      if (fadeTimer) clearTimeout(fadeTimer);
    };
  }, [targetPeriod, hydrated]);

  const handleImageError = (period: TimePeriod) => {
    console.error(
      `[gorilai/backdrop] Failed to render background image for period="${period}"`,
    );
    setFailedPeriods((prev) =>
      prev[period] ? prev : { ...prev, [period]: true },
    );
  };

  const displayPeriod =
    incomingVisible && incomingPeriod ? incomingPeriod : renderedPeriod;

  const scrimClass =
    displayPeriod === "night"
      ? "bg-gradient-to-b from-[#03131e]/42 via-[#062a3a]/24 to-[#020f17]/54"
      : displayPeriod === "afternoon"
        ? "bg-gradient-to-b from-[#1a2433]/06 via-transparent to-[#073B4C]/12"
        : displayPeriod === "morning"
          ? "bg-gradient-to-b from-[#064e59]/04 via-transparent to-[#073B4C]/10"
          : "bg-gradient-to-b from-[#073B4C]/05 via-transparent to-[#073B4C]/12";

  return (
    <div
      aria-hidden="true"
      className={inline ? "pointer-events-none absolute inset-0 -z-10 overflow-hidden" : "tropical-page-backdrop pointer-events-none fixed inset-0 z-0 select-none overflow-hidden"}
    >
      <BackdropLayer
        period={renderedPeriod}
        opacityClass="opacity-100"
        onImageError={handleImageError}
        failed={Boolean(failedPeriods[renderedPeriod])}
      />

      {incomingPeriod && incomingPeriod !== renderedPeriod && (
        <BackdropLayer
          period={incomingPeriod}
          opacityClass={incomingVisible ? "opacity-100" : "opacity-0"}
          onImageError={handleImageError}
          failed={Boolean(failedPeriods[incomingPeriod])}
        />
      )}

      <div
        className={`absolute inset-0 transition-colors duration-700 ${scrimClass}`}
      />
    </div>
  );
}
