import type {
  AIInterpretationResult,
  AssetManifestArchetype,
  AssetPartShapeProfile,
  AssetSpatialManifest,
  MotionActionStep,
} from '@gurilai/shared-types';

const ACTION_LABELS: Record<string, string> = {
  idle: 'حالت ایستاده و آرام (Idle)',
  wave: 'دست تکان دادن / سلام کردن (Wave)',
  dance: 'رقصیدن (Dance)',
  jump: 'پرش به بالا (Jump)',
  rotate: 'چرخش بدن (Rotate)',
  sit: 'نشستن (Sit)',
  stand: 'ایستادن (Stand)',
  walk_in_place: 'راه رفتن درجا (Walk)',
  balance_head: 'نگه داشتن تعادل روی سر (Balance on Head)',
  eat: 'خوردن / گاز زدن (Eat)',
  pick_up: 'برداشتن از روی زمین (Pick Up)',
  wear: 'پوشیدن / به تن کردن (Wear)',
  remove_wearable: 'درآوردن اکسسوری (Remove)',
  hold: 'نگه داشتن شیء در دست (Hold)',
  clap: 'دست زدن / تشویق (Clap)',
  hand_gesture: 'ژست دست و انگشتان (Hand Gesture)',
  reach_ik: 'دراز کردن دست/پا به هدف (Reach IK)',
  kick: 'ضربه پا / شوت کردن (Kick)',
  shoot: 'هدف‌گیری و شلیک (Shoot)',
  throw: 'پرتاب کردن (Throw)',
  cheer: 'شادی و هورا کشیدن (Cheer)',
  think_pose: 'ژست فکر کردن (Think)',
  steer: 'هدایت / فرمان گرفتن (Steer)',
  nod: 'تکان دادن سر به نشانه تایید (Nod)',
  shake_head: 'تکان دادن سر به نشانه مخالفت (Shake Head)',
  fly: 'پرواز در هوا (Fly)',
  flap_wings: 'بال زدن (Flap Wings)',
  swim: 'شنا کردن (Swim)',
  juggle_ball: 'شعبده‌بازی / روپایی با توپ (Juggle)',
  type_laptop: 'تایپ کردن با لپ‌تاپ (Type)',
  raise_arms: 'بالا بردن دست‌ها (Raise Arms)',
  lower_arms: 'پایین آوردن دست‌ها (Lower Arms)',
  lift_leg: 'بالا آوردن پا (Lift Leg)',
  backflip: 'پشتک به عقب (Backflip)',
  frontflip: 'پشتک به جلو (Frontflip)',
  handstand: 'بالانس روی دست‌ها (Handstand)',
  cartwheel: 'چرخ و فلک (Cartwheel)',
  split: 'باز کردن کامل پاها / اسپلیت (Split)',
  whistle: 'سوت زدن (Whistle)',
  custom_pose: 'اجرای ژست یا حرکت سفارشی (Custom Pose)',
  set_expression: 'تغییر حالت چهره (Expression)',
  reset_pose: 'بازگشت به ژست اولیه (Reset Pose)',
};

const EFFECT_LABELS: Record<string, string> = {
  auto: 'افکت خودکار متناسب با حرکت',
  muzzle_flash: 'نور شلیک و پرتابه (Muzzle Flash)',
  throw_arc: 'مسیر پرتاب قوسی شیء (Throw Arc)',
  magic_burst: 'جرقه و موج جادویی (Magic Burst)',
  slash_arc: 'خط برش یا ضربه سریع (Slash Arc)',
  flame_thrust: 'شعله و رانش موتور (Flame Thrust)',
  splash: 'پاشش قطرات (Splash)',
  sparkle: 'درخشش و اکلیل (Sparkle)',
  music_notes: 'نت‌های موسیقی و موج صوتی سوت (Music Notes)',
};

const SOCKET_LABELS: Record<string, string> = {
  head_top: 'بالای سر',
  eyes_bridge: 'روی چشم‌ها',
  neck: 'دور گردن',
  waist: 'دور کمر',
  chest_center: 'وسط سینه',
  back_wings: 'پشت شانه / محل بال‌ها',
  left_hand_grip: 'در دست چپ',
  right_hand_grip: 'در دست راست',
  left_wrist: 'مچ دست چپ',
  right_wrist: 'مچ دست راست',
  ground_front: 'روی زمین جلوی گوریل',
  ground_left: 'روی زمین سمت چپ',
  ground_right: 'روی زمین سمت راست',
};

const PHYSICS_LABELS: Record<string, string> = {
  attached: 'متصل به دست یا بدن کاراکتر',
  head_balance: 'متعادل روی سر کاراکتر',
  ground: 'مستقر روی زمین صحنه',
  floating: 'شناور در فضا',
  juggle: 'در حال پرتاب و چرخش شعبده‌بازی',
};

const EXPRESSION_LABELS: Record<string, string> = {
  neutral: 'خنثی و عادی',
  happy: 'خوشحال',
  laughing: 'خنده‌رو / قهقهه',
  sad: 'ناراحت',
  crying: 'گریان (با اشک)',
  angry: 'عصبانی',
  surprised: 'متعجب',
  chewing: 'در حال جویدن',
  wink: 'چشمک',
};

const PERSPECTIVE_LABELS: Record<AssetSpatialManifest['perspective'], string> = {
  front_facing_symmetric: 'نمای روبروی مستقیم و متقارن (از روبرو)',
  front_angled_3q: 'نمای سه‌چهارم رو به جلو',
  upright_socket: 'نمای عمودی متناسب با محل نصب',
};

const STANCE_LABELS: Record<AssetSpatialManifest['gorillaStance'], string> = {
  seated_inside: 'گوریل داخل شیء/وسیله می‌نشیند',
  straddling: 'گوریل سوار بر شیء قرار می‌گیرد',
  seated_at_desk: 'گوریل پشت میز/صندلی می‌نشیند',
  standing_holding: 'گوریل ایستاده و شیء را در دست می‌گیرد',
  worn_on_head: 'روی سر گوریل قرار می‌گیرد',
  worn_on_neck: 'دور گردن گوریل بسته می‌شود',
  worn_on_waist: 'دور کمر گوریل بسته می‌شود',
  worn_on_body: 'روی بدن/سینه گوریل نصب می‌شود',
  mounted_on_back: 'پشت بدن گوریل نصب می‌شود',
  standing_beside: 'گوریل در کنار شیء می‌ایستد',
};

const SHAPE_PROFILE_LABELS: Record<AssetPartShapeProfile, string> = {
  sphere: 'کروی / گرد (Sphere)',
  dome: 'گنبدی / نیم‌کره (Dome)',
  cone: 'مخروطی رو به بالا (Cone)',
  cylinder: 'استوانه‌ای (Cylinder)',
  arch: 'قوسی / کمانی (Arch)',
  ring: 'حلقوی توخالی (Ring)',
  frame: 'قاب توخالی (Frame)',
  tapered_up: 'پهن در پایین، باریک در بالا (Tapered Up)',
  tapered_down: 'پهن در بالا، باریک در پایین (Tapered Down)',
  box: 'چهارضلعی / باکس پیکسلی (Box)',
  rod: 'میله / دسته باریک (Rod)',
  wing_left: 'فرم بال چپ (Left Wing)',
  wing_right: 'فرم بال راست (Right Wing)',
  disc: 'دیسک / بشقاب تخت (Disc)',
};

const LAYER_LABELS: Record<string, string> = {
  behind_character: 'پشت بدن گوریل',
  between_legs: 'بین پاهای گوریل',
  with_socket: 'هم‌سطح نقطه اتصال',
  in_front_of_character: 'جلوی بدن گوریل',
};

const MOTION_TYPE_LABELS: Record<string, string> = {
  static: 'ثابت',
  spin: 'چرخش پیوسته',
  oscillate: 'نوسان رفت‌وبرگشتی',
  pedal_orbit: 'چرخش پدالی',
  flap: 'حرکت بال زدن',
  follow_character_bone: 'تبعیت از استخوان گوریل',
};

const ARCHETYPE_LABELS: Partial<Record<AssetManifestArchetype, string>> = {
  ball_football: 'توپ فوتبال',
  ball_basketball: 'توپ بسکتبال',
  ball_volleyball: 'توپ والیبال',
  ball_generic: 'توپ ورزشی',
  gun: 'اسلحه / تفنگ',
  car: 'خودرو / ماشین',
  truck: 'کامیون',
  ambulance: 'آمبولانس',
  train: 'قطار',
  bicycle: 'دوچرخه',
  motorcycle: 'موتورسیکلت',
  airplane: 'هواپیما',
  helicopter: 'هلیکوپتر',
  boat: 'قایق / کشتی',
  rocket: 'موشک',
  laptop: 'لپ‌تاپ',
  monitor: 'مانیتور',
  desk: 'میز',
  chair: 'صندلی',
  sofa: 'مبل',
  throne: 'تخت پادشاهی',
  table: 'میز',
  piano: 'پیانو',
  guitar: 'گیتار',
  crown: 'تاج',
  cap: 'کلاه نقاب‌دار',
  cowboy_hat: 'کلاه کابوی',
  beanie: 'کلاه بافتنی',
  helmet: 'کلاه ایمنی',
  halo: 'هاله نور',
  wings_angel: 'بال فرشته',
  wings_dragon: 'بال اژدها',
  wings_bird: 'بال پرنده',
  wings_mechanical: 'بال مکانیکی',
  neck_scarf: 'دستمال گردن / شال گردن',
  bouquet: 'دسته گل',
  wine_glass: 'لیوان / جام',
  cup: 'فنجان',
  coffee: 'قهوه',
  bottle: 'بطری',
  sword: 'شمشیر',
  microphone: 'میکروفون',
  phone: 'موبایل',
  camera: 'دوربین',
  umbrella: 'چتر',
  book: 'کتاب',
  trophy: 'جام قهرمانی',
  sunglasses: 'عینک آفتابی',
  syringe: 'سرنگ',
  wrench: 'آچار',
  marker: 'ماژیک / قلم',
  chalkboard: 'تخته',
  car_emblem: 'نشان خودرو',
  fruit_apple: 'سیب',
  fruit_banana: 'موز',
  fruit_watermelon: 'هندوانه',
  fruit_orange: 'پرتقال',
  fruit_strawberry: 'توت‌فرنگی',
  fruit_grapes: 'انگور',
  fruit_pineapple: 'آناناس',
  food_burger: 'برگر',
  food_pizza: 'پیتزا',
  food_ice_cream: 'بستنی',
  dish_plate: 'بشقاب',
  dish_bowl: 'کاسه',
  dish_pan: 'ماهیتابه',
  dish_pot: 'قابلمه',
  dish_teapot: 'قوری',
  dish_cutlery: 'قاشق و چنگال',
  gadget_flashlight: 'چراغ‌قوه',
  gadget_controller: 'دسته بازی',
  gadget_dumbbell: 'دمبل',
  gadget_key: 'کلید',
  gadget_wand: 'چوب جادو',
  custom_structured: 'ساختار چندقطعه سفارشی (طراحی اختصاصی)',
};

export interface ReadableUnderstandingItem {
  label: string;
  detail: string;
  tone: 'neutral' | 'sky' | 'emerald' | 'amber' | 'indigo' | 'rose';
}

export interface ReadableExecutionStep {
  orderLabel: string;
  actionTitle: string;
  targetText?: string;
  effectText?: string;
  timingText: string;
  isParallel: boolean;
}

export interface ReadablePlanSummary {
  understoodSummary: string;
  understandingItems: ReadableUnderstandingItem[];
  executionSteps: ReadableExecutionStep[];
  syncUpdates: string[];
}

export interface ReadableManifestPart {
  partId: string;
  role: string;
  shapeLabel: string;
  layerLabel: string;
  motionLabel: string;
  sizeText: string;
  symmetric: boolean;
  details: string[];
  pixelLayoutPlan: string;
  colorHex: string;
}

export interface ReadableManifestSummary {
  itemName: string;
  archetypeLabel: string;
  perspectiveLabel: string;
  stanceLabel: string;
  anchorLabel: string;
  structuralSummary: string;
  frontViewNotes?: string;
  paletteSwatches: Array<{ label: string; color: string }>;
  parts: ReadableManifestPart[];
}

export function formatActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

export function formatSocketLabel(socket?: string): string {
  if (!socket) return 'نامشخص';
  return SOCKET_LABELS[socket] ?? socket;
}

function formatStepToReadable(
  step: MotionActionStep,
  orderLabel: string,
  isParallel: boolean
): ReadableExecutionStep {
  const sec = (step.durationMs / 1000).toFixed(1).replace(/\.0$/, '');
  const parts: string[] = [`${sec} ثانیه`];
  if (step.repetitions > 1) parts.push(`${step.repetitions} بار تکرار`);
  if (step.loop) parts.push('اجرای حلقه‌ای مداوم');
  if (step.speed !== 1) parts.push(`سرعت ×${step.speed}`);

  let targetText: string | undefined;
  if (step.target) {
    targetText = `هدف: ${SOCKET_LABELS[step.target] ?? step.target}`;
  } else if (step.expression) {
    targetText = `چهره: ${EXPRESSION_LABELS[step.expression] ?? step.expression}`;
  }

  return {
    orderLabel,
    actionTitle: formatActionLabel(step.action),
    targetText,
    effectText: step.effect ? (EFFECT_LABELS[step.effect] ?? step.effect) : undefined,
    timingText: parts.join(' · '),
    isParallel,
  };
}

export function buildReadablePlanSummary(
  interp: AIInterpretationResult
): ReadablePlanSummary {
  const understandingItems: ReadableUnderstandingItem[] = [];
  const syncUpdates: string[] = [];

  if (interp.updateFlags.updateRole && interp.role) {
    understandingItems.push({
      label: 'نقش شخصیت',
      detail: interp.role,
      tone: 'indigo',
    });
    syncUpdates.push(`تنظیم نقش کاراکتر به «${interp.role}»`);
  }

  if (interp.updateFlags.updateExpression && interp.expression) {
    const exprLabel = EXPRESSION_LABELS[interp.expression] ?? interp.expression;
    understandingItems.push({
      label: 'حالت چهره',
      detail: exprLabel,
      tone: 'amber',
    });
    syncUpdates.push(`تغییر چهره به «${exprLabel}»`);
  }

  if (interp.updateFlags.updateOutfit && interp.outfitSpec) {
    const outfit = interp.outfitSpec;
    understandingItems.push({
      label: 'لباس و پوشش',
      detail: `${outfit.name}${outfit.bottomStyle ? ` (${outfit.bottomStyle})` : ''} — ${outfit.description}`,
      tone: 'indigo',
    });
    syncUpdates.push(`پوشیدن لباس «${outfit.name}»`);
  }

  if (interp.updateFlags.updateScene && interp.sceneSpec) {
    understandingItems.push({
      label: 'صحنه و پس‌زمینه',
      detail: `${interp.sceneSpec.name} (${interp.sceneSpec.mood})`,
      tone: 'sky',
    });
    syncUpdates.push(`تغییر صحنه به «${interp.sceneSpec.name}»`);
  }

  if (interp.updateFlags.updateAccessories) {
    for (const acc of interp.accessoriesToAdd) {
      understandingItems.push({
        label: 'اکسسوری جدید',
        detail: `«${acc.name}» ← محل نصب: ${formatSocketLabel(acc.socket)}`,
        tone: 'emerald',
      });
      syncUpdates.push(`نصب اکسسوری «${acc.name}» در ${formatSocketLabel(acc.socket)}`);
    }
    for (const rem of interp.accessoriesToRemove) {
      understandingItems.push({
        label: 'حذف اکسسوری',
        detail: rem,
        tone: 'rose',
      });
      syncUpdates.push(`حذف اکسسوری «${rem}»`);
    }
  }

  if (interp.updateFlags.updateObjects) {
    for (const obj of interp.objectsToAdd) {
      const physicsLabel = PHYSICS_LABELS[obj.physicsMode] ?? obj.physicsMode;
      understandingItems.push({
        label: 'شیء جدید',
        detail: `«${obj.name}» ← محل: ${formatSocketLabel(obj.socket)} (${physicsLabel})`,
        tone: 'emerald',
      });
      syncUpdates.push(
        `ساخت و قرار دادن «${obj.name}» در ${formatSocketLabel(obj.socket)}`
      );
    }
    for (const rem of interp.objectsToRemove) {
      understandingItems.push({
        label: 'حذف شیء',
        detail: rem,
        tone: 'rose',
      });
      syncUpdates.push(`حذف شیء «${rem}»`);
    }
  }

  const seq = interp.motionPlan?.sequence ?? [];
  const par = interp.motionPlan?.parallel ?? [];
  const executionSteps: ReadableExecutionStep[] = [
    ...seq.map((step, i) => formatStepToReadable(step, `مرحله ${i + 1}`, false)),
    ...par.map((step, i) => formatStepToReadable(step, `هم‌زمان ${i + 1}`, true)),
  ];

  if (interp.motionPlan?.expression && !interp.updateFlags.updateExpression) {
    const exprLabel =
      EXPRESSION_LABELS[interp.motionPlan.expression] ?? interp.motionPlan.expression;
    syncUpdates.push(`حالت چهره حین اجرا: ${exprLabel}`);
  }

  if (executionSteps.length > 0) {
    syncUpdates.push(`اجرای ${executionSteps.length} حرکت برنامه‌ریزی‌شده پس از آماده شدن تمام اشیا`);
  }

  return {
    understoodSummary: interp.intentSummary,
    understandingItems,
    executionSteps,
    syncUpdates,
  };
}

export function translateAssetManifestReadable(
  manifest: AssetSpatialManifest
): ReadableManifestSummary {
  const paletteMap = manifest.palette;
  const parts: ReadableManifestPart[] = manifest.partsBlueprint.map((pb) => {
    const colorKey = pb.colorRole ?? 'primary';
    const colorHex = paletteMap[colorKey] ?? paletteMap.primary;
    return {
      partId: pb.partId,
      role: pb.role,
      shapeLabel: pb.shapeProfile
        ? (SHAPE_PROFILE_LABELS[pb.shapeProfile] ?? pb.shapeProfile)
        : 'فرم خودکار متناسب با نقش قطعه',
      layerLabel: LAYER_LABELS[pb.layer] ?? pb.layer,
      motionLabel: pb.motionType ? (MOTION_TYPE_LABELS[pb.motionType] ?? pb.motionType) : 'ثابت',
      sizeText: `${pb.widthTexels}×${pb.heightTexels} پیکسل`,
      symmetric: pb.frontSymmetry ?? manifest.perspective === 'front_facing_symmetric',
      details: pb.detailFeatures ?? [],
      pixelLayoutPlan: pb.pixelLayoutPlan,
      colorHex,
    };
  });

  const anchorLabels: Record<AssetSpatialManifest['anchorMode'], string> = {
    ground: 'مستقر روی زمین',
    socket: 'متصل به سوکت دست/بدن',
    seat: 'نشیمن‌گاه و صندلی کاراکتر',
  };

  return {
    itemName: manifest.itemName,
    archetypeLabel: ARCHETYPE_LABELS[manifest.archetype] ?? manifest.archetype,
    perspectiveLabel: PERSPECTIVE_LABELS[manifest.perspective] ?? manifest.perspective,
    stanceLabel: STANCE_LABELS[manifest.gorillaStance] ?? manifest.gorillaStance,
    anchorLabel: anchorLabels[manifest.anchorMode] ?? manifest.anchorMode,
    structuralSummary: manifest.structuralSummary,
    frontViewNotes: manifest.frontViewNotes,
    paletteSwatches: [
      { label: 'اصلی', color: paletteMap.primary },
      { label: 'فرعی', color: paletteMap.secondary },
      { label: 'جزئیات', color: paletteMap.accent },
      { label: 'فلز', color: paletteMap.metal },
      { label: 'شیشه', color: paletteMap.glass },
      { label: 'تیره/خط‌دور', color: paletteMap.dark },
      { label: 'نور', color: paletteMap.glow },
    ],
    parts,
  };
}
