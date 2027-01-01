"use client";

import { useId, useState, type ReactNode } from "react";
import type { ThemeMode } from "@/lib/gorilai/environment/timePeriod";
import type { Personality } from "@/lib/gorilai/types";

/**
 * Interactive, Telegram-inspired reactive SVG icons with spring physics,
 * continuous subtle micro-animations, and unique gradient IDs via useId()
 * so hidden/visible responsive layouts never break SVG url(#...) fills.
 */

export function TelegramReactionButton({
  onClick,
  disabled,
  active = false,
  title,
  ariaLabel,
  accentBorder = false,
  className = "",
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  title: string;
  ariaLabel: string;
  accentBorder?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [burstKey, setBurstKey] = useState(0);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        setBurstKey((k) => k + 1);
        onClick();
      }}
      title={title}
      aria-label={ariaLabel}
      aria-pressed={active}
      className={`tg-btn group relative grid place-items-center overflow-visible rounded-2xl border glass-soft disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
      style={{
        backgroundColor: active
          ? "var(--g-accent-soft)"
          : "var(--g-surface)",
        borderColor:
          active || accentBorder
            ? "var(--g-border-strong)"
            : "var(--g-border)",
        boxShadow: active ? "0 0 18px -4px var(--g-cta-glow)" : undefined,
      }}
    >
      {burstKey > 0 && (
        <span
          key={burstKey}
          aria-hidden="true"
          className="anim-tg-ripple pointer-events-none absolute inset-0 rounded-2xl border-2 border-[#35D6C8]"
        />
      )}
      <span
        key={`pop-${burstKey}`}
        className={burstKey > 0 ? "anim-tg-pop flex items-center justify-center" : "flex items-center justify-center"}
      >
        {children}
      </span>
    </button>
  );
}

export function GorillaBrandIcon({ className = "h-8 w-8" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const gradId = `gBrandBg-${uid}`;

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      className={`${className} tg-icon-spring`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#35D6C8" />
          <stop offset="1" stopColor="#087F8C" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="12"
        fill={`url(#${gradId})`}
        fillOpacity="0.26"
        stroke="#35D6C8"
        strokeOpacity="0.6"
        strokeWidth="1.5"
      />
      <path
        d="M13 11L16 6.5L20 10L24 6.5L27 11H13Z"
        fill="#FFD166"
        className="anim-float"
      />
      <circle cx="20" cy="22" r="9.5" fill="#2A2B32" />
      <circle cx="10.5" cy="21" r="2.6" fill="#3B3541" />
      <circle cx="29.5" cy="21" r="2.6" fill="#3B3541" />
      <ellipse cx="20" cy="24.5" rx="6.5" ry="5.5" fill="#6D6478" />
      <g className="anim-tg-blink" style={{ transformOrigin: "20px 20.5px" }}>
        <circle cx="16.8" cy="20.5" r="1.55" fill="#FFFFFF" />
        <circle cx="23.2" cy="20.5" r="1.55" fill="#FFFFFF" />
        <circle cx="17" cy="20.5" r="0.85" fill="#120F11" />
        <circle cx="23.4" cy="20.5" r="0.85" fill="#120F11" />
      </g>
      <path
        d="M17.2 26.2C18.5 27.6 21.5 27.6 22.8 26.2"
        stroke="#1B0E11"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ThemeModeIcon({
  mode,
  className = "h-5 w-5",
}: {
  mode: ThemeMode;
  className?: string;
}) {
  if (mode === "morning") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={`${className} tg-icon-spring`} aria-hidden="true">
        <path d="M4 17H20" stroke="#0EA5A4" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M7 17A5 5 0 0 1 17 17" fill="#FBBF24" stroke="#F59E0B" strokeWidth="1.4" className="anim-float" />
        <g className="anim-twinkle">
          <path d="M12 4V6.5M5.8 7.5L7.5 9.2M18.2 7.5L16.5 9.2" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      </svg>
    );
  }

  if (mode === "noon") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={`${className} tg-icon-spring`} aria-hidden="true">
        <g className="anim-spin-slow" style={{ transformOrigin: "12px 12px" }}>
          <path
            d="M12 2.5V5M12 19V21.5M2.5 12H5M19 12H21.5M5.2 5.2L7 7M17 17L18.8 18.8M18.8 5.2L17 7M7 17L5.2 18.8"
            stroke="#F59E0B"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </g>
        <circle cx="12" cy="12" r="4.5" fill="#FBBF24" stroke="#F59E0B" strokeWidth="1.4" className="anim-heartbeat" style={{ transformOrigin: "12px 12px" }} />
      </svg>
    );
  }

  if (mode === "afternoon") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={`${className} tg-icon-spring`} aria-hidden="true">
        <circle cx="12" cy="13.5" r="4.6" fill="#FB923C" stroke="#EA580C" strokeWidth="1.4" className="anim-float" />
        <path d="M3 16.5H21" stroke="#087F8C" strokeWidth="1.8" strokeLinecap="round" className="anim-slider-a" />
        <path d="M6 19.5H18" stroke="#35D6C8" strokeWidth="1.6" strokeLinecap="round" className="anim-slider-b" />
      </svg>
    );
  }

  if (mode === "night") {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={`${className} tg-icon-spring`} aria-hidden="true">
        <path
          d="M15.5 4.2A7.5 7.5 0 1 0 19.8 16.5A6.2 6.2 0 0 1 15.5 4.2Z"
          fill="#FDE68A"
          stroke="#F59E0B"
          strokeWidth="1.3"
          className="anim-float"
        />
        <circle cx="18" cy="6.5" r="1.2" fill="#72EFE3" className="anim-twinkle" />
        <circle cx="20.2" cy="10.2" r="0.9" fill="#FDE68A" className="anim-twinkle" style={{ animationDelay: "400ms" }} />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${className} tg-icon-spring`} aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="8.2"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.6"
        strokeDasharray="3 2.5"
        className="anim-spin-slow"
        style={{ transformOrigin: "12px 12px" }}
      />
      <path d="M12 7.5V12L15 13.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="18.5" cy="5.5" r="1.5" fill="#35D6C8" className="anim-twinkle" />
    </svg>
  );
}

/** Expressive Telegram-sticker-style animated SVG icons for starter suggestions */
export function SuggestionIcon({ text }: { text: string }) {
  const uid = useId().replace(/:/g, "");
  const moonGradId = `moonGold-${uid}`;
  const waterGradId = `waterDrop-${uid}`;

  if (/(خواب|شب|استراحت)/i.test(text)) {
    return (
      <svg viewBox="0 0 48 48" fill="none" className="tg-icon-spring h-10 w-10 sm:h-11 sm:w-11" aria-hidden="true">
        <defs>
          <linearGradient id={moonGradId} x1="12" y1="10" x2="34" y2="36" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFF5B8" />
            <stop offset="1" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
        <circle cx="24" cy="24" r="17" fill="#FBBF24" fillOpacity="0.12" />
        <path
          d="M27.5 10C20.2 10.6 14.5 16.7 14.5 24.2C14.5 32.1 20.9 38.5 28.8 38.5C32.5 38.5 35.9 37 38.4 34.6C31.5 34.4 25.9 28.8 25.9 21.8C25.9 17.2 28.3 13.1 31.9 10.9C30.5 10.3 29 10 27.5 10Z"
          fill={`url(#${moonGradId})`}
          className="anim-float"
        />
        <path d="M34 12L35.2 15.2L38.4 16.4L35.2 17.6L34 20.8L32.8 17.6L29.6 16.4L32.8 15.2L34 12Z" fill="#72EFE3" className="anim-twinkle" />
        <circle cx="13" cy="14" r="1.6" fill="#FDE68A" className="anim-twinkle" style={{ animationDelay: "450ms" }} />
      </svg>
    );
  }

  if (/(آب|کم‌آبی|نوشیدن)/i.test(text)) {
    return (
      <svg viewBox="0 0 48 48" fill="none" className="tg-icon-spring h-10 w-10 sm:h-11 sm:w-11" aria-hidden="true">
        <defs>
          <linearGradient id={waterGradId} x1="24" y1="7" x2="24" y2="40" gradientUnits="userSpaceOnUse">
            <stop stopColor="#CCFBF1" />
            <stop offset="0.5" stopColor="#35D6C8" />
            <stop offset="1" stopColor="#087F8C" />
          </linearGradient>
        </defs>
        <circle cx="24" cy="25" r="16" fill="#35D6C8" fillOpacity="0.14" />
        <path
          d="M24 8C24 8 12.5 21.4 12.5 29.2C12.5 35.5 17.6 40.5 24 40.5C30.4 40.5 35.5 35.5 35.5 29.2C35.5 21.4 24 8 24 8Z"
          fill={`url(#${waterGradId})`}
          className="anim-float"
        />
        <path d="M19 25C17.8 27.5 18 31.2 20.2 33.4" stroke="#FFFFFF" strokeOpacity="0.88" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="34" cy="15" r="2.2" fill="#72EFE3" className="anim-twinkle" />
      </svg>
    );
  }

  if (/(استرس|آرام|تنفس|تمرکز|ذهن)/i.test(text)) {
    return (
      <svg viewBox="0 0 48 48" fill="none" className="tg-icon-spring h-10 w-10 sm:h-11 sm:w-11" aria-hidden="true">
        <circle cx="24" cy="24" r="16" fill="#FB7185" fillOpacity="0.14" className="anim-twinkle" />
        <g className="anim-float">
          <circle cx="24" cy="16" r="4.5" fill="#FDBA74" />
          <path d="M15 33C15 26.8 19 23 24 23C29 23 33 26.8 33 33" fill="#C084FC" />
        </g>
        <path d="M13 33.5H35" stroke="#35D6C8" strokeWidth="2.6" strokeLinecap="round" />
        <path
          d="M35.5 14C34.2 12.7 32.1 12.9 31.1 14.3C30.1 12.9 28 12.7 26.7 14C25.3 15.4 25.5 17.8 27.4 19.3L31.1 22.3L34.8 19.3C36.7 17.8 36.9 15.4 35.5 14Z"
          fill="#FB7185"
          className="anim-heartbeat"
          style={{ transformOrigin: "31px 17px" }}
        />
      </svg>
    );
  }

  if (/(بودجه|پس‌انداز|صندوق|مالی|قانون)/i.test(text)) {
    return (
      <svg viewBox="0 0 48 48" fill="none" className="tg-icon-spring h-10 w-10 sm:h-11 sm:w-11" aria-hidden="true">
        <rect x="9" y="25" width="7" height="14" rx="2.5" fill="#35D6C8" className="anim-wave-bar" />
        <rect x="20.5" y="18" width="7" height="21" rx="2.5" fill="#14B8A6" className="anim-wave-bar" style={{ animationDelay: "180ms" }} />
        <rect x="32" y="11" width="7" height="28" rx="2.5" fill="#FBBF24" className="anim-float" />
        <path d="M10 18L20 12L28 15L37 8" stroke="#35D6C8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (/(باگ|کد|یادگیری|برنامه)/i.test(text)) {
    return (
      <svg viewBox="0 0 48 48" fill="none" className="tg-icon-spring h-10 w-10 sm:h-11 sm:w-11" aria-hidden="true">
        <rect x="8" y="11" width="32" height="26" rx="6" fill="#087F8C" fillOpacity="0.28" stroke="#35D6C8" strokeWidth="2" className="anim-float" />
        <path d="M18 20L13.5 24L18 28M30 20L34.5 24L30 28M26 18.5L22 29.5" stroke="#72EFE3" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="36" cy="12" r="2.2" fill="#A6FF7A" className="anim-twinkle" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 48 48" fill="none" className="tg-icon-spring h-10 w-10 sm:h-11 sm:w-11" aria-hidden="true">
      <circle cx="24" cy="22" r="14" fill="#FDE68A" fillOpacity="0.22" className="anim-twinkle" />
      <path
        d="M24 10C18.5 10 14 14.5 14 20C14 23.6 15.9 26.7 18.7 28.5C19.4 29 19.8 29.8 19.8 30.6V32.5H28.2V30.6C28.2 29.8 28.6 29 29.3 28.5C32.1 26.7 34 23.6 34 20C34 14.5 29.5 10 24 10Z"
        fill="#FBBF24"
        className="anim-float"
      />
      <rect x="20" y="34" width="8" height="3.2" rx="1.6" fill="#35D6C8" />
      <path d="M24 5V7.5M12 10L13.8 11.8M36 10L34.2 11.8" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" className="anim-twinkle" />
    </svg>
  );
}

/** Personality trait icon + bar color metadata */
export const TRAIT_VISUALS: Record<
  keyof Personality,
  { color: string; gradient: string }
> = {
  empathy: {
    color: "#FB7185",
    gradient: "linear-gradient(90deg, #FB7185 0%, #35D6C8 100%)",
  },
  friendliness: {
    color: "#35D6C8",
    gradient: "linear-gradient(90deg, #0EA5A4 0%, #35D6C8 100%)",
  },
  formality: {
    color: "#FBBF24",
    gradient: "linear-gradient(90deg, #F59E0B 0%, #38BDF8 100%)",
  },
  energy: {
    color: "#F59E0B",
    gradient: "linear-gradient(90deg, #F59E0B 0%, #FBBF24 100%)",
  },
  humor: {
    color: "#34D399",
    gradient: "linear-gradient(90deg, #10B981 0%, #35D6C8 100%)",
  },
  creativity: {
    color: "#A78BFA",
    gradient: "linear-gradient(90deg, #8B5CF6 0%, #35D6C8 100%)",
  },
};

export function TraitIcon({
  trait,
  className = "h-4 w-4",
}: {
  trait: keyof Personality;
  className?: string;
}) {
  switch (trait) {
    case "empathy":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={`${className} tg-icon-spring anim-heartbeat`} aria-hidden="true">
          <path d="M10 17S3 12.6 3 7.8A3.8 3.8 0 0 1 10 5.6A3.8 3.8 0 0 1 17 7.8C17 12.6 10 17 10 17Z" fill="#FB7185" />
        </svg>
      );
    case "friendliness":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={`${className} tg-icon-spring anim-float`} aria-hidden="true">
          <circle cx="10" cy="10" r="7.5" fill="#FBBF24" fillOpacity="0.25" stroke="#FBBF24" strokeWidth="1.5" />
          <g className="anim-tg-blink" style={{ transformOrigin: "10px 8.5px" }}>
            <circle cx="7.5" cy="8.5" r="1" fill="#FBBF24" />
            <circle cx="12.5" cy="8.5" r="1" fill="#FBBF24" />
          </g>
          <path d="M7.2 11.8C8.1 13.1 11.9 13.1 12.8 11.8" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "formality":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={`${className} tg-icon-spring anim-tg-wave-idle`} aria-hidden="true">
          <circle cx="10" cy="8.5" r="5" fill="#FBBF24" />
          <path d="M7.5 12.5L6.5 17.5L10 15.8L13.5 17.5L12.5 12.5" fill="#F59E0B" />
          <circle cx="10" cy="8.5" r="2" fill="#FEF3C7" className="anim-twinkle" />
        </svg>
      );
    case "energy":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={`${className} tg-icon-spring anim-float`} aria-hidden="true">
          <path d="M11.2 2.5L4.8 11H10L8.8 17.5L15.2 9H10L11.2 2.5Z" fill="#FBBF24" stroke="#F59E0B" strokeWidth="1" strokeLinejoin="round" />
        </svg>
      );
    case "humor":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={`${className} tg-icon-spring`} aria-hidden="true">
          <path d="M10 3L11.5 7.5L16 9L11.5 10.5L10 15L8.5 10.5L4 9L8.5 7.5L10 3Z" fill="#34D399" className="anim-twinkle" />
        </svg>
      );
    case "creativity":
      return (
        <svg viewBox="0 0 20 20" fill="none" className={`${className} tg-icon-spring anim-float`} aria-hidden="true">
          <path d="M10 3.2A4.5 4.5 0 0 0 7.2 11.2C7.6 11.6 7.8 12.1 7.8 12.6V13.8H12.2V12.6C12.2 12.1 12.4 11.6 12.8 11.2A4.5 4.5 0 0 0 10 3.2Z" fill="#A78BFA" />
          <rect x="8.2" y="15" width="3.6" height="1.8" rx="0.9" fill="#35D6C8" className="anim-twinkle" />
        </svg>
      );
  }
}

export function SendPaperPlaneIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className={`${className} tg-icon-spring anim-send-ready transition-transform duration-200 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5`}
      aria-hidden="true"
    >
      <path d="M17.5 3.5L2.5 9.6L8.4 11.9L10.7 17.8L17.5 3.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M8.4 11.9L17.5 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Heart + Kiss Sparkle icon with a unique gradient ID per instance so it never
 * disappears on desktop/laptop when a sibling mobile element is CSS-hidden.
 */
export function HeartKissIcon({ className = "h-5 w-5" }: { className?: string }) {
  const uid = useId().replace(/:/g, "");
  const gradId = `tgHeart-${uid}`;

  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${className} tg-icon-spring anim-heartbeat`} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FF7597" />
          <stop offset="1" stopColor="#E11D48" />
        </linearGradient>
      </defs>
      <path
        d="M12 20.5S4 15.2 4 9.2A4.6 4.6 0 0 1 12 6.5A4.6 4.6 0 0 1 20 9.2C20 15.2 12 20.5 12 20.5Z"
        fill={`url(#${gradId})`}
        stroke="#FB7185"
        strokeWidth="0.9"
      />
      <circle cx="17.8" cy="5.2" r="1.7" fill="#FFD166" className="anim-twinkle" />
      <circle cx="6.2" cy="5.6" r="1.1" fill="#F9A8D4" className="anim-twinkle" style={{ animationDelay: "380ms" }} />
    </svg>
  );
}

export function WaveHandIcon({
  active = false,
  className = "h-5 w-5",
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`${className} tg-icon-spring ${active ? "anim-tg-wave-active" : "anim-tg-wave-idle"}`}
      aria-hidden="true"
    >
      <path
        d="M7.5 12.2V6.5a1.3 1.3 0 0 1 2.6 0v4.3M10.1 10.8V4.8a1.3 1.3 0 0 1 2.6 0v6M12.7 10.8V6a1.3 1.3 0 0 1 2.6 0v5.5M15.3 11.5V8.5a1.25 1.25 0 0 1 2.5 0v5.7c0 3.7-2.6 6.3-6.1 6.3-2.6 0-4.7-1.4-5.9-3.6l-1.4-2.6a1.3 1.3 0 0 1 2.2-1.4l.9 1.3"
        fill="#FBBF24"
        stroke="#D97706"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M4.5 6.5C5.2 5.2 6.5 4.2 8 3.8" stroke="#35D6C8" strokeWidth="1.6" strokeLinecap="round" className="anim-twinkle" />
    </svg>
  );
}

export function DanceSparkIcon({
  active = false,
  className = "h-5 w-5",
}: {
  active?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`${className} tg-icon-spring ${active ? "anim-tg-dance-active" : "anim-tg-dance-idle"}`}
      aria-hidden="true"
    >
      <path
        d="M11 17.2a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0ZM19 15.2a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0Z"
        fill="#35D6C8"
      />
      <path d="M11 17.2V7.2L19 5.5v9.7" stroke="#72EFE3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 4.5L6.8 6.5L8.8 7.3L6.8 8.1L6 10.1L5.2 8.1L3.2 7.3L5.2 6.5L6 4.5Z" fill="#FFD166" className="anim-twinkle" />
    </svg>
  );
}

export function BananaIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${className} tg-icon-spring anim-banana-bob`} aria-hidden="true">
      <path
        d="M18.2 4.5c.6 5.2-2.6 10.9-7.9 13.7-2.2 1.1-4.6 1.5-6.6 1.1.7-1.2 1.7-2.2 3-2.9 4.2-2.2 7.1-6.5 7.4-11.1.1-.8.8-1.4 1.6-1.4.8 0 2.4.2 2.5.6Z"
        fill="#FACC15"
        stroke="#CA8A04"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M17.5 3.8L18.4 5.2" stroke="#78350F" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="7" cy="7" r="1.2" fill="#FFD166" className="anim-twinkle" />
    </svg>
  );
}

export function BananaBunchIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={`${className} tg-icon-spring anim-banana-bob`} aria-hidden="true">
      {/* Back banana (darker golden shade for depth) */}
      <path
        d="M23.6 8.2c2.1 7-.2 15.1-6.7 19.6-2.4 1.7-5.4 2.5-8.1 2.2 1-1.9 2.4-3.3 4.3-4.5 5-3 7.7-9.1 7.3-15.6-.1-1 .5-1.9 1.5-2 .8-.1 1.5.1 1.7.3Z"
        fill="#EAB308"
        stroke="#A16207"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Middle banana */}
      <path
        d="M21.4 7.7c.7 7.1-2.8 14.5-9.8 18.1-2.7 1.4-5.7 1.8-8.3 1.2 1-1.6 2.4-2.8 4.1-3.7 5.2-2.7 8.9-8.1 9.5-14.2.1-1 .9-1.8 1.9-1.8 1 0 2.5.1 2.6.4Z"
        fill="#FACC15"
        stroke="#CA8A04"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      {/* Front bright banana */}
      <path
        d="M25.6 9.3c2.9 6.1 1.7 14-3.4 19-2 2-4.6 3.2-7.2 3.4.7-1.9 1.9-3.5 3.6-4.8 4.1-3.2 5.7-9.1 4-15-.3-1 .2-2 1.2-2.4.8-.3 1.5-.3 1.8-.2Z"
        fill="#FDE047"
        stroke="#CA8A04"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      {/* Subtle highlight shine on front banana */}
      <path
        d="M23.7 14.5c.4 3.5-.6 7.4-2.8 10.3"
        stroke="#FEF9C3"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* Shared banana bunch crown stem */}
      <path
        d="M19.3 6.2c.6-1.4 1.9-2.4 3.3-2.5l1.2 2.9c-.9 1.1-2.8 1.6-4.7 1.2l.2-1.6Z"
        fill="#92400E"
        stroke="#78350F"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="8" cy="10" r="1.4" fill="#FDE047" className="anim-twinkle" />
    </svg>
  );
}

export function ChatTabIcon({ active = false, className = "h-5 w-5" }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${className} tg-icon-spring anim-float`} aria-hidden="true">
      <path
        d="M12 4C7.03 4 3 7.36 3 11.5c0 2.13 1.08 4.05 2.83 5.42L5 20.5l3.82-1.91c.99.26 2.06.41 3.18.41 4.97 0 9-3.36 9-7.5S16.97 4 12 4Z"
        fill={active ? "#35D6C8" : "currentColor"}
        fillOpacity={active ? 0.92 : 0.25}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="8.8" cy="11.5" r="1.1" fill={active ? "#04212b" : "currentColor"} className="anim-twinkle" />
      <circle cx="12" cy="11.5" r="1.1" fill={active ? "#04212b" : "currentColor"} className="anim-twinkle" style={{ animationDelay: "220ms" }} />
      <circle cx="15.2" cy="11.5" r="1.1" fill={active ? "#04212b" : "currentColor"} className="anim-twinkle" style={{ animationDelay: "440ms" }} />
    </svg>
  );
}

export function ExploreCompassIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${className} tg-icon-spring`} aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" fill="currentColor" fillOpacity="0.1" />
      <path
        d="M14.8 9.2L13.1 13.1L9.2 14.8L10.9 10.9L14.8 9.2Z"
        fill="#35D6C8"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
        className="anim-compass-sway"
      />
    </svg>
  );
}

export function CustomizeToolsIcon({ active = false, className = "h-5 w-5" }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${className} tg-icon-spring`} aria-hidden="true">
      <path d="M4 8h9M17 8h3M4 16h3M11 16h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="15" cy="8" r="2.2" fill={active ? "#35D6C8" : "currentColor"} stroke="currentColor" strokeWidth="1.4" className="anim-slider-a" />
      <circle cx="9" cy="16" r="2.2" fill={active ? "#35D6C8" : "currentColor"} stroke="currentColor" strokeWidth="1.4" className="anim-slider-b" />
    </svg>
  );
}

export function AgentRoomIcon({ active = false, className = "h-5 w-5" }: { active?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`${className} tg-icon-spring`} aria-hidden="true">
      <circle
        cx="8.5"
        cy="8.5"
        r="3.2"
        fill={active ? "#35D6C8" : "currentColor"}
        fillOpacity={active ? 0.9 : 0.25}
        stroke="currentColor"
        strokeWidth="1.5"
        className="anim-float"
      />
      <circle
        cx="16"
        cy="9.5"
        r="2.8"
        fill={active ? "#FBBF24" : "currentColor"}
        fillOpacity={active ? 0.9 : 0.2}
        stroke="currentColor"
        strokeWidth="1.4"
        className="anim-float"
        style={{ animationDelay: "320ms" }}
      />
      <path
        d="M3.5 18.5c0-2.6 2.2-4.5 5-4.5s5 1.9 5 4.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M14.2 18.5c.3-2.1 1.8-3.6 3.8-3.6 1.9 0 3.3 1.4 3.5 3.6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        className="anim-twinkle"
      />
    </svg>
  );
}

export function LiveWaveform({ active }: { active: boolean }) {
  const heights = [42, 78, 56, 94, 64, 82, 48];
  return (
    <span className="inline-flex h-4 items-center gap-0.5" aria-hidden="true">
      {heights.map((h, index) => (
        <span
          key={index}
          className={`w-0.5 rounded-full transition-opacity ${
            active ? "anim-wave-bar opacity-100" : "anim-wave-bar opacity-45"
          }`}
          style={{
            height: `${h}%`,
            backgroundColor: "var(--g-aqua)",
            animationDelay: `${index * 95}ms`,
          }}
        />
      ))}
    </span>
  );
}

/** Stylized glowing ECG/pulse waveform matching the mobile & laptop mockups */
export function EcgWaveformVisual({ active }: { active: boolean }) {
  const uid = useId().replace(/:/g, "");
  const gradId = `ecgGrad-${uid}`;

  return (
    <svg
      viewBox="0 0 180 42"
      fill="none"
      className="h-9 w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="21" x2="180" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#35D6C8" stopOpacity="0.3" />
          <stop offset="0.5" stopColor="#72EFE3" />
          <stop offset="1" stopColor="#35D6C8" stopOpacity="0.3" />
        </linearGradient>
      </defs>
      <path
        d="M2 23H36L43 17L49 27L56 10L64 34L72 20L80 23H104L111 16L117 28L124 8L132 35L140 20L148 23H178"
        stroke={`url(#${gradId})`}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={active ? "anim-float" : "anim-twinkle"}
      />
    </svg>
  );
}

/** Concentric activity rings reflecting active personality balance */
export function ActivityRingsVisual({
  empathy,
  friendliness,
  creativity,
}: {
  empathy: number;
  friendliness: number;
  creativity: number;
}) {
  const clamp = (v: number) => Math.max(0.15, Math.min(1, v));
  const r1 = 18;
  const r2 = 13.5;
  const r3 = 9;
  const c1 = 2 * Math.PI * r1;
  const c2 = 2 * Math.PI * r2;
  const c3 = 2 * Math.PI * r3;

  return (
    <svg viewBox="0 0 44 44" className="h-11 w-11 shrink-0 -rotate-90 anim-spin-slow" style={{ animationDuration: "28s" }} aria-hidden="true">
      <circle cx="22" cy="22" r={r1} stroke="currentColor" strokeOpacity="0.14" strokeWidth="3.2" fill="none" />
      <circle
        cx="22"
        cy="22"
        r={r1}
        stroke="#35D6C8"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
        strokeDasharray={c1}
        strokeDashoffset={c1 * (1 - clamp(friendliness))}
      />
      <circle cx="22" cy="22" r={r2} stroke="currentColor" strokeOpacity="0.14" strokeWidth="3.2" fill="none" />
      <circle
        cx="22"
        cy="22"
        r={r2}
        stroke="#FB7185"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
        strokeDasharray={c2}
        strokeDashoffset={c2 * (1 - clamp(empathy))}
      />
      <circle cx="22" cy="22" r={r3} stroke="currentColor" strokeOpacity="0.14" strokeWidth="3.2" fill="none" />
      <circle
        cx="22"
        cy="22"
        r={r3}
        stroke="#A78BFA"
        strokeWidth="3.2"
        strokeLinecap="round"
        fill="none"
        strokeDasharray={c3}
        strokeDashoffset={c3 * (1 - clamp(creativity))}
      />
    </svg>
  );
}

/** Floating hearts overlay rendered over the GorillaStage during kiss_heart. */
export function FloatingHeartsOverlay() {
  const hearts = [
    { left: "14%", delay: "0ms", size: "h-5 w-5", color: "#FF3B6B" },
    { left: "34%", delay: "260ms", size: "h-4 w-4", color: "#FF7597" },
    { left: "58%", delay: "120ms", size: "h-6 w-6", color: "#FF4D79" },
    { left: "78%", delay: "380ms", size: "h-4 w-4", color: "#FDA4AF" },
  ];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-10 top-2 overflow-hidden"
    >
      {hearts.map((item, idx) => (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          fill="none"
          className={`anim-heart-rise absolute bottom-4 ${item.size}`}
          style={{ left: item.left, animationDelay: item.delay }}
        >
          <path
            d="M12 20.5S4 15.2 4 9.2A4.6 4.6 0 0 1 12 6.5A4.6 4.6 0 0 1 20 9.2C20 15.2 12 20.5 12 20.5Z"
            fill={item.color}
          />
        </svg>
      ))}
    </div>
  );
}
