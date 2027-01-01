"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useSession } from "@/lib/auth/sessionStore";
import { BananaBunchIcon } from "./AnimatedIcons";

function VoyageShip({ sailing }: { sailing: boolean }) {
  return (
    <div className={sailing ? "anim-ship-cruise-sway" : "anim-ship-bob"}>
      <svg
        aria-hidden="true"
        viewBox="0 0 240 200"
        className="h-52 w-64 select-none drop-shadow-[0_24px_34px_rgba(2,24,42,0.52)] sm:h-64 sm:w-80"
      >
        {/* Trailing V-wake fanning behind the stern rudder */}
        <path
          d="M104 176 Q84 186 58 194 M136 176 Q156 186 182 194"
          fill="none"
          stroke="#bffeff"
          strokeWidth="3.5"
          strokeLinecap="round"
          opacity="0.72"
        />
        <path
          d="M84 172 Q120 183 156 172"
          fill="none"
          stroke="#e2ffff"
          strokeWidth="3.6"
          strokeLinecap="round"
          opacity="0.9"
        />

        {/* Rope shrouds / rigging visible from behind running from mast down to stern rail */}
        <path
          d="M120 26 L68 128 M120 26 L172 128 M120 64 L82 126 M120 64 L158 126"
          stroke="#3e2412"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.58"
        />

        {/* Center mast & crow's nest */}
        <path d="M120 18 V128" stroke="#4e2a16" strokeWidth="7" strokeLinecap="round" />
        <path d="M110 42 H130 L127 49 H113 Z" fill="#6b3b20" stroke="#3f2110" strokeWidth="1.5" />

        {/* Rear pennant streaming forward (away from viewer, fluttering slightly right) */}
        <path
          d="M121 17 Q142 13 156 20 Q139 24 121 25 Z"
          fill="#ef4444"
          stroke="#991b1b"
          strokeWidth="1.6"
        />

        {/* Top square yardarm & back of billowing topsail (concave shaded interior seen from behind) */}
        <path d="M74 52 Q120 46 166 52" stroke="#5c331c" strokeWidth="4.5" strokeLinecap="round" />
        <path
          d="M78 52 Q120 60 162 52 Q170 76 160 92 Q120 84 80 92 Q70 76 78 52 Z"
          fill="#e7c98f"
          stroke="#a87638"
          strokeWidth="2.2"
        />
        <path
          d="M84 55 Q120 62 156 55 Q162 72 154 86 Q120 79 86 86 Q78 72 84 55 Z"
          fill="#d6b274"
          opacity="0.55"
        />
        {/* Vertical sail seam lines */}
        <path d="M100 54 V87 M120 55 V84 M140 54 V87" stroke="#b38448" strokeWidth="1.1" opacity="0.5" />

        {/* Lower main yardarm & back of billowing mainsail */}
        <path d="M56 96 Q120 89 184 96" stroke="#5c331c" strokeWidth="5.2" strokeLinecap="round" />
        <path
          d="M60 96 Q120 105 180 96 Q190 124 176 136 Q120 126 64 136 Q50 124 60 96 Z"
          fill="#edd5a4"
          stroke="#a87638"
          strokeWidth="2.4"
        />
        <path
          d="M68 100 Q120 108 172 100 Q179 119 169 130 Q120 121 71 130 Q61 119 68 100 Z"
          fill="#cfb078"
          opacity="0.52"
        />
        <path d="M84 99 V130 M108 101 V128 M132 101 V128 M156 99 V130" stroke="#b38448" strokeWidth="1.2" opacity="0.5" />

        {/* Raised stern quarterdeck railing */}
        <path d="M68 128 Q120 120 172 128" stroke="#6c3d20" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M74 129 V138 M96 125 V135 M120 124 V134 M144 125 V135 M166 129 V138" stroke="#4f2914" strokeWidth="2.6" />

        {/* Wide rounded wooden stern transom facing viewer */}
        <path
          d="M62 135 Q120 127 178 135 L164 168 Q120 178 76 168 Z"
          fill="#8c4321"
          stroke="#49210e"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Decorative golden stern trim & curved plank seams */}
        <path
          d="M68 143 Q120 136 172 143"
          stroke="#f0ae53"
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M72 153 Q120 147 168 153 M78 162 Q120 158 162 162"
          stroke="#592812"
          strokeWidth="2"
          fill="none"
          opacity="0.7"
        />

        {/* Stern windows (warm cabin glow) */}
        <rect x="92" y="146" width="12" height="9" rx="2.5" fill="#fde08a" stroke="#592812" strokeWidth="1.6" />
        <rect x="114" y="144" width="12" height="10" rx="2.5" fill="#fde08a" stroke="#592812" strokeWidth="1.6" />
        <rect x="136" y="146" width="12" height="9" rx="2.5" fill="#fde08a" stroke="#592812" strokeWidth="1.6" />

        {/* Rudder centered below stern hull */}
        <path d="M117 168 H123 V181 L117 178 Z" fill="#4f2612" stroke="#301508" strokeWidth="1.5" />

        {/* Twin glowing stern lanterns mounted on left & right corners */}
        <circle cx="70" cy="134" r="5" fill="#fde047" stroke="#92400e" strokeWidth="1.8" />
        <circle cx="170" cy="134" r="5" fill="#fde047" stroke="#92400e" strokeWidth="1.8" />
        <circle cx="70" cy="134" r="8" fill="#fef08a" opacity="0.28" />
        <circle cx="170" cy="134" r="8" fill="#fef08a" opacity="0.28" />
      </svg>
    </div>
  );
}

/**
 * Auth shell over the live animated ocean backdrop (`SeaWaveBackdrop`):
 * 1) From the start, the camera stays wide/distant (`idle`) while the small ship
 *    glides smoothly along the sea path for 7 seconds.
 * 2) At 7 seconds, the ship stops calmly below the card spot and the Treasure Map
 *    login form unfurls smoothly above it.
 */
export function GorilaiAuthShell({
  title,
  subtitle,
  children,
  badgeIcon,
  bareBadge = false,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  badgeIcon?: ReactNode;
  bareBadge?: boolean;
}) {
  const { setVoyageCamera } = useSession();
  const [phase, setPhase] = useState<"sailing" | "map">("sailing");

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const startTimer = window.setTimeout(() => {
      setVoyageCamera("idle");
    }, 0);

    const dockTimer = window.setTimeout(
      () => {
        setPhase("map");
        setVoyageCamera("idle");
      },
      prefersReducedMotion ? 0 : 7000,
    );

    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(dockTimer);
      setVoyageCamera("idle");
    };
  }, [setVoyageCamera]);

  const triggerDockNow = () => {
    setPhase("map");
    setVoyageCamera("idle");
  };

  return (
    <div
      dir="rtl"
      className="relative z-20 flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-6 sm:p-6"
    >
      <div className="flex w-full max-w-md flex-col items-center">
        <div
          className={`treasure-auth-frame w-full ${
            phase === "sailing" ? "pointer-events-none invisible opacity-0" : ""
          }`}
          aria-hidden={phase === "sailing"}
          inert={phase === "sailing"}
        >
          <section
            className={`treasure-auth-card relative w-full rounded-2xl p-6 sm:p-8 ${
              phase === "map" ? "anim-treasure-unfurl" : ""
            }`}
          >
            <div className="mb-5 flex items-center gap-3.5">
              {bareBadge && badgeIcon ? (
                <div className="grid h-14 w-14 shrink-0 place-items-center bg-transparent">
                  {badgeIcon}
                </div>
              ) : (
                <div
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border shadow-sm"
                  style={{
                    backgroundColor: "var(--g-surface-strong)",
                    borderColor: "var(--g-border-strong)",
                  }}
                >
                  {badgeIcon ?? <BananaBunchIcon className="h-9 w-9" />}
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-lg font-extrabold tracking-tight sm:text-xl">
                  {title}
                </h1>
                <p
                  className="mt-1 text-xs font-semibold leading-5 sm:text-[13px]"
                  style={{ color: "var(--g-text-secondary)" }}
                >
                  {subtitle}
                </p>
              </div>
            </div>

            {children}
          </section>
        </div>

        {/* Fixed lower sea slot: ship sails up from the bottom sea directly to this resting spot below the card (0px jump) */}
        <div className="relative z-10 -mt-2 flex h-20 w-full items-start justify-center overflow-visible sm:h-24">
          {phase === "sailing" ? (
            <button
              type="button"
              onClick={triggerDockNow}
              aria-label="کشتی در حال حرکت در دریا — برای توقف و باز کردن فرم ورود کلیک کنید"
              className="anim-ship-sail-up relative flex cursor-pointer flex-col items-center justify-center bg-transparent focus:outline-none"
            >
              <VoyageShip sailing />
            </button>
          ) : (
            <div className="anim-ship-docked-small pointer-events-none">
              <VoyageShip sailing={false} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
