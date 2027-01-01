import type { OutfitId } from "../../types";
import type { Pixmap } from "../pixmap";
import type { Skeleton } from "../skeleton";
import type { OutfitLayer } from "./shared";

export type { OutfitLayer };

export type OutfitDraw = (
  p: Pixmap,
  sk: Skeleton,
  layer?: OutfitLayer,
) => void;

export interface OutfitMeta {
  id: OutfitId;
  label: string;
  description: string;
  swatch: string;
}

type OutfitLoader = () => Promise<{ draw: OutfitDraw }>;

const LOADERS: Partial<Record<OutfitId, OutfitLoader>> = {
  doctor_coat: () => import("./draw/doctor"),
  business_suit: () => import("./draw/accountant"),
  hoodie: () => import("./draw/programmer"),
  teacher_blazer: () => import("./draw/teacher"),
  hawaiian_shirt: () => import("./draw/hawaiian"),
  chef_coat: () => import("./draw/chef"),
  astronaut_suit: () => import("./draw/astronaut"),
  sport_jersey: () => import("./draw/sport"),
  detective_coat: () => import("./draw/detective"),
  royal_robe: () => import("./draw/royal"),
  manto_edari: () => import("./draw/manto_edari"),
};

export const OUTFIT_META: Record<OutfitId, OutfitMeta> = {
  none: {
    id: "none",
    label: "بدون لباس",
    description: "گوریل خالص با خز طبیعی",
    swatch: "#242428",
  },
  hawaiian_shirt: {
    id: "hawaiian_shirt",
    label: "پیراهن هاوایی",
    description: "پیراهن فیروزه‌ای با گل‌های استوایی و برگ نخل",
    swatch: "#1cb5b2",
  },
  doctor_coat: {
    id: "doctor_coat",
    label: "روپوش پزشکی",
    description: "روپوش سفید با یقه باز و جیب",
    swatch: "#eef1ec",
  },
  business_suit: {
    id: "business_suit",
    label: "کت‌وشلوار رسمی",
    description: "کت سرمه‌ای، پیراهن و کراوات",
    swatch: "#26324d",
  },
  hoodie: {
    id: "hoodie",
    label: "هودی برنامه‌نویسی",
    description: "هودی بنفش با کش و جیب کانگورویی",
    swatch: "#4b3f72",
  },
  teacher_blazer: {
    id: "teacher_blazer",
    label: "کت استاد",
    description: "کت ماهوت با پیچ آرنج و جیب خودکار",
    swatch: "#6b4f3a",
  },
  sport_jersey: {
    id: "sport_jersey",
    label: "گرم‌کن ورزشی",
    description: "سویشرت اقیانوسی با خط‌های ورزشی سفید",
    swatch: "#0c8d94",
  },
  chef_coat: {
    id: "chef_coat",
    label: "روپوش سرآشپز",
    description: "کت دوطرفه سفید سرآشپز با دستمال گردن قرمز",
    swatch: "#e04f5f",
  },
  detective_coat: {
    id: "detective_coat",
    label: "پالتو کارآگاهی",
    description: "بارانی کلاسیک با کمربند و سگک برنجی",
    swatch: "#c79c63",
  },
  astronaut_suit: {
    id: "astronaut_suit",
    label: "لباس فضانوردی",
    description: "لباس فضایی سفید با خطوط نارنجی و پنل نورانی",
    swatch: "#ff7a3d",
  },
  royal_robe: {
    id: "royal_robe",
    label: "ردای سلطنتی",
    description: "شنل زرشکی، یقه سلطنتی و نشان فیروزه‌ای",
    swatch: "#9d1d3c",
  },
  manto_edari: {
    id: "manto_edari",
    label: "مانتو اداری",
    description: "مانتو رسمی سرمه‌ای معلمی با یقه مرتب و آستین بلند",
    swatch: "#1f2e4d",
  },
};

export const OUTFIT_LIST: OutfitMeta[] = Object.values(OUTFIT_META);

const cache = new Map<OutfitId, Promise<OutfitDraw | null>>();

/** Lazily import and cache an outfit. Unused outfits are never downloaded. */
export function loadOutfit(id: OutfitId): Promise<OutfitDraw | null> {
  if (id === "none") return Promise.resolve(null);

  const existing = cache.get(id);
  if (existing) return existing;

  const loader = LOADERS[id];
  if (!loader) return Promise.resolve(null);

  const promise = loader()
    .then((mod) => mod.draw)
    .catch((error) => {
      console.error(`[gorilai] failed to load outfit "${id}"`, error);
      return null;
    });

  cache.set(id, promise);
  return promise;
}
