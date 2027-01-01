"use client";

import { useId, useMemo, useState } from "react";
import { useThemeMode } from "@/lib/gorilai/environment/themeStore";
import { useRoles } from "@/lib/gorilai/roles/store";
import { getProfessionMeta } from "@/lib/gorilai/roles/presets";
import { GorillaPortrait } from "./GorillaPortrait";
import { MobileBottomDock } from "./MobileBottomDock";
import { OceanLink, useOceanWave } from "./OceanWaveTransition";
import "./assistant-discovery.css";

function HawaiianRainforestBackdrop() {
  return (
    <div className="discovery-rainforest" aria-hidden="true">
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
      >
        <defs>
          <linearGradient id="amzSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--amz-sky-top)" />
            <stop offset="52%" stopColor="var(--amz-sky-mid)" />
            <stop offset="100%" stopColor="var(--amz-sky-bot)" />
          </linearGradient>
          <linearGradient id="amzMist" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--amz-mist)" stopOpacity="0" />
            <stop offset="55%" stopColor="var(--amz-mist)" stopOpacity="0.26" />
            <stop offset="100%" stopColor="var(--amz-mist)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="amzRay" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fffde0" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#fffde0" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Sunlit Hawaiian Sky Gradient */}
        <rect width="1440" height="900" fill="url(#amzSky)" />

        {/* Crisp Tropical Sunbeams */}
        <g>
          <polygon points="220,0 410,0 660,900 390,900" fill="url(#amzRay)" />
          <polygon points="610,0 790,0 1020,900 790,900" fill="url(#amzRay)" opacity="0.75" />
          <polygon points="970,0 1140,0 1360,900 1150,900" fill="url(#amzRay)" opacity="0.62" />
        </g>

        {/* Far Emerald Hawaiian Volcanic Peaks */}
        <path
          d="M0 540 Q180 410 360 490 Q560 385 740 480 Q960 405 1160 485 Q1320 425 1440 495 L1440 900 L0 900 Z"
          fill="var(--amz-ridge-far)"
        />

        {/* Mid Vibrant Tropical Hills */}
        <path
          d="M0 620 Q160 545 320 595 Q520 515 720 595 Q940 530 1140 588 Q1300 545 1440 595 L1440 900 L0 900 Z"
          fill="var(--amz-ridge-mid)"
        />

        {/* Soft Tropical Mist Veil */}
        <rect y="360" width="1440" height="320" fill="url(#amzMist)" />

        {/* Turquoise Hawaiian Lagoon Glimmer at Forest Edge */}
        <path
          d="M0 785 Q420 755 760 790 Q1100 820 1440 775 L1440 900 L0 900 Z"
          fill="var(--amz-river)"
          opacity="0.72"
        />
        <path
          d="M0 828 Q380 802 740 832 Q1080 860 1440 822 L1440 900 L0 900 Z"
          fill="var(--amz-floor)"
        />

        {/* Upper Corner Lush Tropical Canopy Fronds */}
        <g>
          <path d="M-20 0 L280 0 Q190 95 45 145 Q-10 100 -20 0 Z" fill="var(--amz-canopy-dark)" />
          <path d="M0 0 L215 0 Q135 65 18 98 Z" fill="var(--amz-canopy-light)" opacity="0.88" />
          <path d="M1460 0 L1160 0 Q1250 95 1395 145 Q1450 100 1460 0 Z" fill="var(--amz-canopy-dark)" />
          <path d="M1440 0 L1225 0 Q1305 65 1422 98 Z" fill="var(--amz-canopy-light)" opacity="0.88" />
        </g>

        {/* Swaying Hawaiian Vines from Off-Screen Canopy */}
        <g className="amz-vine-sway" stroke="var(--amz-vine)" strokeWidth="4" fill="none">
          <path d="M150 0 Q176 145 152 275" />
          <path d="M1290 0 Q1264 145 1288 275" />
        </g>

        {/* Oversized Bottom-Corner Hawaiian Monstera & Banana Leaf Fronds + Hibiscus */}
        <g fill="var(--amz-canopy-mid)">
          <path d="M-20 900 Q70 675 290 735 Q165 805 110 900 Z" />
          <path d="M-15 900 Q135 765 360 845 Q195 880 135 900 Z" fill="var(--amz-canopy-light)" opacity="0.92" />
          <path d="M0 780 Q130 620 265 695 Q150 755 30 840 Z" fill="var(--amz-canopy-dark)" opacity="0.9" />
          <path d="M1460 900 Q1370 675 1150 735 Q1275 805 1330 900 Z" />
          <path d="M1455 900 Q1305 765 1080 845 Q1245 880 1305 900 Z" fill="var(--amz-canopy-light)" opacity="0.92" />
          <path d="M1440 780 Q1310 620 1175 695 Q1290 755 1410 840 Z" fill="var(--amz-canopy-dark)" opacity="0.9" />
          <circle cx="132" cy="816" r="14" fill="#ff5f8f" />
          <circle cx="132" cy="816" r="5" fill="#ffe66d" />
          <circle cx="1308" cy="816" r="14" fill="#ff5f8f" />
          <circle cx="1308" cy="816" r="5" fill="#ffe66d" />
        </g>
      </svg>
    </div>
  );
}

/** Oversized tropical leaf frond in varied Hawaiian greens */
function BigTropicalLeaf({
  className = "",
  tone = "lime",
}: {
  className?: string;
  tone?: "lime" | "emerald" | "sun";
}) {
  const fillColor =
    tone === "emerald"
      ? "var(--amz-canopy-mid)"
      : tone === "sun"
        ? "var(--amz-canopy-light)"
        : "var(--leaf-light)";

  return (
    <svg aria-hidden="true" viewBox="0 0 110 64" className={className}>
      <path
        d="M6 52 C18 20 56 4 104 12 C90 36 66 56 26 56 L18 46 L26 40 L12 44 Z"
        fill={fillColor}
        stroke="var(--leaf-shadow)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M10 50 Q56 24 98 14"
        stroke="#e6ff9f"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
        opacity="0.82"
      />
      <path
        d="M36 37 L44 21 M56 29 L66 15 M76 23 L84 12 M44 35 L58 46 M66 26 L77 36"
        stroke="#d8ff8a"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
        opacity="0.65"
      />
    </svg>
  );
}


/** Single continuous bough growing cleanly from the central trunk to left or right tier */
function TierBoughSvg({ side }: { side: "left" | "right" }) {
  const uid = useId();
  const boughId = `tierBough-${uid}`;
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 800 120"
      preserveAspectRatio="none"
      className="discovery-tier-bough"
      style={side === "right" ? { transform: "scaleX(-1)" } : undefined}
    >
      <defs>
        <linearGradient id={boughId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#a76c3d" />
          <stop offset="56%" stopColor="#724321" />
          <stop offset="100%" stopColor="#492711" />
        </linearGradient>
      </defs>
      {/* Organic horizontal bough emerging cleanly from the outer side edge of the trunk */}
      <path
        d="M388 18 Q366 19 322 21 L92 18 Q74 22 92 28 L322 33 Q366 36 392 48 L392 16 Z"
        fill={`url(#${boughId})`}
      />
      {/* Bark highlight ridge along top of branch */}
      <path
        d="M384 22 Q342 22 286 24 L110 21"
        stroke="#c68954"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
        opacity="0.48"
      />
      {/* Leafy twigs growing away from the gorilla node */}
      <path
        d="M142 20 Q114 7 82 5 M296 25 Q276 11 256 7"
        stroke="#6c4021"
        strokeWidth="4.5"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function AssistantDiscovery() {
  const { roles, activeRole, setActiveRole } = useRoles();
  const { navigateWithWave } = useOceanWave();
  const [query, setQuery] = useState("");
  const [openedRoleId, setOpenedRoleId] = useState<string | null>(null);
  const { activePeriod } = useThemeMode();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter((role) => {
      const prof = getProfessionMeta(role.profession).label.toLowerCase();
      return (
        role.name.toLowerCase().includes(q) ||
        role.tagline.toLowerCase().includes(q) ||
        prof.includes(q)
      );
    });
  }, [roles, query]);

  return (
    <main className="assistant-discovery relative isolate z-10 flex min-h-dvh flex-col overflow-x-hidden" data-period={activePeriod}>
      <HawaiianRainforestBackdrop />
      <div
        className="discovery-toolbar relative z-10 flex items-center justify-between gap-3 border-b px-4 py-3.5 sm:px-5 sm:py-4"
        style={{ borderColor: "var(--g-border)" }}
      >
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold sm:text-2xl">
            انتخاب دستیار هوشمند
          </h1>
        </div>
        <OceanLink href="/" className="discovery-back">بازگشت به گفتگو</OceanLink>
      </div>

      <div
        className="discovery-toolbar relative z-10 border-b px-4 py-2.5 sm:px-5 sm:py-3"
        style={{ borderColor: "var(--g-border)" }}
      >
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpenedRoleId(null);
          }}
          placeholder="جستجو بر اساس نام، حرفه یا توضیح..."
          aria-label="جستجوی دستیار"
          className="min-h-[42px] w-full rounded-xl border px-3.5 py-2 text-sm outline-none transition focus:ring-2 focus:ring-[#35D6C8]/40"
          style={{
            backgroundColor: "var(--g-input-bg)",
            borderColor: "var(--g-border)",
            color: "var(--g-text)",
          }}
        />
      </div>

      <div className="relative flex flex-1 flex-col px-2 sm:px-6">
        {filtered.length === 0 ? (
          <div className="discovery-toolbar mx-auto mt-6 max-w-md rounded-xl py-10 text-center">
            <p className="text-sm font-semibold">
              دستیاری با این عبارت پیدا نشد.
            </p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="tg-btn mt-3 min-h-[40px] rounded-xl px-4 py-2 text-xs font-bold"
              style={{
                backgroundColor: "var(--g-accent-soft)",
                color: "var(--g-accent-ink)",
              }}
            >
              نمایش همه دستیارها
            </button>
          </div>
        ) : (
          <section className="discovery-great-tree mx-auto w-full max-w-4xl flex-1" dir="ltr">
            {/* ONE Endless Continuous Central Tree Trunk (extends cleanly off top & bottom edges) */}
            <div className="discovery-central-trunk" aria-hidden="true">
              <BigTropicalLeaf className="discovery-trunk-leaf discovery-trunk-leaf-1" tone="emerald" />
              <BigTropicalLeaf className="discovery-trunk-leaf discovery-trunk-leaf-2" tone="sun" />
              <BigTropicalLeaf className="discovery-trunk-leaf discovery-trunk-leaf-3" tone="lime" />
            </div>

            {/* Tiered Branches Alternating Left & Right off the Endless Trunk */}
            <div className="discovery-tiers">
              {filtered.map((role, idx) => {
                const expanded = openedRoleId === role.id;
                const side: "left" | "right" = idx % 2 === 0 ? "left" : "right";
                const treePose: "swing" | "hang" = idx % 4 === 1 || idx % 4 === 2 ? "hang" : "swing";

                return (
                  <div
                    key={role.id}
                    className="discovery-tier"
                    data-side={side}
                    data-pose={treePose}
                    data-open={expanded}
                  >
                    <TierBoughSvg side={side} />

                    {/* Varied-Size Tropical Leaves Balanced Along Branch Tips, Upper Twig & Trunk Collar (clear of gorilla) */}
                    <div className="discovery-tier-foliage" aria-hidden="true">
                      <BigTropicalLeaf className="discovery-foliage-tip-lg" tone="emerald" />
                      <BigTropicalLeaf className="discovery-foliage-tip-md" tone="lime" />
                      <BigTropicalLeaf className="discovery-foliage-tip-sm" tone="sun" />
                      <BigTropicalLeaf className="discovery-foliage-span-out" tone="lime" />
                      <BigTropicalLeaf className="discovery-foliage-span-in" tone="sun" />
                      <BigTropicalLeaf className="discovery-foliage-collar-lg" tone="emerald" />
                      <BigTropicalLeaf className="discovery-foliage-collar-sm" tone="lime" />
                    </div>

                    {/* Gorilla Character Attached to This Tier's Branch */}
                    <div className="discovery-branch-node">
                      <div className="discovery-swing-scale" aria-hidden="true">
                        <div className="discovery-swing">
                          <GorillaPortrait
                            role={role}
                            className="discovery-portrait"
                            treePose={treePose}
                          />
                        </div>
                      </div>

                      <div dir="rtl" className="discovery-node-actions">
                        <button
                          type="button"
                          className="discovery-tree-trigger"
                          aria-expanded={expanded}
                          aria-current={role.id === activeRole.id ? "true" : undefined}
                          onClick={() => setOpenedRoleId(expanded ? null : role.id)}
                        >
                          <span>{role.name}</span>
                        </button>
                        {expanded && (
                          <div className="discovery-leaves" role="group" aria-label={role.name}>
                            <OceanLink
                              href={`/admin?role=${encodeURIComponent(role.id)}`}
                              className="discovery-leaf"
                            >
                              شخصی‌سازی
                            </OceanLink>
                            <button
                              type="button"
                              className="discovery-leaf"
                              onClick={() => {
                                setActiveRole(role.id);
                                navigateWithWave(`/?role=${encodeURIComponent(role.id)}`);
                              }}
                            >
                              شروع گفتگو
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      <MobileBottomDock items={[
        { id: "chat", label: "گفتگو", icon: "chat", href: "/" },
        { id: "room", label: "ایجنت روم", icon: "room", href: "/room" },
        { id: "agents", label: "دستیارها", icon: "explore", href: "/assistants" },
        { id: "customize", label: "شخصی‌سازی", icon: "customize", href: "/admin" },
      ]} />
    </main>
  );
}
