"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { resumeIslandAudio, startIslandSound } from "@/lib/gorilai/audio/soundEngine";
import {
  isAdminRoute,
  isKnownAppRoute,
  isUserGatedRoute,
  normalizeAppPath,
  useSession,
} from "@/lib/auth/sessionStore";
import { useThemeMode } from "@/lib/gorilai/environment/themeStore";
import { SeaScenery } from "./SeaScenery";
import { TropicalBackdrop } from "./TropicalBackdrop";
import "./gurilai-beach.css";

function useAmbientOceanAudio() {
  useEffect(() => {
    let stop: (() => void) | undefined;

    const activate = () => {
      if (document.hidden) return;
      if (stop) resumeIslandAudio();
      else stop = startIslandSound({ birds: false });
    };

    const syncVisibility = () => {
      if (document.hidden) {
        stop?.();
        stop = undefined;
      } else if (navigator.userActivation?.hasBeenActive) {
        activate();
      }
    };

    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    document.addEventListener("pointerup", activate);
    document.addEventListener("keydown", activate);
    return () => {
      stop?.();
      document.removeEventListener("visibilitychange", syncVisibility);
      document.removeEventListener("pointerup", activate);
      document.removeEventListener("keydown", activate);
    };
  }, []);
}

function BeachBackdrop() {
  const { activePeriod } = useThemeMode();
  useAmbientOceanAudio();

  return (
    <div className="gurilai-beach" data-period={activePeriod} aria-hidden="true">
      <div className="gurilai-beach-scene">
        <div className="gurilai-beach-water">
          <div className="gurilai-beach-shimmer" />
          <svg className="gurilai-beach-surf" viewBox="0 0 1671 941" preserveAspectRatio="none" fill="none">
            <path d="M398 550Q563 546 698 553T1005 552T1330 549T1690 546" />
            <path d="M399 574Q552 569 683 578T980 573T1298 570T1690 566" />
            <path d="M411 588Q568 586 690 594T994 591T1282 583T1690 583" />
            <path d="M398 606Q565 601 702 609T1000 605T1330 604T1690 597" />
            <path d="M414 635Q544 625 685 634T958 631T1256 628T1690 618" />
            <path d="M418 650Q543 640 683 649T968 646T1241 640T1690 634" />
            <path d="M415 666Q537 654 684 660T969 661T1249 650T1690 647" />
            <path d="M426 694Q553 687 683 692T969 692T1241 681T1680 683" />
          </svg>
        </div>
      </div>
    </div>
  );
}

function SeaWaveBackdrop() {
  const { activePeriod } = useThemeMode();
  const { voyageCamera } = useSession();
  useAmbientOceanAudio();

  return (
    <div
      className="sea-scenery sea-login-backdrop pointer-events-none fixed inset-0 z-0 overflow-hidden"
      data-period={activePeriod}
      aria-hidden="true"
    >
      <div className="sea-camera" data-voyage-camera={voyageCamera}>
        <SeaScenery />
      </div>
    </div>
  );
}

export function RouteBackdrop() {
  const pathname = usePathname();
  const { isAuthenticated, isSelectingIsland, adminUnlocked } = useSession();
  const cleanPath = normalizeAppPath(pathname);

  const isLoginOrIslandScreen =
    (isUserGatedRoute(cleanPath) && (!isAuthenticated || isSelectingIsland)) ||
    (isAdminRoute(cleanPath) && !adminUnlocked);

  if (isLoginOrIslandScreen) {
    return <SeaWaveBackdrop />;
  }

  const showBeachBackdrop =
    cleanPath === "/" ||
    cleanPath === "/room" ||
    !isKnownAppRoute(cleanPath);

  return showBeachBackdrop ? <BeachBackdrop /> : <TropicalBackdrop />;
}
