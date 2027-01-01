"use client";

import {
  getIslandVolume,
  playOceanWaveSound,
  resumeIslandAudio,
  setIslandVolume,
  startIslandSound,
} from "@/lib/gorilai/audio/soundEngine";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
import { Island, Sailboat, SeaScenery } from "./SeaScenery";
import { useSession } from "@/lib/auth/sessionStore";

export { SeaScenery } from "./SeaScenery";

export interface MobileDockActionItem {
  id: string;
  label: string;
  onClick?: () => void;
  destinationId?: string;
  href?: string;
  active?: boolean;
  icon: "chat" | "room" | "explore" | "customize";
}

export function MobileBottomDock({
  ambientPlaying = false,
  items,
  besideComposer = false,
  hidden = false,
  ariaLabel = "ناوبری موبایل",
}: {
  ambientPlaying?: boolean;
  items: MobileDockActionItem[];
  besideComposer?: boolean;
  hidden?: boolean;
  ariaLabel?: string;
}) {
  const pathname = usePathname();
  const { navigateWithWave } = useOceanWave();
  const { user: sessionUser, wallet, openAuthModal, requestLogout } = useSession();
  const { mode, activePeriod, setMode } = useThemeMode();
  const [themeOpen, setThemeOpen] = useState(false);
  const [seaVolume, setSeaVolume] = useState(100);
  const themeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!themeOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(event.target as Node)) {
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

  const stopSound = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => {
    stopSound.current?.();
    stopSound.current = undefined;
  }, [hidden]);
  const dialog = useRef<HTMLDialogElement>(null);
  const sailing = useRef<Animation | null>(null);
  const [closing, setClosing] = useState(false);
  const closeMenu = () => {
    if (closing) return;
    sailing.current?.cancel();
    sailing.current = null;
    setThemeOpen(false);
    stopSound.current?.();
    stopSound.current = undefined;
    setClosing(true);
    playOceanWaveSound();
  };

  useEffect(() => () => sailing.current?.cancel(), []);

  const sailTo = async (target: HTMLElement, navigate: () => void) => {
    if (closing || sailing.current) return;
    const boat = dialog.current?.querySelector<SVGElement>(".sea-boat");
    const origin = boat?.parentElement;
    if (boat && origin && !target.contains(boat) && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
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
          { transform: `translate(-8px,${waterOffset}px) rotate(5deg)`, offset: .24 },
          { transform: `translate(${x - 8}px,${waterOffset}px) rotate(-5deg)`, offset: .76 },
          { transform: `translate(${x}px,${y}px)` },
        ],
        { duration: 750, easing: "ease-in-out", fill: "forwards" },
      );
      sailing.current = animation;
      try {
        await animation.finished;
      } catch {
        return;
      }
    }
    closeMenu();
    navigate();
  };

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => {
      dialog.current?.close();
      setClosing(false);
    }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 680);
    return () => window.clearTimeout(timer);
  }, [closing]);

  if (hidden) return null;

  const activePeriodLabel = BACKDROP_ASSETS[activePeriod].shortLabel;
  const renderIcon = (icon: MobileDockActionItem["icon"], isActive: boolean) => {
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
    <>
      <button type="button" className="sea-launch" data-composer={besideComposer} aria-label="باز کردن منوی اصلی"
        aria-haspopup="dialog" onClick={() => {
          dialog.current?.showModal();
          if (!ambientPlaying) stopSound.current = startIslandSound();
          playOceanWaveSound();
        }}>
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          {[8,14,20].map(y => <path key={y} transform={"translate(0 " + y + ")"} d="M3 0 Q6 -4 11 0 T20 0 Q23 -2 25 0"/>)}
        </svg>
      </button>
      <dialog ref={dialog} aria-label={ariaLabel} className="sea-dialog" data-closing={closing}
        onCancel={event => { event.preventDefault(); if (!themeOpen) closeMenu(); }}>
        <div className="sea-water sea-scenery">
          <SeaScenery />
          <svg className="sea-crest" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden="true">
            <path fill="#dafefa" d="M0 80 Q150 -40 300 65 T600 65 T900 65 T1200 65 V160 H0Z"/>
            <path fill="#65e3dd" d="M0 95 Q150 -15 300 80 T600 80 T900 80 T1200 80 V160 H0Z"/>
            <path fill="#1bc1c6" d="M0 115 Q150 15 300 100 T600 100 T900 100 T1200 100 V160 H0Z"/>
          </svg>
        </div>
        <div className="sea-menu" dir="rtl">
          <button type="button" className="sea-close" aria-label="بستن منو" onClick={closeMenu}>×</button>
          <div ref={themeMenuRef} className="sea-islands">
        {items.map((item, index) => {
          const isActive =
            typeof item.active === "boolean"
              ? item.active
              : item.href
                ? item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href.split("?")[0]
                : false;

          const itemStyle = isActive
            ? {
                backgroundColor: "var(--g-accent-soft)",
                color: "var(--g-accent-ink)",
              }
            : {
                color: "var(--g-text-secondary)",
              };

          if (item.href) {
            return (
              <OceanLink
                key={item.id}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                onClick={event => {
                  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                  event.preventDefault();
                  const href = item.href;
                  if (href) void sailTo(event.currentTarget, () => navigateWithWave(href));
                }}
                className="sea-island"
                data-sea-destination={item.id}
                style={itemStyle}
              >
                <Island variant={index % 4} terrain={index} />
                {renderIcon(item.icon, isActive)}
                {isActive && <Sailboat />}
                <span className="truncate">{item.label}</span>
              </OceanLink>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => {
                if (sailing.current || closing) return;
                const destination = item.destinationId
                  ? dialog.current?.querySelector<HTMLElement>(`[data-sea-destination="${CSS.escape(item.destinationId)}"]`)
                  : null;
                if (destination && item.onClick) {
                  void sailTo(destination, item.onClick);
                } else {
                  closeMenu();
                  item.onClick?.();
                }
              }}
              className="sea-island"
              style={itemStyle}
            >
              <Island variant={index % 4} terrain={index} />
              {renderIcon(item.icon, isActive)}
              {isActive && <Sailboat />}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            if (sailing.current || closing) return;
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
          <Island variant={4} terrain={items.length} />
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
            className="sea-settings-map absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 max-h-[75dvh] overflow-y-auto w-72 max-w-full rounded-2xl p-2.5"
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

            {sessionUser ? (
              <AccountSettingsCard
                user={sessionUser}
                wallet={wallet}
                onRequestLogout={() => {
                  setThemeOpen(false);
                  stopSound.current?.();
                  stopSound.current = undefined;
                  dialog.current?.close();
                  requestLogout();
                }}
              />
            ) : (
              <div
                className="mx-1.5 mt-2 rounded-xl border px-2.5 py-2 text-xs"
                style={{
                  borderColor: "var(--g-border)",
                  backgroundColor: "var(--g-surface-soft)",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    closeMenu();
                    openAuthModal();
                  }}
                  className="tg-btn min-h-[36px] w-full rounded-lg bg-[#087f8c] px-3 py-1.5 text-xs font-extrabold text-white"
                >
                  ورود به حساب
                </button>
              </div>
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
            <div role="group" aria-label="تم محیط" className="mt-1 space-y-1 border-t pt-1" style={{ borderColor: "var(--g-border)" }}>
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
                      backgroundColor: selected
                        ? "var(--g-accent-soft)"
                        : "transparent",
                      color: "var(--g-text)",
                    }}
                  >
                    <span
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-lg border"
                      style={{
                        borderColor: selected
                          ? "var(--g-border-strong)"
                          : "var(--g-border)",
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
      </dialog>
    </>
  );
}
