import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getRequestOwnerId,
  isRequestAdmin,
  verifySameOriginForCookieMutation,
} from "@/lib/studio-server/auth";
import {
  appendVersionEntry,
  canReadCharacter,
  canWriteCharacter,
  readAllCharactersFromDisk,
  sanitizeCharacterId,
  toCharacterSummary,
  writeAllCharactersToDisk,
} from "@/lib/studio-server/characterStore";

const PatchCharacterSchema = z.object({
  restoreVersion: z.number().int().min(1).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  linkedRoleId: z.string().trim().max(120).nullable().optional(),
  isPublic: z.boolean().optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const targetId = sanitizeCharacterId(id);
    const isAdmin = isRequestAdmin(req);
    const ownerId = getRequestOwnerId(req);

    const found = readAllCharactersFromDisk().find((c) => c.id === targetId);
    if (!found) {
      return NextResponse.json({ error: "Character not found." }, { status: 404 });
    }
    if (!canReadCharacter(found, isAdmin, ownerId)) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    return NextResponse.json(
      { ok: true, character: found },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load character." },
      { status: 400 },
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!verifySameOriginForCookieMutation(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = PatchCharacterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid patch payload." }, { status: 400 });
  }

  try {
    const { id } = await context.params;
    const targetId = sanitizeCharacterId(id);
    const isAdmin = isRequestAdmin(req);
    const ownerId = getRequestOwnerId(req);

    const list = readAllCharactersFromDisk();
    const idx = list.findIndex((c) => c.id === targetId);
    if (idx < 0) {
      return NextResponse.json({ error: "Character not found." }, { status: 404 });
    }

    const existing = list[idx];
    if (!canWriteCharacter(existing, isAdmin, ownerId)) {
      return NextResponse.json({ error: "Permission denied." }, { status: 403 });
    }

    let next = { ...existing, updatedAt: Date.now() };
    if (parsed.data.name) next.name = parsed.data.name;
    if (typeof parsed.data.isPublic === "boolean") next.isPublic = parsed.data.isPublic;
    if (parsed.data.linkedRoleId !== undefined) {
      next.linkedRoleId = parsed.data.linkedRoleId || undefined;
    }

    if (typeof parsed.data.restoreVersion === "number") {
      const targetVer = existing.versionHistory.find(
        (v) => v.version === parsed.data.restoreVersion,
      );
      if (!targetVer) {
        return NextResponse.json({ error: "Requested version not found." }, { status: 404 });
      }
      next = {
        ...next,
        versionHistory: appendVersionEntry(existing, `Before restoring v${targetVer.version}`),
        version: (existing.version || 1) + 1,
        character: targetVer.character,
        assets: targetVer.assets,
        motionHistory: targetVer.motionHistory,
        prompt: targetVer.prompt ?? existing.prompt,
        thumbnailDataUrl: targetVer.thumbnailDataUrl ?? existing.thumbnailDataUrl,
      };
    }

    list[idx] = next;
    writeAllCharactersToDisk(list);
    return NextResponse.json({ ok: true, character: toCharacterSummary(next) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update character." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!verifySameOriginForCookieMutation(req)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const targetId = sanitizeCharacterId(id);
    const isAdmin = isRequestAdmin(req);
    const ownerId = getRequestOwnerId(req);

    const list = readAllCharactersFromDisk();
    const existing = list.find((c) => c.id === targetId);
    if (!existing) {
      return NextResponse.json({ error: "Character not found." }, { status: 404 });
    }
    if (!canWriteCharacter(existing, isAdmin, ownerId)) {
      return NextResponse.json({ error: "Permission denied." }, { status: 403 });
    }

    const next = list.filter((c) => c.id !== targetId);
    writeAllCharactersToDisk(next);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete character." },
      { status: 500 },
    );
  }
}
