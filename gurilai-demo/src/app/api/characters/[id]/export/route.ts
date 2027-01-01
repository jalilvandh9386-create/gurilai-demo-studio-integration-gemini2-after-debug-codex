import { NextRequest, NextResponse } from "next/server";
import { getRequestOwnerId, isRequestAdmin } from "@/lib/studio-server/auth";
import {
  canReadCharacter,
  readAllCharactersFromDisk,
  sanitizeCharacterId,
} from "@/lib/studio-server/characterStore";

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

    const exportPayload = {
      format: "gurilai-character-v1",
      exportedAt: new Date().toISOString(),
      character: found,
    };

    const safeFileName = found.name.replace(/[^a-zA-Z0-9_-]/g, "_") || found.id;
    return new NextResponse(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${safeFileName}.gurilai.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Export failed." },
      { status: 400 },
    );
  }
}
