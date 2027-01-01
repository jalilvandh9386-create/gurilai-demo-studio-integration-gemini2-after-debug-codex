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
  const auth = await authorizeStudioAiRequest(req, "admin", "ai-background");
  if (auth instanceof NextResponse) return auth;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = InterpretBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid background payload" }, { status: 400 });
  }
  try {
    const exec = await executeWithSelectedModel(parsed.data.model, "background", async (active, model) => {
      const interpResult = await active.interpretPrompt({
        taskId: parsed.data.taskId,
        prompt: `[BACKGROUND ONLY WORKSPACE] Focus exclusively on sceneSpec environment backdrop and mood: ${parsed.data.prompt}`,
        model,
        generateImages: false,
        currentState: parsed.data.currentState as never,
      });
      interpResult.interpretation.updateFlags.updateScene = true;
      interpResult.interpretation.updateFlags.updateOutfit = false;
      interpResult.interpretation.updateFlags.updateObjects = false;
      interpResult.interpretation.updateFlags.updateAccessories = false;
      interpResult.interpretation.updateFlags.updateMotion = false;

      let sc = interpResult.interpretation.sceneSpec;
      if (!sc) {
        sc = {
          name: parsed.data.prompt.slice(0, 48),
          description: parsed.data.prompt,
          mood: "day",
          proceduralKind: "custom",
          foregroundOverlayKind: "none",
          palette: {
            skyTop: "#0EA5B7",
            skyBottom: "#CCFBF1",
            midground: "#0F766E",
            ground: "#FDE68A",
            accent: "#F59E0B",
          },
          generateVisualAsset: false,
        };
        interpResult.interpretation.sceneSpec = sc;
      }
      const planned = await active.planAssetManifest({
        taskId: `${parsed.data.taskId}_bg_0`,
        category: "environment",
        name: sc.name,
        imagePrompt: `${parsed.data.prompt} — ${sc.description}`,
        model,
        description: sc.description,
        socket: "ground_front",
        physicsMode: "ground",
        primaryColor: sc.palette?.skyTop,
        secondaryColor: sc.palette?.ground,
      });

      return {
        ...interpResult,
        plannedManifests: [
          {
            category: "environment" as const,
            name: sc.name,
            socket: "ground_front",
            physicsMode: "ground",
            manifest: planned.manifest,
            manifestSource: planned.manifestSource,
            manifestDiagnostic: planned.manifestDiagnostic,
            usageSummary: planned.usageSummary,
          },
        ],
        usageSummary: combineUsageSummaries(interpResult.usageSummary, [planned.usageSummary]),
      };
    }, buildGatewayTransport(auth, "completions", "background"));
    return NextResponse.json(attachMeta(exec));
  } catch (err) {
    return aiErrorResponse(err, "Background planning failed", parsed.data.taskId);
  }
}
