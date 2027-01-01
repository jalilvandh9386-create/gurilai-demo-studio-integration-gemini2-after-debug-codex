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
  const auth = await authorizeStudioAiRequest(req, "admin", "ai-objects");
  if (auth instanceof NextResponse) return auth;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = InterpretBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid objects payload" }, { status: 400 });
  }
  try {
    const exec = await executeWithSelectedModel(parsed.data.model, "objects", async (active, model) => {
      const interpResult = await active.interpretPrompt({
        taskId: parsed.data.taskId,
        prompt: `[OBJECTS ONLY WORKSPACE] Focus exclusively on designing objects/props/vehicles in objectsToAdd: ${parsed.data.prompt}`,
        model,
        generateImages: false,
        currentState: parsed.data.currentState as never,
      });
      interpResult.interpretation.updateFlags.updateObjects = true;
      interpResult.interpretation.updateFlags.updateOutfit = false;
      interpResult.interpretation.updateFlags.updateAccessories = false;
      interpResult.interpretation.updateFlags.updateMotion = false;

      const items = interpResult.interpretation.objectsToAdd ?? [];
      const plannedManifests = [];
      const extraSummaries = [];
      for (let i = 0; i < items.length; i++) {
        const obj = items[i];
        const planned = await active.planAssetManifest({
          taskId: `${parsed.data.taskId}_obj_${i}`,
          category: "object",
          name: obj.name,
          imagePrompt: `${parsed.data.prompt} — ${obj.description || obj.name}`,
          model,
          description: obj.description,
          socket: obj.socket,
          physicsMode: obj.physicsMode,
          primaryColor: obj.primaryColor,
          secondaryColor: obj.secondaryColor,
        });
        extraSummaries.push(planned.usageSummary);
        plannedManifests.push({
          category: "object" as const,
          name: obj.name,
          socket: obj.socket,
          physicsMode: obj.physicsMode,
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
    }, buildGatewayTransport(auth, "completions", "objects"));
    return NextResponse.json(attachMeta(exec));
  } catch (err) {
    return aiErrorResponse(err, "Objects planning failed", parsed.data.taskId);
  }
}
