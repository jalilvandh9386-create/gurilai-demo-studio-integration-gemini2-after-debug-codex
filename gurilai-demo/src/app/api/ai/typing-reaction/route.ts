import { openaiFetch } from "@/lib/studio-server/openaiFetch";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { inferProceduralKind } from "@gurilai/character-assets";
import {
  authorizeStudioAiRequest,
  callBackendGatewayCompletion,
} from "@/lib/studio-server/gatewayRelay";
import type {
  AttachmentSocketId,
  FacialExpressionName,
  MotionActionVerb,
} from "@gurilai/shared-types";

const ALLOWED_EMOTIONS: FacialExpressionName[] = [
  "neutral",
  "happy",
  "laughing",
  "sad",
  "crying",
  "angry",
  "surprised",
  "confused",
  "focused",
  "thinking",
  "excited",
  "playful",
];

const ALLOWED_ACTIONS: MotionActionVerb[] = [
  "idle",
  "nod",
  "shake_head",
  "think_pose",
  "wave",
  "cheer",
  "dance",
  "jump",
  "backflip",
  "sit",
  "walk_in_place",
  "blow_kiss",
  "stick_tongue",
  "steer",
  "fly",
  "flap_wings",
  "swim",
  "juggle_ball",
  "kick",
  "shoot",
  "throw",
  "pick_up",
  "hold",
  "type_laptop",
  "repair",
  "whistle",
  "eat",
  "clap",
  "raise_arms",
  "hand_gesture",
  "set_expression",
];

const ALLOWED_SOCKETS = [
  "right_hand_grip",
  "left_hand_grip",
  "ground_front",
  "head_top",
  "back_wings",
] as const;

// Exact list of proceduralKind drawers implemented in PixelArtBuilder.ts
const BUILT_IN_PIXEL_KINDS = new Set<string>([
  "banana",
  "football",
  "laptop",
  "basketball",
  "sunglasses",
  "microphone",
  "pilot_headset",
  "headphones",
  "stethoscope",
  "trophy",
  "book",
  "halo",
  "wings",
  "angel_wings",
  "bird_wings",
  "dragon_wings",
  "mechanical_wings",
  "volleyball",
  "car",
  "baseball_cap",
  "sports_cap",
  "cap",
  "cowboy_hat",
  "crown",
  "beanie",
  "helmet",
  "guitar",
  "coffee",
  "pizza",
  "chair",
  "waist_scarf",
  "necklace",
  "bracelet",
  "tambourine",
  "sword",
  "flower",
  "wine_glass",
  "glass_cup",
  "bottle",
  "bicycle",
  "motorcycle",
  "truck",
  "train",
  "phone",
  "camera",
  "ambulance",
  "airplane",
  "helicopter",
  "boat",
  "rocket",
  "desk",
  "table",
  "monitor",
  "sofa",
  "throne",
  "piano",
  "umbrella",
]);

const GROUND_KINDS = new Set<string>([
  "car",
  "truck",
  "ambulance",
  "train",
  "bicycle",
  "motorcycle",
  "airplane",
  "helicopter",
  "boat",
  "rocket",
  "chair",
  "sofa",
  "throne",
  "desk",
  "table",
  "piano",
]);

const HEAD_KINDS = new Set<string>([
  "crown",
  "baseball_cap",
  "sports_cap",
  "cap",
  "cowboy_hat",
  "beanie",
  "helmet",
  "halo",
]);

const WING_KINDS = new Set<string>([
  "wings",
  "angel_wings",
  "bird_wings",
  "dragon_wings",
  "mechanical_wings",
]);

const RequestSchema = z.object({
  text: z.string().trim().min(2).max(500),
});

const ResponseSchema = z.object({
  emotion: z.enum(ALLOWED_EMOTIONS as [FacialExpressionName, ...FacialExpressionName[]]),
  action: z.enum(ALLOWED_ACTIONS as [MotionActionVerb, ...MotionActionVerb[]]),
  intensity: z.number().min(0).max(1),
  contextObject: z.string().trim().max(80).optional(),
  objectDescription: z.string().trim().max(200).optional(),
  objectSocket: z.enum(ALLOWED_SOCKETS).optional(),
  objectPhysics: z.enum(["attached", "ground"]).optional(),
  primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{3,8}$/).optional(),
  secondaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{3,8}$/).optional(),
  statusLabel: z.string().trim().max(80).optional(),
});

const SYSTEM_PROMPT = `You are a real-time typing reaction & dynamic prop interpreter for a pixel-art gorilla character.
Given a partial sentence a user is currently typing (Persian, English, or any language), classify the immediate emotion, physical animation, and ANY relevant prop/vehicle/food/object the gorilla should conjure and act out BEFORE the user sends the message.

Respond ONLY with JSON matching this schema:
{
  "emotion": one of ${ALLOWED_EMOTIONS.join(" | ")},
  "action": one of ${ALLOWED_ACTIONS.join(" | ")},
  "intensity": number between 0 and 1,
  "contextObject": short English noun for the prop/vehicle/food/item (or "none" if none), e.g. "pizza", "airplane", "hamburger", "birthday cake", "car", "guitar", "rocket", "umbrella", "coffee", "banana", "laptop", "book", "football", "bicycle", "boat", "ice cream", "camera", "phone", "flower", "sword", "crown", "sunglasses", "piano", "train", "helicopter", "motorcycle", "trophy",
  "objectDescription": optional short English visual description of the object in cute cel-shaded pixel art style,
  "objectSocket": optional one of "right_hand_grip" | "left_hand_grip" | "ground_front" | "head_top" | "back_wings",
  "objectPhysics": optional "attached" | "ground",
  "primaryColor": optional hex color like "#EF4444" or "#FACC15",
  "secondaryColor": optional hex accent color,
  "statusLabel": concise Persian live status phrase with 1 fitting emoji (e.g. "هوس پیتزا! 🍕", "در حال پرواز با هواپیما ✈️", "در حال رانندگی 🚗")
}

Rules (always understand Persian & colloquial Persian):
- Pizza / پیتزا -> emotion="excited", action="eat", contextObject="pizza", objectSocket="right_hand_grip", objectPhysics="attached", statusLabel="هوس پیتزا! 🍕"
- Banana / موز / hungry / گرسنه -> emotion="happy", action="eat", contextObject="banana", statusLabel="وقت موز! 🍌"
- Burger / همبرگر / برگر / cake / کیک / ice cream / بستنی / sushi / سوشی / food / غذا / eat / خوردن -> emotion="excited", action="eat", contextObject=<English food noun>, objectSocket="right_hand_grip", objectPhysics="attached", primaryColor/secondaryColor fitting the food, statusLabel fitting Persian phrase
- Coffee / قهوه / tea / چای -> emotion="happy", action="hold", contextObject="coffee", statusLabel="یه قهوه داغ ☕"
- Airplane / هواپیما / پرواز / فرودگاه / flight -> emotion="excited", action="fly", contextObject="airplane", objectSocket="ground_front", objectPhysics="ground", primaryColor="#2563EB", secondaryColor="#FACC15", statusLabel="در حال پرواز با هواپیما ✈️"
- Helicopter / هلیکوپتر / بالگرد -> emotion="excited", action="fly", contextObject="helicopter", objectSocket="ground_front", objectPhysics="ground", statusLabel="پرواز با هلیکوپتر 🚁"
- Rocket / موشک / فضا / spaceship -> emotion="excited", action="fly", contextObject="rocket", objectSocket="ground_front", objectPhysics="ground", statusLabel="سفر به فضا! 🚀"
- Boat / ship / کشتی / قایق / دریا -> emotion="happy", action="wave", contextObject="boat", objectSocket="ground_front", objectPhysics="ground", statusLabel="روی آب با قایق ⛵"
- Car / ماشین / رانندگی / ترافیک / driving -> emotion="focused", action="steer", contextObject="car", objectSocket="ground_front", objectPhysics="ground", primaryColor="#0EA5B7", statusLabel="در حال رانندگی 🚗"
- Truck / کامیون / اتوبوس / ambulance / آمبولانس / train / قطار -> emotion="focused", action="steer", contextObject=<kind>, objectSocket="ground_front", objectPhysics="ground"
- Bicycle / دوچرخه / motorcycle / موتور -> emotion="happy", action="steer", contextObject=<kind>, objectSocket="ground_front", objectPhysics="ground"
- Wings / فرشته / بال -> emotion="excited", action="flap_wings", contextObject="angel_wings", objectSocket="back_wings", objectPhysics="attached"
- Rain / بارون / چتر / umbrella -> emotion="focused", action="hold", contextObject="umbrella", objectSocket="right_hand_grip", objectPhysics="attached", statusLabel="زیر بارون با چتر ☂️"
- Coding / لپ‌تاپ / لپتاپ / برنامه‌نویسی / کامپیوتر -> emotion="thinking", action="type_laptop", contextObject="laptop", statusLabel="در حال کدنویسی 💻"
- Reading / کتاب / درس / مطالعه -> emotion="focused", action="think_pose", contextObject="book", statusLabel="در حال مطالعه 📚"
- Guitar / گیتار / موزیک / آهنگ / music -> emotion="excited", action="dance", contextObject="guitar", statusLabel="موزیک و گیتار! 🎸"
- Piano / پیانو -> emotion="happy", action="dance", contextObject="piano", objectSocket="ground_front", objectPhysics="ground"
- Football / فوتبال / soccer -> emotion="excited", action="juggle_ball", contextObject="football", statusLabel="فوتبال! ⚽"
- Basketball / بسکتبال / volleyball / والیبال -> emotion="excited", action="juggle_ball", contextObject=<sport>
- Phone / گوشی / موبایل / زنگ -> emotion="happy", action="hold", contextObject="phone", statusLabel="گوشی به دست 📱"
- Camera / دوربین / عکس / سلفی -> emotion="playful", action="hold", contextObject="camera", statusLabel="لبخند برای عکس! 📸"
- Flower / گل / رز / عاشق / دوستت دارم / بوس -> emotion="happy", action="blow_kiss", contextObject="flower", statusLabel="عشق و گل 🌹"
- Crown / پادشاه / ملکه -> emotion="excited", action="cheer", contextObject="crown", objectSocket="head_top", objectPhysics="attached"
- Swim / شنا -> emotion="happy", action="swim", contextObject="none", statusLabel="در حال شنا 🏊"
- Sad / غمگین / گریه / ناراحت -> emotion="crying", action="set_expression", intensity=0.8, contextObject="none", statusLabel="درک احساس غم... 😢"
- Happy / خوشحال / عالی / تبریک / جشن -> emotion="excited", action="cheer", intensity=0.85, contextObject="none", statusLabel="هیجان و شادی! 🎉"
- Funny / خنده / جوک -> emotion="laughing", action="cheer", contextObject="none", statusLabel="خنده و شوخی 😄"
- Greeting / سلام / درود / هی -> emotion="happy", action="wave", contextObject="none", statusLabel="سلام دوست عزیز! 👋"
- Angry / عصبانی / حرص -> emotion="angry", action="hand_gesture", contextObject="none", statusLabel="اخم و واکنش 😠"
- Surprised / وای / عجب / شوکه -> emotion="surprised", action="jump", contextObject="none", statusLabel="سوپرایز! 😲"
- Confused / گیج / نمی‌دونم -> emotion="confused", action="shake_head", contextObject="none", statusLabel="در حال فکر کردن... 🤔"
- Neutral / unclear -> emotion="focused", action="nod", intensity=0.3, contextObject="none"`;

function resolveDynamicObjectMeta(validated: z.infer<typeof ResponseSchema>) {
  const rawObject = (validated.contextObject ?? "").trim();
  if (!rawObject || rawObject.toLowerCase() === "none") {
    return {
      contextObject: "none",
      proceduralKind: undefined,
      objectSocket: undefined,
      objectPhysics: undefined,
      needsSynthesis: false,
    };
  }

  const inferredKind = inferProceduralKind(rawObject);
  const normalizedRaw = rawObject.toLowerCase().replace(/\s+/g, "_");
  const proceduralKind = BUILT_IN_PIXEL_KINDS.has(inferredKind)
    ? inferredKind
    : BUILT_IN_PIXEL_KINDS.has(normalizedRaw)
      ? normalizedRaw
      : inferredKind !== "generic_prop"
        ? inferredKind
        : normalizedRaw;

  const isBuiltIn = BUILT_IN_PIXEL_KINDS.has(proceduralKind);
  const isGround = GROUND_KINDS.has(proceduralKind) || validated.objectSocket === "ground_front";
  const isWing = WING_KINDS.has(proceduralKind) || validated.objectSocket === "back_wings";
  const isHead = HEAD_KINDS.has(proceduralKind) || validated.objectSocket === "head_top";

  let objectSocket: AttachmentSocketId = validated.objectSocket ?? "right_hand_grip";
  let objectPhysics: "attached" | "ground" = validated.objectPhysics ?? "attached";

  if (isGround) {
    objectSocket = "ground_front";
    objectPhysics = "ground";
  } else if (isWing) {
    objectSocket = "back_wings";
    objectPhysics = "attached";
  } else if (isHead) {
    objectSocket = "head_top";
    objectPhysics = "attached";
  }

  return {
    contextObject: rawObject,
    proceduralKind,
    objectSocket,
    objectPhysics,
    needsSynthesis: !isBuiltIn,
  };
}

export async function POST(req: NextRequest) {
  const auth = await authorizeStudioAiRequest(req, "user_or_admin", "ai-typing-reaction");
  if (auth instanceof NextResponse) return auth;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = RequestSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "Text must be 2–500 characters." }, { status: 400 });
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (auth.transport !== "backend" && !geminiKey && !openaiKey) {
    return NextResponse.json(
      { error: "No AI provider configured for live typing reactions (GEMINI_API_KEY or OPENAI_API_KEY)." },
      { status: 503 },
    );
  }

  try {
    let rawJson = "";
    let providerUsed = "";

    if (auth.transport === "backend") {
      const gw = await callBackendGatewayCompletion(auth, "reaction", {
        endpointLabel: "typing-reaction",
        temperature: 0.15,
        maxOutputTokens: 220,
        jsonMode: true,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `Partial user input: "${parsed.data.text}"` },
        ],
      });
      providerUsed = gw.provider;
      rawJson = gw.text.trim();
    } else if (geminiKey && geminiKey !== "MY_GEMINI_API_KEY") {
      providerUsed = "gemini";
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });
      const interaction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        system_instruction: SYSTEM_PROMPT,
        input: `Partial user input: "${parsed.data.text}"`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              emotion: { type: "string", enum: ALLOWED_EMOTIONS },
              action: { type: "string", enum: ALLOWED_ACTIONS },
              intensity: { type: "number" },
              contextObject: { type: "string" },
              objectDescription: { type: "string" },
              objectSocket: { type: "string", enum: [...ALLOWED_SOCKETS] },
              objectPhysics: { type: "string", enum: ["attached", "ground"] },
              primaryColor: { type: "string" },
              secondaryColor: { type: "string" },
              statusLabel: { type: "string" },
            },
            required: ["emotion", "action", "intensity"],
          },
        },
      });
      rawJson = interaction.output_text?.trim() || "";
    } else if (openaiKey) {
      providerUsed = "openai";
      const client = new OpenAI({ fetch: openaiFetch, apiKey: openaiKey });
      const completion = await client.chat.completions.create({
        model: "gpt-4o-mini",
        temperature: 0.15,
        max_tokens: 220,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `Partial user input: "${parsed.data.text}"` },
        ],
      });
      rawJson = completion.choices[0]?.message?.content?.trim() || "";
    }

    const decoded = JSON.parse(rawJson);
    const validated = ResponseSchema.safeParse(decoded);
    if (!validated.success) {
      return NextResponse.json(
        { error: "Typing reaction model returned an unsupported action schema." },
        { status: 502 },
      );
    }

    const meta = resolveDynamicObjectMeta(validated.data);

    return NextResponse.json({
      ok: true,
      provider: providerUsed,
      reaction: {
        emotion: validated.data.emotion,
        action: validated.data.action,
        intensity: validated.data.intensity,
        contextObject: meta.contextObject,
        proceduralKind: meta.proceduralKind,
        objectDescription: validated.data.objectDescription,
        objectSocket: meta.objectSocket,
        objectPhysics: meta.objectPhysics,
        primaryColor: validated.data.primaryColor,
        secondaryColor: validated.data.secondaryColor,
        statusLabel: validated.data.statusLabel,
        needsSynthesis: meta.needsSynthesis,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Typing reaction failed." },
      { status: 502 },
    );
  }
}
