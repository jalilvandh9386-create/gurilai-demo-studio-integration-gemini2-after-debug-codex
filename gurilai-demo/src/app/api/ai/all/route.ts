import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  aiErrorResponse,
  attachMeta,
  combineUsageSummaries,
  executeWithSelectedModel,
  InterpretBodySchema,
} from "@/lib/studio-server/aiRuntime";
import { authorizeStudioAiRequest, buildGatewayTransport } from "@/lib/studio-server/gatewayRelay";

const AllBodySchema = InterpretBodySchema.extend({
  domains: z
    .object({
      clothing: z.boolean().default(true),
      objects: z.boolean().default(true),
      accessories: z.boolean().default(true),
      background: z.boolean().default(false),
      motion: z.boolean().default(true),
    })
    .optional(),
});

export async function POST(req: NextRequest) {
  const auth = await authorizeStudioAiRequest(req, "admin", "ai-all");
  if (auth instanceof NextResponse) return auth;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }
  const parsed = AllBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid all-in-one payload", details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) },
      { status: 400 },
    );
  }
  const domains = parsed.data.domains ?? {
    clothing: true,
    objects: true,
    accessories: true,
    background: false,
    motion: true,
  };

  try {
    const exec = await executeWithSelectedModel(parsed.data.model, "all", async (active, model) => {
      const interpResult = await active.interpretPrompt({
        taskId: parsed.data.taskId,
        prompt: parsed.data.prompt,
        model,
        generateImages: parsed.data.generateImages,
        currentState: parsed.data.currentState as never,
      });

      const flags = interpResult.interpretation.updateFlags;
      if (!domains.clothing) flags.updateOutfit = false;
      if (!domains.objects) flags.updateObjects = false;
      if (!domains.accessories) flags.updateAccessories = false;
      if (!domains.background) flags.updateScene = false;
      if (!domains.motion) flags.updateMotion = false;

      const plannedManifests: Array<Record<string, unknown>> = [];
      const extraSummaries: Array<Record<string, unknown>> = [];

      if (flags.updateOutfit && interpResult.interpretation.outfitSpec) {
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
        extraSummaries.push(planned.usageSummary as never);
        plannedManifests.push({
          category: "outfit",
          name: spec.name,
          socket: "chest_center",
          physicsMode: "attached",
          manifest: planned.manifest,
          manifestSource: planned.manifestSource,
          manifestDiagnostic: planned.manifestDiagnostic,
          usageSummary: planned.usageSummary,
        });
      }

      if (flags.updateObjects && Array.isArray(interpResult.interpretation.objectsToAdd)) {
        for (let i = 0; i < interpResult.interpretation.objectsToAdd.length; i++) {
          const obj = interpResult.interpretation.objectsToAdd[i];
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
          extraSummaries.push(planned.usageSummary as never);
          plannedManifests.push({
            category: "object",
            name: obj.name,
            socket: obj.socket,
            physicsMode: obj.physicsMode,
            manifest: planned.manifest,
            manifestSource: planned.manifestSource,
            manifestDiagnostic: planned.manifestDiagnostic,
            usageSummary: planned.usageSummary,
          });
        }
      }

      if (flags.updateAccessories && Array.isArray(interpResult.interpretation.accessoriesToAdd)) {
        for (let i = 0; i < interpResult.interpretation.accessoriesToAdd.length; i++) {
          const acc = interpResult.interpretation.accessoriesToAdd[i];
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
          extraSummaries.push(planned.usageSummary as never);
          plannedManifests.push({
            category: "accessory",
            name: acc.name,
            socket: acc.socket,
            physicsMode: "attached",
            manifest: planned.manifest,
            manifestSource: planned.manifestSource,
            manifestDiagnostic: planned.manifestDiagnostic,
            usageSummary: planned.usageSummary,
          });
        }
      }

      if (flags.updateScene && interpResult.interpretation.sceneSpec) {
        const sc = interpResult.interpretation.sceneSpec;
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
        extraSummaries.push(planned.usageSummary as never);
        plannedManifests.push({
          category: "environment",
          name: sc.name,
          socket: "ground_front",
          physicsMode: "ground",
          manifest: planned.manifest,
          manifestSource: planned.manifestSource,
          manifestDiagnostic: planned.manifestDiagnostic,
          usageSummary: planned.usageSummary,
        });
      }

      return {
        ...interpResult,
        plannedManifests,
        usageSummary: combineUsageSummaries(interpResult.usageSummary, extraSummaries as never),
      };
    }, buildGatewayTransport(auth, "completions", "all"));
    return NextResponse.json(attachMeta(exec));
  } catch (err) {
    return aiErrorResponse(err, "All-in-one planning failed", parsed.data.taskId);
  }
}
