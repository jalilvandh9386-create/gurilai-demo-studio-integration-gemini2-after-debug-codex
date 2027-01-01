import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getRequestOwnerId,
  isRequestAdmin,
  verifySameOriginForCookieMutation,
} from "@/lib/studio-server/auth";
import {
  canWriteCharacter,
  readAllCharactersFromDisk,
  sanitizeCharacterId,
  toCharacterSummary,
  writeAllCharactersToDisk,
} from "@/lib/studio-server/characterStore";

const LinkSchema = z.object({
  characterId: z.string().trim().min(1).max(120),
  roleId: z.string().trim().min(1).max(120),
});

export async function POST(req: NextRequest) {
  if (!verifySameOriginForCookieMutation(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = LinkSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid link payload." }, { status: 400 });
  }

  const isAdmin = isRequestAdmin(req);
  const ownerId = getRequestOwnerId(req);
  const targetId = sanitizeCharacterId(parsed.data.characterId);
  const list = readAllCharactersFromDisk();
  const idx = list.findIndex((c) => c.id === targetId);
  if (idx < 0) {
    return NextResponse.json({ error: "Character not found." }, { status: 404 });
  }

  const target = list[idx];
  if (target.category === "admin" && !isAdmin) {
    return NextResponse.json({ error: "Admin sign-in is required." }, { status: 403 });
  }
  if (target.category !== "base" && !canWriteCharacter(target, isAdmin, ownerId)) {
    return NextResponse.json({ error: "Permission denied." }, { status: 403 });
  }

  for (let i = 0; i < list.length; i++) {
    if (list[i].id !== targetId && list[i].linkedRoleId === parsed.data.roleId && list[i].category === target.category) {
      list[i] = { ...list[i], linkedRoleId: undefined };
    }
  }

  list[idx] = {
    ...target,
    linkedRoleId: parsed.data.roleId,
    updatedAt: Date.now(),
  };

  writeAllCharactersToDisk(list);
  return NextResponse.json({ ok: true, character: toCharacterSummary(list[idx]) });
}
