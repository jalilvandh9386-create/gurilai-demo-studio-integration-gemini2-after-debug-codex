import { NextRequest, NextResponse } from "next/server";
import { aiErrorResponse, executeWithSelectedModel } from "@/lib/studio-server/aiRuntime";
import { authorizeStudioAiRequest, buildGatewayTransport } from "@/lib/studio-server/gatewayRelay";

export async function POST(req: NextRequest) {
  const auth = await authorizeStudioAiRequest(req, "admin", "ai-vfx");
  if (auth instanceof NextResponse) return auth;
  let body: { prompt?: string; model?: string } = {};
  try {
    body = (await req.json()) as { prompt?: string; model?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  const requestedModel = typeof body.model === "string" ? body.model : undefined;

  try {
    const exec = await executeWithSelectedModel(
      requestedModel,
      "vfx",
      async (active, model) => {
        if (active && typeof active.planVFXManifests === "function") {
          const planned = await active.planVFXManifests(prompt, model);
          if (planned.length > 0) return planned;
        }
        return null;
      },
      buildGatewayTransport(auth, "completions", "vfx"),
    );
    if (exec.data && exec.data.length > 0) {
      return NextResponse.json({
        manifests: exec.data,
        manifest: exec.data[0],
        source: "ai",
        executedProvider: exec.executedProvider,
        requestedModel: exec.requestedModel,
        executedModel: exec.executedModel,
        fallbackUsed: false,
        ok: true,
      });
    }
    return aiErrorResponse(
      new Error(`Selected model "${exec.requestedModel}" returned no VFX manifest.`),
      "VFX generation failed",
    );
  } catch (err) {
    return aiErrorResponse(err, "VFX generation failed");
  }
}
