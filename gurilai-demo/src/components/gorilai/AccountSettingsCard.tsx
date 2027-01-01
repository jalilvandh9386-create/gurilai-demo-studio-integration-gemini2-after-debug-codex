"use client";

import { useState } from "react";
import { ChevronDown, Coins, LogOut, UserRound } from "lucide-react";
import type { BackendUser, BackendWallet } from "@/lib/api/backendClient";

export interface AccountSettingsCardProps {
  user: BackendUser;
  wallet: BackendWallet | null;
  onRequestLogout: () => void;
}

/**
 * Collapsible account dropdown box inside the Settings map panel:
 * shows only the user icon, name, and dropdown chevron by default;
 * expands cleanly to reveal token balance and logout button on click.
 */
export function AccountSettingsCard({
  user,
  wallet,
  onRequestLogout,
}: AccountSettingsCardProps) {
  const [expanded, setExpanded] = useState(false);
  const displayName = user.name?.trim() || user.phone;
  const tokens = (wallet?.availableTokens ?? 0).toLocaleString("fa-IR");

  return (
    <div
      className="mx-1.5 mt-2.5 overflow-hidden rounded-2xl border shadow-sm"
      style={{
        borderColor: "var(--g-border-strong)",
        backgroundColor: "rgba(255, 248, 229, 0.88)",
      }}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="tg-btn flex min-h-[46px] w-full items-center gap-2.5 px-3 py-2 text-start transition-colors hover:bg-[#f2dfb3]/60"
      >
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border"
          style={{
            borderColor: "var(--g-border)",
            backgroundColor: "var(--g-surface-soft)",
            color: "var(--g-accent-ink)",
          }}
        >
          <UserRound size={16} strokeWidth={2.2} />
        </span>
        <span
          className="min-w-0 flex-1 truncate text-xs font-extrabold"
          style={{ color: "var(--g-text)" }}
        >
          {displayName}
        </span>
        <ChevronDown
          size={16}
          strokeWidth={2.4}
          className={`shrink-0 transition-transform duration-200 ${
            expanded ? "rotate-180" : ""
          }`}
          style={{ color: "var(--g-text-muted)" }}
        />
      </button>

      {expanded && (
        <div
          className="space-y-2 border-t px-3 pb-3 pt-2.5"
          style={{ borderColor: "var(--g-border)" }}
        >
          <div
            className="flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2"
            style={{
              borderColor: "var(--g-border)",
              backgroundColor: "rgba(217, 236, 218, 0.58)",
            }}
          >
            <span
              className="flex items-center gap-1.5 text-[11px] font-bold"
              style={{ color: "var(--g-accent-ink)" }}
            >
              <Coins size={14} strokeWidth={2.2} />
              موجودی توکن
            </span>
            <span
              className="text-sm font-extrabold tabular-nums"
              style={{ color: "var(--g-accent-ink)" }}
            >
              {tokens}
            </span>
          </div>

          <button
            type="button"
            onClick={onRequestLogout}
            className="tg-btn flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-700/30 bg-rose-600/10 px-3 py-1.5 text-xs font-extrabold text-rose-900 transition-colors hover:bg-rose-600/20"
          >
            <LogOut size={14} strokeWidth={2.2} />
            خروج
          </button>
        </div>
      )}
    </div>
  );
}
