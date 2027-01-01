import type {
  AnimationId,
  ChatReply,
  ChatTurn,
  Emotion,
  Personality,
  Profession,
} from "../types";
import { ALL_ANIMATION_IDS, isAnimationId } from "../animation/registry";
import {
  deriveCharacterMeta,
  isSexualProfanity,
  normalizeCharacterMeta,
} from "./emotion";
import {
  buildExtremeTraitReminder,
  buildPersonalityDirectives,
} from "./personality";
import {
  getProfessionMeta,
  PROFESSION_LIST,
} from "../roles/presets";

/** The safe, serializable slice of a role the chat backend needs. */
export interface LocalRoleInfo {
  name: string;
  profession: Profession;
  systemPrompt: string;
  greeting: string;
  tagline: string;
  personality: Personality;
  animations: AnimationId[];
}

const PROFESSIONS = new Set<string>(PROFESSION_LIST.map((p) => p.id));

const clamp01 = (value: unknown, fallback: number): number => {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
};

/**
 * Build a trusted role object from arbitrary request JSON.
 * Never let the client inject an unknown animation id or profession.
 */
export function toLocalRoleInfo(raw: unknown): LocalRoleInfo {
  const source =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const character =
    source.character && typeof source.character === "object"
      ? (source.character as Record<string, unknown>)
      : {};
  const rawPersonality =
    character.personality && typeof character.personality === "object"
      ? (character.personality as Record<string, unknown>)
      : {};

  const profession: Profession =
    typeof source.profession === "string" && PROFESSIONS.has(source.profession)
      ? (source.profession as Profession)
      : "general";
  const meta = getProfessionMeta(profession);

  const animations = Array.isArray(source.animations)
    ? Array.from(
        new Set(
          source.animations.filter(
            (value): value is AnimationId => isAnimationId(value),
          ),
        ),
      )
    : [...ALL_ANIMATION_IDS];
  if (animations.length === 0) animations.push(...ALL_ANIMATION_IDS);

  const name =
    typeof source.name === "string" && source.name.trim()
      ? source.name.trim().slice(0, 80)
      : "گوریلای";

  return {
    name,
    profession,
    systemPrompt:
      typeof source.systemPrompt === "string" && source.systemPrompt.trim()
        ? source.systemPrompt.trim().slice(0, 6000)
        : meta.defaultPrompt,
    greeting:
      typeof source.greeting === "string" && source.greeting.trim()
        ? source.greeting.trim().slice(0, 600)
        : meta.defaultGreeting,
    tagline:
      typeof source.tagline === "string"
        ? source.tagline.trim().slice(0, 140)
        : meta.defaultTagline,
    personality: {
      friendliness: clamp01(
        rawPersonality.friendliness,
        meta.defaultPersonality.friendliness,
      ),
      humor: clamp01(rawPersonality.humor, meta.defaultPersonality.humor),
      formality: clamp01(
        rawPersonality.formality,
        meta.defaultPersonality.formality,
      ),
      energy: clamp01(rawPersonality.energy, meta.defaultPersonality.energy),
      creativity: clamp01(
        rawPersonality.creativity,
        meta.defaultPersonality.creativity,
      ),
      empathy: clamp01(
        rawPersonality.empathy,
        meta.defaultPersonality.empathy,
      ),
    },
    animations,
  };
}

interface TopicReply {
  test: RegExp;
  replies: string[];
}

interface ProfessionContent {
  tips: string[];
  followUps: string[];
  topics: TopicReply[];
  jokes: string[];
  disclaimer?: string;
}

const CONTENT: Record<Profession, ProfessionContent> = {
  doctor: {
    tips: [
      "کم‌آبی یکی از رایج‌ترین دلیل‌های خستگی روزانه است؛ بیشتر روز آب بنوش و کافئین را بعد از عصر کم کن.",
      "برای خواب بهتر، یک ساعت قبل از خواب صفحه‌نمایش را کنار بگذار و اتاق را تاریک و خنک نگه دار.",
      "پیاده‌روی سریع روزانه ۲۰ دقیقه، هم برای قلب و هم برای خلق‌وخو فوق‌العاده است.",
      "وعده‌های غذایی را ساده و متعادل نگه دار: پروتئین، سبزیجات و غلات کامل، پایه‌ی یک رژیم خوب هستند.",
    ],
    followUps: [
      "می‌خواهی درباره‌ی خواب، تغذیه یا استرس بیشتر حرف بزنیم؟",
      "کدام بخش را دقیق‌تر بررسی کنیم؟",
      "الان بیشتر چه چیزی آزارت می‌دهد؟",
    ],
    topics: [
      {
        test: /(خواب|بی‌خواب|بیخواب|دیر می‌خوابم)/i,
        replies: [
          "برای خواب بهتر، یک ریتم ثابت داشته باش: هر روز ساعت مشخص بخواب و بیدار شو. یک ساعت قبل خواب نور صفحه‌نمایش را کم کن و آخر شب کافئین و غذای سنگین نخور. اگر بی‌خوابی بیشتر از چند هفته ادامه داشت، با پزشک مشورت کن.",
          "اتاق تاریک، خنک و ساکت بهترین محیط خواب است. قبل از خواب چند دقیقه تنفس آرام یا نوشتن ذهنیت‌ها می‌تواند ذهن را خالی کند. اگر با این کارها بهتر نشد، بررسی علل پزشکی لازم است.",
        ],
      },
      {
        test: /(استرس|اضطراب|نگران|آرام|پنیک)/i,
        replies: [
          "برای استرس روزانه، تنفس ۴-۷-۸ را امتحان کن: ۴ ثانیه دم، ۷ ثانیه نگه‌داشتن، ۸ ثانیه بازدم؛ چند دور. همچنین ۱۰ دقیقه پیاده‌روی یا نوشتن سه چیزی که امروز کنترلش دست خودت بود، واقعاً کمک می‌کند. اگر اضطراب عملکرد روزانه‌ات را مختل کرده، کمک حرفه‌ای بگیر.",
        ],
      },
      {
        test: /(آب|کم‌آبی|نوشیدن)/i,
        replies: [
          "نشانه‌های کم‌آبی شامل تشنگی، ادرار تیره، سرگیجه و خستگی است. یک بطری آب دم دستت بگذار و در طول روز جرعه‌جرعه بنوش. رنگ ادرار روشن، یک نشانه‌ی ساده‌ی خوب بودن آب بدن است.",
        ],
      },
      {
        test: /(تغذیه|غذا|ویتامین|پروتئین|رژیم)/i,
        replies: [
          "به‌جای رژیم‌های سخت، بشقاب متعادل را انتخاب کن: نصف سبزیجات، یک‌چهارم پروتئین و یک‌چهارم غلات کامل. تغییرهای کوچک و پایدار بهتر از برنامه‌های سخت کوتاه‌مدت جواب می‌دهند. اگر بیماری زمینه‌ای داری، رژیم را با پزشک یا متخصص تغذیه تنظیم کن.",
        ],
      },
      {
        test: /(ورزش|پیاده|تمرین|حرکت)/i,
        replies: [
          "برای شروع، هفته‌ای سه بار ۲۰ تا ۳۰ دقیقه پیاده‌روی سریع کافی است. بعد از دو هفته می‌توانی دو جلسه تمرین قدرتی سبک اضافه کنی. گرم‌کردن و شروع آرام را جدی بگیر.",
        ],
      },
    ],
    jokes: [
      "به بیمار گفتم روزی ۸ لیوان آب بخور. گفت: «من ۸ لیوان چای می‌خورم، حساب می‌شود؟» گفتم: «فقط اگر چای را داخل لیوان آب بریزی!» 😄",
      "پزشک به من گفت: «باید بیشتر بخندی.» گفتم: «صورتحساب بیمارستان را دیدم، دارم می‌خندم!» 😅",
    ],
    disclaimer:
      "این راهنمایی جای معاینه‌ی پزشک را نمی‌گیرد؛ در شرایط اورژانسی حتماً با پزشک تماس بگیر.",
  },

  accountant: {
    tips: [
      "قانون ۵۰/۳۰/۲۰ را امتحان کن: ۵۰٪ نیازهای ضروری، ۳۰٪ خواسته‌ها و ۲۰٪ پس‌انداز و سرمایه‌گذاری.",
      "قبل از هر خرید بزرگ، ۲۴ ساعت صبر کن؛ بخش زیادی از هزینه‌های هیجانی همین‌جا حذف می‌شوند.",
      "صندوق اضطراری معادل ۳ تا ۶ ماه هزینه‌ی زندگی، اولین قدم امنیت مالی است.",
      "فاکتورها را همان روز ثبت کن؛ انبوه‌شدن رسیدها بزرگ‌ترین دلیل بی‌نظمی مالی است.",
    ],
    followUps: [
      "درباره‌ی بودجه، پس‌انداز یا درآمد جانبی صحبت کنیم؟",
      "کدام هزینه را اول بررسی کنیم؟",
      "دوست داری یک بودجه‌ی ساده برای ماه آینده بچینیم؟",
    ],
    topics: [
      {
        test: /(بودجه|خرج|هزینه|ماهانه)/i,
        replies: [
          "برای بودجه‌ی ماهانه، اول درآمد ثابت را بنویس، بعد هزینه‌های ثابت (اجاره، قبض، قسط) را جدا کن. آنچه می‌ماند را بین نیاز، خواسته و پس‌انداز تقسیم کن. یک ردیف کوچک «غافلگیری» هم بگذار تا برنامه با یک هزینه‌ی پیش‌بینی‌نشده فرو نریزد.",
        ],
      },
      {
        test: /(پس‌انداز|صندوق|اضطراری|پول)/i,
        replies: [
          "اول یک صندوق اضطراری بساز؛ هدف اولیه ۳ تا ۶ ماه هزینه‌ی زندگی. مبلغ کوچک اما خودکار و ماهانه بهترین شروع است. پس از پر شدن صندوق، می‌توانی درباره‌ی سرمایه‌گذاری متناسب با ریسک‌پذیری‌ات فکر کنی.",
        ],
      },
      {
        test: /(بدهی|وام|قرض|قسط)/i,
        replies: [
          "بدهی‌ها را بر اساس نرخ بهره مرتب کن و اول گران‌ترین بدهی را هدف بگیر، در حالی که پرداخت حداقلی بقیه را ادامه می‌دهی. برای وام جدید، کل هزینه‌ی بازپرداخت را بسنج، نه فقط قسط ماهانه را.",
        ],
      },
      {
        test: /(درآمد|حقوق|جانبی|کسب)/i,
        replies: [
          "برای درآمد جانبی، اول مهارتی را انتخاب کن که در آن نسبتاً خوب هستی و تقاضای واقعی دارد. یک خدمت کوچک و مشخص ارائه بده، بازخورد بگیر و قیمت را مرحله‌به‌مرحله اصلاح کن. درآمد اضافه را قبل از بزرگ‌شدن خرج، به پس‌انداز منتقل کن.",
        ],
      },
    ],
    jokes: [
      "حسابدار گفت: «پس‌انداز کن.» گفتم: «از چی؟» گفت: «از همین سؤال‌های به‌موقع!» 😄",
      "چرا حسابدارها همیشه آرام‌اند؟ چون همه‌چیز را در ستون «بعداً بررسی می‌شود» ثبت می‌کنند! 😅",
    ],
    disclaimer:
      "برای تصمیم‌های مالیاتی و سرمایه‌گذاری سنگین، با حسابدار رسمی مشورت کن.",
  },

  programmer: {
    tips: [
      "وقتی باگی گیرت نمی‌آید، فرض‌هایت را یادداشت کن و هر فرض را جدا تست کن؛ بیشتر باگ‌ها در «مطمئنم درست است»ها پنهان‌اند.",
      "کد را برای آدم بعدی بنویس، نه فقط برای کامپایلر. اسم‌های واضح و توابع کوچک، نصف دیباگ را حذف می‌کنند.",
      "قبل از بهینه‌سازی، اندازه‌گیری کن. ابزار پروفایلینگ داستان واقعی را می‌گوید، حس شهودی معمولاً نه.",
      "تست‌های کوچک و سریع بنویس؛ تستی که ۱۰ ثانیه طول می‌کشد، در عمل اجرا نمی‌شود.",
    ],
    followUps: [
      "کدوم زبان یا بخشی از پروژه را با هم بررسی کنیم؟",
      "کد یا خطای واقعی را بفرست تا دقیق‌تر کمک کنم.",
      "دوست داری یک چک‌لیست دیباگ بسازیم؟",
    ],
    topics: [
      {
        test: /(باگ|خطا|ارور|error|کار نمی|خراب|کرش)/i,
        replies: [
          "اول خطا را کامل بخوان و ببین از کدام فایل و خط می‌آید. بعد کوچک‌ترین ورودی‌ای را که خطا را بازتولید می‌کند پیدا کن. اگر باز هم گیر کردی، مقدار متغیرهای کلیدی را قبل از خط چاپ کن؛ معمولاً همان‌جا فرض غلط لو می‌رود. اگر متن خطا و چند خط کد را بفرستی، دقیق‌تر بررسی می‌کنم.",
        ],
      },
      {
        test: /(شروع|یاد بگیر|یادگیری|مسیر|زبان)/i,
        replies: [
          "برای شروع، یک هدف کوچک و قابل‌دیدن انتخاب کن، مثلاً یک اپلیکیشن لیست کار. زبان را بر اساس هدف انتخاب کن، نه مد روز. هر روز ۴۵ دقیقه کد بزن و پروژه‌ات را در گیت نگه دار؛ پروژه‌ی واقعی سریع‌تر از ده دوره یاد می‌دهد.",
        ],
      },
      {
        test: /(تمیز|ریفکتور|ساختار|کد)/i,
        replies: [
          "کد تمیز یعنی هر تابع یک کار مشخص انجام دهد، اسم‌ها گویا باشند و وابستگی‌ها روشن باشند. قبل از ریفکتور، تست بنویس تا مطمئن شوی رفتار عوض نمی‌شود. تغییرهای کوچک و پیوسته امن‌تر از بازنویسی یک‌شبه است.",
        ],
      },
      {
        test: /(سرعت|بهینه|کند|پرفورمنس|performance)/i,
        replies: [
          "اول اندازه‌گیری کن: کدام بخش کند است؟ سپس بزرگ‌ترین گلوگاه را هدف بگیر. کش کردن، کاهش کار تکراری و پرس‌وجوی بهینه معمولاً بیشتر از میکروبهینه‌سازی جواب می‌دهند. بعد از هر تغییر دوباره اندازه بگیر.",
        ],
      },
    ],
    jokes: [
      "چرا برنامه‌نویس‌ها قهوه را دوست دارند؟ چون بدون کافئین، کد فقط یک سری کامنت با پسوند .js است! ☕😄",
      "دو حالت سخت در برنامه‌نویسی: نام‌گذاری متغیرها، و باطل‌کردن کش! 😅",
    ],
  },

  teacher: {
    tips: [
      "به‌جای خواندن دوباره، خودت را امتحان کن. مرور فعال (Active Recall) چند برابر مؤثرتر از خط‌کشیدن زیر متن است.",
      "مطالب را با فاصله مرور کن: فردا، سه روز بعد، یک هفته بعد و یک ماه بعد.",
      "مفهوم را با مثال ساده برای یک آدم فرضی توضیح بده؛ اگر نتوانی، هنوز کامل یاد نگرفته‌ای.",
      "۲۵ دقیقه تمرکز و ۵ دقیقه استراحت برای مغز بهتر از دو ساعت کار یک‌نفس است.",
    ],
    followUps: [
      "دوست داری یک برنامه‌ی مطالعه‌ی هفتگی بچینیم؟",
      "کدام درس یا مهارت را هدف گذاشته‌ای؟",
      "می‌خواهی همین مفهوم را با یک مثال تمرین کنیم؟",
    ],
    topics: [
      {
        test: /(برنامه|مطالعه|درس|امتحان|کنکور)/i,
        replies: [
          "برنامه‌ی مطالعه را بر اساس بلوک‌های ۲۵ تا ۵۰ دقیقه‌ای بچین و بین آن‌ها استراحت کوتاه بگذار. هر جلسه را با یک هدف مشخص شروع کن، مثلاً «امروز این دو مفهوم را می‌فهمم». آخر هفته یک جلسه‌ی مرور و یک جلسه‌ی جبرانی بگذار، نه بیشتر.",
        ],
      },
      {
        test: /(تمرکز|حواس|پرت|گوشی)/i,
        replies: [
          "گوشی را در اتاق دیگر بگذار و اعلان‌ها را خاموش کن. قبل از شروع، هدف جلسه را روی کاغذ بنویس و کارهای پرت‌کننده را در یک لیست «بعداً» ثبت کن. ۲۵ دقیقه تمرکز کامل، از دو ساعت کار نیمه‌حواس ارزشمندتر است.",
        ],
      },
      {
        test: /(حفظ|مرور|فراموش|یادم می‌رود)/i,
        replies: [
          "برای فراموش‌نکردن، بعد از خواندن، کتاب را ببند و از خودت خلاصه بگو. سپس در فاصله‌های ۱ روز، ۳ روز، ۷ روز و ۳۰ روز مرور کن. یادگیری فعال و فاصله‌دار، پایدارترین روش است.",
        ],
      },
      {
        test: /(انگیزه|بی‌انگیزه|حوصله|خسته)/i,
        replies: [
          "انگیزه معمولاً بعد از شروع می‌آید، نه قبلش. یک قدم خیلی کوچک انتخاب کن: فقط ۵ دقیقه شروع. پیشرفت را ثبت کن و به‌جای کمال‌گرایی، تداوم را جشن بگیر.",
        ],
      },
    ],
    jokes: [
      "شاگرد گفت: «اگر همه‌چیز را فراموش کردم چه؟» گفتم: «عالی! از صفر شروع می‌کنیم، این بار با مرور فعال!» 😄",
      "چرا معلم‌ها همیشه می‌گویند «سؤال خوبی بود»؟ چون هنوز دارند جواب را در ذهنشان پیدا می‌کنند! 😅",
    ],
  },

  fitness: {
    tips: [
      "هفته‌ای سه جلسه تمرین قدرتی به‌همراه پیاده‌روی روزانه، شروع فوق‌العاده‌ای است.",
      "پروتئین را در وعده‌ها پخش کن؛ حدود ۱.۶ گرم به ازای هر کیلوگرم وزن بدن برای بیشتر افراد کافی است.",
      "گرم‌کردن ۵ دقیقه‌ای را جدی بگیر؛ بیشتر آسیب‌ها در دقایق اول تمرین اتفاق می‌افتند.",
      "خواب و استراحت بخشی از تمرین است؛ عضله در خواب ساخته می‌شود، نه فقط در باشگاه.",
    ],
    followUps: [
      "هدف اصلی‌ات قدرت، کاهش وزن یا آمادگی عمومی است؟",
      "دوست داری یک برنامه‌ی خانگی ساده بچینیم؟",
      "چند روز در هفته می‌توانی تمرین کنی؟",
    ],
    topics: [
      {
        test: /(برنامه|تمرین|باشگاه|خانگی)/i,
        replies: [
          "برای شروع، سه جلسه در هفته کافی است: اسکات، شنا، لانج، پلانک و یک حرکت کششی. هر حرکت ۲ تا ۳ ست با ۱۰ تا ۱۲ تکرار. بین جلسات یک روز استراحت بگذار و هر هفته کمی تکرار یا کیفیت را بالا ببر.",
        ],
      },
      {
        test: /(پروتئین|تغذیه|غذا|کالری)/i,
        replies: [
          "پروتئین را در ۳ تا ۴ وعده پخش کن؛ منابع ساده مثل تخم‌مرغ، مرغ، ماهی، حبوبات و لبنیات خوب‌اند. برای کاهش وزن، کمبود کالری ملایم و پایدار بهتر از رژیم سخت است. اگر بیماری زمینه‌ای داری، با پزشک مشورت کن.",
        ],
      },
      {
        test: /(انگیزه|بی‌انگیزه|شروع|تنبلی)/i,
        replies: [
          "هدف را کوچک کن: امروز فقط ۱۰ دقیقه. لباس ورزشی را از شب قبل آماده کن و تمرین را در تقویم بگذار. بعد از هر جلسه یک تیک بزن؛ دیدن زنجیره‌ی تیک‌ها خودش انگیزه‌ساز است.",
        ],
      },
    ],
    jokes: [
      "مربی گفت: «امروز فقط ۱۰ دقیقه!» گفتم: «عالی، پس ۹ دقیقه استراحت و ۱ دقیقه تمرین؟» گفت: «نه، ۱۰ دقیقه تمرین و بعد استراحت!» 😄",
    ],
    disclaimer:
      "در صورت درد، بیماری یا بارداری قبل از شروع برنامه با پزشک مشورت کن.",
  },

  lawyer: {
    tips: [
      "قبل از امضای هر قرارداد، بند فسخ و جریمه را دقیق بخوان؛ همین دو بند بیشترین دردسر را می‌سازند.",
      "نسخه‌ی کتبی و تاریخ‌دار از توافق‌ها نگه دار؛ حافظه در دادگاه سند نیست.",
      "تعهدهای مبهم را قبل از امضا روشن کن؛ عبارت‌هایی مثل «در صورت نیاز» بعداً اختلاف می‌سازند.",
    ],
    followUps: [
      "درباره‌ی قرارداد، تعهد یا بند خاصی صحبت کنیم؟",
      "متن بند موردنظرت را بفرست تا کلی بررسی کنیم.",
    ],
    topics: [
      {
        test: /(قرارداد|امضا|بند)/i,
        replies: [
          "قبل از امضا، موضوع قرارداد، تعهدهای دو طرف، مدت، مبلغ، شرایط فسخ و جریمه را جدا بنویس. هر بندی که دو معنی دارد، همان‌جا روشن کن. بهتر است نسخه‌ی نهایی را یک وکیل بررسی کند، چون جزئیات هر پرونده متفاوت است.",
        ],
      },
      {
        test: /(جریمه|فسخ|حق فسخ)/i,
        replies: [
          "بند جریمه باید روشن بگوید چه رفتاری، چه مبلغی و چه شرایطی دارد. حق فسخ هم باید صریح و قابل‌اجرا باشد. عبارت‌های کلی مثل «در صورت تخلف» بدون تعریف دقیق، در عمل قابل استناد نیستند.",
        ],
      },
    ],
    jokes: [
      "وکیل گفت: «برای این پرونده دو نظر دارم.» گفتم: «کدام را اول بشنوم؟» گفت: «نظر اول: حق با شماست. نظر دوم: پول وکیل را بدهید!» 😄",
    ],
    disclaimer:
      "این پاسخ راهنمایی کلی است و جای مشاوره‌ی وکیل رسمی را نمی‌گیرد.",
  },

  designer: {
    tips: [
      "قبل از انتخاب رنگ، سلسله‌مراتب بصری را مشخص کن: کاربر اول چه چیزی را باید ببیند؟",
      "فضای خالی دشمن نیست؛ بهترین دوست خوانایی است.",
      "طراحی را روی کوچک‌ترین صفحه تست کن؛ اگر آنجا کار کرد، بقیه‌جاها هم کار می‌کند.",
      "هر عنصر تزئینی باید یک وظیفه داشته باشد؛ اگر ندارد، حذفش کن.",
    ],
    followUps: [
      "دوست داری روی صفحه‌ی خاصی بازخورد بدهم؟",
      "هدف اصلی این طراحی چیست؟",
      "می‌خواهی پالت رنگ و تایپوگرافی را با هم مرور کنیم؟",
    ],
    topics: [
      {
        test: /(رنگ|پالت|رنگ‌بندی)/i,
        replies: [
          "برای پالت، یک رنگ اصلی، یک رنگ تأکید و چند خاکستری خنثی کافی است. کنتراست متن و پس‌زمینه را بررسی کن و رنگ را فقط برای معنا استفاده کن، نه تزئین. پالت را روی حالت روشن و تاریک تست کن.",
        ],
      },
      {
        test: /(چیدمان|لایه|سلسله‌مراتب|گرید)/i,
        replies: [
          "اول یک گرید ساده بگذار، بعد اندازه و وزن تایپوگرافی را برای سلسله‌مراتب تنظیم کن. بزرگ‌ترین و پرکنتراست‌ترین عنصر باید مهم‌ترین پیام باشد. اگر همه‌چیز مهم باشد، هیچ‌چیز مهم نیست.",
        ],
      },
      {
        test: /(تجربه|کاربر|usability|ساده)/i,
        replies: [
          "مسیر اصلی کاربر را در سه قدم بنویس و ببین هر قدم چقدر روشن است. دکمه‌ها باید واضح و قابل‌پیش‌بینی باشند. برای شروع، تست پنج کاربر واقعی بیشتر از بحث‌های طولانی تیم بازخورد می‌دهد.",
        ],
      },
    ],
    jokes: [
      "به طراح گفتم: «این دکمه را کمی بزرگ‌تر کن.» گفت: «باشد، ولی بعدش باید کل صفحه را دوباره طراحی کنیم!» 😄",
    ],
  },

  marketing: {
    tips: [
      "اول مخاطب دقیق را تعریف کن؛ پیام برای همه، پیام برای هیچ‌کس است.",
      "یک پیشنهاد ارزش مشخص، یک دلیل برای باور و یک دعوت به اقدام، پایه‌ی هر کمپین خوب است.",
      "هر کمپین را با یک معیار واحد بسنج؛ وگرنه فقط داری داده جمع می‌کنی.",
      "پیام برند را کوتاه و قابل تکرار نگه دار؛ اگر خودت نمی‌توانی در یک جمله بگویی، مخاطب هم نمی‌تواند.",
    ],
    followUps: [
      "مخاطب هدف و پیشنهاد ارزشت را بگو تا پیام را با هم بسازیم.",
      "دوست داری یک ایده‌ی کمپین در سه قدم بچینیم؟",
    ],
    topics: [
      {
        test: /(مخاطب|هدف|پرسونا)/i,
        replies: [
          "مخاطب را با یک جمله توصیف کن: چه کسی، با چه مشکلی، در چه موقعیتی. بعد یک پیام مخصوص همین گروه بنویس. مخاطب «همه» معمولاً یعنی هیچ‌کس؛ هرچه دقیق‌تر، پیام اثرگذارتر.",
        ],
      },
      {
        test: /(کمپین|ایده|تبلیغ|کمپین)/i,
        replies: [
          "یک کمپین ساده را با سه جزء بساز: یک قلاب (یک جمله که توجه را می‌گیرد)، یک اثبات (نمونه، عدد یا نظر مشتری) و یک اقدام روشن (مثلاً «همین حالا امتحان کن»). پیام را در سه نسخه تست کن و بازخورد اولیه را قبل از هزینه‌ی بزرگ بگیر.",
        ],
      },
      {
        test: /(سنجش|معیار|نتیجه|داده)/i,
        replies: [
          "از قبل مشخص کن موفقیت چه معنایی دارد: نرخ کلیک، ثبت‌نام یا فروش. فقط یک معیار اصلی انتخاب کن و بقیه را پشتیبان در نظر بگیر. بدون معیار از پیش تعیین‌شده، هر نتیجه‌ای قابل توجیه می‌شود.",
        ],
      },
    ],
    jokes: [
      "مدیر بازاریابی گفت: «این کمپین باید وایرال شود.» پرسیدم: «بودجه‌اش؟» گفت: «همان صفرِ همیشگی!» 😄",
    ],
  },

  general: {
    tips: [
      "کارهای بزرگ را به قدم‌های کوچک و قابل‌انجام بشکن؛ اولین قدم را همین امروز بردار.",
      "برای تمرکز، هدف این جلسه را قبل از شروع روی کاغذ بنویس و اعلان‌ها را خاموش کن.",
      "یک برنامه‌ی ساده و پایدار، همیشه از یک برنامه‌ی کامل و اجرانشده بهتر است.",
      "وقتی گیر می‌کنی، مسئله را با صدای بلند برای خودت توضیح بده؛ معمولاً جواب همان وسط پیدا می‌شود.",
    ],
    followUps: [
      "دوست داری با هم قدم‌به‌قدم پیش برویم؟",
      "جزئیات بیشتری بگو تا دقیق‌تر کمک کنم.",
      "کدام بخش را اول انجام دهیم؟",
    ],
    topics: [
      {
        test: /(برنامه|روزانه|برنامه‌ریزی)/i,
        replies: [
          "یک برنامه‌ی روزانه‌ی خوب سه بخش دارد: یک کار مهم، چند کار کوچک و یک زمان استراحت. صبح مهم‌ترین کار را انجام بده و بقیه را بر اساس انرژی‌ات بچین. برنامه‌ای که جا برای خراب‌شدن ندارد، اجرا نمی‌شود.",
        ],
      },
      {
        test: /(تمرکز|حواس|پرت)/i,
        replies: [
          "برای تمرکز، محیط را ساده کن و گوشی را دور بگذار. ۲۵ دقیقه کار و ۵ دقیقه استراحت را امتحان کن. قبل از شروع، فقط یک هدف بنویس؛ چند هدف هم‌زمان یعنی هیچ هدف.",
        ],
      },
      {
        test: /(ایده|خلاقیت|شروع)/i,
        replies: [
          "برای پیدا کردن ایده، اول مسئله را دقیق بنویس، بعد سه راه‌حل ساده پیشنهاد بده، حتی اگر بد باشند. ایده‌های اول معمولاً بهترین نیستند؛ مهم شروع کردن است. بعد بهترین را انتخاب و کوچک تست کن.",
        ],
      },
    ],
    jokes: [
      "گوریل به دوستش گفت: «برنامه‌نویسی یاد گرفتم.» دوستش پرسید: «چه زبانی؟» گفت: «زبان اشاره!» 🦍😄",
    ],
  },
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pick<T>(items: T[], seed: number): T {
  if (items.length === 0) throw new Error("pick() needs a non-empty array");
  return items[seed % items.length];
}

function personalityIntensity(role: LocalRoleInfo, base: number): number {
  const boost = role.personality.energy * 0.35 + role.personality.humor * 0.1;
  return Math.min(1, Math.max(0.3, base + boost));
}

function buildMeta(
  role: LocalRoleInfo,
  emotion: Emotion,
  animation: AnimationId,
  intensity: number,
) {
  return normalizeCharacterMeta(
    { emotion, animation, intensity },
    role.animations,
  );
}

function replyWith(
  role: LocalRoleInfo,
  reply: string,
  emotion: Emotion,
  animation: AnimationId,
  intensity = 0.8,
): ChatReply {
  return {
    reply,
    character: buildMeta(role, emotion, animation, intensity),
  };
}

function withDisclaimer(role: LocalRoleInfo, text: string): string {
  const content = CONTENT[role.profession];
  if (!content.disclaimer) return text;
  return `${text}\n\n${content.disclaimer}`;
}

/**
 * Local reply engine. It runs with zero network calls, which keeps the demo
 * usable without API keys and guarantees the character still reacts.
 */
export function generateLocalReply(
  role: LocalRoleInfo,
  message: string,
  history: ChatTurn[] = [],
): ChatReply {
  const raw = message.trim();
  const meta = getProfessionMeta(role.profession);
  const content = CONTENT[role.profession] ?? CONTENT.general;

  if (!raw) {
    return replyWith(
      role,
      "پیامت خالی بود! سؤالت را بنویس تا کمکت کنم.",
      "surprised",
      "surprised",
      0.6,
    );
  }

  const seed = hashString(`${raw}|${history.length}|${role.name}|${role.profession}`);
  const text = raw.toLowerCase();

  if (isSexualProfanity(raw)) {
    return {
      reply: "لطفاً ادب و احترام را رعایت کن! من دستیار محترمی هستم و با ادبیات توهین‌آمیز و رکیک کنار نمی‌آیم. 😠",
      character: {
        emotion: "offended",
        animation: "middle_finger",
        intensity: 1,
      },
    };
  }

  // Explicit character commands make live demos easy.
  if (/(برقص|رقص|dance)/i.test(text)) {
    return replyWith(
      role,
      pick(
        [
          "اینم رقص مخصوص گوریلای! 🕺 حالا بگو ببینم برای چی خوشحالیم؟",
          "با اجازه‌ی شما، چند قدم می‌رقصم! 🎶 موضوعی هست که دوست داری جدی‌تر بررسی کنیم؟",
        ],
        seed,
      ),
      "dancing",
      "dance",
      personalityIntensity(role, 0.55),
    );
  }

  if (/(جوک|خنده|بخند|بامزه|joke|haha|😂|🤣)/i.test(text)) {
    return replyWith(
      role,
      `${pick(content.jokes, seed)}\n\nحالا جدی: چه کاری هست که بتوانم برایت انجام دهم؟`,
      "laughing",
      "laughing",
      personalityIntensity(role, 0.5),
    );
  }

  // Only a pure greeting gets the greeting reply. "سلام، برای خواب چه کنم؟"
  // must fall through to the sleep topic instead of ignoring the question.
  if (/^[\s]*(سلام|درود|های|hi|hello)[\s!،.…]*$/i.test(raw)) {
    const warm =
      role.personality.friendliness > 0.75
        ? pick(
            [
              "خیلی خوشحالم که اومدی!",
              "سلام! چه خوب که هستی.",
              "سلام! روزت چطور پیش می‌ره؟",
            ],
            seed,
          )
        : "سلام.";
    return replyWith(
      role,
      `${role.greeting}\n\n${warm}`,
      "waving",
      "waving",
      personalityIntensity(role, 0.5),
    );
  }

  if (/(کی هستی|تو کی|خودت را معرفی|معرفی کن|اسمت چی)/i.test(raw)) {
    return replyWith(
      role,
      `من ${role.name} هستم؛ ${meta.label} گوریلای. ${role.tagline}. می‌توانم در ${meta.suggestions[0]?.replace(/؟$/, "") ?? "کارهای روزانه"} و موضوع‌های مرتبط کمک کنم.`,
      "happy",
      "happy",
      personalityIntensity(role, 0.55),
    );
  }

  if (/(ممنون|مرسی|سپاس|تشکر|دمت گرم|thanks)/i.test(text)) {
    return replyWith(
      role,
      pick(
        [
          "خواهش می‌کنم! اگر سؤال دیگری داری، همین‌جا هستم. 😊",
          "قابلی نداشت! خوشحالم که مفید بود.",
          "خواهش می‌کنم! هر وقت خواستی ادامه بدهیم.",
        ],
        seed,
      ),
      "happy",
      "happy",
      personalityIntensity(role, 0.5),
    );
  }

  if (/(خداحافظ|بای|فعلاً|خدانگهدار)/i.test(text)) {
    return replyWith(
      role,
      "خداحافظ! مراقب خودت باش و هر وقت خواستی برگرد. 👋",
      "waving",
      "waving",
      personalityIntensity(role, 0.5),
    );
  }

  if (/(غمگین|ناراحت|افسرده|تنها|گریه|دلگیر|بی‌حوصله|استرس|بدحال|مشکل دارم)/i.test(text)) {
    return replyWith(
      role,
      withDisclaimer(
        role,
        pick(
          [
            "متأسفم که این روزها سخت می‌گذرد. حس‌هایت مهم‌اند و لازم نیست همه‌چیز را تنهایی حمل کنی. بگو دقیقاً چه چیزی بیشتر از همه اذیتت می‌کند تا با هم یک قدم کوچک پیدا کنیم.",
            "می‌فهمم که شرایط سخت شده. اول یک نفس عمیق؛ لازم نیست همین الان همه‌چیز حل شود. یک کار کوچک که امروز کمی حالت را بهتر کند، با هم انتخاب کنیم؟",
            "شنیدن این حرف‌ها آسان نیست. اگر احساس خطر یا آسیب به خودت داری، همین حالا با یک فرد مورد اعتماد یا اورژانس اجتماعی تماس بگیر. من هم کنارم تا درباره‌ی قدم بعدی حرف بزنیم.",
          ],
          seed,
        ),
      ),
      "sad",
      "sad",
      personalityIntensity(role, 0.6),
    );
  }

  if (/(عصبانی|حرص|متنفر|کلافه|خشمگین|بی‌اعصاب)/i.test(text)) {
    return replyWith(
      role,
      "حق داری که کلافه باشی. بیا اول مسئله را دقیق کنیم و بعد فقط یک قدم عملی انتخاب کنیم؛ وقتی همه‌چیز با هم روی هم تلنبار شود، هیچ‌چیز قابل‌حل به نظر نمی‌رسد.",
      "sad",
      "sad",
      personalityIntensity(role, 0.6),
    );
  }

  if (/(واقعاً|واقعا|جدی|شوکه|تعجب|باورم نمی)/i.test(text)) {
    return replyWith(
      role,
      pick(
        [
          "بله، واقعاً! و اگر بخواهی همین موضوع را قدم‌به‌قدم باز می‌کنم.",
          "درست شنیدی! می‌خواهی جزئیاتش را با هم بررسی کنیم؟",
        ],
        seed,
      ),
      "surprised",
      "surprised",
      personalityIntensity(role, 0.55),
    );
  }

  // Topic-aware answers.
  for (const topic of content.topics) {
    if (topic.test.test(raw)) {
      const answer = pick(topic.replies, seed);
      const followUp =
        role.personality.friendliness > 0.6 ? `\n\n${pick(content.followUps, seed)}` : "";
      return replyWith(
        role,
        withDisclaimer(role, `${answer}${followUp}`),
        "thinking",
        "thinking",
        personalityIntensity(role, 0.5),
      );
    }
  }

  // Deterministic default answer.
  const tip = pick(content.tips, seed);
  const followUp =
    role.personality.friendliness > 0.55
      ? `\n\n${pick(content.followUps, seed)}`
      : "";
  const acknowledgment = pick(
    [
      "سؤال خوبی است.",
      "بگذار با هم نگاه کنیم.",
      "حتماً.",
      "خب،",
    ],
    seed,
  );

  const humorLine =
    role.personality.humor > 0.65
      ? `\n\n${pick(content.jokes, seed >> 3)}`
      : "";

  const reply = withDisclaimer(
    role,
    `${acknowledgment} ${tip}${followUp}${humorLine}`,
  );

  const fallback = deriveCharacterMeta(raw, reply, {
    animations: role.animations,
    character: {
      base: "gorilla",
      outfit: "none",
      accessories: [],
      personality: role.personality,
    },
  });

  return { reply, character: fallback };
}

export function buildRoleSystemPrompt(role: LocalRoleInfo): string {
  const animations = role.animations.join(", ");
  const extremeReminder = buildExtremeTraitReminder(role.personality);
  return [
    role.systemPrompt,
    "",
    buildPersonalityDirectives(role.personality),
    "",
    "دستورهای رفتار:",
    `- تو دستیار «${role.name}» با حرفه‌ی ${getProfessionMeta(role.profession).label} هستی.`,
    "- همیشه به زبان فارسی و کوتاه (۲ تا ۵ جمله) پاسخ بده.",
    "- درصدهای شخصیت بالا بر لحن عادی حرفه اولویت دارند (مثلاً اگر شوخ‌طبعی ۸۵٪ یا ۱۰۰٪ است، حتی اگر پزشک، حسابدار یا وکیل هستی باید حتماً با شوخ‌طبعی آشکار، طنازی و بیان بانمک پاسخ بدهی؛ فقط صحت علمی/عملی اطلاعات را حفظ کن).",
    "- هرگز ادعای قطعی در موضوع‌های پزشکی، حقوقی یا مالی نکن و در موارد لازم به متخصص ارجاع بده.",
    "",
    "خروجی تو باید فقط یک شیء JSON معتبر باشد با این شکل:",
    '{"reply":"متن پاسخ فارسی","character":{"emotion":"happy","animation":"happy","intensity":0.8}}',
    "",
    `emotion یکی از این مقادیر: ${Object.keys({
      neutral: 1,
      happy: 1,
      sad: 1,
      angry: 1,
      offended: 1,
      surprised: 1,
      playful: 1,
      thinking: 1,
      laughing: 1,
      dancing: 1,
      listening: 1,
      waving: 1,
      affectionate: 1,
    }).join(", ")}.`,
    `animation یکی از این مقادیر مجاز این نقش: ${animations}.`,
    "- هر وقت کاربر قربون‌صدقه رفت یا ابراز محبت و علاقه کرد (مثل عزیزم، فدات، قربونت برم، دوستت دارم، 😘، ❤️)، با گرمی پاسخ بده و حتماً emotion را affectionate و animation را kiss_heart بگذار.",
    "- اگر کاربر فحش جنسی یا الفاظ رکیک جنسی فرستاد، قاطع و کوتاه تذکر بده که ادب را رعایت کند و حتماً emotion را offended و animation را middle_finger بگذار.",
    "intensity عددی بین ۰.۲ و ۱ است. از metadata برای هماهنگ‌کردن حالت گوریل استفاده کن، نه برای تغییر متن.",
    "اگر مطمئن نیستی، emotion را neutral و animation را idle بگذار.",
    ...(extremeReminder ? ["", extremeReminder] : []),
  ].join("\n");
}
