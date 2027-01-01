import type { AccessoryId } from "../../types";
import type { Pixmap } from "../pixmap";
import type { Skeleton } from "../skeleton";

export type AccessoryDraw = (p: Pixmap, sk: Skeleton) => void;

/**
 * "back" accessories (e.g. a stethoscope tube) are painted behind the head so
 * they never cross the face; "front" accessories sit on top of it.
 */
export type AccessoryLayer = "back" | "front";

export interface AccessoryAsset {
  draw: AccessoryDraw;
  layer: AccessoryLayer;
}

export interface AccessoryMeta {
  id: AccessoryId;
  label: string;
  description: string;
  layer: AccessoryLayer;
}

type AccessoryLoader = () => Promise<{ draw: AccessoryDraw }>;

const LOADERS: Record<AccessoryId, AccessoryLoader> = {
  stethoscope: () => import("./draw/stethoscope"),
  medical_badge: () => import("./draw/medical_badge"),
  glasses: () => import("./draw/glasses"),
  watch: () => import("./draw/watch"),
  headphones: () => import("./draw/headphones"),
  laptop: () => import("./draw/laptop"),
  book: () => import("./draw/book"),
  calculator: () => import("./draw/calculator"),
  maghnaeh: () => import("./draw/maghnaeh"),
};

export const ACCESSORY_META: Record<AccessoryId, AccessoryMeta> = {
  stethoscope: {
    id: "stethoscope",
    label: "گوشی پزشکی",
    description: "دور گردن آویزان می‌شود و با بدن حرکت می‌کند",
    layer: "back",
  },
  medical_badge: {
    id: "medical_badge",
    label: "کارت شناسایی پزشکی",
    description: "کارت کوچک روی روپوش",
    layer: "front",
  },
  glasses: {
    id: "glasses",
    label: "عینک",
    description: "عینک گرد طلایی روی صورت",
    layer: "front",
  },
  watch: {
    id: "watch",
    label: "ساعت مچی",
    description: "روی مچ دست راست",
    layer: "front",
  },
  headphones: {
    id: "headphones",
    label: "هدفون",
    description: "هدفون دور گوش با بند روی سر",
    layer: "front",
  },
  laptop: {
    id: "laptop",
    label: "لپ‌تاپ",
    description: "لپ‌تاپ کوچک در دست چپ",
    layer: "front",
  },
  book: {
    id: "book",
    label: "کتاب",
    description: "کتاب جلد سخت در دست راست",
    layer: "front",
  },
  calculator: {
    id: "calculator",
    label: "ماشین‌حساب",
    description: "ماشین‌حساب جیبی در دست چپ",
    layer: "front",
  },
  maghnaeh: {
    id: "maghnaeh",
    label: "مقنعه",
    description: "مقنعه اداری و مدرسه‌ای سرمه‌ای مرتب",
    layer: "front",
  },
};

export const ACCESSORY_LIST: AccessoryMeta[] = Object.values(ACCESSORY_META);

const cache = new Map<AccessoryId, Promise<AccessoryDraw | null>>();

/** Lazily import and cache a single accessory. */
export function loadAccessory(id: AccessoryId): Promise<AccessoryDraw | null> {
  const existing = cache.get(id);
  if (existing) return existing;

  const loader = LOADERS[id];
  if (!loader) return Promise.resolve(null);

  const promise = loader()
    .then((mod) => mod.draw)
    .catch((error) => {
      console.error(`[gorilai] failed to load accessory "${id}"`, error);
      return null;
    });

  cache.set(id, promise);
  return promise;
}

/** Load every accessory for a role in parallel (duplicates removed). */
export async function loadAccessories(ids: AccessoryId[]): Promise<AccessoryAsset[]> {
  const unique = Array.from(new Set(ids));
  const loaded = await Promise.all(
    unique.map(async (id) => {
      const draw = await loadAccessory(id);
      if (!draw) return null;
      return { draw, layer: ACCESSORY_META[id].layer } satisfies AccessoryAsset;
    }),
  );
  return loaded.filter((asset): asset is AccessoryAsset => asset !== null);
}
