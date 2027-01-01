import { NextRequest, NextResponse } from "next/server";
import {
  aiErrorResponse,
  attachMeta,
  executeWithSelectedModel,
  InterpretBodySchema,
} from "@/lib/studio-server/aiRuntime";
import { authorizeStudioAiRequest, buildGatewayTransport } from "@/lib/studio-server/gatewayRelay";

export async function POST(req: NextRequest) {
  const auth = await authorizeStudioAiRequest(req, "user_or_admin", "ai-interpret");
  if (auth instanceof NextResponse) return auth;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = InterpretBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request payload", details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) },
      { status: 400 },
    );
  }
  try {
    const exec = await executeWithSelectedModel(
      parsed.data.model,
      "interpretPrompt",
      (active, model) =>
        active.interpretPrompt({
          taskId: parsed.data.taskId,
          prompt: parsed.data.prompt,
          model,
          generateImages: parsed.data.generateImages,
          currentState: parsed.data.currentState as never,
          freshRegenerate: parsed.data.freshRegenerate,
          variationNonce: parsed.data.variationNonce,
        }),
      buildGatewayTransport(
        auth,
        auth.role === "user" ? "character-interpret" : "completions",
        "interpret",
      ),
    );
    return NextResponse.json(attachMeta(exec), {
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
    });
  } catch (err) {
    return aiErrorResponse(err, "AI interpretation failed", parsed.data.taskId);
  }
}
