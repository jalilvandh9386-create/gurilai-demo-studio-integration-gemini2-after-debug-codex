# گوریلای (Gorilai)

یک وب‌اپلیکیشن دستیار هوشمند فارسی (RTL) با شخصیت گوریل پیکسلی زنده که با **Next.js 16 (App Router)**، **React 19**، **TypeScript** و **Tailwind CSS v4** ساخته شده است.  
همه‌ی دستیارها روی یک کاراکتر گوریل مشترک رندر می‌شوند و تنها **لباس، اکسسوری، درصدهای شخصیت، پرامپت سیستم و لیست انیمیشن‌های مجاز** تغییر می‌کند.

---

## فهرست مطالب

- [اجرای پروژه و خروجی نهایی](#اجرای-پروژه-و-خروجی-نهایی)
- [متغیرهای محیطی](#متغیرهای-محیطی)
- [ساختار کامل پروژه (Project Structure)](#ساختار-کامل-پروژه-project-structure)
- [شرح کامل هر بخش و فایل](#شرح-کامل-هر-بخش-و-فایل)
- [فلو کامل پروژه (Architecture & Data Flow)](#فلو-کامل-پروژه-architecture--data-flow)
- [ذخیره‌سازی در مرورگر (localStorage)](#ذخیره‌سازی-در-مرورگر-localstorage)
- [خروجی نهایی (Build Output) دقیقاً کجاست؟](#خروجی-نهایی-build-output-دقیقاً-کجاست)
- [لایه و ترتیب رندر کاراکتر گوریل](#لایه-و-ترتیب-رندر-کاراکتر-گوریل)
- [تنظیمات شخصیت و اثر روی هوش مصنوعی](#تنظیمات-شخصیت-و-اثر-روی-هوش-مصنوعی)
- [نکات مهم توسعه و دیپلوی](#نکات-مهم-توسعه-و-دیپلوی)

---

## اجرای پروژه و خروجی نهایی

> پیش‌نیاز: **Node.js 20+**

```bash
npm install
npm run dev       # اجرای سرور توسعه روی پورت 3000 و همه اینترفیس‌ها (0.0.0.0)
```

برای بیلد و اجرای نسخه نهایی (Production):

```bash
npm run build     # ساخت خروجی نهایی در پوشه .next/ و .next/standalone/
npm run start     # اجرای سرور تولیدی Next.js
npm run lint      # بررسی ESLint
```

آدرس صفحات اصلی برنامه:

| مسیر | فایل صفحه | توضیح |
| --- | --- | --- |
| `/` | `src/app/page.tsx` | صفحه گفتگوی اصلی با یک دستیار و کاراکتر گوریل زنده |
| `/room` | `src/app/room/page.tsx` | **ایجنت روم**: گفتگوی هم‌زمان با چند دستیار انتخابی |
| `/admin` | `src/app/admin/page.tsx` | **دستیارها و شخصی‌سازی**: ساخت/ویرایش دستیار، لباس، اکسسوری، شخصیت و تست انیمیشن |
| `POST /api/chat` | `src/app/api/chat/route.ts` | API ارتباط با مدل سازگار با OpenAI (حالت JSON و SSE Stream) |
| `404` | `src/app/not-found.tsx` | صفحه ۴۰۴ اختصاصی با گوریل در حال موز خوردن |

---

## متغیرهای محیطی

فایل نمونه: `.env.example`

```env
OPENAI_API_KEY=                          # اجباری برای دریافت پاسخ از هوش مصنوعی در /api/chat
OPENAI_MODEL=gpt-4o-mini                 # اختیاری (پیش‌فرض: gpt-4o-mini)
OPENAI_BASE_URL=https://api.openai.com/v1 # اختیاری (برای سرویس‌های سازگار با OpenAI)
```

> اگر `OPENAI_API_KEY` روی سرور تنظیم نشده باشد، مسیر `POST /api/chat` پاسخ خطای `HTTP 503` با کد `SERVICE_UNAVAILABLE` و پیام فارسی برمی‌گرداند و جزئیات خطا را به انگلیسی در لاگ سرور ثبت می‌کند.

---

## ساختار کامل پروژه (Project Structure)

```text
.
├── package.json                       # اسکریپت‌ها و وابستگی‌ها (Next 16.3.4, React 19.2.8, Tailwind v4)
├── next.config.ts                     # تنظیم output: "standalone" و allowedDevOrigins برای تست روی گوشی/شبکه
├── tsconfig.json                      # تنظیمات TypeScript و alias مسیر @/* -> ./src/*
├── postcss.config.mjs                 # تنظیم PostCSS برای Tailwind v4
├── eslint.config.mjs                  # تنظیمات ESLint
├── .env.example                       # نمونه متغیرهای محیطی OpenAI
├── AGENTS.md / CLAUDE.md              # راهنمای قوانین نسخه جدید Next.js
├── README.md                          # همین مستندات کامل
├── README-GORILAI.md                  # مستندات قدیمی‌تر انگلیسی
│
├── public/
│   └── assets/
│       └── aistudio/                  # تصاویر پس‌زمینه استوایی برای ۴ بازه زمانی (دسکتاپ و موبایل) و تصاویر مرجع
│           ├── morning-laptop_*.jpeg
│           ├── morning-mobile_*.jpg
│           ├── noon-laptop_*.jpeg
│           ├── noon-mobile_*.jpeg
│           ├── after-noon-laptop_*.png
│           ├── after-noon-mobile_*.jpg
│           ├── night-mobile_*.jpeg    # نسخه عریض شب (دسکتاپ)
│           └── night-mobile_*.jpg     # نسخه عمودی شب (موبایل)
│
└── src/
    ├── app/                           # لایه Routing و API (Next.js App Router)
    │   ├── layout.tsx                 # پوسته اصلی RTL/fa، فونت Vazirmatn و Providerها
    │   ├── globals.css                # توکن‌های رنگ ۴ تم، استایل گلس/بلور، انیمیشن آیکون‌ها، موج و باران جشن
    │   ├── page.tsx                   # صفحه گفتگو (/)
    │   ├── room/
    │   │   └── page.tsx               # صفحه ایجنت روم (/room)
    │   ├── admin/
    │   │   └── page.tsx               # صفحه دستیارها و شخصی‌سازی (/admin)
    │   ├── not-found.tsx              # صفحه ۴۰۴ اختصاصی (گوریل موزخور)
    │   └── api/
    │       └── chat/
    │           └── route.ts           # Endpoint هوش مصنوعی (POST /api/chat — JSON و SSE Stream)
    │
    ├── components/
    │   └── gorilai/                   # کامپوننت‌های UI و تعاملی
    │       ├── AppHeader.tsx          # هدر مشترک، ناوبری، انتخابگر تم زمانی (خودکار/صبح/ظهر/بعدازظهر/شب)
    │       ├── TropicalBackdrop.tsx   # لایه پس‌زمینه تصویری واکنش‌گرا بر اساس تم و اندازه صفحه
    │       ├── OceanWaveTransition.tsx # ترنزیشن موج دریا بین صفحات + پخش صدای موج
    │       ├── CelebrationRain.tsx    # افکت کلیک روی گوریل: باران موز (بیشتر)، نارگیل، ستاره و قلب
    │       ├── GorillaStage.tsx       # wrapper کنترل‌کننده <canvas> کاراکتر گوریل بدون رندر فریم در React
    │       ├── AnimatedIcons.tsx      # آیکون‌های انیمیشنی و دکمه‌های واکنشی (شبیه تلگرام) + قلب و اکولایزر
    │       ├── ChatWorkspace.tsx      # فضای کامل صفحه گفتگو (/)
    │       ├── AgentRoomWorkspace.tsx # فضای کامل ایجنت روم (/room) با چند گوریل پین‌شده
    │       └── AdminWorkspace.tsx     # فضای کامل مدیریت و شخصی‌سازی دستیارها (/admin) با پیش‌نمایش ثابت موبایل
    │
    └── lib/
        └── gorilai/                   # منطق هسته، کاراکتر، هوش مصنوعی و مدیریت وضعیت
            ├── types.ts               # انواع مشترک کل پروژه (RoleConfig, AnimationId, OutfitId, ...)
            ├── roles/
            │   ├── presets.ts         # اطلاعات ۹ حرفه، ۵ دستیار پیش‌فرض و تابع createRoleDraft
            │   └── store.tsx          # RoleProvider، مدیریت CRUD و همگام‌سازی با localStorage
            ├── environment/
            │   ├── timePeriod.ts      # تعریف ۴ بازه زمانی، مسیر تصاویر، محاسبه ساعت سیستم و تایمر مرز زمان
            │   └── themeStore.tsx     # ThemeProvider، ذخیره حالت تم و اعمال data-time-period روی <html>
            ├── audio/
            │   └── soundEngine.ts     # تولید افکت صوتی موج دریا و جشن/رقص با Web Audio API
            ├── animation/
            │   └── registry.ts        # تعریف ۱۶ انیمیشن (duration, loop, priority, transition, sample)
            ├── chat/
            │   ├── personality.ts     # ترجمه ۶ نوار شخصیت به دستورهای رفتاری AI، یادآوری درصدهای شدید و temperature
            │   ├── emotion.ts         # نگاشت احساس↔انیمیشن، تشخیص پیام محبت‌آمیز، فحش جنسی و اعتبارسنجی metadata
            │   └── localEngine.ts     # ساخت System Prompt نهایی دستیار (buildRoleSystemPrompt) و نرمال‌سازی نقش
            └── character/
                ├── pixmap.ts          # موتور رستر نرم‌افزاری (پیکسل، بیضی، کپسول و...) روی ImageData
                ├── skeleton.ts        # اسکلت مشترک گوریل، ابعاد 192×192 و ترکیب/میان‌یابی Poseها
                ├── renderer.ts        # رسم بدن، چهره، دست‌ها، لایه‌بندی لباس/اکسسوری و افکت‌ها
                ├── controller.ts      # حلقه requestAnimationFrame با هدف 30fps، تغییر صحنه، چشمک زدن و lazy load
                ├── outfits/
                │   ├── index.ts       # فهرست ۱۱ پوشش (OUTFIT_META / OUTFIT_LIST) و لودر تنبل (lazy import)
                │   ├── shared.ts      # ابزار مشترک رسم بدن و آستین لباس‌ها
                │   └── draw/          # ۱۰ ماژول رسم لباس:
                │       ├── doctor.ts
                │       ├── accountant.ts
                │       ├── programmer.ts
                │       ├── teacher.ts
                │       ├── hawaiian.ts
                │       ├── chef.ts
                │       ├── astronaut.ts
                │       ├── sport.ts
                │       ├── detective.ts
                │       └── royal.ts
                └── accessories/
                    ├── index.ts       # فهرست ۸ اکسسوری (ACCESSORY_META / ACCESSORY_LIST) و لودر تنبل
                    └── draw/          # ۸ ماژول رسم اکسسوری (با لایه back یا front):
                        ├── stethoscope.ts
                        ├── medical_badge.ts
                        ├── glasses.ts
                        ├── watch.ts
                        ├── headphones.ts
                        ├── laptop.ts
                        ├── book.ts
                        └── calculator.ts
```

---

## شرح کامل هر بخش و فایل

### ۱. لایه `src/app/` (صفحات و API)
- **`layout.tsx`**: ترتیب ریشه‌ی Providerها در کل برنامه به این شکل است:
  `ThemeProvider` → `TropicalBackdrop` → `CelebrationProvider` → `OceanWaveProvider` → `RoleProvider` → `{children}`.
- **`globals.css`**: متغیرهای CSS برای ۴ تم (`morning`, `noon`, `afternoon`, `night`)، کلاس‌های `glass-panel` / `glass-soft` (با `-webkit-backdrop-filter` برای سازگاری موبایل)، کلاس `.mobile-no-blur` برای هدر/فوتر موبایل، و کی‌فریم‌های انیمیشن آیکون‌ها، موج دریا و باران موز/نارگیل.
- **`api/chat/route.ts`**:
  - ورودی: `{ message, role, history, stream }`
  - از `buildRoleSystemPrompt` و `buildExtremeTraitReminder` برای تزریق درصدهای شخصیت استفاده می‌کند.
  - `temperature` را با `computeOpenAITemperature` بر اساس خلاقیت، شوخ‌طبعی، انرژی و رسمیت تنظیم می‌کند.
  - اگر `stream: true` باشد، پاسخ را به‌صورت SSE (`partial` / `done` / `error`) برمی‌گرداند.
  - متادیتای `{ emotion, animation, intensity }` را اعتبارسنجی می‌کند و واکنش‌های خاص (محبت‌آمیز → بوس و قلب، فحش جنسی → اخم/واکنش تند، شوخ‌طبعی ≥ ۸۵٪ → ارتقای حالت خنثی به خندان/شوخ) را اعمال می‌کند.

### ۲. لایه `src/components/gorilai/` (رابط کاربری)
- **`ChatWorkspace.tsx`**: انتخاب دستیار، نمایش استیج بزرگ گوریل، پیشنهادهای شروع گفتگو، ارسال پیام، نمایش استریم پاسخ، واکنش زنده کاراکتر و دکمه‌های واکنش.
- **`AgentRoomWorkspace.tsx`**: امکان انتخاب هم‌زمان چند دستیار (پیش‌فرض یا ساخته‌شده توسط کاربر)، نوار پین‌شده‌ی گوریل‌ها بالای صفحه که هنگام اسکرول دیده می‌شود، و پرسیدن یک سوال مشترک از همه دستیارهای انتخابی.
- **`AdminWorkspace.tsx`**: جستجو/فیلتر دستیارها، ویرایش هویت، ۶ نوار شخصیت (با پیش‌نمایش دستور AI)، پرامپت سیستم، ۱۱ لباس، ۸ اکسسوری، انیمیشن‌های مجاز، پیش‌نمایش زنده (و نوار ثابت موبایل/تبلت که بیرون از لایه‌ی `backdrop-filter` رندر می‌شود تا روی گوشی واقعی قفل شود).
- **`GorillaStage.tsx`**: یک `canvas` به اندازه `192×192` با `image-rendering: pixelated` که از طریق `ref` فرمان‌های انیمیشن (`play`) را مستقیماً به `controller.ts` می‌دهد.
- **`OceanWaveTransition.tsx`**: کامپوننت `OceanLink` و هوک `useOceanWave` که هنگام جابه‌جایی بین تب‌ها، موج آبی دریا را از بالا به پایین همراه با صدای موج پخش می‌کند.
- **`CelebrationRain.tsx`**: با کلیک روی گوریل در هر صفحه، جشن موز/نارگیل/ستاره/قلب را روی کل صفحه پخش می‌کند.

### ۳. لایه `src/lib/gorilai/` (موتورها و منطق)
- **انیمیشن‌ها (`animation/registry.ts`) — ۱۶ عدد**:
  `idle`, `breathing`, `blinking`, `listening`, `thinking`, `eating_banana`, `kiss_heart`, `happy`, `dance`, `sad`, `laughing`, `angry`, `middle_finger`, `surprised`, `waving`, `tongue_out`.
- **حرفه‌ها (`roles/presets.ts`) — ۹ حرفه**:
  `doctor`, `accountant`, `programmer`, `teacher`, `fitness`, `lawyer`, `designer`, `marketing`, `general`.
- **دستیارهای پیش‌فرض (`PRESET_ROLES`) — ۵ عدد**:
  دستیار پزشکی (`preset-doctor`)، حسابداری (`preset-accountant`)، برنامه‌نویسی (`preset-programmer`)، آموزشی (`preset-teacher`) و گوریلای (`preset-general`).
- **لباس‌ها (`outfits/`) — ۱۱ حالت**:
  بدون لباس (`none`) + ۱۰ لباس طراحی‌شده در `outfits/draw/`.
- **اکسسوری‌ها (`accessories/`) — ۸ عدد**:
  گوشی پزشکی، کارت شناسایی پزشکی، عینک، ساعت، هدفون، لپ‌تاپ، کتاب، ماشین‌حساب.

---

## فلو کامل پروژه (Architecture & Data Flow)

```text
[1] باز شدن صفحه (layout.tsx)
      │
      ├─► ThemeProvider: خواندن حالت تم از localStorage یا ساعت سیستم (morning/noon/afternoon/night)
      │      └─► اعمال data-time-period روی <html> و رندر تصویر مناسب در TropicalBackdrop
      │
      ├─► RoleProvider: خواندن دستیارها و دستیار فعال از localStorage (یا بارگذاری ۵ preset)
      │
      └─► OceanWaveProvider + CelebrationProvider آماده برای ترنزیشن موج و باران جشن

[2] نمایش کاراکتر گوریل (GorillaStage -> controller.ts)
      │
      ├─► انتخاب outfit و accessories بر اساس RoleConfig
      ├─► بارگذاری تنبل (dynamic import) ماژول لباس/اکسسوری + کش شدن در حافظه
      └─► حلقه rAF (30fps): sample(animation) -> computeSkeleton(pose) -> renderCharacter -> putImageData

[3] ارسال پیام در گفتگو (/) یا ایجنت روم (/room)
      │
      ├─► کاربر پیام می‌نویسد (کاراکتر به حالت listening / thinking / eating می‌رود)
      ├─► ارسال POST /api/chat همراه با { message, role, history, stream: true }
      ├─► سرور (api/chat/route.ts):
      │      ├─► ساخت System Prompt با buildRoleSystemPrompt(role) + درصدهای شخصیت
      │      ├─► افزودن یادآوری نهایی (buildExtremeTraitReminder) نزدیک پیام کاربر برای درصدهای شدید
      │      ├─► محاسبه temperature بر اساس شخصیت و ارسال درخواست به OpenAI API
      │      └─► ارسال SSE (partial) و در پایان (done) همراه با metadata اعتبارسنجی‌شده
      └─► کلاینت:
             ├─► نمایش زنده متن پاسخ در حباب گفتگو
             ├─► اجرای انیمیشن متناسب با character.animation و intensity روی گوریل
             └─► بازگشت خودکار به idle پس از پایان زمان animationHoldMs

[4] ویرایش دستیار در /admin
      │
      └─► تغییر لباس/اکسسوری/شخصیت/انیمیشن
             ├─► آپدیت لحظه‌ای پیش‌نمایش گوریل (دسکتاپ + نوار ثابت موبایل)
             └─► با ذخیره: ثبت در RoleProvider و localStorage و استفاده مستقیم در / و /room
```

---

## ذخیره‌سازی در مرورگر (localStorage)

پروژه فعلاً دیتابیس سمت سرور ندارد و تمام تنظیمات کاربر در مرورگر ذخیره می‌شوند:

| کلید | محل تعریف | محتوا |
| --- | --- | --- |
| `gorilai.roles.v1` | `src/lib/gorilai/roles/store.tsx` | لیست دستیارهای پیش‌فرض و ساخته‌شده توسط کاربر |
| `gorilai.activeRole.v1` | `src/lib/gorilai/roles/store.tsx` | شناسه دستیار فعال در صفحه گفتگو (`/`) |
| `gorilai.themeMode.v1` | `src/lib/gorilai/environment/themeStore.tsx` | حالت تم (`auto`, `morning`, `noon`, `afternoon`, `night`) |
| `gorilai.roomAgents.v1` | `src/components/gorilai/AgentRoomWorkspace.tsx` | شناسه‌های دستیارهای انتخاب‌شده در ایجنت روم (`/room`) |

---

## خروجی نهایی (Build Output) دقیقاً کجاست؟

در `next.config.ts` گزینه `output: "standalone"` فعال است.

- **در حالت توسعه (`npm run dev`):**
  فقط کش و باندل موقت داخل پوشه **`.next/dev/`** ساخته می‌شود (خروجی نهایی Production نیست).

- **پس از اجرای `npm run build`:**
  1. **`.next/`** — کل خروجی بیلد Next.js (صفحات، باندل‌های JS/CSS، API Routeها و فایل‌های manifest).
  2. **`.next/standalone/`** — **خروجی کامل و مستقل Production** شامل `server.js` و حداقل فایل‌های `node_modules` مورد نیاز برای اجرا بدون نصب کل وابستگی‌ها.
  3. **`.next/static/`** — فایل‌های استاتیک کامپایل‌شده (JS/CSS/Chunkها).
  4. **`public/`** — تصاویر پس‌زمینه و فایل‌های عمومی.

### اجرای مستقیم خروجی `standalone` (برای دیپلوی روی سرور)
اگر می‌خواهید خروجی `standalone` را مستقل اجرا کنید، بعد از `npm run build` دو پوشه استاتیک را کنارش کپی کنید و `server.js` را اجرا کنید:

```bash
npm run build
cp -r .next/static .next/standalone/.next/static
cp -r public .next/standalone/public
node .next/standalone/server.js
```

> **نکته:** تمام کد منبع (سورس اصلی) پروژه داخل پوشه `src/` و فایل‌های تصویری داخل `public/assets/aistudio/` قرار دارند؛ پوشه `.next/` به‌صورت خودکار هنگام بیلد تولید می‌شود و نباید دستی ویرایش شود.

---

## لایه و ترتیب رندر کاراکتر گوریل

موتور رندر (`src/lib/gorilai/character/renderer.ts`) کاراکتر را در ترتیب لایه‌ای زیر روی بوم `192×192` می‌کشد:

```text
shadow
  → legs
  → torso
  → arms (حالت عادی)
  → outfit body (بدنه لباس)
  → back accessories (اکسسوری‌های پشت، مثل بند گوشی پزشکی)
  → head (سر و چهره)
  → raised arms (دست‌های بالاآمده جلو سر، مثل دست تکان دادن)
  → outfit sleeves + cuffs (آستین لباس‌ها هم‌جهت با استخوان دست)
  → hands
  → front accessories (عینک، هدفون، لپ‌تاپ و...)
  → effects (قلب، اشک، نت موسیقی، بخار و...)
```

---

## تنظیمات شخصیت و اثر روی هوش مصنوعی

در `src/lib/gorilai/chat/personality.ts` شش نوار شخصیت (`0` تا `100٪`) مستقیماً روی رفتار مدل اثر می‌گذارند:

1. **صمیمیت (`friendliness`)**
2. **شوخ‌طبعی (`humor`)**
3. **حرفه‌ای‌گری و رسمیت (`formality`)**
4. **انرژی (`energy`)**
5. **خلاقیت (`creativity`)**
6. **همدلی (`empathy`)**

در مقادیر شدید (`≥ ۷۵–۸۵٪` یا `≤ ۲۰–۲۵٪`):
- دستورهای اولویت‌دار در `System Prompt` اضافه می‌شوند تا بر لحن پیش‌فرض حرفه غلبه کنند.
- یک یادآوری کوتاه (`buildExtremeTraitReminder`) درست قبل از پیام کاربر ارسال می‌شود تا در گفتگوهای طولانی لحن مدل تغییر نکند.
- `temperature` مدل بین `0.25` تا `1.12` تنظیم می‌شود.
- برای `humor >= 85%` اگر مدل احساس خنثی برگرداند، انیمیشن به `laughing` یا `tongue_out` ارتقا می‌یابد.

---

## نکات مهم توسعه و دیپلوی

- **تست روی گوشی واقعی (Share Network / LAN):** در `next.config.ts` آدرس‌های شبکه محلی، `.local`، و دامنه‌های تونل/پیش‌نمایش در `allowedDevOrigins` اضافه شده‌اند تا فایل‌های `/_next/static/*` روی موبایل مسدود نشوند.
- **سازگاری بلور در موبایل:** کادرهای اصلی از کلاس `.glass-soft` با `-webkit-backdrop-filter` استفاده می‌کنند و از تودرتو کردن `backdrop-filter` پرهیز شده است تا هم بلور درست رندر شود و هم `position: fixed` روی گوشی از کار نیفتد.
- **افزودن لباس یا اکسسوری جدید:**
  - یک فایل رسم در `src/lib/gorilai/character/outfits/draw/` یا `accessories/draw/` بسازید.
  - شناسه‌اش را به `src/lib/gorilai/types.ts` اضافه کنید.
  - آن را در `index.ts` همان پوشه (`META` و `LOADERS`) ثبت کنید.
- **افزودن انیمیشن جدید:**
  - شناسه را به `AnimationId` در `src/lib/gorilai/types.ts` اضافه کنید.
  - تعریف و تابع `sample(t)` را در `src/lib/gorilai/animation/registry.ts` ثبت کنید.
