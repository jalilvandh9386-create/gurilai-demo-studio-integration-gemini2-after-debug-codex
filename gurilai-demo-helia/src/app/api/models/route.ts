import { NextResponse } from "next/server";
import { openAIProvider } from "@/lib/studio-server/aiRuntime";

export async function GET() {
  const rawOpenAI = await openAIProvider.listAvailableModels();
  const filteredOpenAI = rawOpenAI
    .filter(
      (id) =>
        /^(gpt-(4o|4\.1|5|6)|o[1-9])/i.test(id) &&
        !/(audio|realtime|transcribe|tts|image|search|diarize|instruct|codex|deep-research|chat-latest|0125|0613|1106|nano|mini-2024)/i.test(
          id,
        ) &&
        !/^gpt-5-mini$/i.test(id),
    )
    .sort();
  return NextResponse.json({
    ok: true,
    openaiModels: filteredOpenAI,
    geminiModels: ["gemini-3.5-flash-lite", "gemini-helium", "gemini-4-neon", "gemini-4-hydrogen"],
  });
}
