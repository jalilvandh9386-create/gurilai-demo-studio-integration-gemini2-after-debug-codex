import {
  ASSET_MANIFEST_ARCHETYPES,
  ASSET_PART_SHAPE_PROFILES,
  ATTACHMENT_SOCKETS,
  AssetSpatialManifestSchema,
  type ArticulatedAssetPart,
  type ArticulatedAssetSpec,
  type AssetManifestArchetype,
  type AssetPartShapeProfile,
  type AssetPixelShapeOp,
  type AssetSpatialManifest,
  type AttachmentSocketId,
  type BoneId,
  type VFXKind,
  type VFXManifest,
} from '../../shared-types/src/index';

export const SKELETAL_COUPLED_ARCHETYPES = new Set<AssetManifestArchetype>([
  'car',
  'truck',
  'ambulance',
  'train',
  'airplane',
  'helicopter',
  'bicycle',
  'motorcycle',
  'boat',
  'rocket',
  'desk',
  'table',
  'chair',
  'sofa',
  'throne',
  'piano',
  'wings_angel',
  'wings_bird',
  'wings_dragon',
  'wings_mechanical',
  'neck_scarf',
]);

export function isSkeletalCoupledArchetype(archetype: AssetManifestArchetype): boolean {
  return SKELETAL_COUPLED_ARCHETYPES.has(archetype);
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanHex(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const t = val.trim();
  return /^#[0-9a-fA-F]{6}$/.test(t) ? t : fallback;
}

export function tintHex(hex: string, amount: number): string {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : 'DC2626';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const shift = (c: number) =>
    amount >= 0
      ? Math.round(c + (255 - c) * amount)
      : Math.round(c * (1 + amount));
  const toHex = (c: number) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, '0');
  return `#${toHex(shift(r))}${toHex(shift(g))}${toHex(shift(b))}`;
}

function matchArchetypePatterns(
  text: string,
  nameLower: string,
  socket: string
): AssetManifestArchetype {
  if (/\b(helicopter|chopper)\b/.test(text) || /هلیکوپتر|بالگرد/.test(text)) return 'helicopter';
  if (
    /\b(airplane|aeroplane|aircraft|biplane|airliner|plane|jet)\b/.test(text) ||
    /هواپیما|جنگنده|\bجت\b/.test(text)
  ) {
    return 'airplane';
  }
  if (/\b(rocket|spaceship|shuttle)\b/.test(text) || /موشک|راکت/.test(text)) return 'rocket';
  if (/\b(ambulance|paramedic)\b/.test(text) || /امبولانس|آمبولانس|اورژانس/.test(text)) {
    return 'ambulance';
  }
  if (
    /\b(train|locomotive|subway|metro|tram)\b/.test(text) ||
    /قطار|لوکوموتیو|مترو|واگن/.test(text)
  ) {
    return 'train';
  }
  if (/\b(fire\s*extinguisher|extinguisher)\b/.test(text) || /کپسول\s*آتش.?نشانی|کپسول\s*حریق|کپسول/.test(text)) {
    return 'fire_extinguisher';
  }
  if (/\b(water\s*hose|hose|waterpipe)\b/.test(text) || /شلنگ\s*آب|شلنگ|لوله\s*آب/.test(text)) {
    return 'water_hose';
  }
  if (
    /\b(truck|lorry|bus|van|pickup|fire\s*truck)\b/.test(text) ||
    /کامیون|وانت|اتوبوس|(?:ماشین|کامیون|خودرو)\s*آتش.?نشانی/.test(text)
  ) {
    return 'truck';
  }
  if (
    /\b(motorcycle|motorbike|scooter|vespa)\b/.test(text) ||
    /موتور|اسکوتر|وسپا/.test(text)
  ) {
    return 'motorcycle';
  }
  if (/\b(bicycle|bike|cycle)\b/.test(text) || /دوچرخه/.test(text)) return 'bicycle';
  if (/\b(boat|ship|yacht|sailboat)\b/.test(text) || /کشتی|قایق/.test(text)) return 'boat';
  if (/\b(calculator)\b/.test(text) || /ماشین\s*حساب|حسابگر/.test(text)) {
    return 'calculator';
  }
  if (
    /\b(car|automobile|sedan|convertible|sports\s*car|racecar|taxi|jeep|vehicle)\b/.test(text) ||
    /ماشین|خودرو|سواری|تاکسی|جیپ/.test(text)
  ) {
    return 'car';
  }

  if (/\b(laptop|macbook|notebook)\b/.test(text) || /لپ.?تاپ|لپتاپ|نوت.?بوک/.test(text)) {
    return 'laptop';
  }
  if (/\b(monitor|display|desktop\s*screen|computer\s*screen|tv)\b/.test(text) || /مانیتور|نمایشگر|کامپیوتر/.test(text)) {
    return 'monitor';
  }
  const isTabletopItemName = /\b(lamp|mug|cup|pad|mat|clock|plant|organizer|holder|fan|globe)\b/.test(nameLower);
  if (
    !isTabletopItemName &&
    (/\b(desk|workstation|study\s*table)\b/.test(text) || /میز\s*(کار|تحریر|کامپیوتر|اداری)/.test(text))
  ) {
    return 'desk';
  }
  if (!isTabletopItemName && (/\b(table)\b/.test(text) || /\bمیز\b|میز/.test(text))) {
    return 'table';
  }
  if (/\b(throne)\b/.test(text) || /تخت\s*سلطنت|صندلی\s*پادشاه/.test(text)) return 'throne';
  if (/\b(sofa|couch|loveseat)\b/.test(text) || /(?<!د)مبل|کاناپه/.test(text)) return 'sofa';
  if (/\b(chair|armchair|seat|stool)\b/.test(text) || /صندلی/.test(text)) return 'chair';
  if (/\b(piano|grand\s*piano|upright\s*piano)\b/.test(text) || /پیانو/.test(text)) return 'piano';
  if (/\b(guitar|ukulele)\b/.test(text) || /گیتار/.test(text)) return 'guitar';

  if (/\b(backpack|rucksack|knapsack|school\s*bag|daypack|jetpack)\b/.test(text) || /کوله\s*پشتی|کوله|کیف\s*پشتی/.test(text)) {
    return 'backpack';
  }

  if (
    socket === 'back_wings' ||
    /\b(wing|wings)\b/.test(text) ||
    (/(?:^|[\s،,.])بال(?:ها|های|‌های|[\s،,.]|$)|بال\s*(?:فرشته|اژدها|پرنده|ربات|مکانیک|آهنی)/.test(text) &&
      !/فوتبال|والیبال|بسکتبال|هندبال|بیسبال/.test(text))
  ) {
    if (/dragon|bat|demon|اژدها|خفاش/.test(text)) return 'wings_dragon';
    if (/mech|robot|cyber|آهنی|ربات|مکانیک/.test(text)) return 'wings_mechanical';
    if (/bird|eagle|hawk|parrot|پرنده|عقاب/.test(text)) return 'wings_bird';
    return 'wings_angel';
  }

  if (/\b(headphone|headphones|headset|earphone|earphones|earmuffs|airpods)\b/.test(text) || /هدفون|هدست|ایرفون|گوشی\s*موزیک/.test(text)) {
    return 'headphones';
  }
  if (/\b(wrist\s*watch|smart\s*watch|dive\s*watch|watch|timepiece)\b/.test(text) || /ساعت\s*مچی|ساعت\s*غواصی|ساعت\s*هوشمند|\bساعت\b/.test(text)) {
    return 'watch';
  }
  if (/\b(bow.?tie|bowtie)\b/.test(text) || /پاپیون/.test(text)) {
    return 'bowtie';
  }
  if (/\b(necktie|neck\s*tie|cravat)\b/.test(text) || /کراوات|کروات/.test(text)) {
    return 'necktie';
  }
  if (/\b(necklace|pendant|locket|medallion|amulet|chain\s*necklace|pearl\s*necklace)\b/.test(text) || /گردنبند|گردن\s*بند|آویز\s*گردن|مدال/.test(text)) {
    return 'necklace';
  }
  if (/\b(earring|earrings|hoop\s*earring|stud\s*earring)\b/.test(text) || /گوشواره|گوش\s*واره/.test(text)) {
    return 'earrings';
  }
  if (/\b(mask|masquerade|visor\s*mask|eye\s*mask|domino\s*mask|face\s*mask|bandit\s*mask)\b/.test(text) || /ماسک|نقاب/.test(text)) {
    return 'mask';
  }
  const isRingExcluded =
    /\b(earrings?|key\s*rings?|keyring|boxing\s*ring|steering\s*ring|ring\s*light|halo|onion\s*ring)\b|گوشواره|گوش\s*واره|جاکلیدی|جا\s*کلیدی|رینگ\s*بوکس|رینگ\s*ماشین|رینگ\s*لایت|هاله/.test(
      text
    );
  if (
    !isRingExcluded &&
    (/\b(finger\s*ring|wedding\s*ring|engagement\s*ring|signet\s*ring|diamond\s*ring|gold\s*ring|silver\s*ring|ring)\b/.test(
      text
    ) ||
      /انگشتر|حلقه\s*(?:ازدواج|نامزدی|طلا|نقره|دست|الماس|نگین)/.test(text))
  ) {
    return 'ring';
  }

  if (
    /\b(wig|judge.?s?\s*wig|barrister\s*wig|powdered\s*wig|periwig|hairpiece)\b/.test(text) ||
    /کلاه\s*گیس|کلاه‌گیس|گیس\s*قاضی|مو\s*مصنوعی/.test(text)
  ) {
    return 'wig';
  }
  if (/\b(crown|tiara|diadem)\b/.test(text) || /تاج(?!\s*گل)/.test(text)) return 'crown';
  if (/\b(halo)\b/.test(text) || /هاله/.test(text)) return 'halo';
  if (/\b(cowboy)\b/.test(text) || /کابوی/.test(text)) return 'cowboy_hat';
  if (/\b(beanie|winter\s*hat)\b/.test(text) || /بافتنی/.test(text)) return 'beanie';
  if (/\b(helmet)\b/.test(text) || /کلاه\s*ایمنی|کاسکت/.test(text)) return 'helmet';
  const isSpecializedHat =
    /\b(wizard|witch|chef|pirate|top\s*hat|graduation|mortarboard|party\s*hat|jester|sombrero|turban|hijab|scarf|headscarf|flower\s*crown|beret|fedora|bowler|fez|mitre|miter|pope|santa|pharaoh|samurai|viking|judge|barrister)\b|کلاه\s*(?:گیس|قاضی|جادوگر|جادو|شعبده|آشپز|دزد|ایمنی|کاسکت|فارغ|بافتنی|کابوی|پلیس|بوقی|تولد|مکزیکی|بابانوئل|سلطنتی|دلقک)|عمامه|روسری|مقنعه|چادر|تاج\s*گل|کلاه‌گیس/.test(
      text
    );
  if (
    !isSpecializedHat &&
    (/\b(cap|baseball\s*cap|sports\s*cap|visor\s*cap)\b/.test(text) ||
      (/\bhat\b/.test(text) && !/\b(top|wizard|witch|chef|pirate|graduation|party|cowboy|winter|santa|judge|magic)\b/.test(text)) ||
      /کلاه\s*(?:بیسبال|کپ|آفتابی|ورزشی)/.test(text) ||
      /(?:^|[\s،,.])کلاه(?:[\s،,.]|$)/.test(text))
  ) {
    return 'cap';
  }
  if (/\b(sunglass|glasses|shades)\b/.test(text) || /عینک/.test(text)) return 'sunglasses';

  const isWaistMention = /\bwaist\b|کمر/.test(text);
  if (
    !isWaistMention &&
    (socket === 'neck' ||
      /\b(neckerchief|scarf|bandana|choker)\b/.test(text) ||
      /دستمال\s*یزدی|دستمال\s*گردن|شال\s*گردن|شالگردن|چفیه|دستمال\s*دور\s*گردن/.test(text))
  ) {
    return 'neck_scarf';
  }

  if (/\b(bouquet|flowers|roses|rose)\b/.test(text) || /دسته\s*گل|دستگه\s*گل|گل\s*رز|دسته\s*گل\s*عروس|شاخه\s*گل|\bگل\b/.test(text)) {
    return 'bouquet';
  }
  // Specific Small Tools, Medical Supplies & Classroom Props
  if (/\b(syringe|needle|iv|injection|drip|infusion)\b/.test(text) || /سرم|آمپول|امپول|سرنگ|تزریق/.test(text)) return 'syringe';
  if (/\b(wrench|spanner|mechanic\s*tool)\b/.test(text) || /آچار|اچار|آچارفرانسه|اچارفرانسه|ابزار\s*مکانیک/.test(text)) return 'wrench';
  if (/\b(gun|pistol|rifle|firearm|revolver|handgun|weapon)\b/.test(text) || /تفنگ|کلت|اسلحه|پیستول/.test(text)) return 'gun';
  if (/\b(marker|pen|chalk|sharpie|highlighter)\b/.test(text) || /ماژیک|ماژیک\s*وایت\s*برد|قلم|خودکار/.test(text)) return 'marker';
  if (/\b(chalkboard|blackboard|whiteboard|classroom\s*board|easel\s*board)\b/.test(text) || /تخته\s*سیاه|تخته\s*کلاس|تخته\s*وایت\s*برد|بلک\s*برد|\bتخته\b/.test(text)) return 'chalkboard';
  if (/\b(emblem|badge|mercedes|benz|star\s*logo)\b/.test(text) || /نشان|بنز|ستاره\s*بنز|لوگو\s*بنز/.test(text) || (/\b(logo)\b|لوگو/.test(text) && !/\b(car|automobile)\b|ماشین|خودرو/.test(text))) return 'car_emblem';
  if (/\b(fire\s*extinguisher|extinguisher)\b/.test(text) || /کپسول\s*آتش.?نشانی|کپسول\s*حریق|کپسول/.test(text)) return 'fire_extinguisher';
  if (/\b(water\s*hose|hose|waterpipe)\b/.test(text) || /شلنگ\s*آب|شلنگ|لوله\s*آب/.test(text)) return 'water_hose';
  if (/\b(toolbelt|tool\s*belt|belt|utility\s*belt)\b/.test(text) || /کمربند\s*ابزار|کمربند|بند\s*کمر/.test(text)) return 'toolbelt';

  // Dishes & Tableware (checked before generic cup/glass)
  if (/\b(teapot|kettle|samovar)\b/.test(text) || /قوری|کتری|سماور/.test(text)) return 'dish_teapot';
  if (/\b(pan|frying\s*pan|skillet|wok)\b/.test(text) || /ماهیتابه|تابه|ماهی\s*تابه/.test(text)) return 'dish_pan';
  if (/\b(pot|cooking\s*pot|saucepan|cauldron)\b/.test(text) || /قابلمه|دیگ|دیگچه/.test(text)) return 'dish_pot';
  if (/\b(bowl|soup\s*bowl|salad\s*bowl)\b/.test(text) || /کاسه|پیاله|کاسه\s*سوپ/.test(text)) return 'dish_bowl';
  if (/\b(plate|dish|platter|tray)\b/.test(text) || /بشقاب|دیس|سینی|پیش\s*دستی/.test(text)) return 'dish_plate';
  if (/\b(cutlery|fork|spoon|knife|utensils)\b/.test(text) || /چنگال|قاشق|کارد|چاقو|سرویس\s*قاشق/.test(text)) return 'dish_cutlery';
  if (/\b(dishes|tableware|crockery)\b/.test(text) || /ظروف|ظرف/.test(text)) return 'dish_plate';

  // Food & Fast food (checked before generic fruit fallback)
  if (/\b(burger|cheeseburger|hamburger|sandwich)\b/.test(text) || /برگر|همبرگر|چیزبرگر|ساندویچ/.test(text)) return 'food_burger';
  if (/\b(pizza|pizza\s*slice)\b/.test(text) || /پیتزا|برش\s*پیتزا/.test(text)) return 'food_pizza';
  if (/\b(ice\s*cream|gelato|popsicle)\b/.test(text) || /بستنی|بستنی\s*قیفی|بستنی\s*چوبی/.test(text)) return 'food_ice_cream';

  // Fruits
  if (/\b(apple|red\s*apple|green\s*apple)\b/.test(text) || /سیب|سیب\s*سرخ|سیب\s*سبز/.test(text)) return 'fruit_apple';
  if (/\b(banana|plantain)\b/.test(text) || /موز|موز\s*زرد/.test(text)) return 'fruit_banana';
  if (/\b(watermelon|melon)\b/.test(text) || /هندوانه|هندونه|خربزه|طالبی/.test(text)) return 'fruit_watermelon';
  if (
    /\b(citrus|mandarin|tangerine)\b/.test(text) ||
    /\borange\s+(fruit|slice|peel|wedge|segment)\b/.test(text) ||
    /^\s*(?:an?\s+)?(?:fresh\s+|ripe\s+|sweet\s+|juicy\s+|blood\s+)?(?:orange|lemon|lime)\s*$/i.test(nameLower) ||
    /پرتقال|نارنگی|لیمو|مرکبات/.test(text)
  ) {
    return 'fruit_orange';
  }
  if (/\b(strawberry|berries|berry|cherry)\b/.test(text) || /توت\s*فرنگی|گیلاس|آلبالو|تمشک/.test(text)) return 'fruit_strawberry';
  if (/\b(grapes|grape)\b/.test(text) || /انگور|خوشه\s*انگور/.test(text)) return 'fruit_grapes';
  if (/\b(pineapple)\b/.test(text) || /آناناس|اناناس/.test(text)) return 'fruit_pineapple';
  if (/\b(fruits?)\b/.test(text) || /\bمیوه\b|میوه‌ها/.test(text)) return 'fruit_apple';

  // Gadgets & Small tools
  if (/\b(flashlight|torch)\b/.test(text) || /چراغ\s*قوه|چراغ\s*دستی/.test(text)) return 'gadget_flashlight';
  if (/\b(controller|gamepad|joystick)\b/.test(text) || /دسته\s*بازی|گیم\s*پد|دسته\s*پلی\s*استیشن/.test(text)) return 'gadget_controller';
  if (/\b(dumbbell|barbell|weight)\b/.test(text) || /دمبل|وزنه|هالتر/.test(text)) return 'gadget_dumbbell';
  if (/\b(key|golden\s*key|skeleton\s*key)\b/.test(text) || /کلید|کلید\s*طلایی/.test(text)) return 'gadget_key';
  if (/\b(wand|magic\s*wand|staff)\b/.test(text) || /چوب\s*جادو|عصای\s*جادویی|ورد/.test(text)) return 'gadget_wand';

  // Drinkware & general props
  if (/\b(wine|goblet|chalice|champagne)\b/.test(text) || /شراب|جام/.test(text)) {
    return 'wine_glass';
  }
  if (/\b(coffee|espresso|latte|mug)\b/.test(text) || /قهوه|ماگ/.test(text)) return 'coffee';
  if (/\b(cup|glass|drink|tea|juice)\b/.test(text) || /لیوان|فنجان|چای/.test(text)) return 'cup';
  if (/\b(bottle|flask|potion)\b/.test(text) || /بطری/.test(text)) return 'bottle';
  if (/\b(sword|blade|katana|lightsaber)\b/.test(text) || /شمشیر/.test(text)) return 'sword';
  if (/\b(microphone|mic)\b/.test(text) || /میکروفون/.test(text)) return 'microphone';
  if (/\b(phone|smartphone|mobile|iphone)\b/.test(text) || /موبایل|گوشی/.test(text)) return 'phone';
  if (/\b(camera)\b/.test(text) || /دوربین/.test(text)) return 'camera';
  if (/\b(umbrella|parasol)\b/.test(text) || /چتر/.test(text)) return 'umbrella';
  if (/\b(book|notebook|diary)\b/.test(text) || /کتاب|دفتر/.test(text)) return 'book';
  if (/\b(trophy|award)\b/.test(text) || /تندیس|کاپ|جام\s*قهرمانی/.test(text)) return 'trophy';

  // Sports balls (avoid matching balloon, crystal ball, snowball, eyeball, meatball, fireball)
  if (!/\b(balloon|eyeball|crystal\s*ball|snowball|meatball|disco\s*ball|fireball)\b|بادکنک|گوی|کوفته/.test(text)) {
    if (/\b(soccer|football|futsal)\b/.test(text) || /فوتبال/.test(text)) return 'ball_football';
    if (/\b(basketball)\b/.test(text) || /بسکتبال/.test(text)) return 'ball_basketball';
    if (/\b(volleyball)\b/.test(text) || /والیبال/.test(text)) return 'ball_volleyball';
    if (/\b(ball|beach\s*ball|tennis\s*ball|bowling\s*ball|sports\s*ball)\b/.test(text) || /توپ/.test(text)) {
      return 'ball_generic';
    }
  }

  return 'custom_structured';
}

export function inferArchetypeFromText(
  name: string,
  description = '',
  socket = 'ground_front'
): AssetManifestArchetype {
  const nameLower = name.toLowerCase();
  const descSubject = description
    .toLowerCase()
    .replace(
      /\b(?:on|onto|upon|resting\s+on|placed\s+on|sitting\s+on|standing\s+beside|beside|next\s+to|behind|in\s+front\s+of|under|underneath|above|over|near|with|supporting|holding|for)\s+(?:the\s+|a\s+|an\s+|his\s+|her\s+)?(?:(?:left|right|center|middle|front|back)\s+(?:side\s+)?of\s+(?:the\s+|a\s+|an\s+)?)?(?:desk|table|tabletop|desktop|surface|workstation|chair|sofa|couch|piano|car|truck|laptop|monitor|coffee|mug|cup)\b/gi,
      ''
    )
    .replace(/(?:روی|بالای|کنار|جلوی|پشت|زیر|با|برای)\s*(?:میز|صندلی|مبل|ماشین|کامیون|لپ.?تاپ|مانیتور|لیوان)/g, '');

  const nameHit = matchArchetypePatterns(nameLower, nameLower, socket);
  if (nameHit !== 'custom_structured') {
    if (nameHit === 'car' && descSubject.trim()) {
      const refined = matchArchetypePatterns(`${nameLower} ${descSubject}`.trim(), nameLower, socket);
      if (refined === 'ambulance' || refined === 'truck' || refined === 'fire_extinguisher' || refined === 'calculator') {
        return refined;
      }
    }
    return nameHit;
  }

  const text = `${nameLower} ${descSubject}`.trim();
  return matchArchetypePatterns(text, nameLower, socket);
}

function inferExplicitHexFromText(text: string): string | null {
  const lower = text.toLowerCase();
  if (/\b(orange|tangerine|amber)\b|نارنجی|نارنجب|نارنج(?!\s*و)|پرتقالی/.test(lower)) return '#F97316';
  if (/\b(red|crimson|scarlet)\b|قرمز|سرخ/.test(lower)) return '#DC2626';
  if (/\b(blue|navy|azure|cobalt)\b|آبی|سرمه|لاجوردی/.test(lower)) return '#2563EB';
  if (/\b(green|emerald|lime)\b|سبز/.test(lower)) return '#16A34A';
  if (/\b(yellow|gold|golden)\b|زرد|طلایی/.test(lower)) return '#FACC15';
  if (/\b(white|pearl|ivory)\b|سفید/.test(lower)) return '#F8FAFC';
  if (/\b(silver|chrome)\b|نقره‌ای|نقره\s*ای/.test(lower)) return '#CBD5E1';
  if (/\b(black|charcoal)\b|مشکی|سیاه/.test(lower)) return '#1E293B';
  if (/\b(pink|rose|magenta)\b|صورتی/.test(lower)) return '#EC4899';
  if (/\b(purple|violet)\b|بنفش/.test(lower)) return '#9333EA';
  if (/\b(brown|wood|wooden|tan|chestnut)\b|قهوه|چوبی/.test(lower)) return '#92400E';
  if (/\b(gray|grey)\b|خاکستری|طوسی/.test(lower)) return '#64748B';
  return null;
}

function areColorsSameFamily(a: string, b: string): boolean {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  if (!Number.isFinite(pa) || !Number.isFinite(pb)) return false;
  const ar = (pa >> 16) & 255;
  const ag = (pa >> 8) & 255;
  const ab = pa & 255;
  const br = (pb >> 16) & 255;
  const bg = (pb >> 8) & 255;
  const bb = pb & 255;
  const dist = Math.abs(ar - br) + Math.abs(ag - bg) + Math.abs(ab - bb);
  return dist < 65;
}

export function normalizeAssetSpatialManifest(
  raw: unknown,
  fallback: {
    name: string;
    category?: string;
    description?: string;
    socket?: string;
    physicsMode?: string;
    primaryColor?: string;
    secondaryColor?: string;
  }
): AssetSpatialManifest | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = structuredClone(raw) as Record<string, unknown>;
  const validSockets = new Set<string>(ATTACHMENT_SOCKETS);
  const rawSocketStr =
    typeof obj.socket === 'string' && validSockets.has(obj.socket.trim())
      ? obj.socket.trim()
      : fallback.socket && validSockets.has(fallback.socket.trim())
        ? fallback.socket.trim()
        : undefined;

  const isOutfitOrEnvCategory =
    fallback.category === 'outfit' || fallback.category === 'environment';

  const inferredArch = isOutfitOrEnvCategory
    ? 'custom_structured'
    : inferArchetypeFromText(
        `${String(obj.itemName ?? '')} ${fallback.name}`,
        `${String(obj.structuralSummary ?? '')} ${fallback.description ?? ''}`,
        rawSocketStr ?? 'ground_front'
      );

  const partsRaw = Array.isArray(obj.partsBlueprint) ? obj.partsBlueprint : [];
  const rawArch = typeof obj.archetype === 'string' ? obj.archetype.trim().toLowerCase() : '';
  const isValidRawArch = (ASSET_MANIFEST_ARCHETYPES as readonly string[]).includes(rawArch);
  const areRelatedArchetypes = (a: string, b: string): boolean => {
    if (a === b) return true;
    const groups = [
      new Set(['desk', 'table']),
      new Set(['chair', 'sofa', 'throne']),
      new Set(['coffee', 'cup', 'wine_glass', 'bottle']),
      new Set(['crown', 'cap', 'cowboy_hat', 'beanie', 'helmet', 'halo', 'headphones']),
      new Set(['sunglasses', 'mask', 'earrings']),
      new Set(['neck_scarf', 'bowtie', 'necktie', 'necklace']),
      new Set(['wings_angel', 'wings_bird', 'wings_dragon', 'wings_mechanical']),
      new Set(['car', 'truck', 'ambulance', 'train']),
      new Set(['bicycle', 'motorcycle']),
      new Set(['airplane', 'helicopter', 'rocket']),
      new Set(['laptop', 'monitor']),
      new Set(['dish_plate', 'dish_bowl', 'dish_pan', 'dish_pot', 'dish_teapot', 'dish_cutlery']),
      new Set(['ball_football', 'ball_basketball', 'ball_volleyball', 'ball_generic']),
    ];
    return groups.some((g) => g.has(a) && g.has(b));
  };

  const fullHintForCapCheck = `${String(obj.itemName ?? '')} ${fallback.name} ${String(obj.structuralSummary ?? '')} ${fallback.description ?? ''}`;
  const isRawCapHijackingSpecialized =
    rawArch === 'cap' &&
    (inferredArch === 'wig' ||
      /\b(wizard|witch|chef|pirate|top\s*hat|graduation|mortarboard|party\s*hat|jester|sombrero|turban|hijab|flower\s*crown|beret|fedora|bowler|fez|mitre|miter|pope|santa|pharaoh|samurai|viking|judge|barrister)\b|کلاه\s*(?:گیس|قاضی|جادوگر|جادو|شعبده|آشپز|دزد|فارغ|پلیس|بوقی|تولد|مکزیکی|بابانوئل|سلطنتی|دلقک)|عمامه|روسری|مقنعه|تاج\s*گل|کلاه‌گیس/i.test(
        fullHintForCapCheck
      ));

  // Respect AI-authored custom_structured blueprints (>= 2 parts) unless the item is a skeletal-coupled
  // vehicle, seated furniture, wings, or neckwear where 50-bone alignment is required.
  const archetype = (
    isOutfitOrEnvCategory
      ? 'custom_structured'
      : rawArch === 'custom_structured' && partsRaw.length >= 2 && !isSkeletalCoupledArchetype(inferredArch)
        ? 'custom_structured'
        : isRawCapHijackingSpecialized
          ? inferredArch === 'wig'
            ? 'wig'
            : 'custom_structured'
          : isValidRawArch &&
              rawArch !== 'custom_structured' &&
              (inferredArch === 'custom_structured' || areRelatedArchetypes(rawArch, inferredArch))
            ? rawArch
            : inferredArch !== 'custom_structured'
              ? inferredArch
              : 'custom_structured'
  ) as AssetManifestArchetype;

  const hintText = `${fallback.name} ${fallback.description ?? ''}`;
  const explicitTextHex = inferExplicitHexFromText(hintText);
  const explicitPropHex = cleanHex(fallback.primaryColor, '');
  const requestedPrimary = explicitPropHex || explicitTextHex;
  const inferredPrimary = requestedPrimary ?? '#DC2626';

  const palRaw = obj.palette && typeof obj.palette === 'object' ? (obj.palette as Record<string, unknown>) : {};
  const rawPrimaryHex = cleanHex(palRaw.primary, '');
  const finalPrimary =
    requestedPrimary && (!rawPrimaryHex || !areColorsSameFamily(rawPrimaryHex, requestedPrimary))
      ? requestedPrimary
      : rawPrimaryHex || inferredPrimary;

  const fallbackSecondary = cleanHex(fallback.secondaryColor, '#E2E8F0');
  const palette = {
    primary: finalPrimary,
    secondary: cleanHex(palRaw.secondary, fallbackSecondary),
    accent: cleanHex(palRaw.accent, '#FACC15'),
    metal: cleanHex(palRaw.metal, '#94A3B8'),
    glass: cleanHex(palRaw.glass, '#7DD3FC'),
    dark: cleanHex(palRaw.dark, '#1E293B'),
    glow: cleanHex(palRaw.glow, '#FEF08A'),
  };

  const validLayers = new Set(['behind_character', 'between_legs', 'with_socket', 'in_front_of_character']);
  const validMotion = new Set(['static', 'spin', 'oscillate', 'pedal_orbit', 'flap', 'follow_character_bone']);
  const validChains = new Set(['left_arm', 'right_arm', 'left_leg', 'right_leg']);

  const validShapeProfiles = new Set<string>(ASSET_PART_SHAPE_PROFILES);
  const validColorRoles = new Set(['primary', 'secondary', 'accent', 'metal', 'glass', 'dark', 'glow']);

  const isNeckwear =
    rawSocketStr === 'neck' ||
    archetype === 'neck_scarf' ||
    archetype === 'bowtie' ||
    archetype === 'necktie' ||
    archetype === 'necklace';
  const ringHintText = `${fallback.name} ${fallback.description ?? ''}`.toLowerCase();
  const isRightHandRing = /\b(right|right\s*hand)\b|دست\s*راست|راست/.test(ringHintText);
  const effSocketPre =
    rawSocketStr ??
    fallback.socket ??
    (archetype === 'ring'
      ? isRightHandRing
        ? 'right_hand_grip'
        : 'left_hand_grip'
      : archetype === 'watch'
        ? 'left_wrist'
        : archetype === 'mask' || archetype === 'sunglasses' || archetype === 'earrings'
          ? 'eyes_bridge'
          : archetype === 'backpack'
            ? 'back_wings'
            : archetype === 'headphones' || archetype === 'wig'
              ? 'head_top'
              : isNeckwear
                ? 'neck'
                : undefined);
  const isHandSocket = effSocketPre === 'right_hand_grip' || effSocketPre === 'left_hand_grip';
  const isNonWingSocketed =
    Boolean(effSocketPre) &&
    effSocketPre !== 'ground_front' &&
    effSocketPre !== 'ground_left' &&
    effSocketPre !== 'ground_right' &&
    effSocketPre !== 'scene_foreground' &&
    effSocketPre !== 'scene_seat' &&
    effSocketPre !== 'back_wings' &&
    !isSkeletalCoupledArchetype(archetype);
  const isLongHandheldProp =
    archetype === 'guitar' ||
    archetype === 'sword' ||
    archetype === 'umbrella' ||
    archetype === 'gadget_wand' ||
    /\b(guitar|sword|katana|umbrella|rifle|staff|spear|bat|oar|broom|fishing|violin|cello|cane|stick)\b|گیتار|شمشیر|چتر|تفنگ|عصا|چوب/.test(
      `${fallback.name} ${fallback.description ?? ''}`.toLowerCase()
    );

  const partsBlueprint = partsRaw
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object' && !Array.isArray(p)))
    .slice(0, 16)
    .map((p, idx) => {
      const layerRaw = typeof p.layer === 'string' ? p.layer.trim() : 'in_front_of_character';
      const motionRaw = typeof p.motionType === 'string' ? p.motionType.trim() : undefined;
      const shapeRaw = typeof p.shapeProfile === 'string' ? p.shapeProfile.trim().toLowerCase() : '';
      const colorRaw = typeof p.colorRole === 'string' ? p.colorRole.trim().toLowerCase() : '';
      const detailList = Array.isArray(p.detailFeatures)
        ? p.detailFeatures
            .filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
            .map((d) => d.trim().toLowerCase())
            .slice(0, 8)
        : undefined;
      const chains = Array.isArray(p.ikChains)
        ? p.ikChains.filter((c): c is 'left_arm' | 'right_arm' | 'left_leg' | 'right_leg' =>
            typeof c === 'string' && validChains.has(c)
          )
        : undefined;
      const rawCx = clampNum(p.centerX, -480, 480, 0);
      const rawCy = clampNum(p.centerY, -480, 480, isNeckwear ? 6 : isNonWingSocketed ? 0 : -60);
      const maxHandW = isHandSocket && !isLongHandheldProp ? 30 : isHandSocket ? 44 : 112;
      const maxHandH = isHandSocket && !isLongHandheldProp ? 34 : isHandSocket ? 52 : 112;
      const resolvedW = Math.round(clampNum(p.widthTexels, 6, maxHandW, isNeckwear ? 32 : isHandSocket ? 20 : 32));
      const resolvedH = Math.round(clampNum(p.heightTexels, 6, maxHandH, isNeckwear ? 24 : isHandSocket ? 22 : 24));
      return {
        partId: typeof p.partId === 'string' && p.partId.trim() ? p.partId.trim() : `part_${idx}`,
        role: typeof p.role === 'string' && p.role.trim() ? p.role.trim() : `Component ${idx + 1}`,
        ...(typeof p.parentPartId === 'string' && p.parentPartId.trim()
          ? { parentPartId: p.parentPartId.trim() }
          : {}),
        layer: (isNeckwear || isNonWingSocketed
          ? 'with_socket'
          : validLayers.has(layerRaw)
            ? layerRaw
            : 'in_front_of_character') as
          | 'behind_character'
          | 'between_legs'
          | 'with_socket'
          | 'in_front_of_character',
        centerX: isNeckwear ? Math.max(-16, Math.min(16, rawCx)) : rawCx,
        centerY: isNeckwear ? Math.max(-6, Math.min(18, rawCy)) : rawCy,
        widthTexels: resolvedW,
        heightTexels: resolvedH,
        ...(validShapeProfiles.has(shapeRaw) ? { shapeProfile: shapeRaw as AssetPartShapeProfile } : {}),
        ...(validColorRoles.has(colorRaw)
          ? { colorRole: colorRaw as 'primary' | 'secondary' | 'accent' | 'metal' | 'glass' | 'dark' | 'glow' }
          : {}),
        ...(typeof p.frontSymmetry === 'boolean' ? { frontSymmetry: p.frontSymmetry } : {}),
        ...(detailList && detailList.length > 0 ? { detailFeatures: detailList } : {}),
        pixelLayoutPlan:
          typeof p.pixelLayoutPlan === 'string' && p.pixelLayoutPlan.trim()
            ? p.pixelLayoutPlan.trim()
            : `${fallback.name} front-facing pixel part`,
        ...(motionRaw && validMotion.has(motionRaw)
          ? { motionType: motionRaw as 'static' | 'spin' | 'oscillate' | 'pedal_orbit' | 'flap' | 'follow_character_bone' }
          : {}),
        ...(chains && chains.length > 0 ? { ikChains: chains } : {}),
      };
    });

  if (partsBlueprint.length === 0) {
    partsBlueprint.push({
      partId: isNeckwear ? 'neck_collar_scarf' : 'main_body',
      role: fallback.name,
      layer: fallback.socket === 'back_wings' ? 'behind_character' : fallback.socket && fallback.socket !== 'ground_front' ? 'with_socket' : 'in_front_of_character',
      centerX: 0,
      centerY: fallback.socket === 'ground_front' ? -56 : isNeckwear ? 4 : 0,
      widthTexels: isNeckwear ? 32 : 48,
      heightTexels: isNeckwear ? 24 : 36,
      pixelLayoutPlan: `${fallback.name} front-facing cel-shaded pixel component`,
    });
  }

  const validAnchor = new Set(['ground', 'socket', 'seat']);
  const validPersp = new Set(['front_facing_symmetric', 'front_angled_3q', 'upright_socket']);
  const validStance = new Set([
    'seated_inside',
    'straddling',
    'seated_at_desk',
    'standing_holding',
    'worn_on_head',
    'worn_on_neck',
    'worn_on_waist',
    'worn_on_body',
    'mounted_on_back',
    'standing_beside',
  ]);

  let seatOffset: { x: number; y: number } | undefined;
  if (obj.seatOffset && typeof obj.seatOffset === 'object') {
    const so = obj.seatOffset as Record<string, unknown>;
    seatOffset = {
      x: clampNum(so.x, -120, 120, 0),
      y: clampNum(so.y, -120, 120, 12),
    };
  }

  const effSocket = effSocketPre;
  const isGroundSocketEff =
    effSocket === 'ground_front' ||
    effSocket === 'ground_left' ||
    effSocket === 'ground_right' ||
    effSocket === 'scene_foreground';
  const resolvedAnchor =
    isNeckwear ||
    effSocket === 'head_top' ||
    effSocket === 'waist' ||
    effSocket === 'eyes_bridge' ||
    effSocket === 'back_wings' ||
    effSocket === 'left_wrist' ||
    effSocket === 'right_wrist' ||
    effSocket === 'left_hand_grip' ||
    effSocket === 'right_hand_grip' ||
    effSocket === 'mouth_target'
      ? 'socket'
      : isGroundSocketEff
        ? obj.anchorMode === 'seat'
          ? 'seat'
          : 'ground'
        : effSocket === 'scene_seat'
          ? 'seat'
          : validAnchor.has(String(obj.anchorMode ?? ''))
            ? obj.anchorMode
            : effSocket
              ? 'socket'
              : 'ground';

  const validPhysics = new Set(['attached', 'head_balance', 'ground', 'floating', 'juggle']);
  const rawPhysicsStr = typeof obj.physicsMode === 'string' ? obj.physicsMode.trim() : '';
  const fallbackPhysicsStr = typeof fallback.physicsMode === 'string' ? fallback.physicsMode.trim() : '';
  const candidatePhys = validPhysics.has(rawPhysicsStr)
    ? rawPhysicsStr
    : validPhysics.has(fallbackPhysicsStr)
      ? fallbackPhysicsStr
      : '';
  const resolvedPhysics =
    (isGroundSocketEff || effSocket === 'scene_seat') && (!candidatePhys || candidatePhys === 'attached')
      ? 'ground'
      : candidatePhys
        ? candidatePhys
        : resolvedAnchor === 'ground'
          ? 'ground'
          : effSocket === 'head_top'
            ? 'head_balance'
            : 'attached';

  const rawStanceStr = String(obj.gorillaStance ?? '');
  const resolvedStance = isNeckwear
    ? 'worn_on_neck'
    : effSocket === 'waist'
      ? 'worn_on_waist'
      : effSocket === 'head_top' || effSocket === 'eyes_bridge'
        ? 'worn_on_head'
        : effSocket === 'back_wings'
          ? 'mounted_on_back'
          : effSocket === 'chest_center'
            ? rawStanceStr === 'worn_on_neck' || rawStanceStr === 'worn_on_body'
              ? rawStanceStr
              : 'worn_on_body'
            : validStance.has(rawStanceStr)
              ? rawStanceStr
              : resolvedAnchor === 'socket'
                ? 'standing_holding'
                : 'standing_beside';

  const parsed = AssetSpatialManifestSchema.safeParse({
    itemName: typeof obj.itemName === 'string' && obj.itemName.trim() ? obj.itemName.trim() : fallback.name,
    archetype,
    ...(typeof obj.variant === 'string' && obj.variant.trim() ? { variant: obj.variant.trim() } : {}),
    perspective: validPersp.has(String(obj.perspective ?? '')) ? obj.perspective : 'front_facing_symmetric',
    anchorMode: resolvedAnchor,
    ...(effSocket && validSockets.has(effSocket) ? { socket: effSocket as AttachmentSocketId } : {}),
    physicsMode: resolvedPhysics as 'attached' | 'head_balance' | 'ground' | 'floating' | 'juggle',
    gorillaStance: resolvedStance,
    ...(seatOffset ? { seatOffset } : {}),
    palette,
    ...(typeof obj.frontViewNotes === 'string' && obj.frontViewNotes.trim()
      ? { frontViewNotes: obj.frontViewNotes.trim() }
      : {}),
    structuralSummary:
      typeof obj.structuralSummary === 'string' && obj.structuralSummary.trim()
        ? obj.structuralSummary.trim()
        : `${fallback.name} front-facing articulated pixel blueprint`,
    partsBlueprint,
  });

  return parsed.success ? parsed.data : undefined;
}

type ShapeList = ArticulatedAssetPart['shapes'];

function boxPart(
  id: string,
  layer: ArticulatedAssetPart['layer'],
  width: number,
  height: number,
  x: number,
  y: number,
  shapes: ShapeList,
  opts?: Partial<Omit<ArticulatedAssetPart, 'id' | 'layer' | 'width' | 'height' | 'x' | 'y' | 'shapes'>>
): ArticulatedAssetPart {
  return {
    id,
    layer,
    width,
    height,
    pivotX: opts?.pivotX ?? 0.5,
    pivotY: opts?.pivotY ?? 0.5,
    x,
    y,
    rotation: opts?.rotation ?? 0,
    outline: opts?.outline ?? true,
    outlineColor: opts?.outlineColor ?? '#0D0C12',
    celHighlight: opts?.celHighlight ?? true,
    shapes,
    ...(opts?.parentPartId ? { parentPartId: opts.parentPartId } : {}),
    ...(opts?.motion ? { motion: opts.motion } : {}),
    ...(opts?.ikGrips ? { ikGrips: opts.ikGrips } : {}),
  };
}

function mirrorGridRow(halfLeft: string): string {
  return halfLeft + [...halfLeft].reverse().join('');
}

type VehicleBrand = 'bmw' | 'benz' | 'audi' | 'tesla' | 'ferrari' | 'porsche' | 'none';

function detectVehicleBrand(manifest: AssetSpatialManifest): VehicleBrand {
  const txt = `${manifest.itemName ?? ''} ${manifest.structuralSummary ?? ''} ${manifest.frontViewNotes ?? ''} ${manifest.variant ?? ''}`.toLowerCase();
  if (/\bbmw\b|بی\s*ام\s*و|بی‌ام‌و|بی‌ام‌دبلیو|بی\s*ام\s*دبلیو|ب\s*ام\s*و/.test(txt)) return 'bmw';
  if (/\b(mercedes|benz|amg)\b|مرسدس|بنز/.test(txt)) return 'benz';
  if (/\baudi\b|آئودی|ائودی|آودی/.test(txt)) return 'audi';
  if (/\btesla\b|تسلا/.test(txt)) return 'tesla';
  if (/\bferrari\b|فراری/.test(txt)) return 'ferrari';
  if (/\bporsche\b|پورشه/.test(txt)) return 'porsche';
  return 'none';
}

function buildBrandHoodAndGrilleShapes(
  brand: VehicleBrand,
  cx: number,
  grilleCenterY: number,
  hoodEdgeY: number,
  metal: string
): ShapeList {
  if (brand === 'bmw') {
    return [
      // Iconic BMW blue-and-white 4-quadrant circular roundel on hood nose
      { op: 'ellipse', cx, cy: hoodEdgeY, rx: 5, ry: 5, color: '#0F172A' },
      { op: 'ellipse', cx, cy: hoodEdgeY, rx: 5, ry: 5, hollow: true, thickness: 1, color: '#E2E8F0' },
      { op: 'rect', x: cx - 3, y: hoodEdgeY - 3, w: 3, h: 3, color: '#0EA5E9' },
      { op: 'rect', x: cx, y: hoodEdgeY - 3, w: 3, h: 3, color: '#FFFFFF' },
      { op: 'rect', x: cx - 3, y: hoodEdgeY, w: 3, h: 3, color: '#FFFFFF' },
      { op: 'rect', x: cx, y: hoodEdgeY, w: 3, h: 3, color: '#0EA5E9' },
      // Iconic BMW twin kidney grille chrome surrounds with dark vertical slats
      { op: 'rect', x: cx - 18, y: grilleCenterY - 5, w: 15, h: 11, color: '#0F172A' },
      { op: 'rect', x: cx - 18, y: grilleCenterY - 5, w: 15, h: 11, hollow: true, thickness: 2, color: '#E2E8F0' },
      { op: 'rect', x: cx + 3, y: grilleCenterY - 5, w: 15, h: 11, color: '#0F172A' },
      { op: 'rect', x: cx + 3, y: grilleCenterY - 5, w: 15, h: 11, hollow: true, thickness: 2, color: '#E2E8F0' },
      { op: 'rect', x: cx - 13, y: grilleCenterY - 3, w: 1, h: 7, color: metal },
      { op: 'rect', x: cx - 9, y: grilleCenterY - 3, w: 1, h: 7, color: metal },
      { op: 'rect', x: cx + 8, y: grilleCenterY - 3, w: 1, h: 7, color: metal },
      { op: 'rect', x: cx + 12, y: grilleCenterY - 3, w: 1, h: 7, color: metal },
    ];
  }
  if (brand === 'benz') {
    return [
      // Upright Mercedes hood ornament ring above grille
      { op: 'rect', x: cx - 1, y: hoodEdgeY - 1, w: 2, h: 3, color: '#E2E8F0' },
      { op: 'ellipse', cx, cy: hoodEdgeY - 4, rx: 4, ry: 4, hollow: true, thickness: 1, color: '#FFFFFF' },
      // Iconic three-pointed Mercedes-Benz star centered inside radiator grille
      { op: 'ellipse', cx, cy: grilleCenterY, rx: 6, ry: 6, color: '#0F172A' },
      { op: 'ellipse', cx, cy: grilleCenterY, rx: 6, ry: 6, hollow: true, thickness: 1, color: '#FFFFFF' },
      { op: 'line', x1: cx, y1: grilleCenterY, x2: cx, y2: grilleCenterY - 5, width: 1, color: '#FFFFFF' },
      { op: 'line', x1: cx, y1: grilleCenterY, x2: cx - 5, y2: grilleCenterY + 3, width: 1, color: '#CBD5E1' },
      { op: 'line', x1: cx, y1: grilleCenterY, x2: cx + 5, y2: grilleCenterY + 3, width: 1, color: '#CBD5E1' },
      { op: 'rect', x: cx - 1, y: grilleCenterY - 1, w: 2, h: 2, color: '#FFFFFF' },
    ];
  }
  if (brand === 'audi') {
    return [
      { op: 'ellipse', cx: cx - 9, cy: grilleCenterY, rx: 4, ry: 4, hollow: true, thickness: 1, color: '#FFFFFF' },
      { op: 'ellipse', cx: cx - 3, cy: grilleCenterY, rx: 4, ry: 4, hollow: true, thickness: 1, color: '#FFFFFF' },
      { op: 'ellipse', cx: cx + 3, cy: grilleCenterY, rx: 4, ry: 4, hollow: true, thickness: 1, color: '#FFFFFF' },
      { op: 'ellipse', cx: cx + 9, cy: grilleCenterY, rx: 4, ry: 4, hollow: true, thickness: 1, color: '#FFFFFF' },
    ];
  }
  if (brand === 'tesla') {
    return [
      { op: 'rect', x: cx - 5, y: hoodEdgeY - 3, w: 10, h: 2, color: '#FFFFFF' },
      { op: 'rect', x: cx - 1, y: hoodEdgeY - 2, w: 2, h: 6, color: '#FFFFFF' },
    ];
  }
  if (brand === 'ferrari' || brand === 'porsche') {
    const shieldCol = brand === 'ferrari' ? '#FACC15' : '#DC2626';
    return [
      { op: 'poly', points: [[cx - 4, hoodEdgeY - 4], [cx + 4, hoodEdgeY - 4], [cx + 3, hoodEdgeY + 2], [cx, hoodEdgeY + 5], [cx - 3, hoodEdgeY + 2]], color: shieldCol },
      { op: 'rect', x: cx - 1, y: hoodEdgeY - 2, w: 2, h: 4, color: '#0F172A' },
    ];
  }
  return [];
}

function buildSymmetricCar(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const { primary, secondary, accent, metal, glass, dark, glow } = manifest.palette;
  const hi = tintHex(primary, 0.28);
  const sh = tintHex(primary, -0.32);
  const brand = detectVehicleBrand(manifest);

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.05,
    seatOffset: manifest.seatOffset ?? { x: 0, y: 12 },
    parts: [
      boxPart('cab_windshield_back', 'behind_character', 102, 58, 0, -110, [
        // Roof arch + slanted front A-pillars leaving wide clear windshield window for Gurilai
        { op: 'rect', x: 18, y: 2, w: 66, h: 4, color: primary },
        { op: 'rect', x: 22, y: 2, w: 58, h: 2, color: hi },
        { op: 'poly', points: [[18, 5], [24, 5], [16, 40], [10, 40]], color: primary },
        { op: 'poly', points: [[84, 5], [78, 5], [86, 40], [92, 40]], color: primary },
        // Twin side mirrors sticking out past pillars
        { op: 'rect', x: 2, y: 28, w: 10, h: 7, color: primary },
        { op: 'rect', x: 3, y: 29, w: 7, h: 2, color: hi },
        { op: 'rect', x: 90, y: 28, w: 10, h: 7, color: primary },
        { op: 'rect', x: 92, y: 29, w: 7, h: 2, color: hi },
        // Rearview mirror + twin car seat headrests
        { op: 'rect', x: 45, y: 7, w: 12, h: 4, color: dark },
        { op: 'rect', x: 30, y: 18, w: 14, h: 12, color: dark },
        { op: 'rect', x: 58, y: 18, w: 14, h: 12, color: dark },
        { op: 'rect', x: 32, y: 20, w: 10, h: 4, color: tintHex(dark, 0.25) },
        { op: 'rect', x: 60, y: 20, w: 10, h: 4, color: tintHex(dark, 0.25) },
        // Interior dashboard sill
        { op: 'rect', x: 13, y: 38, w: 76, h: 16, color: dark },
        { op: 'rect', x: 16, y: 40, w: 70, h: 3, color: metal },
      ]),
      boxPart('front_tires', 'behind_character', 102, 26, 0, -34, [
        { op: 'rect', x: 6, y: 2, w: 18, h: 22, color: '#111827' },
        { op: 'rect', x: 10, y: 14, w: 10, h: 8, color: '#334155' },
        { op: 'rect', x: 78, y: 2, w: 18, h: 22, color: '#111827' },
        { op: 'rect', x: 82, y: 14, w: 10, h: 8, color: '#334155' },
        // Lower under-chassis shadow bar
        { op: 'rect', x: 24, y: 10, w: 54, h: 8, color: '#0F172A' },
      ]),
      boxPart(
        'front_hood_grille',
        'in_front_of_character',
        106,
        42,
        0,
        -60,
        [
          // Sculpted curved hood & fenders
          { op: 'poly', points: [[12, 2], [94, 2], [103, 14], [3, 14]], color: primary },
          { op: 'rect', x: 4, y: 12, w: 98, h: 22, color: primary },
          { op: 'rect', x: 3, y: 29, w: 100, h: 9, color: sh },
          // Specular hood highlights & central racing crest lines
          { op: 'rect', x: 18, y: 3, w: 70, h: 3, color: hi },
          { op: 'rect', x: 26, y: 7, w: 4, h: 9, color: secondary },
          { op: 'rect', x: 76, y: 7, w: 4, h: 9, color: secondary },
          ...(brand === 'none' ? ([{ op: 'rect', x: 49, y: 11, w: 8, h: 4, color: accent }] as ShapeList) : []),
          // Twin bright front headlights + orange blinkers
          { op: 'rect', x: 7, y: 15, w: 18, h: 9, color: glass },
          { op: 'rect', x: 9, y: 17, w: 12, h: 5, color: glow },
          { op: 'rect', x: 5, y: 17, w: 3, h: 5, color: '#F97316' },
          { op: 'rect', x: 81, y: 15, w: 18, h: 9, color: glass },
          { op: 'rect', x: 85, y: 17, w: 12, h: 5, color: glow },
          { op: 'rect', x: 98, y: 17, w: 3, h: 5, color: '#F97316' },
          // Chrome radiator grille slats & bumper + license plate
          ...(brand === 'bmw'
            ? ([] as ShapeList)
            : ([
                { op: 'rect', x: 30, y: 18, w: 46, h: 12, color: '#0F172A' },
                { op: 'rect', x: 32, y: 20, w: 42, h: 2, color: metal },
                { op: 'rect', x: 32, y: 24, w: 42, h: 2, color: metal },
                { op: 'rect', x: 32, y: 28, w: 42, h: 2, color: metal },
              ] as ShapeList)),
          // Exact requested brand emblem & grille signature (BMW roundel+kidney, Benz star, Audi rings, Tesla T)
          ...buildBrandHoodAndGrilleShapes(brand, 53, 24, 9, metal),
          { op: 'rect', x: 10, y: 33, w: 86, h: 5, color: metal },
          { op: 'rect', x: 43, y: 33, w: 20, h: 5, color: '#F8FAFC' },
          { op: 'rect', x: 46, y: 35, w: 14, h: 2, color: '#1E293B' },
        ],
        { motion: { type: 'oscillate', speed: 12, amplitude: 0.015, phase: 0 } }
      ),
      boxPart(
        'steering_wheel',
        'in_front_of_character',
        36,
        16,
        0,
        -108,
        [
          { op: 'ellipse', cx: 18, cy: 8, rx: 14, ry: 5, hollow: true, thickness: 2, color: dark },
          { op: 'line', x1: 6, y1: 8, x2: 30, y2: 8, width: 2, color: metal },
          { op: 'rect', x: 15, y: 6, w: 6, h: 5, color: accent },
        ],
        {
          motion: { type: 'oscillate', speed: 3.5, amplitude: 0.14, phase: 0 },
          ikGrips: [
            { chain: 'left_arm', offsetX: -34, offsetY: 0, weight: 1, bendDirection: 1 },
            { chain: 'right_arm', offsetX: 34, offsetY: 0, weight: 1, bendDirection: -1 },
          ],
        }
      ),
    ],
  };
}

function buildSymmetricTruckOrAmbulance(
  manifest: AssetSpatialManifest,
  isAmbulance: boolean
): ArticulatedAssetSpec {
  const { primary, secondary, accent, metal, glass, dark, glow } = manifest.palette;
  const body = isAmbulance ? '#F8FAFC' : primary;
  const bodyHi = tintHex(body, 0.2);
  const bodySh = isAmbulance ? '#CBD5E1' : tintHex(body, -0.3);
  const stripe = isAmbulance ? '#DC2626' : secondary;
  const brand: VehicleBrand = isAmbulance ? 'none' : detectVehicleBrand(manifest);

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.06,
    seatOffset: manifest.seatOffset ?? { x: 0, y: 12 },
    parts: [
      boxPart('cab_roof_and_box', 'behind_character', 106, 72, 0, -126, [
        // Wide cargo box / ambulance roof rising behind Gurilai
        { op: 'rect', x: 10, y: 8, w: 86, h: 58, color: body },
        { op: 'rect', x: 10, y: 8, w: 86, h: 5, color: bodyHi },
        // Red & blue roof emergency lightbar on ambulance, amber roof markers on truck
        ...(isAmbulance
          ? ([
              { op: 'rect', x: 24, y: 2, w: 18, h: 6, color: '#EF4444' },
              { op: 'rect', x: 42, y: 2, w: 22, h: 6, color: '#E2E8F0' },
              { op: 'rect', x: 64, y: 2, w: 18, h: 6, color: '#3B82F6' },
            ] as ShapeList)
          : ([
              { op: 'rect', x: 30, y: 3, w: 8, h: 4, color: accent },
              { op: 'rect', x: 49, y: 3, w: 8, h: 4, color: accent },
              { op: 'rect', x: 68, y: 3, w: 8, h: 4, color: accent },
            ] as ShapeList)),
        // Open windshield cutout & tall truck mirrors
        { op: 'rect', x: 20, y: 16, w: 66, h: 36, color: '#0F172A' },
        { op: 'rect', x: 22, y: 18, w: 62, h: 30, color: '#1E293B' },
        { op: 'rect', x: 2, y: 24, w: 8, h: 16, color: dark },
        { op: 'rect', x: 96, y: 24, w: 8, h: 16, color: dark },
        { op: 'rect', x: 32, y: 28, w: 14, h: 12, color: tintHex(dark, 0.2) },
        { op: 'rect', x: 60, y: 28, w: 14, h: 12, color: tintHex(dark, 0.2) },
      ]),
      boxPart('heavy_tires', 'behind_character', 106, 26, 0, -34, [
        { op: 'rect', x: 6, y: 2, w: 20, h: 22, color: '#111827' },
        { op: 'rect', x: 11, y: 12, w: 10, h: 9, color: '#475569' },
        { op: 'rect', x: 80, y: 2, w: 20, h: 22, color: '#111827' },
        { op: 'rect', x: 85, y: 12, w: 10, h: 9, color: '#475569' },
        { op: 'rect', x: 26, y: 10, w: 54, h: 8, color: '#0F172A' },
      ]),
      boxPart(
        'front_grille_bumper',
        'in_front_of_character',
        106,
        46,
        0,
        -60,
        [
          { op: 'rect', x: 5, y: 3, w: 96, h: 35, color: body },
          { op: 'rect', x: 5, y: 3, w: 96, h: 4, color: bodyHi },
          { op: 'rect', x: 5, y: 31, w: 96, h: 7, color: bodySh },
          { op: 'rect', x: 5, y: 21, w: 96, h: 4, color: stripe },
          ...(isAmbulance
            ? ([
                { op: 'rect', x: 48, y: 6, w: 10, h: 14, color: '#DC2626' },
                { op: 'rect', x: 44, y: 10, w: 18, h: 6, color: '#DC2626' },
              ] as ShapeList)
            : ([] as ShapeList)),
          // Wide heavy radiator grille & chrome bars (replaced by BMW twin kidney grille when brand === 'bmw')
          ...(brand === 'bmw'
            ? ([] as ShapeList)
            : ([
                { op: 'rect', x: 29, y: 25, w: 48, h: 12, color: '#0F172A' },
                { op: 'rect', x: 32, y: 27, w: 42, h: 2, color: metal },
                { op: 'rect', x: 32, y: 31, w: 42, h: 2, color: metal },
              ] as ShapeList)),
          // Brand-accurate hood emblem & grille signature (BMW roundel + twin kidney, Benz 3-pointed star, Audi, Tesla)
          ...buildBrandHoodAndGrilleShapes(brand, 53, 30, 12, metal),
          // Bright twin headlights & steel bumper
          { op: 'rect', x: 9, y: 25, w: 15, h: 8, color: glass },
          { op: 'rect', x: 11, y: 27, w: 11, h: 4, color: glow },
          { op: 'rect', x: 82, y: 25, w: 15, h: 8, color: glass },
          { op: 'rect', x: 84, y: 27, w: 11, h: 4, color: glow },
          { op: 'rect', x: 3, y: 37, w: 100, h: 6, color: metal },
        ],
        { motion: { type: 'oscillate', speed: 10, amplitude: 0.015, phase: 0 } }
      ),
      boxPart(
        'steering_wheel',
        'in_front_of_character',
        36,
        16,
        0,
        -108,
        [
          { op: 'ellipse', cx: 18, cy: 8, rx: 14, ry: 5, hollow: true, thickness: 2, color: dark },
          { op: 'line', x1: 6, y1: 8, x2: 30, y2: 8, width: 2, color: metal },
          { op: 'rect', x: 15, y: 6, w: 6, h: 5, color: accent },
        ],
        {
          motion: { type: 'oscillate', speed: 3.2, amplitude: 0.14, phase: 0 },
          ikGrips: [
            { chain: 'left_arm', offsetX: -34, offsetY: 0, weight: 1, bendDirection: 1 },
            { chain: 'right_arm', offsetX: 34, offsetY: 0, weight: 1, bendDirection: -1 },
          ],
        }
      ),
    ],
  };
}

function buildSymmetricTrain(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const { primary, accent, metal, dark, glow } = manifest.palette;
  const hi = tintHex(primary, 0.25);

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.05,
    seatOffset: manifest.seatOffset ?? { x: 0, y: 12 },
    parts: [
      boxPart('rails_and_sleepers', 'behind_character', 110, 18, 0, -14, [
        { op: 'rect', x: 4, y: 10, w: 102, h: 5, color: '#451A03' },
        { op: 'rect', x: 6, y: 7, w: 98, h: 3, color: metal },
        { op: 'rect', x: 14, y: 2, w: 14, h: 8, color: '#111827' },
        { op: 'rect', x: 82, y: 2, w: 14, h: 8, color: '#111827' },
      ]),
      boxPart('locomotive_cab_smoke', 'behind_character', 102, 74, 0, -128, [
        // Arched cab roof framing Gurilai's upper body & head
        { op: 'poly', points: [[12, 18], [90, 18], [82, 8], [20, 8]], color: primary },
        { op: 'rect', x: 14, y: 18, w: 74, h: 5, color: accent },
        { op: 'rect', x: 14, y: 22, w: 7, h: 46, color: primary },
        { op: 'rect', x: 81, y: 22, w: 7, h: 46, color: primary },
        // Smokestack on top-left & white steam clouds
        { op: 'rect', x: 22, y: 2, w: 14, h: 8, color: '#F8FAFC' },
        { op: 'rect', x: 24, y: 10, w: 8, h: 12, color: dark },
        { op: 'rect', x: 28, y: 52, w: 46, h: 16, color: '#1E293B' },
      ]),
      boxPart(
        'boiler_and_cowcatcher',
        'in_front_of_character',
        104,
        56,
        0,
        -76,
        [
          // Riveted iron cylindrical boiler front
          { op: 'rect', x: 18, y: 7, w: 68, h: 31, color: dark },
          { op: 'rect', x: 22, y: 5, w: 60, h: 4, color: tintHex(dark, 0.22) },
          { op: 'rect', x: 20, y: 11, w: 4, h: 23, color: accent },
          { op: 'rect', x: 80, y: 11, w: 4, h: 23, color: accent },
          // Center boiler smokebox door + cross latch
          { op: 'ellipse', cx: 52, cy: 23, rx: 14, ry: 11, color: '#0F172A' },
          { op: 'ellipse', cx: 52, cy: 23, rx: 11, ry: 8, color: '#334155' },
          { op: 'rect', x: 50, y: 17, w: 4, h: 12, color: accent },
          // Bright glowing cyclops headlamp above boiler
          { op: 'rect', x: 44, y: 2, w: 16, h: 10, color: accent },
          { op: 'rect', x: 47, y: 4, w: 10, h: 6, color: glow },
          // Red front buffer beam + heavy diagonal iron cowcatcher bars touching rails
          { op: 'rect', x: 6, y: 37, w: 92, h: 7, color: primary },
          { op: 'rect', x: 8, y: 38, w: 88, h: 2, color: hi },
          { op: 'poly', points: [[22, 44], [82, 44], [90, 53], [14, 53]], color: '#334155' },
          { op: 'rect', x: 28, y: 45, w: 4, h: 7, color: '#0F172A' },
          { op: 'rect', x: 40, y: 45, w: 4, h: 7, color: '#0F172A' },
          { op: 'rect', x: 52, y: 45, w: 4, h: 7, color: '#0F172A' },
          { op: 'rect', x: 64, y: 45, w: 4, h: 7, color: '#0F172A' },
          { op: 'rect', x: 76, y: 45, w: 4, h: 7, color: '#0F172A' },
        ],
        { motion: { type: 'oscillate', speed: 9, amplitude: 0.015, phase: 0 } }
      ),
      boxPart(
        'throttle_bar',
        'in_front_of_character',
        38,
        14,
        0,
        -106,
        [
          { op: 'rect', x: 3, y: 6, w: 32, h: 3, color: accent },
          { op: 'rect', x: 5, y: 2, w: 6, h: 9, color: primary },
          { op: 'rect', x: 27, y: 2, w: 6, h: 9, color: primary },
        ],
        {
          motion: { type: 'oscillate', speed: 3, amplitude: 0.1, phase: 0 },
          ikGrips: [
            { chain: 'left_arm', offsetX: -34, offsetY: 0, weight: 1, bendDirection: 1 },
            { chain: 'right_arm', offsetX: 34, offsetY: 0, weight: 1, bendDirection: -1 },
          ],
        }
      ),
    ],
  };
}

function buildSymmetricAirplane(
  manifest: AssetSpatialManifest,
  isHelicopter = false
): ArticulatedAssetSpec {
  const { primary, secondary, accent, metal, glass, dark, glow } = manifest.palette;
  const hi = tintHex(primary, 0.28);
  const sh = tintHex(primary, -0.3);

  if (isHelicopter) {
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode: 'ground',
      defaultScale: 1.05,
      seatOffset: manifest.seatOffset ?? { x: 0, y: 12 },
      parts: [
        boxPart(
          'main_rotor_hub',
          'in_front_of_character',
          110,
          18,
          0,
          -274,
          [
            { op: 'rect', x: 4, y: 7, w: 102, h: 4, color: metal },
            { op: 'rect', x: 8, y: 8, w: 20, h: 2, color: accent },
            { op: 'rect', x: 82, y: 8, w: 20, h: 2, color: accent },
            { op: 'rect', x: 49, y: 3, w: 12, h: 12, color: dark },
          ],
          { motion: { type: 'oscillate', speed: 24, amplitude: 0.08, phase: 0 } }
        ),
        boxPart('rotor_mast_and_cabin_back', 'behind_character', 84, 72, 0, -138, [
          { op: 'rect', x: 38, y: 2, w: 8, h: 16, color: dark },
          { op: 'poly', points: [[16, 16], [68, 16], [76, 62], [8, 62]], color: primary },
          { op: 'rect', x: 20, y: 22, w: 44, h: 36, color: glass },
          { op: 'rect', x: 26, y: 26, w: 32, h: 28, color: '#0F172A' },
        ]),
        boxPart('helicopter_skids_and_nose', 'in_front_of_character', 86, 52, 0, -68, [
          { op: 'poly', points: [[14, 4], [72, 4], [78, 28], [8, 28]], color: primary },
          { op: 'rect', x: 16, y: 6, w: 54, h: 4, color: hi },
          { op: 'rect', x: 12, y: 18, w: 62, h: 4, color: accent },
          { op: 'rect', x: 38, y: 15, w: 10, h: 6, color: glow },
          // Landing struts & horizontal steel skids resting on floor
          { op: 'line', x1: 22, y1: 28, x2: 14, y2: 46, width: 3, color: metal },
          { op: 'line', x1: 64, y1: 28, x2: 72, y2: 46, width: 3, color: metal },
          { op: 'rect', x: 6, y: 45, w: 18, h: 4, color: dark },
          { op: 'rect', x: 62, y: 45, w: 18, h: 4, color: dark },
        ]),
        boxPart(
          'cyclic_controls',
          'in_front_of_character',
          34,
          14,
          0,
          -106,
          [
            { op: 'rect', x: 4, y: 5, w: 26, h: 4, color: dark },
            { op: 'rect', x: 4, y: 2, w: 6, h: 9, color: accent },
            { op: 'rect', x: 24, y: 2, w: 6, h: 9, color: accent },
          ],
          {
            ikGrips: [
              { chain: 'left_arm', offsetX: -34, offsetY: 0, weight: 1, bendDirection: 1 },
              { chain: 'right_arm', offsetX: 34, offsetY: 0, weight: 1, bendDirection: -1 },
            ],
          }
        ),
      ],
    };
  }

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.05,
    seatOffset: manifest.seatOffset ?? { x: 0, y: 12 },
    parts: [
      // Vertical rudder tail & horizontal stabilizers rising cleanly behind Gurilai's head
      boxPart('tail_fin', 'behind_character', 52, 46, 0, -206, [
        { op: 'poly', points: [[22, 4], [30, 4], [34, 42], [18, 42]], color: primary },
        { op: 'rect', x: 24, y: 2, w: 4, h: 4, color: '#EF4444' },
        { op: 'rect', x: 21, y: 12, w: 10, h: 4, color: secondary },
        { op: 'poly', points: [[4, 30], [48, 30], [44, 37], [8, 37]], color: primary },
        { op: 'rect', x: 8, y: 31, w: 36, h: 2, color: hi },
      ]),
      // Open wrap-around cockpit canopy frame & headrest behind Gurilai
      boxPart('cockpit_frame_back', 'behind_character', 62, 44, 0, -126, [
        { op: 'poly', points: [[12, 8], [50, 8], [56, 40], [6, 40]], color: primary },
        { op: 'poly', points: [[16, 10], [46, 10], [50, 36], [12, 36]], color: glass },
        { op: 'rect', x: 22, y: 18, w: 18, h: 16, color: dark },
        { op: 'rect', x: 24, y: 20, w: 14, h: 5, color: tintHex(dark, 0.25) },
      ]),
      // Wide left swept front-facing airfoil wing + strut + underwing turbine + port red nav light (~492px span)
      boxPart('left_wing', 'behind_character', 84, 32, -122, -88, [
        { op: 'poly', points: [[4, 10], [82, 6], [82, 17], [10, 17]], color: primary },
        { op: 'rect', x: 10, y: 8, w: 70, h: 3, color: hi },
        { op: 'rect', x: 14, y: 14, w: 62, h: 3, color: sh },
        { op: 'rect', x: 18, y: 11, w: 40, h: 2, color: secondary },
        // Red wingtip light
        { op: 'rect', x: 2, y: 9, w: 5, h: 7, color: '#EF4444' },
        // Underwing engine pod & landing strut
        { op: 'rect', x: 40, y: 16, w: 14, h: 11, color: metal },
        { op: 'rect', x: 43, y: 18, w: 8, h: 6, color: dark },
        { op: 'line', x1: 64, y1: 17, x2: 80, y2: 28, width: 2, color: metal },
      ]),
      // Symmetric right front-facing wing + starboard green nav light
      boxPart('right_wing', 'behind_character', 84, 32, 122, -88, [
        { op: 'poly', points: [[2, 6], [80, 10], [74, 17], [2, 17]], color: primary },
        { op: 'rect', x: 4, y: 8, w: 70, h: 3, color: hi },
        { op: 'rect', x: 8, y: 14, w: 62, h: 3, color: sh },
        { op: 'rect', x: 26, y: 11, w: 40, h: 2, color: secondary },
        // Green starboard wingtip light
        { op: 'rect', x: 77, y: 9, w: 5, h: 7, color: '#22C55E' },
        // Underwing engine pod & landing strut
        { op: 'rect', x: 30, y: 16, w: 14, h: 11, color: metal },
        { op: 'rect', x: 33, y: 18, w: 8, h: 6, color: dark },
        { op: 'line', x1: 20, y1: 17, x2: 4, y2: 28, width: 2, color: metal },
      ]),
      // Round front fuselage engine cowling + landing gear tires touching floor
      boxPart('fuselage_nose_gear', 'in_front_of_character', 76, 54, 0, -72, [
        // Landing gear struts + rubber wheels touching floor y=0
        { op: 'line', x1: 24, y1: 30, x2: 14, y2: 47, width: 3, color: metal },
        { op: 'line', x1: 52, y1: 30, x2: 62, y2: 47, width: 3, color: metal },
        { op: 'rect', x: 9, y: 42, w: 10, h: 10, color: '#111827' },
        { op: 'rect', x: 57, y: 42, w: 10, h: 10, color: '#111827' },
        { op: 'rect', x: 12, y: 45, w: 4, h: 4, color: metal },
        { op: 'rect', x: 60, y: 45, w: 4, h: 4, color: metal },
        // Rounded aircraft fuselage nose & cowl ring
        { op: 'ellipse', cx: 38, cy: 20, rx: 28, ry: 17, color: primary },
        { op: 'ellipse', cx: 38, cy: 17, rx: 24, ry: 12, color: hi },
        { op: 'ellipse', cx: 38, cy: 22, rx: 16, ry: 11, color: dark },
        { op: 'rect', x: 10, y: 18, w: 56, h: 4, color: accent },
        { op: 'ellipse', cx: 38, cy: 22, rx: 11, ry: 7, color: '#0F172A' },
        { op: 'rect', x: 34, y: 31, w: 8, h: 6, color: metal },
      ]),
      // High-speed spinning front cross propeller blades
      boxPart(
        'propeller',
        'in_front_of_character',
        62,
        62,
        0,
        -6,
        [
          { op: 'poly', points: [[28, 3], [34, 3], [33, 59], [29, 59]], color: '#E2E8F0' },
          { op: 'poly', points: [[3, 28], [59, 28], [59, 34], [3, 34]], color: '#CBD5E1' },
          { op: 'rect', x: 29, y: 4, w: 4, h: 4, color: accent },
          { op: 'rect', x: 29, y: 54, w: 4, h: 4, color: accent },
          { op: 'rect', x: 4, y: 29, w: 4, h: 4, color: accent },
          { op: 'rect', x: 54, y: 29, w: 4, h: 4, color: accent },
          { op: 'ellipse', cx: 31, cy: 31, rx: 6, ry: 6, color: primary },
          { op: 'ellipse', cx: 30, cy: 30, rx: 3, ry: 3, color: glow },
        ],
        { parentPartId: 'fuselage_nose_gear', motion: { type: 'spin', speed: 15, amplitude: 1, phase: 0 } }
      ),
      // Front-facing twin-grip aviation flight yoke coupled to Gurilai's hands
      boxPart(
        'flight_yoke',
        'in_front_of_character',
        38,
        14,
        0,
        -106,
        [
          { op: 'rect', x: 6, y: 8, w: 26, h: 3, color: metal },
          { op: 'rect', x: 3, y: 2, w: 5, h: 9, color: dark },
          { op: 'rect', x: 30, y: 2, w: 5, h: 9, color: dark },
          { op: 'rect', x: 15, y: 6, w: 8, h: 5, color: accent },
        ],
        {
          motion: { type: 'oscillate', speed: 3.4, amplitude: 0.14, phase: 0 },
          ikGrips: [
            { chain: 'left_arm', offsetX: -34, offsetY: 0, weight: 1, bendDirection: 1 },
            { chain: 'right_arm', offsetX: 34, offsetY: 0, weight: 1, bendDirection: -1 },
          ],
        }
      ),
    ],
  };
}

function buildSymmetricBicycle(
  manifest: AssetSpatialManifest,
  isMoto: boolean
): ArticulatedAssetSpec {
  const { primary, metal, glass, dark, glow } = manifest.palette;
  const hi = tintHex(primary, 0.25);

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.04,
    seatOffset: manifest.seatOffset ?? { x: 0, y: isMoto ? 12 : 14 },
    parts: [
      boxPart('saddle_and_post', 'behind_character', 30, 34, 0, -80, [
        { op: 'rect', x: 7, y: 4, w: 16, h: 6, color: dark },
        { op: 'rect', x: 9, y: 5, w: 12, h: 2, color: tintHex(dark, 0.28) },
        { op: 'rect', x: 13, y: 10, w: 4, h: 20, color: metal },
      ]),
      boxPart('front_fork_wheel', 'between_legs', isMoto ? 44 : 26, 54, 0, -28, [
        ...(isMoto
          ? ([
              { op: 'rect', x: 4, y: 24, w: 8, h: 12, color: metal },
              { op: 'rect', x: 32, y: 24, w: 8, h: 12, color: metal },
              { op: 'rect', x: 12, y: 4, w: 4, h: 36, color: metal },
              { op: 'rect', x: 28, y: 4, w: 4, h: 36, color: metal },
              { op: 'rect', x: 15, y: 14, w: 14, h: 6, color: primary },
              { op: 'rect', x: 16, y: 20, w: 12, h: 31, color: '#111827' },
              { op: 'rect', x: 19, y: 24, w: 6, h: 24, color: '#334155' },
            ] as ShapeList)
          : ([
              { op: 'rect', x: 10, y: 2, w: 6, h: 12, color: primary },
              { op: 'rect', x: 6, y: 12, w: 3, h: 24, color: primary },
              { op: 'rect', x: 17, y: 12, w: 3, h: 24, color: hi },
              { op: 'rect', x: 9, y: 14, w: 8, h: 4, color: tintHex(primary, -0.22) },
              { op: 'rect', x: 10, y: 18, w: 6, h: 33, color: '#111827' },
              { op: 'rect', x: 12, y: 21, w: 2, h: 28, color: '#475569' },
              { op: 'rect', x: 6, y: 34, w: 14, h: 3, color: metal },
            ] as ShapeList)),
      ]),
      boxPart(
        'handlebar',
        'in_front_of_character',
        56,
        22,
        0,
        -114,
        [
          ...(isMoto
            ? ([
                { op: 'rect', x: 18, y: 2, w: 20, h: 8, color: glass },
                { op: 'rect', x: 14, y: 9, w: 28, h: 11, color: primary },
              ] as ShapeList)
            : ([] as ShapeList)),
          { op: 'rect', x: 10, y: 8, w: 36, h: 3, color: metal },
          { op: 'rect', x: 2, y: 7, w: 9, h: 5, color: dark },
          { op: 'rect', x: 45, y: 7, w: 9, h: 5, color: dark },
          { op: 'rect', x: 26, y: 11, w: 4, h: 9, color: metal },
          { op: 'rect', x: 24, y: 7, w: 8, h: 7, color: glow },
        ],
        {
          motion: { type: 'oscillate', speed: 3.5, amplitude: 0.09, phase: 0 },
          ikGrips: [
            { chain: 'left_arm', offsetX: -38, offsetY: 0, weight: 1, bendDirection: 1 },
            { chain: 'right_arm', offsetX: 38, offsetY: 0, weight: 1, bendDirection: -1 },
          ],
        }
      ),
      boxPart(
        'left_pedal',
        'in_front_of_character',
        12,
        8,
        -24,
        -34,
        [{ op: 'rect', x: 2, y: 2, w: 8, h: 4, color: dark }],
        {
          motion: isMoto ? undefined : { type: 'pedal_orbit', speed: 5.5, amplitude: 1, radiusX: 6, radiusY: 11, phase: 0 },
          ikGrips: [{ chain: 'left_leg', offsetX: 0, offsetY: 0, weight: 1, bendDirection: 1 }],
        }
      ),
      boxPart(
        'right_pedal',
        'in_front_of_character',
        12,
        8,
        24,
        -34,
        [{ op: 'rect', x: 2, y: 2, w: 8, h: 4, color: dark }],
        {
          motion: isMoto ? undefined : { type: 'pedal_orbit', speed: 5.5, amplitude: 1, radiusX: 6, radiusY: 11, phase: Math.PI },
          ikGrips: [{ chain: 'right_leg', offsetX: 0, offsetY: 0, weight: 1, bendDirection: -1 }],
        }
      ),
    ],
  };
}

function buildBoat(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const { primary, secondary, accent, metal, dark } = manifest.palette;
  const hi = tintHex(primary, 0.25);

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.05,
    seatOffset: manifest.seatOffset ?? { x: 0, y: 12 },
    parts: [
      boxPart('boat_cabin_rail', 'behind_character', 96, 48, 0, -108, [
        { op: 'rect', x: 10, y: 14, w: 76, h: 4, color: accent },
        { op: 'rect', x: 12, y: 18, w: 4, h: 24, color: metal },
        { op: 'rect', x: 80, y: 18, w: 4, h: 24, color: metal },
        { op: 'rect', x: 12, y: 34, w: 72, h: 10, color: secondary },
      ]),
      boxPart('boat_hull_bow', 'in_front_of_character', 106, 46, 0, -48, [
        { op: 'poly', points: [[4, 8], [102, 8], [86, 36], [20, 36]], color: primary },
        { op: 'rect', x: 8, y: 10, w: 90, h: 5, color: hi },
        { op: 'rect', x: 14, y: 20, w: 78, h: 4, color: secondary },
        { op: 'rect', x: 48, y: 8, w: 10, h: 28, color: tintHex(primary, -0.25) },
        // White ocean bow wave at floor
        { op: 'rect', x: 6, y: 35, w: 94, h: 7, color: '#38BDF8' },
        { op: 'rect', x: 12, y: 35, w: 82, h: 3, color: '#F8FAFC' },
      ]),
      boxPart(
        'helm_wheel',
        'in_front_of_character',
        34,
        18,
        0,
        -106,
        [
          { op: 'ellipse', cx: 17, cy: 9, rx: 11, ry: 6, hollow: true, thickness: 2, color: '#92400E' },
          { op: 'line', x1: 5, y1: 9, x2: 29, y2: 9, width: 2, color: accent },
          { op: 'rect', x: 14, y: 6, w: 6, h: 6, color: dark },
        ],
        {
          motion: { type: 'oscillate', speed: 3, amplitude: 0.14, phase: 0 },
          ikGrips: [
            { chain: 'left_arm', offsetX: -34, offsetY: 0, weight: 1, bendDirection: 1 },
            { chain: 'right_arm', offsetX: 34, offsetY: 0, weight: 1, bendDirection: -1 },
          ],
        }
      ),
    ],
  };
}

function buildRocket(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const { primary, secondary, accent, metal, glass, glow } = manifest.palette;
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.05,
    seatOffset: manifest.seatOffset ?? { x: 0, y: 12 },
    parts: [
      boxPart('rocket_nose_fins', 'behind_character', 96, 86, 0, -148, [
        { op: 'poly', points: [[48, 2], [68, 28], [28, 28]], color: primary },
        { op: 'rect', x: 26, y: 28, w: 44, h: 52, color: secondary },
        { op: 'ellipse', cx: 48, cy: 48, rx: 14, ry: 14, color: glass },
        { op: 'poly', points: [[26, 48], [6, 80], [26, 76]], color: primary },
        { op: 'poly', points: [[70, 48], [90, 80], [70, 76]], color: primary },
      ]),
      boxPart(
        'rocket_hull_thruster',
        'in_front_of_character',
        72,
        56,
        0,
        -52,
        [
          { op: 'rect', x: 14, y: 2, w: 44, h: 32, color: secondary },
          { op: 'rect', x: 14, y: 8, w: 44, h: 5, color: primary },
          { op: 'rect', x: 22, y: 34, w: 28, h: 8, color: metal },
          { op: 'poly', points: [[24, 42], [48, 42], [42, 54], [30, 54]], color: '#F97316' },
          { op: 'poly', points: [[29, 42], [43, 42], [38, 50], [34, 50]], color: glow },
        ],
        { motion: { type: 'oscillate', speed: 12, amplitude: 0.02, phase: 0 } }
      ),
    ],
  };
}

function resolveGroundedPlacement(manifest: AssetSpatialManifest): {
  isTabletop: boolean;
  x: number;
  y: number;
  pivotY: number;
} {
  const text = `${manifest.itemName} ${manifest.structuralSummary} ${manifest.frontViewNotes ?? ''} ${manifest.variant ?? ''}`.toLowerCase();
  const bp0 = manifest.partsBlueprint?.[0];
  const isComputerTop = manifest.archetype === 'laptop' || manifest.archetype === 'monitor';
  const isTabletopKeyword =
    /\b(?:(?:on|onto|upon|placed\s+on|resting\s+on|sitting\s+on)\s+(?:the\s+|a\s+|an\s+)?(?:(?:left|right|center|middle|front|back|top)\s+(?:side\s+)?of\s+(?:the\s+|a\s+|an\s+)?)?(?:desk|table|it|surface|top)|tabletop|desktop|beside\s+the\s+(?:laptop|monitor)|next\s+to\s+the\s+(?:laptop|monitor))\b|روی\s*(?:سمت\s*(?:چپ|راست)\s*)?(?:میز|اون|آن)|رویش|بالای\s*میز|کنار\s*(?:لپ.?تاپ|مانیتور)/i.test(
      text
    );
  const isTabletopY =
    typeof bp0?.centerY === 'number' && bp0.centerY <= -75 && bp0.centerY >= -140;
  const isTabletop = isComputerTop || isTabletopKeyword || isTabletopY;

  const wantsLeft =
    /\b(far\s*left|on\s+(?:the\s+)?left|left\s+side|to\s+the\s+left)\b|سمت\s*چپ|طرف\s*چپ|(?:^|[\s،,.])چپ(?:[\s،,.]|$)/i.test(
      text
    );
  const wantsRight =
    /\b(far\s*right|on\s+(?:the\s+)?right|right\s+side|to\s+the\s+right)\b|سمت\s*راست|طرف\s*راست|(?:^|[\s،,.])راست(?:[\s،,.]|$)/i.test(
      text
    );

  let x: number;
  if (wantsLeft && !wantsRight) {
    x = isTabletop ? -48 : -88;
  } else if (wantsRight && !wantsLeft) {
    x = isTabletop ? 48 : 88;
  } else if (typeof bp0?.centerX === 'number' && Math.abs(bp0.centerX) >= 8) {
    x = isTabletop
      ? Math.max(-88, Math.min(88, Math.round(bp0.centerX)))
      : Math.max(-140, Math.min(140, Math.round(bp0.centerX)));
  } else {
    x = isTabletop ? (isComputerTop ? 0 : 52) : 54;
  }

  const y = manifest.archetype === 'monitor' ? -104 : isTabletop ? -102 : -4;
  const pivotY = isTabletop ? 0.92 : 0.94;
  return { isTabletop, x, y, pivotY };
}

function buildLaptop(manifest: AssetSpatialManifest, isGrounded: boolean): ArticulatedAssetSpec {
  const { primary, metal, glass, dark, glow, accent } = manifest.palette;
  const fullTxt = `${manifest.itemName ?? ''} ${manifest.structuralSummary ?? ''} ${manifest.frontViewNotes ?? ''} ${manifest.variant ?? ''}`.toLowerCase();
  const isRearView =
    /\b(back\s*view|rear\s*view|from\s*(?:the\s*)?back|from\s*behind|backside|back\s*lid|rear\s*lid|back\s*shell|rear\s*shell|rear)\b|از\s*پشت|پشت\s*لپ|نمای\s*پشت|پشتی|پشتش/.test(
      fullTxt
    );
  const chassis =
    primary && !/^#(dc2626|f8fafc|ffffff)$/i.test(primary)
      ? primary
      : metal || '#94A3B8';
  const chassisHi = tintHex(chassis, 0.28);
  const chassisSh = tintHex(chassis, -0.3);
  const placement = isGrounded ? resolveGroundedPlacement(manifest) : null;

  const isApple = /\b(apple|macbook|mac)\b|اپل|مک\s*بوک|مک‌بوک/.test(fullTxt);

  const shapes: ShapeList = isRearView
    ? [
        // Brushed-metal REAR lid outer shell (no front screen/keyboard facing viewer!)
        { op: 'rect', x: 4, y: 2, w: 34, h: 19, color: chassis },
        { op: 'rect', x: 5, y: 2, w: 32, h: 2, color: chassisHi },
        { op: 'rect', x: 5, y: 19, w: 32, h: 2, color: chassisSh },
        { op: 'rect', x: 6, y: 4, w: 30, h: 14, color: tintHex(chassis, 0.08) },
        // Subtle diagonal metallic sheen across back lid
        { op: 'line', x1: 8, y1: 16, x2: 18, y2: 4, width: 2, color: chassisHi },
        // Centered glowing / chrome brand emblem on rear lid
        ...(isApple
          ? ([
              { op: 'ellipse', cx: 21, cy: 11, rx: 3, ry: 3, color: '#F8FAFC' },
              { op: 'rect', x: 21, y: 6, w: 2, h: 2, color: '#F8FAFC' },
              { op: 'rect', x: 23, y: 10, w: 2, h: 2, color: tintHex(chassis, 0.08) },
            ] as ShapeList)
          : ([
              { op: 'ellipse', cx: 21, cy: 11, rx: 3, ry: 3, color: glow || '#E2E8F0' },
              { op: 'ellipse', cx: 21, cy: 11, rx: 2, ry: 2, color: accent || '#38BDF8' },
            ] as ShapeList)),
        // Rear clutch hinge barrel & exhaust cooling vents
        { op: 'rect', x: 6, y: 21, w: 30, h: 3, color: dark },
        { op: 'rect', x: 10, y: 22, w: 4, h: 1, color: '#475569' },
        { op: 'rect', x: 16, y: 22, w: 4, h: 1, color: '#475569' },
        { op: 'rect', x: 22, y: 22, w: 4, h: 1, color: '#475569' },
        { op: 'rect', x: 28, y: 22, w: 4, h: 1, color: '#475569' },
        // Rear lower base lip + rubber feet
        { op: 'poly', points: [[4, 24], [38, 24], [39, 26], [3, 26]], color: chassisSh },
        { op: 'rect', x: 6, y: 25, w: 4, h: 1, color: '#0F172A' },
        { op: 'rect', x: 32, y: 25, w: 4, h: 1, color: '#0F172A' },
        // Rear USB-C / HDMI port hints on base edge
        { op: 'rect', x: 13, y: 24, w: 3, h: 1, color: '#0F172A' },
        { op: 'rect', x: 26, y: 24, w: 3, h: 1, color: '#0F172A' },
      ]
    : [
        // Upper 16:10 laptop lid + brushed aluminum border (FRONT view)
        { op: 'rect', x: 6, y: 2, w: 30, h: 16, color: chassis },
        { op: 'rect', x: 7, y: 2, w: 28, h: 1, color: chassisHi },
        { op: 'rect', x: 8, y: 4, w: 26, h: 13, color: '#0F172A' },
        // Glowing crisp UI code/dashboard pixels inside display
        { op: 'rect', x: 10, y: 5, w: 22, h: 10, color: '#1E293B' },
        { op: 'rect', x: 11, y: 6, w: 7, h: 2, color: glass },
        { op: 'rect', x: 19, y: 6, w: 5, h: 2, color: '#4ADE80' },
        { op: 'rect', x: 11, y: 9, w: 12, h: 1, color: '#CBD5E1' },
        { op: 'rect', x: 11, y: 11, w: 9, h: 1, color: accent },
        { op: 'rect', x: 25, y: 9, w: 5, h: 5, color: '#0EA5E9' },
        { op: 'rect', x: 26, y: 10, w: 2, h: 2, color: glow },
        // Hinge bar + trapezoid front keyboard deck
        { op: 'rect', x: 7, y: 17, w: 28, h: 2, color: dark },
        { op: 'poly', points: [[6, 19], [36, 19], [40, 26], [2, 26]], color: chassis },
        { op: 'rect', x: 3, y: 24, w: 36, h: 2, color: chassisSh },
        // Dark keyboard well + individual keycap highlights + touchpad
        { op: 'rect', x: 8, y: 20, w: 26, h: 3, color: '#1E293B' },
        { op: 'rect', x: 9, y: 20, w: 3, h: 1, color: '#CBD5E1' },
        { op: 'rect', x: 13, y: 20, w: 3, h: 1, color: '#CBD5E1' },
        { op: 'rect', x: 17, y: 20, w: 3, h: 1, color: '#CBD5E1' },
        { op: 'rect', x: 21, y: 20, w: 3, h: 1, color: '#CBD5E1' },
        { op: 'rect', x: 25, y: 20, w: 3, h: 1, color: '#CBD5E1' },
        { op: 'rect', x: 29, y: 20, w: 3, h: 1, color: '#CBD5E1' },
        { op: 'rect', x: 10, y: 22, w: 22, h: 1, color: '#94A3B8' },
        { op: 'rect', x: 16, y: 24, w: 10, h: 2, color: chassisSh },
      ];

  const screenPart = boxPart(
    isRearView ? 'laptop_rear_lid_and_hinge' : 'laptop_screen_and_deck',
    isGrounded ? 'in_front_of_character' : 'with_socket',
    42,
    28,
    placement ? placement.x : 0,
    placement ? placement.y : 0,
    shapes,
    {
      pivotX: 0.5,
      pivotY: isGrounded ? 0.92 : 0.78,
    }
  );

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: isGrounded ? 'ground' : 'socket',
    defaultScale: isGrounded ? 1.08 : 1,
    parts: [screenPart],
  };
}

function buildMonitor(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const { metal, glass, accent, dark } = manifest.palette;
  const placement = resolveGroundedPlacement(manifest);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.05,
    parts: [
      boxPart('monitor_screen', 'in_front_of_character', 58, 42, placement.x, -104, [
        { op: 'rect', x: 4, y: 2, w: 50, h: 28, color: dark },
        { op: 'rect', x: 6, y: 4, w: 46, h: 24, color: '#0F172A' },
        { op: 'rect', x: 8, y: 6, w: 18, h: 3, color: glass },
        { op: 'rect', x: 8, y: 11, w: 26, h: 2, color: '#4ADE80' },
        { op: 'rect', x: 8, y: 15, w: 20, h: 2, color: accent },
        { op: 'rect', x: 36, y: 10, w: 14, h: 14, color: '#1E293B' },
        { op: 'rect', x: 38, y: 12, w: 10, h: 10, color: '#0EA5E9' },
        // Aluminum neck & flat monitor stand
        { op: 'rect', x: 25, y: 30, w: 8, h: 8, color: metal },
        { op: 'rect', x: 17, y: 37, w: 24, h: 3, color: tintHex(metal, -0.22) },
      ], { pivotX: 0.5, pivotY: 0.92 }),
    ],
  };
}

function buildDesk(manifest: AssetSpatialManifest, isSimpleTable: boolean): ArticulatedAssetSpec {
  const { primary, secondary, metal } = manifest.palette;
  const wood = /^#(ffffff|e2e8f0|dc2626)$/i.test(primary) ? '#92400E' : primary;
  const woodHi = tintHex(wood, 0.25);
  const woodSh = tintHex(wood, -0.32);

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.05,
    parts: [
      boxPart('desk_front', 'in_front_of_character', 106, 38, 0, -52, [
        // Wide beveled desktop surface at y = -102 where arms/laptop rest cleanly
        { op: 'rect', x: 3, y: 2, w: 100, h: 6, color: wood },
        { op: 'rect', x: 4, y: 2, w: 98, h: 2, color: woodHi },
        { op: 'rect', x: 3, y: 7, w: 100, h: 2, color: woodSh },
        ...(isSimpleTable
          ? ([
              { op: 'rect', x: 9, y: 9, w: 7, h: 27, color: woodSh },
              { op: 'rect', x: 90, y: 9, w: 7, h: 27, color: woodSh },
              { op: 'rect', x: 16, y: 9, w: 74, h: 4, color: wood },
            ] as ShapeList)
          : ([
              // Center modesty panel + keyboard tray apron
              { op: 'rect', x: 28, y: 9, w: 50, h: 12, color: woodSh },
              { op: 'rect', x: 30, y: 11, w: 46, h: 2, color: secondary || metal },
              // Left 3-drawer cabinet pedestal down to floor
              { op: 'rect', x: 6, y: 9, w: 22, h: 27, color: wood },
              { op: 'rect', x: 8, y: 11, w: 18, h: 7, color: woodSh },
              { op: 'rect', x: 14, y: 14, w: 6, h: 2, color: metal },
              { op: 'rect', x: 8, y: 19, w: 18, h: 7, color: woodSh },
              { op: 'rect', x: 14, y: 22, w: 6, h: 2, color: metal },
              { op: 'rect', x: 8, y: 27, w: 18, h: 8, color: woodSh },
              { op: 'rect', x: 14, y: 30, w: 6, h: 2, color: metal },
              // Right 3-drawer cabinet pedestal down to floor
              { op: 'rect', x: 78, y: 9, w: 22, h: 27, color: wood },
              { op: 'rect', x: 80, y: 11, w: 18, h: 7, color: woodSh },
              { op: 'rect', x: 86, y: 14, w: 6, h: 2, color: metal },
              { op: 'rect', x: 80, y: 19, w: 18, h: 7, color: woodSh },
              { op: 'rect', x: 86, y: 22, w: 6, h: 2, color: metal },
              { op: 'rect', x: 80, y: 27, w: 18, h: 8, color: woodSh },
              { op: 'rect', x: 86, y: 30, w: 6, h: 2, color: metal },
            ] as ShapeList)),
      ]),
    ],
  };
}

function buildSeatFurniture(
  manifest: AssetSpatialManifest,
  kind: 'chair' | 'sofa' | 'throne'
): ArticulatedAssetSpec {
  const { primary, secondary, accent, metal } = manifest.palette;
  const fill = kind === 'throne' ? accent || '#FACC15' : primary;
  const cushion = kind === 'throne' ? '#DC2626' : secondary || tintHex(fill, 0.2);
  const shade = tintHex(fill, -0.3);
  const w = kind === 'sofa' ? 104 : 68;
  const h = kind === 'throne' ? 88 : 74;

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.05,
    seatOffset: manifest.seatOffset ?? { x: 0, y: 12 },
    parts: [
      boxPart('seat_backrest', 'behind_character', w, h, 0, -Math.round(h * 1.45), [
        // Backrest silhouette (royal crown peak on throne, plush wide back on sofa, sculpted chair back)
        ...(kind === 'throne'
          ? ([
              { op: 'poly', points: [[14, 16], [24, 2], [34, 14], [44, 2], [54, 16]], color: fill },
              { op: 'rect', x: 12, y: 15, w: 44, h: 38, color: fill },
              { op: 'rect', x: 16, y: 19, w: 36, h: 30, color: cushion },
              { op: 'rect', x: 31, y: 8, w: 6, h: 6, color: '#38BDF8' },
            ] as ShapeList)
          : ([
              { op: 'rect', x: 10, y: 4, w: w - 20, h: 42, color: fill },
              { op: 'rect', x: 14, y: 8, w: w - 28, h: 32, color: tintHex(fill, 0.18) },
              { op: 'rect', x: 18, y: 14, w: Math.round((w - 40) / 2), h: 12, color: shade },
              { op: 'rect', x: Math.round(w / 2) + 2, y: 14, w: Math.round((w - 40) / 2), h: 12, color: shade },
            ] as ShapeList)),
        // Seat cushion
        { op: 'rect', x: 6, y: 44, w: w - 12, h: 12, color: fill },
        { op: 'rect', x: 8, y: 44, w: w - 16, h: 4, color: tintHex(fill, 0.28) },
        // Legs reaching down toward y=0
        { op: 'rect', x: 10, y: 56, w: 7, h: h - 58, color: kind === 'chair' ? metal : shade },
        { op: 'rect', x: w - 17, y: 56, w: 7, h: h - 58, color: kind === 'chair' ? metal : shade },
      ]),
      boxPart('seat_armrests', 'in_front_of_character', w, 18, 0, -56, [
        { op: 'rect', x: 2, y: 3, w: 12, h: 11, color: fill },
        { op: 'rect', x: 3, y: 4, w: 10, h: 3, color: tintHex(fill, 0.25) },
        { op: 'rect', x: w - 14, y: 3, w: 12, h: 11, color: fill },
        { op: 'rect', x: w - 13, y: 4, w: 10, h: 3, color: tintHex(fill, 0.25) },
      ]),
    ],
  };
}

function buildPiano(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const { primary, accent } = manifest.palette;
  const cabinet = /^#(dc2626|ef4444)$/i.test(primary) ? '#111827' : primary;
  const hi = tintHex(cabinet, 0.25);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.04,
    parts: [
      boxPart('piano_front', 'in_front_of_character', 98, 56, 0, -76, [
        // Music desk & upright body
        { op: 'rect', x: 26, y: 2, w: 46, h: 10, color: cabinet },
        { op: 'rect', x: 34, y: 3, w: 30, h: 8, color: '#F8FAFC' },
        { op: 'rect', x: 36, y: 5, w: 12, h: 1, color: '#1E293B' },
        { op: 'rect', x: 50, y: 5, w: 12, h: 1, color: '#1E293B' },
        // Main lid + black & white ivory keybed
        { op: 'rect', x: 6, y: 12, w: 86, h: 14, color: cabinet },
        { op: 'rect', x: 8, y: 13, w: 82, h: 2, color: hi },
        { op: 'rect', x: 9, y: 16, w: 80, h: 8, color: '#FFFFFF' },
        // Crisp alternating black sharps
        { op: 'rect', x: 13, y: 16, w: 3, h: 5, color: '#0F172A' },
        { op: 'rect', x: 19, y: 16, w: 3, h: 5, color: '#0F172A' },
        { op: 'rect', x: 29, y: 16, w: 3, h: 5, color: '#0F172A' },
        { op: 'rect', x: 35, y: 16, w: 3, h: 5, color: '#0F172A' },
        { op: 'rect', x: 41, y: 16, w: 3, h: 5, color: '#0F172A' },
        { op: 'rect', x: 51, y: 16, w: 3, h: 5, color: '#0F172A' },
        { op: 'rect', x: 57, y: 16, w: 3, h: 5, color: '#0F172A' },
        { op: 'rect', x: 67, y: 16, w: 3, h: 5, color: '#0F172A' },
        { op: 'rect', x: 73, y: 16, w: 3, h: 5, color: '#0F172A' },
        { op: 'rect', x: 79, y: 16, w: 3, h: 5, color: '#0F172A' },
        // Lower cabinet legs + brass pedals at base
        { op: 'rect', x: 10, y: 26, w: 10, h: 28, color: cabinet },
        { op: 'rect', x: 78, y: 26, w: 10, h: 28, color: cabinet },
        { op: 'rect', x: 20, y: 26, w: 58, h: 24, color: tintHex(cabinet, -0.15) },
        { op: 'rect', x: 42, y: 49, w: 14, h: 5, color: accent || '#FACC15' },
      ], {
        ikGrips: [
          { chain: 'left_arm', offsetX: -34, offsetY: -36, weight: 1, bendDirection: 1 },
          { chain: 'right_arm', offsetX: 34, offsetY: -36, weight: 1, bendDirection: -1 },
        ],
      }),
    ],
  };
}

function buildHeadwearSpec(manifest: AssetSpatialManifest): ArticulatedAssetSpec | null {
  const { primary, secondary, accent, glass, glow } = manifest.palette;

  if (manifest.archetype === 'crown') {
    const gold = /^#(dc2626|1e293b)$/i.test(accent) ? '#FACC15' : accent || primary;
    const rows = [
      '......a......aa',
      '.....aHa....aHa',
      '.....aGa....aGa',
      '.aa..aGa...aGGa',
      'aHaa.aGGa..aGGa',
      'aGGa.aGGGa.aGGa',
      'aGGaaaGGGGaaGGa',
      'aGGGGGGGGGGGGGa',
      'aGRRGGGGGBBGGGa',
      'aGrrGGGGGBBGGGa',
      'aSSSSSSSSSSSSSa',
    ].map(mirrorGridRow);

    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode: 'socket',
      defaultScale: 1,
      parts: [
        boxPart(
          'royal_crown',
          'with_socket',
          32,
          15,
          0,
          0,
          [
            {
              op: 'pixels',
              x: 1,
              y: 2,
              rows,
              palette: { a: '#0D0C12', G: gold, H: '#FEF08A', S: '#B45309', R: '#EF4444', r: '#FCA5A5', B: '#38BDF8' },
            },
          ],
          { pivotX: 0.5, pivotY: 0.9, outline: false }
        ),
      ],
    };
  }

  if (manifest.archetype === 'cap' || manifest.archetype === 'cowboy_hat' || manifest.archetype === 'beanie' || manifest.archetype === 'helmet') {
    const fill = pickManifestColor(primary, '#DC2626');
    const hi = tintHex(fill, 0.28);
    const bright = tintHex(fill, 0.42);
    const sh = tintHex(fill, -0.26);
    const deep = tintHex(fill, -0.4);
    const brim = secondary && !/^#e2e8f0$/i.test(secondary) ? secondary : tintHex(fill, -0.24);
    const brimHi = tintHex(brim, 0.24);
    const brimSh = tintHex(brim, -0.3);
    const bandCol = pickManifestColor(accent, '#FACC15');
    const isCowboy = manifest.archetype === 'cowboy_hat';
    const isHelmet = manifest.archetype === 'helmet';
    const isBeanie = manifest.archetype === 'beanie';

    const shapes: ShapeList = isCowboy
      ? [
          // Crown with sculpted pinched top & cel shading
          { op: 'poly', points: [[11, 10], [12, 3], [16, 2], [20, 4], [24, 2], [28, 3], [29, 10]], color: fill },
          { op: 'poly', points: [[12, 3], [16, 2], [20, 4], [19, 6], [13, 6]], color: hi },
          { op: 'rect', x: 16, y: 2, w: 8, h: 2, color: sh },
          { op: 'rect', x: 12, y: 5, w: 3, h: 4, color: bright },
          { op: 'rect', x: 25, y: 4, w: 3, h: 6, color: sh },
          // Leather hatband & golden buckle
          { op: 'rect', x: 10, y: 9, w: 20, h: 2, color: '#292524' },
          { op: 'rect', x: 10, y: 9, w: 20, h: 1, color: '#57534E' },
          { op: 'rect', x: 17, y: 8, w: 6, h: 3, color: bandCol },
          { op: 'rect', x: 18, y: 9, w: 4, h: 1, color: '#FEF08A' },
          // Sweeping upturned cowboy brim
          { op: 'poly', points: [[1, 8], [5, 7], [10, 11], [30, 11], [35, 7], [39, 8], [37, 13], [30, 15], [10, 15], [3, 13]], color: brim },
          { op: 'rect', x: 8, y: 11, w: 24, h: 2, color: brimHi },
          { op: 'rect', x: 10, y: 14, w: 20, h: 1, color: brimSh },
          { op: 'rect', x: 2, y: 8, w: 3, h: 2, color: hi },
          { op: 'rect', x: 35, y: 8, w: 3, h: 2, color: sh },
        ]
      : isHelmet
        ? [
            // Rounded armored dome with racing stripe & glossy visor
            { op: 'ellipse', cx: 18, cy: 11, rx: 14, ry: 9, color: fill },
            { op: 'ellipse', cx: 16, cy: 9, rx: 10, ry: 6, color: hi },
            { op: 'ellipse', cx: 22, cy: 13, rx: 9, ry: 6, color: sh },
            { op: 'rect', x: 15, y: 2, w: 6, h: 7, color: '#F8FAFC' },
            { op: 'rect', x: 17, y: 2, w: 2, h: 7, color: bandCol },
            { op: 'rect', x: 5, y: 9, w: 26, h: 2, color: '#334155' },
            { op: 'poly', points: [[5, 10], [31, 10], [29, 17], [7, 17]], color: '#0F172A' },
            { op: 'poly', points: [[7, 11], [29, 11], [27, 16], [9, 16]], color: glass },
            { op: 'line', x1: 9, y1: 12, x2: 14, y2: 15, width: 2, color: '#FFFFFF' },
            { op: 'rect', x: 24, y: 12, w: 3, h: 2, color: '#38BDF8' },
            { op: 'rect', x: 4, y: 11, w: 2, h: 5, color: deep },
            { op: 'rect', x: 30, y: 11, w: 2, h: 5, color: deep },
          ]
        : isBeanie
          ? [
              // Fluffy top pom-pom with specular dots
              { op: 'ellipse', cx: 16, cy: 3, rx: 4, ry: 3, color: '#F8FAFC' },
              { op: 'rect', x: 14, y: 1, w: 3, h: 2, color: '#FFFFFF' },
              { op: 'rect', x: 16, y: 4, w: 3, h: 1, color: '#CBD5E1' },
              // Knit domed body with ribbed stripes
              { op: 'poly', points: [[4, 12], [6, 6], [11, 4], [21, 4], [26, 6], [28, 12]], color: fill },
              { op: 'rect', x: 8, y: 5, w: 3, h: 6, color: hi },
              { op: 'rect', x: 13, y: 4, w: 3, h: 7, color: bright },
              { op: 'rect', x: 18, y: 4, w: 3, h: 7, color: sh },
              { op: 'rect', x: 23, y: 6, w: 3, h: 5, color: deep },
              // Folded ribbed cuff
              { op: 'rect', x: 2, y: 11, w: 28, h: 5, color: brim },
              { op: 'rect', x: 3, y: 11, w: 26, h: 1, color: brimHi },
              { op: 'rect', x: 5, y: 12, w: 2, h: 3, color: brimSh },
              { op: 'rect', x: 10, y: 12, w: 2, h: 3, color: brimSh },
              { op: 'rect', x: 15, y: 12, w: 2, h: 3, color: brimSh },
              { op: 'rect', x: 20, y: 12, w: 2, h: 3, color: brimSh },
              { op: 'rect', x: 25, y: 12, w: 2, h: 3, color: brimSh },
              { op: 'rect', x: 22, y: 12, w: 4, h: 3, color: bandCol },
            ]
          : [
              // Sculpted baseball cap crown with seam panels, top button, front emblem & curved visor
              { op: 'poly', points: [[5, 11], [7, 4], [13, 2], [21, 2], [27, 4], [29, 11]], color: fill },
              { op: 'rect', x: 15, y: 1, w: 4, h: 2, color: brim },
              { op: 'poly', points: [[7, 10], [9, 4], [14, 3], [14, 10]], color: hi },
              { op: 'rect', x: 10, y: 4, w: 3, h: 2, color: bright },
              { op: 'poly', points: [[21, 3], [26, 4], [28, 10], [21, 10]], color: sh },
              { op: 'line', x1: 12, y1: 3, x2: 11, y2: 10, width: 1, color: deep },
              { op: 'line', x1: 22, y1: 3, x2: 23, y2: 10, width: 1, color: deep },
              // Crisp front badge
              { op: 'rect', x: 14, y: 5, w: 6, h: 4, color: '#F8FAFC' },
              { op: 'rect', x: 15, y: 6, w: 4, h: 2, color: bandCol },
              // Curved shaded front visor
              { op: 'poly', points: [[2, 12], [6, 10], [28, 10], [32, 12], [30, 15], [4, 15]], color: brim },
              { op: 'rect', x: 7, y: 11, w: 20, h: 2, color: brimHi },
              { op: 'rect', x: 5, y: 14, w: 24, h: 1, color: brimSh },
            ];

    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode: 'socket',
      defaultScale: 1,
      parts: [
        boxPart('headwear_hat', 'with_socket', isCowboy ? 40 : isHelmet ? 36 : 34, isHelmet ? 21 : 17, 0, 0, shapes, {
          pivotX: 0.5,
          pivotY: isHelmet ? 0.72 : 0.9,
        }),
      ],
    };
  }

  if (manifest.archetype === 'halo') {
    const gold = accent || '#FACC15';
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode: 'socket',
      defaultScale: 1,
      parts: [
        boxPart('golden_halo', 'with_socket', 32, 12, 0, 0, [
          { op: 'ellipse', cx: 16, cy: 6, rx: 13, ry: 4, hollow: true, thickness: 2, color: gold },
          { op: 'rect', x: 9, y: 2, w: 14, h: 1, color: glow },
          { op: 'rect', x: 5, y: 3, w: 3, h: 1, color: '#FFFFFF' },
          { op: 'rect', x: 24, y: 3, w: 3, h: 1, color: '#FFFFFF' },
        ]),
      ],
    };
  }

  return null;
}

function buildSyringeOrIvDrip(manifest: AssetSpatialManifest, isGrounded: boolean): ArticulatedAssetSpec {
  const { accent, metal, dark } = manifest.palette;
  const fullTxt = `${manifest.itemName ?? ''} ${manifest.structuralSummary ?? ''} ${manifest.frontViewNotes ?? ''} ${manifest.variant ?? ''}`.toLowerCase();
  const isIvWord = /سرم|iv|drip|infusion/.test(fullTxt);
  const isExplicitStand = /stand|پایه|استند/.test(fullTxt);
  const isHandAttached =
    !isExplicitStand &&
    (manifest.physicsMode === 'attached' ||
      manifest.socket === 'right_hand_grip' ||
      manifest.socket === 'left_hand_grip' ||
      manifest.socket === 'right_wrist' ||
      manifest.socket === 'left_wrist' ||
      /دست|مچ|بازو|hand|wrist|arm|attached|وصل/.test(fullTxt));

  // Hand-attached IV / serum bag with silicone tubing terminating right into the hand/wrist pivot!
  if (isIvWord && isHandAttached && !isGrounded) {
    const liquidCol = accent && accent !== '#FACC15' ? accent : '#38BDF8';
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode: 'socket',
      defaultScale: 1.05,
      parts: [
        boxPart('hand_iv_drip_bag', 'with_socket', 24, 54, 0, 0, [
          // Top hang loop / metal eyelet
          { op: 'rect', x: 9, y: 1, w: 6, h: 3, color: metal },
          { op: 'rect', x: 11, y: 2, w: 2, h: 2, color: '#0F172A' },
          // Clear vinyl IV saline bag shell
          { op: 'poly', points: [[6, 5], [18, 5], [20, 9], [20, 26], [17, 29], [7, 29], [4, 26], [4, 9]], color: '#E0F2FE' },
          // Liquid saline fill + top meniscus + vertical specular highlight
          { op: 'rect', x: 6, y: 11, w: 12, h: 16, color: liquidCol },
          { op: 'rect', x: 6, y: 11, w: 12, h: 2, color: '#BAE6FD' },
          { op: 'rect', x: 15, y: 8, w: 2, h: 18, color: '#FFFFFF' },
          // Graduated volume tick marks & red medical cross badge
          { op: 'rect', x: 6, y: 14, w: 3, h: 1, color: '#0369A1' },
          { op: 'rect', x: 6, y: 18, w: 4, h: 1, color: '#0369A1' },
          { op: 'rect', x: 6, y: 22, w: 3, h: 1, color: '#0369A1' },
          { op: 'rect', x: 11, y: 15, w: 2, h: 6, color: '#EF4444' },
          { op: 'rect', x: 9, y: 17, w: 6, h: 2, color: '#EF4444' },
          // Drip chamber & blue roller clamp
          { op: 'rect', x: 10, y: 29, w: 4, h: 8, color: '#BAE6FD' },
          { op: 'rect', x: 11, y: 31, w: 2, h: 4, color: liquidCol },
          { op: 'rect', x: 10, y: 39, w: 4, h: 3, color: '#2563EB' },
          // Curved vinyl IV tubing dropping straight into hand/wrist attachment pivot (bottom center)
          { op: 'line', x1: 12, y1: 37, x2: 12, y2: 47, width: 2, color: '#7DD3FC' },
          { op: 'line', x1: 12, y1: 47, x2: 12, y2: 52, width: 2, color: '#38BDF8' },
          // Cannula butterfly patch / tape anchor right at the hand grip pivot
          { op: 'rect', x: 8, y: 49, w: 8, h: 3, color: '#F8FAFC' },
          { op: 'rect', x: 10, y: 50, w: 4, h: 1, color: '#2563EB' },
        ], {
          pivotX: 0.5,
          pivotY: 0.92,
        }),
      ],
    };
  }

  const isStand = isGrounded || (isIvWord && !isHandAttached);

  if (isStand) {
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode: 'ground',
      defaultScale: 1.04,
      parts: [
        boxPart('iv_stand_pole', 'in_front_of_character', 46, 96, 48, -80, [
          // Rolling 5-caster spider base at floor
          { op: 'rect', x: 6, y: 91, w: 34, h: 4, color: metal },
          { op: 'rect', x: 4, y: 93, w: 4, h: 3, color: '#111827' },
          { op: 'rect', x: 19, y: 93, w: 4, h: 3, color: '#111827' },
          { op: 'rect', x: 38, y: 93, w: 4, h: 3, color: '#111827' },
          // Polished stainless steel central telescopic pole
          { op: 'rect', x: 21, y: 14, w: 4, h: 78, color: metal },
          { op: 'rect', x: 22, y: 14, w: 1, h: 78, color: '#F8FAFC' },
          { op: 'rect', x: 20, y: 48, w: 6, h: 3, color: dark },
          // Twin ram's horn curved chrome hooks on top
          { op: 'rect', x: 12, y: 12, w: 22, h: 3, color: metal },
          { op: 'rect', x: 12, y: 9, w: 3, h: 4, color: metal },
          { op: 'rect', x: 31, y: 9, w: 3, h: 4, color: metal },
          // Hanging transparent IV saline infusion bag
          { op: 'rect', x: 9, y: 16, w: 9, h: 18, color: '#BAE6FD' },
          { op: 'rect', x: 10, y: 19, w: 7, h: 14, color: '#38BDF8' },
          { op: 'rect', x: 10, y: 22, w: 3, h: 1, color: '#0284C7' },
          { op: 'rect', x: 10, y: 26, w: 4, h: 1, color: '#0284C7' },
          { op: 'rect', x: 10, y: 30, w: 3, h: 1, color: '#0284C7' },
          { op: 'rect', x: 15, y: 18, w: 1, h: 13, color: '#FFFFFF' },
          // Transparent drip chamber
          { op: 'rect', x: 12, y: 34, w: 3, h: 6, color: '#E0F2FE' },
          { op: 'rect', x: 13, y: 36, w: 1, h: 2, color: '#38BDF8' },
          // Flexible coiled silicone IV tube extending toward patient
          { op: 'line', x1: 13, y1: 40, x2: 6, y2: 56, width: 2, color: '#7DD3FC' },
          { op: 'line', x1: 6, y1: 56, x2: 0, y2: 64, width: 2, color: '#38BDF8' },
          { op: 'rect', x: 7, y: 46, w: 3, h: 4, color: '#2563EB' },
        ]),
      ],
    };
  }

  // Handheld doctor syringe / injection needle
  const liquidCol = accent && accent !== '#FACC15' ? accent : '#06B6D4';
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('medical_syringe', 'with_socket', 18, 40, 0, 0, [
        // Top thumb push flange
        { op: 'rect', x: 5, y: 2, w: 8, h: 2, color: '#E2E8F0' },
        { op: 'rect', x: 8, y: 4, w: 2, h: 8, color: '#94A3B8' },
        // Rubber stopper seal inside the barrel
        { op: 'rect', x: 6, y: 12, w: 6, h: 3, color: '#0F172A' },
        // Syringe barrel top finger grip flanges
        { op: 'rect', x: 3, y: 12, w: 12, h: 2, color: '#CBD5E1' },
        // Clear medical glass barrel
        { op: 'rect', x: 5, y: 14, w: 8, h: 15, color: '#E0F2FE' },
        // Glowing medicinal liquid inside
        { op: 'rect', x: 6, y: 15, w: 6, h: 12, color: liquidCol },
        { op: 'rect', x: 10, y: 15, w: 1, h: 12, color: '#FFFFFF' },
        // Volume dosage calibration ticks
        { op: 'rect', x: 5, y: 17, w: 3, h: 1, color: '#0F172A' },
        { op: 'rect', x: 5, y: 20, w: 4, h: 1, color: '#0F172A' },
        { op: 'rect', x: 5, y: 23, w: 3, h: 1, color: '#0F172A' },
        { op: 'rect', x: 5, y: 26, w: 4, h: 1, color: '#0F172A' },
        // Syringe Luer tip nozzle
        { op: 'rect', x: 7, y: 29, w: 4, h: 3, color: '#94A3B8' },
        // Surgical stainless steel needle
        { op: 'line', x1: 9, y1: 32, x2: 9, y2: 39, width: 1, color: '#CBD5E1' },
        // Hanging glowing fluid drop at tip
        { op: 'rect', x: 8, y: 38, w: 2, h: 2, color: '#67E8F9' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildMechanicWrench(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('mechanic_wrench', 'with_socket', 20, 42, 0, 0, [
        // Upper open-ended combination wrench jaw (15° slant)
        { op: 'poly', points: [[3, 6], [17, 3], [18, 14], [2, 16]], color: '#94A3B8' },
        // U-shaped nut cutout throat opening
        { op: 'poly', points: [[7, 2], [13, 1], [11, 8], [9, 8]], color: '#0D0C12' },
        // Chrome specular highlights & bevels on open jaw
        { op: 'line', x1: 3, y1: 6, x2: 7, y2: 2, width: 1, color: '#F8FAFC' },
        { op: 'line', x1: 13, y1: 1, x2: 17, y2: 3, width: 1, color: '#F8FAFC' },
        { op: 'line', x1: 2, y1: 16, x2: 18, y2: 14, width: 1, color: '#475569' },
        // Central forged steel I-beam shank handle
        { op: 'rect', x: 7, y: 14, w: 6, h: 18, color: '#94A3B8' },
        { op: 'rect', x: 8, y: 15, w: 4, h: 16, color: '#475569' },
        { op: 'rect', x: 7, y: 14, w: 1, h: 18, color: '#F8FAFC' },
        { op: 'rect', x: 9, y: 21, w: 2, h: 4, color: '#CBD5E1' },
        // Lower box-end 12-point ring jaw
        { op: 'ellipse', cx: 10, cy: 36, rx: 7, ry: 5, color: '#94A3B8' },
        { op: 'ellipse', cx: 10, cy: 36, rx: 4, ry: 3, color: '#0D0C12' },
        { op: 'rect', x: 7, y: 39, w: 6, h: 1, color: '#E2E8F0' },
      ], {
        pivotX: 0.5,
        pivotY: 0.74,
      }),
    ],
  };
}

function pickManifestColor(manifestVal: string | undefined, defaultFallback: string, neutralSentinel = '#DC2626'): string {
  if (!manifestVal) return defaultFallback;
  return manifestVal.toUpperCase() === neutralSentinel.toUpperCase() ? defaultFallback : manifestVal;
}

function buildPoliceGun(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const slide = pickManifestColor(manifest.palette.primary, '#1E293B');
  const slideHi = tintHex(slide, 0.34);
  const slideSh = tintHex(slide, -0.35);
  const gripCol = pickManifestColor(manifest.palette.dark, '#0F172A', '#1E293B');
  const accent = pickManifestColor(manifest.palette.accent, '#FACC15');
  const barrel = pickManifestColor(manifest.palette.metal, '#64748B');
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('police_handgun', 'with_socket', 28, 22, 0, 0, [
        // Steel/custom-colored slide
        { op: 'rect', x: 4, y: 4, w: 21, h: 7, color: slide },
        { op: 'rect', x: 5, y: 4, w: 19, h: 1, color: slideHi },
        { op: 'rect', x: 23, y: 2, w: 2, h: 2, color: '#E2E8F0' },
        { op: 'rect', x: 5, y: 2, w: 3, h: 2, color: slideSh },
        { op: 'rect', x: 6, y: 6, w: 4, h: 4, color: slideSh },
        { op: 'rect', x: 13, y: 5, w: 4, h: 3, color: slideSh },
        // Barrel muzzle protruding at front
        { op: 'rect', x: 25, y: 6, w: 2, h: 4, color: barrel },
        { op: 'rect', x: 26, y: 7, w: 1, h: 2, color: '#000000' },
        // Lower frame & tactical accessory rail
        { op: 'rect', x: 12, y: 11, w: 11, h: 2, color: slide },
        // Rounded trigger guard loop
        { op: 'rect', x: 11, y: 11, w: 8, h: 6, color: slideSh },
        { op: 'rect', x: 13, y: 12, w: 4, h: 4, color: '#0D0C12' },
        { op: 'rect', x: 14, y: 12, w: 2, h: 3, color: '#CBD5E1' },
        // Ergonomic textured grip handle
        { op: 'poly', points: [[5, 11], [11, 11], [9, 21], [3, 21]], color: gripCol },
        { op: 'rect', x: 5, y: 13, w: 4, h: 6, color: tintHex(gripCol, 0.16) },
        { op: 'rect', x: 6, y: 15, w: 2, h: 2, color: accent },
        { op: 'rect', x: 2, y: 20, w: 8, h: 2, color: slideSh },
      ], {
        pivotX: 0.45,
        pivotY: 0.74,
      }),
    ],
  };
}

function buildTeacherMarker(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const bodyCol = manifest.palette.primary || '#2563EB';
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('teacher_marker', 'with_socket', 14, 28, 0, 0, [
        // Chisel felt nib pointing out
        { op: 'rect', x: 5, y: 1, w: 4, h: 4, color: '#0F172A' },
        { op: 'rect', x: 7, y: 1, w: 2, h: 2, color: '#1E293B' },
        { op: 'rect', x: 4, y: 5, w: 6, h: 3, color: '#334155' },
        // Cylindrical plastic marker body
        { op: 'rect', x: 3, y: 8, w: 8, h: 12, color: bodyCol },
        { op: 'rect', x: 4, y: 8, w: 1, h: 12, color: '#93C5FD' },
        { op: 'rect', x: 3, y: 13, w: 8, h: 3, color: '#F8FAFC' },
        // Rear snap-on cap with pocket clip
        { op: 'rect', x: 3, y: 20, w: 8, h: 6, color: tintHex(bodyCol, -0.25) },
        { op: 'rect', x: 2, y: 20, w: 2, h: 5, color: '#CBD5E1' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildClassroomChalkboard(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'ground',
    defaultScale: 1.05,
    parts: [
      boxPart('classroom_chalkboard', 'behind_character', 108, 86, 0, -160, [
        // Sturdy wooden easel tripod legs extending down toward the floor
        { op: 'poly', points: [[12, 72], [16, 72], [10, 85], [6, 85]], color: '#78350F' },
        { op: 'poly', points: [[92, 72], [96, 72], [102, 85], [98, 85]], color: '#78350F' },
        { op: 'rect', x: 52, y: 72, w: 4, h: 13, color: '#451A03' },
        // Solid oak classroom board frame
        { op: 'rect', x: 4, y: 2, w: 100, h: 72, color: '#92400E' },
        { op: 'rect', x: 4, y: 2, w: 100, h: 2, color: '#B45309' },
        { op: 'rect', x: 6, y: 72, w: 96, h: 2, color: '#451A03' },
        // Deep matte green chalkboard slate
        { op: 'rect', x: 8, y: 6, w: 92, h: 64, color: '#14532D' },
        { op: 'rect', x: 9, y: 7, w: 90, h: 62, color: '#064E3B' },
        // Chalk equation: "E = mc²"
        { op: 'rect', x: 13, y: 12, w: 4, h: 6, color: '#F8FAFC' },
        { op: 'rect', x: 19, y: 14, w: 4, h: 1, color: '#F8FAFC' },
        { op: 'rect', x: 19, y: 16, w: 4, h: 1, color: '#F8FAFC' },
        { op: 'rect', x: 25, y: 14, w: 5, h: 4, color: '#F8FAFC' },
        { op: 'rect', x: 32, y: 14, w: 4, h: 4, color: '#F8FAFC' },
        { op: 'rect', x: 37, y: 11, w: 3, h: 3, color: '#FEF08A' },
        // Geometric triangle with right-angle symbol
        { op: 'line', x1: 15, y1: 28, x2: 35, y2: 28, width: 1, color: '#38BDF8' },
        { op: 'line', x1: 15, y1: 28, x2: 15, y2: 44, width: 1, color: '#38BDF8' },
        { op: 'line', x1: 15, y1: 44, x2: 35, y2: 28, width: 1, color: '#38BDF8' },
        { op: 'rect', x: 15, y: 28, w: 4, h: 4, color: '#FEF08A' },
        // Right side: classroom lessons "A + B = C", wave curve & star
        { op: 'rect', x: 68, y: 12, w: 26, h: 5, color: '#FEF08A' },
        { op: 'rect', x: 70, y: 28, w: 24, h: 1, color: '#F472B6' },
        { op: 'rect', x: 74, y: 25, w: 4, h: 1, color: '#F472B6' },
        { op: 'rect', x: 82, y: 31, w: 4, h: 1, color: '#F472B6' },
        { op: 'rect', x: 88, y: 38, w: 5, h: 5, color: '#FACC15' },
        { op: 'rect', x: 68, y: 46, w: 24, h: 1, color: '#94A3B8' },
        // Wooden chalk tray ledge at bottom
        { op: 'rect', x: 4, y: 70, w: 100, h: 4, color: '#78350F' },
        { op: 'rect', x: 16, y: 69, w: 6, h: 2, color: '#FFFFFF' },
        { op: 'rect', x: 24, y: 69, w: 6, h: 2, color: '#FEF08A' },
        { op: 'rect', x: 32, y: 69, w: 6, h: 2, color: '#38BDF8' },
        { op: 'rect', x: 44, y: 67, w: 12, h: 4, color: '#B45309' },
        { op: 'rect', x: 44, y: 70, w: 12, h: 1, color: '#F59E0B' },
      ]),
    ],
  };
}

function buildFireExtinguisher(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const red = pickManifestColor(manifest.palette.primary, '#DC2626');
  const redHi = tintHex(red, 0.32);
  const redSh = tintHex(red, -0.32);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('fire_extinguisher', 'with_socket', 24, 38, 0, 0, [
        // Domed red pressurized steel tank body + rounded shoulder
        { op: 'ellipse', cx: 11, cy: 12, rx: 6, ry: 4, color: red },
        { op: 'rect', x: 5, y: 12, w: 13, h: 22, color: red },
        { op: 'rect', x: 6, y: 33, w: 11, h: 2, color: redSh },
        // Top-left cel highlight band & specular white gleam
        { op: 'rect', x: 7, y: 11, w: 3, h: 22, color: redHi },
        { op: 'rect', x: 7, y: 12, w: 1, h: 6, color: '#FFFFFF' },
        { op: 'rect', x: 15, y: 12, w: 2, h: 21, color: redSh },
        // Crisp white safety inspection label + hazard bands
        { op: 'rect', x: 7, y: 18, w: 9, h: 9, color: '#F8FAFC' },
        { op: 'rect', x: 8, y: 19, w: 7, h: 2, color: '#EF4444' },
        { op: 'rect', x: 8, y: 22, w: 6, h: 1, color: '#1E293B' },
        { op: 'rect', x: 8, y: 24, w: 5, h: 1, color: '#475569' },
        // Brass neck ring, pressure gauge dial & dual squeeze handles
        { op: 'rect', x: 9, y: 6, w: 5, h: 3, color: '#FACC15' },
        { op: 'rect', x: 9, y: 9, w: 5, h: 1, color: '#B45309' },
        { op: 'rect', x: 6, y: 3, w: 8, h: 2, color: '#1E293B' },
        { op: 'rect', x: 5, y: 5, w: 4, h: 2, color: '#CBD5E1' },
        { op: 'ellipse', cx: 14, cy: 6, rx: 2, ry: 2, color: '#F8FAFC' },
        { op: 'rect', x: 14, y: 5, w: 1, h: 2, color: '#16A34A' },
        // Flexible black rubber discharge hose + flared nozzle horn
        { op: 'line', x1: 14, y1: 7, x2: 19, y2: 14, width: 2, color: '#1E293B' },
        { op: 'line', x1: 19, y1: 14, x2: 19, y2: 24, width: 2, color: '#1E293B' },
        { op: 'poly', points: [[17, 24], [21, 24], [22, 29], [16, 29]], color: '#334155' },
        { op: 'rect', x: 17, y: 24, w: 4, h: 1, color: '#94A3B8' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildWaterHose(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const hoseCol = pickManifestColor(manifest.palette.primary, '#2563EB');
  const hoseHi = tintHex(hoseCol, 0.30);
  const hoseSh = tintHex(hoseCol, -0.28);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('water_hose_coil', 'with_socket', 36, 32, 0, 0, [
        // Stacked circular hose coils strictly inside [2..33, 2..29]
        { op: 'ellipse', cx: 15, cy: 20, rx: 12, ry: 8, color: hoseSh },
        { op: 'ellipse', cx: 15, cy: 20, rx: 7, ry: 4, color: '#0D0C12' },
        { op: 'ellipse', cx: 15, cy: 16, rx: 12, ry: 8, hollow: true, thickness: 3, color: hoseCol },
        { op: 'ellipse', cx: 15, cy: 13, rx: 11, ry: 7, hollow: true, thickness: 2, color: hoseHi },
        { op: 'rect', x: 8, y: 8, w: 4, h: 1, color: '#FFFFFF' },
        // Brass hose coupler & spray nozzle on top right
        { op: 'rect', x: 21, y: 9, w: 4, h: 5, color: '#FACC15' },
        { op: 'rect', x: 25, y: 10, w: 4, h: 3, color: '#94A3B8' },
        // Crisp cyan water spray droplets
        { op: 'rect', x: 30, y: 9, w: 2, h: 2, color: '#38BDF8' },
        { op: 'rect', x: 32, y: 7, w: 2, h: 2, color: '#E0F2FE' },
        { op: 'rect', x: 32, y: 12, w: 2, h: 2, color: '#7DD3FC' },
      ], {
        pivotX: 0.42,
        pivotY: 0.75,
      }),
    ],
  };
}

function buildToolbelt(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const beltCol = pickManifestColor(manifest.palette.primary, '#78350F');
  const beltHi = tintHex(beltCol, 0.28);
  const beltSh = tintHex(beltCol, -0.32);
  const beltText = `${manifest.itemName} ${manifest.structuralSummary} ${manifest.variant ?? ''}`.toLowerCase();
  const hasTools = /tool|utility|mechanic|ابزار|کار|تعمیر/.test(beltText);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('utility_toolbelt', 'with_socket', 42, 18, 0, 0, [
        // Thick stitched leather belt strap strictly inside [2..39, 2..15]
        { op: 'rect', x: 2, y: 5, w: 38, h: 7, color: beltCol },
        { op: 'rect', x: 2, y: 5, w: 38, h: 1, color: beltHi },
        { op: 'rect', x: 2, y: 11, w: 38, h: 1, color: beltSh },
        // Leather keeper loop + crisp notch holes on right strap
        { op: 'rect', x: 13, y: 4, w: 3, h: 9, color: beltSh },
        { op: 'rect', x: 13, y: 4, w: 3, h: 1, color: beltHi },
        { op: 'rect', x: 26, y: 8, w: 1, h: 1, color: '#0D0C12' },
        { op: 'rect', x: 29, y: 8, w: 1, h: 1, color: '#0D0C12' },
        { op: 'rect', x: 32, y: 8, w: 1, h: 1, color: '#0D0C12' },
        { op: 'rect', x: 35, y: 8, w: 1, h: 1, color: '#0D0C12' },
        // Utility pouches & tools when requested, or brass rivets & keeper stud for a sleek belt
        ...(hasTools
          ? ([
              { op: 'rect', x: 5, y: 8, w: 8, h: 8, color: beltSh },
              { op: 'rect', x: 6, y: 9, w: 6, h: 3, color: beltCol },
              { op: 'rect', x: 7, y: 4, w: 2, h: 5, color: '#CBD5E1' },
              { op: 'rect', x: 10, y: 4, w: 2, h: 5, color: '#EF4444' },
              { op: 'rect', x: 28, y: 8, w: 9, h: 8, color: beltSh },
              { op: 'rect', x: 29, y: 9, w: 7, h: 3, color: beltCol },
              { op: 'rect', x: 31, y: 4, w: 3, h: 5, color: '#94A3B8' },
            ] as ShapeList)
          : ([
              { op: 'rect', x: 4, y: 8, w: 1, h: 1, color: '#FACC15' },
              { op: 'rect', x: 8, y: 8, w: 1, h: 1, color: '#FACC15' },
              { op: 'rect', x: 38, y: 6, w: 2, h: 5, color: beltCol },
            ] as ShapeList)),
        // Gleaming gold center buckle frame + tongue pin
        { op: 'rect', x: 17, y: 4, w: 8, h: 9, color: '#FACC15' },
        { op: 'rect', x: 18, y: 4, w: 6, h: 1, color: '#FFFFFF' },
        { op: 'rect', x: 19, y: 6, w: 4, h: 5, color: beltCol },
        { op: 'rect', x: 19, y: 8, w: 3, h: 1, color: '#FEF08A' },
      ], {
        pivotX: 0.5,
        pivotY: 0.5,
      }),
    ],
  };
}

function buildCalculator(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const bodyCol = pickManifestColor(manifest.palette.primary, '#334155');
  const bodyHi = tintHex(bodyCol, 0.25);
  const bodySh = tintHex(bodyCol, -0.3);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('electronic_calculator', 'with_socket', 24, 30, 0, 0, [
        { op: 'rect', x: 2, y: 2, w: 20, h: 26, color: bodyCol },
        { op: 'rect', x: 3, y: 3, w: 18, h: 2, color: bodyHi },
        { op: 'rect', x: 2, y: 25, w: 20, h: 2, color: bodySh },
        { op: 'rect', x: 4, y: 5, w: 16, h: 6, color: '#0F172A' },
        { op: 'rect', x: 5, y: 6, w: 14, h: 4, color: '#86EFAC' },
        { op: 'rect', x: 13, y: 7, w: 5, h: 2, color: '#166534' },
        { op: 'rect', x: 4, y: 13, w: 4, h: 3, color: '#EF4444' },
        { op: 'rect', x: 9, y: 13, w: 4, h: 3, color: '#64748B' },
        { op: 'rect', x: 14, y: 13, w: 6, h: 3, color: '#F59E0B' },
        { op: 'rect', x: 4, y: 17, w: 4, h: 3, color: '#1E293B' },
        { op: 'rect', x: 9, y: 17, w: 4, h: 3, color: '#1E293B' },
        { op: 'rect', x: 14, y: 17, w: 4, h: 3, color: '#1E293B' },
        { op: 'rect', x: 4, y: 21, w: 4, h: 3, color: '#1E293B' },
        { op: 'rect', x: 9, y: 21, w: 4, h: 3, color: '#1E293B' },
        { op: 'rect', x: 14, y: 21, w: 4, h: 3, color: '#1E293B' },
      ], {
        pivotX: 0.5,
        pivotY: 0.76,
      }),
    ],
  };
}

function buildCarEmblem(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const brand = detectVehicleBrand(manifest);
  const shapes: ShapeList =
    brand === 'bmw'
      ? [
          { op: 'ellipse', cx: 14, cy: 14, rx: 11, ry: 11, color: '#0F172A' },
          { op: 'ellipse', cx: 14, cy: 14, rx: 11, ry: 11, hollow: true, thickness: 2, color: '#E2E8F0' },
          { op: 'ellipse', cx: 14, cy: 14, rx: 7, ry: 7, color: '#FFFFFF' },
          { op: 'rect', x: 7, y: 7, w: 7, h: 7, color: '#0EA5E9' },
          { op: 'rect', x: 14, y: 14, w: 7, h: 7, color: '#0EA5E9' },
          { op: 'ellipse', cx: 14, cy: 14, rx: 8, ry: 8, hollow: true, thickness: 2, color: '#0F172A' },
        ]
      : brand === 'audi'
        ? [
            { op: 'rect', x: 1, y: 8, w: 26, h: 12, color: '#0F172A' },
            { op: 'ellipse', cx: 6, cy: 14, rx: 4, ry: 4, hollow: true, thickness: 1, color: '#FFFFFF' },
            { op: 'ellipse', cx: 11, cy: 14, rx: 4, ry: 4, hollow: true, thickness: 1, color: '#FFFFFF' },
            { op: 'ellipse', cx: 17, cy: 14, rx: 4, ry: 4, hollow: true, thickness: 1, color: '#FFFFFF' },
            { op: 'ellipse', cx: 22, cy: 14, rx: 4, ry: 4, hollow: true, thickness: 1, color: '#FFFFFF' },
          ]
        : [
            // Chrome outer circle ring (Mercedes-Benz default)
            { op: 'ellipse', cx: 14, cy: 14, rx: 11, ry: 11, color: '#0F172A' },
            { op: 'ellipse', cx: 14, cy: 14, rx: 11, ry: 11, hollow: true, thickness: 2, color: '#E2E8F0' },
            { op: 'rect', x: 11, y: 3, w: 6, h: 1, color: '#FFFFFF' },
            // Three-pointed Mercedes star rays
            { op: 'poly', points: [[13, 14], [15, 14], [14, 5]], color: '#FFFFFF' },
            { op: 'poly', points: [[14, 13], [14, 15], [6, 19]], color: '#CBD5E1' },
            { op: 'poly', points: [[14, 13], [14, 15], [22, 19]], color: '#94A3B8' },
            { op: 'ellipse', cx: 14, cy: 14, rx: 2, ry: 2, color: '#FFFFFF' },
          ];
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart(`${brand === 'none' ? 'car' : brand}_emblem`, 'with_socket', 28, 28, 0, 0, shapes, {
        pivotX: 0.5,
        pivotY: 0.5,
      }),
    ],
  };
}

function buildUmbrella(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const fabric = manifest.palette.primary || '#EF4444';
  const hi = tintHex(fabric, 0.28);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('rain_umbrella', 'with_socket', 32, 34, 0, 0, [
        // Canopy dome top
        { op: 'poly', points: [[16, 2], [30, 15], [2, 15]], color: fabric },
        { op: 'poly', points: [[16, 2], [22, 15], [10, 15]], color: hi },
        { op: 'rect', x: 15, y: 0, w: 2, h: 3, color: '#FACC15' }, // top ferrule spike
        { op: 'rect', x: 2, y: 14, w: 28, h: 2, color: tintHex(fabric, -0.3) },
        // Central steel shaft
        { op: 'rect', x: 15, y: 15, w: 2, h: 14, color: '#94A3B8' },
        // Curved wooden J-cane handle
        { op: 'rect', x: 15, y: 29, w: 2, h: 3, color: '#78350F' },
        { op: 'rect', x: 13, y: 31, w: 4, h: 2, color: '#78350F' },
        { op: 'rect', x: 12, y: 28, w: 2, h: 4, color: '#78350F' },
      ], {
        pivotX: 0.5,
        pivotY: 0.82,
      }),
    ],
  };
}

function buildCamera(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const bodyCol = pickManifestColor(manifest.palette.primary, '#1E293B');
  const leatherCol = tintHex(bodyCol, -0.35);
  const topMetal = pickManifestColor(manifest.palette.metal, '#CBD5E1', '#94A3B8');
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('photo_camera', 'with_socket', 24, 20, 0, 0, [
        // Top plate & dials
        { op: 'rect', x: 3, y: 3, w: 18, h: 3, color: topMetal },
        { op: 'rect', x: 4, y: 1, w: 3, h: 2, color: '#EF4444' }, // red shutter button
        { op: 'rect', x: 16, y: 1, w: 4, h: 2, color: '#94A3B8' }, // mode dial
        // Camera main body
        { op: 'rect', x: 2, y: 6, w: 20, h: 12, color: bodyCol },
        { op: 'rect', x: 3, y: 7, w: 18, h: 10, color: leatherCol }, // leatherette
        // Glass optical lens
        { op: 'ellipse', cx: 12, cy: 12, rx: 6, ry: 6, color: '#334155' },
        { op: 'ellipse', cx: 12, cy: 12, rx: 4, ry: 4, color: manifest.palette.glass || '#0284C7' },
        { op: 'rect', x: 11, y: 10, w: 2, h: 2, color: '#FFFFFF' }, // lens glare
      ], {
        pivotX: 0.5,
        pivotY: 0.72,
      }),
    ],
  };
}

function buildBook(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const cover = manifest.palette.primary || '#991B1B';
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('hardcover_book', 'with_socket', 20, 26, 0, 0, [
        // Hardcover binding
        { op: 'rect', x: 2, y: 2, w: 16, h: 22, color: cover },
        { op: 'rect', x: 2, y: 2, w: 3, h: 22, color: tintHex(cover, -0.3) }, // spine
        { op: 'rect', x: 3, y: 3, w: 1, h: 20, color: '#FACC15' }, // gold foil spine rib
        // White page paper block
        { op: 'rect', x: 6, y: 4, w: 11, h: 18, color: '#F8FAFC' },
        { op: 'rect', x: 17, y: 4, w: 1, h: 18, color: '#E2E8F0' },
        // Red silk ribbon bookmark hanging out
        { op: 'line', x1: 12, y1: 2, x2: 14, y2: 24, width: 1, color: '#EF4444' },
      ], {
        pivotX: 0.5,
        pivotY: 0.76,
      }),
    ],
  };
}

function buildTrophy(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const gold = pickManifestColor(manifest.palette.primary, manifest.palette.accent || '#FACC15');
  const goldHi = tintHex(gold, 0.35);
  const goldSh = tintHex(gold, -0.25);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('gold_trophy', 'with_socket', 24, 32, 0, 0, [
        // Golden chalice cup
        { op: 'poly', points: [[4, 4], [20, 4], [16, 16], [8, 16]], color: gold },
        { op: 'rect', x: 5, y: 4, w: 14, h: 2, color: goldHi },
        // Twin curved side handles
        { op: 'rect', x: 2, y: 6, w: 3, h: 7, color: goldSh },
        { op: 'rect', x: 19, y: 6, w: 3, h: 7, color: goldSh },
        { op: 'rect', x: 3, y: 8, w: 1, h: 4, color: '#0D0C12' },
        { op: 'rect', x: 20, y: 8, w: 1, h: 4, color: '#0D0C12' },
        // Center embossed champion star
        { op: 'rect', x: 11, y: 8, w: 2, h: 4, color: goldHi },
        { op: 'rect', x: 10, y: 9, w: 4, h: 2, color: goldHi },
        // Fluted stem & base
        { op: 'rect', x: 10, y: 16, w: 4, h: 6, color: gold },
        { op: 'rect', x: 8, y: 22, w: 8, h: 3, color: goldSh },
        // Polished marble pedestal
        { op: 'rect', x: 6, y: 25, w: 12, h: 6, color: manifest.palette.dark || '#1E293B' },
        { op: 'rect', x: 8, y: 27, w: 8, h: 2, color: gold }, // brass plaque
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildBottle(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const liquid = manifest.palette.primary || '#38BDF8';
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('glass_bottle', 'with_socket', 16, 26, 0, 0, [
        // Cork stopper
        { op: 'rect', x: 6, y: 2, w: 4, h: 3, color: '#B45309' },
        // Bottle neck
        { op: 'rect', x: 6, y: 5, w: 4, h: 4, color: '#E0F2FE' },
        // Cylindrical glass body
        { op: 'rect', x: 3, y: 9, w: 10, h: 14, color: '#BAE6FD' },
        { op: 'rect', x: 4, y: 11, w: 8, h: 11, color: liquid },
        { op: 'rect', x: 5, y: 10, w: 2, h: 1, color: '#FFFFFF' }, // bubble
        { op: 'rect', x: 4, y: 11, w: 1, h: 10, color: '#FFFFFF' }, // shine
        // Paper label
        { op: 'rect', x: 4, y: 14, w: 8, h: 4, color: '#FEF3C7' },
        { op: 'rect', x: 6, y: 15, w: 4, h: 2, color: '#92400E' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildSunglasses(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const text = `${manifest.itemName} ${manifest.structuralSummary} ${manifest.variant ?? ''}`.toLowerCase();
  const isAviator = /aviator|خلبانی|خلبان/.test(text);
  const frameCol = isAviator
    ? pickManifestColor(manifest.palette.accent || manifest.palette.secondary, '#FACC15')
    : pickManifestColor(manifest.palette.primary, '#0F172A');
  const frameHi = tintHex(frameCol, 0.35);
  const lensCol = '#0F172A';
  const lensMid = '#1E293B';

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('aviator_sunglasses', 'with_socket', 36, 15, 0, 0, [
        // Side temples
        { op: 'rect', x: 1, y: 4, w: 4, h: 2, color: frameCol },
        { op: 'rect', x: 31, y: 4, w: 4, h: 2, color: frameCol },
        // Sculpted dual brow bar + nose bridge
        { op: 'rect', x: 5, y: 2, w: 26, h: 2, color: frameCol },
        { op: 'rect', x: 7, y: 2, w: 22, h: 1, color: frameHi },
        { op: 'rect', x: 15, y: 4, w: 6, h: 2, color: frameCol },
        // Nose pads
        { op: 'rect', x: 15, y: 7, w: 1, h: 2, color: '#E2E8F0' },
        { op: 'rect', x: 20, y: 7, w: 1, h: 2, color: '#E2E8F0' },
        // Left teardrop/wayfarer lens with gradient tint + rim + glare
        { op: 'poly', points: [[4, 4], [15, 4], [15, 11], [11, 13], [6, 12], [4, 9]], color: lensCol },
        { op: 'rect', x: 5, y: 5, w: 9, h: 3, color: lensMid },
        { op: 'poly', points: [[4, 4], [15, 4], [15, 11], [11, 13], [6, 12], [4, 9]], hollow: true, thickness: 1, color: frameCol },
        { op: 'line', x1: 6, y1: 5, x2: 11, y2: 10, width: 1, color: '#E2E8F0' },
        { op: 'rect', x: 6, y: 5, w: 2, h: 1, color: '#FFFFFF' },
        // Right teardrop/wayfarer lens
        { op: 'poly', points: [[21, 4], [32, 4], [32, 9], [30, 12], [25, 13], [21, 11]], color: lensCol },
        { op: 'rect', x: 22, y: 5, w: 9, h: 3, color: lensMid },
        { op: 'poly', points: [[21, 4], [32, 4], [32, 9], [30, 12], [25, 13], [21, 11]], hollow: true, thickness: 1, color: frameCol },
        { op: 'line', x1: 23, y1: 5, x2: 28, y2: 10, width: 1, color: '#E2E8F0' },
        { op: 'rect', x: 23, y: 5, w: 2, h: 1, color: '#FFFFFF' },
      ], {
        pivotX: 0.5,
        pivotY: 0.5,
      }),
    ],
  };
}

function buildWig(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const txt = `${manifest.itemName} ${manifest.structuralSummary}`.toLowerCase();
  const isJudgeWig =
    /\b(judge|barrister|powdered|court|periwig|judicial|magistrate|lawyer)\b|قاضی|دادگاه|حقوقدان|وکیل/.test(
      txt
    );
  const explicitColor = inferExplicitHexFromText(txt);
  const baseCol = isJudgeWig
    ? explicitColor && !/^#1e293b$/i.test(explicitColor)
      ? explicitColor
      : '#F1F5F9'
    : pickManifestColor(manifest.palette.primary, '#78350F');
  const hi = isJudgeWig ? '#FFFFFF' : tintHex(baseCol, 0.28);
  const sh = isJudgeWig ? '#CBD5E1' : tintHex(baseCol, -0.26);
  const deep = isJudgeWig ? '#94A3B8' : tintHex(baseCol, -0.4);

  const shapes: ShapeList = isJudgeWig
    ? [
        // Sculpted powdered courtroom wig crown with center part
        { op: 'ellipse', cx: 26, cy: 10, rx: 17, ry: 8, color: baseCol },
        { op: 'ellipse', cx: 18, cy: 7, rx: 8, ry: 5, color: hi },
        { op: 'ellipse', cx: 34, cy: 7, rx: 8, ry: 5, color: hi },
        { op: 'rect', x: 25, y: 2, w: 2, h: 10, color: sh },
        // Top scalloped wave curls
        { op: 'ellipse', cx: 13, cy: 8, rx: 5, ry: 4, color: baseCol },
        { op: 'ellipse', cx: 39, cy: 8, rx: 5, ry: 4, color: baseCol },
        { op: 'rect', x: 10, y: 5, w: 6, h: 2, color: hi },
        { op: 'rect', x: 36, y: 5, w: 6, h: 2, color: hi },
        // Left cascading horizontal rolled ringlets flanking ear & cheek
        { op: 'ellipse', cx: 9, cy: 15, rx: 6, ry: 4, color: baseCol },
        { op: 'ellipse', cx: 8, cy: 21, rx: 6, ry: 4, color: baseCol },
        { op: 'ellipse', cx: 8, cy: 27, rx: 6, ry: 4, color: baseCol },
        { op: 'ellipse', cx: 9, cy: 32, rx: 5, ry: 3, color: sh },
        { op: 'rect', x: 5, y: 13, w: 8, h: 1, color: hi },
        { op: 'rect', x: 4, y: 18, w: 9, h: 1, color: deep },
        { op: 'rect', x: 4, y: 24, w: 9, h: 1, color: deep },
        { op: 'rect', x: 5, y: 29, w: 8, h: 1, color: deep },
        // Right cascading horizontal rolled ringlets flanking ear & cheek
        { op: 'ellipse', cx: 43, cy: 15, rx: 6, ry: 4, color: baseCol },
        { op: 'ellipse', cx: 44, cy: 21, rx: 6, ry: 4, color: baseCol },
        { op: 'ellipse', cx: 44, cy: 27, rx: 6, ry: 4, color: baseCol },
        { op: 'ellipse', cx: 43, cy: 32, rx: 5, ry: 3, color: sh },
        { op: 'rect', x: 39, y: 13, w: 8, h: 1, color: hi },
        { op: 'rect', x: 39, y: 18, w: 9, h: 1, color: deep },
        { op: 'rect', x: 39, y: 24, w: 9, h: 1, color: deep },
        { op: 'rect', x: 39, y: 29, w: 8, h: 1, color: deep },
        // Subtle ribbon tie dots on side curls
        { op: 'rect', x: 6, y: 31, w: 3, h: 2, color: '#0F172A' },
        { op: 'rect', x: 43, y: 31, w: 3, h: 2, color: '#0F172A' },
      ]
    : [
        // Flowing sculpted styled wig framing crown and sides
        { op: 'ellipse', cx: 26, cy: 10, rx: 18, ry: 8, color: baseCol },
        { op: 'ellipse', cx: 21, cy: 7, rx: 11, ry: 5, color: hi },
        { op: 'poly', points: [[4, 12], [13, 12], [12, 31], [5, 33], [3, 24]], color: baseCol },
        { op: 'poly', points: [[48, 12], [39, 12], [40, 31], [47, 33], [49, 24]], color: sh },
        { op: 'rect', x: 6, y: 13, w: 3, h: 15, color: hi },
        { op: 'rect', x: 43, y: 13, w: 3, h: 15, color: deep },
        { op: 'rect', x: 14, y: 5, w: 24, h: 2, color: hi },
      ];

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('head_wig', 'with_socket', 52, 36, 0, 0, shapes, {
        pivotX: 0.5,
        pivotY: 0.34,
      }),
    ],
  };
}

function buildRing(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const txt = `${manifest.itemName} ${manifest.structuralSummary}`.toLowerCase();
  const isSilver = /\b(silver|platinum|white\s*gold)\b|نقره/.test(txt);
  const bandCol = isSilver ? '#CBD5E1' : pickManifestColor(manifest.palette.accent, '#FACC15');
  const bandHi = isSilver ? '#FFFFFF' : '#FEF08A';
  const bandSh = isSilver ? '#64748B' : '#B45309';
  const explicitGem = inferExplicitHexFromText(txt);
  const hasGem =
    /\b(diamond|gem|ruby|sapphire|emerald|stone|crystal|ring|engagement)\b|نگین|الماس|یاقوت|زمرد|فیروزه|جواهر/.test(
      txt
    );
  const gemCol =
    /\b(diamond|crystal)\b|الماس/.test(txt)
      ? '#E0F2FE'
      : explicitGem && explicitGem !== bandCol
        ? explicitGem
        : manifest.palette.glass && !/^#7dd3fc$/i.test(manifest.palette.glass)
          ? manifest.palette.glass
          : '#38BDF8';

  const shapes: ShapeList = [
    // Compact snug metallic band wrapping a single finger
    { op: 'ellipse', cx: 5, cy: 6, rx: 4, ry: 3, hollow: true, thickness: 2, color: bandCol },
    { op: 'rect', x: 2, y: 5, w: 6, h: 2, color: bandCol },
    { op: 'rect', x: 2, y: 5, w: 6, h: 1, color: bandHi },
    { op: 'rect', x: 2, y: 7, w: 6, h: 1, color: bandSh },
  ];
  if (hasGem) {
    shapes.push(
      { op: 'rect', x: 3, y: 2, w: 4, h: 3, color: bandSh },
      { op: 'poly', points: [[3, 3], [5, 1], [7, 3], [5, 4]], color: gemCol },
      { op: 'rect', x: 4, y: 2, w: 1, h: 1, color: '#FFFFFF' }
    );
  }

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 0.68,
    parts: [
      boxPart('finger_ring', 'with_socket', 10, 10, 0, 0, shapes, {
        pivotX: 0.5,
        pivotY: 0.5,
      }),
    ],
  };
}

function buildHeadphones(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const shell = pickManifestColor(manifest.palette.primary, '#1E293B');
  const shellHi = tintHex(shell, 0.3);
  const shellSh = tintHex(shell, -0.35);
  const pad = '#0F172A';
  const padHi = '#334155';
  const neon = pickManifestColor(manifest.palette.glow || manifest.palette.accent, '#38BDF8');
  const metalCol = pickManifestColor(manifest.palette.metal, '#94A3B8');

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('wireless_headphones', 'with_socket', 48, 30, 0, 0, [
        // Sculpted padded headband arch
        { op: 'poly', points: [[6, 15], [7, 7], [13, 3], [24, 2], [35, 3], [41, 7], [42, 15], [38, 15], [37, 9], [32, 6], [24, 5], [16, 6], [11, 9], [10, 15]], color: shell },
        { op: 'rect', x: 14, y: 2, w: 20, h: 2, color: shellHi },
        { op: 'rect', x: 16, y: 5, w: 16, h: 2, color: pad },
        { op: 'rect', x: 18, y: 3, w: 12, h: 1, color: neon },
        // Metallic sliding extension arms
        { op: 'rect', x: 6, y: 12, w: 3, h: 6, color: metalCol },
        { op: 'rect', x: 39, y: 12, w: 3, h: 6, color: metalCol },
        { op: 'rect', x: 7, y: 12, w: 1, h: 5, color: '#E2E8F0' },
        { op: 'rect', x: 40, y: 12, w: 1, h: 5, color: '#E2E8F0' },
        // Left earcup + plush cushion + glowing neon ring
        { op: 'ellipse', cx: 6, cy: 21, rx: 5, ry: 7, color: shell },
        { op: 'rect', x: 3, y: 16, w: 3, h: 10, color: shellHi },
        { op: 'rect', x: 2, y: 18, w: 2, h: 6, color: neon },
        { op: 'rect', x: 8, y: 15, w: 4, h: 12, color: pad },
        { op: 'rect', x: 9, y: 17, w: 1, h: 8, color: padHi },
        { op: 'rect', x: 4, y: 25, w: 4, h: 2, color: shellSh },
        // Right earcup + plush cushion + glowing neon ring
        { op: 'ellipse', cx: 42, cy: 21, rx: 5, ry: 7, color: shell },
        { op: 'rect', x: 42, y: 16, w: 3, h: 10, color: shellHi },
        { op: 'rect', x: 44, y: 18, w: 2, h: 6, color: neon },
        { op: 'rect', x: 36, y: 15, w: 4, h: 12, color: pad },
        { op: 'rect', x: 38, y: 17, w: 1, h: 8, color: padHi },
        { op: 'rect', x: 40, y: 25, w: 4, h: 2, color: shellSh },
      ], {
        pivotX: 0.5,
        pivotY: 0.25,
      }),
    ],
  };
}

function buildWatch(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const strap = pickManifestColor(manifest.palette.primary, '#64748B');
  const strapHi = tintHex(strap, 0.28);
  const strapSh = tintHex(strap, -0.3);
  const bezel = pickManifestColor(manifest.palette.dark, '#0F172A');
  const accent = pickManifestColor(manifest.palette.accent, '#38BDF8');

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('wrist_watch', 'with_socket', 20, 20, 0, 0, [
        // Brushed link strap / band
        { op: 'rect', x: 2, y: 7, w: 16, h: 6, color: strap },
        { op: 'rect', x: 2, y: 7, w: 16, h: 1, color: strapHi },
        { op: 'rect', x: 2, y: 12, w: 16, h: 1, color: strapSh },
        { op: 'rect', x: 4, y: 8, w: 1, h: 4, color: strapSh },
        { op: 'rect', x: 15, y: 8, w: 1, h: 4, color: strapSh },
        // Outer metallic case + crown knob
        { op: 'ellipse', cx: 10, cy: 10, rx: 6, ry: 6, color: '#CBD5E1' },
        { op: 'rect', x: 16, y: 9, w: 2, h: 2, color: '#94A3B8' },
        // Rotating diver bezel
        { op: 'ellipse', cx: 10, cy: 10, rx: 5, ry: 5, color: bezel },
        { op: 'rect', x: 9, y: 5, w: 2, h: 1, color: accent },
        // Crisp watch dial + markers + hands
        { op: 'ellipse', cx: 10, cy: 10, rx: 3, ry: 3, color: '#0B1120' },
        { op: 'rect', x: 10, y: 7, w: 1, h: 1, color: '#F8FAFC' },
        { op: 'rect', x: 12, y: 10, w: 1, h: 1, color: '#F8FAFC' },
        { op: 'rect', x: 7, y: 10, w: 1, h: 1, color: '#F8FAFC' },
        { op: 'line', x1: 10, y1: 10, x2: 10, y2: 8, width: 1, color: '#FFFFFF' },
        { op: 'line', x1: 10, y1: 10, x2: 12, y2: 10, width: 1, color: accent },
        { op: 'rect', x: 8, y: 8, w: 1, h: 1, color: '#E0F2FE' },
      ], {
        pivotX: 0.5,
        pivotY: 0.5,
      }),
    ],
  };
}

function buildBowtie(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const fabric = pickManifestColor(manifest.palette.primary, '#DC2626');
  const hi = tintHex(fabric, 0.3);
  const sh = tintHex(fabric, -0.32);
  const accent = pickManifestColor(manifest.palette.accent, '#FEF08A');

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('classic_bowtie', 'with_socket', 24, 14, 0, 0, [
        // Left winged pleat
        { op: 'poly', points: [[2, 2], [10, 5], [10, 9], [2, 12]], color: fabric },
        { op: 'poly', points: [[3, 3], [9, 5], [9, 7], [3, 6]], color: hi },
        { op: 'rect', x: 3, y: 9, w: 6, h: 2, color: sh },
        { op: 'line', x1: 4, y1: 7, x2: 9, y2: 7, width: 1, color: sh },
        // Right winged pleat
        { op: 'poly', points: [[22, 2], [14, 5], [14, 9], [22, 12]], color: fabric },
        { op: 'poly', points: [[21, 3], [15, 5], [15, 7], [21, 6]], color: hi },
        { op: 'rect', x: 15, y: 9, w: 6, h: 2, color: sh },
        { op: 'line', x1: 15, y1: 7, x2: 20, y2: 7, width: 1, color: sh },
        // Center wrapped knot with specular shine
        { op: 'rect', x: 9, y: 4, w: 6, h: 6, color: sh },
        { op: 'rect', x: 10, y: 4, w: 4, h: 5, color: fabric },
        { op: 'rect', x: 10, y: 4, w: 4, h: 1, color: hi },
        { op: 'rect', x: 11, y: 6, w: 2, h: 1, color: accent },
      ], {
        pivotX: 0.5,
        pivotY: 0.28,
      }),
    ],
  };
}

function buildNecktie(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const fabric = pickManifestColor(manifest.palette.primary, '#DC2626');
  const hi = tintHex(fabric, 0.28);
  const sh = tintHex(fabric, -0.32);
  const stripeCol = pickManifestColor(manifest.palette.accent || manifest.palette.secondary, '#FEF08A');

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('silk_necktie', 'with_socket', 18, 30, 0, 0, [
        // Crisp triangular Windsor knot
        { op: 'poly', points: [[5, 2], [13, 2], [11, 8], [7, 8]], color: fabric },
        { op: 'rect', x: 6, y: 2, w: 6, h: 2, color: hi },
        { op: 'rect', x: 7, y: 7, w: 4, h: 1, color: sh },
        // Tapered silk blade with diagonal stripes
        { op: 'poly', points: [[7, 8], [11, 8], [14, 22], [9, 28], [4, 22]], color: fabric },
        { op: 'line', x1: 6, y1: 12, x2: 12, y2: 15, width: 1, color: stripeCol },
        { op: 'line', x1: 5, y1: 17, x2: 13, y2: 20, width: 1, color: stripeCol },
        { op: 'line', x1: 6, y1: 22, x2: 11, y2: 25, width: 1, color: stripeCol },
        { op: 'rect', x: 6, y: 10, w: 2, h: 12, color: hi },
        { op: 'rect', x: 11, y: 12, w: 2, h: 10, color: sh },
        // Gold tie bar clip
        { op: 'rect', x: 6, y: 16, w: 6, h: 2, color: '#FACC15' },
        { op: 'rect', x: 7, y: 16, w: 4, h: 1, color: '#FFFFFF' },
      ], {
        pivotX: 0.5,
        pivotY: 0.14,
      }),
    ],
  };
}

function buildNecklace(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const metalCol = pickManifestColor(manifest.palette.primary || manifest.palette.accent, '#FACC15');
  const metalHi = tintHex(metalCol, 0.35);
  const gem = pickManifestColor(manifest.palette.glass || manifest.palette.secondary, '#38BDF8');

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('gem_necklace', 'with_socket', 28, 22, 0, 0, [
        // Draping chain links
        { op: 'line', x1: 3, y1: 2, x2: 14, y2: 12, width: 2, color: metalCol },
        { op: 'line', x1: 25, y1: 2, x2: 14, y2: 12, width: 2, color: metalCol },
        { op: 'rect', x: 5, y: 4, w: 2, h: 1, color: metalHi },
        { op: 'rect', x: 9, y: 8, w: 2, h: 1, color: metalHi },
        { op: 'rect', x: 17, y: 8, w: 2, h: 1, color: metalHi },
        { op: 'rect', x: 21, y: 4, w: 2, h: 1, color: metalHi },
        // Ornate pendant bezel & faceted jewel
        { op: 'ellipse', cx: 14, cy: 15, rx: 5, ry: 5, color: metalCol },
        { op: 'rect', x: 12, y: 10, w: 4, h: 2, color: metalHi },
        { op: 'poly', points: [[14, 11], [17, 15], [14, 19], [11, 15]], color: gem },
        { op: 'rect', x: 12, y: 13, w: 2, h: 2, color: '#FFFFFF' },
      ], {
        pivotX: 0.5,
        pivotY: 0.14,
      }),
    ],
  };
}

function buildMask(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const fullTxt = `${manifest.itemName ?? ''} ${manifest.structuralSummary ?? ''} ${manifest.frontViewNotes ?? ''} ${manifest.variant ?? ''}`.toLowerCase();

  // 1. Batman iconic cowl with tall pointed bat ears & sharp glowing white eye slits
  if (/\bbatman\b|بتمن|شوالیه\s*تاریکی|خفاش/.test(fullTxt)) {
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode: 'socket',
      defaultScale: 1.05,
      parts: [
        boxPart('batman_cowl_mask', 'with_socket', 38, 26, 0, 0, [
          // Tall pointed bat ears rising sharply above brow
          { op: 'poly', points: [[4, 12], [6, 1], [12, 9]], color: '#111827' },
          { op: 'poly', points: [[34, 12], [32, 1], [26, 9]], color: '#111827' },
          { op: 'line', x1: 6, y1: 2, x2: 11, y2: 9, width: 1, color: '#475569' },
          { op: 'line', x1: 32, y1: 2, x2: 27, y2: 9, width: 1, color: '#475569' },
          // Sculpted armored cowl cranium & jaw cheek wings
          { op: 'poly', points: [[4, 11], [11, 8], [27, 8], [34, 11], [35, 22], [29, 24], [24, 20], [19, 23], [14, 20], [9, 24], [3, 22]], color: '#0F172A' },
          { op: 'rect', x: 10, y: 9, w: 18, h: 2, color: '#334155' },
          // Deep sculpted V-brow furrow shadow
          { op: 'poly', points: [[11, 12], [19, 16], [27, 12], [26, 14], [19, 18], [12, 14]], color: '#020617' },
          // Angular sharp glowing white Batman eye slits
          { op: 'poly', points: [[8, 15], [16, 17], [15, 19], [9, 18]], color: '#F8FAFC' },
          { op: 'poly', points: [[30, 15], [22, 17], [23, 19], [29, 18]], color: '#F8FAFC' },
          // Specular cheek bevel highlight
          { op: 'line', x1: 5, y1: 12, x2: 5, y2: 20, width: 1, color: '#475569' },
          { op: 'line', x1: 33, y1: 12, x2: 33, y2: 20, width: 1, color: '#475569' },
        ], { pivotX: 0.5, pivotY: 0.58 }),
      ],
    };
  }

  // 2. Joker theatrical mask with stark white painted face, wild green hair tufts & wide red grin
  if (/\bjoker\b|جوکر|دلقک\s*قاتل/.test(fullTxt)) {
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode: 'socket',
      defaultScale: 1.05,
      parts: [
        boxPart('joker_mask', 'with_socket', 40, 26, 0, 0, [
          // Wild green hair tufts framing both sides of the mask
          { op: 'poly', points: [[1, 10], [5, 2], [13, 3], [11, 9], [4, 15]], color: '#16A34A' },
          { op: 'poly', points: [[39, 10], [35, 2], [27, 3], [29, 9], [36, 15]], color: '#16A34A' },
          { op: 'rect', x: 3, y: 5, w: 4, h: 3, color: '#4ADE80' },
          { op: 'rect', x: 33, y: 5, w: 4, h: 3, color: '#4ADE80' },
          // Stark chalk-white sculpted face plate
          { op: 'poly', points: [[8, 6], [14, 3], [26, 3], [32, 6], [33, 20], [26, 25], [14, 25], [7, 20]], color: '#F8FAFC' },
          { op: 'rect', x: 11, y: 5, w: 18, h: 2, color: '#FFFFFF' },
          { op: 'rect', x: 11, y: 22, w: 18, h: 2, color: '#CBD5E1' },
          // Dramatic arched eyebrows
          { op: 'poly', points: [[10, 9], [15, 7], [17, 9], [15, 8], [11, 10]], color: '#0F172A' },
          { op: 'poly', points: [[30, 9], [25, 7], [23, 9], [25, 8], [29, 10]], color: '#0F172A' },
          // Smudged dark eye sockets + glowing sinister pupils
          { op: 'poly', points: [[10, 11], [17, 11], [17, 15], [11, 15]], color: '#0F172A' },
          { op: 'poly', points: [[23, 11], [30, 11], [29, 15], [23, 15]], color: '#0F172A' },
          { op: 'rect', x: 13, y: 12, w: 2, h: 2, color: '#F8FAFC' },
          { op: 'rect', x: 25, y: 12, w: 2, h: 2, color: '#F8FAFC' },
          // Wide crimson-red upturned Joker smile + cheek scar slashes
          { op: 'poly', points: [[8, 16], [14, 20], [20, 21], [26, 20], [32, 16], [32, 19], [26, 23], [14, 23], [8, 19]], color: '#DC2626' },
          { op: 'rect', x: 12, y: 20, w: 16, h: 2, color: '#FFFFFF' },
          { op: 'line', x1: 15, y1: 20, x2: 15, y2: 22, width: 1, color: '#0F172A' },
          { op: 'line', x1: 20, y1: 20, x2: 20, y2: 22, width: 1, color: '#0F172A' },
          { op: 'line', x1: 25, y1: 20, x2: 25, y2: 22, width: 1, color: '#0F172A' },
        ], { pivotX: 0.5, pivotY: 0.5 }),
      ],
    };
  }

  // 3. Spider-Man red webbed mask with oversized angled white eyes
  if (/\bspider\s*-?\s*man\b|اسپایدرمن|مرد\s*عنکبوتی/.test(fullTxt)) {
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode: 'socket',
      defaultScale: 1.04,
      parts: [
        boxPart('spiderman_mask', 'with_socket', 38, 24, 0, 0, [
          { op: 'poly', points: [[8, 3], [30, 3], [35, 11], [31, 21], [19, 23], [7, 21], [3, 11]], color: '#DC2626' },
          { op: 'rect', x: 12, y: 4, w: 14, h: 2, color: '#F87171' },
          // Dark radial web lines
          { op: 'line', x1: 19, y1: 13, x2: 19, y2: 3, width: 1, color: '#0F172A' },
          { op: 'line', x1: 19, y1: 13, x2: 19, y2: 22, width: 1, color: '#0F172A' },
          { op: 'line', x1: 19, y1: 13, x2: 4, y2: 11, width: 1, color: '#0F172A' },
          { op: 'line', x1: 19, y1: 13, x2: 34, y2: 11, width: 1, color: '#0F172A' },
          { op: 'line', x1: 19, y1: 13, x2: 9, y2: 4, width: 1, color: '#0F172A' },
          { op: 'line', x1: 19, y1: 13, x2: 29, y2: 4, width: 1, color: '#0F172A' },
          // Large black-rimmed almond white eyes
          { op: 'poly', points: [[6, 8], [16, 12], [15, 16], [7, 15]], color: '#0F172A' },
          { op: 'poly', points: [[8, 10], [15, 12], [14, 15], [9, 14]], color: '#FFFFFF' },
          { op: 'poly', points: [[32, 8], [22, 12], [23, 16], [31, 15]], color: '#0F172A' },
          { op: 'poly', points: [[30, 10], [23, 12], [24, 15], [29, 14]], color: '#FFFFFF' },
        ], { pivotX: 0.5, pivotY: 0.5 }),
      ],
    };
  }

  // 4. Iron Man crimson & gold angular armored faceplate with glowing cyan eye slits
  if (/\biron\s*-?\s*man\b|آیرون\s*من|مرد\s*آهنی/.test(fullTxt)) {
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode: 'socket',
      defaultScale: 1.04,
      parts: [
        boxPart('ironman_mask', 'with_socket', 38, 24, 0, 0, [
          { op: 'poly', points: [[6, 4], [32, 4], [34, 13], [29, 22], [9, 22], [4, 13]], color: '#DC2626' },
          // Sculpted gold faceplate center
          { op: 'poly', points: [[11, 5], [27, 5], [29, 13], [26, 20], [12, 20], [9, 13]], color: '#FACC15' },
          { op: 'rect', x: 14, y: 5, w: 10, h: 2, color: '#FEF08A' },
          { op: 'rect', x: 15, y: 2, w: 8, h: 4, color: '#DC2626' },
          // Glowing cyan visor eye slits
          { op: 'rect', x: 9, y: 11, w: 7, h: 3, color: '#0F172A' },
          { op: 'rect', x: 10, y: 12, w: 5, h: 1, color: '#67E8F9' },
          { op: 'rect', x: 22, y: 11, w: 7, h: 3, color: '#0F172A' },
          { op: 'rect', x: 23, y: 12, w: 5, h: 1, color: '#67E8F9' },
          // Angular jaw mouth seam
          { op: 'rect', x: 14, y: 17, w: 10, h: 2, color: '#7F1D1D' },
        ], { pivotX: 0.5, pivotY: 0.5 }),
      ],
    };
  }

  // 5. Anonymous / Vendetta ivory mask with curled mustache & pointed goatee
  if (/\b(anonymous|vendetta|guy\s*fawkes)\b|ناشناس|انونیموس|واندتا/.test(fullTxt)) {
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode: 'socket',
      defaultScale: 1.04,
      parts: [
        boxPart('anonymous_mask', 'with_socket', 38, 24, 0, 0, [
          { op: 'poly', points: [[8, 3], [30, 3], [33, 12], [28, 21], [19, 23], [10, 21], [5, 12]], color: '#F8FAFC' },
          { op: 'rect', x: 8, y: 13, w: 4, h: 2, color: '#FDA4AF' },
          { op: 'rect', x: 26, y: 13, w: 4, h: 2, color: '#FDA4AF' },
          { op: 'line', x1: 10, y1: 7, x2: 16, y2: 8, width: 1, color: '#0F172A' },
          { op: 'line', x1: 28, y1: 7, x2: 22, y2: 8, width: 1, color: '#0F172A' },
          { op: 'rect', x: 10, y: 9, w: 6, h: 3, color: '#0F172A' },
          { op: 'rect', x: 22, y: 9, w: 6, h: 3, color: '#0F172A' },
          // Curled handlebar mustache & pointed goatee
          { op: 'poly', points: [[11, 15], [19, 17], [27, 15], [27, 17], [19, 19], [11, 17]], color: '#0F172A' },
          { op: 'poly', points: [[17, 19], [21, 19], [19, 23]], color: '#0F172A' },
        ], { pivotX: 0.5, pivotY: 0.5 }),
      ],
    };
  }

  // Default stylized winged domino / masquerade mask
  const maskCol = pickManifestColor(manifest.palette.primary, '#1E293B');
  const hi = tintHex(maskCol, 0.3);
  const sh = tintHex(maskCol, -0.32);
  const trim = pickManifestColor(manifest.palette.accent, '#FACC15');

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('hero_mask', 'with_socket', 38, 16, 0, 0, [
        { op: 'poly', points: [[2, 4], [10, 2], [19, 5], [28, 2], [36, 4], [34, 12], [25, 13], [19, 10], [13, 13], [4, 12]], color: maskCol },
        { op: 'rect', x: 7, y: 3, w: 24, h: 2, color: hi },
        { op: 'rect', x: 5, y: 11, w: 28, h: 1, color: sh },
        { op: 'poly', points: [[16, 4], [19, 2], [22, 4], [19, 7]], color: trim },
        { op: 'line', x1: 3, y1: 4, x2: 11, y2: 3, width: 1, color: trim },
        { op: 'line', x1: 35, y1: 4, x2: 27, y2: 3, width: 1, color: trim },
        { op: 'poly', points: [[7, 6], [15, 6], [14, 10], [8, 10]], color: '#090A0F' },
        { op: 'poly', points: [[23, 6], [31, 6], [30, 10], [24, 10]], color: '#090A0F' },
        { op: 'rect', x: 8, y: 7, w: 3, h: 1, color: '#E2E8F0' },
        { op: 'rect', x: 25, y: 7, w: 3, h: 1, color: '#E2E8F0' },
      ], {
        pivotX: 0.5,
        pivotY: 0.5,
      }),
    ],
  };
}

function buildBackpack(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const body = pickManifestColor(manifest.palette.primary, '#0284C7');
  const hi = tintHex(body, 0.28);
  const sh = tintHex(body, -0.32);
  const trim = pickManifestColor(manifest.palette.accent, '#FACC15');
  const strap = pickManifestColor(manifest.palette.dark, '#1E293B');

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('adventure_backpack', 'behind_character', 38, 36, 0, 0, [
        // Top haul handle loop
        { op: 'rect', x: 14, y: 1, w: 10, h: 4, color: strap },
        { op: 'rect', x: 16, y: 3, w: 6, h: 2, color: '#0D0C12' },
        // Side water-bottle pockets
        { op: 'rect', x: 2, y: 16, w: 5, h: 14, color: sh },
        { op: 'rect', x: 31, y: 16, w: 5, h: 14, color: sh },
        { op: 'rect', x: 3, y: 17, w: 3, h: 2, color: trim },
        { op: 'rect', x: 32, y: 17, w: 3, h: 2, color: trim },
        // Main rounded rucksack pack body
        { op: 'poly', points: [[6, 7], [10, 4], [28, 4], [32, 7], [33, 30], [29, 34], [9, 34], [5, 30]], color: body },
        { op: 'rect', x: 8, y: 5, w: 22, h: 3, color: hi },
        { op: 'rect', x: 7, y: 30, w: 24, h: 4, color: sh },
        // Top overlapping flap & twin vertical leather straps
        { op: 'rect', x: 6, y: 10, w: 26, h: 5, color: sh },
        { op: 'rect', x: 7, y: 6, w: 24, h: 6, color: body },
        { op: 'rect', x: 11, y: 6, w: 3, h: 16, color: strap },
        { op: 'rect', x: 24, y: 6, w: 3, h: 16, color: strap },
        { op: 'rect', x: 11, y: 14, w: 3, h: 3, color: trim },
        { op: 'rect', x: 24, y: 14, w: 3, h: 3, color: trim },
        // Lower front zippered pocket
        { op: 'rect', x: 10, y: 20, w: 18, h: 11, color: sh },
        { op: 'rect', x: 11, y: 21, w: 16, h: 9, color: body },
        { op: 'rect', x: 11, y: 22, w: 16, h: 1, color: '#CBD5E1' },
        { op: 'rect', x: 18, y: 21, w: 2, h: 3, color: trim },
        // Center brand patch
        { op: 'rect', x: 16, y: 25, w: 6, h: 4, color: '#F8FAFC' },
        { op: 'rect', x: 17, y: 26, w: 4, h: 2, color: trim },
      ], {
        pivotX: 0.5,
        pivotY: 0.42,
      }),
    ],
  };
}

function buildEarrings(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const metalCol = pickManifestColor(manifest.palette.primary || manifest.palette.accent, '#FACC15');
  const metalHi = tintHex(metalCol, 0.35);
  const gem = pickManifestColor(manifest.palette.glass || manifest.palette.secondary, '#38BDF8');

  const makeEarringShapes = (): ShapeList => [
    { op: 'rect', x: 5, y: 2, w: 2, h: 2, color: metalCol },
    { op: 'ellipse', cx: 6, cy: 7, rx: 4, ry: 4, hollow: true, thickness: 1, color: metalCol },
    { op: 'rect', x: 4, y: 4, w: 2, h: 1, color: metalHi },
    { op: 'poly', points: [[6, 10], [9, 13], [6, 16], [3, 13]], color: gem },
    { op: 'rect', x: 5, y: 12, w: 2, h: 1, color: '#FFFFFF' },
  ];

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('left_earring', 'with_socket', 12, 18, -24, 6, makeEarringShapes(), {
        pivotX: 0.5,
        pivotY: 0.18,
      }),
      boxPart('right_earring', 'with_socket', 12, 18, 24, 6, makeEarringShapes(), {
        pivotX: 0.5,
        pivotY: 0.18,
      }),
    ],
  };
}

function buildFruitApple(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const red = pickManifestColor(manifest.palette.primary, '#EF4444');
  const hi = tintHex(red, 0.30);
  const sh = tintHex(red, -0.32);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('red_apple', 'with_socket', 22, 24, 0, 0, [
        // Twin overlapping crisp apple lobes + dimples
        { op: 'ellipse', cx: 8, cy: 13, rx: 6, ry: 7, color: red },
        { op: 'ellipse', cx: 14, cy: 13, rx: 6, ry: 7, color: red },
        { op: 'ellipse', cx: 11, cy: 14, rx: 7, ry: 6, color: red },
        // Bottom right cel shadow & top dimple
        { op: 'rect', x: 8, y: 18, w: 6, h: 2, color: sh },
        { op: 'rect', x: 10, y: 7, w: 2, h: 2, color: sh },
        // Woody stem & vibrant leaf
        { op: 'line', x1: 11, y1: 7, x2: 12, y2: 3, width: 2, color: '#78350F' },
        { op: 'poly', points: [[12, 4], [18, 3], [16, 6]], color: '#16A34A' },
        { op: 'line', x1: 12, y1: 4, x2: 17, y2: 4, width: 1, color: '#4ADE80' },
        // Glossy specular shine on upper-left cheek
        { op: 'ellipse', cx: 7, cy: 10, rx: 2, ry: 3, color: hi },
        { op: 'rect', x: 6, y: 9, w: 2, h: 2, color: '#FFFFFF' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildFruitBanana(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const col = pickManifestColor(manifest.palette.primary, '#FACC15');
  const hi = tintHex(col, 0.35);
  const sh = tintHex(col, -0.28);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('ripe_banana', 'with_socket', 24, 24, 0, 0, [
        // Smooth crescent curved banana body strictly inside [2..21, 2..21]
        { op: 'poly', points: [[4, 4], [8, 3], [14, 6], [19, 12], [20, 18], [17, 20], [12, 17], [7, 12], [4, 7]], color: col },
        // Plump curved upper ridge highlight & white glint
        { op: 'poly', points: [[7, 4], [13, 7], [17, 12], [18, 16], [15, 16], [11, 11]], color: hi },
        { op: 'rect', x: 9, y: 6, w: 3, h: 1, color: '#FFFFFF' },
        // Lower contour peel rib shadow
        { op: 'line', x1: 5, y1: 7, x2: 16, y2: 19, width: 2, color: sh },
        // Woody pedicel stem (top-left) & blossom nub (bottom-right)
        { op: 'rect', x: 3, y: 3, w: 3, h: 3, color: '#78350F' },
        { op: 'rect', x: 4, y: 2, w: 2, h: 2, color: '#15803D' },
        { op: 'rect', x: 18, y: 18, w: 3, h: 3, color: '#451A03' },
      ], {
        pivotX: 0.5,
        pivotY: 0.76,
      }),
    ],
  };
}

function buildFruitWatermelon(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('watermelon_slice', 'with_socket', 26, 22, 0, 0, [
        { op: 'poly', points: [[2, 4], [13, 20], [24, 4]], color: '#14532D' },
        { op: 'line', x1: 2, y1: 4, x2: 13, y2: 20, width: 2, color: '#166534' },
        { op: 'line', x1: 24, y1: 4, x2: 13, y2: 20, width: 2, color: '#166534' },
        { op: 'poly', points: [[3, 5], [13, 18], [23, 5]], color: '#DCFCE7' },
        { op: 'poly', points: [[4, 6], [13, 16], [22, 6]], color: '#EF4444' },
        { op: 'poly', points: [[6, 6], [13, 14], [20, 6]], color: '#F87171' },
        { op: 'rect', x: 9, y: 8, w: 2, h: 2, color: '#0F172A' },
        { op: 'rect', x: 15, y: 8, w: 2, h: 2, color: '#0F172A' },
        { op: 'rect', x: 12, y: 11, w: 2, h: 2, color: '#0F172A' },
        { op: 'rect', x: 8, y: 11, w: 1, h: 2, color: '#0F172A' },
        { op: 'rect', x: 17, y: 11, w: 1, h: 2, color: '#0F172A' },
        { op: 'rect', x: 5, y: 6, w: 2, h: 1, color: '#FFFFFF' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildFruitOrange(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('citrus_orange', 'with_socket', 20, 20, 0, 0, [
        { op: 'ellipse', cx: 10, cy: 11, rx: 8, ry: 7, color: '#F97316' },
        { op: 'ellipse', cx: 9, cy: 10, rx: 6, ry: 5, color: '#FB923C' },
        { op: 'rect', x: 5, y: 13, w: 1, h: 1, color: '#EA580C' },
        { op: 'rect', x: 14, y: 12, w: 1, h: 1, color: '#EA580C' },
        { op: 'rect', x: 10, y: 15, w: 1, h: 1, color: '#EA580C' },
        { op: 'rect', x: 9, y: 4, w: 2, h: 2, color: '#15803D' },
        { op: 'poly', points: [[11, 4], [15, 2], [14, 5]], color: '#16A34A' },
        { op: 'rect', x: 7, y: 8, w: 2, h: 2, color: '#FED7AA' },
        { op: 'rect', x: 7, y: 8, w: 1, h: 1, color: '#FFFFFF' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildFruitStrawberry(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('fresh_strawberry', 'with_socket', 18, 22, 0, 0, [
        { op: 'poly', points: [[4, 6], [14, 6], [9, 19]], color: '#E11D48' },
        { op: 'ellipse', cx: 9, cy: 9, rx: 6, ry: 4, color: '#BE123C' },
        { op: 'ellipse', cx: 8, cy: 8, rx: 4, ry: 3, color: '#F43F5E' },
        { op: 'poly', points: [[2, 5], [9, 7], [16, 5], [9, 3]], color: '#16A34A' },
        { op: 'rect', x: 8, y: 1, w: 2, h: 3, color: '#78350F' },
        { op: 'rect', x: 6, y: 8, w: 1, h: 1, color: '#FACC15' },
        { op: 'rect', x: 11, y: 8, w: 1, h: 1, color: '#FACC15' },
        { op: 'rect', x: 8, y: 11, w: 1, h: 1, color: '#FACC15' },
        { op: 'rect', x: 6, y: 13, w: 1, h: 1, color: '#FACC15' },
        { op: 'rect', x: 11, y: 13, w: 1, h: 1, color: '#FACC15' },
        { op: 'rect', x: 9, y: 15, w: 1, h: 1, color: '#FACC15' },
        { op: 'rect', x: 5, y: 7, w: 2, h: 1, color: '#FFFFFF' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildFruitGrapes(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('grape_cluster', 'with_socket', 20, 26, 0, 0, [
        { op: 'line', x1: 10, y1: 1, x2: 10, y2: 6, width: 2, color: '#78350F' },
        { op: 'poly', points: [[11, 3], [16, 2], [14, 6]], color: '#16A34A' },
        { op: 'ellipse', cx: 7, cy: 9, rx: 3, ry: 3, color: '#7E22CE' },
        { op: 'ellipse', cx: 13, cy: 9, rx: 3, ry: 3, color: '#7E22CE' },
        { op: 'ellipse', cx: 10, cy: 8, rx: 3, ry: 3, color: '#6B21A8' },
        { op: 'ellipse', cx: 6, cy: 14, rx: 3, ry: 3, color: '#7E22CE' },
        { op: 'ellipse', cx: 14, cy: 14, rx: 3, ry: 3, color: '#7E22CE' },
        { op: 'ellipse', cx: 10, cy: 13, rx: 3, ry: 3, color: '#6B21A8' },
        { op: 'ellipse', cx: 8, cy: 18, rx: 3, ry: 3, color: '#7E22CE' },
        { op: 'ellipse', cx: 12, cy: 18, rx: 3, ry: 3, color: '#7E22CE' },
        { op: 'ellipse', cx: 10, cy: 22, rx: 3, ry: 3, color: '#581C87' },
        { op: 'rect', x: 6, y: 8, w: 1, h: 1, color: '#C084FC' },
        { op: 'rect', x: 12, y: 8, w: 1, h: 1, color: '#C084FC' },
        { op: 'rect', x: 9, y: 12, w: 1, h: 1, color: '#C084FC' },
      ], {
        pivotX: 0.5,
        pivotY: 0.75,
      }),
    ],
  };
}

function buildFruitPineapple(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('tropical_pineapple', 'with_socket', 22, 34, 0, 0, [
        { op: 'poly', points: [[11, 2], [7, 10], [15, 10]], color: '#15803D' },
        { op: 'poly', points: [[5, 4], [9, 10], [5, 10]], color: '#16A34A' },
        { op: 'poly', points: [[17, 4], [13, 10], [17, 10]], color: '#16A34A' },
        { op: 'poly', points: [[11, 1], [10, 8], [12, 8]], color: '#22C55E' },
        { op: 'ellipse', cx: 11, cy: 21, rx: 8, ry: 10, color: '#EAB308' },
        { op: 'ellipse', cx: 11, cy: 21, rx: 7, ry: 9, color: '#CA8A04' },
        { op: 'line', x1: 5, y1: 15, x2: 17, y2: 27, width: 1, color: '#78350F' },
        { op: 'line', x1: 5, y1: 27, x2: 17, y2: 15, width: 1, color: '#78350F' },
        { op: 'line', x1: 7, y1: 13, x2: 15, y2: 29, width: 1, color: '#78350F' },
        { op: 'line', x1: 7, y1: 29, x2: 15, y2: 13, width: 1, color: '#78350F' },
        { op: 'rect', x: 10, y: 19, w: 2, h: 2, color: '#FACC15' },
        { op: 'rect', x: 7, y: 22, w: 2, h: 2, color: '#FACC15' },
        { op: 'rect', x: 13, y: 22, w: 2, h: 2, color: '#FACC15' },
      ], {
        pivotX: 0.5,
        pivotY: 0.75,
      }),
    ],
  };
}

function buildFoodBurger(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('juicy_burger', 'with_socket', 24, 20, 0, 0, [
        { op: 'poly', points: [[4, 6], [20, 6], [18, 2], [6, 2]], color: '#D97706' },
        { op: 'rect', x: 6, y: 2, w: 12, h: 2, color: '#F59E0B' },
        { op: 'rect', x: 7, y: 3, w: 1, h: 1, color: '#FEF3C7' },
        { op: 'rect', x: 11, y: 3, w: 1, h: 1, color: '#FEF3C7' },
        { op: 'rect', x: 15, y: 3, w: 1, h: 1, color: '#FEF3C7' },
        { op: 'rect', x: 9, y: 5, w: 1, h: 1, color: '#FEF3C7' },
        { op: 'rect', x: 13, y: 5, w: 1, h: 1, color: '#FEF3C7' },
        { op: 'rect', x: 3, y: 7, w: 18, h: 2, color: '#EF4444' },
        { op: 'rect', x: 2, y: 9, w: 20, h: 2, color: '#22C55E' },
        { op: 'rect', x: 4, y: 10, w: 2, h: 2, color: '#16A34A' },
        { op: 'rect', x: 17, y: 10, w: 2, h: 2, color: '#16A34A' },
        { op: 'rect', x: 3, y: 11, w: 18, h: 2, color: '#FACC15' },
        { op: 'poly', points: [[6, 13], [9, 13], [8, 15]], color: '#FACC15' },
        { op: 'poly', points: [[14, 13], [17, 13], [16, 15]], color: '#FACC15' },
        { op: 'rect', x: 3, y: 13, w: 18, h: 3, color: '#451A03' },
        { op: 'rect', x: 4, y: 14, w: 16, h: 1, color: '#78350F' },
        { op: 'rect', x: 4, y: 16, w: 16, h: 3, color: '#D97706' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildFoodPizza(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('pizza_slice', 'with_socket', 24, 22, 0, 0, [
        { op: 'poly', points: [[2, 4], [22, 4], [12, 20]], color: '#FEF08A' },
        { op: 'rect', x: 2, y: 2, w: 20, h: 4, color: '#B45309' },
        { op: 'rect', x: 3, y: 3, w: 18, h: 2, color: '#D97706' },
        { op: 'poly', points: [[4, 6], [20, 6], [12, 18]], color: '#DC2626' },
        { op: 'poly', points: [[5, 7], [19, 7], [12, 17]], color: '#FEF08A' },
        { op: 'ellipse', cx: 8, cy: 9, rx: 3, ry: 2, color: '#991B1B' },
        { op: 'ellipse', cx: 16, cy: 9, rx: 3, ry: 2, color: '#991B1B' },
        { op: 'ellipse', cx: 12, cy: 13, rx: 3, ry: 2, color: '#991B1B' },
        { op: 'rect', x: 12, y: 8, w: 2, h: 1, color: '#15803D' },
        { op: 'rect', x: 7, y: 13, w: 2, h: 1, color: '#15803D' },
        { op: 'rect', x: 16, y: 13, w: 1, h: 2, color: '#15803D' },
      ], {
        pivotX: 0.5,
        pivotY: 0.75,
      }),
    ],
  };
}

function buildFoodIceCream(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('ice_cream_cone', 'with_socket', 18, 32, 0, 0, [
        { op: 'poly', points: [[4, 15], [14, 15], [9, 29]], color: '#D97706' },
        { op: 'line', x1: 5, y1: 17, x2: 12, y2: 27, width: 1, color: '#92400E' },
        { op: 'line', x1: 13, y1: 17, x2: 6, y2: 27, width: 1, color: '#92400E' },
        { op: 'ellipse', cx: 9, cy: 13, rx: 6, ry: 4, color: '#F472B6' },
        { op: 'ellipse', cx: 9, cy: 8, rx: 5, ry: 4, color: '#F472B6' },
        { op: 'ellipse', cx: 9, cy: 5, rx: 3, ry: 3, color: '#FBCFE8' },
        { op: 'ellipse', cx: 9, cy: 2, rx: 2, ry: 2, color: '#DC2626' },
        { op: 'line', x1: 9, y1: 1, x2: 12, y2: 0, width: 1, color: '#78350F' },
        { op: 'rect', x: 6, y: 8, w: 2, h: 1, color: '#38BDF8' },
        { op: 'rect', x: 11, y: 9, w: 1, h: 2, color: '#FACC15' },
        { op: 'rect', x: 8, y: 12, w: 2, h: 1, color: '#4ADE80' },
      ], {
        pivotX: 0.5,
        pivotY: 0.8,
      }),
    ],
  };
}

function buildDishPlate(manifest: AssetSpatialManifest, isGrounded = false): ArticulatedAssetSpec {
  const ceramic = manifest.palette.secondary || '#F8FAFC';
  const rim = pickManifestColor(manifest.palette.primary, manifest.palette.accent || '#FACC15');
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: isGrounded ? 'ground' : 'socket',
    defaultScale: 1,
    parts: [
      boxPart('dinner_plate', isGrounded ? 'in_front_of_character' : 'with_socket', 32, 18, 0, isGrounded ? -86 : 0, [
        { op: 'ellipse', cx: 16, cy: 9, rx: 14, ry: 7, color: tintHex(ceramic, -0.14) },
        { op: 'ellipse', cx: 16, cy: 9, rx: 12, ry: 5, color: ceramic },
        { op: 'ellipse', cx: 16, cy: 9, rx: 13, ry: 6, hollow: true, thickness: 1, color: rim },
        { op: 'ellipse', cx: 12, cy: 8, rx: 5, ry: 3, color: '#78350F' },
        { op: 'rect', x: 6, y: 7, w: 3, h: 2, color: '#FFFFFF' },
        { op: 'ellipse', cx: 20, cy: 8, rx: 4, ry: 3, color: '#22C55E' },
        { op: 'rect', x: 19, y: 7, w: 2, h: 2, color: '#EF4444' },
        { op: 'rect', x: 13, y: 11, w: 6, h: 1, color: manifest.palette.accent || '#FACC15' },
        { op: 'rect', x: 14, y: 13, w: 5, h: 1, color: manifest.palette.accent || '#FACC15' },
      ], {
        pivotX: 0.5,
        pivotY: 0.75,
      }),
    ],
  };
}

function buildDishBowl(manifest: AssetSpatialManifest, isGrounded = false): ArticulatedAssetSpec {
  const bowlCol = pickManifestColor(manifest.palette.primary, '#0284C7');
  const bowlHi = tintHex(bowlCol, 0.3);
  const bowlSh = tintHex(bowlCol, -0.25);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: isGrounded ? 'ground' : 'socket',
    defaultScale: 1,
    parts: [
      boxPart('noodle_bowl', isGrounded ? 'in_front_of_character' : 'with_socket', 28, 22, 0, isGrounded ? -86 : 0, [
        { op: 'rect', x: 10, y: 1, w: 1, h: 3, color: '#F8FAFC' },
        { op: 'rect', x: 14, y: 0, w: 1, h: 4, color: '#F8FAFC' },
        { op: 'rect', x: 18, y: 2, w: 1, h: 3, color: '#F8FAFC' },
        { op: 'poly', points: [[4, 8], [24, 8], [20, 18], [8, 18]], color: bowlCol },
        { op: 'rect', x: 9, y: 18, w: 10, h: 2, color: bowlSh },
        { op: 'ellipse', cx: 14, cy: 8, rx: 10, ry: 3, color: bowlHi },
        { op: 'ellipse', cx: 14, cy: 8, rx: 9, ry: 2, color: '#D97706' },
        { op: 'rect', x: 9, y: 7, w: 5, h: 2, color: '#FEF08A' },
        { op: 'ellipse', cx: 17, cy: 8, rx: 2, ry: 1, color: '#FFFFFF' },
        { op: 'rect', x: 17, y: 8, w: 1, h: 1, color: '#F59E0B' },
        { op: 'rect', x: 12, y: 7, w: 2, h: 1, color: '#22C55E' },
        { op: 'line', x1: 5, y1: 7, x2: 24, y2: 6, width: 1, color: '#78350F' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildDishPan(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const panMetal = pickManifestColor(manifest.palette.primary, '#334155');
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('frying_pan', 'with_socket', 34, 18, 0, 0, [
        { op: 'rect', x: 2, y: 7, w: 12, h: 3, color: '#1E293B' },
        { op: 'rect', x: 3, y: 8, w: 2, h: 1, color: '#0D0C12' },
        { op: 'ellipse', cx: 22, cy: 9, rx: 11, ry: 6, color: panMetal },
        { op: 'ellipse', cx: 22, cy: 9, rx: 9, ry: 5, color: tintHex(panMetal, -0.45) },
        { op: 'ellipse', cx: 21, cy: 9, rx: 5, ry: 3, color: '#F8FAFC' },
        { op: 'ellipse', cx: 21, cy: 9, rx: 2, ry: 2, color: '#F59E0B' },
        { op: 'rect', x: 20, y: 8, w: 1, h: 1, color: '#FFFFFF' },
      ], {
        pivotX: 0.35,
        pivotY: 0.75,
      }),
    ],
  };
}

function buildDishPot(manifest: AssetSpatialManifest, isGrounded = false): ArticulatedAssetSpec {
  const potBody = pickManifestColor(manifest.palette.primary, manifest.palette.metal || '#94A3B8');
  const potHi = tintHex(potBody, 0.3);
  const potSh = tintHex(potBody, -0.35);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: isGrounded ? 'ground' : 'socket',
    defaultScale: 1,
    parts: [
      boxPart('cooking_pot', isGrounded ? 'in_front_of_character' : 'with_socket', 32, 24, 0, isGrounded ? -86 : 0, [
        { op: 'rect', x: 2, y: 10, w: 3, h: 5, color: '#1E293B' },
        { op: 'rect', x: 27, y: 10, w: 3, h: 5, color: '#1E293B' },
        { op: 'rect', x: 5, y: 8, w: 22, h: 13, color: potBody },
        { op: 'rect', x: 6, y: 8, w: 20, h: 1, color: potHi },
        { op: 'rect', x: 6, y: 19, w: 20, h: 2, color: potSh },
        { op: 'rect', x: 8, y: 9, w: 2, h: 10, color: '#F8FAFC' },
        { op: 'ellipse', cx: 16, cy: 7, rx: 11, ry: 3, color: potHi },
        { op: 'rect', x: 14, y: 3, w: 4, h: 3, color: '#1E293B' },
        { op: 'rect', x: 12, y: 0, w: 1, h: 2, color: '#F8FAFC' },
        { op: 'rect', x: 19, y: 0, w: 1, h: 2, color: '#F8FAFC' },
      ], {
        pivotX: 0.5,
        pivotY: 0.75,
      }),
    ],
  };
}

function buildDishTeapot(manifest: AssetSpatialManifest, isGrounded = false): ArticulatedAssetSpec {
  const teaBody = pickManifestColor(manifest.palette.primary, '#0284C7');
  const teaHi = tintHex(teaBody, 0.28);
  const teaSh = tintHex(teaBody, -0.25);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: isGrounded ? 'ground' : 'socket',
    defaultScale: 1,
    parts: [
      boxPart('persian_teapot', isGrounded ? 'in_front_of_character' : 'with_socket', 28, 26, 0, isGrounded ? -86 : 0, [
        { op: 'ellipse', cx: 14, cy: 15, rx: 8, ry: 7, color: teaBody },
        { op: 'ellipse', cx: 13, cy: 14, rx: 6, ry: 5, color: teaHi },
        { op: 'rect', x: 10, y: 21, w: 8, h: 2, color: teaSh },
        { op: 'poly', points: [[20, 15], [26, 9], [25, 7], [18, 12]], color: teaBody },
        { op: 'rect', x: 25, y: 6, w: 2, h: 2, color: '#B45309' },
        { op: 'rect', x: 3, y: 10, w: 4, h: 10, color: '#78350F' },
        { op: 'rect', x: 5, y: 12, w: 2, h: 6, color: '#0D0C12' },
        { op: 'ellipse', cx: 14, cy: 8, rx: 6, ry: 2, color: teaBody },
        { op: 'rect', x: 13, y: 5, w: 2, h: 3, color: manifest.palette.accent || '#FACC15' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildDishCutlery(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('dining_cutlery', 'with_socket', 18, 34, 0, 0, [
        { op: 'rect', x: 3, y: 2, w: 1, h: 8, color: '#E2E8F0' },
        { op: 'rect', x: 5, y: 2, w: 1, h: 8, color: '#E2E8F0' },
        { op: 'rect', x: 7, y: 2, w: 1, h: 8, color: '#E2E8F0' },
        { op: 'rect', x: 3, y: 9, w: 5, h: 3, color: '#CBD5E1' },
        { op: 'rect', x: 4, y: 12, w: 3, h: 18, color: '#94A3B8' },
        { op: 'ellipse', cx: 13, cy: 6, rx: 3, ry: 5, color: '#E2E8F0' },
        { op: 'ellipse', cx: 13, cy: 6, rx: 2, ry: 4, color: '#F8FAFC' },
        { op: 'rect', x: 12, y: 11, w: 3, h: 19, color: '#94A3B8' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildGadgetFlashlight(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('tactical_flashlight', 'with_socket', 28, 16, 0, 0, [
        { op: 'rect', x: 2, y: 6, w: 12, h: 5, color: '#1E293B' },
        { op: 'rect', x: 4, y: 7, w: 8, h: 3, color: '#334155' },
        { op: 'rect', x: 6, y: 4, w: 3, h: 2, color: '#EF4444' },
        { op: 'poly', points: [[14, 5], [20, 3], [20, 14], [14, 12]], color: '#64748B' },
        { op: 'rect', x: 20, y: 4, w: 2, h: 9, color: '#CBD5E1' },
        { op: 'poly', points: [[22, 4], [27, 2], [27, 15], [22, 13]], color: '#FEF08A' },
        { op: 'line', x1: 22, y1: 8, x2: 27, y2: 8, width: 2, color: '#FFFFFF' },
      ], {
        pivotX: 0.45,
        pivotY: 0.72,
      }),
    ],
  };
}

function buildGadgetController(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('game_controller', 'with_socket', 26, 18, 0, 0, [
        { op: 'poly', points: [[4, 4], [22, 4], [24, 15], [20, 16], [16, 11], [10, 11], [6, 16], [2, 15]], color: '#1E293B' },
        { op: 'rect', x: 6, y: 4, w: 14, h: 6, color: '#334155' },
        { op: 'rect', x: 6, y: 7, w: 4, h: 2, color: '#0F172A' },
        { op: 'rect', x: 7, y: 6, w: 2, h: 4, color: '#0F172A' },
        { op: 'ellipse', cx: 10, cy: 11, rx: 2, ry: 2, color: '#475569' },
        { op: 'ellipse', cx: 16, cy: 11, rx: 2, ry: 2, color: '#475569' },
        { op: 'rect', x: 19, y: 6, w: 1, h: 1, color: '#EF4444' },
        { op: 'rect', x: 18, y: 7, w: 1, h: 1, color: '#3B82F6' },
        { op: 'rect', x: 20, y: 7, w: 1, h: 1, color: '#22C55E' },
        { op: 'rect', x: 19, y: 8, w: 1, h: 1, color: '#FACC15' },
        { op: 'rect', x: 12, y: 6, w: 2, h: 2, color: '#38BDF8' },
      ], {
        pivotX: 0.5,
        pivotY: 0.72,
      }),
    ],
  };
}

function buildGadgetDumbbell(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('gym_dumbbell', 'with_socket', 30, 18, 0, 0, [
        { op: 'poly', points: [[3, 5], [7, 2], [9, 2], [9, 15], [7, 15], [3, 12]], color: '#1E293B' },
        { op: 'poly', points: [[2, 6], [2, 11], [3, 12], [3, 5]], color: '#0F172A' },
        { op: 'rect', x: 5, y: 7, w: 2, h: 3, color: '#64748B' },
        { op: 'poly', points: [[21, 2], [23, 2], [27, 5], [27, 12], [23, 15], [21, 15]], color: '#1E293B' },
        { op: 'poly', points: [[27, 5], [28, 6], [28, 11], [27, 12]], color: '#0F172A' },
        { op: 'rect', x: 23, y: 7, w: 2, h: 3, color: '#64748B' },
        { op: 'rect', x: 9, y: 7, w: 12, h: 3, color: '#CBD5E1' },
        { op: 'rect', x: 11, y: 7, w: 8, h: 3, color: '#94A3B8' },
        { op: 'line', x1: 9, y1: 7, x2: 21, y2: 7, width: 1, color: '#FFFFFF' },
      ], {
        pivotX: 0.5,
        pivotY: 0.72,
      }),
    ],
  };
}

function buildGadgetKey(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('golden_key', 'with_socket', 18, 32, 0, 0, [
        { op: 'ellipse', cx: 9, cy: 7, rx: 6, ry: 5, color: '#FACC15' },
        { op: 'ellipse', cx: 9, cy: 7, rx: 3, ry: 2, color: '#0D0C12' },
        { op: 'rect', x: 7, y: 4, w: 2, h: 1, color: '#FEF08A' },
        { op: 'rect', x: 8, y: 12, w: 3, h: 16, color: '#EAB308' },
        { op: 'rect', x: 9, y: 12, w: 1, h: 16, color: '#FEF08A' },
        { op: 'rect', x: 11, y: 22, w: 4, h: 2, color: '#CA8A04' },
        { op: 'rect', x: 11, y: 25, w: 5, h: 2, color: '#CA8A04' },
      ], {
        pivotX: 0.5,
        pivotY: 0.78,
      }),
    ],
  };
}

function buildGadgetWand(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart('magic_wand', 'with_socket', 16, 36, 0, 0, [
        { op: 'poly', points: [[7, 8], [9, 8], [10, 32], [6, 32]], color: '#451A03' },
        { op: 'poly', points: [[7, 9], [8, 9], [9, 31], [7, 31]], color: '#78350F' },
        { op: 'line', x1: 7, y1: 14, x2: 9, y2: 17, width: 1, color: '#FACC15' },
        { op: 'line', x1: 7, y1: 22, x2: 9, y2: 25, width: 1, color: '#FACC15' },
        { op: 'ellipse', cx: 8, cy: 5, rx: 3, ry: 3, color: '#38BDF8' },
        { op: 'rect', x: 7, y: 4, w: 2, h: 2, color: '#FFFFFF' },
        { op: 'rect', x: 8, y: 1, w: 1, h: 3, color: '#FEF08A' },
        { op: 'rect', x: 7, y: 2, w: 3, h: 1, color: '#FEF08A' },
      ], {
        pivotX: 0.5,
        pivotY: 0.8,
      }),
    ],
  };
}

function buildSportsBall(manifest: AssetSpatialManifest, isGrounded = false): ArticulatedAssetSpec {
  const { primary, secondary, accent, dark } = manifest.palette;
  const anchorMode = isGrounded ? 'ground' : 'socket';
  const layer = isGrounded ? 'in_front_of_character' : 'with_socket';
  const y = isGrounded ? -12 : 0;

  if (manifest.archetype === 'ball_football') {
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode,
      defaultScale: 1,
      parts: [
        boxPart('soccer_ball', layer, 22, 22, 0, y, [
          {
            op: 'pixels',
            x: 2,
            y: 2,
            rows: [
              '......oooooo......',
              '....ooWWWWWWoo....',
              '...oWWkkWWkkWWo...',
              '..oWWkWWkkWWkWWo..',
              '.oWWkkWWkkWWkkWWo.',
              '.oWWWWWWkkWWWWWWo.',
              'oWkkWWkkkkkkWWkkWo',
              'oWkWWkkkkkkkkWWkWo',
              'oWWWWkkkkkkkkWWWWo',
              'oWWWWkkkkkkkkWWWWo',
              'oWWkkkWWkkWWkkkWWo',
              'oWWSSWWWkkWWWSSWWo',
              '.oSSWWWWkkWWWWSSo.',
              '.oSSkkSSWWSSkkSSo.',
              '..oSSkSSSSSSkSSo..',
              '...oSSSSSSSSSSo...',
              '....ooSSSSSSoo....',
              '......oooooo......',
            ],
            palette: {
              o: '#0D0C12',
              k: '#1E293B',
              W: '#F8FAFC',
              S: '#CBD5E1',
            },
          },
          { op: 'rect', x: 6, y: 5, w: 2, h: 2, color: '#FFFFFF' },
        ], {
          pivotX: 0.5,
          pivotY: isGrounded ? 0.92 : 0.72,
        }),
      ],
    };
  }

  if (manifest.archetype === 'ball_basketball') {
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode,
      defaultScale: 1,
      parts: [
        boxPart('basketball', layer, 22, 22, 0, y, [
          { op: 'ellipse', cx: 11, cy: 11, rx: 9, ry: 9, color: '#F97316' },
          { op: 'ellipse', cx: 10, cy: 10, rx: 7, ry: 7, color: '#FB923C' },
          { op: 'line', x1: 11, y1: 2, x2: 11, y2: 20, width: 1, color: '#1E293B' },
          { op: 'line', x1: 2, y1: 11, x2: 20, y2: 11, width: 1, color: '#1E293B' },
          { op: 'line', x1: 5, y1: 4, x2: 8, y2: 11, width: 1, color: '#1E293B' },
          { op: 'line', x1: 8, y1: 11, x2: 5, y2: 18, width: 1, color: '#1E293B' },
          { op: 'line', x1: 17, y1: 4, x2: 14, y2: 11, width: 1, color: '#1E293B' },
          { op: 'line', x1: 14, y1: 11, x2: 17, y2: 18, width: 1, color: '#1E293B' },
          { op: 'rect', x: 7, y: 5, w: 2, h: 2, color: '#FED7AA' },
        ], {
          pivotX: 0.5,
          pivotY: isGrounded ? 0.92 : 0.72,
        }),
      ],
    };
  }

  if (manifest.archetype === 'ball_volleyball') {
    return {
      version: 1,
      name: manifest.itemName,
      description: manifest.structuralSummary,
      anchorMode,
      defaultScale: 1,
      parts: [
        boxPart('volleyball', layer, 22, 22, 0, y, [
          { op: 'ellipse', cx: 11, cy: 11, rx: 9, ry: 9, color: '#F8FAFC' },
          { op: 'poly', points: [[4, 6], [11, 3], [14, 10], [6, 12]], color: '#2563EB' },
          { op: 'poly', points: [[14, 10], [19, 8], [18, 16], [10, 18]], color: '#FACC15' },
          { op: 'line', x1: 5, y1: 6, x2: 15, y2: 17, width: 1, color: '#334155' },
          { op: 'line', x1: 11, y1: 3, x2: 12, y2: 19, width: 1, color: '#334155' },
          { op: 'rect', x: 7, y: 5, w: 2, h: 2, color: '#FFFFFF' },
        ], {
          pivotX: 0.5,
          pivotY: isGrounded ? 0.92 : 0.72,
        }),
      ],
    };
  }

  const ballCol = pickManifestColor(primary, '#EF4444');
  const ballHi = tintHex(ballCol, 0.34);
  const ballSh = tintHex(ballCol, -0.30);
  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode,
    defaultScale: 1,
    parts: [
      boxPart('sports_ball', layer, 22, 22, 0, y, [
        { op: 'ellipse', cx: 11, cy: 11, rx: 9, ry: 9, color: ballCol },
        { op: 'ellipse', cx: 10, cy: 9, rx: 6, ry: 5, color: ballHi },
        { op: 'poly', points: [[7, 15], [15, 15], [13, 19], [9, 19]], color: ballSh },
        { op: 'line', x1: 3, y1: 11, x2: 19, y2: 11, width: 2, color: secondary || '#F8FAFC' },
        { op: 'ellipse', cx: 11, cy: 11, rx: 3, ry: 3, color: accent || '#FACC15' },
        { op: 'rect', x: 7, y: 5, w: 2, h: 2, color: '#FFFFFF' },
        { op: 'rect', x: 11, y: 17, w: 1, h: 1, color: dark },
      ], {
        pivotX: 0.5,
        pivotY: isGrounded ? 0.92 : 0.72,
      }),
    ],
  };
}

function buildHandheldOrMusicProp(manifest: AssetSpatialManifest, isGrounded = false): ArticulatedAssetSpec | null {
  const { primary, secondary, accent, metal, glass, dark } = manifest.palette;

  switch (manifest.archetype) {
    case 'bouquet': {
      const rose = /^#(1e293b|94a3b8)$/i.test(primary) ? '#E11D48' : primary || '#E11D48';
      return {
        version: 1,
        name: manifest.itemName,
        description: manifest.structuralSummary,
        anchorMode: 'socket',
        defaultScale: 1,
        parts: [
          boxPart(
            'flower_bouquet',
            'with_socket',
            26,
            32,
            0,
            0,
            [
              { op: 'poly', points: [[7, 16], [19, 16], [15, 29], [11, 29]], color: '#FEF3C7' },
              { op: 'rect', x: 9, y: 20, w: 8, h: 3, color: '#BE123C' },
              { op: 'poly', points: [[10, 23], [8, 29], [11, 26]], color: '#E11D48' },
              { op: 'poly', points: [[16, 23], [18, 29], [15, 26]], color: '#E11D48' },
              { op: 'rect', x: 4, y: 12, w: 5, h: 4, color: '#15803D' },
              { op: 'rect', x: 17, y: 12, w: 5, h: 4, color: '#15803D' },
              { op: 'rect', x: 11, y: 14, w: 4, h: 3, color: '#166534' },
              { op: 'ellipse', cx: 13, cy: 9, rx: 6, ry: 5, color: '#BE123C' },
              { op: 'ellipse', cx: 13, cy: 9, rx: 4, ry: 3, color: rose },
              { op: 'rect', x: 12, y: 8, w: 2, h: 2, color: '#881337' },
              { op: 'rect', x: 13, y: 7, w: 2, h: 1, color: '#FDA4AF' },
              { op: 'ellipse', cx: 7, cy: 10, rx: 4, ry: 4, color: rose },
              { op: 'ellipse', cx: 19, cy: 10, rx: 4, ry: 4, color: rose },
              { op: 'ellipse', cx: 13, cy: 5, rx: 4, ry: 3, color: '#F43F5E' },
              { op: 'rect', x: 5, y: 6, w: 2, h: 2, color: '#FFFFFF' },
              { op: 'rect', x: 20, y: 6, w: 2, h: 2, color: '#FFFFFF' },
            ],
            { pivotX: 0.5, pivotY: 0.76 }
          ),
        ],
      };
    }
    case 'syringe':
      return buildSyringeOrIvDrip(manifest, isGrounded);
    case 'wrench':
      return buildMechanicWrench(manifest);
    case 'gun':
      return buildPoliceGun(manifest);
    case 'marker':
      return buildTeacherMarker(manifest);
    case 'chalkboard':
      return buildClassroomChalkboard(manifest);
    case 'car_emblem':
      return buildCarEmblem(manifest);
    case 'fire_extinguisher':
      return buildFireExtinguisher(manifest);
    case 'water_hose':
      return buildWaterHose(manifest);
    case 'toolbelt':
      return buildToolbelt(manifest);
    case 'calculator':
      return buildCalculator(manifest);
    case 'umbrella':
      return buildUmbrella(manifest);
    case 'camera':
      return buildCamera(manifest);
    case 'book':
      return buildBook(manifest);
    case 'trophy':
      return buildTrophy(manifest);
    case 'bottle':
      return buildBottle(manifest);
    case 'sunglasses':
      return buildSunglasses(manifest);
    case 'headphones':
      return buildHeadphones(manifest);
    case 'watch':
      return buildWatch(manifest);
    case 'bowtie':
      return buildBowtie(manifest);
    case 'necktie':
      return buildNecktie(manifest);
    case 'necklace':
      return buildNecklace(manifest);
    case 'mask':
      return buildMask(manifest);
    case 'backpack':
      return buildBackpack(manifest);
    case 'earrings':
      return buildEarrings(manifest);
    case 'ring':
      return buildRing(manifest);
    case 'wig':
      return buildWig(manifest);
    case 'fruit_apple':
      return buildFruitApple(manifest);
    case 'fruit_banana':
      return buildFruitBanana(manifest);
    case 'fruit_watermelon':
      return buildFruitWatermelon(manifest);
    case 'fruit_orange':
      return buildFruitOrange(manifest);
    case 'fruit_strawberry':
      return buildFruitStrawberry(manifest);
    case 'fruit_grapes':
      return buildFruitGrapes(manifest);
    case 'fruit_pineapple':
      return buildFruitPineapple(manifest);
    case 'food_burger':
      return buildFoodBurger(manifest);
    case 'food_pizza':
      return buildFoodPizza(manifest);
    case 'food_ice_cream':
      return buildFoodIceCream(manifest);
    case 'dish_plate':
      return buildDishPlate(manifest, isGrounded);
    case 'dish_bowl':
      return buildDishBowl(manifest, isGrounded);
    case 'dish_pan':
      return buildDishPan(manifest);
    case 'dish_pot':
      return buildDishPot(manifest, isGrounded);
    case 'dish_teapot':
      return buildDishTeapot(manifest, isGrounded);
    case 'dish_cutlery':
      return buildDishCutlery(manifest);
    case 'gadget_flashlight':
      return buildGadgetFlashlight(manifest);
    case 'gadget_controller':
      return buildGadgetController(manifest);
    case 'gadget_dumbbell':
      return buildGadgetDumbbell(manifest);
    case 'gadget_key':
      return buildGadgetKey(manifest);
    case 'gadget_wand':
      return buildGadgetWand(manifest);
    case 'ball_football':
    case 'ball_basketball':
    case 'ball_volleyball':
    case 'ball_generic':
      return buildSportsBall(manifest, isGrounded);
    case 'wine_glass':
    case 'cup': {
      const drink =
        manifest.archetype === 'wine_glass'
          ? /^#(1e293b|94a3b8|dc2626)$/i.test(primary) ? '#9F1239' : primary
          : primary || glass;
      return {
        version: 1,
        name: manifest.itemName,
        description: manifest.structuralSummary,
        anchorMode: 'socket',
        defaultScale: 1,
        parts: [
          boxPart(
            'glass_vessel',
            'with_socket',
            16,
            24,
            0,
            0,
            [
              { op: 'rect', x: 4, y: 19, w: 8, h: 3, color: '#E2E8F0' },
              { op: 'rect', x: 7, y: 12, w: 2, h: 7, color: '#CBD5E1' },
              { op: 'rect', x: 3, y: 3, w: 10, h: 9, color: '#E0F2FE' },
              { op: 'rect', x: 4, y: 6, w: 8, h: 5, color: drink },
              { op: 'rect', x: 4, y: 4, w: 2, h: 4, color: '#FFFFFF' },
            ],
            { pivotX: 0.5, pivotY: 0.78 }
          ),
        ],
      };
    }
    case 'coffee':
      return {
        version: 1,
        name: manifest.itemName,
        description: manifest.structuralSummary,
        anchorMode: 'socket',
        defaultScale: 1,
        parts: [
          boxPart(
            'coffee_mug',
            'with_socket',
            18,
            20,
            0,
            0,
            [
              { op: 'rect', x: 5, y: 1, w: 2, h: 3, color: '#CBD5E1' },
              { op: 'rect', x: 9, y: 1, w: 2, h: 3, color: '#CBD5E1' },
              { op: 'rect', x: 12, y: 9, w: 4, h: 6, color: secondary || '#F8FAFC' },
              { op: 'rect', x: 3, y: 6, w: 10, h: 12, color: secondary || '#F8FAFC' },
              { op: 'rect', x: 4, y: 7, w: 8, h: 2, color: '#78350F' },
            ],
            { pivotX: 0.5, pivotY: 0.78 }
          ),
        ],
      };
    case 'sword':
      return {
        version: 1,
        name: manifest.itemName,
        description: manifest.structuralSummary,
        anchorMode: 'socket',
        defaultScale: 1,
        parts: [
          boxPart(
            'hero_sword',
            'with_socket',
            16,
            34,
            0,
            0,
            [
              { op: 'poly', points: [[8, 1], [10, 4], [10, 21], [6, 21], [6, 4]], color: '#E2E8F0' },
              { op: 'rect', x: 8, y: 4, w: 1, h: 16, color: '#FFFFFF' },
              { op: 'rect', x: 2, y: 21, w: 12, h: 3, color: accent || '#FACC15' },
              { op: 'rect', x: 6, y: 24, w: 4, h: 6, color: '#78350F' },
              { op: 'rect', x: 5, y: 30, w: 6, h: 3, color: accent || '#FACC15' },
            ],
            { pivotX: 0.5, pivotY: 0.8 }
          ),
        ],
      };
    case 'guitar':
      return {
        version: 1,
        name: manifest.itemName,
        description: manifest.structuralSummary,
        anchorMode: 'socket',
        defaultScale: 1,
        parts: [
          boxPart(
            'guitar_body',
            'with_socket',
            22,
            34,
            0,
            0,
            [
              { op: 'rect', x: 8, y: 1, w: 6, h: 4, color: '#78350F' },
              { op: 'rect', x: 9, y: 5, w: 4, h: 11, color: '#92400E' },
              { op: 'ellipse', cx: 11, cy: 19, rx: 6, ry: 4, color: primary },
              { op: 'ellipse', cx: 11, cy: 26, rx: 8, ry: 6, color: primary },
              { op: 'ellipse', cx: 11, cy: 22, rx: 3, ry: 3, color: '#0F172A' },
              { op: 'rect', x: 10, y: 5, w: 2, h: 22, color: '#E2E8F0' },
            ],
            { pivotX: 0.5, pivotY: 0.65 }
          ),
        ],
      };
    case 'microphone':
      return {
        version: 1,
        name: manifest.itemName,
        description: manifest.structuralSummary,
        anchorMode: 'socket',
        defaultScale: 1,
        parts: [
          boxPart(
            'mic',
            'with_socket',
            14,
            24,
            0,
            0,
            [
              { op: 'ellipse', cx: 7, cy: 5, rx: 4, ry: 4, color: metal },
              { op: 'rect', x: 4, y: 4, w: 6, h: 1, color: dark },
              { op: 'rect', x: 5, y: 9, w: 4, h: 12, color: dark },
              { op: 'rect', x: 5, y: 11, w: 4, h: 2, color: accent },
            ],
            { pivotX: 0.5, pivotY: 0.78 }
          ),
        ],
      };
    case 'phone':
      return {
        version: 1,
        name: manifest.itemName,
        description: manifest.structuralSummary,
        anchorMode: 'socket',
        defaultScale: 1,
        parts: [
          boxPart(
            'smartphone',
            'with_socket',
            14,
            22,
            0,
            0,
            [
              { op: 'rect', x: 2, y: 2, w: 10, h: 18, color: dark },
              { op: 'rect', x: 3, y: 3, w: 8, h: 14, color: glass },
              { op: 'rect', x: 4, y: 4, w: 3, h: 3, color: '#FFFFFF' },
              { op: 'rect', x: 6, y: 18, w: 2, h: 1, color: metal },
            ],
            { pivotX: 0.5, pivotY: 0.72 }
          ),
        ],
      };
    default:
      return null;
  }
}

function buildAngelWings(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const { primary, accent } = manifest.palette;
  const isDragon = manifest.archetype === 'wings_dragon';
  const isMech = manifest.archetype === 'wings_mechanical';
  const feather = isDragon
    ? primary === '#FFFFFF' ? '#7F1D1D' : primary
    : isMech
      ? '#94A3B8'
      : primary === '#DC2626' ? '#FFFFFF' : primary || '#FFFFFF';
  const pearl = isDragon ? tintHex(feather, 0.18) : isMech ? '#CBD5E1' : '#F1F5F9';
  const shade = isDragon ? tintHex(feather, -0.3) : isMech ? '#475569' : '#CBD5E1';
  const gold = isDragon ? '#991B1B' : isMech ? '#38BDF8' : accent || '#FACC15';

  // Sweeping multi-tier S-arched left wing bitmap (right side is shoulder root, left side has 7 scalloped pinion tips!)
  const leftRows = [
    '................................................................',
    '.............oooooo.............................................',
    '.........ooooFFFFFFoooo.........................................',
    '.......ooFFWWWWWWWWFFFFoo.......................................',
    '.....ooFFWWWWWWWWWWWWWWFFoo.....................................',
    '....oFFWWWWWWWWWWGGGGGGGGFFoo...................................',
    '...oFFWWWWWWWWGGGGGGGGGGGGFFoo..................................',
    '..oFFWWWWWWGGGGGGGGPPPPPPPPPFFoo................................',
    '.oFFWWWWWGGGGGGPPPPPPPPPPPPPPPFFoo..............................',
    '.oFFWWWGGGGPPPPPPPPPPPPPPPPPPPPFFoo.............................',
    'oFFWWGGPPPPPPPPPPPPPPPPPPPPPPPPPFFoo............................',
    'oFFWWPPPPPPPPPPPPPPPPPPPPPPPPPPPPFFoo...........................',
    '.ooFFPPPPPPPPSSSSSSSSSSPPPPPPPPPPFFooo..........................',
    '...ooFFPPPPSSSSSSSSSSSSSSPPPPPPPPPFFoo..........................',
    '.....ooFFSSSSSSSSSSSSSSSSSSPPPPPPPFFoo..........................',
    '..oooooFFSSSSSSSSSSSSSSSSSSPPPPPPPFFoo..........................',
    '.oFFWWWWSSSSSSSSSSSSSSSSSSSPPPPPPPFFoo..........................',
    '.oFFWWWWWSSSSSSSSSSSSSSSSSSPPPPPPPFFoo..........................',
    '..ooFFWWWWSSSSSSSSSSSSSSSSPPPPPPPPFFoo..........................',
    '....ooFFWWWSSSSSSSSSSSSSSSPPPPPPPPFFoo..........................',
    '...oooFFWWWWSSSSSSSSSSSSSSPPPPPPPPFFoo..........................',
    '..oFFWWWWWWWSSSSSSSSSSSSSSPPPPPPPFFoo...........................',
    '..oFFWWWWWSSSSSSSSSSSSSSSSPPPPPPPFFoo...........................',
    '...ooFFWWSSSSSSSSSSSSSSSSSPPPPPPFFoo............................',
    '.....ooFFSSSSSSSSSSSSSSSSSPPPPPPFFoo............................',
    '....oooFFWWSSSSSSSSSSSSSSPPPPPPFFoo.............................',
    '...oFFWWWWWSSSSSSSSSSSSSSPPPPPFFoo..............................',
    '....ooFFWWWSSSSSSSSSSSSSSPPPPFFoo...............................',
    '......ooFFWSSSSSSSSSSSSSSPPPFFoo................................',
    '.....oooFFWWSSSSSSSSSSSSPPPFFoo.................................',
    '....oFFWWWWWSSSSSSSSSSSPPPFFoo..................................',
    '.....ooFFWWWSSSSSSSSSSPPPFFoo...................................',
    '.......ooFFWSSSSSSSSSPPPFFoo....................................',
    '........ooFFSSSSSSSSPPPFFoo.....................................',
    '.........ooFFSSSSSSPPPFFoo......................................',
    '..........ooFFSSSSPPPFFoo.......................................',
    '...........ooFFSSPPPFFoo........................................',
    '............ooFFPPPFFoo.........................................',
    '.............ooFFFoo............................................',
    '..............ooooo.............................................',
  ];
  const rightRows = leftRows.map((row) => [...row].reverse().join(''));
  const pal = {
    o: '#0D0C12',
    W: isDragon ? pearl : '#FFFFFF',
    F: feather,
    P: pearl,
    S: shade,
    G: gold,
  };

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart(
        'left_wing',
        'behind_character',
        68,
        44,
        -18,
        -8,
        [{ op: 'pixels', x: 2, y: 2, rows: leftRows, palette: pal }],
        {
          pivotX: 0.91,
          pivotY: 0.42,
          outline: false,
          motion: { type: 'flap', speed: 4.2, amplitude: 0.22, phase: 0 },
        }
      ),
      boxPart(
        'right_wing',
        'behind_character',
        68,
        44,
        18,
        -8,
        [{ op: 'pixels', x: 2, y: 2, rows: rightRows, palette: pal }],
        {
          pivotX: 0.09,
          pivotY: 0.42,
          outline: false,
          motion: { type: 'flap', speed: 4.2, amplitude: -0.22, phase: 0 },
        }
      ),
    ],
  };
}

function buildNeckScarf(manifest: AssetSpatialManifest): ArticulatedAssetSpec {
  const text = `${manifest.itemName} ${manifest.structuralSummary} ${manifest.variant ?? ''}`.toLowerCase();
  const isYazdi = /یزدی|yazdi|ترمه|کاشمر/.test(text);
  const rawPrimary = manifest.palette.primary;
  // Yazdi scarf defaults to deep traditional crimson-terracotta with cream/gold paisley trim if generic red/slate
  const fabric =
    isYazdi && /^#(dc2626|ef4444|1e293b)$/i.test(rawPrimary)
      ? '#991B1B'
      : rawPrimary || (isYazdi ? '#991B1B' : '#B91C1C');
  const fabricHi = tintHex(fabric, 0.25);
  const fabricSh = tintHex(fabric, -0.32);
  const trim = isYazdi ? '#FEF3C7' : manifest.palette.secondary || '#F8FAFC';
  const paisleyGold = manifest.palette.accent || '#FACC15';

  // Snug collar ring wrapping around Gurilai's neck with central knot and twin chest-draping tails (30x22)
  const scarfRows = [
    '..oooooooooooooooooooooooooo..',
    '.oHHHHHHHHHHHHHHHHHHHHHHHHHHo.',
    'ooTTTTTTTTTTTTTTTTTTTTTTTTTToo',
    'oFFGFFFFFGGFFFFFFFFFFGGFFFFGFo',
    'ooFFFFFFFFGGGGGGGGGGGGFFFFFFoo',
    '.ooSSSSSSGGGGTTTTTTGGGGSSSSoo.',
    '...ooooooFFFFGGGGGGFFFFoooo...',
    '......oFFGGGGSSSSSSGGGGFFo....',
    '.....oFFGGFFo......oFFGGFFo...',
    '.....oFFTTFFo......oFFTTFFo...',
    '....oFFFGFFoo......ooFFGFFFo..',
    '....oFFFFFFo........oFFFFFFo..',
    '...oFFTGFFo..........oFFGTFFo.',
    '...oFFFFFFo..........oFFFFFFo.',
    '...oFFGGFFo..........oFFGGFFo.',
    '..oFFTFFSSo..........oSSFFTFo.',
    '..oFFFFFFo............oFFFFFFo',
    '..oSSTTTSo............oSTTTSSo',
    '..oGGGGGGoo..........ooGGGGGGo',
    '...ooooooo............ooooooo.',
  ];

  const pal = {
    o: '#0D0C12',
    F: fabric,
    H: fabricHi,
    S: fabricSh,
    T: trim,
    G: paisleyGold,
  };

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: 'socket',
    defaultScale: 1,
    parts: [
      boxPart(
        'neck_scarf_wrap',
        'with_socket',
        34,
        24,
        0,
        0,
        [{ op: 'pixels', x: 2, y: 2, rows: scarfRows, palette: pal }],
        {
          pivotX: 0.5,
          pivotY: 0.16,
          outline: false,
        }
      ),
    ],
  };
}

/**
 * Compiles any recognized AssetSpatialManifest directly into a deterministic, crisp,
 * front-facing multi-part ArticulatedAssetSpec matched to Gurilai's skeleton and pixel scale.
 * Returns null only for truly novel `custom_structured` items, which proceed to Stage 2 bitmap synthesis.
 */
export function compileManifestToArticulatedSpec(
  manifest: AssetSpatialManifest,
  socket = 'ground_front'
): ArticulatedAssetSpec {
  const isGrounded =
    manifest.anchorMode === 'ground' ||
    socket === 'ground_front' ||
    socket === 'scene_foreground' ||
    socket === 'scene_seat';

  let spec: ArticulatedAssetSpec | null = null;
  switch (manifest.archetype) {
    case 'car':
      spec = buildSymmetricCar(manifest);
      break;
    case 'truck':
      spec = buildSymmetricTruckOrAmbulance(manifest, false);
      break;
    case 'ambulance':
      spec = buildSymmetricTruckOrAmbulance(manifest, true);
      break;
    case 'train':
      spec = buildSymmetricTrain(manifest);
      break;
    case 'airplane':
      spec = buildSymmetricAirplane(manifest, false);
      break;
    case 'helicopter':
      spec = buildSymmetricAirplane(manifest, true);
      break;
    case 'bicycle':
      spec = buildSymmetricBicycle(manifest, false);
      break;
    case 'motorcycle':
      spec = buildSymmetricBicycle(manifest, true);
      break;
    case 'boat':
      spec = buildBoat(manifest);
      break;
    case 'rocket':
      spec = buildRocket(manifest);
      break;
    case 'laptop':
      spec = buildLaptop(manifest, isGrounded);
      break;
    case 'monitor':
      spec = buildMonitor(manifest);
      break;
    case 'desk':
      spec = buildDesk(manifest, false);
      break;
    case 'table':
      spec = buildDesk(manifest, true);
      break;
    case 'chair':
      spec = buildSeatFurniture(manifest, 'chair');
      break;
    case 'sofa':
      spec = buildSeatFurniture(manifest, 'sofa');
      break;
    case 'throne':
      spec = buildSeatFurniture(manifest, 'throne');
      break;
    case 'piano':
      spec = buildPiano(manifest);
      break;
    case 'crown':
    case 'cap':
    case 'cowboy_hat':
    case 'beanie':
    case 'helmet':
    case 'halo':
      spec = buildHeadwearSpec(manifest);
      break;
    case 'wings_angel':
    case 'wings_bird':
    case 'wings_dragon':
    case 'wings_mechanical':
      spec = buildAngelWings(manifest);
      break;
    case 'neck_scarf':
      spec = buildNeckScarf(manifest);
      break;
    case 'headphones':
      spec = buildHeadphones(manifest);
      break;
    case 'watch':
      spec = buildWatch(manifest);
      break;
    case 'bowtie':
      spec = buildBowtie(manifest);
      break;
    case 'necktie':
      spec = buildNecktie(manifest);
      break;
    case 'necklace':
      spec = buildNecklace(manifest);
      break;
    case 'mask':
      spec = buildMask(manifest);
      break;
    case 'backpack':
      spec = buildBackpack(manifest);
      break;
    case 'earrings':
      spec = buildEarrings(manifest);
      break;
    case 'ring':
      spec = buildRing(manifest);
      break;
    case 'wig':
      spec = buildWig(manifest);
      break;
    default:
      spec = buildHandheldOrMusicProp(manifest, isGrounded);
      break;
  }

  if (
    spec &&
    isGrounded &&
    (socket === 'ground_front' || socket === 'scene_foreground' || socket === 'scene_seat')
  ) {
    const placement = resolveGroundedPlacement(manifest);
    const isDishOrBall =
      spec.anchorMode === 'ground' &&
      spec.parts.length === 1 &&
      !isSkeletalCoupledArchetype(manifest.archetype) &&
      manifest.archetype !== 'laptop' &&
      manifest.archetype !== 'monitor' &&
      manifest.archetype !== 'chalkboard';

    if (spec.anchorMode === 'socket') {
      spec = {
        ...spec,
        anchorMode: 'ground',
        parts: spec.parts.map((part, idx) => ({
          ...part,
          layer: 'in_front_of_character',
          pivotY: idx === 0 ? placement.pivotY : part.pivotY,
          x: idx === 0 ? placement.x : part.x,
          y: idx === 0 ? placement.y : part.y,
        })),
      };
    } else if (isDishOrBall && placement.isTabletop) {
      spec = {
        ...spec,
        parts: spec.parts.map((part, idx) => ({
          ...part,
          layer: 'in_front_of_character',
          pivotY: idx === 0 ? placement.pivotY : part.pivotY,
          x: idx === 0 ? placement.x : part.x,
          y: idx === 0 ? placement.y : part.y,
        })),
      };
    }
  }

  if (!spec) {
    spec = buildManifestDrivenCustomFallback(manifest, socket);
    const placement = isGrounded ? resolveGroundedPlacement(manifest) : null;
    if (placement && placement.isTabletop && spec.anchorMode === 'ground' && spec.parts.length > 0) {
      const root0 = spec.parts[0];
      const dx = placement.x - root0.x;
      const dy = placement.y - root0.y;
      spec = {
        ...spec,
        parts: spec.parts.map((part, idx) => ({
          ...part,
          layer: part.layer === 'with_socket' ? 'in_front_of_character' : part.layer,
          pivotY: idx === 0 ? placement.pivotY : part.pivotY,
          x: part.parentPartId ? part.x : part.x + dx,
          y: part.parentPartId ? part.y : part.y + dy,
        })),
      };
    }
  }
  return spec;
}

export const ASSET_MANIFEST_PROMPT = `You are the Gurilai Character Studio Visual Architect & Spatial Rigger.
Your job in Stage 1 is to author an exact **AssetSpatialManifest** (JSON design plan) BEFORE pixel geometry is built, so every object is unmistakably recognizable, drawn strictly FRONT-FACING (از روبرو) matching Gurilai's front-facing skeleton, and layered naturally around Gurilai's body!

GURILAI SKELETON & PIXEL SCALE (1 texel = 3 stage pixels):
- Floor y = 0; Feet x = ±32 y = -8..0; Pedals y = -34; Pelvis/Seat y = -70 (seated pelvis offset y=+12);
- Controls/Handles/Desktop y = -112..-84 (arms grip at x = ±36);
- Neck socket y = -166 (scarf collar sits at centerY 0..8 and drapes downward onto chest, NEVER negative Y above face!);
- Shoulders x = ±57 y = -144; Head/Crown y = -300..-177 (cranium rim y = -289).

SPATIAL LAYERING PRINCIPLES:
1. Large rideable vehicles ("car", "truck", "ambulance", "train", "airplane", "helicopter", "boat", "rocket"):
   - MUST be "front_facing_symmetric" (facing camera).
   - "behind_character": roof/A-pillars/headrests/tail-fin/swept wings/smokestack/rails.
   - "in_front_of_character": front hood/grille/headlights/bumper/cowcatcher/nose cowling/propeller/steering wheel or flight yoke.
   - "seatOffset": { x: 0, y: 12 }.
   - Honor any requested body color STRICTLY in palette.primary (e.g., orange / نارنجی / نارنجب => #F97316; red => #DC2626; blue => #2563EB; yellow => #FACC15).
2. 2-wheelers ("bicycle", "motorcycle"):
   - "behind_character": saddle & post.
   - "between_legs": centered narrow vertical front tire & fork (NEVER 2 wheels left & right!).
   - "in_front_of_character": wide handlebars with grips at ±38, glowing center headlight, pedals.
3. Workspace & furniture ("desk", "table", "chair", "sofa", "throne", "laptop", "monitor", "piano"):
   - Chairs/Sofas/Thrones: backrest "behind_character", front armrest caps "in_front_of_character", seatOffset {x:0, y:12}.
   - Desks/Tables/Pianos: wide front body "in_front_of_character" with top surface at y=-86 and legs touching y=0.
   - Laptops/Monitors: front display showing glowing crisp UI + angled keyboard deck cleanly aligned at typing height y=-90.
4. Wearables, Neckwear & Back Wings:
   - Wings: "mounted_on_back", "behind_character" (NEVER cover head/torso).
   - Crowns/Hats: "worn_on_head", "with_socket", solid bottom band sitting flush on cranium.
   - Neckwear / Scarves ("neck_scarf", دستمال یزدی, دستمال گردن, شال گردن, کراوات): ALWAYS anchorMode="socket", gorillaStance="worn_on_neck", layer="with_socket", centerX=0, centerY=0..8 (drapes downward onto chest — NEVER negative centerY above neck!).
5. Small items, tools, fruits, dishes & food:
   - Fruits & food ("fruit_apple", "fruit_banana", "fruit_watermelon", "fruit_orange", "fruit_strawberry", "fruit_grapes", "fruit_pineapple", "food_burger", "food_pizza", "food_ice_cream"):
     Vibrant organic curves, natural stem/rind/toppings, anchorMode "socket" (handheld) or "ground" (tabletop/floor).
   - Dishes & tableware ("dish_plate", "dish_bowl", "dish_pan", "dish_pot", "dish_teapot", "dish_cutlery"):
     Clean symmetric rim highlights, metallic or ceramic reflections, ergonomic handles/lids.
   - Small tools & gadgets ("syringe", "wrench", "gun", "marker", "chalkboard", "car_emblem", "gadget_flashlight", "gadget_controller", "gadget_dumbbell", "gadget_key", "gadget_wand"):
     Ergonomic handle aligned to hand socket, crisp functional tool head with high contrast.
6. Sports Balls ("ball_football", "ball_basketball", "ball_volleyball", "ball_generic"):
   - Symmetric circular sphere centered around x=0 with sport-specific seam panels, anchorMode "socket" (if held/thrown) or "ground" (by feet).
7. Built-in Crisp Archetypes vs Novel Custom Objects:
   - ALWAYS pick the exact matching built-in "archetype" from ASSET_MANIFEST_ARCHETYPES whenever the requested item fits a category:
     * Props/tools/items: "fire_extinguisher", "water_hose", "toolbelt", "calculator", "sunglasses", "syringe", "wrench", "gun", "marker", "chalkboard", "car_emblem", "camera", "book", "trophy", "bottle", "umbrella", "coffee", "cup", "wine_glass", "sword", "guitar", "microphone", "phone", "bouquet".
     * Wearables & Accessories: "crown", "cap", "cowboy_hat", "beanie", "helmet", "halo", "wig" (including judge/barrister wigs کلاه گیس قاضی), "headphones", "watch", "bowtie", "necktie", "necklace", "mask", "backpack", "earrings", "ring" (finger rings انگشتر — ALWAYS preserve exact requested finger and hand side in structuralSummary!), "sunglasses", "toolbelt", "wings_angel", "wings_bird", "wings_dragon", "wings_mechanical", "neck_scarf".
     * Fruits/Food/Dishes/Gadgets/Balls: "fruit_apple", "fruit_banana", "fruit_watermelon", "fruit_orange", "fruit_strawberry", "fruit_grapes", "fruit_pineapple", "food_burger", "food_pizza", "food_ice_cream", "dish_plate", "dish_bowl", "dish_pan", "dish_pot", "dish_teapot", "dish_cutlery", "gadget_flashlight", "gadget_controller", "gadget_dumbbell", "gadget_key", "gadget_wand", "ball_football", "ball_basketball", "ball_volleyball", "ball_generic".
     * Rideables & Furniture: "car", "truck", "ambulance", "train", "airplane", "helicopter", "bicycle", "motorcycle", "boat", "rocket", "desk", "table", "chair", "sofa", "throne", "laptop", "monitor", "piano".
   - ONLY use "archetype": "custom_structured" for genuinely novel/unlisted objects, custom viewpoints, branded/character-specific variants, or accessories with unique silhouettes (e.g., BMW truck vs Benz truck, Batman mask vs Joker mask, open laptop viewed from the back, hand-attached IV serum drip bag, telescope, ornate lamp, shield, jetpack, wizard hat, top hat, chef hat, turban) — breaking them into 2..6 concrete sub-parts in partsBlueprint with realistic sizes:
     * BRAND LOGOS & EMBLEMS: Specify the exact brand emblem shape & colors in "frontViewNotes", "structuralSummary", and "pixelLayoutPlan" (e.g. BMW = circular blue/white 4-quadrant roundel with twin kidney grille; Mercedes-Benz = circular chrome 3-pointed star; Audi = 4 interlocking silver rings; Ferrari = yellow shield with black horse). NEVER substitute another brand's logo!
     * CUSTOM VIEWPOINTS / ORIENTATION: If the user asks for a REAR / BACK view (e.g. "open laptop from the back", "لپ‌تاپ باز از پشت"), plan the BACK of the lid/chassis (closed back lid shell, centered logo, hinge bar, cooling vents, rubber feet — NOT the front screen or keyboard!).
     * DISTINCT CHARACTER MASKS: Batman cowl/mask = tall pointed bat ears, dark sculpted brow, sharp angular white eye slits; Joker mask = stark white painted face, arched sinister brows, wide curved red grin lips, green hair tufts — NEVER a generic rectangular mask with color swap!
     * HAND-ATTACHED SERUM / IV DRIP ("سرم" + "دست"/"وصل"): Set socket="right_hand_grip" (or "left_hand_grip"), physicsMode="attached", anchorMode="socket", gorillaStance="standing_holding" with transparent IV fluid bag on top, liquid level line, drip chamber, and curved IV tube descending straight into the hand/wrist pivot!
     * Handheld props ("right_hand_grip" / "left_hand_grip"): compact "widthTexels" 14..28, "heightTexels" 16..30 (except long props 18..24 x 34..48), ALL parts "layer": "with_socket".
     * Eyewear / Masks ("eyes_bridge"): "widthTexels" 30..40, "heightTexels" 12..26 (taller for full face/cowl masks), "layer": "with_socket".
     * EYEWEAR STYLE PRECISION: ALWAYS capture the exact requested eyewear style & lens opacity in "variant", "palette.glass", "frontViewNotes", "structuralSummary", and "pixelLayoutPlan" — NEVER treat reading/optical glasses ("عینک مطالعه", "عینک طبی") like dark sunglasses! Use pale clear glass ("#E0F2FE") + thin rims for reading/optical glasses vs dark opaque glass ("#0F172A") for sunglasses vs exact shape (round/square/aviator/cat-eye/heart/VR)!
     * Headwear ("head_top"): "widthTexels" 26..36, "heightTexels" 14..22, "layer": "with_socket".
     * Waist ("waist"): "widthTexels" 36..44, "heightTexels" 12..18, "layer": "with_socket".
     * Ground objects ("ground_front"): heroic scale ("widthTexels" 40..108, "heightTexels" 24..72, negative centerY above floor y=0).
     * Category="outfit" (Articulated Rigged Clothing): Use archetype="custom_structured", anchorMode="socket", socket="chest_center", physicsMode="attached", gorillaStance="worn_on_body", and emit per-bone garment pieces inside partsBlueprint using these exact "partId"s whenever the outfit covers them: "torso" (36x35), "left_arm" (15x29), "right_arm" (15x29), "left_forearm" (15x16), "right_forearm" (15x16), "left_leg" (18x17), "right_leg" (18x17), "left_shin" (18x15), "right_shin" (18x15), "footwear" (21x10), plus optional "skirt" (48x34) for dresses/skirts/coats and optional "headwear" (34x18) when headwear is part of the outfit! Put all pattern/lapel/button/trim details into each part's "pixelLayoutPlan".
     * Category="environment" (Layered Pixel Background): Use archetype="custom_structured", anchorMode="ground", socket="ground_front", physicsMode="ground", gorillaStance="standing_beside", and design 3..6 wide layered pixel-art background bands in partsBlueprint spanning x=-200..+200, y=-240..+80 ("sky_backdrop" widthTexels 112 heightTexels 90 layer "behind_character", "distant_horizon" widthTexels 112 heightTexels 56 layer "behind_character", "midground_structures" widthTexels 96..112 heightTexels 56..88 layer "behind_character", "ground_floor" widthTexels 112 heightTexels 36 layer "behind_character", plus optional "foreground_framing" edge props on layer "in_front_of_character").
   - Always choose accurate "shapeProfile" (${ASSET_PART_SHAPE_PROFILES.join('|')}), "colorRole", "frontSymmetry", and "detailFeatures" (e.g. ["rim", "handle", "screen", "stripes", "buttons", "glow_core", "emblem", "spokes"]) so synthesis builds a crisp cel-shaded pixel silhouette!

RETURN STRICT JSON matching AssetSpatialManifest:
{
  "itemName": string,
  "archetype": ${JSON.stringify(ASSET_MANIFEST_ARCHETYPES)},
  "variant": string (optional),
  "perspective": "front_facing_symmetric" | "front_angled_3q" | "upright_socket",
  "anchorMode": "ground" | "socket" | "seat",
  "socket": ${JSON.stringify(ATTACHMENT_SOCKETS)},
  "physicsMode": "attached" | "head_balance" | "ground" | "floating" | "juggle",
  "gorillaStance": "seated_inside" | "straddling" | "seated_at_desk" | "standing_holding" | "worn_on_head" | "worn_on_neck" | "worn_on_waist" | "worn_on_body" | "mounted_on_back" | "standing_beside",
  "seatOffset": { "x": number, "y": number } (optional),
  "palette": { "primary": "#hex", "secondary": "#hex", "accent": "#hex", "metal": "#hex", "glass": "#hex", "dark": "#hex", "glow": "#hex" },
  "frontViewNotes": "concise description of the exact front-facing (از روبرو) silhouette, left-right symmetry, and how each part layers relative to Gurilai",
  "structuralSummary": string,
  "partsBlueprint": [
    {
      "partId": string,
      "role": string,
      "parentPartId": string (optional),
      "layer": "behind_character" | "between_legs" | "with_socket" | "in_front_of_character",
      "centerX": number,
      "centerY": number,
      "widthTexels": number,
      "heightTexels": number,
      "shapeProfile": ${JSON.stringify(ASSET_PART_SHAPE_PROFILES)},
      "colorRole": "primary" | "secondary" | "accent" | "metal" | "glass" | "dark" | "glow",
      "frontSymmetry": boolean,
      "detailFeatures": ["rim" | "screen" | "handle" | "stripes" | "buttons" | "spokes" | "glow_core" | "emblem"],
      "pixelLayoutPlan": string,
      "motionType": "static" | "spin" | "oscillate" | "pedal_orbit" | "flap" | "follow_character_bone" (optional),
      "ikChains": ["left_arm"|"right_arm"|"left_leg"|"right_leg"] (optional)
    }
  ]
}`;

function inferShapeProfileFromBlueprint(
  itemName: string,
  bp: AssetSpatialManifest['partsBlueprint'][number]
): AssetPartShapeProfile {
  if (bp.shapeProfile) return bp.shapeProfile;
  const text = `${itemName} ${bp.partId} ${bp.role} ${bp.pixelLayoutPlan}`.toLowerCase();
  if (/\b(sphere|orb|globe|ball|apple|orange|pearl|planet|earth|کره|گوی|توپ|سیب)\b/.test(text)) return 'sphere';
  if (/\b(dome|mushroom|cap|helmet|cloche|lampshade|bell|umbrella|canopy|گنبد|چتر|کلاه)\b/.test(text)) return 'dome';
  if (/\b(cone|spire|horn|pyramid|beak|funnel|ice.?cream|party.?hat|مخروط|قیف|هرم)\b/.test(text)) return 'cone';
  if (/\b(ring|halo|donut|tyre|tire|wreath|crown_band|loop|حلقه)\b/.test(text)) return 'ring';
  if (/\b(arch|bridge|handlebar|rainbow|horseshoe|طاق|کمان)\b/.test(text)) return 'arch';
  if (/\b(frame|mirror|window|screen|monitor|tv|portrait|painting|قاب|آینه|پنجره|مانیتور)\b/.test(text)) return 'frame';
  if (/\b(vase|bottle|flask|tower|rocket|trophy_cup|گلدان|بطری|برج)\b/.test(text)) return 'tapered_up';
  if (/\b(bucket|basket|bowl|pot|planter|cup|glass|chalice|کاسه|سطل|سبد|جام|لیوان)\b/.test(text)) return 'tapered_down';
  if (/\b(disc|disk|plate|coin|record|saucer|pizza|tray|بشقاب|سینی|سکه)\b/.test(text)) return 'disc';
  if (/\b(cylinder|pillar|column|drum|barrel|tank|can|mug|استوانه|ستون|طبل)\b/.test(text)) return 'cylinder';
  if (/\b(left.?wing|wing.?left)\b|بال\s*چپ/.test(text)) return 'wing_left';
  if (/\b(right.?wing|wing.?right)\b|بال\s*راست/.test(text)) return 'wing_right';
  if (/\b(handle|shaft|rod|stem|stick|blade|tube|needle|wire|pole|grip|sword|wand|دسته|میله|شاخه|لوله|چوب)\b/.test(text)) return 'rod';
  return 'box';
}

/**
 * Structured front-facing pixel synthesis derived directly from an AssetSpatialManifest's
 * shapeProfile, colorRole, detailFeatures, and partsBlueprint.
 */
export function buildManifestDrivenCustomFallback(
  manifest: AssetSpatialManifest,
  socket = 'ground_front'
): ArticulatedAssetSpec {
  const { primary, secondary, accent, metal, glass, dark, glow } = manifest.palette;
  const isSocket =
    manifest.anchorMode === 'socket' ||
    (socket !== 'ground_front' && socket !== 'scene_foreground' && socket !== 'scene_seat');

  const rootBp = manifest.partsBlueprint[0] || { centerX: 0, centerY: 0 };
  const rootCenterX = rootBp.centerX || 0;
  const rootCenterY = rootBp.centerY || 0;

  const parts: ArticulatedAssetPart[] = manifest.partsBlueprint.slice(0, 8).map((bp, idx) => {
    const w = Math.max(12, Math.min(96, Math.round(bp.widthTexels || 32)));
    const h = Math.max(12, Math.min(96, Math.round(bp.heightTexels || 24)));
    const paletteMap: Record<string, string> = { primary, secondary, accent, metal, glass, dark, glow };
    const fill =
      (bp.colorRole && paletteMap[bp.colorRole]) ||
      (idx === 0 ? primary : idx === 1 ? secondary : idx === 2 ? accent : metal);
    const fillHi = tintHex(fill, 0.30);
    const fillSh = tintHex(fill, -0.30);
    const inset = 2;
    const iw = Math.max(6, w - inset * 2);
    const ih = Math.max(6, h - inset * 2);
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);

    const profile = inferShapeProfileFromBlueprint(manifest.itemName, bp);
    const feats = new Set((bp.detailFeatures ?? []).map((f) => f.toLowerCase()));
    const shapes: AssetPixelShapeOp[] = [];
    const effSock = manifest.socket ?? socket;

    if (idx === 0 && profile === 'box' && effSock === 'eyes_bridge') {
      // Socket-aware eyewear frame fallback for novel masks/goggles
      shapes.push(
        { op: 'rect', x: inset, y: inset + 1, w: iw, h: 2, color: fillHi },
        { op: 'rect', x: inset + 1, y: inset + 2, w: Math.max(4, Math.floor(iw * 0.4)), h: Math.max(4, ih - 4), color: glass },
        { op: 'rect', x: w - inset - Math.max(4, Math.floor(iw * 0.4)) - 1, y: inset + 2, w: Math.max(4, Math.floor(iw * 0.4)), h: Math.max(4, ih - 4), color: glass },
        { op: 'rect', x: inset + 1, y: inset + 2, w: Math.max(4, Math.floor(iw * 0.4)), h: Math.max(4, ih - 4), hollow: true, thickness: 1, color: fill },
        { op: 'rect', x: w - inset - Math.max(4, Math.floor(iw * 0.4)) - 1, y: inset + 2, w: Math.max(4, Math.floor(iw * 0.4)), h: Math.max(4, ih - 4), hollow: true, thickness: 1, color: fill },
        { op: 'rect', x: cx - 2, y: cy - 1, w: 4, h: 2, color: accent },
        { op: 'line', x1: inset + 3, y1: inset + 3, x2: inset + 6, y2: inset + 6, width: 1, color: '#FFFFFF' },
        { op: 'line', x1: cx + 3, y1: inset + 3, x2: cx + 6, y2: inset + 6, width: 1, color: '#FFFFFF' }
      );
    } else if (idx === 0 && profile === 'box' && effSock === 'head_top') {
      // Socket-aware headband/arch ornament fallback for novel headwear
      shapes.push(
        { op: 'poly', points: [[inset, h - inset], [inset + 3, inset + 3], [cx, inset], [w - inset - 3, inset + 3], [w - inset, h - inset], [w - inset - 4, h - inset], [cx, inset + 5], [inset + 4, h - inset]], color: fill },
        { op: 'rect', x: cx - Math.floor(iw * 0.28), y: inset, w: Math.max(4, Math.floor(iw * 0.56)), h: 2, color: fillHi },
        { op: 'rect', x: cx - 3, y: inset + 1, w: 6, h: 4, color: accent },
        { op: 'rect', x: cx - 1, y: inset + 2, w: 2, h: 2, color: glow }
      );
    } else if (idx === 0 && profile === 'box' && (effSock === 'waist' || effSock === 'left_wrist' || effSock === 'right_wrist')) {
      // Socket-aware strap + sculpted centerpiece fallback for novel belts/bracelets
      shapes.push(
        { op: 'rect', x: inset, y: Math.max(inset, cy - 3), w: iw, h: Math.min(ih, 7), color: fill },
        { op: 'rect', x: inset, y: Math.max(inset, cy - 3), w: iw, h: 1, color: fillHi },
        { op: 'rect', x: inset, y: Math.min(h - inset - 1, cy + 3), w: iw, h: 1, color: fillSh },
        { op: 'rect', x: cx - 4, y: Math.max(inset, cy - 4), w: 8, h: Math.min(ih, 9), color: accent },
        { op: 'rect', x: cx - 2, y: Math.max(inset, cy - 2), w: 4, h: Math.min(ih, 5), color: metal },
        { op: 'rect', x: cx - 1, y: Math.max(inset, cy - 2), w: 2, h: 1, color: '#FFFFFF' }
      );
    } else if (idx === 0 && profile === 'box' && effSock === 'neck') {
      // Socket-aware collar + pendant fallback for novel neckwear
      shapes.push(
        { op: 'line', x1: inset + 1, y1: inset, x2: cx, y2: cy + 1, width: 2, color: fill },
        { op: 'line', x1: w - inset - 1, y1: inset, x2: cx, y2: cy + 1, width: 2, color: fill },
        { op: 'ellipse', cx, cy: Math.min(h - inset - 3, cy + 3), rx: Math.max(3, Math.floor(iw * 0.2)), ry: Math.max(3, Math.floor(ih * 0.24)), color: accent },
        { op: 'rect', x: cx - 1, y: Math.min(h - inset - 4, cy + 2), w: 2, h: 2, color: glow }
      );
    } else if (profile === 'sphere') {
      const rx = Math.max(3, Math.floor(iw / 2));
      const ry = Math.max(3, Math.floor(ih / 2));
      for (let dy = -ry; dy <= ry; dy++) {
        const factor = Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry)));
        const spanX = Math.round(rx * factor);
        if (spanX > 0) {
          const rowY = cy + dy;
          const startX = cx - spanX;
          const rowW = spanX * 2 + 1;
          shapes.push({ op: 'rect', x: startX, y: rowY, w: rowW, h: 1, color: fill });
          if (dy < -Math.floor(ry * 0.25)) {
            shapes.push({ op: 'rect', x: startX + 1, y: rowY, w: Math.max(1, Math.floor(rowW * 0.65)), h: 1, color: fillHi });
          } else if (dy > Math.floor(ry * 0.3)) {
            shapes.push({ op: 'rect', x: startX + Math.floor(rowW * 0.25), y: rowY, w: Math.max(1, Math.floor(rowW * 0.65)), h: 1, color: fillSh });
          }
        }
      }
      shapes.push({
        op: 'rect',
        x: Math.max(3, cx - Math.floor(rx * 0.45)),
        y: Math.max(3, cy - Math.floor(ry * 0.45)),
        w: Math.max(2, Math.floor(rx * 0.32)),
        h: Math.max(2, Math.floor(ry * 0.28)),
        color: '#FFFFFF',
      });
    } else if (profile === 'dome') {
      const rx = Math.max(4, Math.floor(iw / 2));
      const bottomY = h - inset - 1;
      const topY = inset;
      const spanH = Math.max(4, bottomY - topY);
      for (let row = 0; row <= spanH; row++) {
        const t = row / spanH; // 0 = top, 1 = bottom rim
        const spanX = Math.max(2, Math.round(rx * Math.sqrt(Math.max(0, 1 - Math.pow(1 - t, 2)))));
        const y = topY + row;
        shapes.push({
          op: 'rect',
          x: cx - spanX,
          y,
          w: spanX * 2 + 1,
          h: 1,
          color: row < 2 ? fillHi : row >= spanH - 1 ? fillSh : fill,
        });
      }
      shapes.push({ op: 'rect', x: cx - rx + 1, y: bottomY - 1, w: rx * 2 - 1, h: 2, color: accent });
      shapes.push({ op: 'rect', x: cx - Math.floor(rx * 0.4), y: topY + 2, w: Math.max(2, Math.floor(rx * 0.35)), h: 2, color: '#FFFFFF' });
    } else if (profile === 'cone') {
      const topY = inset;
      const bottomY = h - inset - 1;
      const spanH = Math.max(4, bottomY - topY);
      const halfBase = Math.max(3, Math.floor(iw / 2));
      for (let row = 0; row <= spanH; row++) {
        const t = row / spanH;
        const halfW = Math.max(1, Math.round(1 + (halfBase - 1) * t));
        shapes.push({
          op: 'rect',
          x: cx - halfW,
          y: topY + row,
          w: halfW * 2,
          h: 1,
          color: row % 4 === 2 ? fillSh : fill,
        });
        shapes.push({ op: 'rect', x: cx - halfW, y: topY + row, w: Math.max(1, Math.floor(halfW * 0.45)), h: 1, color: fillHi });
      }
      shapes.push({ op: 'rect', x: cx - halfBase, y: bottomY - 1, w: halfBase * 2, h: 2, color: fillSh });
    } else if (profile === 'tapered_up' || profile === 'tapered_down') {
      const topY = inset;
      const bottomY = h - inset - 1;
      const spanH = Math.max(4, bottomY - topY);
      const halfWide = Math.max(4, Math.floor(iw / 2));
      const halfNarrow = Math.max(2, Math.floor(halfWide * 0.52));
      for (let row = 0; row <= spanH; row++) {
        const t = row / spanH;
        const halfW = Math.round(
          profile === 'tapered_up'
            ? halfNarrow + (halfWide - halfNarrow) * t
            : halfWide - (halfWide - halfNarrow) * t
        );
        shapes.push({ op: 'rect', x: cx - halfW, y: topY + row, w: halfW * 2, h: 1, color: fill });
        shapes.push({ op: 'rect', x: cx - halfW + 1, y: topY + row, w: Math.max(1, Math.floor(halfW * 0.38)), h: 1, color: fillHi });
        shapes.push({ op: 'rect', x: cx + Math.floor(halfW * 0.45), y: topY + row, w: Math.max(1, Math.floor(halfW * 0.45)), h: 1, color: fillSh });
      }
      // Lip / base trim
      const lipHalf = profile === 'tapered_up' ? halfNarrow : halfWide;
      shapes.push({ op: 'rect', x: cx - lipHalf - 1, y: topY, w: (lipHalf + 1) * 2, h: 2, color: fillHi });
      const baseHalf = profile === 'tapered_up' ? halfWide : halfNarrow;
      shapes.push({ op: 'rect', x: cx - baseHalf, y: bottomY - 1, w: baseHalf * 2, h: 2, color: fillSh });
    } else if (profile === 'cylinder' || profile === 'disc') {
      const rx = Math.max(4, Math.floor(iw / 2));
      const rimRy = Math.max(2, Math.min(4, Math.floor(ih * (profile === 'disc' ? 0.38 : 0.18))));
      const topCy = inset + rimRy;
      const botCy = h - inset - rimRy - 1;
      shapes.push({ op: 'rect', x: cx - rx, y: topCy, w: rx * 2, h: Math.max(2, botCy - topCy), color: fill });
      shapes.push({ op: 'rect', x: cx - rx + 2, y: topCy, w: Math.max(2, Math.floor(rx * 0.4)), h: Math.max(2, botCy - topCy), color: fillHi });
      shapes.push({ op: 'rect', x: cx + Math.floor(rx * 0.45), y: topCy, w: Math.max(2, Math.floor(rx * 0.5)), h: Math.max(2, botCy - topCy), color: fillSh });
      shapes.push({ op: 'ellipse', cx, cy: botCy, rx, ry: rimRy, color: fillSh });
      shapes.push({ op: 'ellipse', cx, cy: topCy, rx, ry: rimRy, color: fillHi });
      shapes.push({ op: 'ellipse', cx, cy: topCy, rx: Math.max(2, rx - 2), ry: Math.max(1, rimRy - 1), color: accent });
    } else if (profile === 'ring') {
      const rx = Math.max(4, Math.floor(iw / 2));
      const ry = Math.max(4, Math.floor(ih / 2));
      shapes.push({ op: 'ellipse', cx, cy, rx, ry, color: fill });
      shapes.push({ op: 'ellipse', cx, cy, rx: Math.max(2, rx - 3), ry: Math.max(2, ry - 3), color: '#0D0C12' });
      shapes.push({ op: 'rect', x: cx - Math.floor(rx * 0.5), y: cy - ry, w: rx, h: 2, color: fillHi });
      shapes.push({ op: 'rect', x: cx - Math.floor(rx * 0.4), y: cy + ry - 2, w: Math.floor(rx * 0.8), h: 2, color: fillSh });
    } else if (profile === 'arch') {
      const rx = Math.max(5, Math.floor(iw / 2));
      shapes.push({ op: 'poly', points: [[inset, h - inset], [inset + 3, inset + 3], [cx, inset], [w - inset - 3, inset + 3], [w - inset, h - inset], [w - inset - 4, h - inset], [cx, inset + 5], [inset + 4, h - inset]], color: fill });
      shapes.push({ op: 'rect', x: cx - Math.floor(rx * 0.5), y: inset, w: rx, h: 2, color: fillHi });
      shapes.push({ op: 'rect', x: inset, y: h - inset - 2, w: 5, h: 2, color: metal });
      shapes.push({ op: 'rect', x: w - inset - 5, y: h - inset - 2, w: 5, h: 2, color: metal });
    } else if (profile === 'frame') {
      shapes.push({ op: 'rect', x: inset, y: inset, w: iw, h: ih, color: fill });
      shapes.push({ op: 'rect', x: inset, y: inset, w: iw, h: 2, color: fillHi });
      shapes.push({ op: 'rect', x: inset, y: h - inset - 2, w: iw, h: 2, color: fillSh });
      shapes.push({ op: 'rect', x: inset + 3, y: inset + 3, w: Math.max(4, iw - 6), h: Math.max(4, ih - 6), color: glass });
      shapes.push({ op: 'line', x1: inset + 5, y1: inset + 5, x2: inset + Math.max(7, Math.floor(iw * 0.45)), y2: inset + Math.max(7, Math.floor(ih * 0.45)), width: 2, color: '#FFFFFF' });
    } else if (profile === 'wing_left' || profile === 'wing_right') {
      const isLeft = profile === 'wing_left';
      const pts: [number, number][] = isLeft
        ? [[w - inset, cy - 2], [inset + 3, inset + 2], [inset, Math.floor(h * 0.6)], [inset + 6, h - inset - 2], [w - inset, cy + 5]]
        : [[inset, cy - 2], [w - inset - 3, inset + 2], [w - inset, Math.floor(h * 0.6)], [w - inset - 6, h - inset - 2], [inset, cy + 5]];
      shapes.push({ op: 'poly', points: pts, color: fill });
      shapes.push({ op: 'line', x1: inset + 3, y1: inset + 3, x2: w - inset - 3, y2: cy, width: 2, color: fillHi });
      shapes.push({ op: 'line', x1: inset + 5, y1: cy + 3, x2: w - inset - 5, y2: cy + 3, width: 1, color: fillSh });
      shapes.push({ op: 'rect', x: cx - 2, y: inset + 2, w: 4, h: 2, color: accent });
    } else if (profile === 'rod') {
      shapes.push({ op: 'rect', x: inset, y: inset, w: iw, h: ih, color: fill });
      if (iw >= ih) {
        shapes.push({ op: 'rect', x: inset, y: inset, w: iw, h: 1, color: fillHi });
        shapes.push({ op: 'rect', x: inset, y: h - inset - 1, w: iw, h: 1, color: fillSh });
      } else {
        shapes.push({ op: 'rect', x: inset, y: inset, w: 1, h: ih, color: fillHi });
        shapes.push({ op: 'rect', x: w - inset - 1, y: inset, w: 1, h: ih, color: fillSh });
      }
      shapes.push({ op: 'rect', x: inset, y: inset, w: Math.min(3, iw), h: Math.min(3, ih), color: metal });
      shapes.push({ op: 'rect', x: w - inset - Math.min(3, iw), y: h - inset - Math.min(3, ih), w: Math.min(3, iw), h: Math.min(3, ih), color: dark });
    } else {
      // Sculpted beveled box with front-facing framing & structural detail
      shapes.push({ op: 'rect', x: inset + 1, y: inset, w: iw - 2, h: ih, color: fill });
      shapes.push({ op: 'rect', x: inset, y: inset + 1, w: iw, h: ih - 2, color: fill });
      shapes.push({ op: 'rect', x: inset + 1, y: inset, w: iw - 2, h: 1, color: fillHi });
      shapes.push({ op: 'rect', x: inset, y: inset + 1, w: 1, h: Math.max(1, Math.floor(ih * 0.6)), color: fillHi });
      shapes.push({ op: 'rect', x: inset + 1, y: h - inset - 1, w: iw - 2, h: 1, color: fillSh });
      shapes.push({ op: 'rect', x: w - inset - 1, y: inset + 1, w: 1, h: ih - 2, color: fillSh });

      const pw = Math.max(4, Math.floor(iw * 0.6));
      const ph = Math.max(3, Math.floor(ih * 0.5));
      const px = Math.floor((w - pw) / 2);
      const py = Math.floor((h - ph) / 2);
      shapes.push({ op: 'rect', x: inset + 2, y: inset + 1, w: Math.min(3, Math.max(1, Math.floor(iw * 0.25))), h: 1, color: '#FFFFFF' });
      shapes.push({ op: 'rect', x: px, y: py, w: pw, h: ph, color: feats.has('screen') ? glass : idx === 0 ? dark : metal });
      shapes.push({
        op: 'rect',
        x: px + Math.floor(pw * 0.25),
        y: py + Math.floor(ph * 0.25),
        w: Math.max(2, Math.floor(pw * 0.5)),
        h: Math.max(1, Math.floor(ph * 0.4)),
        color: feats.has('glow_core') || idx === 0 ? glow : accent,
      });
    }

    // Optional AI detail feature overlays
    if (feats.has('stripes') && iw >= 8) {
      shapes.push({ op: 'rect', x: inset + 2, y: cy - 1, w: Math.max(4, iw - 4), h: 2, color: accent });
    }
    if (feats.has('buttons') && iw >= 8) {
      shapes.push({ op: 'rect', x: cx - 3, y: h - inset - 4, w: 2, h: 2, color: accent });
      shapes.push({ op: 'rect', x: cx + 1, y: h - inset - 4, w: 2, h: 2, color: glow });
    }
    if (feats.has('glow_core')) {
      shapes.push({ op: 'ellipse', cx, cy, rx: 3, ry: 3, color: glow });
      shapes.push({ op: 'rect', x: cx - 1, y: cy - 1, w: 2, h: 2, color: '#FFFFFF' });
    }
    if (feats.has('emblem')) {
      shapes.push({ op: 'rect', x: cx - 2, y: cy - 2, w: 4, h: 4, color: accent });
      shapes.push({ op: 'rect', x: cx - 1, y: cy - 1, w: 2, h: 2, color: '#FFFFFF' });
    }
    if (feats.has('spokes')) {
      shapes.push({ op: 'line', x1: cx, y1: inset + 2, x2: cx, y2: h - inset - 2, width: 1, color: metal });
      shapes.push({ op: 'line', x1: inset + 2, y1: cy, x2: w - inset - 2, y2: cy, width: 1, color: metal });
    }

    const relX = isSocket ? (idx === 0 ? 0 : bp.centerX - rootCenterX) : bp.centerX;
    const relY = isSocket ? (idx === 0 ? 0 : bp.centerY - rootCenterY) : bp.centerY;

    return boxPart(
      bp.partId || `part_${idx}`,
      isSocket ? 'with_socket' : bp.layer,
      w,
      h,
      relX,
      relY,
      shapes,
      {
        ...(bp.parentPartId ? { parentPartId: bp.parentPartId } : {}),
        ...(bp.motionType && bp.motionType !== 'static'
          ? { motion: { type: bp.motionType, speed: 4, amplitude: 0.15, phase: 0 } }
          : {}),
      }
    );
  });

  return {
    version: 1,
    name: manifest.itemName,
    description: manifest.structuralSummary,
    anchorMode: isSocket ? 'socket' : manifest.anchorMode,
    defaultScale: 1,
    ...(manifest.seatOffset ? { seatOffset: manifest.seatOffset } : {}),
    parts,
  };
}

// ============================================================================
// Hybrid Multi-Layer Live AI Customization Overlay Patch
// Keeps crisp compiled multi-layer structure (wheels, cab, depth, IK grips)
// while applying unique live AI details (decals, flames, stripes, stickers,
// badges, cargo, roof racks, spoilers, sirens, runes, compact sprites).
// ============================================================================

export interface AssetCustomizationPatch {
  overlays?: Array<{ partId: string; shapes: AssetPixelShapeOp[] }>;
  extraParts?: ArticulatedAssetPart[];
}

const VALID_PART_LAYERS = new Set<ArticulatedAssetPart['layer']>([
  'behind_character',
  'between_legs',
  'with_socket',
  'in_front_of_character',
]);

function normalizePatchHex(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
  }
  return null;
}

function clampPatchNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampOverlayShape(raw: unknown, partWidth: number, partHeight: number): AssetPixelShapeOp | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  const op = s.op;
  const minX = 1;
  const minY = 1;
  const maxX = Math.max(minX, partWidth - 2);
  const maxY = Math.max(minY, partHeight - 2);
  const maxSpanW = Math.max(1, maxX - minX + 1);
  const maxSpanH = Math.max(1, maxY - minY + 1);

  if (op === 'rect') {
    const color = normalizePatchHex(s.color);
    if (!color) return null;
    const x = Math.round(clampPatchNum(s.x, minX, maxX, minX));
    const y = Math.round(clampPatchNum(s.y, minY, maxY, minY));
    const w = Math.round(clampPatchNum(s.w, 1, Math.max(1, maxX - x + 1), 2));
    const h = Math.round(clampPatchNum(s.h, 1, Math.max(1, maxY - y + 1), 2));
    const out: AssetPixelShapeOp = { op: 'rect', x, y, w, h, color };
    if (s.hollow === true) {
      out.hollow = true;
      out.thickness = Math.round(clampPatchNum(s.thickness, 1, 2, 1));
    }
    return out;
  }

  if (op === 'ellipse') {
    const color = normalizePatchHex(s.color);
    if (!color) return null;
    const cx = Math.round(clampPatchNum(s.cx, minX, maxX, Math.floor(partWidth / 2)));
    const cy = Math.round(clampPatchNum(s.cy, minY, maxY, Math.floor(partHeight / 2)));
    const maxRx = Math.max(1, Math.min(cx - minX, maxX - cx));
    const maxRy = Math.max(1, Math.min(cy - minY, maxY - cy));
    const rx = Math.round(clampPatchNum(s.rx, 1, maxRx, 1));
    const ry = Math.round(clampPatchNum(s.ry, 1, maxRy, 1));
    const out: AssetPixelShapeOp = { op: 'ellipse', cx, cy, rx, ry, color };
    if (s.hollow === true) {
      out.hollow = true;
      out.thickness = Math.round(clampPatchNum(s.thickness, 1, 2, 1));
    }
    return out;
  }

  if (op === 'line') {
    const color = normalizePatchHex(s.color);
    if (!color) return null;
    const x1 = Math.round(clampPatchNum(s.x1, minX, maxX, minX));
    const y1 = Math.round(clampPatchNum(s.y1, minY, maxY, minY));
    const x2 = Math.round(clampPatchNum(s.x2, minX, maxX, maxX));
    const y2 = Math.round(clampPatchNum(s.y2, minY, maxY, maxY));
    const width = Math.round(clampPatchNum(s.width, 1, 3, 1));
    return { op: 'line', x1, y1, x2, y2, width, color };
  }

  if (op === 'poly') {
    const color = normalizePatchHex(s.color);
    if (!color || !Array.isArray(s.points) || s.points.length < 3) return null;
    const points: Array<[number, number]> = [];
    for (const pt of s.points.slice(0, 12)) {
      if (Array.isArray(pt) && pt.length >= 2) {
        points.push([
          Math.round(clampPatchNum(pt[0], minX, maxX, minX)),
          Math.round(clampPatchNum(pt[1], minY, maxY, minY)),
        ]);
      }
    }
    if (points.length < 3) return null;
    return { op: 'poly', points, color };
  }

  if (op === 'pixels') {
    if (!Array.isArray(s.rows) || !s.palette || typeof s.palette !== 'object') return null;
    const x = Math.round(clampPatchNum(s.x, minX, maxX, minX));
    const y = Math.round(clampPatchNum(s.y, minY, maxY, minY));
    const availW = Math.min(maxSpanW, maxX - x + 1, 24);
    const availH = Math.min(maxSpanH, maxY - y + 1, 24);
    if (availW < 2 || availH < 2) return null;

    const cleanPalette: Record<string, string> = {};
    for (const [k, v] of Object.entries(s.palette as Record<string, unknown>)) {
      if (k.length === 1 && k !== '.' && k !== ' ') {
        const hex = normalizePatchHex(v);
        if (hex) cleanPalette[k] = hex;
      }
    }
    if (Object.keys(cleanPalette).length === 0) return null;

    const rows = s.rows
      .slice(0, availH)
      .filter((r): r is string => typeof r === 'string')
      .map((r) => r.slice(0, availW));
    if (rows.length < 2) return null;

    let opaqueCount = 0;
    for (const row of rows) {
      for (const ch of row) {
        if (ch !== '.' && ch !== ' ' && cleanPalette[ch]) opaqueCount++;
      }
    }
    if (opaqueCount < 2) return null;

    return { op: 'pixels', x, y, rows, palette: cleanPalette };
  }

  return null;
}

const EXPLICIT_CUSTOMIZATION_MOD_RE =
  /\b(flame|flames|fire\s*decal|stripe|stripes|racing\s*stripe|sticker|stickers|decal|decals|neon|underglow|siren|roof\s*rack|spoiler|horn|horns|antenna|crate|cargo|rune|runes|crack|cracks|cracked|exhaust|basket|flag|banner|tattoo|ribbon|patch|graffiti|scratched|rusty|burning|glowing\s*trim)\b|شعله|نوار\s*(?:مسابقه|رنگی|نئون|طلایی)|خط\s*(?:مسابقه|رنگی)|برچسب|استیکر|نئون|آژیر|باربند|باله|شاخ|آنتن|جعبه\s*بار|بار\s*روی|طلسم|ترک|شکسته|اگزوز|سبد|پرچم|بنر|روبان|خالکوبی|خط\s*و\s*خش|زنگ\s*زده|شخصی‌سازی/i;

export function hasExplicitCustomizationRequest(text: string): boolean {
  return EXPLICIT_CUSTOMIZATION_MOD_RE.test(text);
}

function estimateOverlayShapeArea(shape: AssetPixelShapeOp): number {
  if (shape.op === 'rect') return Math.max(0, shape.w ?? 0) * Math.max(0, shape.h ?? 0);
  if (shape.op === 'ellipse') return Math.PI * Math.max(0, shape.rx ?? 0) * Math.max(0, shape.ry ?? 0);
  if (shape.op === 'poly' && Array.isArray(shape.points) && shape.points.length >= 3) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [px, py] of shape.points) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    return Math.max(0, maxX - minX) * Math.max(0, maxY - minY);
  }
  return 0;
}

export function applyAssetCustomizationPatch(
  baseSpec: ArticulatedAssetSpec,
  patch: AssetCustomizationPatch | null | undefined
): { spec: ArticulatedAssetSpec; overlayCount: number; extraPartCount: number } {
  if (!patch || typeof patch !== 'object') {
    return { spec: baseSpec, overlayCount: 0, extraPartCount: 0 };
  }

  const parts: ArticulatedAssetPart[] = baseSpec.parts.map((p) => ({
    ...p,
    shapes: [...p.shapes],
    ...(p.ikGrips ? { ikGrips: p.ikGrips.map((g) => ({ ...g })) } : {}),
    ...(p.motion ? { motion: { ...p.motion } } : {}),
  }));

  const partMap = new Map<string, ArticulatedAssetPart>();
  for (const p of parts) partMap.set(p.id, p);

  let overlayCount = 0;
  if (Array.isArray(patch.overlays)) {
    for (const ov of patch.overlays) {
      if (!ov || typeof ov !== 'object' || typeof ov.partId !== 'string' || !Array.isArray(ov.shapes)) {
        continue;
      }
      const target = partMap.get(ov.partId);
      if (!target) continue;
      const partArea = Math.max(1, (target.width - 2) * (target.height - 2));
      const maxOverlayArea = partArea * 0.24;
      for (const rawShape of ov.shapes.slice(0, 8)) {
        if (target.shapes.length >= 64) break;
        const clamped = clampOverlayShape(rawShape, target.width, target.height);
        if (!clamped) continue;
        // Reject giant solid rects/ellipses/polys that cover the entire base part (e.g. black boxes over glasses/cab!)
        if (clamped.op !== 'line' && clamped.op !== 'pixels' && !clamped.hollow) {
          if (estimateOverlayShapeArea(clamped) > maxOverlayArea) continue;
        }
        target.shapes.push(clamped);
        overlayCount++;
      }
    }
  }

  // Never inject floating extraParts onto compact socket-anchored accessories/handheld props
  let extraPartCount = 0;
  if (baseSpec.anchorMode !== 'socket' && Array.isArray(patch.extraParts)) {
    for (const rawPart of patch.extraParts) {
      if (extraPartCount >= 2) break;
      if (!rawPart || typeof rawPart !== 'object') continue;
      const p = rawPart as unknown as Record<string, unknown>;
      const rawId = typeof p.id === 'string' && p.id.trim() ? p.id.trim().replace(/[^a-z0-9_]/gi, '_').toLowerCase() : '';
      if (!rawId) continue;
      const layer =
        typeof p.layer === 'string' && VALID_PART_LAYERS.has(p.layer as ArticulatedAssetPart['layer'])
          ? (p.layer as ArticulatedAssetPart['layer'])
          : 'in_front_of_character';
      if (layer === 'with_socket') continue;
      const width = Math.round(clampPatchNum(p.width, 6, 72, 0));
      const height = Math.round(clampPatchNum(p.height, 6, 48, 0));
      if (width < 6 || height < 6 || !Array.isArray(p.shapes)) continue;

      const shapes: AssetPixelShapeOp[] = [];
      for (const rawShape of p.shapes.slice(0, 12)) {
        const clamped = clampOverlayShape(rawShape, width, height);
        if (clamped) shapes.push(clamped);
      }
      if (shapes.length < 2) continue;

      // Reject plain single-solid-box extraParts with almost no detail
      const boxArea = Math.max(1, (width - 2) * (height - 2));
      if (
        shapes.length <= 2 &&
        shapes.some((s) => (s.op === 'rect' || s.op === 'poly') && estimateOverlayShapeArea(s) > boxArea * 0.78)
      ) {
        continue;
      }

      const uniqueId = partMap.has(rawId) ? `custom_${rawId}_${extraPartCount}` : rawId;
      const parentPartId =
        typeof p.parentPartId === 'string' && partMap.has(p.parentPartId) ? p.parentPartId : undefined;
      const newPart: ArticulatedAssetPart = {
        id: uniqueId,
        ...(parentPartId ? { parentPartId } : {}),
        layer,
        width,
        height,
        pivotX: clampPatchNum(p.pivotX, 0, 1, 0.5),
        pivotY: clampPatchNum(p.pivotY, 0, 1, 0.5),
        x: Math.round(clampPatchNum(p.x, -220, 220, 0)),
        y: Math.round(clampPatchNum(p.y, -220, 220, 0)),
        rotation: clampPatchNum(p.rotation, -3.2, 3.2, 0),
        outline: typeof p.outline === 'boolean' ? p.outline : true,
        celHighlight: typeof p.celHighlight === 'boolean' ? p.celHighlight : true,
        shapes,
      };
      parts.push(newPart);
      partMap.set(uniqueId, newPart);
      extraPartCount++;
    }
  }

  return {
    spec: { ...baseSpec, parts },
    overlayCount,
    extraPartCount,
  };
}

// ============================================================================
// Explicit Bone / Socket Rigging Parser (Persian & English)
// Guarantees "فلان چیز به فلان جا ریگ بشه / وصل بشه" attaches to the exact bone.
// ============================================================================

export function inferExplicitRigTargetFromText(text: string): {
  socket: AttachmentSocketId;
  boneId: BoneId;
  physicsMode: 'attached' | 'head_balance';
} | null {
  const t = text.toLowerCase();
  const hasAttachCue =
    /\b(attach(?:ed)?|rig(?:ged)?|bind|mount(?:ed)?|stick|stuck|connect(?:ed)?|on\s+(?:his|her|the)\s+(?:left|right|head|hand|wrist|arm|elbow|forearm|shoulder|foot|ankle|leg|knee|thigh|waist|neck|chest|back|mouth|finger)|in\s+(?:his|her|the)\s+(?:left|right)\s+hand)\b|وصل|ریگ|بچسب|متصل|رو(?:ی)?\s*(?:دست|مچ|بازو|آرنج|شانه|شونه|پا|زانو|ران|کمر|گردن|سینه|سر|کله|انگشت|دهن|دهان|چشم|پشت)|به\s*(?:دست|مچ|بازو|آرنج|شانه|شونه|پا|زانو|ران|کمر|گردن|سینه|سر|کله|انگشت|دهن|دهان|چشم|پشت)|توی?\s*(?:دست|دهن|دهان)/i.test(
      t
    );
  if (!hasAttachCue) return null;

  const isLeft = /\bleft\b|چپ/i.test(t);
  const isRight = /\bright\b|راست/i.test(t);
  const side: 'left' | 'right' = isLeft && !isRight ? 'left' : 'right';

  // Exact fingers first
  if (/\b(thumb|index|middle|ring\s*finger|pinky)\b|انگشت\s*(?:شست|اشاره|وسط|حلقه|کوچک)/i.test(t)) {
    let finger: 'thumb' | 'index' | 'middle' | 'ring' | 'pinky' = 'ring';
    if (/\bthumb\b|شست/i.test(t)) finger = 'thumb';
    else if (/\bindex\b|اشاره/i.test(t)) finger = 'index';
    else if (/\bmiddle\b|وسط/i.test(t)) finger = 'middle';
    else if (/\bpinky\b|کوچک/i.test(t)) finger = 'pinky';
    return {
      socket: side === 'left' ? 'left_hand_grip' : 'right_hand_grip',
      boneId: `${side}_${finger}` as BoneId,
      physicsMode: 'attached',
    };
  }

  // Foot / ankle / knee / thigh
  if (/\bankle\b|مچ\s*پا/i.test(t)) {
    return {
      socket: side === 'left' ? 'left_wrist' : 'right_wrist',
      boneId: side === 'left' ? 'left_ankle' : 'right_ankle',
      physicsMode: 'attached',
    };
  }
  if (/\bfoot\b|روی?\s*پا|به\s*پا|کف\s*پا|پای\s*(?:چپ|راست)/i.test(t)) {
    return {
      socket: side === 'left' ? 'left_wrist' : 'right_wrist',
      boneId: side === 'left' ? 'left_foot' : 'right_foot',
      physicsMode: 'attached',
    };
  }
  if (/\b(knee|shin)\b|زانو|ساق/i.test(t)) {
    return {
      socket: side === 'left' ? 'left_wrist' : 'right_wrist',
      boneId: side === 'left' ? 'left_lower_leg' : 'right_lower_leg',
      physicsMode: 'attached',
    };
  }
  if (/\bthigh\b|ران/i.test(t)) {
    return {
      socket: 'waist',
      boneId: side === 'left' ? 'left_thigh' : 'right_thigh',
      physicsMode: 'attached',
    };
  }

  // Wrist / elbow / forearm / shoulder / hand
  if (/\bwrist\b|مچ/i.test(t)) {
    return {
      socket: side === 'left' ? 'left_wrist' : 'right_wrist',
      boneId: side === 'left' ? 'left_wrist' : 'right_wrist',
      physicsMode: 'attached',
    };
  }
  if (/\b(elbow|forearm)\b|آرنج|ساعد/i.test(t)) {
    return {
      socket: side === 'left' ? 'left_wrist' : 'right_wrist',
      boneId: side === 'left' ? 'left_forearm' : 'right_forearm',
      physicsMode: 'attached',
    };
  }
  if (/\bshoulder\b|شانه|شونه/i.test(t)) {
    return {
      socket: 'chest_center',
      boneId: side === 'left' ? 'left_shoulder' : 'right_shoulder',
      physicsMode: 'attached',
    };
  }
  if (/\bhand\b|دست/i.test(t)) {
    return {
      socket: side === 'left' ? 'left_hand_grip' : 'right_hand_grip',
      boneId: side === 'left' ? 'left_hand' : 'right_hand',
      physicsMode: 'attached',
    };
  }

  // Head / eyes / mouth / neck / chest / waist / back
  if (/\b(mouth|lips)\b|دهن|دهان|لب/i.test(t)) {
    return { socket: 'mouth_target', boneId: 'head', physicsMode: 'attached' };
  }
  if (/\b(eyes?|nose)\b|چشم|بینی/i.test(t)) {
    return { socket: 'eyes_bridge', boneId: 'head', physicsMode: 'attached' };
  }
  if (/\bhead\b|کله|سرش|بالای\s*سر|روی?\s*سر|به\s*سر/i.test(t)) {
    return { socket: 'head_top', boneId: 'head', physicsMode: 'head_balance' };
  }
  if (/\bneck\b|گردن/i.test(t)) {
    return { socket: 'neck', boneId: 'neck', physicsMode: 'attached' };
  }
  if (/\bchest\b|سینه/i.test(t)) {
    return { socket: 'chest_center', boneId: 'chest', physicsMode: 'attached' };
  }
  if (/\b(waist|hip|belt)\b|کمر/i.test(t)) {
    return { socket: 'waist', boneId: 'pelvis', physicsMode: 'attached' };
  }
  if (/\bback\b|پشتش|روی?\s*پشت|به\s*پشت/i.test(t)) {
    return { socket: 'back_wings', boneId: 'chest', physicsMode: 'attached' };
  }

  return null;
}

// ============================================================================
// Live Procedural VFX Library & AI Manifest Sanitizer
// ============================================================================

const BUILTIN_VFX_SPRITES: Record<
  | 'banana'
  | 'apple'
  | 'snowflake'
  | 'cherry'
  | 'diamond'
  | 'orange'
  | 'strawberry'
  | 'watermelon'
  | 'autumn_leaf'
  | 'gold_star'
  | 'coin'
  | 'petal'
  | 'heart'
  | 'bubble',
  { rows: string[]; palette: Record<string, string> }
> = {
  banana: {
    rows: [
      '......kk..',
      '.....kyk..',
      '....kyhy..',
      '...kyhhy..',
      '..kyhyyb..',
      '.kyhyyb...',
      '.kyyyb....',
      'kbyyb.....',
      '.bb.......',
    ],
    palette: {
      y: '#FACC15',
      h: '#FEF08A',
      b: '#CA8A04',
      k: '#422006',
    },
  },
  apple: {
    rows: [
      '....b.gg.',
      '....bg...',
      '..rrrgrr.',
      '.rwhrrrrd',
      '.rwrrrrrd',
      '.rrrrrrrd',
      '.drrrrrrd',
      '..drrrrd.',
      '...dddd..',
    ],
    palette: {
      r: '#EF4444',
      d: '#B91C1C',
      h: '#FCA5A5',
      w: '#FEF2F2',
      g: '#22C55E',
      b: '#78350F',
    },
  },
  snowflake: {
    rows: [
      '...w...',
      'c..w..c',
      '.w.w.w.',
      'wwwwwww',
      '.w.w.w.',
      'c..w..c',
      '...w...',
    ],
    palette: {
      w: '#F8FAFC',
      c: '#BAE6FD',
    },
  },
  cherry: {
    rows: [
      '....gg...',
      '...g..g..',
      '..g...g..',
      '.rr...rr.',
      'rwhr.rwhr',
      'rrrr.rrrr',
      '.dr...dr.',
    ],
    palette: {
      r: '#DC2626',
      d: '#991B1B',
      h: '#FCA5A5',
      w: '#FFFFFF',
      g: '#16A34A',
    },
  },
  diamond: {
    rows: [
      '..cccc..',
      '.cwwwwc.',
      'cwhhhhwc',
      '.cbbbb..',
      '..cbb...',
      '...b....',
    ],
    palette: {
      c: '#38BDF8',
      h: '#7DD3FC',
      w: '#E0F2FE',
      b: '#0284C7',
    },
  },
  orange: {
    rows: [
      '....g...',
      '..ooooo.',
      '.owhoood',
      '.ooooood',
      '.ooooood',
      '.doooood',
      '..dddd..',
    ],
    palette: {
      o: '#F97316',
      h: '#FDBA74',
      w: '#FFF7ED',
      d: '#C2410C',
      g: '#16A34A',
    },
  },
  strawberry: {
    rows: [
      '.gg.gg..',
      '.ggrgg..',
      'rryrryr.',
      'rwrrrrd.',
      '.ryrrrd.',
      '.rrryrd.',
      '..rryd..',
      '...dd...',
    ],
    palette: {
      r: '#F43F5E',
      d: '#BE123C',
      y: '#FDE047',
      w: '#FFE4E6',
      g: '#22C55E',
    },
  },
  watermelon: {
    rows: [
      '....k....',
      '...rrr...',
      '..rkrkr..',
      '.rrrrrrr.',
      '.wwwww..',
      'ggggggggg',
    ],
    palette: {
      r: '#F43F5E',
      k: '#1E293B',
      w: '#ECFDF5',
      g: '#16A34A',
    },
  },
  autumn_leaf: {
    rows: [
      '....r....',
      '...rhr...',
      '..roohr..',
      '.rrooor..',
      'rooyyoor.',
      '.rryorr..',
      '..roor...',
      '...bb....',
      '....b....',
    ],
    palette: {
      r: '#DC2626',
      o: '#F97316',
      y: '#FACC15',
      h: '#FDBA74',
      b: '#78350F',
    },
  },
  gold_star: {
    rows: [
      '....y....',
      '....y....',
      '...yhy...',
      'yyyhwhyyy',
      '.yhhwhhy.',
      '..yhhhy..',
      '.yy.y.yy.',
      '.b.....b.',
    ],
    palette: {
      y: '#F59E0B',
      h: '#FDE047',
      w: '#FEFCE8',
      b: '#B45309',
    },
  },
  coin: {
    rows: [
      '..yyyy..',
      '.yhhhhy.',
      'yhwwyyby',
      'yhwyyyby',
      'yhyybyby',
      'yyyybbby',
      '.ybbbby.',
      '..bbbb..',
    ],
    palette: {
      y: '#F59E0B',
      h: '#FDE047',
      w: '#FEFCE8',
      b: '#92400E',
    },
  },
  petal: {
    rows: [
      '..pp..',
      '.phhp.',
      'phwwhp',
      'pphhpp',
      '.dppd.',
      '..dd..',
    ],
    palette: {
      p: '#F472B6',
      h: '#FBCFE8',
      w: '#FDF2F8',
      d: '#DB2777',
    },
  },
  heart: {
    rows: [
      '.rr...rr.',
      'rwhr.rhrr',
      'rwrrrrrrr',
      'rrrrrrrrd',
      '.rrrrrrd.',
      '..rrrrd..',
      '...rrd...',
      '....d....',
    ],
    palette: {
      r: '#F43F5E',
      h: '#FDA4AF',
      w: '#FFF1F2',
      d: '#BE123C',
    },
  },
  bubble: {
    rows: [
      '..cccc..',
      '.cwccbc.',
      'cw....bc',
      'c......c',
      'c......c',
      'cb....bc',
      '.cbbbbc.',
      '..cccc..',
    ],
    palette: {
      c: '#67E8F9',
      w: '#ECFEFF',
      b: '#0284C7',
    },
  },
};

function isLowQualityVFXSprite(rows: string[], palette: Record<string, string>): boolean {
  const usedColors = new Set<string>();
  let filled = 0;
  let total = 0;
  for (const row of rows) {
    total += row.length;
    for (const ch of row) {
      if (ch !== '.' && ch !== ' ' && palette[ch]) {
        filled++;
        usedColors.add(palette[ch].toUpperCase());
      }
    }
  }
  if (filled < 8) return true;
  // Reject flat single-color blobs/circles like "..yy.. / .yyyy. / yyyyyy"
  if (usedColors.size < 2) return true;
  // Reject solid filled rectangles/ovals with only 2 colors and very high density
  if (usedColors.size === 2 && total > 0 && filled / total > 0.62) return true;
  return false;
}

const VALID_VFX_CATEGORIES = new Set<VFXManifest['category']>(['combat', 'movement', 'environment', 'reaction']);
const VALID_VFX_LAYERS = new Set<VFXManifest['layer']>([
  'behind_character',
  'with_socket',
  'in_front_of_character',
  'scene_foreground',
]);
const VALID_VFX_SPAWN_MODES = new Set<NonNullable<VFXManifest['spawnMode']>>([
  'burst',
  'sky_rain',
  'rise_up',
  'swirl',
  'stream',
  'flash',
]);

export function sanitizeVFXManifestFromAI(
  raw: Record<string, unknown>,
  fallback: VFXManifest
): VFXManifest {
  const phys = (raw.physics && typeof raw.physics === 'object' ? raw.physics : {}) as Record<string, unknown>;

  let category = fallback.category;
  if (typeof raw.category === 'string') {
    if (raw.category === 'magic') category = 'reaction';
    else if (VALID_VFX_CATEGORIES.has(raw.category as VFXManifest['category'])) {
      category = raw.category as VFXManifest['category'];
    }
  }

  let kind = fallback.kind;
  if (typeof raw.kind === 'string' && raw.kind.trim()) {
    const k = raw.kind.trim().toLowerCase();
    if (
      [
        'muzzle_flash', 'bullet_trail', 'impact_spark', 'explosion', 'smoke', 'flame', 'energy_blast',
        'magic_burst', 'shockwave', 'debris', 'dust_cloud', 'speed_line', 'jump_impact', 'teleport',
        'dash_trail', 'water_splash', 'footstep', 'rain', 'snow', 'wind', 'floating_particles', 'glow',
        'lightning', 'water_ripple', 'heart', 'anger', 'sweat_drop', 'surprise', 'star', 'confusion',
        'music_notes', 'sound_wave', 'confetti', 'leaves', 'petals', 'coins', 'bubbles', 'custom_sprite',
      ].includes(k)
    ) {
      kind = k as VFXKind;
    }
  }

  let layer = fallback.layer;
  if (typeof raw.layer === 'string' && VALID_VFX_LAYERS.has(raw.layer as VFXManifest['layer'])) {
    layer = raw.layer as VFXManifest['layer'];
  }

  let anchorSocket = fallback.anchorSocket;
  if (typeof raw.anchorSocket === 'string' && raw.anchorSocket.trim()) {
    const s = raw.anchorSocket.trim();
    if (
      [
        'mouth_target', 'right_hand_grip', 'left_hand_grip', 'head_top', 'chest_center',
        'eyes_bridge', 'back_wings', 'neck', 'waist', 'left_wrist', 'right_wrist',
        'ground_front', 'scene_foreground',
      ].includes(s)
    ) {
      anchorSocket = s as AttachmentSocketId;
    }
  }

  let spawnMode = fallback.spawnMode;
  if (typeof raw.spawnMode === 'string' && VALID_VFX_SPAWN_MODES.has(raw.spawnMode as NonNullable<VFXManifest['spawnMode']>)) {
    spawnMode = raw.spawnMode as NonNullable<VFXManifest['spawnMode']>;
  }

  const continuous =
    typeof raw.continuous === 'boolean'
      ? raw.continuous
      : fallback.continuous ?? (spawnMode === 'sky_rain' || spawnMode === 'rise_up' || spawnMode === 'swirl');

  let pixelFrames = fallback.pixelFrames;
  let pixelPalette = fallback.pixelPalette;

  // Always prefer live multi-color AI pixel sprites over built-in fallbacks;
  // only fall back when AI omitted pixelFrames or produced a broken 1-color blob.
  if (
    Array.isArray(raw.pixelFrames) &&
    raw.pixelFrames.length > 0 &&
    raw.pixelPalette &&
    typeof raw.pixelPalette === 'object'
  ) {
    const cleanPal: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw.pixelPalette as Record<string, unknown>)) {
      if (k.length === 1 && k !== '.' && k !== ' ') {
        const hex = normalizePatchHex(v);
        if (hex) cleanPal[k] = hex;
      }
    }
    const cleanFrames: Array<{ rows: string[]; durationRatio: number }> = [];
    for (const f of raw.pixelFrames.slice(0, 4)) {
      if (!f || typeof f !== 'object') continue;
      const fo = f as Record<string, unknown>;
      if (!Array.isArray(fo.rows)) continue;
      const rows = fo.rows
        .slice(0, 16)
        .filter((r): r is string => typeof r === 'string' && r.length >= 4 && r.length <= 16);
      if (rows.length < 4) continue;
      if (isLowQualityVFXSprite(rows, cleanPal)) continue;
      cleanFrames.push({
        rows,
        durationRatio: typeof fo.durationRatio === 'number' && fo.durationRatio > 0 ? fo.durationRatio : 1,
      });
    }
    if (cleanFrames.length > 0 && Object.keys(cleanPal).length >= 2) {
      pixelFrames = cleanFrames;
      pixelPalette = cleanPal;
    }
  }

  return {
    ...fallback,
    id: `vfx_live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : fallback.name,
    category,
    kind,
    layer,
    anchorSocket,
    spawnMode,
    continuous,
    durationMs: typeof raw.durationMs === 'number' ? Math.max(300, Math.min(8000, Math.round(raw.durationMs))) : fallback.durationMs,
    intensity: typeof raw.intensity === 'number' ? Math.max(0.4, Math.min(2.5, raw.intensity)) : fallback.intensity,
    scale: typeof raw.scale === 'number' ? Math.max(0.5, Math.min(2.8, raw.scale)) : fallback.scale,
    particleCount: typeof raw.particleCount === 'number' ? Math.max(4, Math.min(64, Math.round(raw.particleCount))) : fallback.particleCount,
    primaryColor: normalizePatchHex(raw.primaryColor) ?? fallback.primaryColor,
    secondaryColor: normalizePatchHex(raw.secondaryColor) ?? fallback.secondaryColor,
    glowColor: normalizePatchHex(raw.glowColor) ?? fallback.glowColor,
    physics: {
      gravity: typeof phys.gravity === 'number' ? Math.max(-0.5, Math.min(1.0, phys.gravity)) : fallback.physics.gravity,
      speed: typeof phys.speed === 'number' ? Math.max(0.5, Math.min(14, phys.speed)) : fallback.physics.speed,
      spread: typeof phys.spread === 'number' ? Math.max(0.1, Math.min(6.28, phys.spread)) : fallback.physics.spread,
      bounce: typeof phys.bounce === 'boolean' ? phys.bounce : fallback.physics.bounce,
      friction: typeof phys.friction === 'number' ? Math.max(0.8, Math.min(1, phys.friction)) : fallback.physics.friction,
      ...(typeof phys.flutter === 'number'
        ? { flutter: Math.max(0, Math.min(120, phys.flutter)) }
        : fallback.physics.flutter !== undefined
          ? { flutter: fallback.physics.flutter }
          : {}),
    },
    ...(pixelFrames && pixelPalette ? { pixelFrames, pixelPalette } : {}),
    description: typeof raw.description === 'string' && raw.description.trim() ? raw.description.trim().slice(0, 220) : fallback.description,
    approvalStatus: 'approved',
  };
}

export function sanitizeVFXManifestListFromAI(
  parsed: unknown,
  prompt: string
): VFXManifest[] {
  if (!parsed || typeof parsed !== 'object') return [];
  const obj = parsed as Record<string, unknown>;
  const rawList = Array.isArray(obj.effects)
    ? obj.effects
    : Array.isArray(obj.manifests)
      ? obj.manifests
      : [obj];

  const clauses = splitVFXPromptClauses(prompt);
  const results: VFXManifest[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < rawList.length && i < 6; i++) {
    const item = rawList[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const clauseHint =
      typeof rec.name === 'string' && rec.name.trim()
        ? `${rec.name} ${clauses[i] ?? prompt}`
        : clauses[i] ?? prompt;
    const fallback = inferVFXManifestFromText(clauseHint);
    const sanitized = sanitizeVFXManifestFromAI(rec, fallback);
    const dedupe = `${sanitized.kind}:${sanitized.name.toLowerCase()}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    results.push(sanitized);
  }
  return results;
}

export function inferVFXManifestFromText(prompt: string): VFXManifest {
  const t = prompt.toLowerCase();
  const wantsSkyFall =
    /\b(fall|falling|rain|raining|drop|dropping|shower|sky)\b|بارش|ریختن|آسمون|آسمان|بباره|بیفته|بارون|باران/.test(t);

  let name = 'Golden Sparkle Effect';
  let kind: VFXKind = 'star';
  let category: VFXManifest['category'] = 'reaction';
  let layer: VFXManifest['layer'] = 'in_front_of_character';
  let anchorSocket: AttachmentSocketId = 'chest_center';
  let spawnMode: NonNullable<VFXManifest['spawnMode']> = 'swirl';
  let continuous = true;
  let primaryColor = '#F59E0B';
  let secondaryColor: string | undefined = '#FDE047';
  let glowColor: string | undefined = '#FEF08A';
  let particleCount = 24;
  let durationMs = 3600;
  let gravity = 0.08;
  let speed = 3;
  let spread = 1.6;
  let bounce = false;
  let flutter: number | undefined = 18;
  let scale = 1.25;
  let pixelFrames: VFXManifest['pixelFrames'] | undefined;
  let pixelPalette: VFXManifest['pixelPalette'] | undefined;
  let description = 'Real-time procedural pixel effect';

  if (/\b(banana|bananas)\b|موز/.test(t)) {
    name = 'Raining Bananas';
    kind = 'custom_sprite';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#FACC15';
    secondaryColor = '#CA8A04';
    glowColor = '#FEF08A';
    particleCount = 28;
    durationMs = 5200;
    speed = 5.5;
    gravity = 0.28;
    spread = 2.0;
    bounce = true;
    flutter = 24;
    scale = 1.85;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.banana.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.banana.palette;
    description = 'Curved golden pixel bananas raining down from the sky with floor bounce';
  } else if (/\b(leaf|leaves|autumn|fall\s*leaves|maple)\b|برگ|پاییز|برگهای|برگ‌های/.test(t)) {
    name = 'Autumn Leaves Rain';
    kind = 'leaves';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#F97316';
    secondaryColor = '#DC2626';
    glowColor = '#FACC15';
    particleCount = 34;
    durationMs = 6000;
    speed = 2.6;
    gravity = 0.08;
    spread = 2.2;
    bounce = false;
    flutter = 52;
    scale = 1.75;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.autumn_leaf.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.autumn_leaf.palette;
    description = 'Fluttering red, orange, and gold autumn leaves drifting down from above';
  } else if (/\b(lightning|thunder|bolt|electric|zap)\b|رعدوبرق|رعد|صاعقه|برق|الکتریسیته/.test(t)) {
    name = 'Lightning Strike';
    kind = 'lightning';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'flash';
    continuous = false;
    primaryColor = '#E0F2FE';
    secondaryColor = '#38BDF8';
    glowColor = '#FFFFFF';
    particleCount = 14;
    durationMs = 2400;
    speed = 7;
    gravity = 0;
    spread = 1.2;
    bounce = false;
    flutter = 0;
    scale = 1.6;
    description = 'Jagged electric lightning bolts flashing down across the stage';
  } else if (/\b(coin|coins|money|gold\s*rain)\b|سکه|پول/.test(t)) {
    name = 'Golden Coins Shower';
    kind = 'coins';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#F59E0B';
    secondaryColor = '#FDE047';
    glowColor = '#FEFCE8';
    particleCount = 30;
    durationMs = 4800;
    speed = 5.2;
    gravity = 0.34;
    spread = 1.8;
    bounce = true;
    flutter = 14;
    scale = 1.65;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.coin.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.coin.palette;
    description = 'Gleaming gold coins raining from the sky and bouncing on the floor';
  } else if (/\b(petal|petals|blossom|cherry|rose\s*rain)\b|گلبرگ|شکوفه|گل/.test(t)) {
    name = 'Blossom Petals Drift';
    kind = 'petals';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#F472B6';
    secondaryColor = '#FBCFE8';
    glowColor = '#FDF2F8';
    particleCount = 32;
    durationMs = 5800;
    speed = 2.2;
    gravity = 0.06;
    spread = 2.4;
    bounce = false;
    flutter = 54;
    scale = 1.6;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.petal.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.petal.palette;
    description = 'Soft pink blossom petals fluttering softly across the scene';
  } else if (/\b(bubble|bubbles|soap)\b|حباب|صابون/.test(t)) {
    name = 'Floating Bubbles';
    kind = 'bubbles';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'chest_center';
    spawnMode = 'rise_up';
    continuous = true;
    primaryColor = '#67E8F9';
    secondaryColor = '#A5F3FC';
    glowColor = '#ECFEFF';
    particleCount = 24;
    durationMs = 5000;
    speed = 2.0;
    gravity = -0.06;
    spread = 2.0;
    bounce = false;
    flutter = 32;
    scale = 1.75;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.bubble.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.bubble.palette;
    description = 'Iridescent cyan soap bubbles gently floating upward';
  } else if (/\b(star|stars|starlight)\b|ستاره/.test(t)) {
    name = wantsSkyFall ? 'Falling Stars Rain' : 'Golden Stars Aura';
    kind = 'star';
    category = wantsSkyFall ? 'environment' : 'reaction';
    layer = wantsSkyFall ? 'scene_foreground' : 'in_front_of_character';
    anchorSocket = wantsSkyFall ? 'scene_foreground' : 'chest_center';
    spawnMode = wantsSkyFall ? 'sky_rain' : 'swirl';
    continuous = true;
    primaryColor = '#F59E0B';
    secondaryColor = '#FDE047';
    glowColor = '#FEFCE8';
    particleCount = wantsSkyFall ? 32 : 20;
    durationMs = wantsSkyFall ? 5200 : 3400;
    speed = wantsSkyFall ? 4.2 : 2.6;
    gravity = wantsSkyFall ? 0.16 : 0;
    spread = 2.2;
    bounce = wantsSkyFall;
    flutter = wantsSkyFall ? 28 : 24;
    scale = 1.7;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.gold_star.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.gold_star.palette;
    description = wantsSkyFall
      ? 'Shimmering golden pixel stars raining down across the stage'
      : 'Swirling golden pixel stars orbiting around the character';
  } else if (/\b(confetti|celebrate|party)\b|کاغذ\s*رنگی|شادی|جشن|مهمونی|کنفتی/.test(t)) {
    name = 'Party Confetti Burst';
    kind = 'confetti';
    category = 'reaction';
    layer = 'scene_foreground';
    anchorSocket = 'head_top';
    spawnMode = 'burst';
    continuous = false;
    primaryColor = '#EC4899';
    secondaryColor = '#38BDF8';
    glowColor = '#FACC15';
    particleCount = 44;
    durationMs = 3200;
    speed = 6.2;
    gravity = 0.2;
    spread = 2.8;
    bounce = false;
    flutter = 42;
    scale = 1.4;
    description = 'Colorful tumbling party confetti burst with fluttering fall';
  } else if (/\b(gun|shoot|bullet|muzzle)\b|شلیک|تیر|گلوله|تیراندازی/.test(t)) {
    name = 'Muzzle Flash';
    kind = 'muzzle_flash';
    category = 'combat';
    anchorSocket = 'right_hand_grip';
    spawnMode = 'burst';
    continuous = false;
    primaryColor = '#F59E0B';
    secondaryColor = '#EF4444';
    glowColor = '#FEF08A';
    particleCount = 20;
    durationMs = 600;
    speed = 6;
    gravity = 0.05;
    bounce = true;
    flutter = 0;
    scale = 1;
    description = 'High-velocity muzzle flash and shell casing ejection';
  } else if (/\b(explosion|blast|bomb|detonate)\b|انفجار|بمب|منفجر/.test(t)) {
    name = 'Explosion Blast';
    kind = 'explosion';
    category = 'combat';
    anchorSocket = 'ground_front';
    spawnMode = 'burst';
    continuous = false;
    primaryColor = '#EF4444';
    secondaryColor = '#F97316';
    glowColor = '#FEF08A';
    particleCount = 36;
    durationMs = 1600;
    speed = 5;
    gravity = 0.12;
    bounce = true;
    flutter = 0;
    scale = 1.2;
    description = 'Expanding spherical pixel fireball blast with flying debris';
  } else if (/\b(flame|fire|burn)\b|آتش|شعله|سوختن/.test(t)) {
    name = 'Rising Flames';
    kind = 'flame';
    category = 'combat';
    spawnMode = 'rise_up';
    continuous = true;
    primaryColor = '#F97316';
    secondaryColor = '#EF4444';
    glowColor = '#FDE047';
    particleCount = 28;
    durationMs = 2600;
    speed = 3.0;
    gravity = -0.1;
    flutter = 14;
    scale = 1.15;
    description = 'Ascending pixel flame tongues with embers';
  } else if (/\b(smoke|dust|fog)\b|دود|غبار|گرد\s*و\s*خاک/.test(t)) {
    name = 'Smoke Cloud';
    kind = 'smoke';
    category = 'movement';
    anchorSocket = 'ground_front';
    spawnMode = 'rise_up';
    continuous = false;
    primaryColor = '#94A3B8';
    secondaryColor = '#64748B';
    glowColor = '#CBD5E1';
    particleCount = 24;
    durationMs = 2000;
    speed = 1.8;
    gravity = -0.05;
    flutter = 12;
    scale = 1.15;
    description = 'Puffy billow of smoke particles dissipating upward';
  } else if (/\b(magic|sparkle|glow|energy)\b|جادو|جرقه|درخشش|انرژی/.test(t)) {
    name = 'Arcane Magic Burst';
    kind = 'magic_burst';
    category = 'combat';
    anchorSocket = 'right_hand_grip';
    spawnMode = 'swirl';
    continuous = true;
    primaryColor = '#A855F7';
    secondaryColor = '#3B82F6';
    glowColor = '#E9D5FF';
    particleCount = 26;
    durationMs = 2800;
    speed = 3.5;
    gravity = 0.02;
    flutter = 24;
    scale = 1.2;
    description = 'Swirling arcane purple-blue energy burst with sparkling stars';
  } else if (/\b(music|notes?|whistle|tune|song)\b|سوت|موزیک|آهنگ|نت/.test(t)) {
    name = 'Floating Music Notes';
    kind = 'music_notes';
    category = 'reaction';
    anchorSocket = 'mouth_target';
    spawnMode = 'rise_up';
    continuous = true;
    primaryColor = '#38BDF8';
    secondaryColor = '#818CF8';
    glowColor = '#BAE6FD';
    particleCount = 14;
    durationMs = 3000;
    speed = 1.8;
    gravity = -0.06;
    flutter = 26;
    scale = 1.2;
    description = 'Floating musical notes and resonant acoustic wave rings';
  } else if (/\b(heart|hearts|love|kiss)\b|قلب|عشق|بوس/.test(t)) {
    name = 'Floating Hearts';
    kind = 'heart';
    category = 'reaction';
    anchorSocket = wantsSkyFall ? 'scene_foreground' : 'mouth_target';
    spawnMode = wantsSkyFall ? 'sky_rain' : 'rise_up';
    layer = wantsSkyFall ? 'scene_foreground' : 'in_front_of_character';
    continuous = true;
    primaryColor = '#F43F5E';
    secondaryColor = '#FDA4AF';
    glowColor = '#FFE4E6';
    particleCount = wantsSkyFall ? 26 : 16;
    durationMs = 3600;
    speed = wantsSkyFall ? 3.2 : 1.9;
    gravity = wantsSkyFall ? 0.1 : -0.06;
    flutter = 28;
    scale = 1.6;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.heart.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.heart.palette;
    description = 'Glossy pink-red pixel hearts drifting gracefully';
  } else if (/\b(sweat|nervous)\b|عرق|خجالت/.test(t)) {
    name = 'Sweat Drop';
    kind = 'sweat_drop';
    category = 'reaction';
    anchorSocket = 'head_top';
    spawnMode = 'burst';
    continuous = false;
    primaryColor = '#38BDF8';
    secondaryColor = '#7DD3FC';
    glowColor = '#E0F2FE';
    particleCount = 8;
    durationMs = 1500;
    speed = 1.4;
    gravity = 0.22;
    bounce = false;
    flutter = 0;
    scale = 1.2;
    description = 'Anime-style nervous pixel sweat droplets dripping from brow';
  } else if (/\b(rain|drizzle|storm|water|splash)\b|بارون|باران|آب|قطره|طوفان/.test(t)) {
    name = 'Heavy Rain';
    kind = 'rain';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#60A5FA';
    secondaryColor = '#93C5FD';
    glowColor = '#DBEAFE';
    particleCount = 52;
    durationMs = 5600;
    speed = 9.5;
    gravity = 0.45;
    bounce = true;
    flutter = 0;
    scale = 1.25;
    description = 'Fast slanted pixel raindrops with ground splashes';
  } else if (/\b(apple|apples)\b|سیب/.test(t)) {
    name = 'Falling Apples';
    kind = 'custom_sprite';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#EF4444';
    secondaryColor = '#22C55E';
    glowColor = '#FCA5A5';
    particleCount = 26;
    durationMs = 5600;
    speed = 4.6;
    gravity = 0.24;
    bounce = true;
    flutter = 14;
    scale = 1.9;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.apple.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.apple.palette;
    description = 'Crisp red pixel apples with green leaves raining down from the sky';
  } else if (/\b(cherry|cherries)\b|گیلاس|آلبالو/.test(t)) {
    name = 'Cherry Shower';
    kind = 'custom_sprite';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#DC2626';
    secondaryColor = '#16A34A';
    glowColor = '#FCA5A5';
    particleCount = 26;
    durationMs = 5400;
    speed = 4.4;
    gravity = 0.22;
    bounce = true;
    flutter = 18;
    scale = 1.85;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.cherry.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.cherry.palette;
    description = 'Glossy red pixel cherries raining down across the stage';
  } else if (/\b(diamond|diamonds|gem|gems)\b|الماس|جواهر/.test(t)) {
    name = 'Diamond Rain';
    kind = 'custom_sprite';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#38BDF8';
    secondaryColor = '#0284C7';
    glowColor = '#E0F2FE';
    particleCount = 26;
    durationMs = 5400;
    speed = 4.8;
    gravity = 0.24;
    bounce = true;
    flutter = 16;
    scale = 1.85;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.diamond.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.diamond.palette;
    description = 'Sparkling cyan pixel diamonds falling from the sky';
  } else if (/\b(strawberry|strawberries)\b|توت\s*فرنگی|توت‌فرنگی/.test(t)) {
    name = 'Strawberry Rain';
    kind = 'custom_sprite';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#F43F5E';
    secondaryColor = '#22C55E';
    glowColor = '#FDE047';
    particleCount = 26;
    durationMs = 5400;
    speed = 4.4;
    gravity = 0.22;
    bounce = true;
    flutter = 16;
    scale = 1.85;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.strawberry.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.strawberry.palette;
    description = 'Sweet pixel strawberries raining down across the stage';
  } else if (/\b(watermelon)\b|هندوانه|هندونه/.test(t)) {
    name = 'Watermelon Rain';
    kind = 'custom_sprite';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#F43F5E';
    secondaryColor = '#16A34A';
    glowColor = '#ECFDF5';
    particleCount = 24;
    durationMs = 5400;
    speed = 4.6;
    gravity = 0.24;
    bounce = true;
    flutter = 12;
    scale = 1.9;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.watermelon.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.watermelon.palette;
    description = 'Juicy pixel watermelon slices raining down from above';
  } else if (/\b(orange|oranges|tangerine)\b|پرتقال|نارنگی/.test(t)) {
    name = 'Orange Rain';
    kind = 'custom_sprite';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#F97316';
    secondaryColor = '#16A34A';
    glowColor = '#FDBA74';
    particleCount = 26;
    durationMs = 5400;
    speed = 4.5;
    gravity = 0.22;
    bounce = true;
    flutter = 12;
    scale = 1.85;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.orange.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.orange.palette;
    description = 'Bright orange pixel fruits falling from the sky';
  } else if (/\b(snow|snowing|ice|frost|blizzard)\b|برف|یخ|کولاک/.test(t)) {
    name = 'Snowfall';
    kind = 'snow';
    category = 'environment';
    layer = 'scene_foreground';
    anchorSocket = 'scene_foreground';
    spawnMode = 'sky_rain';
    continuous = true;
    primaryColor = '#F8FAFC';
    secondaryColor = '#BAE6FD';
    glowColor = '#FFFFFF';
    particleCount = 44;
    durationMs = 6000;
    speed = 1.8;
    gravity = 0.05;
    bounce = false;
    flutter = 40;
    scale = 1.45;
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.snowflake.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.snowflake.palette;
    description = 'Crisp pixel snowflakes gently drifting down across the scene';
  } else {
    pixelFrames = [{ rows: BUILTIN_VFX_SPRITES.gold_star.rows, durationRatio: 1 }];
    pixelPalette = BUILTIN_VFX_SPRITES.gold_star.palette;
  }

  return {
    id: `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    category,
    kind,
    layer,
    anchorSocket,
    spawnMode,
    continuous,
    durationMs,
    intensity: 1,
    scale,
    particleCount,
    primaryColor,
    secondaryColor,
    glowColor,
    physics: {
      gravity,
      speed,
      spread,
      bounce,
      friction: 0.98,
      ...(flutter !== undefined ? { flutter } : {}),
    },
    ...(pixelFrames && pixelPalette ? { pixelFrames, pixelPalette } : {}),
    description,
    approvalStatus: 'approved',
  };
}

export function splitVFXPromptClauses(prompt: string): string[] {
  const cleaned = prompt.trim();
  if (!cleaned) return [];
  const sharedSkyFall =
    /\b(fall|falling|rain|raining|drop|dropping|shower|from\s+the\s+sky|sky)\b|بارش|ریختن|آسمون|آسمان|بباره|بیاد|بیفته/.test(
      cleaned.toLowerCase()
    );
  const rawParts = cleaned
    .split(/(?:\s+(?:و|and|with|plus|همراه\s*با|با)\s+|[,،+])/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2);
  if (rawParts.length <= 1) return [cleaned];

  // Keep up to 4 distinct clauses, carrying over shared sky context (e.g. "برف و سیب از آسمون" -> ["برف از آسمون", "سیب از آسمون"])
  return rawParts.slice(0, 4).map((part) => {
    const hasOwnFall =
      /\b(fall|falling|rain|raining|drop|dropping|sky)\b|بارش|ریختن|آسمون|آسمان|بباره|بیاد/.test(
        part.toLowerCase()
      );
    if (sharedSkyFall && !hasOwnFall) {
      return `${part} از آسمون`;
    }
    return part;
  });
}

export function inferVFXManifestsFromText(prompt: string): VFXManifest[] {
  const clauses = splitVFXPromptClauses(prompt);
  if (clauses.length === 0) return [inferVFXManifestFromText(prompt)];
  const results: VFXManifest[] = [];
  const seenKeys = new Set<string>();
  for (const clause of clauses) {
    const m = inferVFXManifestFromText(clause);
    const dedupeKey = `${m.kind}:${m.name}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    results.push(m);
  }
  return results.length > 0 ? results : [inferVFXManifestFromText(prompt)];
}


