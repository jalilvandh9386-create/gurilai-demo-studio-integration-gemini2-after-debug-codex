"use client";

import { usePathname } from "next/navigation";
import { createPortal } from "react-dom";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { setPreferencesAuthToken } from "@/lib/preferences/dbPreferences";
import {
  authApi,
  isPreviewOtpToken,
  type BackendUser,
  type BackendWallet,
} from "@/lib/api/backendClient";
import { LoginIslandChooser } from "@/components/gorilai/LoginIslandChooser";
import { useOceanWave } from "@/components/gorilai/OceanWaveTransition";
import { OtpAuthModal } from "@/components/gorilai/OtpAuthModal";
import { RouteBackdrop } from "@/components/gorilai/RouteBackdrop";

const USER_GATED_ROUTES = new Set(["/", "/room", "/admin", "/assistants"]);
const ADMIN_ROUTES = new Set(["/admin/dashboard"]);

export function normalizeAppPath(pathname: string | null): string {
  if (!pathname) return "/";
  const clean = pathname.replace(/\/+$/, "");
  return clean || "/";
}

export function isUserGatedRoute(pathname: string | null): boolean {
  return USER_GATED_ROUTES.has(normalizeAppPath(pathname));
}

export function isAdminRoute(pathname: string | null): boolean {
  return ADMIN_ROUTES.has(normalizeAppPath(pathname));
}

export function isKnownAppRoute(pathname: string | null): boolean {
  const clean = normalizeAppPath(pathname);
  return USER_GATED_ROUTES.has(clean) || ADMIN_ROUTES.has(clean);
}

interface SessionContextValue {
  user: BackendUser | null;
  token: string | null;
  wallet: BackendWallet | null;
  isAuthenticated: boolean;
  isSelectingIsland: boolean;
  finishIslandSelection: () => void;
  voyageCamera: "idle" | "sailing" | "pullback";
  setVoyageCamera: (mode: "idle" | "sailing" | "pullback") => void;
  adminUnlocked: boolean;
  setAdminUnlocked: (unlocked: boolean) => void;
  authModalOpen: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  setSession: (
    next: {
      token: string;
      user: BackendUser;
      wallet?: BackendWallet | null;
    },
    options?: { openIslands?: boolean },
  ) => void;
  updateWallet: (wallet: BackendWallet | null) => void;
  refreshWallet: () => Promise<void>;
  logout: () => Promise<void>;
  requestLogout: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

/**
 * Shared in-memory authentication session & global route gate for the Gurilai web UI.
 * Unauthenticated users stay on the sea backdrop + treasure map login until OTP login succeeds,
 * then pick their destination island directly over that same sea backdrop before entering the app.
 * Tokens remain strictly in React state (never localStorage or sessionStorage).
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { triggerWave } = useOceanWave();
  const [user, setUser] = useState<BackendUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [wallet, setWallet] = useState<BackendWallet | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [isSelectingIsland, setIsSelectingIsland] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [voyageCamera, setVoyageCamera] = useState<"idle" | "sailing" | "pullback">("idle");

  const openAuthModal = useCallback(() => setAuthModalOpen(true), []);
  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);
  const finishIslandSelection = useCallback(() => setIsSelectingIsland(false), []);
  const requestLogout = useCallback(() => setLogoutConfirmOpen(true), []);
  const cancelLogout = useCallback(() => setLogoutConfirmOpen(false), []);

  useEffect(() => {
    void setPreferencesAuthToken(token);
  }, [token]);

  useEffect(() => {
    let active = true;
    void fetch("/api/session/restore", { cache: "no-store" })
      .then(async (res) => res.ok ? res.json() : null)
      .then((data) => {
        if (active && data?.ok && data.token && data.user) {
          setToken(data.token);
          setUser(data.user);
          setWallet(data.wallet ?? null);
        }
      })
      .catch(() => {})
      .finally(() => { if (active) setRestoring(false); });
    return () => { active = false; };
  }, []);

  const refreshWalletWithToken = useCallback(async (activeToken: string) => {
    if (isPreviewOtpToken(activeToken)) return;
    try {
      const me = await authApi.getMe(activeToken);
      setUser(me.user);
      setWallet(me.wallet);
    } catch {
      // Keep current session silently if backend is temporarily unreachable
    }
  }, []);

  const setSession = useCallback(
    (
      next: {
        token: string;
        user: BackendUser;
        wallet?: BackendWallet | null;
      },
      options?: { openIslands?: boolean },
    ) => {
      if (options?.openIslands) {
        triggerWave(() => {
          setToken(next.token);
          setUser(next.user);
          setVoyageCamera("idle");
          setIsSelectingIsland(true);
        });
      } else {
        setToken(next.token);
        setUser(next.user);
      }
      if (next.wallet !== undefined) {
        setWallet(next.wallet);
      } else {
        void refreshWalletWithToken(next.token);
      }
    },
    [refreshWalletWithToken, triggerWave],
  );

  const updateWallet = useCallback((nextWallet: BackendWallet | null) => {
    setWallet(nextWallet);
  }, []);

  const refreshWallet = useCallback(async () => {
    if (!token) return;
    await refreshWalletWithToken(token);
  }, [token, refreshWalletWithToken]);

  const logout = useCallback(async () => {
    const activeToken = token;
    setLogoutConfirmOpen(false);
    setToken(null);
    setUser(null);
    setWallet(null);
    setIsSelectingIsland(false);
    setVoyageCamera("idle");
    try {
      await fetch("/api/backend/auth/logout", { method: "POST", cache: "no-store" });
    } catch {
      // The cookie is cleared by the proxy even if the backend is unavailable.
    }
    if (activeToken && !isPreviewOtpToken(activeToken)) {
      try {
        await authApi.logout(activeToken);
      } catch {
        // Session cleared locally regardless of network state
      }
    }
  }, [token]);

  useEffect(() => {
    if (!logoutConfirmOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLogoutConfirmOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [logoutConfirmOpen]);

  const isAuthenticated = Boolean(token && user);
  const gatedRoute = isUserGatedRoute(pathname);
  const blockProtectedPage = !isAuthenticated && gatedRoute;
  const showPostLoginIslands = isAuthenticated && isSelectingIsland && gatedRoute;

  const value = useMemo<SessionContextValue>(
    () => ({
      user,
      token,
      wallet,
      isAuthenticated,
      isSelectingIsland,
      finishIslandSelection,
      voyageCamera,
      setVoyageCamera,
      adminUnlocked,
      setAdminUnlocked,
      authModalOpen,
      openAuthModal,
      closeAuthModal,
      setSession,
      updateWallet,
      refreshWallet,
      logout,
      requestLogout,
    }),
    [
      user,
      token,
      wallet,
      isAuthenticated,
      isSelectingIsland,
      finishIslandSelection,
      voyageCamera,
      adminUnlocked,
      authModalOpen,
      openAuthModal,
      closeAuthModal,
      setSession,
      updateWallet,
      refreshWallet,
      logout,
      requestLogout,
    ],
  );

  return (
    <SessionContext.Provider value={value}>
      <RouteBackdrop />
      {restoring ? null : blockProtectedPage ? (
        <OtpAuthModal
          open
          mode="gate"
          onClose={closeAuthModal}
          onAuthenticated={({ token: nextToken, user: nextUser, wallet: nextWallet }) =>
            setSession(
              { token: nextToken, user: nextUser, wallet: nextWallet },
              { openIslands: true },
            )
          }
        />
      ) : showPostLoginIslands ? (
        <LoginIslandChooser onFinish={finishIslandSelection} />
      ) : (
        <>
          {children}
          <OtpAuthModal
            open={authModalOpen}
            mode="modal"
            onClose={closeAuthModal}
            onAuthenticated={({ token: nextToken, user: nextUser, wallet: nextWallet }) =>
              setSession(
                { token: nextToken, user: nextUser, wallet: nextWallet },
                { openIslands: true },
              )
            }
          />
        </>
      )}

      {logoutConfirmOpen && createPortal(
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-confirm-title"
          className="fixed inset-0 z-[9999] grid place-items-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={(event) => {
            if (event.target === event.currentTarget) cancelLogout();
          }}
        >
          <div
            className="bubble-in w-full max-w-sm rounded-3xl border p-6 text-center shadow-2xl"
            style={{
              backgroundColor: "var(--g-surface-strong, #fff8e3)",
              borderColor: "var(--g-border-strong, #ad8451)",
              color: "var(--g-text, #123451)",
            }}
          >
            <h2
              id="logout-confirm-title"
              className="text-base font-extrabold leading-7"
            >
              واقعاً می‌خوای از جزایر گوریلای بری؟
            </h2>
            <p
              className="mt-1.5 text-xs font-semibold leading-5"
              style={{ color: "var(--g-text-secondary, #4a3420)" }}
            >
              با خروج از حساب، برای برگشتن دوباره باید وارد بشی.
            </p>
            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => void logout()}
                className="tg-btn min-h-[42px] flex-1 rounded-xl border border-rose-700/40 bg-rose-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-rose-700"
              >
                آره، خارج شو
              </button>
              <button
                type="button"
                onClick={cancelLogout}
                className="tg-btn min-h-[42px] flex-1 rounded-xl border px-4 py-2 text-xs font-extrabold"
                style={{
                  backgroundColor: "var(--g-surface-soft, #fff1cf)",
                  borderColor: "var(--g-border-strong, #ad8451)",
                  color: "var(--g-text, #123451)",
                }}
              >
                نه، بمونم
              </button>
            </div>
          </div>
        </div>
      , document.body)}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used inside <SessionProvider>");
  }
  return ctx;
}
