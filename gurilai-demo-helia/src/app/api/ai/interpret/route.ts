import { NextRequest, NextResponse } from "next/server";
import {
  aiErrorResponse,
  attachMeta,
  executeWithSelectedModel,
  InterpretBodySchema,
} from "@/lib/studio-server/aiRuntime";

export async function POST(req: NextRequest) {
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
    const exec = await executeWithSelectedModel(parsed.data.model, "interpretPrompt", (active, model) =>
      active.interpretPrompt({
        taskId: parsed.data.taskId,
        prompt: parsed.data.prompt,
        model,
        generateImages: parsed.data.generateImages,
        currentState: parsed.data.currentState as never,
      }),
    );
    return NextResponse.json(attachMeta(exec));
  } catch (err) {
    return aiErrorResponse(err, "AI interpretation failed", parsed.data.taskId);
  }
}
