"use client";

import { useState } from "react";
import { BACKDROP_ASSETS, THEME_MODE_OPTIONS } from "@/lib/gorilai/environment/timePeriod";
import { useThemeMode } from "@/lib/gorilai/environment/themeStore";
import { useSession } from "@/lib/auth/sessionStore";
import { ThemeModeIcon } from "./AnimatedIcons";

export function AdminDashboardHeader({ onLocalLogout }: { onLocalLogout: () => void }) {
  const { mode, activePeriod, setMode } = useThemeMode();
  const { user, requestLogout } = useSession();
  const [open, setOpen] = useState(false);

  return (
    <header className="relative z-50 flex items-center justify-end gap-3 border-b px-4 py-3" style={{ backgroundColor: "var(--g-header-bg)", borderColor: "var(--g-border)" }}>
      <div className="relative">
        <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} className="rounded-xl border px-3 py-2 text-sm font-bold" style={{ backgroundColor: "var(--g-surface-soft)", borderColor: "var(--g-border-strong)", color: "var(--g-text)" }}>
          <span className="inline-flex items-center gap-2"><ThemeModeIcon mode={mode === "auto" ? activePeriod : mode} className="h-4 w-4" />{mode === "auto" ? "تم خودکار" : BACKDROP_ASSETS[activePeriod].shortLabel}</span>
        </button>
        {open && <div className="absolute end-0 top-full z-50 mt-2 w-52 rounded-xl border p-1 shadow-xl" style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border-strong)" }}>
          {THEME_MODE_OPTIONS.map((option) => <button key={option.id} type="button" onClick={() => { setMode(option.id); setOpen(false); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-bold" style={{ backgroundColor: mode === option.id ? "var(--g-accent-soft)" : "transparent", color: "var(--g-text)" }}><ThemeModeIcon mode={option.id} className="h-4 w-4" />{option.label}</button>)}
        </div>}
      </div>
      <button type="button" onClick={() => user?.role === "admin" ? requestLogout() : onLocalLogout()} className="rounded-xl border px-3 py-2 text-sm font-bold" style={{ backgroundColor: "var(--g-danger-bg)", borderColor: "var(--g-danger-border)", color: "var(--g-danger-text)" }}>خروج</button>
    </header>
  );
}
