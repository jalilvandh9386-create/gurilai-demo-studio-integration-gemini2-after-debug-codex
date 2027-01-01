"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import {
  getDevTimeOverride,
  getTimePeriodForDate,
  isThemeMode,
  msUntilNextBoundary,
  type ThemeMode,
  type TimePeriod,
} from "./timePeriod";

const THEME_MODE_STORAGE_KEY = "gorilai.themeMode.v1";

interface ThemeSnapshot {
  mode: ThemeMode;
  systemPeriod: TimePeriod;
  hydrated: boolean;
}

const SERVER_SNAPSHOT: ThemeSnapshot = {
  mode: "auto",
  systemPeriod: "noon",
  hydrated: false,
};

let clientSnapshot: ThemeSnapshot | null = null;
const listeners = new Set<() => void>();

function loadStoredMode(): ThemeMode {
  try {
    const raw = window.localStorage.getItem(THEME_MODE_STORAGE_KEY);
    if (isThemeMode(raw)) return raw;
  } catch (error) {
    console.warn("[gorilai/theme] Failed to read theme mode from localStorage", error);
  }
  return "auto";
}

function getClientSnapshot(): ThemeSnapshot {
  if (!clientSnapshot) {
    clientSnapshot = {
      mode: loadStoredMode(),
      systemPeriod: getTimePeriodForDate(new Date()),
      hydrated: true,
    };
  }
  return clientSnapshot;
}

function getServerSnapshot(): ThemeSnapshot {
  return SERVER_SNAPSHOT;
}

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function updateSnapshot(patch: Partial<ThemeSnapshot>) {
  const current = getClientSnapshot();
  clientSnapshot = { ...current, ...patch, hydrated: true };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_MODE_STORAGE_KEY) {
      updateSnapshot({ mode: loadStoredMode() });
    }
  };

  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

interface ThemeContextValue {
  mode: ThemeMode;
  activePeriod: TimePeriod;
  systemPeriod: TimePeriod;
  hydrated: boolean;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );

  const setMode = useCallback((nextMode: ThemeMode) => {
    try {
      window.localStorage.setItem(THEME_MODE_STORAGE_KEY, nextMode);
    } catch (error) {
      console.warn("[gorilai/theme] Failed to persist theme mode to localStorage", error);
    }
    updateSnapshot({
      mode: nextMode,
      systemPeriod: getTimePeriodForDate(new Date()),
    });
  }, []);

  // Keep system period synchronized on boundary transitions & tab visibility
  useEffect(() => {
    let boundaryTimer: ReturnType<typeof setTimeout> | null = null;

    const refreshSystemPeriod = () => {
      const latest = getTimePeriodForDate(new Date());
      const current = getClientSnapshot();
      if (current.systemPeriod !== latest) {
        updateSnapshot({ systemPeriod: latest });
      }
    };

    const scheduleBoundary = () => {
      if (boundaryTimer) clearTimeout(boundaryTimer);
      const waitMs = msUntilNextBoundary(new Date());
      boundaryTimer = setTimeout(() => {
        refreshSystemPeriod();
        scheduleBoundary();
      }, waitMs);
    };

    refreshSystemPeriod();
    scheduleBoundary();

    const onVisibility = () => {
      if (document.hidden) return;
      refreshSystemPeriod();
      scheduleBoundary();
    };

    document.addEventListener("visibilitychange", onVisibility);

    if (process.env.NODE_ENV !== "production") {
      (
        window as unknown as {
          __GORILAI_SET_TIME__?: (period: TimePeriod | null) => void;
        }
      ).__GORILAI_SET_TIME__ = (period) => {
        setMode(period ?? "auto");
      };
    }

    return () => {
      if (boundaryTimer) clearTimeout(boundaryTimer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [setMode]);

  const devOverride = snapshot.hydrated ? getDevTimeOverride() : null;
  const activePeriod: TimePeriod =
    devOverride ??
    (snapshot.mode === "auto" ? snapshot.systemPeriod : snapshot.mode);

  useEffect(() => {
    if (!snapshot.hydrated) return;
    document.documentElement.dataset.timePeriod = activePeriod;
    document.documentElement.dataset.timeTheme =
      activePeriod === "night" ? "night" : "day";
  }, [activePeriod, snapshot.hydrated]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode: snapshot.mode,
      activePeriod,
      systemPeriod: snapshot.systemPeriod,
      hydrated: snapshot.hydrated,
      setMode,
    }),
    [
      snapshot.mode,
      activePeriod,
      snapshot.systemPeriod,
      snapshot.hydrated,
      setMode,
    ],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useThemeMode(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useThemeMode must be used inside <ThemeProvider>");
  }
  return ctx;
}
