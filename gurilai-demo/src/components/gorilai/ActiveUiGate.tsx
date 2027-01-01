"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { RegisteredUi, UiConfigResponse } from "@/lib/api/backendClient";

function isAdminPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname.startsWith("/admin/dashboard")
  );
}

function buildSafeThemeIframeSrc(ui: RegisteredUi): string | null {
  const raw = (ui.url || "").trim();
  if (!raw || raw === "/") return null;

  if (raw.startsWith("/") && !raw.startsWith("//")) {
    const sep = raw.includes("?") ? "&" : "?";
    return `${raw}${sep}api=${encodeURIComponent("/api/backend")}`;
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (!parsed.searchParams.has("api")) {
      parsed.searchParams.set("api", "/api/backend");
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Checks the active UI stored in MariaDB via /api/backend/ui/config.
 * Admin dashboard and character studio routes always bypass the gate so admins can never be locked out.
 */
export function ActiveUiGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [activeExternalUi, setActiveExternalUi] = useState<{
    id: string;
    name: string;
    src: string;
  } | null>(null);

  useEffect(() => {
    if (isAdminPath(pathname)) {
      return;
    }

    let cancelled = false;
    fetch("/api/backend/ui/config", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<UiConfigResponse>) : null))
      .then((data) => {
        if (cancelled || !data?.activeUi) return;
        const ui = data.activeUi;
        if (ui.id === "tropical-web" || ui.mode === "builtin" || ui.url === "/") {
          setActiveExternalUi(null);
          return;
        }
        const src = buildSafeThemeIframeSrc(ui);
        if (!src) {
          setActiveExternalUi(null);
          return;
        }
        setActiveExternalUi({ id: ui.id, name: ui.name, src });
      })
      .catch(() => {
        if (!cancelled) setActiveExternalUi(null);
      });

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  if (!isAdminPath(pathname) && activeExternalUi) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950">
        <iframe
          key={activeExternalUi.id}
          title={activeExternalUi.name}
          src={activeExternalUi.src}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          className="h-full w-full border-0"
        />
      </div>
    );
  }

  return <>{children}</>;
}
