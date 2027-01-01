"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  BACKDROP_ASSETS,
  THEME_MODE_OPTIONS,
} from "@/lib/gorilai/environment/timePeriod";
import { useThemeMode } from "@/lib/gorilai/environment/themeStore";
import {
  CustomizeToolsIcon,
  GorillaBrandIcon,
  ThemeModeIcon,
} from "./AnimatedIcons";
import { OceanLink } from "./PixelLeafTransition";

const NAV = [
  { href: "/", label: "چت" },
  { href: "/room", label: "دورهمی" },
  { href: "/admin", label: "کمد من" },
];

export function AppHeader({
  action,
  className = "",
}: {
  action?: React.ReactNode;
  className?: string;
}) {
  const pathname = usePathname();
  const { mode, activePeriod, setMode } = useThemeMode();
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!themeMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setThemeMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [themeMenuOpen]);

  const activePeriodLabel = BACKDROP_ASSETS[activePeriod].shortLabel;
  const buttonLabel = mode === "auto" ? activePeriodLabel : activePeriodLabel;

  return (
    <header
      className={`sticky top-0 z-40 border-b glass-panel mobile-no-blur transition-colors duration-300 ${className}`}
      style={{
        backgroundColor: "var(--g-header-bg)",
        borderColor: "var(--g-border)",
      }}
    >
      <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
        {/* Zone 1: Brand Wordmark */}
        <OceanLink
          href="/"
          className="group flex shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1FD1B6]"
        >
          <GorillaBrandIcon className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
          <span
            className="font-display text-xl tracking-wide sm:text-2xl"
            style={{ color: "var(--g-text)" }}
          >
            گوریلای
          </span>
        </OceanLink>

        {/* Zone 2: Clean Short Navigation */}
        <nav
          aria-label="ناوبری اصلی"
          className="hidden items-center gap-1 rounded-2xl p-1 md:flex"
          style={{
            backgroundColor: "var(--g-surface-muted)",
          }}
        >
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <OceanLink
                key={item.href}
                href={item.href}
                className="tactile-btn shrink-0 whitespace-nowrap rounded-xl px-5 py-1.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1FD1B6]"
                style={{
                  backgroundColor: active ? "var(--g-surface)" : "transparent",
                  color: active ? "var(--g-text)" : "var(--g-text-muted)",
                  boxShadow: active ? "var(--g-card-lip)" : "none",
                }}
              >
                {item.label}
              </OceanLink>
            );
          })}
        </nav>

        {/* Zone 3: Mood Switcher + Playful Primary CTA */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setThemeMenuOpen((prev) => !prev)}
              aria-expanded={themeMenuOpen}
              aria-haspopup="listbox"
              aria-label="نور و حال‌وهوا"
              title="نور و حال‌وهوا"
              className="tactile-btn group flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-2xl border px-3 text-xs font-bold"
              style={{
                backgroundColor: "var(--g-surface)",
                borderColor: "var(--g-border)",
                color: "var(--g-text)",
                boxShadow: "var(--g-card-lip)",
              }}
            >
              <ThemeModeIcon
                mode={mode === "auto" ? activePeriod : mode}
                className="h-4 w-4 shrink-0"
              />
              <span>{buttonLabel}</span>
            </button>

            {themeMenuOpen && (
              <div
                role="listbox"
                aria-label="نور و حال‌وهوا"
                className="bubble-in absolute end-0 top-full z-50 mt-2.5 w-56 overflow-hidden rounded-3xl border p-2"
                style={{
                  backgroundColor: "var(--g-surface-strong)",
                  borderColor: "var(--g-border)",
                  boxShadow: "var(--g-shadow)",
                }}
              >
                <div
                  className="px-3 py-1.5 text-xs font-bold"
                  style={{ color: "var(--g-text-muted)" }}
                >
                  نور و حال‌وهوا
                </div>
                <div className="space-y-1">
                  {THEME_MODE_OPTIONS.map((option) => {
                    const selected = mode === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          setMode(option.id);
                          setThemeMenuOpen(false);
                        }}
                        className="tactile-btn flex w-full items-center gap-2.5 rounded-2xl px-2.5 py-2 text-start"
                        style={{
                          backgroundColor: selected
                            ? "var(--g-accent-soft)"
                            : "transparent",
                          color: "var(--g-text)",
                        }}
                      >
                        <span
                          className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl border border-black/10 bg-cover bg-center"
                          style={
                            option.id === "auto"
                              ? { backgroundColor: "var(--g-surface-muted)" }
                              : {
                                  backgroundImage: `url(${BACKDROP_ASSETS[option.id].mobile})`,
                                }
                          }
                        >
                          {option.id === "auto" && (
                            <ThemeModeIcon mode="auto" className="h-4 w-4" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-bold">
                            {option.label}
                          </span>
                          <span
                            className="block text-[10px]"
                            style={{ color: "var(--g-text-muted)" }}
                          >
                            {option.id === "auto"
                              ? `هماهنگ با ساعت (${activePeriodLabel})`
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

          <OceanLink
            href="/admin"
            aria-label="کمد من"
            className="tactile-btn grid h-9 w-9 place-items-center rounded-2xl border sm:hidden"
            style={{
              backgroundColor: "var(--g-surface)",
              borderColor: "var(--g-border)",
              color: "var(--g-text)",
              boxShadow: "var(--g-card-lip)",
            }}
          >
            <CustomizeToolsIcon className="h-4 w-4" />
          </OceanLink>

          <div className="hidden shrink-0 items-center sm:flex">
            {action ?? (
              <OceanLink
                href="/admin"
                className="tactile-cta shrink-0 whitespace-nowrap rounded-2xl px-4 py-2 text-xs font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1FD1B6]"
              >
                یه گوریل بساز
              </OceanLink>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
