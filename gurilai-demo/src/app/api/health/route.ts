import { NextResponse } from "next/server";
import {
  costCalculator,
  geminiProvider,
  getDefaultConfiguredProvider,
  openAIProvider,
} from "@/lib/studio-server/aiRuntime";

export async function GET() {
  const active = getDefaultConfiguredProvider();
  const models = active
    ? active.getConfiguredModels()
    : geminiProvider.getConfiguredModels();
  return NextResponse.json({
    ok: true,
    provider: active ? active.providerName : "none",
    openaiConfigured: openAIProvider.isConfigured(),
    geminiConfigured: geminiProvider.isConfigured(),
    aiConfigured: Boolean(active),
    textModel: active ? models.textModel : "gemini-3.5-flash-lite",
    imageModel: models.imageModel,
    pricingConfig: costCalculator.getConfig(),
    customTokenRates: costCalculator.getCustomTokenRates(),
  });
}
