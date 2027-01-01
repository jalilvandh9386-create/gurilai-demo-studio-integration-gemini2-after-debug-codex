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
import { OceanLink } from "./OceanWaveTransition";
import { useSession } from "@/lib/auth/sessionStore";

const NAV = [
  { href: "/", label: "گفتگو" },
  { href: "/room", label: "ایجنت روم" },
  { href: "/admin", label: "دستیارها و شخصی‌سازی" },
];

export function AppHeader({ action }: { action?: React.ReactNode }) {
  const pathname = usePathname();
  const { mode, activePeriod, setMode } = useThemeMode();
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const { user: sessionUser, wallet, openAuthModal, requestLogout } = useSession();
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
  const buttonLabel =
    mode === "auto" ? `خودکار · ${activePeriodLabel}` : activePeriodLabel;

  return (
    <header
      className="sticky top-0 z-40 hidden border-b glass-panel mobile-no-blur transition-colors duration-300 md:block"
      style={{
        backgroundColor: "var(--g-header-bg)",
        borderColor: "var(--g-border)",
      }}
    >
      <div className="mx-auto flex h-13 max-w-[1380px] items-center justify-between gap-3 px-3 sm:h-15 sm:gap-6 sm:px-6">
        {/* Zone 1: Brand Wordmark */}
        <OceanLink
          href="/"
          className="group flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35D6C8]"
        >
          <GorillaBrandIcon className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
          <span
            className="text-base font-extrabold tracking-tight sm:text-lg"
            style={{ color: "var(--g-text)" }}
          >
            گوریلای
          </span>
        </OceanLink>

        {/* Zone 2: Navigation Links */}
        <nav
          aria-label="ناوبری اصلی"
          className="hidden items-center gap-2 rounded-2xl border p-1 glass-soft md:flex"
          style={{
            backgroundColor: "var(--g-surface-soft)",
            borderColor: "var(--g-border)",
          }}
        >
          {NAV.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);
            return (
              <OceanLink
                key={item.href}
                href={item.href}
                className="tg-btn shrink-0 whitespace-nowrap rounded-xl px-4 py-1.5 text-xs font-bold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35D6C8] md:text-sm"
                style={{
                  backgroundColor: active ? "var(--g-accent-soft)" : "transparent",
                  color: active ? "var(--g-text)" : "var(--g-text-muted)",
                  borderColor: active ? "var(--g-border-strong)" : "transparent",
                }}
              >
                {item.label}
              </OceanLink>
            );
          })}
        </nav>

        {/* Zone 3: Theme Switcher + Primary Action */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {/* Time-of-Day Theme Selector (Auto + Morning/Noon/Afternoon/Night) */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setThemeMenuOpen((prev) => !prev)}
              aria-expanded={themeMenuOpen}
              aria-haspopup="listbox"
              aria-label="تغییر تم زمانی محیط"
              className="tg-btn group flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-bold glass-soft sm:px-3"
              style={{
                backgroundColor: "var(--g-surface-soft)",
                borderColor: "var(--g-border-strong)",
                color: "var(--g-text)",
              }}
            >
              <ThemeModeIcon
                mode={mode === "auto" ? activePeriod : mode}
                className="h-4 w-4 shrink-0"
              />
              <span>{buttonLabel}</span>
              <span
                aria-hidden="true"
                className={`text-[10px] transition-transform duration-150 ${
                  themeMenuOpen ? "rotate-180" : ""
                }`}
                style={{ color: "var(--g-text-muted)" }}
              >
                ▾
              </span>
            </button>

            {themeMenuOpen && (
              <div
                role="listbox"
                aria-label="انتخاب حالت زمان محیط"
                className="bubble-in glass-panel absolute end-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border p-1.5 shadow-2xl"
                style={{
                  backgroundColor: "var(--g-surface-strong)",
                  borderColor: "var(--g-border-strong)",
                  boxShadow: "var(--g-shadow)",
                }}
              >
                <div
                  className="px-2.5 py-1.5 text-[11px] font-bold"
                  style={{ color: "var(--g-text-muted)" }}
                >
                  حالت نمایش و پس‌زمینه محیط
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
                        className="tg-btn group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start"
                        style={{
                          backgroundColor: selected
                            ? "var(--g-accent-soft)"
                            : "transparent",
                          color: "var(--g-text)",
                        }}
                      >
                        <span
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border"
                          style={{
                            borderColor: selected
                              ? "var(--g-border-strong)"
                              : "var(--g-border)",
                            backgroundColor: "var(--g-surface-muted)",
                          }}
                        >
                          <ThemeModeIcon mode={option.id} className="h-4 w-4" />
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

          {sessionUser ? (
            <div className="hidden items-center gap-1.5 sm:flex">
              <span
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-bold glass-soft"
                style={{
                  backgroundColor: "var(--g-surface-soft)",
                  borderColor: "var(--g-border-strong)",
                  color: "var(--g-text)",
                }}
              >
                <span>{sessionUser.name || sessionUser.phone}</span>
                {wallet && (
                  <span
                    className="text-[11px] font-extrabold opacity-80"
                    style={{ color: "var(--g-accent-ink)" }}
                  >
                    · {wallet.availableTokens.toLocaleString("fa-IR")} توکن
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={requestLogout}
                className="tg-btn h-9 shrink-0 rounded-xl border px-2.5 text-xs font-bold glass-soft"
                style={{
                  backgroundColor: "var(--g-surface-soft)",
                  borderColor: "var(--g-border)",
                  color: "var(--g-text-muted)",
                }}
              >
                خروج
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openAuthModal}
              className="tg-btn hidden h-9 shrink-0 items-center whitespace-nowrap rounded-xl border px-3 text-xs font-bold glass-soft sm:flex"
              style={{
                backgroundColor: "var(--g-surface-soft)",
                borderColor: "var(--g-border)",
                color: "var(--g-text)",
              }}
            >
              ورود با موبایل
            </button>
          )}

          <OceanLink
            href="/admin"
            aria-label="تنظیمات و شخصی‌سازی دستیار"
            className="tg-btn group grid h-9 w-9 place-items-center rounded-xl border glass-soft sm:hidden"
            style={{
              backgroundColor: "var(--g-surface-soft)",
              borderColor: "var(--g-border)",
              color: "var(--g-text)",
            }}
          >
            <CustomizeToolsIcon className="h-4 w-4" />
          </OceanLink>

          <div className="hidden shrink-0 items-center sm:flex">
            {action ?? (
              <OceanLink
                href="/admin"
                className="tg-btn shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35D6C8]"
                style={{
                  backgroundColor: "var(--g-cta-bg)",
                  color: "var(--g-cta-text)",
                  boxShadow: "0 8px 20px -6px var(--g-cta-glow)",
                }}
              >
                ساخت دستیار جدید
              </OceanLink>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
