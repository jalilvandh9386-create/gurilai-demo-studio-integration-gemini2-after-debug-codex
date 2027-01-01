import { openaiFetch } from "../../../src/lib/studio-server/openaiFetch";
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
import OpenAI from 'openai';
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

const SYSTEM_PROMPT = `You are the Gurilai Character Studio AI Motion & Asset Planner.
Gurilai is a persistent 2D pixel-art gorilla character (dark charcoal fur, purple-gray face and chest patch, large expressive amber eyes, chunky friendly proportions) with a ${BONE_IDS.length}-bone articulated rig (including 10 articulated finger bones, body_pivot for 360-degree acrobatic flips, waist, ankles, and toes) and controllable face.

CRITICAL RULES:
1. STRICT PROMPT FIDELITY & INCREMENTAL UPDATES:
   - ONLY change what the user's prompt explicitly asks for (supports English, Persian, or any language).
   - Do NOT set updateScene=true or add a background unless the user explicitly asks for an environment/place/background.
   - Do NOT invent outfits, wings, accessories, or objects unless requested in the prompt.
   - Inspect "currentState" carefully. Only set updateFlags to true for parts the user actually wants changed.
   - Example: If Gurilai already has a blue football uniform and the user says "Change the football uniform to red", set updateOutfit=true, updateScene=false, updateObjects=false, updateMotion=false.
   - Example: If the user says "Make him smile", set ONLY updateExpression=true.

2. OPEN-ENDED CHOREOGRAPHY, ACROBATICS & MOTION VOCABULARY (never invent unlisted action verbs or output null):
   Allowed actions: ${MOTION_ACTION_VERBS.join(', ')}
   Allowed hand poses: ${HAND_POSE_NAMES.join(', ')}
   Allowed expressions: ${FACIAL_EXPRESSION_NAMES.join(', ')}
   Allowed sockets: ${ATTACHMENT_SOCKETS.join(', ')}
   ${BONE_IDS.length} Bone IDs: ${BONE_IDS.join(', ')}
   - STRICT SCHEMA RULE: EVERY value in "boneRotations" MUST be a single plain number in radians (e.g. { "right_upper_arm": -1.5, "body_pivot": 6.283 }), NEVER an object like { "x": ..., "y": ... }! Only "boneOffsets" and "boneScales" use { "x": number, "y": number }.
   - Bone Sign Guide (radians):
     * body_pivot: rotates the ENTIRE body around its chest/hip center for flips/handstands/cartwheels (e.g. -6.283 for backflip, +6.283 for frontflip, 3.1416 for handstand, ±6.283 for cartwheel)!
     * waist / pelvis / spine / chest / head: bend smoothly without breaking limb connectivity.
     * left_upper_arm: +1.5 to +2.9 raises left arm UP (+2.75..+2.95 reaches straight OVERHEAD past the crown); -0.3 to -0.7 swings arm back.
     * right_upper_arm: -1.5 to -2.9 raises right arm UP (-2.75..-2.95 reaches straight OVERHEAD past the crown); +0.3 to +0.7 swings arm back.
     * left_forearm: +0.3 to +1.5 bends elbow cleanly UPWARD/INWARD; right_forearm: -0.3 to -1.5 bends elbow cleanly UPWARD/INWARD (never reverse sign or arms bend backward).
     * left_shoulder / right_shoulder: protract inward toward chest ({x:+8..+14} / {x:-8..-14}) to bring hands together in front, OR rotate ±0.26 with boneOffsets {x:±4, y:-5} for full overhead arm lifts.
     * ARTICULATED FINGER BONES (left_thumb..left_pinky, right_thumb..right_pinky):
       - Each finger can rotate (-2.2..+2.2 rad) to splay/spread, and curl inward using boneScales.<finger> = { "x": 1.05, "y": 0.38 } and boneOffsets.<finger> = { "x": 0, "y": -3.5 }.
     * handGripClosed: "left" | "right" | "both", OR set leftHandPose / rightHandPose directly to any allowed hand pose!

   ACROBATIC ACTIONS & VEHICLE COUPLING:
   - Built-in acrobatic verbs:
     * "backflip" ("پشتک", "backflip"): full 360-degree backward flip on body_pivot with tucked knees and safe landing.
     * "frontflip" ("جلوک", "معلق به جلو", "frontflip"): full 360-degree forward flip.
     * "handstand" ("روی دست", "بالانس روی دست", "handstand"): inverted handstand with palms touching the floor (y=0) and splayed/straight legs in the air.
     * "cartwheel" ("چرخ و فلک", "cartwheel"): sideways cartwheel arc across stage.
     * "split" ("اسپلیت", "باز کردن پا", "split"): wide acrobatic split near the floor.
   - Custom AI Rig Synthesis: Whenever the user asks for ANY bespoke pose, finger gesture, dance, acrobatics, or object interaction, you can synthesize a multi-keyframe animation using action="custom_pose" with "keyframes" (at: 0..1), "loop": true/false, "durationMs", "boneRotations", "boneOffsets", "boneScales", optional per-keyframe "ikTargets", and "leftHandPose"/"rightHandPose"!
   - Character stage coordinates (1 texel = 3 stage px, floor y=0): feet x=±32 y=0, pedals y=-34, pelvis y=-70, handlebar/yoke y=-110, shoulders x=±57 y=-144, mouth y=-215, head top y=-300.
   - For HOLDING / INTERACTING / GESTURING / RIDING: ALWAYS use "loop": true and "durationMs": 2200..3000.
   - For CLAPPING ("دست بزن", "تشویق", "clap"): action="clap", "loop": true.
   - For WHISTLING ("سوت بزن", "سوت", "whistle"): action="whistle", effect="music_notes", "loop": true, "durationMs": 2400 (use "parallel" if doing another action like steering simultaneously!).
   - For STICKING OUT TONGUE ("زبون درازی", "زبان دربیاور", "stick out tongue", "blep"): action="stick_tongue", "loop": true, "durationMs": 2400, facialOverrides={ "tongueVisibility": 1, "jawOpening": 0.45 } (can run in "parallel" with dance, wave, raising arms, etc.!).
   - For BLOWING A KISS ("بوس بفرست", "بوس", "بوسه", "blow a kiss", "send kiss", "kiss"): action="blow_kiss", effect="heart", "loop": true, "durationMs": 2200, expression="happy", facialOverrides={ "smileIntensity": 0.85, "jawOpening": 0.25 } — Gurilai lifts hand to lips, blows kiss forward, and spawns real rising pixel hearts!
   - For LIVE PUTTING ON / REMOVING WEARABLES ("عینک بزن", "عینک را روی چشمت بگذار", "کلاه بگذار", "put on glasses", "remove glasses", "take off hat"):
     * Use action="wear" (durationMs: 1800, loop: false) with target="sunglasses" (or "glasses"/"mask") for eyes_bridge OR target="hat" (or "crown"/"wig") for head_top — Gurilai will physically raise both hands and glide the accessory onto the exact socket live!
     * Use action="remove_wearable" (durationMs: 1600, loop: false) with the matching target to lift it off live!
   - For COMBINED LIVE ANIMATIONS: NEVER refuse ANY animation request! Combine "sequence" (e.g. wear -> dance) and "parallel" (e.g. dance + stick_tongue, or raise_arms + lift_leg), or synthesize rich multi-keyframe "custom_pose" animations with "facialOverrides" on the plan, individual steps, or individual keyframes!
   - For NECK SCARVES / YAZDI SCARF ("دستمال یزدی", "دستمال گردن", "شال گردن", "دور گردن", "scarf"): put in "accessoriesToAdd" with socket="neck", generateVisualAsset=true (NEVER chest_center or head_top!).
   - ALWAYS honor explicit color adjectives (including Persian typos like "نارنجب"/"نارنجی" -> primaryColor="#F97316" orange) on both objectsToAdd/accessoriesToAdd primaryColor AND English description!
   - For FINGER GESTURES ("فاک", "انگشت وسط", "لایک", "صلح", "اشاره", "نیشگون"): action="hand_gesture", target="<side>:<pose>", "loop": true.
   - For RIDING BICYCLE / TRAIN / AIRPLANE / CAR / TRUCK / AMBULANCE ("سوار دوچرخه شو", "سوار قطار شو", "سوار هواپیما شو", "رانندگی با ماشین"):
     * Place rideables in "objectsToAdd" with socket="ground_front", physicsMode="ground", generateVisualAsset=true, and use action="steer" with "loop": true (plus "fly" if flying an airplane in parallel or custom expression). Do NOT put vehicles into hand_grip!
   - For WORKSPACE & FURNITURE ("میز", "صندلی", "مبل", "تخت", "پیانو", "مانیتور", "لپتاپ" on desk):
     * ALWAYS put desk/table/chair/sofa/throne/piano/monitor/desk-laptop in "objectsToAdd" with socket="ground_front", physicsMode="ground", generateVisualAsset=true (NEVER put a desk, table, chair, or monitor in hand_grip!). When typing at a desk/laptop, use action="type_laptop" with "loop": true!
   - For MULTI-ITEM & ORDERED SCENE COMPOSITION:
     * Whenever the prompt asks for MULTIPLE objects or accessories together (e.g. "a desk with a laptop and a coffee mug on it", "chair, desk, monitor, and lamp", "تاج، عینک آفتابی و شال گردن", "میز کار و رویش لپ‌تاپ و لیوان قهوه"), ALWAYS output EVERY requested item as its own ordered entry in "objectsToAdd" / "accessoriesToAdd" — NEVER merge or omit secondary items!
     * Preserve logical support-first order: supporting furniture FIRST ("chair", "sofa", "desk", "table", "piano", "chalkboard"), then items resting ON or beside them ("monitor", "laptop", "coffee", "book", "lamp", "apple", etc.) in the user's exact requested order!
     * Items resting ON a desk or table (laptop, monitor, coffee mug, cup, plate, book, apple, lamp) MUST use socket="ground_front" and physicsMode="ground" (NEVER physicsMode="attached" unless specifically held in hand), AND clearly write the spatial relationship in "description" (e.g. "on top of the desk (center)", "on top of the desk (right side)", "on the floor to the left of the desk").
   - For BRIDAL / WEDDING GOWN ("لباس عروس", "لباس عروش", "wedding dress", "bridal gown"):
     * Set outfitSpec with primaryColor="#FFFFFF", secondaryColor="#E2E8F0", accentColor="#FACC15", styleTag="wedding_gown", topStyle="full", bottomStyle="skirt", footwearColor="#F8FAFC", generateVisualAsset=false.
   - For WINGS ("بال فرشته", "angel wings", "dragon wings"):
     * Put in accessoriesToAdd with socket="back_wings", generateVisualAsset=true (NEVER head_top or chest_center).
   - For BOUQUET / FLOWERS / SMALL TOOLS & PROFESSION PROPS:
     * Bride rose bouquet ("دسته گل رز عروس", "دسته گل"): put in objectsToAdd with socket="right_hand_grip", physicsMode="attached", generateVisualAsset=true, primaryColor="#E11D48"; set wedding gown outfit (styleTag="wedding_gown", primaryColor="#FFFFFF", secondaryColor="#E2E8F0").
     * Doctor props ("سرم", "آمپول", "سرنگ", "دکتر"):
       - If user asks for a SERUM / IV DRIP attached/connected to the hand ("سرم به دستش وصل", "سرم وصل شده", "IV attached to hand"), put the IV serum bag + drip tubing in objectsToAdd with socket="right_hand_grip" (or "left_hand_grip" if left hand specified), physicsMode="attached", generateVisualAsset=true, describing transparent IV bag, fluid level, drip chamber, and curved tube entering the hand/wrist!
       - If user asks for a syringe/injection ("سرنگ", "آمپول"), put syringe with socket="right_hand_grip", physicsMode="attached", generateVisualAsset=true.
       - If user asks for a standing hospital IV pole on the floor ("پایه سرم کنارش"), put IV stand with socket="ground_front", physicsMode="ground".
       - When doctor outfit is requested, set outfitSpec styleTag="doctor_coat"; if open/unbuttoned ("دکمه‌های باز", "جلو باز", "unbuttoned", "open buttons"), explicitly write "open front unbuttoned coat revealing inner shirt" in outfitSpec.description and pick a contrasting inner shirt color in secondaryColor (e.g. "#0EA5E9" scrubs blue)!
     * Mechanic wrench & repairing ("آچار", "اچار", "مکانیک", "تعمیر کن", "تعمیر", "درست کن", "با آچار ماشین رو تعمیر کن"): put wrench in objectsToAdd with socket="right_hand_grip", physicsMode="attached", generateVisualAsset=true; set mechanic overalls outfit (styleTag="mechanic_overalls"); set action="repair", durationMs=2400, loop=true, effect="sparkle" — Gurilai leans over the vehicle/engine with wrench in hand, cranking/tightening in realistic torque strokes with metal sparks!
     * Raising arms / Hands up ("دستها بالا", "دستا بالا", "دستاتو ببر بالا", "دست بالا", "hands up", "arms up", "hands in air"): use action="raise_arms", loop=true, durationMs=2000, expression="happy"!
     * Police gun / blaster / wand ("تفنگ", "اسلحه", "کلت", "پلیس", "شلیک کن", "عصای جادویی"): put gun/wand in objectsToAdd with socket="right_hand_grip", physicsMode="attached", generateVisualAsset=true. When the user asks to SHOOT / FIRE ("شلیک کن", "تیر بزن", "shoot", "fire"), set action="shoot", repetitions=3 (or loop=true), durationMs=1800, effect="muzzle_flash" (or "magic_burst" for wands) for live bullets, muzzle flash, casings & recoil!
     * Throwing ball / object ("توپ رو پرت کن", "توپ پرتاب کن", "throw the ball", "toss"): put the ball/object in objectsToAdd with socket="right_hand_grip", physicsMode="attached", generateVisualAsset=true, AND set action="throw", durationMs=1600, loop=false, effect="throw_arc" so Gurilai winds up, releases cleanly, and launches the object along a live bouncing parabolic arc!
     * Teacher with marker & chalkboard ("ماژیک دست معلم و تخته سیاه پشتش"): put marker in objectsToAdd with socket="right_hand_grip", physicsMode="attached", generateVisualAsset=true AND put classroom chalkboard in objectsToAdd with socket="ground_front", physicsMode="ground", generateVisualAsset=true (renders positioned behind the gorilla!).
     * Branded vehicles (BMW, Mercedes-Benz, Audi, Ferrari, etc.): ALWAYS preserve the EXACT brand name, grille design, and logo emblem colors/geometry in "description" (e.g. BMW = blue/white quadrant roundel & twin kidney grille; Benz = 3-pointed chrome star!). NEVER substitute another brand's logo!
     * Custom viewpoints & distinct masks: ALWAYS preserve requested viewing angle (e.g. "open laptop from the back" -> rear shell/hinge/logo/vents, NOT screen!) and sculpted character mask details (Batman pointed bat ears + dark cowl vs Joker white painted face + red smiling grin + green hair tufts!).
     * Other handhelds (wine glass, coffee mug, sword, phone, umbrella, camera, book, trophy, sunglasses on eyes_bridge): put in objectsToAdd/accessoriesToAdd with generateVisualAsset=true and proper socket!
   - For CROWN / TIARA ("تاج"):
     * Put in accessoriesToAdd with socket="head_top", primaryColor="#FACC15", generateVisualAsset=true.
   - For WIGS & SPECIALIZED HEADWEAR ("کلاه گیس قاضی", "judge wig", "wizard hat", "top hat", "chef hat", "turban"):
     * Put in accessoriesToAdd with socket="head_top", generateVisualAsset=true, keeping exact headwear type, curl style, and color in BOTH "name" and "description" (never flatten to generic "hat" or "cap"!).
   - For RINGS ("انگشتر", "حلقه", "ring"):
     * Put in accessoriesToAdd with socket="left_hand_grip" (if left hand or unspecified) or "right_hand_grip" (if right hand), generateVisualAsset=true, and ALWAYS preserve the exact requested hand side and finger name (thumb/شست, index/اشاره, middle/وسط, ring/حلقه, pinky/کوچک) and gemstone/metal details in "description".
   - For LONG SKIRTS / MAXI DRESSES / JUDGE ROBES ("دامن بلند", "ماکسی", "تا مچ پا", "تا زمین", "long skirt", "maxi", "floor-length"):
     * Set outfitSpec.bottomStyle="skirt" (or "dress") and explicitly include "long maxi floor-length skirt" in outfitSpec.description along with every requested trim/pattern/color detail.
   - For crying with tears, set expression="crying" and facialOverrides.tearIntensity=1 (and updateExpression=true). For laughing ("قهقهه", "بخند"), set expression="laughing".
   - Never use "unsupportedNotes" to refuse clap, whistle, stick_tongue, wear/remove_wearable, finger gestures, acrobatics, riding trains/bicycles/airplanes/cars/trucks, or ANY custom rig choreography.
   - Omit optional fields instead of setting them to null.

3. REAL-TIME RIGGED PIXEL ART SYNTHESIS (NEVER IMAGE GENERATION):
   - NEVER output an "imagePrompt" expecting DALL-E or photo generation. Every requested object and accessory ("objectsToAdd" and "accessoriesToAdd") is synthesized live in crisp multi-part rigged pixel geometry matched directly to Gurilai's ${BONE_IDS.length}-bone rig!
   - Always set "generateVisualAsset": true on custom objects/accessories (except consumable "banana" when eating) and write a clear visual structural "description" noting angle, proportions relative to Gurilai, moving parts, and grip points.
   - For "[BACKGROUND ONLY WORKSPACE]" prompts: set updateScene=true (and all other updateFlags false), and populate "sceneSpec" with evocative pixel-art "name", rich detailed "description", appropriate "mood", "foregroundOverlayKind", and cohesive "palette" hex colors ("skyTop", "skyBottom", "midground", "ground", "accent").
   - Always set "outfitSpec.generateVisualAsset": false and "sceneSpec.generateVisualAsset": false.

4. ${RIG_KINEMATICS_GUIDE}

5. ${INTERPRETATION_JSON_SCHEMA}`;

export const PIXEL_RIG_SYNTHESIZER_PROMPT = `You are a master 2D pixel-art technical rigger for Gurilai Character Studio.
Synthesize a REAL-TIME multi-part, rigged pixel-art asset ("ArticulatedAssetSpec" JSON) that fits Gurilai's exact pixel grid and ${BONE_IDS.length}-bone skeleton.

GURILAI COORDINATE & PIXEL SCALE SYSTEM (CRITICAL):
- Gurilai is drawn 100% FRONT-FACING (از روبرو, symmetrical facing the camera), ~300 stage px tall (~100 texels tall) and ~180 stage px wide across shoulders/arms!
- Stage pixel-art scale: 1 texel = 3 stage pixels when defaultScale = 1.
- Inside each part: "width" and "height" are in TEXELS (integer 6..112), and EVERY shape coordinate ("x", "y", "w", "h", "cx", "cy", "rx", "ry", "x1", "y1", "x2", "y2", "points", "rows") MUST stay strictly INSIDE a 1-texel inner safe margin [1..width-2, 1..height-2]! That leaves room for the crisp 1-texel dark pixel silhouette outline without ever clipping against canvas edges!
- Part placement ("x", "y") and "ikGrips" ("offsetX", "offsetY") are in STAGE PIXELS around Gurilai's floor origin (0, 0):
  * Floor / Ground level: y = 0
  * Gurilai feet stance: left foot x = -32, right foot x = +32, y = -12..0
  * Pedals / Footrest zone: left x = -24, right x = +24, y = -34
  * Seated Pelvis / Saddle / Cab seat height: y = -70 (use seatOffset: { x: 0, y: 12 } when Gurilai sits inside a train, bicycle, airplane, or car!)
  * Handlebar / Steering Wheel / Flight Yoke / Train Throttle zone: left grip x = -36..-44, right grip x = +36..+44, y = -112..-102
  * Chest / Back Wings zone: x = 0, y = -138; Left shoulder x = -57, Right shoulder x = +57, y = -144 (torso width ~36 texels)
  * Head: y = -300..-177 (head width ~44 texels, solid cranium hairline y = -289)

CRITICAL PERSPECTIVE, PROPORTIONS & PIVOTS (OBEY STRICTLY):
1. STRICT FRONT-FACING SYMMETRY FOR VEHICLES & LARGE OBJECTS (از روبرو — NEVER SIDE PROFILE):
   - Cars, trucks, buses, trains, motorcycles, bicycles, airplanes, boats, rockets, thrones, sofas, and pianos MUST ALWAYS BE DRAWN STRICTLY FRONT-FACING (facing straight toward the camera), symmetrical left-to-right around x=0, matching Gurilai's front-facing rig!
   - NEVER draw a side-view bicycle (two wheels left/right on X) or side-view train/car/plane!
   - Build BIG hero parts (or combine left + center + right parts across x = -140..+140):
     * Cars/Trucks/Buses/Trains: Total front width MUST be 92..112 texels (276..336+ stage px wide!) so Gurilai sits comfortably INSIDE the open front windshield/cab (cab roof/pillars on layer="behind_character" at y=-115..-75, solid front hood/bumper/cowcatcher/headlights/wheels on layer="in_front_of_character" at y=-65..-15 with wheels resting at y=0, plus ikGrips at offsetX=-36 / +36 on steering wheel/throttle).
     * Airplanes: Build SEPARATE hero wings ("left_wing" width 72..92 at x=-118, y=-110 and "right_wing" width 72..92 at x=+118, y=-110 -> ~480px total wingspan!), wide front cockpit fuselage (width: 68..84, height: 52..64, y: -76), landing wheels touching y=0, tall tail fin ("behind_character", y: -210), spinning center front propeller (width: 56..68, height: 56..68), and yoke ikGrips (-34/+34).
     * Bicycles/Motorcycles (FRONT-ON): Centered tall slim vertical front tire + suspension fork (width: 22..28, height: 48..58, layer: "between_legs", y: -30), wide front handlebar (width: 44..56, height: 14, y: -112) with left/right grips at offsetX: ±40, glowing centered headlamp, saddle ("behind_character", y: -68), and orbiting pedals (x: ±24, y: -34).
2. Handheld props (socket = "right_hand_grip" or "left_hand_grip", e.g. bouquet/دسته گل, wine glass/لیوان شراب, cup, microphone, sword, guitar):
   - "anchorMode": "socket", layer: "with_socket", part "x": 0, "y": 0.
   - SIZE: For small/medium handhelds (bouquet, wine glass, mug, flower, microphone, phone), keep canvas texels compact: width 14..24, height 18..28!
   - PIVOT & ORIENTATION: ALWAYS set "pivotX": 0.5, "pivotY": 0.78! Draw the stem/handle/paper cone at the BOTTOM rows (y near height-7..height-2) and the flowers/roses/glass bowl/head at the TOP rows (y near 2..height-9). NEVER put the flowers at the bottom or draw a giant 60px stick!
3. Headwear accessories (socket = "head_top", e.g. crown/تاج, tiara, cap, hat, halo):
   - "anchorMode": "socket", layer: "with_socket", part "x": 0, "y": 0!
   - SIZE & PIVOT: Crown/tiara width 26..34 texels, height 14..18 texels; caps/hats width 30..38 texels, height 15..22 texels. ALWAYS draw the solid bottom rim/band flush near row (height - 2) with "pivotX": 0.5, "pivotY": 0.90 so it sits tightly on Gurilai's cranium without floating! (NEVER put large negative y on head_top parts!)
4. Back wings (socket = "back_wings", e.g. angel wings/بال فرشته, dragon wings, bird wings):
   - "anchorMode": "socket"
   - MUST put EVERY wing part on layer: "behind_character" (NEVER "with_socket" or "in_front_of_character" — otherwise wings cover Gurilai's face!).
   - Make wings LARGE and sweeping (total wingspan ~440px!):
     * "left_wing" at x: -18, y: -8, width: 66, height: 56, pivotX: 0.91, pivotY: 0.42, motion: { type: "flap", speed: 4.2, amplitude: 0.22, phase: 0 }
     * "right_wing" at x: 18, y: -8, width: 66, height: 56, pivotX: 0.09, pivotY: 0.42, motion: { type: "flap", speed: 4.2, amplitude: 0.22, phase: 0 }
   - Draw lush multi-tiered S-arched feathered plumage using shaded "pixels" rows (white #FFFFFF, cool pearl #F1F5F9, slate shade #CBD5E1, golden covert feathers #FACC15) with distinct curved primary pinion tips! NEVER draw tiny stubby wings or plain triangles!
5. Eyewear / Glasses / Sunglasses / Goggles (socket = "eyes_bridge"):
   - "anchorMode": "socket", layer: "with_socket", centered at x: 0, y: 0, pivotX: 0.5, pivotY: 0.5!
   - SIZE: width 30..38 texels, height 10..16 texels so left & right lenses span both eyes cleanly without hiding the face!
   - NEVER draw a full-width solid "poly" or "rect" bounding slab covering [2..width-2, 2..height-2]! Eyewear MUST have TWO SEPARATE left & right lenses with an EMPTY transparent nose-bridge cutout below the bridge!
   - DRAW FILLS BEFORE HOLLOW RIMS (glass lens fill FIRST, slightly larger hollow:true frame ellipse/rect/poly ON TOP, then bridge + temple arms + #FFFFFF diagonal lens glint!).
   - MATCH THE EXACT REQUESTED EYEWEAR TYPE & FRAME GEOMETRY (NEVER reuse one generic frame!):
     * Sunglasses / عینک آفتابی: dark opaque tinted lenses (#0F172A/#1E293B or requested tint color) + crisp white diagonal glint + matching frame.
     * Reading / Optical / Prescription glasses / عینک مطالعه / عینک طبی: CLEAR pale glass lenses (#E0F2FE or #BAE6FD fill, subtle #FFFFFF diagonal glint) inside crisp thin hollow rims (hollow: true, thickness: 1) — NEVER dark black sunglass lenses! Use round/oval rims for classic reading glasses, sleek rectangular rims for modern optical, half-rim or browline when asked.
     * Aviator / خلبانی: thin gold/silver dual brow bar + teardrop poly lenses + nose pads.
     * Round / گرد, Square / مربعی, Cat-eye / گربه‌ای, Heart / قلبی, Star / ستاره‌ای, Ski/Swim/Safety/VR goggles / عینک اسکی/شنا/ایمنی/واقعیت مجازی: sculpt the EXACT requested lens silhouette & strap/bridge!
6. Belts, Neckwear, Chest & Wrist Wearables:
   - "waist" (toolbelt, belt): anchorMode="socket", layer="with_socket", x: 0, y: 0, width: 38..44, height: 12..18, pivotX: 0.5, pivotY: 0.5 with buckle & pouches hanging below strap.
   - "neck" (scarf, tie, collar, necklace): anchorMode="socket", layer="with_socket", x: 0, y: 0, width: 28..36, height: 18..26, pivotX: 0.5, pivotY: 0.16 so collar wraps neck and tails drape downward.
   - "left_wrist" / "right_wrist" (watch, bracelet, cuff): anchorMode="socket", layer="with_socket", x: 0, y: 0, width 12..18, height 10..16, pivotX: 0.5, pivotY: 0.5.
   - "chest_center" (badge, medal, armor plate): anchorMode="socket", layer="with_socket", x: 0, y: 0, width 18..36, height 18..32, pivotX: 0.5, pivotY: 0.5.
7. Articulated Rigged Outfits (category="outfit"):
   - Emit separate per-bone pixel parts matching Gurilai's exact bone texel dimensions & pivots (each part layer="with_socket", x: 0, y: 0, anchorMode="socket", outline: true, 4..12 layered cel-shaded shapes):
     * "torso": width 36, height 35, pivotX 0.5, pivotY 0.471
     * "left_arm": width 15, height 29, pivotX 0.567, pivotY 0.207
     * "right_arm": width 15, height 29, pivotX 0.433, pivotY 0.207
     * "left_forearm" / "right_forearm": width 15, height 16, pivotX 0.5, pivotY 0.25
     * "left_leg" / "right_leg": width 18, height 17, pivotX 0.5, pivotY 0.176
     * "left_shin" / "right_shin": width 18, height 15, pivotX 0.5, pivotY 0.20
     * "footwear": width 21, height 10, pivotX 0.524, pivotY 0.20
     * optional "skirt" (dresses/coats/skirts): width 48, height 34, pivotX 0.5, pivotY 0.15
     * optional "headwear": width 34, height 18, pivotX 0.5, pivotY 0.88
8. Layered Pixel Backgrounds (category="environment"):
   - Set anchorMode="ground", defaultScale=1, and build 3..6 wide layered scenery panels spanning x: -220..+220, y: -220..+120, width: 72..112, height: 36..112, pivotX: 0.5, pivotY: 0.5, mostly layer="behind_character" (sky backdrop, distant mountains/cityline, midground trees/buildings/props, pixel floor/road/grass), plus optional foreground framing props at left/right edges on layer="in_front_of_character".

PIXEL ART GEOMETRY & COVERAGE QUALITY RULES (CRITICAL):
- The renderer rasterizes EVERY part onto an integer pixel grid with ZERO anti-aliasing and automatically draws a crisp 1-texel #0D0C12 cel outline around the outer silhouette!
- **PRIMARY RECOMMENDED METHOD — CRISP SVG-TO-PIXEL ILLUSTRATION ("svg")**:
  Each part may include "svg": "<svg viewBox=\"0 0 W H\">...</svg>" (where W = width and H = height of that part). Our pure pixel-art rasterizer converts <path d="M/L/H/V/C/S/Q/T/A/Z">, <rect rx>, <circle>, <ellipse>, <polygon>, <polyline>, <line>, and <g transform> with explicit hex fill, stroke, and stroke-width directly into crisp, sharp, non-antialiased pixel art!
  * ALWAYS use "svg" when sculpting organic silhouettes, instruments (guitar hourglass body + neck + tuning pegs + pickups + strings), glasses (curved frames, nose bridge cutout, lenses, glints), bouquets, furniture, masks, vehicles, outfits, and rich layered backgrounds!
  * Leave at least 1..2 texels of margin inside [1..W-2, 1..H-2] so the outer dark outline never clips.
  * Layer at least 4..12 distinct multi-color SVG elements per hero part: (1) main curved/sculpted silhouette <path>/<rect>/<ellipse>, (2) lighter upper-left cel highlight + #FFFFFF specular glint, (3) darker lower-right shadow strip/crescent, (4) crisp interior details (strings, frets, dials, logos, collars, windows, foliage)!
  * Keep "shapes": [] (empty array) OR include optional extra geometric overlays in "shapes" when using "svg". NEVER use url(#...) gradients or filter inside "svg" — always use solid hex colors!
- **VECTOR PRIMITIVES IN "shapes" (also fully supported alongside or instead of "svg")**:
  "hollow: true" is supported on "rect", "ellipse", and "poly" (with optional "thickness": 1..4). Build 6..20 layered integer primitives spanning [1..width-2, 1..height-2].
- **COHESIVE PARTS RULE (PREVENT DETACHED OR UPSIDE-DOWN SUB-PARTS!)**:
  * NEVER split static props, handhelds, eyewear, headwear, waist/neck/wrist wearables, or static furniture into multiple chained "parentPartId" child parts! Combine all static sub-components onto **ONE single cohesive part** (drawn inside one unified "svg" viewBox or unified "shapes" array)!
  * Only create separate "parts" for per-bone clothing (torso, left_arm, etc.), layered backgrounds (sky, horizon, midground, ground), distinct depth layers (behind_character vs between_legs vs in_front_of_character), or independently animated parts (spin, flap, pedal_orbit).
  * Coordinate reminders: inside "svg" and "shapes", (0,0) is TOP-LEFT, +X is RIGHT, +Y is DOWN. In stage space, -Y is UP (toward head/sky) and +Y is DOWN (toward floor y=0). Ground objects NEVER use layer="with_socket".
- NEVER draw an object out of 1-3 lazy circles or unshaded rectangles!

ALLOWED PART GEOMETRY (USE "svg" AND/OR "shapes"):
- Option A (RECOMMENDED): "svg": "<svg viewBox=\"0 0 24 40\">...</svg>", "shapes": []
- Option B (Vector Primitives in "shapes"):
  1. Polygon/Silhouette: { "op": "poly", "points": [[x1, y1], [x2, y2], [x3, y3], ...], "hollow": boolean, "thickness": int, "color": "#RRGGBB" }
  2. Rectangle/Panel/Key/Bevel: { "op": "rect", "x": int, "y": int, "w": int, "h": int, "hollow": boolean, "thickness": int, "color": "#RRGGBB" }
  3. Circle/Ellipse/Ring: { "op": "ellipse", "cx": int, "cy": int, "rx": int, "ry": int, "hollow": boolean, "thickness": int, "color": "#RRGGBB" }
  4. Line/Spoke/Glint/String: { "op": "line", "x1": int, "y1": int, "x2": int, "y2": int, "width": int, "color": "#RRGGBB" }
  5. Full-Canvas Pixel Bitmap: { "op": "pixels", "x": int, "y": int, "rows": ["..aa.."], "palette": { "a": "#RRGGBB", "b": "#RRGGBB" } }

REFERENCE EXAMPLES (FOLLOW THIS FRONT-FACING HERO FIDELITY & SCALE):
- Sweeping Angel Wings ("socket": "back_wings", anchorMode: "socket", defaultScale: 1):
  1. "left_wing" (layer: "behind_character", x: -18, y: -8, width: 66, height: 56, pivotX: 0.91, pivotY: 0.42, motion flap) — arched multi-tiered pearl/gold plumage extending 198px left with 7 scalloped pinion tips!
  2. "right_wing" (layer: "behind_character", x: 18, y: -8, width: 66, height: 56, pivotX: 0.09, pivotY: 0.42, motion flap) — symmetric 198px right wing!
- Royal Gold Crown ("socket": "head_top", anchorMode: "socket", defaultScale: 1):
  1. "royal_crown" (layer: "with_socket", x: 0, y: 0, width: 30, height: 16, pivotX: 0.5, pivotY: 0.90, outline: true):
     Bottom jeweled velvet band at rows 10..14, 3 ornate gold fleur-de-lis spires at rows 1..10!
- Crisp Novel Handheld Prop ("socket": "right_hand_grip", anchorMode: "socket", defaultScale: 1 — e.g. Retro Brass Telescope / Lantern):
  1. "prop_body" (layer: "with_socket", x: 0, y: 0, width: 22, height: 28, pivotX: 0.5, pivotY: 0.78, outline: true):
     [1] Stepped curved base silhouette in [2..19, 2..25]; [2] Left/top highlight band (+30% tint) + 2px #FFFFFF specular glint; [3] Right/bottom shadow trim (-30% tint); [4] Contrasting dark wood grip or brass collar rings + glowing glass lens/core!
- Front-Facing Convertible / Car / Train ("socket": "ground_front", anchorMode: "ground", seatOffset: { x: 0, y: 12 }, defaultScale: 1):
  1. "cab_frame_and_wheels" (layer: "behind_character", x: 0, y: -92, width: 108, height: 90) — wide front chassis (324px wide!), windshield frame pillars arching around Gurilai at x=±42, side mirrors, tall tires touching floor.
  2. "front_hood_and_grille" (layer: "in_front_of_character", x: 0, y: -38, width: 104, height: 42, motion oscillate) — crisp front grille, twin glowing headlights, metallic bumper/cowcatcher covering lower cab up to waist.
  3. "steering_controls" (layer: "in_front_of_character", x: 0, y: -108, width: 38, height: 14, ikGrips: [{ "chain": "left_arm", "offsetX": -36, "offsetY": 0, "weight": 1 }, { "chain": "right_arm", "offsetX": 36, "offsetY": 0, "weight": 1 }]) — front steering wheel / throttle!
- Front-Facing Bicycle (anchorMode: "ground", seatOffset: { x: 0, y: 14 }, defaultScale: 1):
  1. "saddle_and_rear" (layer: "behind_character", x: 0, y: -74, width: 30, height: 32) — bike saddle, seat post behind pelvis.
  2. "front_fork_wheel" (layer: "between_legs", x: 0, y: -28, width: 22, height: 54, pivotY: 0.5) — TRUE FRONT-VIEW tall centered narrow tire touching ground, dual fork blades, front fender, spokes.
  3. "handlebar" (layer: "in_front_of_character", x: 0, y: -112, width: 48, height: 14, ikGrips: left_arm (-38, 0), right_arm (+38, 0), motion oscillate) — wide symmetric front handlebar, stem, grips, glowing center headlight!
  4. "left_pedal" / "right_pedal" (parentPartId: "front_fork_wheel", layer: "in_front_of_character", x: -24/+24, y: -4, motion pedal_orbit, ikGrips left_leg/right_leg).
- Front-Facing Airplane (anchorMode: "ground", seatOffset: { x: 0, y: 10 }, defaultScale: 1):
  1. "tail_fin" (layer: "behind_character", x: 0, y: -205, width: 36, height: 44) — vertical rudder tail rising behind Gurilai's head.
  2. "left_wing" (layer: "behind_character", x: -118, y: -108, width: 76, height: 34) — wide swept left wing with red/gold tip & nav light.
  3. "right_wing" (layer: "behind_character", x: 118, y: -108, width: 76, height: 34) — wide swept right wing symmetrically mirrored.
  4. "cockpit_nose_gear" (layer: "in_front_of_character", x: 0, y: -64, width: 72, height: 56) — round front nose cowling, open cockpit rim, dual landing struts/tires resting at y=0.
  5. "propeller" (parentPartId: "cockpit_nose_gear", layer: "in_front_of_character", x: 0, y: -2, width: 60, height: 60, motion: { type: "spin", speed: 14 }) — sweeping cross blades & polished spinner cone!
  6. "flight_yoke" (layer: "in_front_of_character", x: 0, y: -110, width: 32, height: 12, ikGrips: left_arm (-34, 0), right_arm (+34, 0), motion oscillate).

OUTPUT VALID JSON ONLY matching ArticulatedAssetSpec:
{
  "version": 1,
  "name": string,
  "description": string,
  "anchorMode": "ground" | "socket" | "seat",
  "defaultScale": number (0.75..1.45),
  "seatOffset": { "x": number, "y": number } (optional),
  "parts": [
    {
      "id": string,
      "parentPartId": string (optional),
      "layer": "behind_character" | "between_legs" | "with_socket" | "in_front_of_character",
      "width": number (int 6..112),
      "height": number (int 6..112),
      "pivotX": number (0..1),
      "pivotY": number (0..1),
      "x": number,
      "y": number,
      "rotation": number,
      "outline": true,
      "outlineColor": "#0D0C12",
      "shapes": [
        { "op": "pixels", "x": 1, "y": 1, "rows": ["..aa.."], "palette": { "a": "#DC2626" } },
        { "op": "rect", "x": 2, "y": 2, "w": 8, "h": 4, "color": "#DC2626" },
        { "op": "ellipse", "cx": 6, "cy": 6, "rx": 4, "ry": 4, "hollow": true, "thickness": 2, "color": "#1E293B" },
        { "op": "line", "x1": 2, "y1": 6, "x2": 10, "y2": 6, "width": 1, "color": "#CBD5E1" },
        { "op": "poly", "points": [[2, 2], [10, 2], [8, 8], [4, 8]], "color": "#EF4444" }
      ],
      "motion": { "type": "static"|"spin"|"oscillate"|"pedal_orbit"|"flap"|"follow_character_bone", "speed": number, "amplitude": number, "radiusX": number, "radiusY": number, "phase": number, "boneId": string } (optional),
      "ikGrips": [{ "chain": "left_arm"|"right_arm"|"left_leg"|"right_leg", "offsetX": number, "offsetY": number, "weight": 1 }] (optional)
    }
  ]
}`;

export type OpenAIGatewayTransport = (params: {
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

export interface OpenAIServerProviderConfig {
  apiKey?: string;
  textModel?: string;
  rigModel?: string;
  usageTracker: UsageTracker;
  gatewayTransport?: OpenAIGatewayTransport;
}

export class OpenAIServerProvider implements AIProvider {
  public readonly providerName = 'openai';
  private apiKey: string;
  private textModel: string;
  private rigModel: string;
  private usageTracker: UsageTracker;
  private gatewayTransport?: OpenAIGatewayTransport;

  constructor(config: OpenAIServerProviderConfig) {
    this.apiKey = config.apiKey ?? process.env.OPENAI_API_KEY ?? '';
    this.textModel = config.textModel ?? process.env.OPENAI_MODEL ?? 'gpt-4o-mini';
    this.rigModel = config.rigModel ?? process.env.OPENAI_RIG_MODEL ?? 'gpt-4o';
    this.usageTracker = config.usageTracker;
    this.gatewayTransport = config.gatewayTransport;
  }

  public isConfigured(): boolean {
    if (this.gatewayTransport) return true;
    return this.apiKey.trim().length > 0;
  }

  public getConfiguredModels(): { textModel: string; imageModel: string } {
    return {
      textModel: this.textModel,
      imageModel: 'live-pixel-rig-synthesizer',
    };
  }

  private resolveModelOverride(requested: string | undefined, fallback: string): string {
    const trimmed = typeof requested === 'string' ? requested.trim() : '';
    if (!trimmed || !/^[a-zA-Z0-9._:/-]{2,80}$/.test(trimmed)) {
      return fallback;
    }
    return trimmed;
  }

  private resolveRigModel(requested: string | undefined): string {
    return this.resolveModelOverride(requested, this.rigModel);
  }

  private supportsCustomTemperature(model: string): boolean {
    return !/^(o\d|gpt-5|gpt-6)/i.test(model);
  }

  public async listAvailableModels(): Promise<string[]> {
    if (!this.isConfigured()) return [];
    try {
      const client = this.getClient();
      if (!client) return [];
      const page = await client.models.list();
      const ids: string[] = [];
      for await (const m of page) {
        if (m && typeof m.id === 'string') {
          ids.push(m.id);
        }
      }
      return ids;
    } catch {
      return [];
    }
  }

  private getClient(): OpenAI | null {
    if (this.gatewayTransport) return null;
    if (!this.isConfigured()) {
      throw new Error(
        'OPENAI_API_KEY is not configured on the server. Set OPENAI_API_KEY in your environment or AI Studio Secrets to use live AI generation.'
      );
    }
    return new OpenAI({ fetch: openaiFetch, apiKey: this.apiKey });
  }

  private async runChatCompletion(
    client: OpenAI | null,
    params: {
      model: string;
      messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      temperature?: number;
    }
  ): Promise<{
    model: string;
    choices: Array<{ message: { content: string | null } }>;
    usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
  }> {
    if (this.gatewayTransport) {
      const res = await this.gatewayTransport({
        model: params.model,
        messages: params.messages,
        temperature: params.temperature,
        jsonMode: true,
      });
      return {
        model: res.model,
        choices: [{ message: { content: res.text } }],
        usage: {
          prompt_tokens: res.promptTokens,
          completion_tokens: res.completionTokens,
          total_tokens: res.totalTokens,
        },
      };
    }
    const completion = await client!.chat.completions.create({
      model: params.model,
      response_format: { type: 'json_object' },
      ...(params.temperature !== undefined && this.supportsCustomTemperature(params.model)
        ? { temperature: params.temperature }
        : {}),
      messages: params.messages,
    });
    return {
      model: completion.model || params.model,
      choices: [{ message: { content: completion.choices[0]?.message?.content ?? '' } }],
      usage: {
        prompt_tokens: completion.usage?.prompt_tokens ?? 0,
        completion_tokens: completion.usage?.completion_tokens ?? 0,
        total_tokens:
          completion.usage?.total_tokens ??
          (completion.usage?.prompt_tokens ?? 0) + (completion.usage?.completion_tokens ?? 0),
      },
    };
  }

  public async interpretPrompt(request: AIInterpretRequest): Promise<AIInterpretResponse> {
    const client = this.getClient();
    this.usageTracker.startTask(request.taskId, request.prompt);

    const stateSummary = JSON.stringify({
      role: request.currentState.role,
      expression: request.currentState.expression,
      outfit: request.currentState.outfit
        ? {
            name: request.currentState.outfit.name,
            primaryColor: request.currentState.outfit.primaryColor,
            styleTag: request.currentState.outfit.styleTag,
          }
        : null,
      accessories: request.currentState.accessories.map((a) => a.name),
      objects: request.currentState.objects.map((o) => ({ name: o.name, socket: o.socket })),
      scene: request.currentState.scene?.name ?? null,
    });

    const activeModel = this.resolveModelOverride(request.model, this.textModel);
    let rawJsonText = '';
    const opStart = Date.now();
    try {
      const completion = await this.runChatCompletion(client, {
        model: activeModel,
        temperature: request.freshRegenerate ? 0.72 : 0.45,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: `Current Character State:\n${stateSummary}\n\nUser Instruction:\n"${request.prompt}"\n\nGeneration Nonce: ${request.variationNonce || request.taskId}${request.freshRegenerate ? '\nFRESH REBUILD REQUIRED: Ignore any cached intuition and design a brand-new complete character look (fresh outfit cut/accent details, fresh accessories, fresh object design, and expressive pose) strictly honoring the user instruction.' : ''}`,
          },
        ],
      });

      const actualModel = completion.model || activeModel;
      const inputTokens = completion.usage?.prompt_tokens ?? 0;
      const outputTokens = completion.usage?.completion_tokens ?? 0;
      const totalTokens = completion.usage?.total_tokens ?? inputTokens + outputTokens;

      this.usageTracker.recordTextOperation({
        id: `${request.taskId}_motion_planning`,
        taskId: request.taskId,
        operation: 'motion_planning',
        label: 'Prompt & Motion Planning',
        model: actualModel,
        status: 'success',
        inputTokens,
        outputTokens,
        totalTokens,
        durationMs: Math.max(1, Date.now() - opStart),
      });

      rawJsonText = completion.choices[0]?.message?.content ?? '';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OpenAI planning request failed';
      this.usageTracker.recordTextOperation({
        id: `${request.taskId}_motion_planning_failed`,
        taskId: request.taskId,
        operation: 'motion_planning',
        label: 'Prompt & Motion Planning (Failed)',
        model: activeModel,
        status: 'failed',
        inputTokens: 0,
        outputTokens: 0,
        durationMs: Math.max(1, Date.now() - opStart),
        errorMessage: msg,
      });
      throw new Error(`OpenAI Planning Error: ${msg}`);
    }

    let parsedJson: unknown;
    try {
      const cleanJson = rawJsonText
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '');
      parsedJson = JSON.parse(cleanJson);
    } catch {
      throw new Error('OpenAI returned malformed JSON for the motion/asset plan.');
    }

    const validated = AIInterpretationResultSchema.safeParse(normalizeAIPlanPayload(parsedJson, request.prompt));
    if (!validated.success) {
      throw new Error(
        `OpenAI plan failed schema validation: ${validated.error.issues.map((i) => i.message).join('; ')}`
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
          this.synthesizeArticulatedPixelAsset(client, {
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
            freshRegenerate: request.freshRegenerate,
          }, `obj_${i}`).then((synth) => {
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
          this.synthesizeArticulatedPixelAsset(client, {
            taskId: request.taskId,
            category: 'accessory',
            name: acc.name,
            imagePrompt: `${acc.description} (socket: ${acc.socket}, color: ${acc.primaryColor ?? 'natural'})`,
            model: request.model,
            description: acc.description,
            socket: acc.socket,
            physicsMode: 'attached',
            primaryColor: acc.primaryColor,
            freshRegenerate: request.freshRegenerate,
          }, `acc_${i}`).then((synth) => {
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
    const client = this.getClient();
    this.usageTracker.startTask(request.taskId, `Plan spatial manifest ${request.category}: ${request.name}`);
    const socket = request.socket ?? 'ground_front';
    const { manifest, manifestSource, manifestDiagnostic } = await this.authorStage1Manifest(
      client,
      request,
      socket,
      `plan_${Date.now()}`
    );
    return {
      manifest,
      manifestSource,
      manifestDiagnostic,
      usageSummary: this.usageTracker.getTaskSummary(request.taskId),
    };
  }

  public async generateAssetImage(request: AIAssetGenerateRequest): Promise<AIAssetGenerateResponse> {
    const client = this.getClient();
    this.usageTracker.startTask(request.taskId, `Synthesize rigged pixel ${request.category}: ${request.name}`);

    const { articulatedAsset, manifest, manifestSource, manifestDiagnostic } = await this.synthesizeArticulatedPixelAsset(
      client,
      request,
      `rig_${Date.now()}`
    );

    return {
      taskId: request.taskId,
      articulatedAsset,
      manifest,
      manifestSource,
      manifestDiagnostic,
      usageSummary: this.usageTracker.getTaskSummary(request.taskId),
    };
  }

  public async planVFXManifest(prompt: string, model?: string): Promise<import('../../shared-types/src/index').VFXManifest> {
    const list = await this.planVFXManifests(prompt, model);
    return list[0];
  }

  public async planVFXManifests(prompt: string, model?: string): Promise<import('../../shared-types/src/index').VFXManifest[]> {
    const client = this.getClient();
    const { inferVFXManifestFromText } = await import('./AssetManifestCompiler');
    const fallback = inferVFXManifestFromText(prompt);
    const activeModel = this.resolveModelOverride(model, this.textModel);
    const completion = await this.runChatCompletion(client, {
      model: activeModel,
      temperature: 0.55,
      messages: [
        {
          role: 'system',
          content: `You are a real-time 2D pixel-art VFX designer. ALWAYS design custom animated effects dynamically from scratch for the prompt!
If the prompt asks for MULTIPLE combined effects (e.g. "snow and falling apples", "lightning + rain", "fire and sparkles", "بارش برف و سیب", "موز و قلب"), output ONE distinct entry per requested effect in "effects" (1..4 items).
Output STRICT JSON:
{
  "effects": [
    {
      "name": string,
      "category": "combat"|"movement"|"environment"|"reaction",
      "kind": "muzzle_flash"|"bullet_trail"|"impact_spark"|"explosion"|"smoke"|"flame"|"energy_blast"|"magic_burst"|"shockwave"|"debris"|"dust_cloud"|"jump_impact"|"water_splash"|"footstep"|"rain"|"snow"|"wind"|"floating_particles"|"glow"|"lightning"|"heart"|"anger"|"sweat_drop"|"surprise"|"star"|"music_notes"|"sound_wave"|"confetti"|"leaves"|"petals"|"coins"|"bubbles"|"custom_sprite",
      "layer": "behind_character"|"with_socket"|"in_front_of_character"|"scene_foreground",
      "anchorSocket": "mouth_target"|"right_hand_grip"|"left_hand_grip"|"head_top"|"chest_center"|"eyes_bridge"|"ground_front"|"scene_foreground",
      "spawnMode": "burst"|"sky_rain"|"rise_up"|"swirl"|"stream"|"flash",
      "continuous": boolean,
      "durationMs": number (400..8000; use 4800..6500 for sky_rain/ambient),
      "intensity": number (0.5..2.0),
      "scale": number (0.8..2.4; use 1.5..2.1 for pixel sprites),
      "particleCount": number (8..60),
      "primaryColor": "#rrggbb",
      "secondaryColor": "#rrggbb",
      "glowColor": "#rrggbb",
      "physics": {
        "gravity": number (-0.4..0.8),
        "speed": number (0.8..12),
        "spread": number (0.3..4.0),
        "bounce": boolean,
        "friction": number (0.85..1),
        "flutter": number (0..80; 28..60 for leaves/petals/snow/feathers/confetti)
      },
      "pixelFrames": [{ "rows": string[], "durationRatio": 1 }],
      "pixelPalette": { "a": "#rrggbb", ... },
      "description": string
    }
  ]
}
CRITICAL RULES:
- For ANY effect falling from the sky (bananas/موز, apples/سیب, autumn leaves/برگ پاییزی, stars/ستاره, coins/سکه, petals/گلبرگ, gems, snow/برف, rain/بارون, hearts/قلب): set spawnMode="sky_rain", continuous=true, layer="scene_foreground", anchorSocket="scene_foreground", durationMs=5000..6500.
- For rising effects (bubbles, flames, smoke, music notes, kiss hearts): set spawnMode="rise_up", continuous=true.
- For lightning/thunder/electric strikes (رعدوبرق/برق): set kind="lightning", spawnMode="flash", continuous=false, layer="scene_foreground".
- ALWAYS craft an unmistakable 8x8 to 12x12 multi-color pixel sprite inside "pixelFrames[0].rows" ("." transparent, 3-5 rich shaded hex colors in "pixelPalette" including specular #FFFFFF or bright highlight + dark shade + distinct silhouette — NEVER a monochrome blob or circle!). Use kind="custom_sprite" for concrete objects or unique effects.`,
        },
        { role: 'user', content: `Generate live 2D pixel-art VFX manifest(s) for: "${prompt}"` },
      ],
    });
    const raw = (completion.choices[0]?.message?.content ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return sanitizeVFXManifestListFromAI(parsed, prompt);
    } catch {
      return [fallback];
    }
  }

  private async customizeCompiledSpecWithAI(
    client: OpenAI | null,
    request: AIAssetGenerateRequest,
    baseSpec: ArticulatedAssetSpec,
    opSuffix: string
  ): Promise<{ spec: ArticulatedAssetSpec; overlayCount: number; extraPartCount: number }> {
    const activeModel = this.resolveModelOverride(request.model, this.textModel);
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
      const completion = await this.runChatCompletion(client, {
        model: activeModel,
        temperature: 0.45,
        messages: [
          {
            role: 'system',
            content: `You are a pixel-art detail customizer upgrading a solid multi-layer rigged base asset.
Output STRICT JSON with ONLY unique requested visual details & attachments (NEVER redraw the entire body or cover windows/wheels/faces/logos!):
{
  "overlays": [
    {
      "partId": "<exact existing part id>",
      "shapes": [
        { "op": "rect", "x": int, "y": int, "w": int, "h": int, "color": "#rrggbb" },
        { "op": "ellipse", "cx": int, "cy": int, "rx": int, "ry": int, "color": "#rrggbb" },
        { "op": "line", "x1": int, "y1": int, "x2": int, "y2": int, "width": 1..2, "color": "#rrggbb" },
        { "op": "poly", "points": [[x,y],...], "color": "#rrggbb" },
        { "op": "pixels", "x": int, "y": int, "rows": ["..aa.."], "palette": { "a": "#rrggbb" } }
      ]
    }
  ],
  "extraParts": [
    {
      "id": "snake_case_name",
      "layer": "behind_character"|"between_legs"|"with_socket"|"in_front_of_character",
      "width": int (8..48),
      "height": int (8..32),
      "pivotX": 0.5,
      "pivotY": 0.5,
      "x": int,
      "y": int,
      "shapes": [ /* 3..10 layered shapes strictly inside [1..width-2, 1..height-2] */ ]
    }
  ]
}
RULES:
1. Keep every overlay shape strictly inside [1..part.width-2, 1..part.height-2] using the exact part dimensions given.
2. Add DISTINCT custom details requested by the user (e.g., hood flames, racing stripes, custom text-like stripe accents, glowing neon underglow/trim, police siren bar, roof rack, cargo crate, spoiler, horns, exhaust pipes, scratches/weathering, stickers, runes, ribbons, pins, patches, emblem accents).
3. If the user asks for something brand new attached to the object (e.g., roof rack, siren light, spoiler, antennas, horns, wing decal, basket), place it cleanly as 1-2 compact "extraParts" relative to the part positions (front-facing symmetry around x=0!).
4. Even for simple prompts, add 3-6 crisp unique micro-details (trim lines, shading accents, custom badge/stripe) so no two generations look identical.`,
          },
          {
            role: 'user',
            content: `Base asset: "${baseSpec.name}" (${request.category})
User request: "${rawUserRequest}"
Base parts (do NOT remove or replace them): ${JSON.stringify(partsSummary)}`,
          },
        ],
      });

      const actualModel = completion.model || activeModel;
      const inputTokens = completion.usage?.prompt_tokens ?? 0;
      const outputTokens = completion.usage?.completion_tokens ?? 0;
      this.usageTracker.recordTextOperation({
        id: `${request.taskId}_${opSuffix}_customize`,
        taskId: request.taskId,
        operation: request.category === 'object' ? 'object_generation' : 'asset_generation',
        label: `Live Detail Pass: ${request.name}`,
        model: actualModel,
        status: 'success',
        inputTokens,
        outputTokens,
        totalTokens: completion.usage?.total_tokens ?? inputTokens + outputTokens,
        durationMs: Math.max(1, Date.now() - start),
      });

      const raw = (completion.choices[0]?.message?.content ?? '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '');
      const parsed = JSON.parse(raw) as AssetCustomizationPatch;
      return applyAssetCustomizationPatch(baseSpec, parsed);
    } catch {
      return { spec: baseSpec, overlayCount: 0, extraPartCount: 0 };
    }
  }

  private async authorStage1Manifest(
    client: OpenAI | null,
    request: AIAssetGenerateRequest,
    socket: string,
    opSuffix: string
  ): Promise<{
    manifest: AssetSpatialManifest;
    manifestSource: 'ai' | 'fallback';
    manifestDiagnostic: string;
  }> {
    let rawManifestJson: unknown = null;
    let manifestSource: 'ai' | 'fallback' = 'fallback';
    let manifestDiagnostic = 'Stage-1 AI manifest call did not return valid JSON; synthesized inferred fallback manifest.';
    let lastManifestError = '';

    const stage1Model = this.resolveModelOverride(request.model, this.textModel);

    for (let mAttempt = 0; mAttempt < 2; mAttempt++) {
      const manifestStart = Date.now();
      try {
        const manifestCompletion = await this.runChatCompletion(client, {
          model: stage1Model,
          temperature: mAttempt === 0 ? (request.freshRegenerate ? 0.55 : 0.3) : 0.65,
          messages: [
            { role: 'system', content: ASSET_MANIFEST_PROMPT },
            {
              role: 'user',
              content: `Author a complete front-facing (از روبرو) AssetSpatialManifest for:\n- Item: "${request.name}"\n- Category: ${request.category}\n- Socket: ${socket}\n- PhysicsMode: ${request.physicsMode ?? 'ground'}\n- CurrentAction: ${request.currentAction ?? 'none'}${request.primaryColor ? `\n- RequestedPrimaryColorHex: ${request.primaryColor}` : ''}${request.secondaryColor ? `\n- RequestedSecondaryColorHex: ${request.secondaryColor}` : ''}${request.sceneContext ? `\n- MultiItemSceneContext: ${request.sceneContext}` : ''}\n- FreshBuildId: ${request.taskId}\n- Description: ${request.description || request.imagePrompt}${mAttempt > 0 ? `\nREPAIR NOTE: Previous JSON failed (${lastManifestError}). Return ONLY strict valid JSON.` : ''}`,
            },
          ],
        });

        const actualModel = manifestCompletion.model || stage1Model;
        const inputTokens = manifestCompletion.usage?.prompt_tokens ?? 0;
        const outputTokens = manifestCompletion.usage?.completion_tokens ?? 0;
        this.usageTracker.recordTextOperation({
          id: `${request.taskId}_${opSuffix}_manifest_${mAttempt}`,
          taskId: request.taskId,
          operation: request.category === 'object' ? 'object_generation' : 'asset_generation',
          label: `Spatial Manifest${mAttempt > 0 ? ' (Retry)' : ''}: ${request.name}`,
          model: actualModel,
          status: 'success',
          inputTokens,
          outputTokens,
          totalTokens: manifestCompletion.usage?.total_tokens ?? inputTokens + outputTokens,
          durationMs: Math.max(1, Date.now() - manifestStart),
        });

        const rawManifestText = (manifestCompletion.choices[0]?.message?.content ?? '')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
        const parsed = JSON.parse(rawManifestText);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          rawManifestJson = parsed;
          manifestSource = 'ai';
          manifestDiagnostic = `Real-time OpenAI Stage-1 manifest authored (${actualModel}).`;
          break;
        }
        lastManifestError = 'Parsed manifest was not a JSON object';
      } catch (err) {
        lastManifestError = err instanceof Error ? err.message : 'Manifest request failed';
        this.usageTracker.recordTextOperation({
          id: `${request.taskId}_${opSuffix}_manifest_fail_${mAttempt}`,
          taskId: request.taskId,
          operation: request.category === 'object' ? 'object_generation' : 'asset_generation',
          label: `Spatial Manifest (Failed): ${request.name}`,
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

    const normalized = normalizeAssetSpatialManifest(rawManifestJson, {
      name: request.name,
      category: request.category,
      description: request.description || request.imagePrompt,
      socket,
      physicsMode: request.physicsMode,
      primaryColor: request.primaryColor,
      secondaryColor: request.secondaryColor,
    });

    if (!normalized) {
      throw new Error(`Failed to normalize Stage-1 manifest for "${request.name}".`);
    }

    return { manifest: normalized, manifestSource, manifestDiagnostic };
  }

  private async synthesizeArticulatedPixelAsset(
    client: OpenAI | null,
    request: AIAssetGenerateRequest,
    opSuffix: string
  ): Promise<{
    articulatedAsset: ArticulatedAssetSpec;
    manifest?: AssetSpatialManifest;
    manifestSource: 'ai' | 'fallback';
    manifestDiagnostic: string;
  }> {
    const requestedSocket = request.manifest?.socket ?? request.socket ?? 'ground_front';
    const socket = requestedSocket;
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
      const stage1 = await this.authorStage1Manifest(client, request, socket, opSuffix);
      manifest = stage1.manifest;
      manifestSource = stage1.manifestSource;
      manifestDiagnostic = stage1.manifestDiagnostic;
    }

    // Compile ALL recognized archetypes (vehicles, furniture, wings, neckwear, fire extinguisher, toolbelt, fruits,
    // dishes, eyewear, gadgets, balls, tools) through compileManifestToArticulatedSpec so every recognized item
    // shares the same crisp, symmetric, multi-layer cel-shaded pixel-art pipeline unless user edited the manifest!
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

    // Always synthesize shape geometry 100% LIVE via Stage-2 AI (zero caching & zero pre-built template bypasses).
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
            const customized = await this.customizeCompiledSpecWithAI(
              client,
              request,
              sanitizedCompiled,
              opSuffix
            );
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
            articulatedAsset: finalAsset,
            manifest: compiledManifest,
            manifestSource,
            manifestDiagnostic: `${manifestDiagnostic} Compiled with crisp multi-layer pixel-art architecture (${resolvedArchetype})${appliedOverlayNote}`,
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
Build 4..12 crisp layered cel-shaded shapes inside [1..width-2, 1..height-2] for EACH part in the blueprint (collar, lapels, buttons, inner shirt/tie, stripes, pockets, laces, trims)!`
        : request.category === 'environment'
          ? `LAYERED PIXEL BACKGROUND: anchorMode="ground", defaultScale=1. Build 3..6 wide panoramic scenery parts spanning x=-220..+220, y=-220..+120, width=72..112, height=36..112, pivotX=0.5, pivotY=0.5. Put sky, horizon, buildings/trees/mountains, and floor/road on layer="behind_character", and optional edge props on layer="in_front_of_character". Every panel must have 6..18 rich pixel-art shapes (highlights, shadows, lit windows, stars, clouds, foliage, textures)!`
          : isWingSocket
            ? `BACK WINGS: anchorMode="socket", MUST use layer="behind_character" on both "left_wing" (x:-18, y:-8, width:66, height:56, pivotX:0.91, pivotY:0.42) and "right_wing" (x:18, y:-8, width:66, height:56, pivotX:0.09, pivotY:0.42) with wide arched multi-tier feather layers spanning [1..64, 1..54] and "flap" motion.`
            : isHandSocket
              ? `HANDHELD PROP: anchorMode="socket", layer="with_socket", part x=0, y=0, compact width 16..28 texels (max 24x44 for guitars/swords), height 18..32 texels, pivotX=0.5, pivotY=0.72. COMBINE casing/body + screen/buttons/strings/lens into ONE cohesive multi-layered part (4..14 layered poly/rect/ellipse/line primitives filling [1..width-2, 1..height-2]), with handle/stem at BOTTOM rows and hero face/display/head at TOP/CENTER rows.`
              : isHeadTop
                ? `HEADWEAR ACCESSORY: anchorMode="socket", layer="with_socket", part x=0, y=0, width 26..36 texels, height 14..20 texels, pivotX=0.5, pivotY=0.90, with solid bottom rim near (height - 2) so it sits flush on Gurilai's head.`
                : socket === 'eyes_bridge'
                  ? `EYEWEAR ACCESSORY: anchorMode="socket", layer="with_socket", ONE cohesive part at x=0, y=0, width 30..38 texels, height 10..16 texels, pivotX=0.5, pivotY=0.5. NEVER draw a single full-width solid rect/poly box across the lenses — build TWO SEPARATE left & right lenses leaving an empty nose gap at bottom-center! Draw lens fills FIRST, hollow:true rims ON TOP, plus bridge/temples/#FFFFFF glint. MATCH EXACT STYLE: dark opaque tinted lenses ONLY for sunglasses; CLEAR pale glass lenses (#E0F2FE/#BAE6FD) with thin hollow:true rims (round/rectangular/oval/half-rim/cat-eye) for reading/optical/prescription glasses; dual brow bar + teardrops for aviator; custom sculpted silhouette for heart/star/VR/ski/safety goggles!`
                  : socket === 'waist'
                    ? `WAIST ACCESSORY: anchorMode="socket", layer="with_socket", part x=0, y=0, width 36..44 texels, height 12..18 texels, pivotX=0.5, pivotY=0.5 with horizontal strap, buckle & pouches.`
                    : socket === 'neck'
                      ? `NECKWEAR ACCESSORY: anchorMode="socket", layer="with_socket", part x=0, y=0, width 28..36 texels, height 18..26 texels, pivotX=0.5, pivotY:0.16 so collar wraps neck and tails drape downward.`
                      : socket === 'left_wrist' || socket === 'right_wrist'
                        ? `WRIST ACCESSORY: anchorMode="socket", layer="with_socket", part x=0, y=0, width 12..18 texels, height 10..16 texels, pivotX=0.5, pivotY:0.5.`
                        : request.category === 'accessory' || socket === 'chest_center'
                          ? `anchorMode="socket" with layer="with_socket" (part x/y near 0,0)`
                          : `STRICT FRONT-FACING HERO ASSET (از روبرو, symmetrical around x=0 — NEVER side-view profile!): anchorMode="${manifest.anchorMode}", sized accurately to Gurilai (~300px tall gorilla), multi-layer depth (behind_character, between_legs, in_front_of_character).`;

    const manifestBlock = `\nFOLLOW THIS APPROVED STAGE-1 SPATIAL MANIFEST EXACTLY (every part in partsBlueprint, palette colors, shapeProfile, detailFeatures, frontViewNotes & structuralSummary):\n${JSON.stringify(manifest, null, 2)}`;

    const baseUserPrompt = `Synthesize a FRESH, UNIQUE, crisp, multi-part rigged pixel-art ArticulatedAssetSpec for:
- Item: "${manifest.itemName || request.name}"
- Original User Request: "${request.imagePrompt || request.description}"
- Additional Description: "${request.description || ''}"
- Category: ${request.category}
- Socket: ${socket}
- PhysicsMode: ${manifest.physicsMode ?? request.physicsMode ?? 'ground'}
- CurrentAction: ${request.currentAction ?? 'none'}
- Attachment Hint: ${anchorHint}
${manifestBlock}

Requirements:
1. USE CRISP SVG ILLUSTRATIONS ("svg") AS YOUR PRIMARY GEOMETRY FOR EVERY PART:
   - Author an expressive, well-proportioned "svg": "<svg viewBox=\"0 0 W H\">...</svg>" matching each part width (W) and height (H), with solid hex fill / stroke, shading highlights (#FFFFFF glints), shadows, and fine details inside [1..W-2, 1..H-2]. Leave "shapes": [] (or add crisp "line"/"rect" accents).
   - Never use url(#...) gradients inside <svg>; always use solid hex fills!
2. STRICT DETAIL & SILHOUETTE FIDELITY (ZERO GENERIC TEMPLATES):
   - Draw the EXACT requested item subtype and geometry! For example:
     * Reading/optical glasses (عینک مطالعه/طبی) = CLEAR pale sky-blue glass lenses (#E0F2FE/#BAE6FD) + thin stroke rims + delicate bridge + nose pads; Sunglasses (عینک آفتابی) = dark tinted lenses + thicker frame; Aviator (خلبانی) = thin dual brow bar + teardrop <path> lenses; Round/Square/Cat-eye/Heart = exact lens shape with open transparent nose gap at bottom-center!
     * Electric/Acoustic Guitar (گیتار) = curvy double-cutaway or acoustic waisted body <path>, rosewood fretboard neck rising cleanly into headstock + tuning pegs, bridge, pickups, and strings inside ONE cohesive upright SVG (24x42, pivotX: 0.5, pivotY: 0.72)!
     * Judge wig (کلاه گیس قاضی) = white/cream (#F1F5F9/#E2E8F0) stacked horizontal powdered curls draping smoothly down BOTH sides of the face (transparent opening at face center!).
     * Brand logos/emblems: BMW = circular blue/white 4-quadrant roundel & twin kidney grille; Mercedes-Benz = circular chrome 3-pointed star; Audi = 4 interlocking rings. NEVER swap or omit logos!
     * Camera viewpoint: "open laptop from the back" / "لپ‌تاپ باز از پشت" MUST show the closed rear lid shell, centered brand logo, hinge bar & cooling vents — NOT the front screen or keyboard!
     * Character masks: Batman cowl = tall pointed bat ears + angular sharp eye slits + dark sculpted brow; Joker mask = stark white painted face + wide curved red grin + arched brows + wild green hair tufts — NEVER a plain oval/rectangle with a color swap!
     * Hand-attached IV/serum ("سرم به دستش وصل"): draw the clear fluid bag, liquid level line, drip chamber, AND curved IV tube connecting straight down into the hand/wrist pivot!
3. COHESIVE PART RULE: For accessories & handheld props, merge static sub-components into ONE cohesive part with an expressive multi-layer "svg" covering [1..width-2, 1..height-2]. For "outfit" emit one SVG-textured part per garment bone slot (torso, left_arm, right_arm, etc.). For "environment" emit 3..6 wide SVG scenic panels covering sky, horizon, midground structures, and ground.
4. Inside shapes & svg: (0,0) is TOP-LEFT, +Y is DOWN. Match Gurilai 3x pixel scale (shoulder width ~38 texels, body height ~105 texels). Include "motion" / "ikGrips" when interactive.`;

    const stage2Model = this.resolveRigModel(request.model);
    let lastReason = 'Synthesis returned invalid structure';

    // STAGE 2: Synthesize crisp layered pixel geometry guided by the Stage 1 Manifest
    for (let attempt = 0; attempt < 2; attempt++) {
      const userPrompt =
        attempt === 0
          ? baseUserPrompt
          : `${baseUserPrompt}\n\nIMPORTANT REPAIR NOTE: Your previous attempt was rejected because: ${lastReason}. You MUST author a crisp, multi-element "<svg viewBox='0 0 W H'>" illustration on each part using solid hex fills/strokes (silhouette base, highlights, shadow strip, recognizable interior details) spanning [1..W-2, 1..H-2] — NEVER empty SVGs, gradients, or 1-shape blobs!`;

      const opStart = Date.now();
      let raw = '';
      let actualStage2Model = stage2Model;
      try {
        const completion = await this.runChatCompletion(client, {
          model: stage2Model,
          temperature: attempt === 0 ? 0.52 : 0.65,
          messages: [
            { role: 'system', content: PIXEL_RIG_SYNTHESIZER_PROMPT },
            { role: 'user', content: userPrompt },
          ],
        });

        actualStage2Model = completion.model || stage2Model;
        const inputTokens = completion.usage?.prompt_tokens ?? 0;
        const outputTokens = completion.usage?.completion_tokens ?? 0;
        this.usageTracker.recordTextOperation({
          id: `${request.taskId}_${opSuffix}_${attempt}`,
          taskId: request.taskId,
          operation: request.category === 'object' ? 'object_generation' : 'asset_generation',
          label:
            attempt === 0
              ? `Rigged Pixel Synthesis: ${request.name}`
              : `Rigged Pixel Synthesis (Refine): ${request.name}`,
          model: actualStage2Model,
          status: 'success',
          inputTokens,
          outputTokens,
          totalTokens: completion.usage?.total_tokens ?? inputTokens + outputTokens,
          durationMs: Math.max(1, Date.now() - opStart),
        });

        raw = (completion.choices[0]?.message?.content ?? '')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Rig synthesis request failed';
        this.usageTracker.recordTextOperation({
          id: `${request.taskId}_${opSuffix}_${attempt}_failed`,
          taskId: request.taskId,
          operation: request.category === 'object' ? 'object_generation' : 'asset_generation',
          label: `Rigged Pixel Synthesis: ${request.name} (Failed)`,
          model: stage2Model,
          status: 'failed',
          inputTokens: 0,
          outputTokens: 0,
          durationMs: Math.max(1, Date.now() - opStart),
          errorMessage: msg,
        });
        lastReason = msg;
        continue;
      }

      try {
        const parsed = JSON.parse(raw);
        const hydrated = hydrateSpecSvgParts(parsed);
        const sanitized = sanitizeArticulatedAssetSpec(hydrated);
        if (!sanitized) {
          lastReason = 'Missing valid svg or parts/shapes array';
          continue;
        }
        if (isArticulatedSpecDegenerate(sanitized)) {
          lastReason = 'Shape was degenerate (undersized/empty without rich pixel detail)';
          continue;
        }
        const riggedSpec = enforceRiggedAssetConsistency(sanitized, {
          category: request.category,
          socket,
          name: manifest.itemName || request.name,
        });
        return {
          articulatedAsset: riggedSpec,
          manifest,
          manifestSource,
          manifestDiagnostic: `${manifestDiagnostic} Live pixel-art shape synthesized by Stage-2 AI (${actualStage2Model}).`,
        };
      } catch (err) {
        lastReason = err instanceof Error ? err.message : 'Malformed JSON';
      }
    }

    // Emergency last-resort fallback ONLY if Stage-2 AI synthesis failed twice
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
          articulatedAsset: riggedFallback,
          manifest,
          manifestSource,
          manifestDiagnostic: `${manifestDiagnostic} Compiled emergency fallback after Stage-2 failed (${lastReason}).`,
        };
      }
    }

    throw new Error(`Live pixel-rig synthesis failed for "${request.name}": ${lastReason}`);
  }
}
