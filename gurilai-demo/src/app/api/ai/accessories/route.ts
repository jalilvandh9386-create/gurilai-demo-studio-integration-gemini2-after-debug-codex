import { NextRequest, NextResponse } from "next/server";
import {
  aiErrorResponse,
  attachMeta,
  combineUsageSummaries,
  executeWithSelectedModel,
  InterpretBodySchema,
} from "@/lib/studio-server/aiRuntime";
import { authorizeStudioAiRequest, buildGatewayTransport } from "@/lib/studio-server/gatewayRelay";

export async function POST(req: NextRequest) {
  const auth = await authorizeStudioAiRequest(req, "admin", "ai-accessories");
  if (auth instanceof NextResponse) return auth;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = InterpretBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid accessories payload" }, { status: 400 });
  }
  try {
    const exec = await executeWithSelectedModel(parsed.data.model, "accessories", async (active, model) => {
      const interpResult = await active.interpretPrompt({
        taskId: parsed.data.taskId,
        prompt: `[ACCESSORIES ONLY WORKSPACE] Focus exclusively on wearable accessories in accessoriesToAdd: ${parsed.data.prompt}`,
        model,
        generateImages: false,
        currentState: parsed.data.currentState as never,
      });
      interpResult.interpretation.updateFlags.updateAccessories = true;
      interpResult.interpretation.updateFlags.updateOutfit = false;
      interpResult.interpretation.updateFlags.updateObjects = false;
      interpResult.interpretation.updateFlags.updateMotion = false;

      const items = interpResult.interpretation.accessoriesToAdd ?? [];
      const plannedManifests = [];
      const extraSummaries = [];
      for (let i = 0; i < items.length; i++) {
        const acc = items[i];
        const planned = await active.planAssetManifest({
          taskId: `${parsed.data.taskId}_acc_${i}`,
          category: "accessory",
          name: acc.name,
          imagePrompt: `${parsed.data.prompt} — ${acc.description || acc.name}`,
          model,
          description: acc.description,
          socket: acc.socket,
          physicsMode: "attached",
          primaryColor: acc.primaryColor,
        });
        extraSummaries.push(planned.usageSummary);
        plannedManifests.push({
          category: "accessory" as const,
          name: acc.name,
          socket: acc.socket,
          physicsMode: "attached",
          manifest: planned.manifest,
          manifestSource: planned.manifestSource,
          manifestDiagnostic: planned.manifestDiagnostic,
          usageSummary: planned.usageSummary,
        });
      }

      return {
        ...interpResult,
        plannedManifests,
        usageSummary: combineUsageSummaries(interpResult.usageSummary, extraSummaries),
      };
    }, buildGatewayTransport(auth, "completions", "accessories"));
    return NextResponse.json(attachMeta(exec));
  } catch (err) {
    return aiErrorResponse(err, "Accessories planning failed", parsed.data.taskId);
  }
}
