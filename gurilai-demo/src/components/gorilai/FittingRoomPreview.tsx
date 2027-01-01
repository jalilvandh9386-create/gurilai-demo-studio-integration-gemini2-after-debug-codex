"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { RoleConfig } from "@/lib/gorilai/types";
import { GorillaPortrait } from "./GorillaPortrait";
import { playFittingRoomRevealSound } from "@/lib/gorilai/audio/soundEngine";

type CurtainPhase = "idle" | "closing" | "changing" | "opening";

export function FittingRoomPreview({ draft }: { draft: RoleConfig }) {
  const [displayedRole, setDisplayedRole] = useState<RoleConfig>(draft);
  const [phase, setPhase] = useState<CurtainPhase>("idle");
  const [showSparkles, setShowSparkles] = useState(false);

  // Appearance key includes all visual properties
  const appearanceKey = useMemo(() => {
    const outfit = draft.character.outfit || "";
    const acc = [...(draft.character.accessories || [])].sort().join(",");
    const custom = draft.linkedCharacterId || "";
    const preferPreset = String(draft.preferPresetAppearance ?? "");
    return `${outfit}|${acc}|${custom}|${preferPreset}`;
  }, [
    draft.character.outfit,
    draft.character.accessories,
    draft.linkedCharacterId,
    draft.preferPresetAppearance,
  ]);

  const targetDraftRef = useRef(draft);
  useEffect(() => {
    targetDraftRef.current = draft;
  }, [draft]);

  const displayedKeyRef = useRef(appearanceKey);
  const isFirstRender = useRef(true);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Skip animation on initial mount
    if (isFirstRender.current) {
      isFirstRender.current = false;
      displayedKeyRef.current = appearanceKey;
      setDisplayedRole(draft);
      return;
    }

    // If identical appearance, do nothing
    if (appearanceKey === displayedKeyRef.current) {
      return;
    }

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    // Step 1: Curtains smoothly draw shut (330ms)
    setPhase("closing");

    timerRef.current = setTimeout(() => {
      // Step 2: Curtains fully closed; swap the character role behind curtains!
      const currentTarget = targetDraftRef.current;
      setDisplayedRole(currentTarget);
      displayedKeyRef.current = `${currentTarget.character.outfit || ""}|${[
        ...(currentTarget.character.accessories || []),
      ]
        .sort()
        .join(",")}|${currentTarget.linkedCharacterId || ""}|${String(
        currentTarget.preferPresetAppearance ?? ""
      )}`;
      setPhase("changing");

      // Changing clothes rustle behind closed curtain (220ms)
      timerRef.current = setTimeout(() => {
        // Step 3: Draw curtains open and reveal the newly dressed gorilla!
        setPhase("opening");
        setShowSparkles(true);
        playFittingRoomRevealSound();

        // Step 4: Finish opening animation and return to idle (380ms)
        timerRef.current = setTimeout(() => {
          setPhase("idle");
          timerRef.current = setTimeout(() => {
            setShowSparkles(false);
          }, 450);
        }, 380);
      }, 220);
    }, 330);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [appearanceKey, draft]);

  return (
    <div
      className="wardrobe-preview fitting-room-preview"
      data-phase={phase}
      aria-label="اتاق پرو گوریلای"
    >
      {/* Fitting Room Interior Decor */}
      <div className="fitting-room-wall" aria-hidden="true" />
      <div className="fitting-room-spotlight" aria-hidden="true" />
      <div className="fitting-room-mirror" aria-hidden="true">
        <div className="fitting-mirror-glass" />
      </div>
      <div className="fitting-room-floor" aria-hidden="true" />
      <div className="fitting-room-rug" aria-hidden="true" />

      {/* Brass Plaque */}
      <div className="fitting-room-badge" aria-hidden="true">
        <span className="badge-sparkle">✦</span>
        <span>اتاق پرو گوریلای</span>
        <span className="badge-sparkle">✦</span>
      </div>

      {/* Character Stage */}
      <div className="fitting-character-stage">
        <GorillaPortrait role={displayedRole} className="map-portrait" />
      </div>

      {/* Reveal Sparkles Burst */}
      {showSparkles && (
        <div className="fitting-sparkles-layer" aria-hidden="true">
          <span className="fitting-sparkle s1">✨</span>
          <span className="fitting-sparkle s2">✦</span>
          <span className="fitting-sparkle s3">⭐</span>
          <span className="fitting-sparkle s4">✨</span>
          <span className="fitting-sparkle s5">✦</span>
        </div>
      )}

      {/* Red Velvet Curtains Stage */}
      <div
        className={`fitting-curtains-stage phase-${phase}`}
        aria-live="polite"
      >
        {/* Brass Curtain Rod & Rings */}
        <div className="curtain-rod" aria-hidden="true">
          <div className="curtain-finial finial-left" />
          <div className="curtain-rings">
            <span /><span /><span /><span /><span /><span /><span /><span />
          </div>
          <div className="curtain-finial finial-right" />
        </div>

        {/* Pelmet / Valance with Scalloped Red Velvet & Gold Tassels */}
        <div className="curtain-valance" aria-hidden="true">
          <div className="valance-scallop s-left" />
          <div className="valance-scallop s-center" />
          <div className="valance-scallop s-right" />
          <div className="valance-fringe" />
        </div>

        {/* Left Velvet Curtain */}
        <div className="curtain-panel curtain-left" aria-hidden="true">
          <div className="curtain-folds" />
          <div className="curtain-inner-trim" />
          <div className="curtain-bottom-fringe" />
        </div>

        {/* Right Velvet Curtain */}
        <div className="curtain-panel curtain-right" aria-hidden="true">
          <div className="curtain-folds" />
          <div className="curtain-inner-trim" />
          <div className="curtain-bottom-fringe" />
        </div>

        {/* Golden Tiebacks when Open */}
        <div className="curtain-tieback tieback-left" aria-hidden="true">
          <div className="tieback-cord" />
          <div className="tieback-tassel" />
        </div>
        <div className="curtain-tieback tieback-right" aria-hidden="true">
          <div className="tieback-cord" />
          <div className="tieback-tassel" />
        </div>

        {/* Changing Clothes Indicator while Closed */}
        {(phase === "closing" || phase === "changing") && (
          <div className="curtain-changing-badge" aria-hidden="true">
            <div className="changing-hanger-icon">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <path d="M12 2a3 3 0 0 0-3 3c0 .77.3 1.48.78 2L2.5 13.5a1.5 1.5 0 0 0 1.06 2.5h16.88a1.5 1.5 0 0 0 1.06-2.5L14.22 7A2.96 2.96 0 0 0 15 5a3 3 0 0 0-3-3z" />
                <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
              </svg>
            </div>
            <span className="changing-text">در حال تعویض لباس...</span>
          </div>
        )}
      </div>
    </div>
  );
}
