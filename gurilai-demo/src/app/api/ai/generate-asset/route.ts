import { NextRequest, NextResponse } from "next/server";
import {
  aiErrorResponse,
  attachMeta,
  executeWithSelectedModel,
  GenerateAssetBodySchema,
} from "@/lib/studio-server/aiRuntime";
import { authorizeStudioAiRequest, buildGatewayTransport } from "@/lib/studio-server/gatewayRelay";

export async function POST(req: NextRequest) {
  const auth = await authorizeStudioAiRequest(req, "user_or_admin", "ai-generate-asset");
  if (auth instanceof NextResponse) return auth;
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
    const relayEndpoint = auth.role === "admin" ? "completions" : "reaction";
    const exec = await executeWithSelectedModel(
      parsed.data.model,
      "generateAssetImage",
      (active, model) => active.generateAssetImage({ ...parsed.data, model }),
      buildGatewayTransport(auth, relayEndpoint, "generate-asset"),
    );
    return NextResponse.json(attachMeta(exec));
  } catch (err) {
    return aiErrorResponse(err, "Asset generation failed", parsed.data.taskId);
  }
}
