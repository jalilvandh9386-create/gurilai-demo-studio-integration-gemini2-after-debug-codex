import { NextRequest, NextResponse } from "next/server";
import {
  aiErrorResponse,
  attachMeta,
  executeWithSelectedModel,
  PlanManifestBodySchema,
} from "@/lib/studio-server/aiRuntime";
import { authorizeStudioAiRequest, buildGatewayTransport } from "@/lib/studio-server/gatewayRelay";

export async function POST(req: NextRequest) {
  const auth = await authorizeStudioAiRequest(req, "admin", "ai-plan-manifest");
  if (auth instanceof NextResponse) return auth;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = PlanManifestBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid manifest planning payload", details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) },
      { status: 400 },
    );
  }
  try {
    const exec = await executeWithSelectedModel(
      parsed.data.model,
      "planAssetManifest",
      (active, model) => active.planAssetManifest({ ...parsed.data, model }),
      buildGatewayTransport(auth, "completions", "plan-manifest"),
    );
    return NextResponse.json(attachMeta(exec));
  } catch (err) {
    return aiErrorResponse(err, "Manifest planning failed", parsed.data.taskId);
  }
}
