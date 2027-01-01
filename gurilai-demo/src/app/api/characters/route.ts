import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { BASE_GORILLA_ID, BASE_GORILLA_REF } from "@/lib/gorilai/characters/types";
import {
  buildCookieHeader,
  createOwnerSessionToken,
  getRequestOwnerId,
  isRequestAdmin,
  isRequestHttps,
  OWNER_COOKIE_NAME,
  verifySameOriginForCookieMutation,
} from "@/lib/studio-server/auth";
import {
  appendVersionEntry,
  canReadCharacter,
  canWriteCharacter,
  readAllCharactersFromDisk,
  resolveCategoryForSave,
  sanitizeCharacterId,
  toCharacterSummary,
  writeAllCharactersToDisk,
} from "@/lib/studio-server/characterStore";

const SaveCharacterBodySchema = z.object({
  id: z.string().trim().min(1).max(120).optional(),
  name: z.string().trim().min(1).max(120),
  category: z.enum(["base", "admin", "user"]).optional(),
  linkedRoleId: z.string().trim().min(1).max(120).optional(),
  prompt: z.string().max(4000).optional(),
  note: z.string().max(240).optional(),
  isPublic: z.boolean().optional(),
  personality: z.any().optional(),
  thumbnailDataUrl: z.string().max(450_000).optional(),
  character: z.object({
    characterId: z.string().default("gurilai-default"),
    role: z.string().default("default"),
    outfit: z.any().nullable(),
    accessories: z.array(z.any()),
    objects: z.array(z.any()),
    scene: z.any().nullable(),
    expression: z.string().default("happy"),
    facialParams: z.any(),
    activeMotionPlan: z.any().nullable(),
    activeActionLabel: z.string().default("Natural Idle"),
    isPlaying: z.boolean().default(true),
    isPaused: z.boolean().default(false),
  }),
  assets: z.array(z.any()).default([]),
  motionHistory: z.array(z.any()).default([]),
});

export async function GET(req: NextRequest) {
  try {
    const isAdmin = isRequestAdmin(req);
    const ownerId = getRequestOwnerId(req);
    const categoryFilter = req.nextUrl.searchParams.get("category");
    const roleFilter = req.nextUrl.searchParams.get("linkedRoleId");

    const all = readAllCharactersFromDisk()
      .filter((entry) => canReadCharacter(entry, isAdmin, ownerId))
      .filter((entry) => (!categoryFilter ? true : entry.category === categoryFilter))
      .filter((entry) => (!roleFilter ? true : entry.linkedRoleId === roleFilter))
      .sort((a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0))
      .map(toCharacterSummary);

    return NextResponse.json(
      { ok: true, characters: all, isAdmin },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to read characters." },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  if (!verifySameOriginForCookieMutation(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = SaveCharacterBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid saved character payload.",
        details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
      },
      { status: 400 },
    );
  }

  try {
    const isAdmin = isRequestAdmin(req);
    let ownerId = getRequestOwnerId(req);
    let issuedOwnerToken: string | null = null;
    if (!ownerId && !isAdmin) {
      const created = createOwnerSessionToken();
      ownerId = created.ownerId;
      issuedOwnerToken = created.token;
    }

    const effectiveCategory = resolveCategoryForSave(parsed.data.category, isAdmin);
    if (parsed.data.category === "admin" && !isAdmin) {
      return NextResponse.json(
        { error: "Admin sign-in is required to create or update predefined agent characters." },
        { status: 403 },
      );
    }

    const list = readAllCharactersFromDisk();
    const now = Date.now();
    const incomingId = parsed.data.id
      ? sanitizeCharacterId(parsed.data.id)
      : `char_${now}_${Math.random().toString(36).slice(2, 7)}`;

    if (incomingId === BASE_GORILLA_ID) {
      return NextResponse.json(
        { error: "The base gorilla character cannot be overwritten." },
        { status: 403 },
      );
    }

    const existingIdx = list.findIndex((c) => c.id === incomingId);
    const existing = existingIdx >= 0 ? list[existingIdx] : null;

    if (existing && !canWriteCharacter(existing, isAdmin, ownerId)) {
      return NextResponse.json(
        { error: "You do not have permission to modify this character." },
        { status: 403 },
      );
    }

    const nextVersion = existing ? (existing.version || 1) + 1 : 1;
    const versionHistory = existing ? appendVersionEntry(existing, parsed.data.note) : [];
    const linkedRoleId = parsed.data.linkedRoleId ?? existing?.linkedRoleId;

    const record = {
      id: incomingId,
      name: parsed.data.name,
      category: existing ? existing.category : effectiveCategory,
      baseRef: BASE_GORILLA_REF,
      ...(linkedRoleId ? { linkedRoleId } : {}),
      ownerId: existing ? existing.ownerId : effectiveCategory === "admin" ? "admin" : ownerId || "anon",
      isPublic:
        effectiveCategory === "admin"
          ? true
          : typeof parsed.data.isPublic === "boolean"
            ? parsed.data.isPublic
            : existing?.isPublic ?? false,
      version: nextVersion,
      versionHistory,
      character: parsed.data.character as never,
      assets: parsed.data.assets as never,
      motionHistory: parsed.data.motionHistory,
      ...(parsed.data.personality ? { personality: parsed.data.personality } : {}),
      ...(parsed.data.prompt ? { prompt: parsed.data.prompt } : existing?.prompt ? { prompt: existing.prompt } : {}),
      ...(parsed.data.thumbnailDataUrl
        ? { thumbnailDataUrl: parsed.data.thumbnailDataUrl }
        : existing?.thumbnailDataUrl
          ? { thumbnailDataUrl: existing.thumbnailDataUrl }
          : {}),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };

    // If linking an admin character to a predefined role, clear any previous admin character link to the same role
    if (record.category === "admin" && record.linkedRoleId) {
      for (let i = 0; i < list.length; i++) {
        if (
          list[i].id !== record.id &&
          list[i].category === "admin" &&
          list[i].linkedRoleId === record.linkedRoleId
        ) {
          list[i] = { ...list[i], linkedRoleId: undefined };
        }
      }
    }

    if (existingIdx >= 0) {
      list[existingIdx] = record;
    } else {
      list.unshift(record);
    }

    writeAllCharactersToDisk(list);

    const res = NextResponse.json(
      { ok: true, character: toCharacterSummary(record), ...(issuedOwnerToken ? { ownerToken: issuedOwnerToken } : {}) },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
    );
    if (issuedOwnerToken) {
      res.headers.append(
        "Set-Cookie",
        buildCookieHeader(OWNER_COOKIE_NAME, issuedOwnerToken, 60 * 60 * 24 * 365, isRequestHttps(req)),
      );
    }
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save character." },
      { status: 500 },
    );
  }
}
