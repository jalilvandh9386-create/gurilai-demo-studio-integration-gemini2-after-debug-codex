import type { ReactNode } from "react";
import type { AccessoryId, AnimationId } from "@/lib/gorilai/types";

/* ============================================================================
   1) FULL-COLOR GAME-ITEM ACCESSORY ICONS
   ============================================================================ */
const ACCESSORY_SHAPES: Record<AccessoryId, ReactNode> = {
  stethoscope: (
    <>
      <path d="M13 8v12a9 9 0 0 0 18 0V8" fill="none" stroke="#1f2937" strokeWidth="5.2" strokeLinecap="round" />
      <path d="M13 8v12a9 9 0 0 0 18 0V8" fill="none" stroke="#2dd4bf" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M10 8h6M28 8h6" stroke="#f8fafc" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="9" cy="8" r="2.8" fill="#fb7185" stroke="#881337" strokeWidth="1.4" />
      <circle cx="35" cy="8" r="2.8" fill="#fb7185" stroke="#881337" strokeWidth="1.4" />
      <path d="M22 29v5a6 6 0 0 0 12 0v-2" fill="none" stroke="#1f2937" strokeWidth="5" strokeLinecap="round" />
      <path d="M22 29v5a6 6 0 0 0 12 0v-2" fill="none" stroke="#14b8a6" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="34" cy="29" r="5.6" fill="#e2e8f0" stroke="#334155" strokeWidth="2" />
      <circle cx="34" cy="29" r="3.2" fill="#38bdf8" />
      <path d="M32.4 27.6a2 2 0 0 1 2.2-.4" stroke="#e0f2fe" strokeWidth="1.3" strokeLinecap="round" />
    </>
  ),
  medical_badge: (
    <>
      <path d="M21 4h6v7h-6z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="20" y="9" width="8" height="5" rx="1.8" fill="#facc15" stroke="#713f12" strokeWidth="1.6" />
      <rect x="10" y="13" width="28" height="29" rx="5" fill="#fffaf0" stroke="#475569" strokeWidth="2.2" />
      <path d="M10 18a5 5 0 0 1 5-5h18a5 5 0 0 1 5 5v3H10v-3z" fill="#38bdf8" />
      <rect x="14" y="25" width="9" height="11" rx="2" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.2" />
      <circle cx="18.5" cy="29" r="2.2" fill="#475569" />
      <path d="M15.4 34.4c.7-1.7 5.5-1.7 6.2 0" fill="#475569" />
      <path d="M31 26v8M27 30h8" stroke="#f43f5e" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M27 38h8" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  glasses: (
    <>
      <path d="M4 22l5-2M44 22l-5-2" stroke="#b45309" strokeWidth="3" strokeLinecap="round" />
      <path d="M20.5 23c1.6-2 5.4-2 7 0" fill="none" stroke="#92400e" strokeWidth="3" strokeLinecap="round" />
      <circle cx="14.5" cy="25" r="8.8" fill="#bae6fd" stroke="#92400e" strokeWidth="3" />
      <circle cx="33.5" cy="25" r="8.8" fill="#bae6fd" stroke="#92400e" strokeWidth="3" />
      <circle cx="14.5" cy="25" r="7.2" fill="none" stroke="#fde047" strokeWidth="1.4" />
      <circle cx="33.5" cy="25" r="7.2" fill="none" stroke="#fde047" strokeWidth="1.4" />
      <path d="M10.2 21.5l3.6-3.2M9.8 26.2l6.2-5.4" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" opacity=".88" />
      <path d="M29.2 21.5l3.6-3.2M28.8 26.2l6.2-5.4" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" opacity=".88" />
    </>
  ),
  watch: (
    <>
      <rect x="17" y="4" width="14" height="40" rx="3.5" fill="#9a5b32" stroke="#45210b" strokeWidth="2" />
      <path d="M20 7h8M20 41h8" stroke="#d99b66" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="2 2.4" />
      <rect x="35" y="21" width="4.5" height="6" rx="1.6" fill="#eab308" stroke="#713f12" strokeWidth="1.4" />
      <circle cx="24" cy="24" r="12.5" fill="#fbbf24" stroke="#713f12" strokeWidth="2.2" />
      <circle cx="24" cy="24" r="9.4" fill="#fffbeb" stroke="#b45309" strokeWidth="1.3" />
      <circle cx="24" cy="17.3" r="1" fill="#475569" />
      <circle cx="24" cy="30.7" r="1" fill="#475569" />
      <circle cx="17.3" cy="24" r="1" fill="#475569" />
      <circle cx="30.7" cy="24" r="1" fill="#475569" />
      <path d="M24 24v-5.5M24 24l4.5 2.4" stroke="#0f766e" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="24" cy="24" r="1.8" fill="#f43f5e" />
    </>
  ),
  headphones: (
    <>
      <path d="M10 26v-5a14 14 0 0 1 28 0v5" fill="none" stroke="#1e293b" strokeWidth="6.4" strokeLinecap="round" />
      <path d="M10 26v-5a14 14 0 0 1 28 0v5" fill="none" stroke="#2dd4bf" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M18 8.6a14 14 0 0 1 12 0" fill="none" stroke="#fef08a" strokeWidth="3.2" strokeLinecap="round" />
      <rect x="6" y="21" width="9" height="17" rx="4.5" fill="#fb7185" stroke="#881337" strokeWidth="2.2" />
      <rect x="33" y="21" width="9" height="17" rx="4.5" fill="#fb7185" stroke="#881337" strokeWidth="2.2" />
      <rect x="12" y="23.5" width="4" height="12" rx="2" fill="#0f172a" opacity=".82" />
      <rect x="32" y="23.5" width="4" height="12" rx="2" fill="#0f172a" opacity=".82" />
      <path d="M9.5 25v3M38.5 25v3" stroke="#ffe4e6" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  laptop: (
    <>
      <rect x="8" y="9" width="32" height="22" rx="3.2" fill="#475569" stroke="#0f172a" strokeWidth="2.2" />
      <rect x="11.5" y="12.5" width="25" height="15" rx="1.6" fill="#0f172a" />
      <rect x="12.5" y="13.5" width="23" height="13" rx="1.2" fill="#0d9488" />
      <path d="M15.5 17.5h10M15.5 21h14M15.5 24h7" stroke="#fef08a" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="31.5" cy="17.5" r="1.6" fill="#a7f3d0" />
      <path d="M4 32.5h40l-4 6.5H8l-4-6.5z" fill="#cbd5e1" stroke="#334155" strokeWidth="2" strokeLinejoin="round" />
      <path d="M19 35h10" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  book: (
    <>
      <rect x="9" y="7" width="30" height="34" rx="4" fill="#9f1239" stroke="#4c0519" strokeWidth="2.2" />
      <path d="M14 7v34" stroke="#4c0519" strokeWidth="2.2" />
      <rect x="10.2" y="8.5" width="3.5" height="31" rx="1.2" fill="#be123c" />
      <rect x="14" y="34.5" width="24" height="5.5" rx="1.5" fill="#fef3c7" stroke="#78350f" strokeWidth="1.4" />
      <path d="M19 16h14M19 21h10" stroke="#fde68a" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="26" cy="28" r="3.4" fill="#fbbf24" stroke="#78350f" strokeWidth="1.2" />
      <path d="M29 36v8.5l-3-2.2-3 2.2V36" fill="#facc15" stroke="#854d0e" strokeWidth="1.4" strokeLinejoin="round" />
    </>
  ),
  calculator: (
    <>
      <rect x="10" y="5" width="28" height="38" rx="5.5" fill="#2dd4bf" stroke="#115e59" strokeWidth="2.2" />
      <rect x="14" y="9.5" width="20" height="10" rx="2.2" fill="#1e293b" stroke="#0f172a" strokeWidth="1.2" />
      <rect x="15.5" y="11" width="17" height="7" rx="1.2" fill="#bef264" />
      <path d="M22.5 14.5h7" stroke="#365314" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="14" y="23" width="5.5" height="5.2" rx="1.5" fill="#fffbeb" stroke="#0f766e" strokeWidth="1" />
      <rect x="21.2" y="23" width="5.5" height="5.2" rx="1.5" fill="#fffbeb" stroke="#0f766e" strokeWidth="1" />
      <rect x="28.4" y="23" width="5.5" height="5.2" rx="1.5" fill="#fbbf24" stroke="#92400e" strokeWidth="1" />
      <rect x="14" y="30" width="5.5" height="5.2" rx="1.5" fill="#fffbeb" stroke="#0f766e" strokeWidth="1" />
      <rect x="21.2" y="30" width="5.5" height="5.2" rx="1.5" fill="#fffbeb" stroke="#0f766e" strokeWidth="1" />
      <rect x="28.4" y="30" width="5.5" height="9" rx="1.5" fill="#fb7185" stroke="#881337" strokeWidth="1" />
      <rect x="14" y="36.2" width="12.7" height="3.2" rx="1.4" fill="#ccfbf1" stroke="#0f766e" strokeWidth="1" />
    </>
  ),
};

export function AccessoryIcon({ id }: { id: AccessoryId }) {
  return (
    <span className="wardrobe-icon" aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none">
        {ACCESSORY_SHAPES[id]}
      </svg>
    </span>
  );
}

/* ============================================================================
   2) FULL-COLOR EXPRESSIVE MOTION GAME STICKERS
   ============================================================================ */
const MOTION_STICKERS: Record<AnimationId, ReactNode> = {
  idle: (
    <>
      <circle cx="24" cy="25" r="15" fill="#35d6c8" stroke="#0f3d42" strokeWidth="2.4" />
      <circle cx="10.5" cy="23.5" r="4.2" fill="#2cb7ab" stroke="#0f3d42" strokeWidth="2" />
      <circle cx="37.5" cy="23.5" r="4.2" fill="#2cb7ab" stroke="#0f3d42" strokeWidth="2" />
      <ellipse cx="24" cy="29.5" rx="9.5" ry="7.2" fill="#d9faf6" />
      <circle cx="18.8" cy="22.5" r="2.6" fill="#0f2930" />
      <circle cx="29.2" cy="22.5" r="2.6" fill="#0f2930" />
      <circle cx="19.6" cy="21.6" r="1" fill="#fff" />
      <circle cx="30" cy="21.6" r="1" fill="#fff" />
      <path d="M19.5 30c2.2 2.4 6.8 2.4 9 0" fill="none" stroke="#0f2930" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="14.5" cy="28" rx="2.6" ry="1.6" fill="#fb7185" opacity=".65" />
      <ellipse cx="33.5" cy="28" rx="2.6" ry="1.6" fill="#fb7185" opacity=".65" />
      <path d="M36 9l1.2 3.2L40.4 13.4l-3.2 1.2L36 17.8l-1.2-3.2-3.2-1.2 3.2-1.2z" fill="#ffd166" stroke="#78350f" strokeWidth="1" />
    </>
  ),
  breathing: (
    <>
      <path d="M11 29h20a6.5 6.5 0 1 0-1.4-12.8 8.5 8.5 0 0 0-16.2-1.4A6.8 6.8 0 0 0 11 29z" fill="#e0f2fe" stroke="#0c4a6e" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M14 21.5a4 4 0 0 1 4-2.5" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M10 34h21c3.5 0 4.8-2.4 3.4-4.2" fill="none" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M15 39.5h18c3 0 4.4 2.2 2.8 3.6" fill="none" stroke="#7dd3fc" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="38" cy="14" r="3" fill="#ffd166" stroke="#78350f" strokeWidth="1.2" />
      <circle cx="20" cy="22.5" r="1.8" fill="#0f2930" />
      <circle cx="27" cy="22.5" r="1.8" fill="#0f2930" />
    </>
  ),
  blinking: (
    <>
      <circle cx="24" cy="24.5" r="15.5" fill="#ffd166" stroke="#78350f" strokeWidth="2.4" />
      <circle cx="17.5" cy="22.5" r="3.4" fill="#1e293b" />
      <circle cx="18.6" cy="21.2" r="1.2" fill="#fff" />
      <path d="M27 23c1.6-3.2 5.4-3.2 7 0" fill="none" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
      <path d="M16.5 30.5c3.5 4.2 11.5 4.2 15 0" fill="none" stroke="#78350f" strokeWidth="2.8" strokeLinecap="round" />
      <ellipse cx="13" cy="27.5" rx="2.8" ry="1.8" fill="#fb7185" opacity=".7" />
      <ellipse cx="35" cy="27.5" rx="2.8" ry="1.8" fill="#fb7185" opacity=".7" />
      <path d="M38.5 7l1.4 3.4 3.4 1.4-3.4 1.4-1.4 3.4-1.4-3.4-3.4-1.4 3.4-1.4z" fill="#35d6c8" stroke="#0f3d42" strokeWidth="1.2" />
    </>
  ),
  listening: (
    <>
      <path d="M14 14a11 11 0 0 1 16 14.2c-1.8 2.8-2.8 4.4-3.4 7.3a5.2 5.2 0 0 1-10.1 1.2" fill="#fbbf24" stroke="#78350f" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M18.5 18.5a6 6 0 0 1 7.2 7.2c-.8 1.6-1.8 2.5-2.6 4.2" fill="none" stroke="#b45309" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M34 15.5a11.5 11.5 0 0 1 0 16" fill="none" stroke="#35d6c8" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M39.5 11a18 18 0 0 1 0 25" fill="none" stroke="#0ea5e9" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="9.5" cy="24" r="3" fill="#fb7185" stroke="#881337" strokeWidth="1.4" />
    </>
  ),
  thinking: (
    <>
      <path d="M24 6a12 12 0 0 0-7.5 21.3c1.6 1.3 2.5 2.7 2.5 4.7h10c0-2 .9-3.4 2.5-4.7A12 12 0 0 0 24 6z" fill="#fde047" stroke="#78350f" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M17.5 15.5a7 7 0 0 1 5.5-5" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <rect x="18.5" y="32" width="11" height="4.5" rx="2" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.8" />
      <path d="M20 39h8" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
      <path d="M24 18v5M21 21h6" stroke="#f59e0b" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="9" cy="14" r="2.8" fill="#35d6c8" stroke="#0f3d42" strokeWidth="1.3" />
      <circle cx="40" cy="11" r="2.4" fill="#fb7185" stroke="#881337" strokeWidth="1.2" />
    </>
  ),
  eating_banana: (
    <>
      <path d="M31.5 8c2.2 1.2 2.4 4.2 1.8 7-1.6 8.2-8.2 18.6-20.8 22.8-2.4.8-5-.4-4.5-2.6.6-2.4 3.4-3.6 5.6-4.8 7.6-4.2 12.2-11.2 13.6-19 .4-2.2 2-4.5 4.3-3.4z" fill="#fde047" stroke="#713f12" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M27.6 15.2c1.4 3.8 6.8 6.8 10.6 7.8-3.8 2.8-8.8 1.6-11.8-1.4" fill="#fef08a" stroke="#713f12" strokeWidth="2" strokeLinejoin="round" />
      <path d="M27.2 13c-1.8 2.6-2.8 6.4-2.4 10.6-3-2.6-4.6-6.2-3.4-9.8" fill="#facc15" stroke="#713f12" strokeWidth="2" strokeLinejoin="round" />
      <path d="M31 6.5l2.2 2.4-1.8 2" fill="#854d0e" stroke="#451a03" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.5 32.5c5.8-2.2 10.2-6 13-11.2" stroke="#fff9c4" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="38.5" cy="11.5" r="2.2" fill="#35d6c8" />
    </>
  ),
  kiss_heart: (
    <>
      <path d="M24 39.5S8 29.8 8 18.6C8 12.4 12.8 8 18.2 8c3.2 0 5.8 1.8 5.8 4.4C24 9.8 26.6 8 29.8 8 35.2 8 40 12.4 40 18.6c0 11.2-16 20.9-16 20.9z" fill="#fb7185" stroke="#881337" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M14 17.5a5 5 0 0 1 5-4.8" fill="none" stroke="#ffe4e6" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M36 9.5l3.5-2.6L42 10.2l-3.4 2.4z" fill="#ffd166" stroke="#78350f" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="10" cy="34" r="2.6" fill="#ffd166" />
      <path d="M36 33c0-2.6 3.5-3.2 4.5-1 .9-2.2 4.5-1.6 4.5 1 0 3.2-4.5 5.8-4.5 5.8S36 36.2 36 33z" fill="#f43f5e" stroke="#881337" strokeWidth="1.2" />
    </>
  ),
  happy: (
    <>
      <path d="M8 38l10-22 14 14z" fill="#ffd166" stroke="#78350f" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M14 25l8 8" stroke="#fb7185" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M11 31.5l5.5 5.5" stroke="#35d6c8" strokeWidth="3" strokeLinecap="round" />
      <path d="M26 12c2-3.2 6-3.2 8 0" fill="none" stroke="#fb7185" strokeWidth="3" strokeLinecap="round" />
      <path d="M31 20c3.5-1.2 6.8.5 8 3.6" fill="none" stroke="#35d6c8" strokeWidth="3" strokeLinecap="round" />
      <path d="M28 6l1.3 3 3 1.3-3 1.3L28 14.6l-1.3-3-3-1.3 3-1.3z" fill="#a855f7" />
      <circle cx="38.5" cy="14.5" r="2.8" fill="#fbbf24" stroke="#78350f" strokeWidth="1.2" />
      <circle cx="39.5" cy="30.5" r="2.5" fill="#4ade80" stroke="#065f46" strokeWidth="1.2" />
    </>
  ),
  dance: (
    <>
      <path d="M20 12l17-4v22" fill="none" stroke="#0f3d42" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 12l17-4v22" fill="none" stroke="#35d6c8" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 12v22" stroke="#0f3d42" strokeWidth="5.4" strokeLinecap="round" />
      <path d="M20 12v22" stroke="#35d6c8" strokeWidth="2.8" strokeLinecap="round" />
      <ellipse cx="14.5" cy="35" rx="6.2" ry="4.6" transform="rotate(-14 14.5 35)" fill="#fb7185" stroke="#881337" strokeWidth="2.2" />
      <ellipse cx="31.5" cy="31" rx="6.2" ry="4.6" transform="rotate(-14 31.5 31)" fill="#ffd166" stroke="#78350f" strokeWidth="2.2" />
      <path d="M9 12l1.2 2.8 2.8 1.2-2.8 1.2L9 20l-1.2-2.8L5 16l2.8-1.2z" fill="#fde047" />
      <circle cx="40.5" cy="18" r="2.4" fill="#fb7185" />
    </>
  ),
  sad: (
    <>
      <path d="M12 27h24a7 7 0 1 0-1.6-13.8A9.5 9.5 0 0 0 16 11a7.2 7.2 0 0 0-4 16z" fill="#94a3b8" stroke="#1e293b" strokeWidth="2.3" strokeLinejoin="round" />
      <path d="M14.5 18.5a4.5 4.5 0 0 1 4.2-3" stroke="#e2e8f0" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16 32l-2.4 6.5a2.6 2.6 0 0 0 5 1.2z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M25 32.5l-2.4 6.5a2.6 2.6 0 0 0 5 1.2z" fill="#60a5fa" stroke="#1e3a8a" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M33.5 32l-2 5.2a2.2 2.2 0 0 0 4.2 1z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.5" strokeLinejoin="round" />
    </>
  ),
  laughing: (
    <>
      <circle cx="24" cy="24.5" r="15.5" fill="#ffd166" stroke="#78350f" strokeWidth="2.4" />
      <path d="M13.5 20.5l5-3.2-5-2.6M34.5 20.5l-5-3.2 5-2.6" fill="none" stroke="#78350f" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14.5 26h19c0 6.8-4.4 10.5-9.5 10.5S14.5 32.8 14.5 26z" fill="#7c2d12" stroke="#451a03" strokeWidth="2" strokeLinejoin="round" />
      <path d="M16.5 26.8h15v2.8h-15z" fill="#fff" />
      <path d="M18.8 33.4a6.4 6.4 0 0 1 10.4 0c-2.6 2.5-7.8 2.5-10.4 0z" fill="#fb7185" />
      <path d="M8.5 23.5c-3 1-4.8 4.4-2.8 6.8 2 2.2 5.2-.4 5.2-3.4z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.5" />
      <path d="M39.5 23.5c3 1 4.8 4.4 2.8 6.8-2 2.2-5.2-.4-5.2-3.4z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.5" />
    </>
  ),
  angry: (
    <>
      <path d="M24 6c4.5 6 12 10.5 12 20.5A12 12 0 1 1 12 26.5c0-4.6 2.2-8.2 4.8-10.8 0 3.2 2 5 4.2 5-1.2-5.6.8-10.8 3-14.7z" fill="#f97316" stroke="#7c2d12" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M24 19c3 3.8 6.5 6.4 6.5 11.2a6.5 6.5 0 0 1-13 0c0-3.4 1.8-6 3.5-7.8.4 1.8 1.5 2.6 2.5 2.6-.2-2.2.2-4.2.5-6z" fill="#fde047" />
      <path d="M18 29l4 2.5M30 29l-4 2.5" stroke="#7c2d12" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="38" cy="11" r="2.6" fill="#fb7185" />
      <circle cx="10" cy="13" r="2.2" fill="#fde047" />
    </>
  ),
  middle_finger: (
    <circle cx="24" cy="24" r="14" fill="#fb7185" stroke="#881337" strokeWidth="2.4" />
  ),
  surprised: (
    <>
      <path d="M24 5l4.4 9.2 10-2.6-3.4 9.4L44 26l-9 5.4 3.4 9.4-10-2.6L24 46l-4.4-7.8-10 2.6 3.4-9.4L4 26l9-5-3.4-9.4 10 2.6z" fill="#fde047" stroke="#92400e" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M24 14.5v11.5" stroke="#ef4444" strokeWidth="5.2" strokeLinecap="round" />
      <circle cx="24" cy="32.5" r="3" fill="#ef4444" />
      <circle cx="24" cy="32.5" r="1.2" fill="#fff" />
    </>
  ),
  waving: (
    <>
      <path d="M16 25V12.5a2.6 2.6 0 1 1 5.2 0V21m0-11a2.6 2.6 0 1 1 5.2 0v11m0-9.5a2.6 2.6 0 1 1 5.2 0V24m0-7.5a2.5 2.5 0 1 1 5 0V28a11 11 0 0 1-11 11H21a10 10 0 0 1-9.5-7l-2.8-8a2.7 2.7 0 0 1 5-2l2.3 4.5" fill="#ffd166" stroke="#78350f" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9.5 11.5c-2.2 2.4-3.2 5.4-2.8 8.4" fill="none" stroke="#35d6c8" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M39.5 10.5c2 2.2 2.8 5 2.4 7.8" fill="none" stroke="#35d6c8" strokeWidth="2.8" strokeLinecap="round" />
    </>
  ),
  tongue_out: (
    <>
      <circle cx="24" cy="24" r="15.5" fill="#ffd166" stroke="#78350f" strokeWidth="2.4" />
      <circle cx="17.5" cy="21" r="3.2" fill="#1e293b" />
      <circle cx="18.6" cy="19.8" r="1.1" fill="#fff" />
      <path d="M27.2 21.5c1.5-3 5-3 6.5 0" fill="none" stroke="#78350f" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M15.5 28h17" stroke="#78350f" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M22 28.5h8.5v7.5a4.2 4.2 0 0 1-8.5 0z" fill="#fb7185" stroke="#881337" strokeWidth="2" />
      <path d="M26.2 29v5" stroke="#9f1239" strokeWidth="1.5" strokeLinecap="round" />
      <ellipse cx="12.5" cy="26.5" rx="2.6" ry="1.6" fill="#fb7185" opacity=".7" />
      <ellipse cx="35.5" cy="26.5" rx="2.6" ry="1.6" fill="#fb7185" opacity=".7" />
    </>
  ),
};

export function MotionStickerIcon({ id }: { id: AnimationId }) {
  return (
    <span className="motion-sticker-icon" aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none">
        {MOTION_STICKERS[id]}
      </svg>
    </span>
  );
}

/* ============================================================================
   3) FULL-COLOR COLLECTIBLE MOOD / PERSONALITY EMBLEMS
   ============================================================================ */
const VIBE_STICKERS: Record<string, ReactNode> = {
  kind: (
    <>
      <path d="M24 40.5S7.5 30.2 7.5 18.6C7.5 12 12.6 7.5 18.2 7.5c3.3 0 5.8 1.9 5.8 4.8 0-2.9 2.5-4.8 5.8-4.8 5.6 0 10.7 4.5 10.7 11.1 0 11.6-16.5 21.9-16.5 21.9z" fill="#34d399" stroke="#064e3b" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M13 17a5 5 0 0 1 5-4.5" fill="none" stroke="#d1fae5" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx="18.8" cy="22.5" r="2.1" fill="#064e3b" />
      <circle cx="29.2" cy="22.5" r="2.1" fill="#064e3b" />
      <path d="M19.8 27.2c2.2 2.4 6.2 2.4 8.4 0" fill="none" stroke="#064e3b" strokeWidth="2.3" strokeLinecap="round" />
      <ellipse cx="15" cy="25.5" rx="2.4" ry="1.4" fill="#fb7185" opacity=".8" />
      <ellipse cx="33" cy="25.5" rx="2.4" ry="1.4" fill="#fb7185" opacity=".8" />
      <path d="M38 6l1.3 3.2L42.5 10.5l-3.2 1.3L38 15l-1.3-3.2-3.2-1.3 3.2-1.3z" fill="#ffd166" />
    </>
  ),
  serious: (
    <>
      <circle cx="24" cy="24" r="15.5" fill="#3b82f6" stroke="#1e3a8a" strokeWidth="2.4" />
      <circle cx="24" cy="24" r="11.2" fill="#dbeafe" opacity=".28" />
      <rect x="8.5" y="18.5" width="13.5" height="9.5" rx="3.2" fill="#0f172a" stroke="#fde047" strokeWidth="2" />
      <rect x="26" y="18.5" width="13.5" height="9.5" rx="3.2" fill="#0f172a" stroke="#fde047" strokeWidth="2" />
      <path d="M22 22.5h4" stroke="#fde047" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M11.5 21.5l3.5 3.5M29 21.5l3.5 3.5" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M19 33h10" stroke="#eff6ff" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M24 5.5l2.2 4.4 4.8.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8-3.5-3.4 4.8-.7z" fill="#ffd166" stroke="#78350f" strokeWidth="1.2" transform="translate(0 -2) scale(.62) translate(14.8 4)" />
    </>
  ),
  creative: (
    <>
      <path d="M24 5l4.2 10.6 11.2.8-8.6 7.3 2.7 11L24 28.8 14.5 34.7l2.7-11-8.6-7.3 11.2-.8z" fill="#ffd166" stroke="#7c2d12" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="24" cy="21" r="6.4" fill="#a855f7" stroke="#3b0764" strokeWidth="2" />
      <circle cx="24" cy="21" r="2.6" fill="#fff" />
      <circle cx="10.5" cy="11.5" r="3" fill="#35d6c8" stroke="#0f3d42" strokeWidth="1.4" />
      <circle cx="38.5" cy="11.5" r="3" fill="#fb7185" stroke="#881337" strokeWidth="1.4" />
      <path d="M14 39l12-10 3.5 3.5-12 10-4.5 1z" fill="#fb7185" stroke="#881337" strokeWidth="1.8" strokeLinejoin="round" />
    </>
  ),
  calm: (
    <>
      <path d="M10 36C10 20 22 9 38 9c0 16-11 28-27 28-.4 0-.7 0-1-.1z" fill="#4ade80" stroke="#064e3b" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M11 36c6-7.5 15-16.5 25-24" fill="none" stroke="#dcfce7" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M20 26l6-1M16 31l7-1.2M26 20l4-1" stroke="#166534" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M35 28.5c-2.6 3.5-4.5 5.8-4.5 8a4.5 4.5 0 0 0 9 0c0-2.2-1.9-4.5-4.5-8z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.6" fill="#ffd166" />
    </>
  ),
  energy: (
    <>
      <circle cx="24" cy="24" r="16" fill="#fef3c7" opacity=".45" />
      <path d="M27.5 5L11 27h11.5L19 43l18-23H25.2z" fill="#ffd166" stroke="#92400e" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M25 12l-7 10.5h6.5L22.5 34l8-11.5h-6.2z" fill="#f97316" opacity=".88" />
      <path d="M7 16h5M5 23h4M38 14l3-2M39 29h4" stroke="#35d6c8" strokeWidth="2.8" strokeLinecap="round" />
    </>
  ),
};

export function VibeStickerIcon({ id }: { id: string }) {
  return (
    <span className="vibe-sticker-icon" aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none">
        {VIBE_STICKERS[id] ?? VIBE_STICKERS.creative}
      </svg>
    </span>
  );
}
