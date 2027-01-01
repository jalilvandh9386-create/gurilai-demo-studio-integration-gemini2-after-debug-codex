"use client";

import { useEffect, useRef, useState } from "react";
import { PRESET_ROLES } from "@/lib/gorilai/roles/presets";
import type { RoleConfig } from "@/lib/gorilai/types";
import { AppHeader } from "@/components/gorilai/AppHeader";
import { GorillaStage, type GorillaHandle } from "@/components/gorilai/GorillaStage";
import { OceanLink } from "@/components/gorilai/PixelLeafTransition";
import { BananaIcon, ChatTabIcon } from "@/components/gorilai/AnimatedIcons";

const BANANA_404_ROLE: RoleConfig = {
  ...PRESET_ROLES[0],
  id: "not-found-gorilla",
  name: "گوریلای مسافر",
  tagline: "در حال موز خوردن در ساحل گمشده",
  character: {
    ...PRESET_ROLES[0].character,
    outfit: "hawaiian_shirt",
    accessories: ["glasses"],
  },
};

export default function NotFoundPage() {
  const stageRef = useRef<GorillaHandle>(null);
  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const playBanana = () => {
      if (cancelled || celebrating) return;
      stageRef.current?.play("eating_banana", { force: true, intensity: 1 });
    };

    const initTimer = setTimeout(playBanana, 120);
    const loopTimer = setInterval(playBanana, 2400);

    return () => {
      cancelled = true;
      clearTimeout(initTimer);
      clearInterval(loopTimer);
    };
  }, [celebrating]);

  const handleCelebrate = () => {
    setCelebrating(true);
    setTimeout(() => {
      setCelebrating(false);
    }, 3200);
  };

  return (
    <div className="relative z-10 min-h-dvh">
      <AppHeader />

      <main className="mx-auto flex min-h-[calc(100dvh-4.5rem)] max-w-3xl items-center justify-center px-4 py-8">
        <section
          className="glass-panel w-full rounded-3xl border p-6 text-center sm:p-10"
          style={{
            backgroundColor: "var(--g-surface)",
            borderColor: "var(--g-border-strong)",
            boxShadow: "var(--g-shadow)",
          }}
        >
          <div
            className="tropical-stage relative mx-auto mb-6 flex max-w-[280px] flex-col items-center justify-center overflow-hidden rounded-3xl border p-4"
            style={{ borderColor: "var(--g-border)" }}
          >
            <div
              className="mb-1 flex items-center gap-1.5 text-xs font-bold"
              style={{ color: "var(--g-accent-ink)" }}
            >
              <BananaIcon className="h-4 w-4" />
              <span>
                {celebrating
                  ? "شادی و رقص استوایی! 🍌🥥⭐💗"
                  : "در حال موز خوردن..."}
              </span>
            </div>

            <GorillaStage
              ref={stageRef}
              role={BANANA_404_ROLE}
              onCelebrate={handleCelebrate}
              className="mx-auto max-w-[220px] drop-shadow-[0_14px_24px_rgba(0,0,0,0.28)]"
            />
          </div>

          <p
            className="text-4xl font-black tracking-tight tabular-nums sm:text-5xl"
            style={{ color: "var(--g-accent-ink)" }}
          >
            ۴۰۴
          </p>
          <h1 className="mt-2 text-xl font-extrabold sm:text-2xl">
            این جزیره پیدا نشد!
          </h1>
          <p
            className="mx-auto mt-2.5 max-w-md text-sm leading-7"
            style={{ color: "var(--g-text-secondary)" }}
          >
            صفحه‌ای که دنبالش بودی روی نقشه نیست و گوریلای فعلاً سرش به موز
            خوردن گرمه. روی گوریل کلیک کن تا برقصد یا برگرد به گفتگو!
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <OceanLink
              href="/"
              className="tg-btn group inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-extrabold"
              style={{
                backgroundColor: "var(--g-cta-bg)",
                color: "var(--g-cta-text)",
                boxShadow: "0 10px 24px -6px var(--g-cta-glow)",
              }}
            >
              <ChatTabIcon active className="h-4 w-4" />
              <span>بازگشت به گفتگو</span>
            </OceanLink>

            <OceanLink
              href="/admin"
              className="tg-btn inline-flex items-center gap-2 rounded-2xl border px-5 py-3 text-sm font-bold"
              style={{
                backgroundColor: "var(--g-surface-soft)",
                borderColor: "var(--g-border-strong)",
                color: "var(--g-text)",
              }}
            >
              <span>شخصی‌سازی دستیارها</span>
            </OceanLink>
          </div>
        </section>
      </main>
    </div>
  );
}
