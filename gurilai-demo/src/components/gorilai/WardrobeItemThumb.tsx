"use client";

import { useEffect, useState } from "react";
import {
  renderCharacterPreviewBatch,
  type WardrobePreviewRequest,
} from "@gurilai/character-react";
import type { AccessoryId, OutfitId } from "@/lib/gorilai/types";
import { ACCESSORY_LIST } from "@/lib/gorilai/character/accessories";
import { OUTFIT_LIST } from "@/lib/gorilai/character/outfits";
import {
  createBaseGorillaSnapshot,
  mapDemoAccessoriesToStudio,
  mapOutfitIdToStudioSpec,
} from "@/lib/gorilai/characters/engineAdapter";

type ItemThumbProps =
  | { kind: "outfit"; itemId: OutfitId; label: string }
  | { kind: "accessory"; itemId: AccessoryId; label: string };

const thumbCache = new Map<string, string>();
let batchPromise: Promise<void> | null = null;

function ensureAllWardrobeThumbnails(): Promise<void> {
  if (batchPromise) return batchPromise;

  const baseSnapshot = createBaseGorillaSnapshot();
  const requests: WardrobePreviewRequest[] = [];

  for (const outfit of OUTFIT_LIST) {
    const key = `outfit:${outfit.id}`;
    if (thumbCache.has(key)) continue;
    const spec = mapOutfitIdToStudioSpec(outfit.id, "general");
    requests.push({
      key,
      cropMode: outfit.id === "none" ? "full" : "outfit",
      snapshot: {
        ...baseSnapshot,
        outfit: spec,
        accessories: [],
        objects: [],
      },
    });
  }

  for (const acc of ACCESSORY_LIST) {
    const key = `accessory:${acc.id}`;
    if (thumbCache.has(key)) continue;
    const mapped = mapDemoAccessoriesToStudio([acc.id]);
    requests.push({
      key,
      cropMode: "diff",
      snapshot: {
        ...baseSnapshot,
        outfit: null,
        accessories: mapped.accessories,
        objects: mapped.objects,
      },
    });
  }

  if (requests.length === 0) {
    return Promise.resolve();
  }

  batchPromise = renderCharacterPreviewBatch(baseSnapshot, requests)
    .then((rendered) => {
      for (const [key, dataUrl] of Object.entries(rendered)) {
        if (dataUrl) thumbCache.set(key, dataUrl);
      }
    })
    .catch((err) => {
      console.error("[gorilai] failed to render wardrobe previews", err);
      batchPromise = null;
    });

  return batchPromise;
}

export function WardrobeItemThumb({ kind, itemId, label }: ItemThumbProps) {
  const key = `${kind}:${itemId}`;
  const cached = thumbCache.get(key);
  const [readyKey, setReadyKey] = useState<string>("");

  useEffect(() => {
    if (thumbCache.has(key)) return;
    let active = true;
    void ensureAllWardrobeThumbnails().then(() => {
      if (active && thumbCache.has(key)) {
        setReadyKey(key);
      }
    });
    return () => {
      active = false;
    };
  }, [key]);

  const src = cached || (readyKey === key ? thumbCache.get(key) ?? "" : "");

  return (
    <span className="wardrobe-thumb-frame" aria-hidden="true">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={label}
          className="wardrobe-thumb-img"
        />
      ) : (
        <span className="wardrobe-thumb-skeleton" />
      )}
    </span>
  );
}
