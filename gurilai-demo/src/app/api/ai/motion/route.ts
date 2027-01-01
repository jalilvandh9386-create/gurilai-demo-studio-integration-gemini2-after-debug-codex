import { NextRequest, NextResponse } from "next/server";
import {
  aiErrorResponse,
  attachMeta,
  executeWithSelectedModel,
  InterpretBodySchema,
} from "@/lib/studio-server/aiRuntime";
import { authorizeStudioAiRequest, buildGatewayTransport } from "@/lib/studio-server/gatewayRelay";

export async function POST(req: NextRequest) {
  const auth = await authorizeStudioAiRequest(req, "admin", "ai-motion");
  if (auth instanceof NextResponse) return auth;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = InterpretBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid motion payload" }, { status: 400 });
  }
  try {
    const exec = await executeWithSelectedModel(parsed.data.model, "motion", async (active, model) => {
      const interpResult = await active.interpretPrompt({
        taskId: parsed.data.taskId,
        prompt: `[ANIMATION ONLY WORKSPACE] Focus exclusively on motionPlan choreography, speed, repetitions, duration, and facial expression: ${parsed.data.prompt}`,
        model,
        generateImages: false,
        currentState: parsed.data.currentState as never,
      });
      interpResult.interpretation.updateFlags.updateMotion = true;
      interpResult.interpretation.updateFlags.updateOutfit = false;
      interpResult.interpretation.updateFlags.updateObjects = false;
      interpResult.interpretation.updateFlags.updateAccessories = false;
      return interpResult;
    }, buildGatewayTransport(auth, "completions", "motion"));
    return NextResponse.json(attachMeta(exec));
  } catch (err) {
    return aiErrorResponse(err, "Motion planning failed", parsed.data.taskId);
  }
}
