import { GoogleGenAI } from '@google/genai';
import {
  AIInterpretationResultSchema,
  ATTACHMENT_SOCKETS,
  BONE_IDS,
  FACIAL_EXPRESSION_NAMES,
  HAND_POSE_NAMES,
  MOTION_ACTION_VERBS,
  type ArticulatedAssetSpec,
  type AssetSpatialManifest,
} from '../../shared-types/src/index';
import type {
  AIAssetGenerateRequest,
  AIAssetGenerateResponse,
  AIInterpretRequest,
  AIInterpretResponse,
  AIProvider,
  GeneratedAssetArtifact,
} from './index';
import {
  ASSET_MANIFEST_PROMPT,
  INTERPRETATION_JSON_SCHEMA,
  RIG_KINEMATICS_GUIDE,
  UsageTracker,
  applyAssetCustomizationPatch,
  buildCanonicalAssetCacheKey,
  buildManifestDrivenCustomFallback,
  compileManifestToArticulatedSpec,
  enforceRiggedAssetConsistency,
  hasExplicitCustomizationRequest,
  hydrateSpecSvgParts,
  inferArchetypeFromText,
  isArticulatedSpecDegenerate,
  normalizeAIPlanPayload,
  normalizeAssetSpatialManifest,
  sanitizeArticulatedAssetSpec,
  sanitizeVFXManifestListFromAI,
  type AssetCustomizationPatch,
} from './index';
import { PIXEL_RIG_SYNTHESIZER_PROMPT } from './OpenAIServerProvider';

const GEMINI_PLANNER_PROMPT = `You are the Gurilai Character Studio AI Motion, Facial Expression & Asset Planner.
Gurilai is a persistent 2D pixel-art gorilla character with a ${BONE_IDS.length}-bone skeleton (including 10 articulated finger bones, body_pivot for 360-degree acrobatic flips, waist, ankles, and toes) and controllable face.

CRITICAL RULES:
1. STRICT PROMPT FIDELITY:
   - ONLY change what the user's prompt actually asks for!
   - Do NOT set updateScene=true or invent a background unless the user explicitly asks for a place/environment/background.
   - Do NOT invent outfits, wings, or objects unless requested in the prompt.
   - If the user asks for facial expression changes, set updateExpression=true and choose the exact expression + facialOverrides.
   - If the user asks for any movement, acrobatics (backflip, frontflip, handstand, cartwheel, split), or custom choreography, set updateMotion=true and use either a built-in verb or action="custom_pose" with fluid multi-step "keyframes" (at: 0..1).
2. INCREMENTAL UPDATES:
   - Inspect "currentState" and preserve existing untouched parts.
3. MOTION VOCABULARY & ${BONE_IDS.length}-BONE RIG:
   - Allowed actions: ${MOTION_ACTION_VERBS.join(', ')}
   - Allowed hand poses: ${HAND_POSE_NAMES.join(', ')}
   - Allowed expressions: ${FACIAL_EXPRESSION_NAMES.join(', ')}
   - Allowed sockets: ${ATTACHMENT_SOCKETS.join(', ')}
   - ${BONE_IDS.length} Bone IDs: ${BONE_IDS.join(', ')}
   - STRICT SCHEMA RULE: EVERY value in "boneRotations" MUST be a single plain number in radians (NEVER an object like {x, y}). Use "body_pivot" up to ±6.283 for full 360 flips.
   - Vehicles & rideables (train / قطار, bicycle / دوچرخه, airplane / هواپیما, motorcycle / موتور, car / ماشین, truck / کامیون, ambulance / امبولانس, boat / کشتی, rocket / موشک) ALWAYS use socket="ground_front", physicsMode="ground", generateVisualAsset=true, with action="steer" (loop: true).
   - Workspace & furniture (desk / میز, chair / صندلی, sofa / مبل, throne / تخت, piano / پیانو, monitor / مانیتور, and laptop / لپتاپ on a desk) ALWAYS use socket="ground_front", physicsMode="ground", generateVisualAsset=true (use action="type_laptop" when sitting/typing at a desk!).
   - Multi-item & ordered scene composition: whenever the user requests 2+ objects or accessories together (e.g. "a desk with a laptop and a coffee mug on it", "chair, desk, monitor", "تاج و عینک و شال گردن"), ALWAYS emit EVERY distinct item as its own ordered entry in objectsToAdd / accessoriesToAdd (supporting furniture FIRST like chair/desk/table, then tabletop/held items in exact user-requested order). Any item placed ON a desk or table MUST use socket="ground_front" and physicsMode="ground" with explicit spatial position ("on top of the desk, left/center/right") in "description".
   - Small handheld tools & profession props:
     * Doctor props ("سرم", "آمپول", "سرنگ", "دکتر"): for serum/IV connected to hand ("سرم به دستش وصل"), put IV serum bag + drip tubing in objectsToAdd with socket="right_hand_grip" (or "left_hand_grip"), physicsMode="attached", generateVisualAsset=true. For syringe put syringe with socket="right_hand_grip". For open-buttoned doctor coat ("روپوش پزشکی با دکمه‌های باز") explicitly include "open front unbuttoned coat revealing inner shirt" in description and contrasting secondaryColor!
     * Bride rose bouquet ("دسته گل رز عروس", "دسته گل"): put bouquet in objectsToAdd with socket="right_hand_grip", physicsMode="attached", generateVisualAsset=true, primaryColor="#E11D48"; set wedding gown outfit (primaryColor="#FFFFFF", secondaryColor="#E2E8F0", styleTag="wedding_gown", topStyle="full", bottomStyle="skirt").
     * Mechanic wrench & repairing ("آچار", "اچار", "مکانیک", "تعمیر کن", "تعمیر", "درست کن", "با آچار ماشین رو تعمیر کن"): put wrench in objectsToAdd with socket="right_hand_grip", physicsMode="attached", generateVisualAsset=true; set mechanic overalls outfit (styleTag="mechanic_overalls"); set action="repair", durationMs=2400, loop=true, effect="sparkle" — Gurilai leans over the vehicle/engine with wrench in hand, cranking/tightening in realistic torque strokes with metal sparks!
     * Raising arms / Hands up ("دستها بالا", "دستا بالا", "دستاتو ببر بالا", "دست بالا", "hands up", "arms up", "hands in air"): use action="raise_arms", loop=true, durationMs=2000, expression="happy"!
     * Police gun ("تفنگ", "اسلحه", "کلت", "پلیس"): put police gun in objectsToAdd with socket="right_hand_grip", physicsMode="attached", generateVisualAsset=true; set police officer outfit.
     * Shooting ("با تفنگ شلیک کن", "شلیک کن", "تیراندازی", "shoot", "fire"): use action="shoot", repetitions=3, durationMs=2100, loop=false, effect="muzzle_flash" (and add gun/wand to objectsToAdd with socket="right_hand_grip" if needed).
     * Throwing ("توپ رو پرت کن", "پرتاب کن", "بنداز", "throw", "toss"): use action="throw", target="<object name>", durationMs=2200, loop=false, effect="throw_arc" (and add ball/fruit/object to objectsToAdd with socket="right_hand_grip" if needed).
     * Whistling ("سوت بزن", "سوت", "whistle"): use action="whistle", effect="music_notes", durationMs=2400, loop=true (can be placed in "parallel" if doing another action like steering simultaneously).
     * Blowing a kiss ("بوس بفرست", "بوس", "بوسه", "blow a kiss", "send kiss", "kiss"): use action="blow_kiss", effect="heart", durationMs=2200, loop=true, expression="happy", facialOverrides={ "smileIntensity": 0.85, "jawOpening": 0.25 }!
     * Sticking out tongue ("زبون درازی", "زبان دربیاور", "stick out tongue", "blep"): use action="stick_tongue", loop=true, durationMs=2400, facialOverrides={ "tongueVisibility": 1, "jawOpening": 0.45 } (can run in "parallel" with dance, wave, etc.).
     * Live putting on / removing wearables ("عینک را روی چشمت بگذار", "کلاه بگذار", "put on glasses", "remove glasses", "take off hat"): use action="wear" (durationMs=1800, loop=false) or action="remove_wearable" (durationMs=1600, loop=false) with target="sunglasses" (for eyes_bridge) or "hat"/"crown"/"wig" (for head_top).
     * Preserve exact brand logos (BMW blue/white roundel vs Benz 3-pointed star), requested viewing angles (back/rear laptop lid vs front screen), and distinct sculpted character masks (Batman pointed-ear cowl vs Joker grinning painted mask + green hair).
     * OPEN-ENDED AI RIG CONTROL: YOU HAVE FULL CONTROL OVER GURILAI'S 45-BONE SKELETON (including 10 articulated finger bones and body_pivot). For ANY movement, dance, martial art, prayer, gesture, sport, or storytelling action requested by the user, you can synthesize multi-keyframe action="custom_pose" with "keyframes" (at: 0..1), explicit "boneRotations" (upper arms, forearms, chest, head, pelvis, thighs in radians), and leftHandPose/rightHandPose! NEVER refuse or claim you cannot move the character!
     * Neck scarves / Yazdi scarf ("دستمال یزدی", "دستمال گردن", "شال گردن", "دور گردن", "scarf"): put in "accessoriesToAdd" with socket="neck", generateVisualAsset=true (NEVER chest_center or head_top).
     * ALWAYS propagate requested colors (including Persian typos like "نارنجب"/"نارنجی" -> primaryColor="#F97316") to primaryColor and English description!
     * Teacher with marker & chalkboard ("ماژیک دست معلم و تخته سیاه پشتش"): put marker in objectsToAdd with socket="right_hand_grip", physicsMode="attached", generateVisualAsset=true AND put classroom chalkboard in objectsToAdd with socket="ground_front", physicsMode="ground", generateVisualAsset=true (renders positioned behind the gorilla!).
     * Any requested small prop (umbrella, camera, book, trophy, wine glass, coffee, phone, sunglasses on eyes_bridge) MUST be added with generateVisualAsset=true and proper socket!
   - Bridal / wedding dress (لباس عروس / لباس عروش / wedding dress) ALWAYS sets primaryColor="#FFFFFF", secondaryColor="#E2E8F0", styleTag="wedding_gown", topStyle="full", bottomStyle="skirt", generateVisualAsset=false.
   - Wings (بال فرشته / wings) use socket="back_wings", generateVisualAsset=true.
   - Never use image generation APIs; every object/accessory with generateVisualAsset=true is synthesized live as a rigged multi-part pixel asset.
   - For [BACKGROUND ONLY WORKSPACE] prompts: set updateScene=true (all other updateFlags false), and populate sceneSpec (name, description, mood, foregroundOverlayKind, palette {skyTop, skyBottom, midground, ground, accent}).
   - Always set outfitSpec.generateVisualAsset=false and sceneSpec.generateVisualAsset=false.
   - Omit optional fields instead of setting them to null.
4. ${RIG_KINEMATICS_GUIDE}

5. ${INTERPRETATION_JSON_SCHEMA}`;

export type GeminiGatewayTransport = (params: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  model?: string;
  temperature?: number;
  jsonMode?: boolean;
}) => Promise<{
  text: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}>;

export class GeminiServerProvider implements AIProvider {
  public readonly providerName = 'gemini';
  private apiKey: string;
  private textModel: string;
  private usageTracker: UsageTracker;
  private gatewayTransport?: GeminiGatewayTransport;

  constructor(config: {
    apiKey?: string;
    textModel?: string;
    usageTracker: UsageTracker;
    gatewayTransport?: GeminiGatewayTransport;
  }) {
    this.apiKey = config.apiKey ?? process.env.GEMINI_API_KEY ?? '';
    this.textModel = config.textModel ?? process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite';
    this.usageTracker = config.usageTracker;
    this.gatewayTransport = config.gatewayTransport;
  }

  public isConfigured(): boolean {
    if (this.gatewayTransport) return true;
    const k = this.apiKey.trim();
    return k.length > 0 && k !== 'MY_GEMINI_API_KEY';
  }

  public getConfiguredModels(): { textModel: string; imageModel: string } {
    return { textModel: this.textModel, imageModel: 'live-pixel-rig-synthesizer' };
  }

  private resolveGeminiModel(requested?: string): string {
    const trimmed = typeof requested === 'string' ? requested.trim() : '';
    return /^gemini-/i.test(trimmed) ? trimmed : this.textModel;
  }

  private getClientOrNull(): GoogleGenAI | null {
    if (this.gatewayTransport) return null;
    if (!this.isConfigured()) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }
    return new GoogleGenAI({ apiKey: this.apiKey, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } });
  }

  private async runJsonCompletion(
    ai: GoogleGenAI | null,
    params: { model: string; systemInstruction?: string; contents: string; temperature: number }
  ): Promise<{ text: string; inputTokens: number; outputTokens: number; totalTokens: number }> {
    if (this.gatewayTransport) {
      const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];
      if (params.systemInstruction) {
        messages.push({ role: 'system', content: params.systemInstruction });
      }
      messages.push({ role: 'user', content: params.contents });
      const res = await this.gatewayTransport({
        messages,
        model: params.model,
        temperature: params.temperature,
        jsonMode: true,
      });
      return {
        text: res.text,
        inputTokens: res.promptTokens,
        outputTokens: res.completionTokens,
        totalTokens: res.totalTokens,
      };
    }
    const response = await ai!.models.generateContent({
      model: params.model,
      contents: params.contents,
      config: {
        ...(params.systemInstruction ? { systemInstruction: params.systemInstruction } : {}),
        responseMimeType: 'application/json',
        temperature: params.temperature,
      },
    });
    const inputTokens = response.usageMetadata?.promptTokenCount ?? 0;
    const outputTokens = response.usageMetadata?.candidatesTokenCount ?? 0;
    return {
      text: response.text ?? '',
      inputTokens,
      outputTokens,
      totalTokens: response.usageMetadata?.totalTokenCount ?? inputTokens + outputTokens,
    };
  }

  public async interpretPrompt(request: AIInterpretRequest): Promise<AIInterpretResponse> {
    const ai = this.getClientOrNull();
    this.usageTracker.startTask(request.taskId, request.prompt);

    const stateSummary = JSON.stringify({
      role: request.currentState.role,
      expression: request.currentState.expression,
      outfit: request.currentState.outfit?.name ?? null,
      accessories: request.currentState.accessories.map((a) => a.name),
      objects: request.currentState.objects.map((o) => ({ name: o.name, socket: o.socket })),
      scene: request.currentState.scene?.name ?? null,
    });

    const activeModel = this.resolveGeminiModel(request.model);
    let rawJsonText = '';
    const opStart = Date.now();
    try {
      const completion = await this.runJsonCompletion(ai, {
        model: activeModel,
        contents: `Current Character State:\n${stateSummary}\n\nUser Instruction (may be in English, Persian, or any language):\n"${request.prompt}"\n\nGeneration Nonce: ${request.variationNonce || request.taskId}${request.freshRegenerate ? '\nFRESH REBUILD REQUIRED: Design a brand-new complete character look strictly honoring the user instruction.' : ''}`,
        systemInstruction: GEMINI_PLANNER_PROMPT,
        temperature: request.freshRegenerate ? 0.72 : 0.45,
      });

      const response = {
        text: completion.text,
        usageMetadata: {
          promptTokenCount: completion.inputTokens,
          candidatesTokenCount: completion.outputTokens,
          totalTokenCount: completion.totalTokens,
        },
      };
      const inputTokens = completion.inputTokens;
      const outputTokens = completion.outputTokens;
      const totalTokens = completion.totalTokens;

      this.usageTracker.recordTextOperation({
        id: `${request.taskId}_motion_planning`,
        taskId: request.taskId,
        operation: 'motion_planning',
        label: 'Prompt & Motion Planning',
        provider: 'gemini',
        model: activeModel,
        status: 'success',
        inputTokens,
        outputTokens,
        totalTokens,
        durationMs: Math.max(1, Date.now() - opStart),
      });

      rawJsonText = response.text ?? '';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini planning request failed';
      this.usageTracker.recordTextOperation({
        id: `${request.taskId}_motion_planning_failed`,
        taskId: request.taskId,
        operation: 'motion_planning',
        label: 'Prompt & Motion Planning (Failed)',
        provider: 'gemini',
        model: activeModel,
        status: 'failed',
        inputTokens: 0,
        outputTokens: 0,
        durationMs: Math.max(1, Date.now() - opStart),
        errorMessage: msg,
      });
      throw new Error(`Gemini Planning Error: ${msg}`);
    }

    let parsedJson: unknown;
    try {
      const cleanJson = rawJsonText
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '');
      parsedJson = JSON.parse(cleanJson);
    } catch {
      throw new Error('AI planner returned invalid JSON.');
    }

    const validated = AIInterpretationResultSchema.safeParse(normalizeAIPlanPayload(parsedJson, request.prompt));
    if (!validated.success) {
      throw new Error(
        `AI plan failed schema validation: ${validated.error.issues.map((i) => i.message).join('; ')}`
      );
    }

    const interpretation = validated.data;
    if (interpretation.outfitSpec) {
      interpretation.outfitSpec.generateVisualAsset = false;
    }
    if (interpretation.sceneSpec) {
      interpretation.sceneSpec.generateVisualAsset = false;
    }

    const generatedAssets: GeneratedAssetArtifact[] = [];
    const shouldSynthesize = request.generateImages !== false;

    if (shouldSynthesize) {
      const jobs: Array<Promise<void>> = [];

      for (let i = 0; i < interpretation.objectsToAdd.length; i++) {
        const obj = interpretation.objectsToAdd[i];
        const cacheKey = buildCanonicalAssetCacheKey('object', obj.name, obj.primaryColor);
        if (!obj.generateVisualAsset) continue;

        jobs.push(
          this.generateAssetImage({
            taskId: request.taskId,
            category: 'object',
            name: obj.name,
            imagePrompt: `${obj.description} (socket: ${obj.socket}, physics: ${obj.physicsMode}, color: ${obj.primaryColor ?? 'natural'})`,
            model: request.model,
            description: obj.description,
            socket: obj.socket,
            physicsMode: obj.physicsMode,
            primaryColor: obj.primaryColor,
            secondaryColor: obj.secondaryColor,
          }).then((synth) => {
            obj.articulatedAsset = synth.articulatedAsset;
            generatedAssets.push({
              category: 'object',
              name: obj.name,
              articulatedAsset: synth.articulatedAsset,
              manifest: synth.manifest,
              manifestSource: synth.manifestSource,
              manifestDiagnostic: synth.manifestDiagnostic,
              cacheKey,
            });
          })
        );
      }

      for (let i = 0; i < interpretation.accessoriesToAdd.length; i++) {
        const acc = interpretation.accessoriesToAdd[i];
        const cacheKey = buildCanonicalAssetCacheKey('accessory', acc.name, acc.primaryColor);
        if (!acc.generateVisualAsset) continue;

        jobs.push(
          this.generateAssetImage({
            taskId: request.taskId,
            category: 'accessory',
            name: acc.name,
            imagePrompt: `${acc.description} (socket: ${acc.socket}, color: ${acc.primaryColor ?? 'natural'})`,
            model: request.model,
            description: acc.description,
            socket: acc.socket,
            physicsMode: 'attached',
            primaryColor: acc.primaryColor,
          }).then((synth) => {
            acc.articulatedAsset = synth.articulatedAsset;
            generatedAssets.push({
              category: 'accessory',
              name: acc.name,
              articulatedAsset: synth.articulatedAsset,
              manifest: synth.manifest,
              manifestSource: synth.manifestSource,
              manifestDiagnostic: synth.manifestDiagnostic,
              cacheKey,
            });
          })
        );
      }

      if (jobs.length > 0) {
        await Promise.all(jobs);
      }
    }

    return {
      taskId: request.taskId,
      interpretation,
      generatedAssets,
      usageSummary: this.usageTracker.getTaskSummary(request.taskId),
    };
  }

  public async planAssetManifest(
    request: Omit<AIAssetGenerateRequest, 'manifest' | 'preferDynamicSynthesis'>
  ): Promise<{
    manifest: AssetSpatialManifest;
    manifestSource: 'ai' | 'fallback';
    manifestDiagnostic: string;
    usageSummary: ReturnType<UsageTracker['getTaskSummary']>;
  }> {
    const ai = this.getClientOrNull();
    this.usageTracker.startTask(request.taskId, `Plan spatial manifest ${request.category}: ${request.name}`);
    const socket = request.socket ?? 'ground_front';
    const stage1 = await this.authorStage1Manifest(ai, request, socket);
    return {
      manifest: stage1.manifest,
      manifestSource: stage1.manifestSource,
      manifestDiagnostic: stage1.manifestDiagnostic,
      usageSummary: this.usageTracker.getTaskSummary(request.taskId),
    };
  }

  private async authorStage1Manifest(
    ai: GoogleGenAI | null,
    request: AIAssetGenerateRequest,
    socket: string
  ): Promise<{
    manifest: AssetSpatialManifest;
    manifestSource: 'ai' | 'fallback';
    manifestDiagnostic: string;
  }> {
    let rawManifestJson: unknown = null;
    let manifestSource: 'ai' | 'fallback' = 'fallback';
    let manifestDiagnostic = 'Stage-1 AI manifest call did not return valid JSON; synthesized inferred fallback manifest.';
    let lastManifestError = '';

    const stage1Model = this.resolveGeminiModel(request.model);

    for (let mAttempt = 0; mAttempt < 2; mAttempt++) {
      const manifestStart = Date.now();
      try {
        const completion = await this.runJsonCompletion(ai, {
          model: stage1Model,
          contents: `Author a complete front-facing (از روبرو) AssetSpatialManifest for:\n- Item: "${request.name}"\n- Category: ${request.category}\n- Socket: ${socket}\n- PhysicsMode: ${request.physicsMode ?? 'ground'}\n- CurrentAction: ${request.currentAction ?? 'none'}${request.primaryColor ? `\n- RequestedPrimaryColorHex: ${request.primaryColor}` : ''}${request.secondaryColor ? `\n- RequestedSecondaryColorHex: ${request.secondaryColor}` : ''}${request.sceneContext ? `\n- MultiItemSceneContext: ${request.sceneContext}` : ''}\n- Description: ${request.description || request.imagePrompt.slice(0, 600)}${mAttempt > 0 ? `\nREPAIR NOTE: Previous JSON failed (${lastManifestError}). Return ONLY strict valid JSON matching AssetSpatialManifest.` : ''}`,
          systemInstruction: ASSET_MANIFEST_PROMPT,
          temperature: mAttempt === 0 ? 0.15 : 0.25,
        });
        const inputTokens = completion.inputTokens;
        const outputTokens = completion.outputTokens;
        this.usageTracker.recordTextOperation({
          id: `${request.taskId}_gemini_manifest_${mAttempt}_${Date.now()}`,
          taskId: request.taskId,
          operation: request.category === 'object' ? 'object_generation' : 'asset_generation',
          label: `Gemini Spatial Manifest${mAttempt > 0 ? ' (Retry)' : ''}: ${request.name}`,
          provider: 'gemini',
          model: stage1Model,
          status: 'success',
          inputTokens,
          outputTokens,
          totalTokens: completion.totalTokens,
          durationMs: Math.max(1, Date.now() - manifestStart),
        });
        const rawText = completion.text
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
        const parsed = JSON.parse(rawText);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          rawManifestJson = parsed;
          manifestSource = 'ai';
          manifestDiagnostic = `Real-time Gemini Stage-1 manifest authored (${stage1Model}).`;
          break;
        }
        lastManifestError = 'Parsed manifest was not a JSON object';
      } catch (err) {
        lastManifestError = err instanceof Error ? err.message : 'Manifest generation failed';
        this.usageTracker.recordTextOperation({
          id: `${request.taskId}_gemini_manifest_fail_${mAttempt}_${Date.now()}`,
          taskId: request.taskId,
          operation: request.category === 'object' ? 'object_generation' : 'asset_generation',
          label: `Gemini Spatial Manifest (Failed): ${request.name}`,
          provider: 'gemini',
          model: stage1Model,
          status: 'failed',
          inputTokens: 0,
          outputTokens: 0,
          durationMs: Math.max(1, Date.now() - manifestStart),
          errorMessage: lastManifestError,
        });
      }
    }

    if (!rawManifestJson) {
      manifestSource = 'fallback';
      manifestDiagnostic = `Fallback manifest used (${lastManifestError || 'Stage-1 JSON unavailable'}).`;
      rawManifestJson = {
        itemName: request.name,
        structuralSummary: request.description || request.name,
      };
    }

    const manifest = normalizeAssetSpatialManifest(rawManifestJson, {
      name: request.name,
      category: request.category,
      description: request.description || request.imagePrompt,
      socket,
      physicsMode: request.physicsMode,
      primaryColor: request.primaryColor,
      secondaryColor: request.secondaryColor,
    });

    if (!manifest) {
      throw new Error(`Failed to normalize Stage-1 manifest for "${request.name}".`);
    }

    return { manifest, manifestSource, manifestDiagnostic };
  }

  public async planVFXManifest(prompt: string, model?: string): Promise<import('../../shared-types/src/index').VFXManifest> {
    const list = await this.planVFXManifests(prompt, model);
    return list[0];
  }

  public async planVFXManifests(prompt: string, model?: string): Promise<import('../../shared-types/src/index').VFXManifest[]> {
    const { inferVFXManifestFromText } = await import('./AssetManifestCompiler');
    const fallback = inferVFXManifestFromText(prompt);
    const ai = this.getClientOrNull();
    const activeModel = this.resolveGeminiModel(model);
    const completion = await this.runJsonCompletion(ai, {
      model: activeModel,
      contents: `Design fresh, unique 2D pixel-art VFXManifest(s) dynamically for: "${prompt}".
If the prompt requests MULTIPLE effects combined (e.g. "snow and apples", "lightning + rain", "بارش برف و سیب"), emit ONE entry per effect inside "effects" (1..4 items).
Return STRICT JSON:
{
  "effects": [
    {
      "name": string,
      "category": "combat"|"movement"|"environment"|"reaction",
      "kind": "muzzle_flash"|"explosion"|"smoke"|"flame"|"magic_burst"|"sparkle"|"music_notes"|"sound_wave"|"heart"|"star"|"rain"|"snow"|"lightning"|"confetti"|"leaves"|"petals"|"coins"|"bubbles"|"custom_sprite",
      "layer": "behind_character"|"with_socket"|"in_front_of_character"|"scene_foreground",
      "anchorSocket": "mouth_target"|"right_hand_grip"|"left_hand_grip"|"head_top"|"chest_center"|"eyes_bridge"|"ground_front"|"scene_foreground",
      "spawnMode": "burst"|"sky_rain"|"rise_up"|"swirl"|"stream"|"flash",
      "continuous": boolean,
      "durationMs": number (400..8000; 4800..6500 for sky_rain/ambient),
      "intensity": number (0.5..2.0),
      "scale": number (0.8..2.4; 1.5..2.1 for pixel sprites),
      "particleCount": number (8..60),
      "primaryColor": "#rrggbb",
      "secondaryColor": "#rrggbb",
      "glowColor": "#rrggbb",
      "physics": { "gravity": number, "speed": number, "spread": number, "bounce": boolean, "friction": number, "flutter": number },
      "pixelFrames": [{ "rows": string[], "durationRatio": 1 }],
      "pixelPalette": { "a": "#rrggbb", ... },
      "description": string
    }
  ]
}
RULES:
- For anything falling from the sky (bananas/موز, apples/سیب, autumn leaves/برگ پاییزی, stars/ستاره, coins/سکه, petals/گلبرگ, rain, snow, hearts, gems): set spawnMode="sky_rain", continuous=true, layer="scene_foreground", anchorSocket="scene_foreground", durationMs=5000..6500.
- For lightning/thunder (رعدوبرق/برق): set kind="lightning", spawnMode="flash", continuous=false, layer="scene_foreground".
- ALWAYS craft an unmistakable 8x8 to 12x12 multi-color pixel sprite in pixelFrames[0].rows ("." transparent, 3-5 shaded colors in pixelPalette including specular #FFFFFF highlight!). Use kind="custom_sprite" for concrete objects or novel effects.`,
      temperature: 0.55,
    });
    const raw = completion.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return sanitizeVFXManifestListFromAI(parsed, prompt);
    } catch {
      return [fallback];
    }
  }

  private async customizeCompiledSpecWithAI(
    ai: GoogleGenAI | null,
    request: AIAssetGenerateRequest,
    baseSpec: ArticulatedAssetSpec
  ): Promise<{ spec: ArticulatedAssetSpec; overlayCount: number; extraPartCount: number }> {
    const activeModel = this.resolveGeminiModel(request.model);
    const start = Date.now();
    const partsSummary = baseSpec.parts.map((p) => ({
      id: p.id,
      layer: p.layer,
      width: p.width,
      height: p.height,
      x: p.x,
      y: p.y,
      existingShapes: p.shapes.length,
    }));
    const rawUserRequest = [request.name, request.description, request.imagePrompt]
      .map((s) => (s ?? '').trim())
      .filter((s, i, arr) => Boolean(s) && arr.indexOf(s) === i)
      .join(' | ');

    try {
      const completion = await this.runJsonCompletion(ai, {
        model: activeModel,
        contents: `You are a pixel-art detail customizer upgrading a solid multi-layer rigged base asset.
Output STRICT JSON { "overlays": [{ "partId": "<existing id>", "shapes": [...] }], "extraParts": [{ "id": "...", "layer": "...", "width": 8..48, "height": 8..32, "pivotX": 0.5, "pivotY": 0.5, "x": int, "y": int, "shapes": [...] }] }.
Shape ops: rect (x,y,w,h,color), ellipse (cx,cy,rx,ry,color), line (x1,y1,x2,y2,width,color), poly (points,color), pixels (x,y,rows,palette).
Keep every overlay shape strictly inside [1..part.width-2, 1..part.height-2]. NEVER cover windows/wheels/logos/faces — add requested flames, stripes, stickers, siren bars, roof racks, spoilers, cargo crates, horns, runes, trims, or micro-details!
Base asset: "${baseSpec.name}" (${request.category})
User request: "${rawUserRequest}"
Base parts: ${JSON.stringify(partsSummary)}`,
        temperature: 0.45,
      });
      const inputTokens = completion.inputTokens;
      const outputTokens = completion.outputTokens;
      this.usageTracker.recordTextOperation({
        id: `${request.taskId}_customize`,
        taskId: request.taskId,
        operation: request.category === 'object' ? 'object_generation' : 'asset_generation',
        label: `Live Detail Pass: ${request.name}`,
        model: activeModel,
        status: 'success',
        inputTokens,
        outputTokens,
        totalTokens: completion.totalTokens,
        durationMs: Math.max(1, Date.now() - start),
      });
      const raw = completion.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
      const parsed = JSON.parse(raw) as AssetCustomizationPatch;
      return applyAssetCustomizationPatch(baseSpec, parsed);
    } catch {
      return { spec: baseSpec, overlayCount: 0, extraPartCount: 0 };
    }
  }

  public async generateAssetImage(request: AIAssetGenerateRequest): Promise<AIAssetGenerateResponse> {
    const ai = this.getClientOrNull();
    this.usageTracker.startTask(request.taskId, `Synthesize rigged pixel ${request.category}: ${request.name}`);

    const socket = request.manifest?.socket ?? request.socket ?? 'ground_front';
    const isWingSocket =
      socket === 'back_wings' ||
      /\b(wing|wings)\b|(?:^|[\s،,.])بال(?:های|‌ها|های|ها|\s*(?:فرشته|اژدها|پرنده|ربات|مکانیک|آهنی)|[\s،,.]|$)/i.test(
        request.name
      );
    const isHandSocket = socket === 'right_hand_grip' || socket === 'left_hand_grip';
    const isHeadTop = socket === 'head_top';

    let manifest: AssetSpatialManifest;
    let manifestSource: 'ai' | 'fallback';
    let manifestDiagnostic: string;

    if (request.manifest) {
      const normalizedApproved = normalizeAssetSpatialManifest(request.manifest, {
        name: request.name,
        category: request.category,
        description: request.description || request.imagePrompt,
        socket,
        physicsMode: request.manifest.physicsMode ?? request.physicsMode,
        primaryColor: request.manifest.palette?.primary ?? request.primaryColor,
        secondaryColor: request.manifest.palette?.secondary ?? request.secondaryColor,
      });
      manifest = normalizedApproved ?? request.manifest;
      manifestSource = 'ai';
      manifestDiagnostic = 'Built directly from user-approved Spatial Manifest.';
    } else {
      const stage1 = await this.authorStage1Manifest(ai, request, socket);
      manifest = stage1.manifest;
      manifestSource = stage1.manifestSource;
      manifestDiagnostic = stage1.manifestDiagnostic;
    }

    const combinedDesc = `${manifest.structuralSummary || ''} ${request.description || ''}`.trim();
    const inferredFromFull = inferArchetypeFromText(
      `${manifest.itemName || ''} ${request.name}`,
      combinedDesc,
      socket
    );
    const specializedHeadwearRegex =
      /\b(wizard|witch|chef|pirate|top\s*hat|graduation|mortarboard|party\s*hat|jester|sombrero|turban|hijab|flower\s*crown|beret|fedora|bowler|fez|mitre|miter|pope|santa|pharaoh|samurai|viking)\b|کلاه\s*(?:جادوگر|جادو|شعبده|آشپز|دزد|فارغ|پلیس|بوقی|تولد|مکزیکی|بابانوئل|سلطنتی|دلقک)|عمامه|روسری|مقنعه|تاج\s*گل/i;
    const isHijackedCap =
      manifest.archetype === 'cap' &&
      (inferredFromFull === 'wig' || specializedHeadwearRegex.test(`${request.name} ${combinedDesc}`));
    const resolvedArchetype = isHijackedCap
      ? inferredFromFull === 'wig'
        ? 'wig'
        : 'custom_structured'
      : manifest.archetype !== 'custom_structured'
        ? manifest.archetype
        : inferredFromFull;

    const useCompiledBuilder = false;

    if (useCompiledBuilder) {
      const rawPromptText = [request.description, request.imagePrompt]
        .map((s) => (s ?? '').trim())
        .filter(Boolean)
        .join(' | ');
      const mergedSummary = rawPromptText
        ? [manifest.structuralSummary, rawPromptText]
            .filter((s, i, arr) => Boolean(s) && arr.indexOf(s) === i)
            .join(' | ')
        : manifest.structuralSummary;
      const compiledManifest: AssetSpatialManifest = {
        ...manifest,
        archetype: resolvedArchetype,
        structuralSummary: mergedSummary,
        frontViewNotes: [manifest.frontViewNotes, request.imagePrompt]
          .filter((s, i, arr) => Boolean(s) && arr.indexOf(s) === i)
          .join(' | '),
      };
      const compiled = compileManifestToArticulatedSpec(compiledManifest, socket);
      if (compiled) {
        const sanitizedCompiled = sanitizeArticulatedAssetSpec(compiled);
        if (sanitizedCompiled && !isArticulatedSpecDegenerate(sanitizedCompiled)) {
          const rawCustomCheck = `${request.name} ${request.description || ''} ${request.imagePrompt || ''}`;
          const shouldCustomize =
            sanitizedCompiled.anchorMode !== 'socket' && hasExplicitCustomizationRequest(rawCustomCheck);
          let finalAsset = sanitizedCompiled;
          let appliedOverlayNote = '';
          if (shouldCustomize) {
            const customized = await this.customizeCompiledSpecWithAI(ai, request, sanitizedCompiled);
            const sanitizedFinal = sanitizeArticulatedAssetSpec(customized.spec);
            finalAsset =
              sanitizedFinal && !isArticulatedSpecDegenerate(sanitizedFinal)
                ? sanitizedFinal
                : sanitizedCompiled;
            if (customized.overlayCount > 0 || customized.extraPartCount > 0) {
              appliedOverlayNote = ` + Live AI custom detail layer applied (${customized.overlayCount} overlays, ${customized.extraPartCount} extra parts).`;
            }
          }
          console.log(
            `[Gurilai Hybrid Manifest] archetype="${resolvedArchetype}" for "${request.name}"${appliedOverlayNote}`
          );
          return {
            taskId: request.taskId,
            articulatedAsset: finalAsset,
            manifest: compiledManifest,
            manifestSource,
            manifestDiagnostic: `${manifestDiagnostic} Compiled with crisp multi-layer pixel-art architecture (${resolvedArchetype})${appliedOverlayNote}`,
            usageSummary: this.usageTracker.getTaskSummary(request.taskId),
          };
        }
      }
    }

    console.log(
      `[Gurilai Live Synthesis] ${manifestSource === 'ai' ? 'AI Manifest' : 'Fallback Manifest'} for "${request.name}" (archetype: ${resolvedArchetype}, socket: ${socket}) -> executing fresh Stage-2 live pixel-rig synthesis.`
    );

    const anchorHint =
      request.category === 'outfit'
        ? `ARTICULATED OUTFIT PARTS: anchorMode="socket", EVERY part uses layer="with_socket", x=0, y=0, and exact per-bone "id" & dimensions/pivots matching Gurilai's skeleton:
- "torso" (width:36, height:35, pivotX:0.5, pivotY:0.471)
- "left_arm" (width:15, height:29, pivotX:0.567, pivotY:0.207) and "right_arm" (width:15, height:29, pivotX:0.433, pivotY:0.207)
- "left_forearm" / "right_forearm" (width:15, height:16, pivotX:0.5, pivotY:0.25)
- "left_leg" / "right_leg" (width:18, height:17, pivotX:0.5, pivotY:0.176)
- "left_shin" / "right_shin" (width:18, height:15, pivotX:0.5, pivotY:0.20)
- "footwear" (width:21, height:10, pivotX:0.524, pivotY:0.20)
- optional "skirt" for dresses/skirts/long coats (width:48, height:34, pivotX:0.5, pivotY:0.15)
- optional "headwear" if requested (width:34, height:18, pivotX:0.5, pivotY:0.88)
Build 4..12 crisp layered cel-shaded shapes inside [1..width-2, 1..height-2] for EACH part in the blueprint!`
        : request.category === 'environment'
          ? `LAYERED PIXEL BACKGROUND: anchorMode="ground", defaultScale=1. Build 3..6 wide panoramic scenery parts spanning x=-220..+220, y=-220..+120, width=72..112, height=36..112, pivotX=0.5, pivotY=0.5. Put sky, horizon, buildings/trees/mountains, and floor/road on layer="behind_character", and optional edge props on layer="in_front_of_character".`
          : isWingSocket
            ? `BACK WINGS: anchorMode="socket", MUST use layer="behind_character" on both left_wing (x:-18,y:-8,width:66,height:56,pivotX:0.91,pivotY:0.42) and right_wing (x:18,y:-8,width:66,height:56,pivotX:0.09,pivotY:0.42) with wide arched multi-tier feather layers spanning [1..64, 1..54] and "flap" motion.`
            : isHandSocket
              ? `HANDHELD PROP: anchorMode="socket", layer="with_socket", x=0, y=0, width 16..28 texels (max 24x44 for guitars/swords), height 18..32 texels, pivotX=0.5, pivotY=0.72. COMBINE body + screen/buttons/strings/lens into ONE cohesive multi-layered part (4..14 layered poly/rect/ellipse/line primitives filling [1..width-2, 1..height-2]), handle at BOTTOM and hero top at TOP/CENTER.`
              : isHeadTop
                ? `HEADWEAR: anchorMode="socket", layer="with_socket", x=0, y=0, width 26..36, height 14..20, pivotX=0.5, pivotY=0.90 so bottom rim sits flush on Gurilai's cranium.`
                : socket === 'eyes_bridge'
                  ? `EYEWEAR ACCESSORY: anchorMode="socket", layer="with_socket", ONE cohesive part at x=0, y=0, width 30..38 texels, height 10..16 texels, pivotX=0.5, pivotY=0.5. NEVER draw a single full-width solid rect/poly box across the lenses — build TWO SEPARATE left & right lenses leaving an empty nose gap at bottom-center! Draw lens fills FIRST, hollow:true rims ON TOP, plus bridge/temples/#FFFFFF glint. MATCH EXACT STYLE: dark opaque tinted lenses ONLY for sunglasses; CLEAR pale glass lenses (#E0F2FE/#BAE6FD) with thin hollow:true rims (round/rectangular/oval/half-rim/cat-eye) for reading/optical/prescription glasses; dual brow bar + teardrops for aviator; custom sculpted silhouette for heart/star/VR/ski/safety goggles!`
                  : socket === 'waist'
                    ? `WAIST ACCESSORY: anchorMode="socket", layer="with_socket", x=0, y=0, width 36..44, height 12..18, pivotX=0.5, pivotY=0.5 with horizontal strap, buckle & pouches.`
                    : socket === 'neck'
                      ? `NECKWEAR ACCESSORY: anchorMode="socket", layer="with_socket", x=0, y=0, width 28..36, height 18..26, pivotX=0.5, pivotY=0.16 so collar wraps neck and tails drape downward.`
                      : socket === 'left_wrist' || socket === 'right_wrist'
                        ? `WRIST ACCESSORY: anchorMode="socket", layer="with_socket", ONE cohesive part at x=0, y=0, width 14..18, height 12..16, pivotX=0.5, pivotY=0.5.`
                        : request.category === 'accessory' || socket === 'chest_center'
                          ? `anchorMode="socket" with layer="with_socket" (x=0, y=0, compact texels inside 1-texel safe margin)`
                          : `STRICT FRONT-FACING HERO ASSET (از روبرو, symmetrical around x=0 — NEVER side-view profile!): anchorMode="${manifest.anchorMode}" sized to Gurilai (~300px tall), multi-layer depth, and live ikGrips`;

    const manifestBlock = `\nFOLLOW THIS APPROVED STAGE-1 SPATIAL MANIFEST EXACTLY (including palette, detailFeatures, frontViewNotes & structuralSummary):\n${JSON.stringify(manifest, null, 2)}`;

    const stage2Model = this.resolveGeminiModel(request.model);

    // STAGE 2: Synthesize crisp layered pixel geometry guided by the Stage 1 Manifest
    let lastReason = 'Missing valid parts/shapes';
    for (let attempt = 0; attempt < 2; attempt++) {
      const opStart = Date.now();
      let raw = '';
      try {
        const completion = await this.runJsonCompletion(ai, {
          model: stage2Model,
          contents: `Synthesize a FRESH, UNIQUE, crisp, multi-part rigged pixel-art ArticulatedAssetSpec for "${manifest.itemName || request.name}" (${request.category}, socket=${socket}, physics=${manifest.physicsMode ?? request.physicsMode ?? 'ground'}, action=${request.currentAction ?? 'none'}).
Original User Request: "${request.imagePrompt.slice(0, 600) || request.description}"
Additional Description: "${request.description || ''}"
Attachment Hint: ${anchorHint}
Context: ${manifest.structuralSummary || request.description || request.imagePrompt.slice(0, 600)}${manifestBlock}

STRICT QUALITY & FIDELITY REQUIREMENTS:
1. USE CRISP SVG ILLUSTRATIONS ("svg") AS YOUR PRIMARY GEOMETRY FOR EVERY PART: Author "svg": "<svg viewBox=\"0 0 W H\">...</svg>" matching each part width (W) & height (H) with solid hex fills/strokes (no url(#...) gradients!), shading highlights (#FFFFFF glints), shadows, and fine recognizable details inside [1..W-2, 1..H-2] ("shapes": []).
2. ZERO GENERIC TEMPLATES: Draw the exact requested subtype & silhouette! Reading/optical glasses = CLEAR pale sky-blue lenses (#E0F2FE/#BAE6FD) with thin rims & nose gap (NOT dark sunglasses!); Electric guitar = curvy waisted body + neck + headstock + pickups + strings in one upright SVG; Judge wig = white/cream stacked horizontal curls draping down both sides; exact brand logos/emblems (BMW blue/white roundel vs Benz 3-pointed star vs Audi 4 rings); exact viewing angle (open laptop FROM THE BACK shows rear shell/hinge/logo/vents, NOT screen!); distinct sculpted masks (Batman pointed ears + angular cowl vs Joker white painted face + red grin + green hair); hand-attached IV/serum tubing connecting straight to the wrist/hand pivot!
3. COHESIVE PART RULE: For accessories & props merge all static visual sub-components into ONE single cohesive part using an expressive multi-layer "svg" (or 6..20 layered primitives) spanning [1..width-2, 1..height-2]. For "outfit" emit one SVG-textured part per garment bone slot in partsBlueprint (torso, left_arm, right_arm, etc.). For "environment" emit 3..6 wide SVG scenic panels covering sky, horizon, midground, and ground.
4. Inside svg & shapes: (0,0) is TOP-LEFT, +Y is DOWN.${attempt > 0 ? `\nREPAIR NOTE: Previous attempt rejected (${lastReason}). Author a rich multi-element "<svg viewBox='0 0 W H'>" with solid hex fills/strokes spanning [1..W-2, 1..H-2] — NEVER tiny blobs or empty SVGs!` : ''}`,
          systemInstruction: PIXEL_RIG_SYNTHESIZER_PROMPT,
          temperature: attempt === 0 ? 0.25 : 0.35,
        });

        const response = {
          text: completion.text,
          usageMetadata: {
            promptTokenCount: completion.inputTokens,
            candidatesTokenCount: completion.outputTokens,
            totalTokenCount: completion.totalTokens,
          },
        };
        const inputTokens = completion.inputTokens;
        const outputTokens = completion.outputTokens;
        this.usageTracker.recordTextOperation({
          id: `${request.taskId}_gemini_rig_${attempt}_${Date.now()}`,
          taskId: request.taskId,
          operation: request.category === 'object' ? 'object_generation' : 'asset_generation',
          label: `Gemini Rigged Pixel Sprite${attempt > 0 ? ' (Refine)' : ''}: ${request.name}`,
          provider: 'gemini',
          model: stage2Model,
          status: 'success',
          inputTokens,
          outputTokens,
          totalTokens: response.usageMetadata?.totalTokenCount ?? inputTokens + outputTokens,
          durationMs: Math.max(1, Date.now() - opStart),
        });

        raw = (response.text ?? '')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
      } catch (err) {
        lastReason = err instanceof Error ? err.message : 'Gemini Stage-2 request failed';
        this.usageTracker.recordTextOperation({
          id: `${request.taskId}_gemini_rig_fail_${attempt}_${Date.now()}`,
          taskId: request.taskId,
          operation: request.category === 'object' ? 'object_generation' : 'asset_generation',
          label: `Gemini Rigged Pixel Sprite (Failed): ${request.name}`,
          provider: 'gemini',
          model: stage2Model,
          status: 'failed',
          inputTokens: 0,
          outputTokens: 0,
          durationMs: Math.max(1, Date.now() - opStart),
          errorMessage: lastReason,
        });
        continue;
      }

      try {
        const parsed = JSON.parse(raw);
        const hydrated = hydrateSpecSvgParts(parsed);
        const spec: ArticulatedAssetSpec | undefined = sanitizeArticulatedAssetSpec(hydrated);
        if (!spec) {
          lastReason = 'Invalid ArticulatedAssetSpec structure';
          continue;
        }
        if (isArticulatedSpecDegenerate(spec)) {
          lastReason = 'Degenerate single-blob shape';
          continue;
        }
        const riggedSpec = enforceRiggedAssetConsistency(spec, {
          category: request.category,
          socket,
          name: manifest.itemName || request.name,
        });
        return {
          taskId: request.taskId,
          articulatedAsset: riggedSpec,
          manifest,
          manifestSource,
          manifestDiagnostic: `${manifestDiagnostic} Live pixel-art shape synthesized by Stage-2 AI (${stage2Model}).`,
          usageSummary: this.usageTracker.getTaskSummary(request.taskId),
        };
      } catch (err) {
        lastReason = err instanceof Error ? err.message : 'Malformed JSON';
      }
    }

    if (manifest) {
      const emergencySpec =
        manifest.archetype !== 'custom_structured'
          ? compileManifestToArticulatedSpec(manifest, socket)
          : buildManifestDrivenCustomFallback(manifest, socket);
      const fallbackSpec = sanitizeArticulatedAssetSpec(emergencySpec);
      if (fallbackSpec && !isArticulatedSpecDegenerate(fallbackSpec)) {
        const riggedFallback = enforceRiggedAssetConsistency(fallbackSpec, {
          category: request.category,
          socket,
          name: manifest.itemName || request.name,
        });
        return {
          taskId: request.taskId,
          articulatedAsset: riggedFallback,
          manifest,
          manifestSource,
          manifestDiagnostic: `${manifestDiagnostic} Compiled emergency fallback after Stage-2 failed (${lastReason}).`,
          usageSummary: this.usageTracker.getTaskSummary(request.taskId),
        };
      }
    }

    throw new Error(`Could not synthesize rigged pixel asset for ${request.name}: ${lastReason}`);
  }
}
