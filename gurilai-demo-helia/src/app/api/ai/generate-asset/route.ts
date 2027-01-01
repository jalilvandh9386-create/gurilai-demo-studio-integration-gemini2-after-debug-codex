import { NextRequest, NextResponse } from "next/server";
import {
  aiErrorResponse,
  attachMeta,
  executeWithSelectedModel,
  GenerateAssetBodySchema,
} from "@/lib/studio-server/aiRuntime";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = GenerateAssetBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid asset generation payload", details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) },
      { status: 400 },
    );
  }
  try {
    const exec = await executeWithSelectedModel(parsed.data.model, "generateAssetImage", (active, model) =>
      active.generateAssetImage({ ...parsed.data, model }),
    );
    return NextResponse.json(attachMeta(exec));
  } catch (err) {
    return aiErrorResponse(err, "Asset generation failed", parsed.data.taskId);
  }
}
