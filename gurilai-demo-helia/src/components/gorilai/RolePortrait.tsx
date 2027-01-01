"use client";

import Image, { type StaticImageData } from "next/image";
import type { OutfitId, Profession, RoleConfig } from "@/lib/gorilai/types";
import { getProfessionMeta } from "@/lib/gorilai/roles/presets";
import { OUTFIT_META } from "@/lib/gorilai/character/outfits";

import gorillaDoctor from "@/assets/images/gorilla_doctor_1798446525304.jpg";
import gorillaAccountant from "@/assets/images/gorilla_accountant_1798446526388.jpg";
import gorillaProgrammer from "@/assets/images/gorilla_programmer_1798446526916.jpg";
import gorillaTeacher from "@/assets/images/gorilla_teacher_1798446528331.jpg";
import gorillaGeneral from "@/assets/images/gorilla_general_1798446529101.jpg";
import gorillaDesigner from "@/assets/images/gorilla_designer_1798446529699.jpg";

const PROFESSION_PORTRAITS: Partial<Record<Profession, StaticImageData>> = {
  doctor: gorillaDoctor,
  accountant: gorillaAccountant,
  programmer: gorillaProgrammer,
  teacher: gorillaTeacher,
  general: gorillaGeneral,
  designer: gorillaDesigner,
};

const OUTFIT_PORTRAITS: Partial<Record<OutfitId, StaticImageData>> = {
  doctor_coat: gorillaDoctor,
  business_suit: gorillaAccountant,
  hoodie: gorillaProgrammer,
  teacher_blazer: gorillaTeacher,
  hawaiian_shirt: gorillaDesigner,
  none: gorillaGeneral,
};

const PROFESSION_BACKGROUNDS: Record<Profession, string> = {
  doctor: "linear-gradient(145deg, #c7f9ee 0%, #99e9d8 100%)",
  accountant: "linear-gradient(145deg, #d7ecff 0%, #a5d3ff 100%)",
  programmer: "linear-gradient(145deg, #e5dcff 0%, #b8f1e6 100%)",
  teacher: "linear-gradient(145deg, #ffe5cc 0%, #ffd0b5 100%)",
  fitness: "linear-gradient(145deg, #d4f8d4 0%, #9ceca8 100%)",
  lawyer: "linear-gradient(145deg, #e2e8f5 0%, #c6d4ee 100%)",
  designer: "linear-gradient(145deg, #ffd8d1 0%, #ffeec9 100%)",
  marketing: "linear-gradient(145deg, #ffe6a8 0%, #ffc9c9 100%)",
  general: "linear-gradient(145deg, #fff5c2 0%, #ccf5e9 100%)",
};

export function resolveRolePortrait(role: RoleConfig): StaticImageData {
  // Prioritize bespoke outfit portrait when it matches a distinct look,
  // except when outfit is "none" on a specialized profession that has its own art.
  if (role.character.outfit !== "none") {
    const byOutfit = OUTFIT_PORTRAITS[role.character.outfit];
    if (byOutfit) return byOutfit;
  }
  const byProfession = PROFESSION_PORTRAITS[role.profession];
  if (byProfession) return byProfession;
  return gorillaGeneral;
}

export function getRolePortraitBackground(role: RoleConfig): string {
  const accent = OUTFIT_META[role.character.outfit]?.swatch;
  if (role.profession in PROFESSION_BACKGROUNDS) {
    return PROFESSION_BACKGROUNDS[role.profession];
  }
  if (accent) {
    return `radial-gradient(ellipse at 50% 35%, color-mix(in srgb, ${accent} 38%, #ffffff) 0%, color-mix(in srgb, ${accent} 18%, var(--g-surface-soft)) 100%)`;
  }
  return PROFESSION_BACKGROUNDS.general;
}

export function RolePortrait({
  role,
  size = 160,
  alt,
  className = "",
  showRoleBadge = false,
}: {
  role: RoleConfig;
  size?: number;
  alt?: string;
  className?: string;
  showRoleBadge?: boolean;
}) {
  const portrait = resolveRolePortrait(role);
  const meta = getProfessionMeta(role.profession);
  const hasCustomPortrait =
    role.profession in PROFESSION_PORTRAITS ||
    (role.character.outfit !== "none" && role.character.outfit in OUTFIT_PORTRAITS);

  return (
    <span
      className={`relative block overflow-hidden ${className}`}
      style={{ background: getRolePortraitBackground(role) }}
    >
      <Image
        src={portrait}
        alt={alt ?? role.name}
        width={size}
        height={size}
        unoptimized
        className="pixelated h-full w-full object-cover object-top"
      />
      {(showRoleBadge || !hasCustomPortrait) && (
        <span
          aria-hidden="true"
          className="absolute bottom-1 end-1 grid h-6 w-6 place-items-center rounded-lg border text-xs shadow-sm"
          style={{
            backgroundColor: "var(--g-surface-strong)",
            borderColor: "var(--g-toy-border)",
          }}
        >
          {meta.icon}
        </span>
      )}
    </span>
  );
}
