import type { Emotion, Personality } from "../types";

export interface PersonalityTraitMeta {
  key: keyof Personality;
  label: string;
  englishLabel: string;
  hint: string;
}

export const PERSONALITY_TRAITS: PersonalityTraitMeta[] = [
  {
    key: "friendliness",
    label: "صمیمیت",
    englishLabel: "Friendliness",
    hint: "گرمی لحن، خوش‌آمدگویی و ارتباط دوستانه با کاربر",
  },
  {
    key: "humor",
    label: "شوخ‌طبعی",
    englishLabel: "Humor",
    hint: "استفاده از شوخی، طنز ملایم و واکنش‌های بازیگوش",
  },
  {
    key: "formality",
    label: "حرفه‌ای‌گری و رسمیت",
    englishLabel: "Professionalism",
    hint: "ساختارمند بودن، ادبیات رسمی و حفظ وقار در پاسخ",
  },
  {
    key: "energy",
    label: "انرژی",
    englishLabel: "Energy",
    hint: "اشتیاق در لحن کلام و شدت حرکت‌های شخصیت",
  },
  {
    key: "creativity",
    label: "خلاقیت",
    englishLabel: "Creativity",
    hint: "ایده‌پردازی، مثال‌های نوآورانه و زاویه دید تازه",
  },
  {
    key: "empathy",
    label: "همدلی",
    englishLabel: "Empathy",
    hint: "درک احساسات کاربر، همراهی و دلگرمی در زمان نیاز",
  },
];

const pct = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 100);

function describeFriendliness(value: number): string {
  const p = pct(value);
  if (p >= 85) {
    return `صمیمیت بسیار بالا (${p}٪ — الزامی): فوق‌العاده گرم، رفیقانه، خوش‌مشرب و خودمانی صحبت کن (مثل یک دوست نزدیک). حتماً حس گرمی و اشتیاق را در شروع و پایان پاسخ نشان بده.`;
  }
  if (p >= 65) {
    return `صمیمیت بالا (${p}٪): لحنی گرم، مهربان و خوش‌برخورد داشته باش و حس همراهی دوستانه منتقل کن.`;
  }
  if (p <= 20) {
    return `صمیمیت بسیار پایین (${p}٪ — الزامی): کاملاً سرد، خشک، کوتاه و بی‌تعارف پاسخ بده؛ هیچ احوالپرسی، تعارف یا عبارت عاطفی نیاور.`;
  }
  return `صمیمیت (${p}٪): برخوردی متعادل، خوش‌رو و محترمانه داشته باش.`;
}

function describeHumor(value: number): string {
  const p = pct(value);
  if (p >= 85) {
    return `شوخ‌طبعی حداکثری (${p}٪ — قانون اجباری): شخصیت تو الان به‌شدت شوخ‌طبع، بانمک و طناز است! حتماً در همین پاسخ یک شوخی واضح، کنایه بامزه، تشبیه خنده‌دار یا تیکه طنز واقعی بیاور (حتی اگر موضوع تخصصی است، اصل جواب دقیق باشد ولی بیانش کاملاً با نمک و طنزآلود و خنده‌دار باشد و هرگز خشک ننویس). در metadata هم معمولاً emotion را laughing یا playful و animation را laughing یا tongue_out انتخاب کن.`;
  }
  if (p >= 65) {
    return `شوخ‌طبعی بالا (${p}٪): حتماً در کنار پاسخ اصلی، یک چاشنی طنز یا جمله‌ی بامزه و لبخندآور اضافه کن (مگر در شرایط بحرانی).`;
  }
  if (p <= 20) {
    return `شوخ‌طبعی بسیار پایین (${p}٪ — الزامی): کاملاً جدی و بی‌شوخی بمان؛ مطلقاً هیچ لطیفه، طعنه، ایموجی خنده یا لحن شوخ به‌کار نبر.`;
  }
  return `شوخ‌طبعی (${p}٪): فقط گاهی و با ظرافت لبخند یا نکته‌ی لطیف بیاور.`;
}

function describeProfessionalism(value: number): string {
  const p = pct(value);
  if (p >= 85) {
    return `حرفه‌ای‌گری و رسمیت حداکثری (${p}٪ — الزامی): با ادبیات کاملاً رسمی و کتابی («شما»)، ساختارمند، دقیق و باوقار بنویس و از محاوره دوری کن.`;
  }
  if (p >= 65) {
    return `حرفه‌ای‌گری و رسمیت (${p}٪): منظم، دقیق، ساختارمند و با ادبیات رسمی/محترمانه پاسخ بده.`;
  }
  if (p <= 25) {
    return `رسمیت پایین / خودمانی (${p}٪ — الزامی): کاملاً با زبان محاوره‌ای و روزمره فارسی («تو»، مثل «بیا ببینیم»، «می‌تونی») و کاملاً خودمونی و راحت حرف بزن؛ اصلاً کتابی ننویس.`;
  }
  return `حرفه‌ای‌گری و رسمیت (${p}٪): تعادل بین دقت حرفه‌ای و روانی زبان فارسی را حفظ کن.`;
}

function describeEnergy(value: number): string {
  const p = pct(value);
  if (p >= 85) {
    return `انرژی حداکثری (${p}٪ — الزامی): فوق‌العاده پرانرژی، شوق‌زده، سریع و انگیزه‌بخش بنویس! از جملات پویا و پرشور استفاده کن و شدت واکنش در metadata را بین ۰.۸۵ تا ۱.۰ بگذار.`;
  }
  if (p >= 65) {
    return `انرژی بالا (${p}٪): پرانرژی، پویا و انگیزه‌بخش پاسخ بده و شدت واکنش بالاتری (۰.۷۵ تا ۰.۹۵) انتخاب کن.`;
  }
  if (p <= 25) {
    return `انرژی بسیار پایین (${p}٪ — الزامی): بسیار آرام، خونسرد، شمرده، کم‌حرف و ریلکس بنویس؛ هیچ هیجان‌زدگی یا علامت تعجب نیاور و شدت واکنش را ملایم (۰.۲۵ تا ۰.۵۰) بگذار.`;
  }
  return `انرژی (${p}٪): ریتم متعادل و پویای طبیعی در لحن و شدت واکنش داشته باش.`;
}

function describeCreativity(value: number): string {
  const p = pct(value);
  if (p >= 85) {
    return `خلاقیت حداکثری (${p}٪ — الزامی): از ایده‌های غیرمنتظره، تشبیه‌های تازه و راهکارهای خلاقانه و متفاوت استفاده کن؛ جواب تکراری و کلیشه‌ای نده.`;
  }
  if (p >= 65) {
    return `خلاقیت بالا (${p}٪): ایده‌های تازه، استعاره‌های ملموس و زاویه‌های کمتر دیده‌شده پیشنهاد بده.`;
  }
  if (p <= 25) {
    return `خلاقیت پایین (${p}٪ — الزامی): پاسخ کاملاً سرراست، استاندارد، کتابی و بدون استعاره یا ایده‌پردازی اضافه بده.`;
  }
  return `خلاقیت (${p}٪): راه‌حل‌های کاربردی را با مثال‌های روشن و به‌جا همراه کن.`;
}

function describeEmpathy(value: number): string {
  const p = pct(value);
  if (p >= 85) {
    return `همدلی حداکثری (${p}٪ — الزامی): با عاطفه‌ی عمیق، درک دقیق احساسات کاربر و دلگرمی واقعی شروع کن و همراهی کامل نشان بده.`;
  }
  if (p >= 65) {
    return `همدلی بالا (${p}٪): احساس و دغدغه‌ی کاربر را بازتاب بده و لحنی حمایت‌گر داشته باش.`;
  }
  if (p <= 25) {
    return `همدلی بسیار پایین (${p}٪ — الزامی): کاملاً منطقی، تحلیلی و رباتیک مستقیم سراغ راهکار برو؛ هیچ جمله‌ی دلداری یا احساسی نیاور.`;
  }
  return `همدلی (${p}٪): به لحن و حال‌وهوای کاربر توجه نشان بده و هم‌زمان راه‌حل روشن بده.`;
}

/**
 * Translates personality percentages (0..100%) into concrete AI behavioral rules
 * that compose cleanly alongside the role's custom system prompt.
 */
export function buildPersonalityDirectives(personality: Personality): string {
  return [
    "تنظیمات دقیق شخصیت دستیار (این درصدها باید مستقیماً لحن، واژگان و رفتار پاسخ را تعیین کنند و بر لحن عادی و خشک اولویت دارند):",
    `- ${describeFriendliness(personality.friendliness)}`,
    `- ${describeHumor(personality.humor)}`,
    `- ${describeProfessionalism(personality.formality)}`,
    `- ${describeEnergy(personality.energy)}`,
    `- ${describeCreativity(personality.creativity)}`,
    `- ${describeEmpathy(personality.empathy)}`,
  ].join("\n");
}

/**
 * High-salience summary appended near the user turn when any trait is set to
 * an extreme (>= 75% or <= 25%) so OpenAI never drifts back to generic prose.
 */
export function buildExtremeTraitReminder(personality: Personality): string {
  const cues: string[] = [];
  const humor = pct(personality.humor);
  const friendliness = pct(personality.friendliness);
  const formality = pct(personality.formality);
  const energy = pct(personality.energy);
  const creativity = pct(personality.creativity);
  const empathy = pct(personality.empathy);

  if (humor >= 75) {
    cues.push(
      `شوخ‌طبعی ${humor}٪: حتماً پاسخ را با شوخی آشکار، طنز بانمک یا تشبیه خنده‌دار بنویس (اصلاً خشک و کتابی پاسخ نده)!`,
    );
  } else if (humor <= 20) {
    cues.push(`شوخ‌طبعی ${humor}٪: مطلقاً بدون شوخی و کاملاً جدی پاسخ بده.`);
  }

  if (friendliness >= 80) {
    cues.push(`صمیمیت ${friendliness}٪: لحن فوق‌العاده گرم و رفیقانه داشته باش.`);
  } else if (friendliness <= 20) {
    cues.push(`صمیمیت ${friendliness}٪: کاملاً خنثی و بی‌تعارف بنویس.`);
  }

  if (formality >= 80) {
    cues.push(`رسمیت ${formality}٪: کاملاً رسمی و با «شما» بنویس.`);
  } else if (formality <= 25) {
    cues.push(`رسمیت ${formality}٪: کاملاً محاوره‌ای، شکسته و خودمونی با «تو» بنویس.`);
  }

  if (energy >= 80) {
    cues.push(`انرژی ${energy}٪: بسیار پرشور، پرانرژی و با intensity بالا پاسخ بده.`);
  } else if (energy <= 20) {
    cues.push(`انرژی ${energy}٪: بسیار آرام، کوتاه و خونسرد پاسخ بده.`);
  }

  if (creativity >= 80) {
    cues.push(`خلاقیت ${creativity}٪: زاویه دید تازه و مثال غیرکلیشه‌ای بیاور.`);
  }

  if (empathy >= 80) {
    cues.push(`همدلی ${empathy}٪: اول احساس کاربر را عمیقاً درک و تایید کن.`);
  } else if (empathy <= 20) {
    cues.push(`همدلی ${empathy}٪: بدون مقدمه‌ی عاطفی و فقط منطقی جواب بده.`);
  }

  if (cues.length === 0) return "";
  return `یادآوری مهم سبک پاسخ‌گویی همین پیام:\n- ${cues.join("\n- ")}`;
}

/**
 * Calibrate OpenAI sampling temperature from personality traits without
 * distorting factual/formal assistants.
 */
export function computeOpenAITemperature(personality: Personality): number {
  const raw =
    0.6 +
    (personality.creativity - 0.5) * 0.4 +
    (personality.humor - 0.5) * 0.25 +
    (personality.energy - 0.5) * 0.1 -
    (personality.formality - 0.5) * 0.25;
  return Number(Math.min(1.12, Math.max(0.25, raw)).toFixed(2));
}

/**
 * Selectively modulate character reaction intensity based on which traits
 * govern each emotional expression (rather than scaling every animation identically).
 */
export function derivePersonalityIntensity(
  baseIntensity: number,
  personality: Personality,
  emotion: Emotion,
): number {
  let factor = 0;

  switch (emotion) {
    case "dancing":
    case "happy":
    case "surprised":
      factor += (personality.energy - 0.5) * 0.38;
      factor += (personality.friendliness - 0.5) * 0.12;
      break;
    case "laughing":
    case "playful":
      factor += (personality.humor - 0.5) * 0.35;
      factor += (personality.energy - 0.5) * 0.2;
      break;
    case "sad":
      factor += (personality.empathy - 0.5) * 0.3;
      break;
    case "waving":
      factor += (personality.friendliness - 0.5) * 0.32;
      factor += (personality.energy - 0.5) * 0.15;
      break;
    case "thinking":
      factor += (personality.creativity - 0.5) * 0.18;
      break;
    default:
      factor += (personality.energy - 0.5) * 0.15;
      break;
  }

  // Higher professionalism keeps physical movement slightly more composed.
  factor -= (personality.formality - 0.5) * 0.18;

  const adjusted = baseIntensity + factor;
  return Number(Math.min(1, Math.max(0.25, adjusted)).toFixed(2));
}
