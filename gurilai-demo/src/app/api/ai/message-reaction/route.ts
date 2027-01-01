import { openaiFetch } from "@/lib/studio-server/openaiFetch";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { inferProceduralKind } from "@gurilai/character-assets";
import {
  ATTACHMENT_SOCKETS,
  FACIAL_EXPRESSION_NAMES,
  MOTION_ACTION_VERBS,
  type ArticulatedAssetSpec,
  type AttachmentSocketId,
  type VFXManifest,
} from "@gurilai/shared-types";
import {
  executeWithSelectedModel,
  getDefaultConfiguredProvider,
} from "@/lib/studio-server/aiRuntime";
import {
  authorizeStudioAiRequest,
  buildGatewayTransport,
  callBackendGatewayCompletion,
} from "@/lib/studio-server/gatewayRelay";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ALLOWED_EFFECTS = [
  "muzzle_flash",
  "magic_burst",
  "throw_arc",
  "flame_thrust",
  "music_notes",
  "heart",
  "sparkle",
  "confetti",
  "smoke",
  "explosion",
  "rain",
  "snow",
] as const;

const RequestSchema = z.object({
  message: z.string().trim().min(1).max(3000),
  roleName: z.string().trim().max(120).optional(),
  roleProfession: z.string().trim().max(120).optional(),
  previousContext: z
    .object({
      topicSummary: z.string().trim().max(160),
      outfitName: z.string().trim().max(120).nullable().optional(),
      outfitStyleTag: z.string().trim().max(80).nullable().optional(),
      accessories: z.array(z.string().trim().max(80)).max(8).optional(),
      objects: z.array(z.string().trim().max(80)).max(8).optional(),
    })
    .nullable()
    .optional(),
});

const OutfitSpecSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(240),
  styleTag: z.string().trim().min(1).max(60),
  primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{3,8}$/),
  secondaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{3,8}$/),
  accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{3,8}$/).optional(),
  topStyle: z.enum(["full", "crop", "sleeveless", "tank"]).optional(),
  bottomStyle: z.enum(["pants", "shorts", "skirt", "dress", "none"]).optional(),
  footwearColor: z.string().trim().regex(/^#[0-9a-fA-F]{3,8}$/).optional(),
});

const AccessoryItemSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(220),
  socket: z.enum(ATTACHMENT_SOCKETS),
  primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{3,8}$/).optional(),
});

const ObjectItemSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(220),
  socket: z.enum(ATTACHMENT_SOCKETS),
  physicsMode: z.enum(["attached", "ground"]).default("attached"),
  primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{3,8}$/).optional(),
  secondaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{3,8}$/).optional(),
});

const DirectorResponseSchema = z.object({
  topicRelation: z
    .enum(["same_topic", "new_topic", "neutral_reset"])
    .catch("new_topic"),
  topicSummary: z.string().trim().max(120).catch("general_chat"),
  clearPreviousSentAssets: z.boolean().catch(false),
  hasVisualReaction: z.boolean().catch(true),
  emotion: z.enum(FACIAL_EXPRESSION_NAMES).catch("focused"),
  action: z.enum(MOTION_ACTION_VERBS).catch("hand_gesture"),
  intensity: z.number().min(0.1).max(1).catch(0.9),
  effect: z.enum(ALLOWED_EFFECTS).optional(),
  loopAction: z.boolean().optional(),
  durationMs: z.number().int().min(1200).max(6000).optional(),
  statusLabel: z.string().trim().max(80).optional(),
  outfitSpec: OutfitSpecSchema.optional(),
  accessoriesToAdd: z.array(AccessoryItemSchema).max(3).catch([]),
  objectsToAdd: z.array(ObjectItemSchema).max(3).catch([]),
  vfxPrompt: z.string().trim().max(200).optional(),
});

const SYSTEM_PROMPT = `You are the live Sent-Message Director for Gurilai, a 2D pixel-art gorilla character.
You receive the user's COMPLETE sent message (in Persian, Finglish, or English) plus "previousContext" (any active outfit/accessories/props from the previous sent message).

Your job: decide the gorilla's immediate persistent costume/outfit, accessories, held/ground props, physical action, facial emotion, and VFX for THIS sent message!

CRITICAL RULES:
1. PERSISTENCE & TOPIC CONTINUITY:
   - Check "previousContext":
     * "same_topic": The new message clearly continues the SAME scenario, mission, roleplay, or theme as previousContext (e.g., previous was police capturing a criminal, new message asks "حالا دستبندش بزنم؟" or "چطور تعقیبش کنم؟" or continues talking about that crime/police mission). Set clearPreviousSentAssets=false and DO NOT re-replace outfitSpec unless changing clothes; only add any newly mentioned prop/accessory (like handcuffs) + pick a fitting action/emotion/effect!
     * "new_topic": The message introduces ANY specific role, profession, character, outfit, prop, vehicle, action scene, celebration, or vivid story event (e.g. "من یک پلیسم که یک خلافکارو کشتم", "دکترم تو اتاق عمل", "آشپزم دارم پیتزا میپزم", "دزد دریایی‌ام", "بیا بریم فضا", "امروز عروسیمه", "با موتور میرم بیرون"). Set clearPreviousSentAssets=true, provide a fitting outfitSpec + accessoriesToAdd + objectsToAdd + action + emotion + effect + vfxPrompt!
     * "neutral_reset": If previousContext is active, AND the new message switches cleanly to an unrelated ordinary topic (e.g. "راستی فردا هوا چطوره؟" or "یه رژیم غذایی بگو" after police roleplay), set clearPreviousSentAssets=true and omit outfitSpec/accessories/objects so the temporary costume is removed back to the assistant's default look.
     * If previousContext is null/empty AND the message is a plain casual greeting/question with no role, prop, costume, or strong scene (e.g. "سلام", "ساعت چنده؟", "ویتامین د چیه؟"), set topicRelation="same_topic", clearPreviousSentAssets=false, hasVisualReaction=false!
2. FULL SCENE COSTUMES, PROPS, ACTIONS & VFX:
   - Police / پلیس / کارآگاه / خلافکار / اسلحه / تفنگ / دستبند:
     * outfitSpec: { name: "Police Uniform", description: "Navy blue police officer uniform with gold chest badge, belt and tactical pockets", styleTag: "police", primaryColor: "#1E3A8A", secondaryColor: "#0F172A", accentColor: "#FACC15", topStyle: "full", bottomStyle: "pants", footwearColor: "#111827" }
     * accessoriesToAdd: [{ name: "police cap", description: "Navy peaked police cap with gold star badge", socket: "head_top", primaryColor: "#1E3A8A" }]
     * objectsToAdd: [{ name: "police pistol", description: "Dark tactical police handgun pistol held upright in hand", socket: "right_hand_grip", physicsMode: "attached", primaryColor: "#334155", secondaryColor: "#0F172A" }]
     * action="shoot" (if shooting/killed/combat mentioned) or "hold" / "hand_gesture", emotion="focused" or "angry", effect="muzzle_flash" (if shooting/action) or "sparkle", vfxPrompt="Red and blue police siren light flashes and crisp golden sparks"
   - Doctor / دکتر / بیمارستان / جراحی / آمپول / سرم -> styleTag="doctor_coat" (#FFFFFF + #0EA5B7), stethoscope (neck/chest) or syringe (right_hand_grip), matching action/VFX!
   - Chef / آشپز / پخت / غذا -> styleTag="chef" (#FFFFFF + #EF4444), chef hat (head_top), pan/pizza (right_hand_grip), flame/sparkle VFX!
   - Astronaut / فضا / فضانورد / ماه / مریخ -> styleTag="astronaut" (#F8FAFC + #38BDF8), astronaut helmet (head_top), rocket/laser, action="fly", effect="sparkle"!
   - Pirate / دزد دریایی / گنج / کشتی -> styleTag="pirate" (#7C2D12 + #FACC15), pirate hat (head_top), sword (right_hand_grip), sparkle/confetti!
   - Superhero / قهرمان / سوپرمن / نجات -> styleTag="superhero" (#DC2626 + #FACC15), cape/mask, action="cheer"/"jump", sparkle/explosion!
   - Firefighter / آتش‌نشان / حریق -> styleTag="jacket" (#DC2626 + #FACC15), helmet (head_top), hose/extinguisher, smoke/flame_thrust!
   - Wedding / عروسی / داماد -> styleTag="wedding_gown" or "formal", bouquet/ring, confetti/heart!
   - Sports / فوتبال / قهرمانی -> styleTag="football", trophy/football, confetti!
   - Mechanic / مکانیک / تعمیر -> styleTag="mechanic", wrench (right_hand_grip), action="repair", effect="sparkle"!
3. REQUIRED STRICT JSON OUTPUT FORMAT (return ONLY this JSON structure, omit optional keys instead of null):
{
  "topicRelation": "same_topic" | "new_topic" | "neutral_reset",
  "topicSummary": "short English topic label e.g. police_crime_mission",
  "clearPreviousSentAssets": true | false,
  "hasVisualReaction": true | false,
  "emotion": "<one from allowed emotions>",
  "action": "<one from allowed actions>",
  "intensity": 0.9,
  "effect": "<optional: one from allowed effects>",
  "loopAction": false,
  "durationMs": 3400,
  "statusLabel": "<short Persian status badge with emoji, e.g. ماموریت پلیسی! 🚓🔫>",
  "outfitSpec": {
    "name": "Police Uniform",
    "description": "Navy blue police officer uniform with gold chest badge",
    "styleTag": "police",
    "primaryColor": "#1E3A8A",
    "secondaryColor": "#0F172A",
    "accentColor": "#FACC15",
    "topStyle": "full",
    "bottomStyle": "pants",
    "footwearColor": "#111827"
  },
  "accessoriesToAdd": [
    { "name": "police cap", "description": "Navy peaked police cap with gold badge", "socket": "head_top", "primaryColor": "#1E3A8A" }
  ],
  "objectsToAdd": [
    { "name": "police pistol", "description": "Dark tactical police handgun pistol", "socket": "right_hand_grip", "physicsMode": "attached", "primaryColor": "#334155", "secondaryColor": "#0F172A" }
  ],
  "vfxPrompt": "Red and blue police siren light flashes and golden sparks"
}

4. ALLOWED VALUES:
   - emotion: ${FACIAL_EXPRESSION_NAMES.join(", ")}
   - action: ${MOTION_ACTION_VERBS.join(", ")}
   - effect: ${ALLOWED_EFFECTS.join(", ")}
   - sockets: ${ATTACHMENT_SOCKETS.join(", ")}
   - styleTag keywords supported by rig: police, doctor_coat, chef, astronaut, knight, wizard, superhero, pirate, wedding_gown, football, pilot, suit, hoodie, winter_coat, jacket, casual.`;

export async function POST(req: NextRequest) {
  const auth = await authorizeStudioAiRequest(req, "user_or_admin", "ai-message-reaction");
  if (auth instanceof NextResponse) return auth;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = RequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid message-reaction payload." },
      { status: 400 },
    );
  }

  if (auth.transport !== "backend" && !getDefaultConfiguredProvider()) {
    return NextResponse.json(
      { error: "No AI provider configured for live sent-message reaction." },
      { status: 503 },
    );
  }

  try {
    const taskId = `sent_msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const prevBlock = parsed.data.previousContext
      ? JSON.stringify(parsed.data.previousContext)
      : "null";

    const relayEndpoint = auth.role === "admin" ? "completions" : "reaction";
    const exec = await executeWithSelectedModel(
      undefined,
      "message-reaction",
      async (active, model) => {
        let rawJson = "";

        if (auth.transport === "backend") {
          const gw = await callBackendGatewayCompletion(auth, relayEndpoint, {
            endpointLabel: "message-reaction",
            temperature: 0.2,
            jsonMode: true,
            messages: [
              { role: "system", content: SYSTEM_PROMPT },
              {
                role: "user",
                content: `Assistant Baseline: name="${parsed.data.roleName ?? "Gurilai"}", profession="${parsed.data.roleProfession ?? "assistant"}"\nPrevious Sent-Message Context: ${prevBlock}\nComplete Sent User Message: "${parsed.data.message}"`,
              },
            ],
          });
          rawJson = gw.text.trim();
        } else if (active.providerName === "gemini") {
          const geminiKey = process.env.GEMINI_API_KEY?.trim() || "";
          const ai = new GoogleGenAI({
            apiKey: geminiKey,
            httpOptions: { headers: { "User-Agent": "aistudio-build" } },
          });
          const resp = await ai.models.generateContent({
            model,
            contents: `Assistant Baseline: name="${parsed.data.roleName ?? "Gurilai"}", profession="${parsed.data.roleProfession ?? "assistant"}"\nPrevious Sent-Message Context: ${prevBlock}\nComplete Sent User Message: "${parsed.data.message}"`,
            config: {
              systemInstruction: SYSTEM_PROMPT,
              responseMimeType: "application/json",
              temperature: 0.2,
            },
          });
          rawJson = (resp.text ?? "").trim();
        } else {
          const openaiKey = process.env.OPENAI_API_KEY?.trim() || "";
          const client = new OpenAI({ fetch: openaiFetch, apiKey: openaiKey });
          const completion = await client.chat.completions.create({
            model,
            temperature: 0.2,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: SYSTEM_PROMPT },
              {
                role: "user",
                content: `Assistant Baseline: name="${parsed.data.roleName ?? "Gurilai"}", profession="${parsed.data.roleProfession ?? "assistant"}"\nPrevious Sent-Message Context: ${prevBlock}\nComplete Sent User Message: "${parsed.data.message}"`,
              },
            ],
          });
          rawJson = (completion.choices[0]?.message?.content ?? "").trim();
        }

        const cleaned = rawJson
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/i, "")
          .trim();
        const stripNulls = (val: unknown): unknown => {
          if (Array.isArray(val)) return val.map(stripNulls);
          if (val && typeof val === "object") {
            const out: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(val)) {
              if (v !== null && v !== undefined) {
                out[k] = stripNulls(v);
              }
            }
            return out;
          }
          return val;
        };

        const decoded = stripNulls(JSON.parse(cleaned));
        const validated = DirectorResponseSchema.safeParse(decoded);
        if (!validated.success) {
          throw new Error(
            `Director schema validation failed: ${validated.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
          );
        }

        const plan = validated.data;

        const accessoriesResolved: Array<{
          name: string;
          description: string;
          socket: AttachmentSocketId;
          proceduralKind: string;
          primaryColor?: string;
          articulatedAsset?: ArticulatedAssetSpec;
        }> = plan.accessoriesToAdd.map((acc) => ({
          name: acc.name,
          description: acc.description,
          socket: acc.socket,
          proceduralKind: inferProceduralKind(acc.name),
          primaryColor: acc.primaryColor,
        }));

        const objectsResolved: Array<{
          name: string;
          description: string;
          socket: AttachmentSocketId;
          physicsMode: "attached" | "ground";
          proceduralKind: string;
          primaryColor?: string;
          secondaryColor?: string;
          articulatedAsset?: ArticulatedAssetSpec;
        }> = plan.objectsToAdd.map((obj) => ({
          name: obj.name,
          description: obj.description,
          socket: obj.socket,
          physicsMode: obj.physicsMode,
          proceduralKind: inferProceduralKind(obj.name),
          primaryColor: obj.primaryColor,
          secondaryColor: obj.secondaryColor,
        }));

        let vfxManifest: VFXManifest | undefined;

        const synthJobs: Array<Promise<void>> = [];

        if (plan.hasVisualReaction) {
          accessoriesResolved.forEach((acc, idx) => {
            synthJobs.push(
              active
                .generateAssetImage({
                  taskId: `${taskId}_acc_${idx}`,
                  category: "accessory",
                  name: acc.name,
                  imagePrompt: `${parsed.data.message} — ${acc.description}`,
                  model,
                  description: acc.description,
                  socket: acc.socket,
                  physicsMode: "attached",
                  primaryColor: acc.primaryColor,
                  preferDynamicSynthesis: true,
                })
                .then((res) => {
                  if (res?.articulatedAsset?.parts?.length) {
                    acc.articulatedAsset = res.articulatedAsset;
                  }
                })
                .catch(() => {
                  // Procedural drawer fallback still renders cleanly
                }),
            );
          });

          objectsResolved.forEach((obj, idx) => {
            synthJobs.push(
              active
                .generateAssetImage({
                  taskId: `${taskId}_obj_${idx}`,
                  category: "object",
                  name: obj.name,
                  imagePrompt: `${parsed.data.message} — ${obj.description}`,
                  model,
                  description: obj.description,
                  socket: obj.socket,
                  physicsMode: obj.physicsMode,
                  currentAction: plan.action,
                  primaryColor: obj.primaryColor,
                  secondaryColor: obj.secondaryColor,
                  preferDynamicSynthesis: true,
                })
                .then((res) => {
                  if (res?.articulatedAsset?.parts?.length) {
                    obj.articulatedAsset = res.articulatedAsset;
                  }
                })
                .catch(() => {
                  // Procedural drawer fallback still renders cleanly
                }),
            );
          });

          if (plan.vfxPrompt) {
            synthJobs.push(
              active
                .planVFXManifests(plan.vfxPrompt, model)
                .then((list) => {
                  if (Array.isArray(list) && list.length > 0) {
                    vfxManifest = list[0];
                  }
                })
                .catch(() => {
                  // Renderer step.effect still provides fallback visual FX
                }),
            );
          }

          if (synthJobs.length > 0) {
            await Promise.all(synthJobs);
          }
        }

        return {
          topicRelation: plan.topicRelation,
          topicSummary: plan.topicSummary,
          clearPreviousSentAssets: plan.clearPreviousSentAssets,
          hasVisualReaction: plan.hasVisualReaction,
          emotion: plan.emotion,
          action: plan.action,
          intensity: plan.intensity,
          effect: plan.effect,
          loopAction: plan.loopAction ?? false,
          durationMs: plan.durationMs ?? 3200,
          statusLabel: plan.statusLabel,
          outfitSpec: plan.outfitSpec,
          accessoriesToAdd: accessoriesResolved,
          objectsToAdd: objectsResolved,
          vfxManifest,
        };
      },
      buildGatewayTransport(auth, relayEndpoint, "message-reaction-synth"),
    );

    return NextResponse.json(
      {
        ok: true,
        provider: exec.executedProvider,
        model: exec.executedModel,
        reaction: exec.data,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Live sent-message reaction failed.",
      },
      { status: 502 },
    );
  }
}
