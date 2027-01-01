import { NextRequest, NextResponse } from "next/server";
import { costCalculator } from "@/lib/studio-server/aiRuntime";

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const mode = body.mode === "custom" ? "custom" : "model_default";
  if (mode === "model_default") {
    costCalculator.setCustomTokenRates(null);
  } else {
    const inputPer1M = Math.max(0, Number(body.inputPer1MTokensUsd) || 0);
    const outputPer1M = Math.max(0, Number(body.outputPer1MTokensUsd) || 0);
    costCalculator.setCustomTokenRates({
      inputPer1MTokensUsd: inputPer1M,
      outputPer1MTokensUsd: outputPer1M,
    });
  }
  return NextResponse.json({
    ok: true,
    mode,
    customTokenRates: costCalculator.getCustomTokenRates(),
  });
}
