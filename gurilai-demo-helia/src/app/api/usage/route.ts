import { NextResponse } from "next/server";
import { costCalculator, usageTracker } from "@/lib/studio-server/aiRuntime";

export async function GET() {
  return NextResponse.json({
    tasks: usageTracker.getAllTaskSummaries(),
    pricing: costCalculator.getConfig(),
    customTokenRates: costCalculator.getCustomTokenRates(),
  });
}

export async function DELETE() {
  usageTracker.clear();
  return NextResponse.json({ ok: true });
}
