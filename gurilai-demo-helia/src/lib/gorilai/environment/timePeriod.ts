export type TimePeriod = "morning" | "noon" | "afternoon" | "night";
export type ThemeMode = "auto" | TimePeriod;

export interface BackdropAssetPair {
  laptop: string;
  mobile: string;
  label: string;
  shortLabel: string;
  fallbackGradient: string;
}

/**
 * Exact asset paths supplied in `/public/assets/aistudio/`.
 * Note: `night-mobile_dc44d15a.jpeg` is a 1344x756 (16:9) widescreen asset
 * and `night-mobile_eba20c5f.jpg` is a 548x941 portrait mobile asset.
 */
export const BACKDROP_ASSETS: Record<TimePeriod, BackdropAssetPair> = {
  morning: {
    laptop: "/assets/backdrops/morning.png",
    mobile: "/assets/backdrops/morning.png",
    label: "صبح جنگلی",
    shortLabel: "صبح",
    fallbackGradient:
      "linear-gradient(180deg, #b8e8d4 0%, #d4f1da 44%, #e2efcf 76%, #b9dec3 100%)",
  },
  noon: {
    laptop: "/assets/backdrops/noon.png",
    mobile: "/assets/backdrops/noon.png",
    label: "ظهر آفتابی",
    shortLabel: "ظهر",
    fallbackGradient:
      "linear-gradient(180deg, #5eb0fc 0%, #80c5f9 44%, #b6e3f2 78%, #a6d8be 100%)",
  },
  afternoon: {
    laptop: "/assets/backdrops/afternoon.png",
    mobile: "/assets/backdrops/afternoon.png",
    label: "غروب طلایی",
    shortLabel: "بعدازظهر",
    fallbackGradient:
      "linear-gradient(180deg, #9c5b8c 0%, #d47176 42%, #eba078 72%, #f4c689 100%)",
  },
  night: {
    laptop: "/assets/backdrops/night.png",
    mobile: "/assets/backdrops/night.png",
    label: "شب مهتابی",
    shortLabel: "شب",
    fallbackGradient:
      "linear-gradient(180deg, #10243d 0%, #1d385f 48%, #25517f 82%, #132c48 100%)",
  },
};

export const TIME_PERIOD_ORDER: TimePeriod[] = [
  "morning",
  "noon",
  "afternoon",
  "night",
];

export const THEME_MODE_OPTIONS: {
  id: ThemeMode;
  label: string;
  subtitle: string;
}[] = [
  { id: "auto", label: "خودکار", subtitle: "بر اساس ساعت سیستم" },
  { id: "morning", label: "صبح", subtitle: "۰۵:۰۰ تا ۱۰:۵۹" },
  { id: "noon", label: "ظهر", subtitle: "۱۱:۰۰ تا ۱۴:۵۹" },
  { id: "afternoon", label: "بعدازظهر", subtitle: "۱۵:۰۰ تا ۱۸:۵۹" },
  { id: "night", label: "شب", subtitle: "۱۹:۰۰ تا ۰۴:۵۹" },
];

export function isTimePeriod(value: unknown): value is TimePeriod {
  return (
    value === "morning" ||
    value === "noon" ||
    value === "afternoon" ||
    value === "night"
  );
}

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "auto" || isTimePeriod(value);
}

/**
 * Determine time period from local browser time (no hardcoded timezone):
 * - Morning:   05:00 - 10:59
 * - Noon:      11:00 - 14:59
 * - Afternoon: 15:00 - 18:59
 * - Night:     19:00 - 04:59
 */
export function getTimePeriodForDate(date: Date = new Date()): TimePeriod {
  const hour = date.getHours();
  if (hour >= 5 && hour <= 10) return "morning";
  if (hour >= 11 && hour <= 14) return "noon";
  if (hour >= 15 && hour <= 18) return "afternoon";
  return "night";
}

export function getNextTimePeriod(current: TimePeriod): TimePeriod {
  const index = TIME_PERIOD_ORDER.indexOf(current);
  return TIME_PERIOD_ORDER[(index + 1) % TIME_PERIOD_ORDER.length];
}

/**
 * Compute exact milliseconds until the next local-time period boundary
 * (05:00, 11:00, 15:00, or 19:00) so no high-frequency polling is needed.
 */
export function msUntilNextBoundary(date: Date = new Date()): number {
  const hour = date.getHours();
  const next = new Date(date);
  next.setMinutes(0, 0, 50);

  if (hour < 5) {
    next.setHours(5);
  } else if (hour < 11) {
    next.setHours(11);
  } else if (hour < 15) {
    next.setHours(15);
  } else if (hour < 19) {
    next.setHours(19);
  } else {
    next.setDate(next.getDate() + 1);
    next.setHours(5);
  }

  return Math.max(1000, next.getTime() - date.getTime());
}

/**
 * Internal development-only override hook for testing all 4 time periods
 * without exposing a debug switcher to production users.
 */
export function getDevTimeOverride(): TimePeriod | null {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") {
    return null;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("__time");
    if (isTimePeriod(fromQuery)) return fromQuery;

    const fromGlobal = (
      window as unknown as { __GORILAI_TIME_OVERRIDE__?: unknown }
    ).__GORILAI_TIME_OVERRIDE__;
    if (isTimePeriod(fromGlobal)) return fromGlobal;
  } catch {
    // Ignore malformed query string
  }
  return null;
}

export function resolveActiveTimePeriod(): TimePeriod {
  return getDevTimeOverride() ?? getTimePeriodForDate(new Date());
}
