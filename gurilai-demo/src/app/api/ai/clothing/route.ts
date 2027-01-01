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
  const auth = await authorizeStudioAiRequest(req, "admin", "ai-clothing");
  if (auth instanceof NextResponse) return auth;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = InterpretBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid clothing payload" }, { status: 400 });
  }
  try {
    const exec = await executeWithSelectedModel(parsed.data.model, "clothing", async (active, model) => {
      const interpResult = await active.interpretPrompt({
        taskId: parsed.data.taskId,
        prompt: `[CLOTHING ONLY WORKSPACE] Focus exclusively on designing rig-compatible clothing and outfitSpec: ${parsed.data.prompt}`,
        model,
        generateImages: false,
        currentState: parsed.data.currentState as never,
      });
      interpResult.interpretation.updateFlags.updateOutfit = true;
      interpResult.interpretation.updateFlags.updateObjects = false;
      interpResult.interpretation.updateFlags.updateAccessories = false;
      interpResult.interpretation.updateFlags.updateMotion = false;

      if (!interpResult.interpretation.outfitSpec) {
        interpResult.interpretation.outfitSpec = {
          name: parsed.data.prompt.slice(0, 48),
          description: parsed.data.prompt,
          primaryColor: "#2563EB",
          secondaryColor: "#F8FAFC",
          accentColor: "#FACC15",
          styleTag: "custom_ai",
          topStyle: "full",
          bottomStyle: "pants",
          includeHeadwear: false,
          footwearColor: "#1E293B",
          generateVisualAsset: false,
        };
      }

      const spec = interpResult.interpretation.outfitSpec;
      const planned = await active.planAssetManifest({
        taskId: `${parsed.data.taskId}_outfit_0`,
        category: "outfit",
        name: spec.name,
        imagePrompt: `${parsed.data.prompt} — ${spec.description}`,
        model,
        description: spec.description,
        socket: "chest_center",
        physicsMode: "attached",
        primaryColor: spec.primaryColor,
        secondaryColor: spec.secondaryColor,
      });

      return {
        ...interpResult,
        plannedManifests: [
          {
            category: "outfit" as const,
            name: spec.name,
            socket: "chest_center",
            physicsMode: "attached",
            manifest: planned.manifest,
            manifestSource: planned.manifestSource,
            manifestDiagnostic: planned.manifestDiagnostic,
            usageSummary: planned.usageSummary,
          },
        ],
        usageSummary: combineUsageSummaries(interpResult.usageSummary, [planned.usageSummary]),
      };
    }, buildGatewayTransport(auth, "completions", "clothing"));
    return NextResponse.json(attachMeta(exec));
  } catch (err) {
    return aiErrorResponse(err, "Clothing planning failed", parsed.data.taskId);
  }
}
