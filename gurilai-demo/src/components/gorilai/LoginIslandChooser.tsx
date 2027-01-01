"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  getIslandVolume,
  playOceanWaveSound,
  resumeIslandAudio,
  setIslandVolume,
  startIslandSound,
} from "@/lib/gorilai/audio/soundEngine";
import {
  BACKDROP_ASSETS,
  THEME_MODE_OPTIONS,
} from "@/lib/gorilai/environment/timePeriod";
import { useThemeMode } from "@/lib/gorilai/environment/themeStore";
import {
  AgentRoomIcon,
  ChatTabIcon,
  CustomizeToolsIcon,
  ExploreCompassIcon,
  GorillaBrandIcon,
  ThemeModeIcon,
} from "./AnimatedIcons";
import { OceanLink, useOceanWave } from "./OceanWaveTransition";
import { AccountSettingsCard } from "./AccountSettingsCard";
import { Island, Sailboat } from "./SeaScenery";
import { useSession } from "@/lib/auth/sessionStore";

interface ChooserIslandItem {
  id: string;
  label: string;
  href: string;
  icon: "chat" | "room" | "explore" | "customize";
}

const LOGIN_ISLAND_ITEMS: ChooserIslandItem[] = [
  { id: "chat", label: "گفتگو", href: "/", icon: "chat" },
  { id: "room", label: "ایجنت روم", href: "/room", icon: "room" },
  { id: "assistants", label: "دستیارها", href: "/assistants", icon: "explore" },
  { id: "customize", label: "شخصی‌سازی", href: "/admin", icon: "customize" },
];

/**
 * Full-screen interactive island chooser shown directly over the login ocean backdrop
 * immediately after OTP sign-in, before revealing the workspace page.
 */
export function LoginIslandChooser({
  onFinish,
}: {
  onFinish: () => void;
}) {
  const pathname = usePathname();
  const cleanPathname = pathname?.replace(/\/+$/, "") || "/";
  const { navigateWithWave, triggerWave } = useOceanWave();
  const { user: sessionUser, wallet, requestLogout } = useSession();
  const { mode, activePeriod, setMode } = useThemeMode();
  const [themeOpen, setThemeOpen] = useState(false);
  const [seaVolume, setSeaVolume] = useState(100);
  const menuRootRef = useRef<HTMLDivElement>(null);
  const islandsRef = useRef<HTMLDivElement>(null);
  const sailingRef = useRef<Animation | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    const stopSound = startIslandSound();
    playOceanWaveSound();
    return () => {
      stopSound?.();
    };
  }, []);

  useEffect(() => {
    return () => {
      sailingRef.current?.cancel();
      sailingRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!themeOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (islandsRef.current && !islandsRef.current.contains(event.target as Node)) {
        setThemeOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setThemeOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [themeOpen]);

  const sailTo = async (target: HTMLElement, onArrived: () => void) => {
    if (isLeaving || sailingRef.current) return;
    setIsLeaving(true);
    setThemeOpen(false);

    const boat = menuRootRef.current?.querySelector<SVGElement>(".sea-boat");
    const origin = boat?.parentElement;
    if (
      boat &&
      origin &&
      !target.contains(boat) &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const source = origin.getBoundingClientRect();
      const destination = target.getBoundingClientRect();
      const x = destination.left - source.left;
      const y = destination.top - source.top;
      const islands = origin.closest(".sea-islands")?.getBoundingClientRect();
      const boatBounds = boat.getBoundingClientRect();
      const waterline = (islands?.bottom ?? Math.max(source.bottom, destination.bottom)) + 8;
      const waterOffset = waterline - boatBounds.top;

      const animation = boat.animate(
        [
          { transform: "translate(0,0)" },
          { transform: `translate(-8px,${waterOffset}px) rotate(5deg)`, offset: 0.24 },
          { transform: `translate(${x - 8}px,${waterOffset}px) rotate(-5deg)`, offset: 0.76 },
          { transform: `translate(${x}px,${y}px)` },
        ],
        { duration: 750, easing: "ease-in-out", fill: "forwards" },
      );
      sailingRef.current = animation;
      try {
        await animation.finished;
      } catch {
        setIsLeaving(false);
        sailingRef.current = null;
        return;
      }
    }

    onArrived();
  };

  const activePeriodLabel = BACKDROP_ASSETS[activePeriod].shortLabel;

  const renderIcon = (icon: ChooserIslandItem["icon"], isActive: boolean) => {
    switch (icon) {
      case "chat":
        return <ChatTabIcon active={isActive} className="h-7 w-7" />;
      case "room":
        return <AgentRoomIcon active={isActive} className="h-7 w-7" />;
      case "explore":
        return <ExploreCompassIcon className="h-7 w-7" />;
      case "customize":
        return <CustomizeToolsIcon active={isActive} className="h-7 w-7" />;
    }
  };

  return (
    <div
      ref={menuRootRef}
      dir="rtl"
      role="region"
      aria-label="انتخاب جزیره مقصد"
      className="sea-menu fixed inset-0 z-20"
    >
      <button
        type="button"
        className="sea-close"
        aria-label="بستن منو و ورود"
        onClick={() => {
          if (isLeaving) return;
          setIsLeaving(true);
          if (cleanPathname !== "/assistants") {
            navigateWithWave("/assistants", onFinish);
          } else {
            triggerWave(onFinish);
          }
        }}
      >
        ×
      </button>

      <div ref={islandsRef} className="sea-islands bubble-in">
        {LOGIN_ISLAND_ITEMS.map((item, index) => {
          const itemPath = item.href.split("?")[0] || "/";
          const isActive = item.id === "assistants";

          return (
            <OceanLink
              key={item.id}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              onClick={(event) => {
                if (
                  event.defaultPrevented ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey ||
                  event.button !== 0
                ) {
                  return;
                }
                event.preventDefault();
                void sailTo(event.currentTarget, () => {
                  if (itemPath === cleanPathname) {
                    triggerWave(onFinish);
                  } else {
                    navigateWithWave(item.href, onFinish);
                  }
                });
              }}
              className="sea-island"
              data-sea-destination={item.id}
              style={
                isActive
                  ? {
                      backgroundColor: "var(--g-accent-soft)",
                      color: "var(--g-accent-ink)",
                    }
                  : {
                      color: "var(--g-text-secondary)",
                    }
              }
            >
              <Island variant={index % 4} terrain={index} />
              {renderIcon(item.icon, isActive)}
              {isActive && <Sailboat />}
              <span className="truncate">{item.label}</span>
            </OceanLink>
          );
        })}

        <button
          type="button"
          onClick={() => {
            if (isLeaving || sailingRef.current) return;
            setSeaVolume(Math.round(getIslandVolume() * 100));
            setThemeOpen((prev) => !prev);
          }}
          aria-expanded={themeOpen}
          className="sea-island"
          style={
            themeOpen
              ? {
                  backgroundColor: "var(--g-accent-soft)",
                  color: "var(--g-accent-ink)",
                }
              : {
                  color: "var(--g-text-secondary)",
                }
          }
        >
          <Island variant={4} terrain={LOGIN_ISLAND_ITEMS.length} />
          <ThemeModeIcon
            mode={mode === "auto" ? activePeriod : mode}
            className="h-7 w-7"
          />
          <span className="truncate">تنظیمات</span>
        </button>

        {themeOpen && (
          <div
            role="region"
            aria-label="تنظیمات"
            className="sea-settings-map absolute left-1/2 top-1/2 z-50 max-h-[75dvh] w-72 max-w-full -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl p-2.5"
          >
            <div
              className="flex items-center justify-between gap-2 border-b px-2.5 py-2"
              style={{ borderColor: "var(--g-border)" }}
            >
              <div className="flex items-center gap-2">
                <GorillaBrandIcon className="h-6 w-6 shrink-0" />
                <span className="text-xs font-extrabold" style={{ color: "var(--g-text)" }}>
                  تنظیمات
                </span>
              </div>
              <span
                className="text-[10px] font-bold"
                style={{ color: "var(--g-accent-ink)" }}
              >
                {activePeriodLabel}
              </span>
            </div>

            {sessionUser && (
              <AccountSettingsCard
                user={sessionUser}
                wallet={wallet}
                onRequestLogout={() => {
                  setThemeOpen(false);
                  requestLogout();
                }}
              />
            )}

            <label className="mx-2 my-2 block text-xs font-bold" style={{ color: "var(--g-text)" }}>
              <span className="flex justify-between gap-2">
                صدای پس‌زمینهٔ دریا
                <span aria-hidden="true">{seaVolume.toLocaleString("fa-IR")}٪</span>
              </span>
              <input
                className="mt-1 w-full accent-[#087ab2]"
                type="range"
                min={0}
                max={100}
                value={seaVolume}
                onChange={(event) => {
                  const volume = event.currentTarget.valueAsNumber;
                  setSeaVolume(volume);
                  setIslandVolume(volume / 100);
                  resumeIslandAudio();
                }}
              />
            </label>

            <div
              role="group"
              aria-label="تم محیط"
              className="mt-1 space-y-1 border-t pt-1"
              style={{ borderColor: "var(--g-border)" }}
            >
              {THEME_MODE_OPTIONS.map((option) => {
                const selected = mode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setMode(option.id)}
                    className="tg-btn group flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-start"
                    style={{
                      backgroundColor: selected ? "var(--g-accent-soft)" : "transparent",
                      color: "var(--g-text)",
                    }}
                  >
                    <span
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border"
                      style={{
                        borderColor: selected ? "var(--g-border-strong)" : "var(--g-border)",
                        backgroundColor: "var(--g-surface-muted)",
                      }}
                    >
                      <ThemeModeIcon mode={option.id} className="h-7 w-7" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold">{option.label}</span>
                      <span
                        className="block text-[10px]"
                        style={{ color: "var(--g-text-muted)" }}
                      >
                        {option.id === "auto"
                          ? `ساعت سیستم (${activePeriodLabel})`
                          : option.subtitle}
                      </span>
                    </span>
                    {selected && (
                      <span
                        className="text-xs font-extrabold"
                        style={{ color: "var(--g-accent-ink)" }}
                      >
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
