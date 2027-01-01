"use client";

import { useRef, useState } from "react";
import { KeyRound, Phone, User, X } from "lucide-react";
import {
  authApi,
  type BackendUser,
  type BackendWallet,
} from "@/lib/api/backendClient";
import { normalizeValidIranPhone, toAsciiDigits } from "@/lib/validation/phone";
import { playBananaBurst } from "./banana-burst";
import type { CSSProperties } from "react";
import { GorilaiAuthShell } from "./GorilaiAuthShell";
import { Island } from "./SeaScenery";

export interface OtpAuthModalProps {
  open: boolean;
  mode?: "gate" | "modal";
  onClose: () => void;
  onAuthenticated: (session: {
    token: string;
    user: BackendUser;
    wallet?: BackendWallet | null;
  }) => void;
}

/**
 * Glassmorphic OTP Sign-In / Sign-Up screen & modal.
 * Validates Iranian mobile phone format strictly and authenticates/registers users
 * exclusively against MariaDB via services/backend (no test/preview fallback).
 */
export function OtpAuthModal({
  open,
  mode = "modal",
  onClose,
  onAuthenticated,
}: OtpAuthModalProps) {
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [normalizedPhone, setNormalizedPhone] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);

  const requestBtnRef = useRef<HTMLButtonElement>(null);
  const verifyBtnRef = useRef<HTMLButtonElement>(null);

  if (!open) return null;

  function isBackendOffline(err: unknown): boolean {
    if (err instanceof TypeError) return true;
    const maybe = err as { status?: number; backendUnavailable?: boolean; message?: string };
    if (maybe?.backendUnavailable || maybe?.status === 503 || maybe?.status === 504) {
      return true;
    }
    if (typeof maybe?.message === "string") {
      return /failed to fetch|networkerror|load failed|اتصال به سرور مرکزی/i.test(maybe.message);
    }
    return false;
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || cleanName.length < 2) {
      setError("لطفاً نام خودت را وارد کن (حداقل ۲ حرف).");
      return;
    }

    const validPhone = normalizeValidIranPhone(phone);
    if (!validPhone) {
      setError("شماره موبایل معتبر نیست (باید ۱۱ رقم و با ۰۹ شروع شود، مثال: 09123456789).");
      return;
    }

    playBananaBurst(requestBtnRef.current);
    setBusy(true);
    setError(null);
    setInfo(null);
    setDevCode(null);
    setNormalizedPhone(validPhone);

    try {
      const res = await authApi.requestOtp(validPhone);
      setDevCode(res.devCode ?? null);
      setInfo(res.message || "کد تایید ارسال شد.");
      setStep("code");
    } catch (err) {
      if (isBackendOffline(err)) {
        setError(
          "سرور مرکزی (services/backend) یا دیتابیس MariaDB در دسترس نیست. ورود تستی غیرفعال است؛ لطفاً بک‌اند را روشن کنید.",
        );
        return;
      }

      setError(
        err instanceof Error
          ? err.message
          : "ارسال کد تایید ناموفق بود.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleanCode = toAsciiDigits(code).replace(/\D/g, "");
    if (!/^\d{6}$/.test(cleanCode)) {
      setError("لطفاً کد تایید ۶ رقمی معتبر وارد کن.");
      return;
    }

    playBananaBurst(verifyBtnRef.current);
    setBusy(true);
    setError(null);
    const targetPhone = normalizedPhone || normalizeValidIranPhone(phone) || phone.trim();

    try {
      const res = await authApi.verifyOtp(targetPhone, cleanCode, name.trim() || undefined);
      onAuthenticated({ token: res.token, user: res.user, wallet: res.wallet ?? undefined });

      setStep("phone");
      setCode("");
      setDevCode(null);
      onClose();
    } catch (err) {
      setError(
        isBackendOffline(err)
          ? "ارتباط با سرور تایید کد و MariaDB قطع شد. دوباره تلاش کنید."
          : err instanceof Error
            ? err.message
            : "کد تایید نامعتبر است.",
      );
    } finally {
      setBusy(false);
    }
  }

  const formContent = (
    <>
      {step === "phone" ? (
        <form onSubmit={handleRequestOtp} className="grid gap-4">
          <label className="grid gap-1.5 text-xs font-extrabold sm:text-sm">
            <span className="flex items-center gap-1.5">
              <User size={15} /> نام شما
            </span>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً مهلا"
              className="auth-input-solid min-h-[46px] rounded-2xl px-3.5 py-2.5 text-sm font-bold outline-none transition"
            />
          </label>

          <label className="grid gap-1.5 text-xs font-extrabold sm:text-sm">
            <span className="flex items-center gap-1.5">
              <Phone size={15} /> شماره موبایل
            </span>
            <input
              type="tel"
              dir="ltr"
              required
              inputMode="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (error) setError(null);
              }}
              placeholder="09123456789"
              className="auth-input-solid min-h-[46px] rounded-2xl px-3.5 py-2.5 text-sm font-bold outline-none transition"
            />
          </label>

          <button
            ref={requestBtnRef}
            type="submit"
            disabled={busy}
            className="tg-btn auth-cta-solid mt-1 flex min-h-[48px] items-center justify-center rounded-2xl px-5 py-3 text-sm font-extrabold disabled:opacity-60"
          >
            {busy ? "در حال ارسال…" : "دریافت کد تایید"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="grid gap-4">
          {devCode && (
            <div
              className="flex items-center justify-between gap-2 rounded-2xl border border-[#b47420] bg-[#fff7dc] px-3.5 py-2.5 text-xs text-[#452407] shadow-sm"
              role="status"
            >
              <div className="min-w-0">
                <span className="block font-bold">
                  کد تایید سرور (حالت توسعه کاوه‌نگار):
                </span>
                <span
                  dir="ltr"
                  className="inline-block font-mono text-base font-extrabold tracking-widest"
                >
                  {devCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCode(devCode)}
                className="shrink-0 rounded-xl border border-amber-600/40 bg-amber-500/25 px-3 py-1.5 text-[11px] font-extrabold transition hover:bg-amber-500/35"
              >
                درج خودکار
              </button>
            </div>
          )}

          <label className="grid gap-1.5 text-xs font-extrabold sm:text-sm">
            <span className="flex items-center gap-1.5">
              <KeyRound size={15} /> کد ۶ رقمی ارسال‌شده به {normalizedPhone || phone}
            </span>
            <input
              type="text"
              dir="ltr"
              inputMode="numeric"
              required
              autoFocus
              maxLength={6}
              value={code}
              onChange={(e) => setCode(toAsciiDigits(e.target.value).replace(/\D/g, ""))}
              placeholder="123456"
              className="auth-input-solid min-h-[48px] rounded-2xl px-3.5 py-2.5 text-center text-lg font-extrabold tracking-widest outline-none transition"
            />
          </label>

          <button
            ref={verifyBtnRef}
            type="submit"
            disabled={busy}
            className="tg-btn auth-cta-solid mt-1 flex min-h-[48px] items-center justify-center rounded-2xl px-5 py-3 text-sm font-extrabold disabled:opacity-60"
          >
            {busy ? "در حال تایید…" : "تایید و ورود"}
          </button>

          <button
            type="button"
            onClick={() => {
              setStep("phone");
              setCode("");
              setDevCode(null);
              setError(null);
            }}
            className="text-xs font-extrabold underline underline-offset-4"
            style={{ color: "var(--g-text-secondary)" }}
          >
            ویرایش اسم یا شماره موبایل
          </button>
        </form>
      )}

      {info && (
        <p className="mt-3 text-xs font-extrabold" style={{ color: "var(--g-accent-ink)" }}>
          {info}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-3 rounded-2xl border px-3.5 py-2.5 text-xs font-extrabold"
          style={{
            backgroundColor: "var(--g-surface-strong)",
            borderColor: "var(--g-danger-border)",
            color: "var(--g-danger-text)",
          }}
        >
          {error}
        </p>
      )}
    </>
  );

  const islandBadge = (
    <div
      className="h-14 w-14 shrink-0"
      style={{ "--trim": "#fc674e" } as CSSProperties}
    >
      <Island variant={0} terrain={0} showSign={false} />
    </div>
  );

  if (mode === "gate") {
    return (
      <GorilaiAuthShell
        title="ورود به جزایر گوریلای"
        subtitle="برای ورود به جزایر گوریلای باید اسم و شماره تلفنت رو وارد کنی"
        badgeIcon={islandBadge}
        bareBadge
      >
        {formContent}
      </GorilaiAuthShell>
    );
  }

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="ورود به جزایر گوریلای"
    >
      <div className="auth-glass-card bubble-in relative w-full max-w-md rounded-3xl p-6 sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن"
          className="auth-input-solid absolute start-4 top-4 grid h-9 w-9 place-items-center rounded-xl"
        >
          <X size={16} />
        </button>

        <div className="mb-5 flex items-center gap-3.5">
          {islandBadge}
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold">ورود به جزایر گوریلای</h2>
            <p
              className="mt-1 text-xs font-semibold leading-5"
              style={{ color: "var(--g-text-secondary)" }}
            >
              برای ورود به جزایر گوریلای باید اسم و شماره تلفنت رو وارد کنی
            </p>
          </div>
        </div>

        {formContent}
      </div>
    </div>
  );
}
