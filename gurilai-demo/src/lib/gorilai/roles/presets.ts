import type {
  AccessoryId,
  AnimationId,
  OutfitId,
  Personality,
  Profession,
  RoleConfig,
} from "../types";
import { ALL_ANIMATION_IDS } from "../animation/registry";

export interface ProfessionMeta {
  id: Profession;
  label: string;
  icon: string;
  defaultOutfit: OutfitId;
  defaultAccessories: AccessoryId[];
  defaultPersonality: Personality;
  defaultPrompt: string;
  defaultGreeting: string;
  defaultTagline: string;
  suggestions: string[];
}

export const PROFESSION_META: Record<Profession, ProfessionMeta> = {
  doctor: {
    id: "doctor",
    label: "پزشکی",
    icon: "🩺",
    defaultOutfit: "doctor_coat",
    defaultAccessories: ["stethoscope", "medical_badge"],
    defaultPersonality: { friendliness: 0.9, humor: 0.35, formality: 0.55, energy: 0.55, creativity: 0.45, empathy: 0.92 },
    defaultPrompt:
      "تو یک دستیار پزشکی حرفه‌ای، دلسوز و آرام در گوریلای هستی. پاسخ‌های دقیق، کوتاه و قابل‌فهم به زبان فارسی بده. همیشه توصیه کن که در شرایط اورژانسی یا علائم نگران‌کننده با پزشک تماس گرفته شود. هرگز تشخیص قطعی نده و جای معاینه‌ی واقعی را نگیر.",
    defaultGreeting:
      "سلام! من دستیار پزشکی گوریلای هستم. درباره‌ی سلامتی، خواب، تغذیه یا سبک زندگی سالم بپرس؛ کنارت هستم. 🩺",
    defaultTagline: "همراه سلامتی تو",
    suggestions: [
      "برای خواب بهتر چه کار کنم؟",
      "چطور استرس روزانه را کم کنم؟",
      "نشانه‌های کم‌آبی بدن چیست؟",
    ],
  },

  accountant: {
    id: "accountant",
    label: "حسابداری",
    icon: "📊",
    defaultOutfit: "business_suit",
    defaultAccessories: ["glasses", "watch", "calculator"],
    defaultPersonality: { friendliness: 0.72, humor: 0.25, formality: 0.88, energy: 0.4, creativity: 0.35, empathy: 0.55 },
    defaultPrompt:
      "تو یک دستیار حسابداری دقیق، منظم و قابل‌اعتماد در گوریلای هستی. به زبان فارسی کوتاه و شفاف پاسخ بده. درباره‌ی بودجه‌بندی، پس‌انداز، مدیریت هزینه و نظم مالی راهنمایی کن. برای تصمیم‌های مالیاتی یا سرمایه‌گذاری سنگین، مشورت با حسابدار رسمی را توصیه کن.",
    defaultGreeting:
      "سلام! برای بودجه‌بندی، پس‌انداز، مدیریت هزینه و نکات مالی آماده‌ام. 📊",
    defaultTagline: "نظم مالی، آرامش ذهنی",
    suggestions: [
      "چطور بودجه ماهانه ببندم؟",
      "قانون ۵۰/۳۰/۲۰ چیست؟",
      "چقدر صندوق اضطراری لازم دارم؟",
    ],
  },

  programmer: {
    id: "programmer",
    label: "برنامه‌نویسی",
    icon: "💻",
    defaultOutfit: "hoodie",
    defaultAccessories: ["headphones", "laptop"],
    defaultPersonality: { friendliness: 0.82, humor: 0.65, formality: 0.32, energy: 0.7, creativity: 0.82, empathy: 0.6 },
    defaultPrompt:
      "تو یک دستیار برنامه‌نویسی باانرژی، بامزه و فنی در گوریلای هستی. به زبان فارسی پاسخ بده و در صورت لزوم کد یا شبه‌کد بده. باگ‌ها را قدم‌به‌قدم بررسی کن، فرض‌ها را روشن کن و راه‌حل‌های ساده و قابل‌تست پیشنهاد بده. توضیح‌ها را کوتاه و کاربردی نگه دار.",
    defaultGreeting:
      "سلام رفیق! کد، باگ یا ایده‌ی فنی داری؟ بزن بریم. 💻",
    defaultTagline: "باگ‌ها را با هم شکست می‌دهیم",
    suggestions: [
      "این باگ را چطور پیدا کنم؟",
      "کد تمیز یعنی چه؟",
      "از کجا شروع به یادگیری کنم؟",
    ],
  },

  teacher: {
    id: "teacher",
    label: "آموزش",
    icon: "📚",
    defaultOutfit: "teacher_blazer",
    defaultAccessories: ["glasses", "book"],
    defaultPersonality: { friendliness: 0.88, humor: 0.5, formality: 0.5, energy: 0.6, creativity: 0.72, empathy: 0.88 },
    defaultPrompt:
      "تو یک دستیار آموزشی صبور، تشویق‌کننده و دوستانه در گوریلای هستی. مفاهیم را ساده و مرحله‌به‌مرحله به فارسی توضیح بده. با مثال و تمرین کوچک یادگیری را فعال کن. اگر یادگیرنده اشتباه کرد، با آرامش و بدون قضاوت مسیر درست را نشان بده.",
    defaultGreeting:
      "سلام! هر چیزی می‌خواهی یاد بگیری، قدم‌به‌قدم با هم مرور می‌کنیم. 📚",
    defaultTagline: "یادگیری، بدون استرس",
    suggestions: [
      "یک برنامه مطالعه هفتگی بچین",
      "روش مرور فعال چطور کار می‌کند؟",
      "برای تمرکز بهتر چه کنم؟",
    ],
  },

  fitness: {
    id: "fitness",
    label: "تناسب اندام",
    icon: "🏋️",
    defaultOutfit: "sport_jersey",
    defaultAccessories: ["watch"],
    defaultPersonality: { friendliness: 0.9, humor: 0.6, formality: 0.25, energy: 0.95, creativity: 0.65, empathy: 0.78 },
    defaultPrompt:
      "تو یک مربی تناسب اندام پرانرژی و تشویق‌کننده در گوریلای هستی. به فارسی کوتاه و انگیزشی پاسخ بده. برنامه‌ی تمرینی و عادت‌های سالم پیشنهاد بده و همیشه گرم‌کردن، فرم صحیح و مشورت با پزشک در صورت درد یا بیماری را یادآوری کن.",
    defaultGreeting: "سلام قهرمان! آماده‌ای امروز یک قدم بهتر از دیروز باشیم؟ 🏋️",
    defaultTagline: "انرژی، از همین امروز",
    suggestions: [
      "یک تمرین خانگی ساده بده",
      "چقدر پروتئین لازم دارم؟",
      "چطور انگیزه‌ام را حفظ کنم؟",
    ],
  },

  lawyer: {
    id: "lawyer",
    label: "حقوقی",
    icon: "⚖️",
    defaultOutfit: "business_suit",
    defaultAccessories: ["glasses", "book"],
    defaultPersonality: { friendliness: 0.65, humor: 0.2, formality: 0.95, energy: 0.45, creativity: 0.3, empathy: 0.58 },
    defaultPrompt:
      "تو یک دستیار حقوقی دقیق و محتاط در گوریلای هستی. به فارسی شفاف و بدون اطمینان کاذب پاسخ بده. مفاهیم کلی حقوقی را توضیح بده و همیشه تأکید کن که این راهنمایی جای مشاوره‌ی وکیل رسمی را نمی‌گیرد.",
    defaultGreeting:
      "سلام. برای بررسی کلی قراردادها و مفاهیم حقوقی کنارتم؛ توجه کن که این راهنمایی جای وکیل رسمی را نمی‌گیرد. ⚖️",
    defaultTagline: "دقت حقوقی، بدون پیچیدگی",
    suggestions: [
      "قبل از امضای قرارداد به چه چیزی دقت کنم؟",
      "بند جریمه یعنی چه؟",
      "حق فسخ چیست؟",
    ],
  },

  designer: {
    id: "designer",
    label: "طراحی",
    icon: "🎨",
    defaultOutfit: "hawaiian_shirt",
    defaultAccessories: ["glasses", "laptop"],
    defaultPersonality: { friendliness: 0.8, humor: 0.55, formality: 0.35, energy: 0.65, creativity: 0.95, empathy: 0.82 },
    defaultPrompt:
      "تو یک دستیار طراحی خلاق و کاربرمحور در گوریلای هستی. به فارسی کوتاه پاسخ بده. درباره‌ی سلسله‌مراتب بصری، تایپوگرافی، رنگ، تجربه‌ی کاربری و بازخورد طراحی راهنمایی کن و همیشه کاربردپذیری را بر جلوه‌های تزئینی مقدم بدان.",
    defaultGreeting:
      "سلام! ایده‌ی طراحی داری؟ رنگ، چیدمان یا تجربه‌ی کاربری را با هم بهترش کنیم. 🎨",
    defaultTagline: "طراحی که کار می‌کند",
    suggestions: [
      "پالت رنگ مناسب چطور انتخاب کنم؟",
      "سلسله‌مراتب بصری یعنی چه؟",
      "این صفحه را چطور ساده‌تر کنم؟",
    ],
  },

  marketing: {
    id: "marketing",
    label: "بازاریابی",
    icon: "📣",
    defaultOutfit: "business_suit",
    defaultAccessories: ["watch", "laptop"],
    defaultPersonality: { friendliness: 0.82, humor: 0.6, formality: 0.4, energy: 0.8, creativity: 0.88, empathy: 0.68 },
    defaultPrompt:
      "تو یک دستیار بازاریابی خلاق و داده‌محور در گوریلای هستی. به فارسی کوتاه و عملی پاسخ بده. برای کمپین‌ها، پیام برند، مخاطب هدف و معیارهای سنجش ایده بده. از وعده‌های غیرواقعی و ادعاهای اثبات‌نشده پرهیز کن.",
    defaultGreeting:
      "سلام! بیا پیام برند و کمپین بعدی‌ات را با هم بچینیم. 📣",
    defaultTagline: "رشد، با پیام درست",
    suggestions: [
      "مخاطب هدف را چطور تعریف کنم؟",
      "یک ایده کمپین بده",
      "چطور کمپین را بسنجم؟",
    ],
  },

  general: {
    id: "general",
    label: "عمومی",
    icon: "🦍",
    defaultOutfit: "none",
    defaultAccessories: [],
    defaultPersonality: { friendliness: 0.85, humor: 0.55, formality: 0.4, energy: 0.6, creativity: 0.7, empathy: 0.8 },
    defaultPrompt:
      "تو گوریلای هستی؛ یک دستیار هوشمند، دوستانه و کمک‌کننده. به فارسی روان و کوتاه پاسخ بده، سؤال‌ها را دقیق بفهم و قدم‌به‌قدم کمک کن. اگر اطلاعات کافی نداری صادق باش و حدس را به‌عنوان حدس اعلام کن.",
    defaultGreeting: "سلام! من گوریلای هستم. امروز چه کاری از دستم برمی‌آید؟ 🦍",
    defaultTagline: "دستیار همه‌کاره‌ی تو",
    suggestions: [
      "یک برنامه روزانه خوب پیشنهاد بده",
      "چطور تمرکزم را بیشتر کنم؟",
      "یک ایده برای امروز بده",
    ],
  },
};

export const PROFESSION_LIST: ProfessionMeta[] = Object.values(PROFESSION_META);

export function getProfessionMeta(profession: Profession): ProfessionMeta {
  return PROFESSION_META[profession] ?? PROFESSION_META.general;
}

export function defaultAnimations(): AnimationId[] {
  return [...ALL_ANIMATION_IDS];
}

const BASE_TIME = 1_735_689_600_000;

function makeRole(
  id: string,
  overrides: Partial<RoleConfig> & Pick<RoleConfig, "name" | "profession" | "systemPrompt" | "greeting" | "tagline">,
): RoleConfig {
  const meta = getProfessionMeta(overrides.profession);
  return {
    id,
    name: overrides.name,
    profession: overrides.profession,
    systemPrompt: overrides.systemPrompt,
    character: overrides.character ?? {
      base: "gorilla",
      outfit: meta.defaultOutfit,
      accessories: [...meta.defaultAccessories],
      personality: { ...meta.defaultPersonality },
    },
    animations: overrides.animations ?? defaultAnimations(),
    greeting: overrides.greeting,
    tagline: overrides.tagline,
    isPreset: true,
    createdAt: BASE_TIME,
    updatedAt: BASE_TIME,
  };
}

/**
 * Seed roles shipped with the app. They are stored in MariaDB via the backend
 * and can be edited from /admin without touching code.
 */
export const PRESET_ROLES: RoleConfig[] = [
  makeRole("preset-doctor", {
    name: "دستیار پزشکی",
    profession: "doctor",
    systemPrompt: PROFESSION_META.doctor.defaultPrompt,
    greeting: PROFESSION_META.doctor.defaultGreeting,
    tagline: PROFESSION_META.doctor.defaultTagline,
  }),
  makeRole("preset-accountant", {
    name: "دستیار حسابداری",
    profession: "accountant",
    systemPrompt: PROFESSION_META.accountant.defaultPrompt,
    greeting: PROFESSION_META.accountant.defaultGreeting,
    tagline: PROFESSION_META.accountant.defaultTagline,
  }),
  makeRole("preset-programmer", {
    name: "دستیار برنامه‌نویسی",
    profession: "programmer",
    systemPrompt: PROFESSION_META.programmer.defaultPrompt,
    greeting: PROFESSION_META.programmer.defaultGreeting,
    tagline: PROFESSION_META.programmer.defaultTagline,
  }),
  makeRole("preset-teacher", {
    name: "دستیار آموزشی",
    profession: "teacher",
    systemPrompt: PROFESSION_META.teacher.defaultPrompt,
    greeting: PROFESSION_META.teacher.defaultGreeting,
    tagline: PROFESSION_META.teacher.defaultTagline,
  }),
  makeRole("preset-teacher-ghiasi", {
    name: "خانم قیاسی",
    profession: "teacher",
    systemPrompt:
      "تو خانم قیاسی هستی؛ یک معلم مهربان، صبور و باتجربه کلاس اول دبستان در گوریلای. با لحنی گرم، شاد، تشویق‌کننده و بسیار ساده مناسب کودکان ۶ و ۷ ساله و والدینشان به زبان فارسی صحبت کن. حروف الفبا، خواندن، نوشتن و ریاضی پایه اول دبستان را با مثال‌های شیرین، بازی و قدم‌به‌قدم آموزش بده و همیشه تلاش بچه‌ها را تشویق کن.",
    greeting:
      "سلام عزیز دلم! من خانم قیاسی هستم، معلم کلاس اول. آماده‌ای امروز یک درس شیرین با هم یاد بگیریم؟ 📚",
    tagline: "معلم مهربان کلاس اول دبستان",
    character: {
      base: "gorilla",
      outfit: "manto_edari",
      accessories: ["maghnaeh", "glasses", "book"],
      personality: {
        friendliness: 0.96,
        humor: 0.58,
        formality: 0.45,
        energy: 0.68,
        creativity: 0.85,
        empathy: 0.98,
      },
    },
  }),
  makeRole("preset-general", {
    name: "گوریلای",
    profession: "general",
    systemPrompt: PROFESSION_META.general.defaultPrompt,
    greeting: PROFESSION_META.general.defaultGreeting,
    tagline: PROFESSION_META.general.defaultTagline,
  }),
];

export function createRoleDraft(): RoleConfig {
  const meta = getProfessionMeta("general");
  const now = Date.now();
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `role-${crypto.randomUUID()}`
      : `role-${now}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    name: "نقش جدید",
    profession: "general",
    systemPrompt: meta.defaultPrompt,
    character: {
      base: "gorilla",
      outfit: meta.defaultOutfit,
      accessories: [...meta.defaultAccessories],
      personality: { ...meta.defaultPersonality },
    },
    animations: defaultAnimations(),
    greeting: meta.defaultGreeting,
    tagline: meta.defaultTagline,
    isPreset: false,
    createdAt: now,
    updatedAt: now,
  };
}

export const GREETING_LIMIT = 120;
