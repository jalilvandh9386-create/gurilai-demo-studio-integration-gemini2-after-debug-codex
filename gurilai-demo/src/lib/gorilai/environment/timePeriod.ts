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
    laptop: "/assets/aistudio/morning-laptop_5dc32dd9.jpeg",
    mobile: "/assets/aistudio/morning-mobile_522394b5.jpg",
    label: "صبح ساحلی",
    shortLabel: "صبح",
    fallbackGradient:
      "linear-gradient(160deg, #DDF7F5 0%, #6BE5DB 42%, #087F8C 78%, #073B4C 100%)",
  },
  noon: {
    laptop: "/assets/aistudio/noon-laptop_b3f6e253.jpeg",
    mobile: "/assets/aistudio/noon-mobile_c747b0d8.jpeg",
    label: "ظهر درخشان",
    shortLabel: "ظهر",
    fallbackGradient:
      "linear-gradient(160deg, #9BECE7 0%, #35D6C8 44%, #087F8C 80%, #073B4C 100%)",
  },
  afternoon: {
    laptop: "/assets/aistudio/after-noon-laptop_3257a7c3.png",
    mobile: "/assets/aistudio/after-noon-mobile_392efea9.jpg",
    label: "بعدازظهر طلایی",
    shortLabel: "بعدازظهر",
    fallbackGradient:
      "linear-gradient(160deg, #F6E8C8 0%, #F4B97A 34%, #087F8C 74%, #073B4C 100%)",
  },
  night: {
    laptop: "/assets/aistudio/night-mobile_dc44d15a.jpeg",
    mobile: "/assets/aistudio/night-mobile_eba20c5f.jpg",
    label: "شب مهتابی",
    shortLabel: "شب",
    fallbackGradient:
      "linear-gradient(165deg, #041926 0%, #073B4C 52%, #0A5366 84%, #041926 100%)",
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
