import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { BASE_GORILLA_REF } from "@/lib/gorilai/characters/types";
import {
  buildCookieHeader,
  createOwnerSessionToken,
  getRequestOwnerId,
  isRequestAdmin,
  OWNER_COOKIE_NAME,
  verifySameOriginForCookieMutation,
} from "@/lib/studio-server/auth";
import {
  readAllCharactersFromDisk,
  resolveCategoryForSave,
  toCharacterSummary,
  writeAllCharactersToDisk,
} from "@/lib/studio-server/characterStore";

const ImportSchema = z.object({
  character: z.object({
    name: z.string().trim().min(1).max(120),
    category: z.enum(["base", "admin", "user"]).optional(),
    prompt: z.string().max(4000).optional(),
    thumbnailDataUrl: z.string().max(450_000).optional(),
    character: z.any(),
    assets: z.array(z.any()).optional().default([]),
    motionHistory: z.array(z.any()).optional().default([]),
  }),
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

  const parsed = ImportSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid character import file format." }, { status: 400 });
  }

  const isAdmin = isRequestAdmin(req);
  let ownerId = getRequestOwnerId(req);
  let issuedOwnerToken: string | null = null;
  if (!ownerId && !isAdmin) {
    const created = createOwnerSessionToken();
    ownerId = created.ownerId;
    issuedOwnerToken = created.token;
  }

  const category = resolveCategoryForSave(parsed.data.character.category, isAdmin);
  const now = Date.now();
  const id = `char_imp_${now}_${Math.random().toString(36).slice(2, 7)}`;

  const list = readAllCharactersFromDisk();
  const record = {
    id,
    name: parsed.data.character.name,
    category,
    baseRef: BASE_GORILLA_REF,
    ownerId: category === "admin" ? "admin" : ownerId || "anon",
    isPublic: category === "admin",
    version: 1,
    versionHistory: [],
    character: parsed.data.character.character,
    assets: parsed.data.character.assets,
    motionHistory: parsed.data.character.motionHistory,
    prompt: parsed.data.character.prompt,
    thumbnailDataUrl: parsed.data.character.thumbnailDataUrl,
    createdAt: now,
    updatedAt: now,
  };

  list.unshift(record);
  writeAllCharactersToDisk(list);

  const res = NextResponse.json({
    ok: true,
    character: toCharacterSummary(record),
    ...(issuedOwnerToken ? { ownerToken: issuedOwnerToken } : {}),
  });
  if (issuedOwnerToken) {
    res.headers.append("Set-Cookie", buildCookieHeader(OWNER_COOKIE_NAME, issuedOwnerToken, 60 * 60 * 24 * 365));
  }
  return res;
}
