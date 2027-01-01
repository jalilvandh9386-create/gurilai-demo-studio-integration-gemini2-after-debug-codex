"use client";

import { useEffect, useRef, useState } from "react";
import { KeyRound, Phone } from "lucide-react";
import { GurilaiStudioEmbed } from "@/components/studio-embed";
import { authApi } from "@/lib/api/backendClient";
import { useSession } from "@/lib/auth/sessionStore";
import { normalizeValidIranPhone } from "@/lib/validation/phone";
import { playBananaBurst } from "./banana-burst";
import { GorilaiAuthShell } from "./GorilaiAuthShell";
import { MobileBottomDock } from "./MobileBottomDock";

export function AdminCharacterStudioWorkspace({
  requestedRoleId,
}: {
  requestedRoleId?: string;
}) {
  const { user: sessionUser, token: sessionToken, setSession, setAdminUnlocked } = useSession();
  const [authLoading, setAuthLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [loginMode, setLoginMode] = useState<"credentials" | "passcode">("credentials");
  const [manualAdminToken, setManualAdminToken] = useState<string | null>(null);
  const [adminPhone, setAdminPhone] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [passcodeInput, setPasscodeInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submitBtnRef = useRef<HTMLButtonElement>(null);

  const adminToken =
    manualAdminToken || (sessionUser?.role === "admin" && sessionToken ? sessionToken : null);

  useEffect(() => {
    setAdminUnlocked(Boolean(adminToken));
    return () => setAdminUnlocked(false);
  }, [adminToken, setAdminUnlocked]);

  useEffect(() => {
    void fetch("/api/admin/auth", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        setNeedsSetup(Boolean(data.needsSetup));
        setAuthLoading(false);
      })
      .catch(() => {
        setAuthLoading(false);
      });
  }, []);

  async function handleAuthSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;

    let validPhone = "";
    if (loginMode === "credentials") {
      const normalized = normalizeValidIranPhone(adminPhone);
      if (!normalized) {
        setAuthError("شماره موبایل معتبر نیست (باید ۱۱ رقم و با ۰۹ شروع شود، مثال: 09156858168).");
        return;
      }
      validPhone = normalized;
    }

    playBananaBurst(submitBtnRef.current);
    setPending(true);
    setAuthError(null);
    try {
      if (loginMode === "credentials") {
        const res = await authApi.adminCredentialsLogin(validPhone, adminPassword);
        setSession({ token: res.token, user: res.user });
        setManualAdminToken(res.token);
        setAdminPassword("");
        return;
      }

      try {
        const backendRes = await authApi.adminLogin(passcodeInput);
        if (backendRes.isAdmin && backendRes.token) {
          setPasscodeInput("");
          setManualAdminToken(backendRes.token);
          setSession({ token: backendRes.token, user: { id: 0, phone: "", name: "Admin", role: "admin" } });
          return;
        }
      } catch (backendErr) {
        const msg = backendErr instanceof Error ? backendErr.message : "";
        if (!/503|اتصال به سرور مرکزی|failed to fetch|ADMIN_PASSCODE/i.test(msg)) {
          setAuthError(msg || "رمز مدیریت اشتباه است.");
          return;
        }
      }

      const response = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: needsSetup ? "setup" : "login", passcode: passcodeInput }),
      });
      const data = await response.json();
      if (response.status === 409) setNeedsSetup(false);
      if (!response.ok || !data.isAdmin || !data.token) {
        setAuthError(response.status === 401 ? "رمز عبور اشتباه است." : "ورود انجام نشد. دوباره تلاش کنید.");
        return;
      }
      setPasscodeInput("");
      setManualAdminToken(data.token);
    } catch (err) {
      const maybe = err as { status?: number; backendUnavailable?: boolean };
      const offline =
        Boolean(maybe?.backendUnavailable) ||
        maybe?.status === 503 ||
        (err instanceof Error && /failed to fetch|اتصال به سرور مرکزی/i.test(err.message));

      if (loginMode === "credentials" && offline) {
        setAuthError("سرور مرکزی (MariaDB) روشن نیست؛ برای تست در حالت پیش‌نمایش از تب «رمز مستر سرور» وارد شوید.");
      } else {
        setAuthError(err instanceof Error ? err.message : "ارتباط با سرور برقرار نشد.");
      }
    } finally {
      setPending(false);
    }
  }

  if (adminToken) {
    return (
      <div className="relative z-10 min-h-dvh pb-24 max-md:pt-safe md:pb-14">
        <GurilaiStudioEmbed
          apiBaseUrl="/api"
          adminToken={adminToken}
          initialRoleId={requestedRoleId}
        />
        <MobileBottomDock
          ariaLabel="منوی اصلی"
          items={[
            { id: "chat", label: "گفتگو", icon: "chat", href: "/" },
            { id: "room", label: "ایجنت روم", icon: "room", href: "/room" },
            {
              id: "admin",
              label: "تنظیمات",
              icon: "customize",
              href: requestedRoleId
                ? `/admin?role=${encodeURIComponent(requestedRoleId)}`
                : "/admin",
            },
            { id: "studio", label: "استودیو", icon: "customize", active: true },
          ]}
        />
      </div>
    );
  }

  return (
    <GorilaiAuthShell
      title="ورود به استودیوی شخصیت"
      subtitle="برای ورود به استودیو، شماره موبایل و رمز مدیریت را وارد کن"
    >
      <form onSubmit={handleAuthSubmit} className="grid gap-4">
        <div
          className="grid grid-cols-2 gap-1.5 rounded-2xl border p-1 text-xs font-extrabold"
          style={{
            backgroundColor: "var(--g-surface-soft)",
            borderColor: "var(--g-border-strong)",
          }}
        >
          <button
            type="button"
            onClick={() => {
              setLoginMode("credentials");
              setAuthError(null);
            }}
            className="min-h-[38px] rounded-xl py-1.5 transition"
            style={{
              backgroundColor: loginMode === "credentials" ? "var(--g-cta-bg)" : "transparent",
              color: loginMode === "credentials" ? "var(--g-cta-text)" : "var(--g-text-secondary)",
            }}
          >
            موبایل + رمز ادمین
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode("passcode");
              setAuthError(null);
            }}
            className="min-h-[38px] rounded-xl py-1.5 transition"
            style={{
              backgroundColor: loginMode === "passcode" ? "var(--g-cta-bg)" : "transparent",
              color: loginMode === "passcode" ? "var(--g-cta-text)" : "var(--g-text-secondary)",
            }}
          >
            رمز مستر سرور
          </button>
        </div>

        {loginMode === "credentials" ? (
          <>
            <label className="grid gap-1.5 text-xs font-extrabold sm:text-sm">
              <span className="flex items-center gap-1.5">
                <Phone size={15} /> شماره موبایل ادمین
              </span>
              <input
                type="tel"
                dir="ltr"
                autoFocus
                required
                placeholder="09156858168"
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                className="auth-input-solid min-h-[46px] rounded-2xl px-3.5 py-2.5 text-sm font-bold outline-none transition"
              />
            </label>
            <label className="grid gap-1.5 text-xs font-extrabold sm:text-sm">
              <span className="flex items-center gap-1.5">
                <KeyRound size={15} /> رمز ادمین
              </span>
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                className="auth-input-solid min-h-[46px] rounded-2xl px-3.5 py-2.5 text-sm font-bold outline-none transition"
              />
            </label>
          </>
        ) : (
          <label className="grid gap-1.5 text-xs font-extrabold sm:text-sm">
            <span className="flex items-center gap-1.5">
              <KeyRound size={15} />
              {needsSetup ? "یک رمز مدیریت تعیین کنید (حداقل ۴ نویسه)" : "رمز مستر سرور"}
            </span>
            <input
              type="password"
              autoFocus
              required
              minLength={4}
              maxLength={128}
              autoComplete={needsSetup ? "new-password" : "current-password"}
              value={passcodeInput}
              onChange={(event) => setPasscodeInput(event.target.value)}
              className="auth-input-solid min-h-[46px] rounded-2xl px-3.5 py-2.5 text-sm font-bold outline-none transition"
            />
          </label>
        )}

        <button
          ref={submitBtnRef}
          type="submit"
          disabled={pending || (loginMode === "passcode" && authLoading)}
          className="tg-btn auth-cta-solid mt-1 flex min-h-[48px] items-center justify-center rounded-2xl px-5 py-3 text-sm font-extrabold disabled:opacity-60"
        >
          {pending ? "در حال بررسی…" : "ورود به استودیو"}
        </button>

        {authError && (
          <p
            role="alert"
            className="rounded-2xl border px-3.5 py-2.5 text-xs font-extrabold"
            style={{
              backgroundColor: "var(--g-surface-strong)",
              borderColor: "var(--g-danger-border)",
              color: "var(--g-danger-text)",
            }}
          >
            {authError}
          </p>
        )}
      </form>
    </GorilaiAuthShell>
  );
}
