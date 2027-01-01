# گوریلای (Gurilai) — مستندات کامل پروژه، معماری، روت‌ها، تم دوم و اتصال به MariaDB

این سند مرجع کامل پروژه **گوریلای** است و تمام تغییرات انجام‌شده تا الان، معماری و فلوهای برنامه، وضعیت امنیت و عبور درخواست‌ها از **AI Gateway**، نقشه فایل‌ها و روت‌ها، راهنمای کامل ساخت و فعال‌سازی **تم دوم از روت پروژه** و راهنمای قدم‌به‌قدم اتصال به **MariaDB (WAMP)** را توضیح می‌دهد.

---

## ۱. خلاصه کارهای انجام‌شده تا الان

1. **معماری سه‌لایه MVP بدون نیاز به Redis:**
   - جداسازی کامل رابط کاربری (`gurilai-demo`)، بک‌اند مستقل (`services/backend`)، فایروال هوش مصنوعی (`services/ai-gateway`) و دیتابیس **MariaDB** (`database/mariadb`).
2. **ورود واقعی با دیتابیس و حذف کامل کاربر تستی:**
   - مسیر قدیمی `/api/auth/dev-otp` به‌طور کامل غیرفعال شده است (پاسخ `410 Gone`).
   - در `OtpAuthModal.tsx` و `gatewayRelay.ts` هیچ نشست آزمایشی یا توکن `dev_otp_*` پذیرفته نمی‌شود.
   - تمام کاربران باید از طریق `services/backend` (کاوه‌نگار واقعی در `live` یا کد توسعه سرور در `dev`) احراز هویت شده و در جدول `users` و `user_token_wallets` در MariaDB ثبت شوند.
3. **حذف کامل `localStorage` و `sessionStorage`:**
   - در کل `gurilai-demo/src`، `gurilai-demo/packages` و `services/` هیچ فراخوانی فعالی از `localStorage` یا `sessionStorage` وجود ندارد.
   - تمام ترجیحات کاربر، دستیارها، کاراکترها، گفتگوها، کیف پول، تنظیمات سیستم و لیست/انتخاب تم دوم در MariaDB ذخیره می‌شوند و توکن نشست در مرورگر فقط در حافظه موقت React (`in-memory`) نگه داشته می‌شود.
4. **مدیریت کامل ادمین‌ها از داخل پنل ادمین + اسکریپت CLI:**
   - ورود دوحالته در `/admin/dashboard`: **موبایل + رمز ادمین (ذخیره‌شده با `scrypt` در MariaDB)** و **رمز مستر سرور (`ADMIN_PASSCODE`)**.
   - اضافه شدن فرم مستقیم **«ساخت / ارتقای ادمین»** در تب «کاربران و توکن‌ها» (`POST /api/v1/admin/users`) برای ساخت کاربر ادمین جدید یا ارتقای مستقیم کاربر موجود با شماره موبایل + نام + سهمیه اختیاری + رمز قوی (با دکمه نمایش/مخفی رمز).
   - تغییر نقش و بازنشانی رمز کاربران موجود (`PATCH /api/v1/admin/users/:id/role` و `POST /api/v1/admin/users/:id/admin-password`) با هش `scrypt`، جلوگیری از تنزل نقش خود یا بی‌ادمین ماندن سیستم، و لغو فوری نشست‌های قبلی.
   - وجود اسکریپت کمکی `npm run set-admin` در `services/backend` برای تنظیم رمز هش‌شده ادمین از طریق خط فرمان.
5. **سیستم کامل تم / رابط کاربری دوم (UI Switcher) از روت پروژه:**
   - اسکنر امن پوشه‌های روت پروژه و پوشه `themes/` (`services/backend/src/modules/ui/themeScanner.ts`).
   - ثبت، به‌روزرسانی و فعال‌سازی زنده تم دوم در MariaDB از داخل تب **«AI Gateway و تنظیمات»** در `/admin/dashboard`.
   - سرو امن فایل‌های استاتیک تم ثبت‌شده از طریق بک‌اند (`/api/v1/ui/themes/:id/*`) و پروکسی هم‌مبدأ Next.js (`/api/themes/[id]/[[...asset]]`).
   - کامپوننت `ActiveUiGate.tsx` در `layout.tsx` که تم فعال را از دیتابیس می‌خواند و به‌صورت زنده در کل سایت نمایش می‌دهد، در حالی که مسیرهای `/admin/dashboard` و `/admin/character-studio` همیشه باز می‌مانند تا ادمین هرگز قفل نشود.
6. **عبور درخواست‌های هوش مصنوعی پنل ادمین، استودیو و چت از AI Gateway:**
   - روت‌های `/api/v1/studio/ai/completions`، `/api/v1/studio/ai/character-interpret` و `/api/v1/studio/ai/reaction` در بک‌اند اضافه شده‌اند تا تمام فراخوانی‌های هوش مصنوعی استودیو (لباس، اکسسوری، پس‌زمینه، حرکت، VFX، ساخت کاراکتر با پرامپت و واکنش‌های زنده) از **AI Gateway** امضاشده (`HMAC-SHA256`) عبور کنند.
   - امکان تنظیم جداگانه پروایدر و مدل **چت** (`default_ai_provider` / `default_ai_model`) و **ساخت گوریل/کاراکتر** (`character_ai_provider` / `character_ai_model`)، کنترل پروایدرهای مجاز (`allowed_providers_json`)، کلید توقف اضطراری (`ai_kill_switch`) و سقف مصرف روزانه/ماهانه/کل در پنل ادمین.
7. **مدیریت دستیارها و کاراکترهای ذخیره‌شده در دیتابیس:**
   - مشاهده همه دستیارهای پیش‌فرض و ساخته‌شده توسط کاربران در پنل ادمین (`GET /api/v1/admin/agents`) به‌همراه سازنده و تصویر کاراکتر متصل.
   - امکان مشاهده پیام‌های هر گفتگو (`GET /api/v1/admin/conversations/:id/messages`).
   - اتاق پرو تعاملی در بخش «۰۴ · ظاهر و اکسسوری‌ها» (`FittingRoomPreview.tsx`) با پرده قرمز متحرک، افکت صوتی و ریسپانسیو موبایل و تبلت (بدون دست‌کاری کارت‌های پیش‌نمایش `WardrobeItemThumb.tsx`).

---

## ۲. امنیت پنل ادمین و AI Gateway (آیا کسی می‌تواند نفوذ کند یا مدل را عوض کند؟)

### مسیر درخواست‌های هوش مصنوعی از پنل ادمین
وقتی با حساب واقعی ادمین (ذخیره‌شده در MariaDB) یا توکن معتبر `ADMIN_PASSCODE` از `/admin/dashboard` یا `/admin/character-studio` درخواست هوش مصنوعی ارسال می‌شود:

```text
پنل ادمین / استودیو (Next.js)
  └─ POST /api/ai/*
       └─ authorizeStudioAiRequest()  (بررسی مبدا Same-Origin + Rate Limit + رد کامل dev_otp_ + تایید Bearer در بک‌اند)
            └─ buildGatewayTransport() -> POST http://127.0.0.1:4000/api/v1/studio/ai/completions
                 └─ requireAdmin (بررسی هش نشست SHA-256 و role === 'admin' در MariaDB یا HMAC رمز مستر)
                      └─ بررسی ai_kill_switch + Rate Limit در MariaDB (۶۰ درخواست/دقیقه)
                           └─ resolvePolicyForStudio() (تطابق با allowed_providers_json و allowed_models_json)
                                └─ امضای HMAC-SHA256 + Timestamp + Nonce
                                     └─ POST http://127.0.0.1:4100/v1/chat/completions (services/ai-gateway)
                                          └─ لیست سفید AI_ALLOWED_MODELS + بررسی تطابق پروایدر/مدل + Bulkhead
                                               └─ OpenAI / Google Gemini
```

### آیا کاربر عادی یا مهاجم می‌تواند مدل را دست‌کاری کند؟
- **در چت (`POST /api/v1/chats/send`):** خیر. هیچ پارامتر `model` یا `provider` از کلاینت خوانده نمی‌شود؛ سرور همیشه مدل را از `system_settings` (یا `model_override` ثبت‌شده توسط ادمین در جدول `agents`) می‌خواند.
- **در ساخت گوریل توسط کاربر (`POST /api/v1/characters/generate` و `/api/v1/studio/ai/character-interpret`):** خیر. در خط ۲۴۴ `studio.routes.ts` صراحتاً برای کاربران عادی مقدار ارسالی `model` نادیده گرفته می‌شود (`const requestedModel = isRegularUser ? undefined : parsed.data.model;`) و فقط `character_ai_provider` / `character_ai_model` ثبت‌شده در MariaDB اعمال می‌شود.
- **در پنل ادمین (`POST /api/v1/studio/ai/completions`):** فقط ادمین احراز هویت‌شده اجازه ارسال نام مدل را دارد و آن هم **فقط در محدوده لیست سفید** دوگانه:
  1. `allowed_providers_json` و `allowed_models_json` در دیتابیس **MariaDB** (`system_settings`).
  2. `AI_ALLOWED_MODELS` در فایل `services/ai-gateway/.env`.
  اگر مدلی خارج از این لیست باشد یا با پروایدر هم‌خوانی نداشته باشد (مثلاً مدل `gemini-*` با `openai`)، درخواست با `403` / `PROVIDER_MODEL_MISMATCH` رد می‌شود.
- **نکته مهم درباره امنیت در استقرار واقعی:**
  - سرویس `services/ai-gateway` فقط روی `127.0.0.1:4100` بسته است و کلیدهای `OPENAI_API_KEY` و `GEMINI_API_KEY` فقط در همان سرویس نگهداری می‌شوند.
  - در حالت پیش‌نمایش بدون بک‌اند (Standalone Preview)، `gatewayRelay.ts` یک مسیر `local_preview` فقط برای کوکی امضاشده محلی ادمین دارد؛ **در استقرار واقعی، حتماً `services/backend` و `services/ai-gateway` را فعال کنید و متغیرهای کلید AI را فقط در `services/ai-gateway/.env` قرار دهید** تا هیچ کلید یا مسیر محلی خارج از گیت‌وی باقی نماند.
  - همچنین توکن `adm_` (مستر سرور) در صورت تغییر `ADMIN_PASSCODE` یا `SESSION_SECRET` بلافاصله بی‌اعتبار می‌شود و برای مدیریت روزمره توصیه می‌شود از **حساب ادمین دیتابیس (موبایل + رمز قوی scrypt)** استفاده کنید تا امکان لغو آنی نشست از جدول `sessions` وجود داشته باشد.

---

## ۳. معماری کلی و فلوهای برنامه

```text
┌──────────────────────────────────────────────────────────────────────┐
│  مرورگر / کلاینت (هر UI متصل: اصلی Next.js | تم دوم | موبایل)       │
│  پیش‌فرض: gurilai-demo (Next.js 16 — Port 3000)                      │
│  • ActiveUiGate -> GET /api/backend/ui/config                        │
│  • پروکسی هم‌مبدأ API: /api/backend/[...path]                        │
│  • پروکسی امن تم دوم: /api/themes/[id]/[[...asset]]                  │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ HTTP / JSON + Authorization: Bearer <token>
                                ▼
┌──────────────────────────────────────────────────────────────────────┐
│  services/backend (Express 4 + TypeScript — Port 4000)               │
│  • API مستقل از UI (/api/v1/*)                                       │
│  • احراز هویت واقعی OTP + ورود ادمین (scrypt یا ADMIN_PASSCODE)      │
│  • نشست‌های هش‌شده SHA-256 + Rate Limiter روی MariaDB (بدون Redis)   │
│  • کیف پول توکن اتمی (reserve -> call AI -> commit / refund)         │
│  • اسکنر و سروکننده امن تم‌های روت پروژه (/api/v1/ui/themes/:id/*)   │
│  • مدیریت کاربران، دستیارها، کاراکترها، گفتگوها، تنظیمات و لاگ‌ها    │
└───────────────┬──────────────────────────────────┬───────────────────┘
                │ SQL پارامتری (mysql2 pool)        │ HMAC-SHA256 + Timestamp + Nonce
                ▼                                   ▼
┌───────────────────────────────┐  ┌───────────────────────────────────┐
│  MariaDB / WAMP (Port 3306)   │  │  services/ai-gateway (Port 4100)  │
│  دیتابیس: gurilai_mvp          │  │  بسته روی 127.0.0.1 فقط          │
│  ۱۴ جدول InnoDB + utf8mb4     │  │  • تنها لایه دارای کلیدهای AI     │
└───────────────────────────────┘  │  • لیست سفید مدل و تطابق پروایدر  │
                                   │  • سقف ورودی/خروجی و Bulkhead     │
                                   └────────────────┬──────────────────┘
                                                    ▼
                                         [ OpenAI / Google Gemini ]
```

### فلوهای اصلی برنامه

1. **ورود واقعی کاربر (OTP):**
   - `OtpAuthModal` → `POST /api/backend/auth/otp/request` → بک‌اند شماره ایران را نرمال‌سازی می‌کند، Rate Limit در MariaDB را چک می‌کند، کد ۶ رقمی هش‌شده (`HMAC-SHA256`) در `otp_codes` ذخیره می‌کند و از کاوه‌نگار ارسال می‌کند (در `KAVENEGAR_MODE=dev` مقدار `devCode` از خود سرور برمی‌گردد).
   - کاربر کد را می‌زند → `POST /api/backend/auth/otp/verify` → ایجاد/به‌روزرسانی رکورد در `users` و کیف پول در `user_token_wallets`، ایجاد نشست هش‌شده در `sessions` و نگهداری توکن فقط در حافظه React.
   - اگر `services/backend` یا MariaDB قطع باشد، ورود انجام نمی‌شود و پیام خطای شفاف نمایش داده می‌شود.

2. **ورود ادمین (`/admin/dashboard`):**
   - حالت ۱ (**موبایل + رمز ادمین**): `POST /api/v1/auth/admin-login` با `{ phone, password }` → بررسی `role = 'admin'`، `is_active = 1`، تایید رمز با `scrypt` و `timingSafeEqual` → صدور نشست در `sessions` و ثبت لاگ در `admin_audit_logs`.
   - حالت ۲ (**رمز مستر سرور**): `{ passcode }` → تطابق با `ADMIN_PASSCODE` و صدور توکن امضاشده `adm_*` (برای راه‌اندازی اولیه قبل از ساخت ادمین در دیتابیس).

3. **ساخت یا ارتقای ادمین از داخل پنل:**
   - پنل ادمین → تب «کاربران و توکن‌ها» → فرم **«ساخت / ارتقای ادمین»** → `POST /api/v1/admin/users` (یا دکمه **«تبدیل به ادمین»** روی ردیف کاربر → `PATCH /api/v1/admin/users/:id/role`).
   - در یک تراکنش دیتابیس (`withTransaction`)، کاربر ثبت یا ارتقا می‌یابد، رمز با `scrypt` هش می‌شود، کیف پول توکن ساخته می‌شود و لاگ در `admin_audit_logs` ثبت می‌شود.

4. **چت با دستیار (`/api/v1/chats/send`):**
   - بررسی نشست → `ai_kill_switch` → Rate Limit → خواندن `default_ai_provider` / `default_ai_model` از MariaDB → رزرو اتمی توکن (`SELECT ... FOR UPDATE`) → فراخوانی AI Gateway → ذخیره پیام در `messages` و لاگ در `ai_gateway_logs` → تسویه (`commit`) یا بازپرداخت (`refund`).

5. **استودیوی ساخت کاراکتر و دستیار:**
   - ادمین در `/admin/dashboard` (تب استودیو) یا `/admin/character-studio` → `/api/ai/*` → `gatewayRelay` → `/api/v1/studio/ai/completions` → AI Gateway.
   - کاربر عادی در `UserCharacterCreatorModal` → `/api/v1/studio/ai/character-interpret` (یا `/api/v1/characters/generate`) → مدل قفل‌شده روی `character_ai_provider` / `character_ai_model` + رزرو/کسر واقعی از کیف پول توکن.

6. **کشف، ثبت و فعال‌سازی تم دوم:**
   - کاربر پوشه تم را در روت پروژه (همراه `gurilai-theme.json`) یا در `themes/<name>/` قرار می‌دهد.
   - ادمین در `/admin/dashboard` → تب «AI Gateway و تنظیمات» → **«اسکن روت پروژه»** (`GET /api/v1/admin/themes/scan`).
   - با کلیک روی **«ثبت در دیتابیس»** یا **«ثبت و فعال‌سازی»** (`POST /api/v1/admin/themes/register`) اطلاعات تم در `system_settings` (`ui_registry_json` و `active_ui_id`) ذخیره و کش تنظیمات باطل می‌شود.
   - در بازدید کاربران از صفحات غیرمدیریتی، `ActiveUiGate.tsx` مقدار `GET /api/backend/ui/config` را می‌خواند و تم فعال را درون `iframe` سندباکس‌شده با پارامتر `?api=/api/backend` باز می‌کند.

---

## ۴. ساختار کامل پوشه‌ها و فایل‌ها

### ریشه پروژه (`/`)

| مسیر | توضیح |
|---|---|
| `package.json` | اسکریپت‌های workspace ریشه (ارجاع به `gurilai-demo`). |
| `.env.example` | نمونه متغیرهای محیطی سطح ریشه. |
| `README.md` | همین مستندات جامع پروژه. |
| `ARCHITECTURE_MVP.md` | خلاصه معماری سه‌لایه MVP. |
| `themes/README.md` | راهنمای کوتاه قرار دادن و اتصال تم دوم در پوشه `themes/` یا روت پروژه. |
| `public/assets/aistudio/` | دارایی‌های تصویری مرجع پروژه. |

### دیتابیس (`database/mariadb/`)

| فایل | توضیح |
|---|---|
| `schema.sql` | تعریف دیتابیس `gurilai_mvp` (InnoDB / `utf8mb4_unicode_ci`) و هر **۱۴ جدول**. |
| `seed.sql` | داده‌های اولیه امن برای اجرای مجدد (`base-gorilla`، دستیارهای پیش‌فرض و تنظیمات پیش‌فرض `system_settings`). |
| `migrations/001_admin_password_and_providers.sql` | مهاجرت غیرتخریبی برای دیتابیس‌های قبلی: افزودن `admin_password_hash` و کلیدهای پروایدر/مدل. |

### سرویس فایروال هوش مصنوعی (`services/ai-gateway/`)

| فایل | توضیح |
|---|---|
| `src/server.ts` | سرور Express روی `127.0.0.1:4100`؛ `/health` و `POST /v1/chat/completions`. |
| `src/config.ts` | خواندن کلیدهای OpenAI/Gemini، `AI_ALLOWED_MODELS` و سقف‌های کاراکتر/توکن/هم‌زمانی. |
| `src/auth.ts` | بررسی امضای `HMAC-SHA256` روی `rawBody`، پنجره زمانی و `nonce` یک‌بارمصرف. |
| `src/bulkhead.ts` | محدودکننده هم‌زمانی (`ConcurrencyBulkhead`) برای جلوگیری از سرریز شدن سرویس. |
| `src/providers.ts` | اتصال واقعی به OpenAI و Google Gemini و کنترل تطابق پروایدر با مدل. |
| `src/pricing.ts` | محاسبه هزینه مصرف توکن (`costUsd`). |

### سرویس بک‌اند مستقل (`services/backend/`)

| فایل | توضیح |
|---|---|
| `src/server.ts` | نقطه ورود Express 4 روی پورت `4000`؛ CORS محدود، هدرهای امنیتی، `/health` و اتصال همه روترهای `/api/v1/*`. |
| `src/config/env.ts` | اعتبارسنجی متغیرهای محیطی دیتابیس، امنیت، کاوه‌نگار و AI Gateway. |
| `src/db/pool.ts` | استخر اتصال `mysql2`، تابع `withTransaction`، بررسی سلامت و پاک‌سازی دوره‌ای جدول‌های موقت. |
| `src/db/rateLimiter.ts` | Rate Limiter اتمی روی جدول `rate_limits` (بدون Redis). |
| `src/db/settings.ts` | خواندن و کش تنظیمات پویا از `system_settings` با تابع `invalidateSettingsCache()`. |
| `src/middleware/auth.middleware.ts` | میدل‌ورهای `requireAuth`، `requireAdmin`، `requireAuthenticatedActor` و `optionalAuth`. |
| `src/scripts/set-admin.ts` | اسکریپت CLI (`npm run set-admin`) برای تعیین/بازنشانی رمز هش‌شده `scrypt` یک ادمین در MariaDB. |
| `src/modules/auth/` | `password.ts` (`scrypt` + اعتبارسنجی قدرت رمز)، `kavenegar.ts`، `auth.service.ts` و `auth.routes.ts`. |
| `src/modules/tokens/token.service.ts` | کیف پول توکن اتمی (`reserveTokens` / `commitTokens` / `refundTokens` / `adminAdjustWallet`). |
| `src/modules/gateway-client/gatewayClient.ts` | امضای `HMAC-SHA256` و ارسال درخواست از بک‌اند به `services/ai-gateway`. |
| `src/modules/studio/studio.routes.ts` | رله امن درخواست‌های هوش مصنوعی استودیو، کاراکتر و واکنش‌ها به AI Gateway با اعمال سیاست مدل و کیف پول. |
| `src/modules/agents/agents.routes.ts` | CRUD دستیارهای پیش‌فرض و خصوصی کاربران. |
| `src/modules/chats/chats.routes.ts` | فهرست گفتگوها/پیام‌ها و ارسال پیام چت متصل به AI Gateway و کیف پول. |
| `src/modules/characters/characters.routes.ts` | CRUD کاراکترها و `POST /generate` با پروایدر/مدل اختصاصی کاراکتر. |
| `src/modules/preferences/preferences.routes.ts` | ذخیره و خواندن ترجیحات کاربر در جدول `user_preferences`. |
| `src/modules/ui/themeScanner.ts` | اسکنر امن پوشه‌های تم در روت پروژه و `themes/`، بررسی `path.sep`، مسدودسازی دات‌فایل/symlink و allowlist پسوند/MIME. |
| `src/modules/ui/ui.routes.ts` | `GET /config` و سرو امن فایل‌های استاتیک تم ثبت‌شده (`GET /themes/:id` و `GET /themes/:id/*`). |
| `src/modules/admin/admin.routes.ts` | تمام APIهای پنل ادمین: آمار، کاربران، ساخت/ارتقای ادمین (`POST /users`)، نقش/رمز، کیف پول، دستیارها/کاراکترها، گفتگوها/پیام‌ها، لاگ گیت‌وی، تنظیمات، اسکن/ثبت/فعال‌سازی تم‌ها و audit logs. |

### کلاینت وب (`gurilai-demo/`)

#### صفحات و API Routeهای Next.js (`gurilai-demo/src/app/`)

| مسیر | توضیح |
|---|---|
| `layout.tsx` | ریشه اپ؛ رپ کردن کل برنامه داخل `ThemeProvider`، `SessionProvider`، `RoleProvider` و **`ActiveUiGate`**. |
| `page.tsx`, `assistants/page.tsx`, `room/page.tsx` | صفحه اصلی چت، کشف دستیارها و اتاق چنددستیاری. |
| `admin/page.tsx`, `admin/dashboard/page.tsx`, `admin/character-studio/page.tsx` | پنل مدیریت دستیارها، **پنل ادمین جامع** و استودیوی مستقل کاراکتر (همیشه خارج از فیلتر `ActiveUiGate`). |
| `api/backend/[...path]/route.ts` | پروکسی هم‌مبدأ Next.js به `services/backend/api/v1/*`. |
| `api/themes/[id]/[[...asset]]/route.ts` | پروکسی هم‌مبدأ برای سرو فایل‌های تم دوم ثبت‌شده از `/api/v1/ui/themes/:id/*`. |
| `api/auth/dev-otp/route.ts` | **غیرفعال شده (`410 Gone`)**؛ فقط برای رد ورود آزمایشی. |
| `api/admin/auth/route.ts` | احراز هویت محلی استودیو (فقط در نبود بک‌اند). |
| `api/chat/route.ts` | مسیر چت در حالت standalone/local. |
| `api/ai/*` (`accessories`, `all`, `background`, `clothing`, `generate-asset`, `interpret`, `message-reaction`, `motion`, `objects`, `plan-manifest`, `typing-reaction`, `vfx`) | مسیرهای هوش مصنوعی استودیو و واکنش‌ها؛ از طریق `gatewayRelay.ts` به `services/backend` و `services/ai-gateway` متصل می‌شوند. |
| `api/characters/*`, `api/models`, `api/usage/*`, `api/health` | مسیرهای کمکی مدیریت کاراکتر، مدل‌ها، آمار مصرف و سلامت. |

#### کامپوننت‌ها و کتابخانه‌های کلیدی (`gurilai-demo/src/`)

| مسیر | توضیح |
|---|---|
| `components/gorilai/ActiveUiGate.tsx` | بررسی `GET /api/backend/ui/config` و نمایش تم دوم فعال در `iframe` سندباکس‌شده (با دور زدن مسیرهای ادمین). |
| `components/gorilai/AdminDashboardWorkspace.tsx` | پنل ادمین جامع شامل فرم **ساخت/ارتقای ادمین**، دکمه **تبدیل به ادمین**، پنل **اسکن و فعال‌سازی تم دوم از روت پروژه**، تنظیمات پروایدر/مدل/سقف‌ها و مشاهده گفتگوها و کاراکترها. |
| `components/gorilai/OtpAuthModal.tsx` | فرم ورود واقعی با شماره موبایل و کد ۶ رقمی (بدون هیچ fallback تستی). |
| `components/gorilai/FittingRoomPreview.tsx` | صحنه اتاق پرو تعاملی با پرده قرمز متحرک در تب «۰۴ · ظاهر و اکسسوری‌ها». |
| `components/gorilai/WardrobeItemThumb.tsx` | کارت پیش‌نمایش لباس‌ها و اکسسوری‌ها بر پایه رندر دقیق PixiJS. |
| `lib/api/backendClient.ts` | کلاینت تایپ‌شده ارتباط با `/api/backend` (شامل تایپ‌های `RegisteredUi`، `UiMode` و `DiscoveredTheme`). |
| `lib/studio-server/gatewayRelay.ts` | اعتبارسنجی مبدا، Rate Limit، رد کامل `dev_otp_*` و رله درخواست‌های هوش مصنوعی استودیو به `services/backend` → `services/ai-gateway`. |
| `lib/auth/sessionStore.tsx` | نگهداری نشست و توکن فقط در حافظه React (بدون `localStorage`). |
| `lib/preferences/dbPreferences.ts` | همگام‌سازی ترجیحات کاربر با MariaDB. |

---

## ۵. نقشه کامل APIهای بک‌اند (`http://localhost:4000`)

- **سلامت:** `GET /health`
- **احراز هویت (`/api/v1/auth`):**
  - `POST /otp/request` | `POST /otp/verify` | `GET /me` | `PATCH /me` | `POST /logout` | `POST /admin-login`
- **دستیارها (`/api/v1/agents`):**
  - `GET /` | `GET /:id` | `POST /` | `DELETE /:id`
- **گفتگوها (`/api/v1/chats`):**
  - `GET /conversations` | `GET /conversations/:id/messages` | `POST /send`
- **کاراکترها (`/api/v1/characters`):**
  - `GET /` | `GET /:id` | `POST /` | `DELETE /:id` | `POST /generate`
- **ترجیحات کاربر (`/api/v1/preferences`):**
  - `GET /` | `PATCH /`
- **استودیوی هوش مصنوعی (`/api/v1/studio` — متصل به AI Gateway):**
  - `POST /ai/completions` *(فقط `requireAdmin`)*
  - `POST /ai/character-interpret` *(کاربر و ادمین، با کسر توکن برای کاربر عادی)*
  - `POST /ai/reaction` *(کاربر و ادمین احراز هویت‌شده)*
- **رابط کاربری و تم دوم (`/api/v1/ui` — عمومی فقط برای تم‌های ثبت‌شده و فعال):**
  - `GET /config` | `GET /themes/:id` | `GET /themes/:id/*`
- **پنل ادمین (`/api/v1/admin` — همگی نیازمند `requireAdmin`):**
  - `GET /overview`
  - `GET /users` | `POST /users` | `PATCH /users/:id/wallet` | `PATCH /users/:id/status` | `POST /users/:id/revoke-sessions` | `PATCH /users/:id/role` | `POST /users/:id/admin-password`
  - `GET /agents` | `GET /token-transactions`
  - `GET /conversations` | `GET /conversations/:id/messages`
  - `GET /gateway-logs` | `GET /audit-logs`
  - `GET /settings` | `PUT /settings`
  - `GET /themes/scan` | `POST /themes/register` | `POST /themes/activate`
- **AI Gateway (`http://127.0.0.1:4100` — داخلی):**
  - `GET /health` | `POST /v1/chat/completions` *(فقط با امضای `HMAC-SHA256`)*

---

## ۶. جداول دیتابیس MariaDB (`gurilai_mvp` — ۱۴ جدول)

1. `users` — کاربران، نقش (`user` | `admin`) و `admin_password_hash` (`scrypt`).
2. `otp_codes` — کدهای OTP هش‌شده (`HMAC-SHA256`)، انقضا و سقف تلاش.
3. `sessions` — نشست‌های هش‌شده (`SHA-256`) با قابلیت لغو فوری.
4. `characters` — اسنپ‌شات کاراکترهای پایه، ادمین و کاربر.
5. `agents` — دستیارهای پیش‌فرض و خصوصی، پرامپت سیستم، ظاهر و `model_override`.
6. `conversations` — گفتگوها و جمع توکن/هزینه.
7. `messages` — پیام‌ها به‌همراه `request_id` یکتا، احساس، انیمیشن، پروایدر و مدل.
8. `user_token_wallets` — سهمیه کل، مصرف‌شده، رزروشده، سقف روزانه/ماهانه و وضعیت مسدودیت.
9. `token_transactions` — دفتر کل تراکنش‌های توکن (`grant`, `reserve`, `commit`, `refund`, `admin_adjust`).
10. `rate_limits` — محدودکننده نرخ درخواست بدون Redis.
11. `ai_gateway_logs` — لاگ تمام درخواست‌های ارسالی به AI Gateway، مدل، هزینه و خطاها.
12. `system_settings` — تنظیمات سیستم، پروایدر و مدل چت/کاراکتر، لیست سفید پروایدر/مدل، `ai_kill_switch`، `active_ui_id` و `ui_registry_json`.
13. `admin_audit_logs` — لاگ غیرقابل‌تغییر تمام اقدامات حساس ادمین (تغییر نقش، ساخت ادمین، تغییر تنظیمات و ثبت/فعال‌سازی تم).
14. `user_preferences` — ترجیحات کاربر به‌جای `localStorage`.

---

## ۷. راهنمای ساخت، ساختار و فعال‌سازی تم دوم (UI دوم) از روت پروژه

می‌توانید یک یا چند رابط کاربری دوم (مثلاً خروجی build یک اپ React/Vite، Next static export یا HTML/CSS/JS ساده) را داخل پروژه بگذارید و از **پنل ادمین** آن‌ها را فراخوانی و فعال کنید.

### الف) محل قرار دادن پوشه تم
دو روش پشتیبانی می‌شود:

1. **مستقیم در روت پروژه (نیازمند `gurilai-theme.json`):**
   ```text
   <project-root>/
     my-ui-v2/
       gurilai-theme.json
       index.html
       assets/
         app.js
         style.css
   ```
   > نام پوشه نباید با پوشه‌های رزروشده سیستم (`node_modules`, `services`, `database`, `gurilai-demo`, `public`, `dist`, `build`, `data`, `themes`, `src`, `packages`, `scripts`, `coverage` یا پوشه‌های نقطه‌دار) یکی باشد.

2. **داخل پوشه `themes/` (`gurilai-theme.json` اختیاری اگر `index.html` وجود داشته باشد):**
   ```text
   <project-root>/
     themes/
       my-ui-v2/
         gurilai-theme.json   (اختیاری)
         index.html
         assets/...
   ```

### ب) ساختار فایل `gurilai-theme.json`
```json
{
  "id": "my-ui-v2",
  "name": "تم مدرن گوریلای",
  "description": "رابط کاربری دوم متصل به بک‌اند مرکزی",
  "version": "1.0.0",
  "entry": "index.html",
  "mode": "static"
}
```
- `id`: فقط حروف کوچک انگلیسی، عدد، `-` و `_` (۲ تا ۶۴ کاراکتر؛ مقدار `tropical-web` برای تم اصلی رزرو است).
- `mode`: مقدار `"static"` برای فایل‌های داخل پوشه پروژه، یا `"external"` همراه با `"url": "https://..."` برای میزبانی روی یک دامنه/پورت جداگانه.
- `entry`: نام فایل ورودی HTML داخل همان پوشه (پیش‌فرض `index.html`).
- **نکته مسیرها در تم استاتیک:** هنگام بیلد Vite/React، مسیر دارایی‌ها را نسبی (`base: './'`) تنظیم کنید تا تمام فایل‌های JS/CSS/تصاویر درست از `/api/themes/<id>/...` بارگذاری شوند.

### پ) محدودیت‌های امنیتی تم استاتیک
- فایل‌های مخفی (`.env`، `.git` و هر مسیر شروع‌شده با `.`)، پیوندهای نمادین (`symlink`) و مسیرهای دارای `..` به‌طور کامل مسدود می‌شوند.
- فقط پسوندهای مجاز (`.html`, `.htm`, `.js`, `.mjs`, `.css`, `.json`, `.svg`, `.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.ico`, `.woff`, `.woff2`, `.ttf`, `.otf`, `.mp3`, `.wav`, `.ogg`, `.mp4`, `.webm`, `.wasm`, `.txt`, `.map`) سرو می‌شوند.

### ت) نحوه ثبت و فعال‌سازی در پنل ادمین (ذخیره در MariaDB)
1. وارد `/admin/dashboard` شوید و به تب **«AI Gateway و تنظیمات»** بروید.
2. در بخش **«مدیریت و فعال‌سازی تم دوم (UI Switcher)»** روی **«اسکن روت پروژه»** بزنید.
3. پوشه تم شما به‌همراه وضعیت فایل ورودی (`index.html`) نمایش داده می‌شود.
4. روی **«ثبت در دیتابیس»** (برای ثبت بدون فعال‌سازی) یا **«ثبت و فعال‌سازی»** کلیک کنید.
5. تغییرات در جدول `system_settings` (`ui_registry_json` و `active_ui_id`) در MariaDB ذخیره شده و فوراً برای کاربران فعال می‌شود.
6. اگر هر زمانی خواستید به تم اصلی برگردید، مسیر `/admin/dashboard` همیشه باز است؛ کافی است روی دکمه **«فعال‌سازی این تم»** روی `tropical-web` کلیک کنید.

### ث) نحوه اتصال تم دوم به بک‌اند و دیتابیس MariaDB
وقتی `ActiveUiGate` تم دوم را بارگذاری می‌کند، آدرس API را به‌صورت Query String به آن پاس می‌دهد (`?api=/api/backend`). بنابراین کد داخل تم دوم نیازی به اتصال مستقیم به MariaDB ندارد و کافی است با همان توکن `Bearer` به API مرکزی وصل شود:

```js
const params = new URLSearchParams(window.location.search);
const API_BASE = params.get("api") || "/api/backend";

// مثال: گرفتن لیست دستیارهای ثبت‌شده در MariaDB
const res = await fetch(`${API_BASE}/agents`);
const { agents } = await res.json();

// مثال: ارسال پیام چت واقعی (عبور از Rate Limit، کیف پول و AI Gateway)
const chatRes = await fetch(`${API_BASE}/chats/send`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${sessionToken}`,
  },
  body: JSON.stringify({ agentId: "general-assistant", message: "سلام!" }),
});
```

---

## ۸. راهنمای قدم‌به‌قدم اتصال کل پروژه به MariaDB (WAMP)

### پیش‌نیازها
- **Node.js** نسخه 20 یا جدیدتر
- **WAMP Server** با سرویس فعال **MariaDB 10.6+** (یا MySQL 8+) روی پورت `3306`

### گام ۱: ساخت یا به‌روزرسانی دیتابیس در phpMyAdmin
1. WAMP را اجرا کنید تا سبز شود و وارد `http://localhost/phpmyadmin` شوید.
2. **نصب تازه:** ابتدا `database/mariadb/schema.sql` و سپس `database/mariadb/seed.sql` را ایمپورت کنید.
3. **دیتابیس قبلی:** فایل `database/mariadb/migrations/001_admin_password_and_providers.sql` را ایمپورت کنید (در صورت نیاز می‌توانید `seed.sql` را هم دوباره اجرا کنید؛ غیرتخریبی است).

```bash
mysql -u root -p < database/mariadb/schema.sql
mysql -u root -p < database/mariadb/seed.sql
```

### گام ۲: تولید کلیدهای امنیتی تصادفی
برای `AI_GATEWAY_INTERNAL_SECRET`، `OTP_HASH_SECRET` و `SESSION_SECRET` هر کدام یک رشته تصادفی مجزا بسازید (`AI_GATEWAY_INTERNAL_SECRET` باید در `services/ai-gateway/.env` و `services/backend/.env` **دقیقاً یکسان** باشد):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### گام ۳: اجرا کردن AI Gateway (ترمینال ۱ — پورت `4100`)
```bash
cd services/ai-gateway
cp .env.example .env
```

مقادیر کلیدی `services/ai-gateway/.env`:
```env
NODE_ENV=development
AI_GATEWAY_PORT=4100
AI_GATEWAY_HOST=127.0.0.1
AI_GATEWAY_INTERNAL_SECRET=مقدار_تصادفی_مشترک_با_بک‌اند
OPENAI_API_KEY=کلید_اپن_ای_آی
GEMINI_API_KEY=کلید_جمینای
AI_ALLOWED_MODELS=gpt-4o-mini,gpt-4o,gpt-4.1,gemini-3.5-flash-lite,gemini-helium
AI_MAX_OUTPUT_TOKENS=1200
AI_MAX_INPUT_CHARS=12000
AI_MAX_CONCURRENT_REQUESTS=25
AI_UPSTREAM_TIMEOUT_MS=30000
```

```bash
npm install
npm run dev
```

### گام ۴: اجرا کردن Backend API (ترمینال ۲ — پورت `4000`)
```bash
cd services/backend
cp .env.example .env
```

مقادیر کلیدی `services/backend/.env`:
```env
NODE_ENV=development
BACKEND_PORT=4000
BACKEND_HOST=0.0.0.0
CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=gurilai_mvp
DB_POOL_LIMIT=20

OTP_HASH_SECRET=رشته_تصادفی_اول
SESSION_SECRET=رشته_تصادفی_دوم
ADMIN_PASSCODE=یک_رمز_مستر_قوی_برای_ورود_اولیه

KAVENEGAR_MODE=dev
KAVENEGAR_API_KEY=
KAVENEGAR_OTP_TEMPLATE=gurilai-otp

AI_GATEWAY_URL=http://127.0.0.1:4100
AI_GATEWAY_INTERNAL_SECRET=همان_مقدار_تصادفی_مشترک
AI_GATEWAY_TIMEOUT_MS=32000
# اختیاری: اگر پوشه تم‌ها جای دیگری غیر از روت پروژه است
# GURILAI_PROJECT_ROOT=/path/to/project/root
```

```bash
npm install
npm run dev
```

> **تنظیم اولین ادمین از طریق CLI (اختیاری):** می‌توانید با دستور زیر داخل `services/backend` مستقیم رمز هش‌شده `scrypt` یک ادمین را در MariaDB بسازید یا بازنشانی کنید:
> ```bash
> npm run set-admin -- 09123456789 "StrongPass123"
> ```

### گام ۵: اجرا کردن رابط وب (`gurilai-demo` — ترمینال ۳ — پورت `3000`)
در `gurilai-demo/.env.local`:
```env
BACKEND_INTERNAL_API_URL=http://127.0.0.1:4000/api/v1
NEXT_PUBLIC_BACKEND_API_URL=/api/backend
```

سپس از ریشه پروژه:
```bash
npm install
npm run dev
```

### گام ۶: بررسی سلامت و شروع کار
1. `http://127.0.0.1:4100/health` ← `ok: true`
2. `http://localhost:4000/health` ← `mariadb.ok: true` و `aiGateway.ok: true`
3. وارد `http://localhost:3000` شوید و با شماره موبایل واقعی وارد شوید (در حالت `KAVENEGAR_MODE=dev` کد تایید توسط خود سرور برگردانده و در MariaDB ذخیره می‌شود).
4. وارد `http://localhost:3000/admin/dashboard` شوید:
   - با **رمز مستر سرور (`ADMIN_PASSCODE`)** وارد شوید و در تب **کاربران و توکن‌ها** از فرم **«ساخت / ارتقای ادمین»** حساب ادمین خودتان را با رمز قوی ثبت کنید؛ از آن به بعد می‌توانید با **«موبایل + رمز ادمین»** وارد شوید.
   - در تب **«AI Gateway و تنظیمات»** پروایدر/مدل چت و کاراکتر، سقف مصرف‌ها و اسکن/فعال‌سازی تم دوم را مدیریت کنید.

### گام ۷: فعال‌سازی کاوه‌نگار واقعی (محیط عملیاتی)
```env
NODE_ENV=production
KAVENEGAR_MODE=live
KAVENEGAR_API_KEY=کلید_واقعی_کاوه‌نگار
KAVENEGAR_OTP_TEMPLATE=نام_الگوی_تاییدشده
```

---

## ۹. رفع خطاهای رایج

| خطا / نشانه | علت و راه‌حل |
|---|---|
| `ECONNREFUSED 127.0.0.1:3306` | سرویس WAMP/MariaDB روشن نیست یا پورت متفاوت است (`DB_PORT`). |
| `Access denied for user 'root'` | مقدار `DB_PASSWORD` در `services/backend/.env` با رمز واقعی MariaDB مطابقت ندارد. |
| `Unknown column 'admin_password_hash'` | مهاجرت `database/mariadb/migrations/001_admin_password_and_providers.sql` اجرا نشده است. |
| `سرور مرکزی (services/backend) یا دیتابیس MariaDB در دسترس نیست` | ورود آزمایشی عمداً غیرفعال شده؛ سرویس بک‌اند پورت `4000` و MariaDB را روشن کنید. |
| `401` یا خطای امضا در AI Gateway | مقدار `AI_GATEWAY_INTERNAL_SECRET` در بک‌اند و AI Gateway یکسان نیست. |
| `MODEL_NOT_ALLOWED` | مدل انتخاب‌شده در پنل ادمین داخل `AI_ALLOWED_MODELS` فایل `services/ai-gateway/.env` لیست نشده است. |
| `PROVIDER_MODEL_MISMATCH` | پروایدر و مدل هم‌خوان نیستند (`gpt-*` فقط با `openai`، `gemini-*` فقط با `gemini`). |
| `پوشه تم در روت پروژه پیدا نشد` | پوشه تم مستقیم در روت پروژه فایل `gurilai-theme.json` ندارد یا داخل `themes/` قرار نگرفته است. |
| فایل‌های JS/CSS تم دوم لود نمی‌شوند | هنگام build تم دوم، مسیر دارایی‌ها را نسبی (`base: './'`) تنظیم کنید و از پسوندهای مجاز استفاده نمایید. |


---

## ??. ??????????????? ?????????? ? ??? ?????

??? ??? ??????? ???? ?? ??? ?????? ? ???? ?? ??????? ???? ?????? ???? ????? ???? ??????? ?? ??????? ????? ??????? ????? ????? ???? ????? ???? ???.

### ????? ???? ? MariaDB ?? WampServer

- ?????????? ?? ???? ?????? `services/backend` ? `services/ai-gateway` ??????? ??????? ?? `npm install` ??? ???????. ???? ????? ?????? ?? ?? ???????? ???????? `npm run dev` ?? ?? ???? AI Gateway? ???? ?????? ? ???? ????? ???? ????.
- ?? ??? ??? WampServer? ????? MariaDB ??? `127.0.0.1:3307` ? ?????? ???? ?????? ?? ??? `gurilai_mvp` ????? ??? ???. ???? ??????? ???? ???? ??? ?????? ????? ????? `DB_PORT` ?? ?? `services/backend/.env` ????? ????. ?? phpMyAdmin ??? ???? MariaDB ????? ?? ???? ???? ?? ?????? ????.
- ??????? ???? ?????? ?? `services/backend/.env`? ??????? Gateway ? ??????? ????????? ??? ?????? ?? `services/ai-gateway/.env` ? ???? ?????? ?? ?? `gurilai-demo/.env.local` ???? ????????. ??? ??????? ???? ??????? ???? ????? ? ?????? ??????? ????? ?? ??????? ??? ????.
- ????? ?????? ?? `http://127.0.0.1:4000/health` ????? MariaDB ? Gateway ?? ???? ??????. ???? `http://127.0.0.1:4100/health` ??? ????? ????? Gateway ? ????? ???? ??????? ????????????? ?? ????? ??????.

### ???? ? ????

- ?? ?? ???? ???? ?? ???? ?????? ??????? ???? ???? ?? ???? `gurilai_session` ?? `HttpOnly` ? `SameSite=Lax` ???????? ??????. ????? ???????? ???? ????? ???? `/api/session/restore` ???? ?? ?? ?????? ????? ?????? ? ???? ????? ?? ?? ?????? ????????????. ?? ???? production ????? `Secure` ???? ???? ???? ???.
- ?? ????? ???? ??? ?????? ? ??????? ???? ???? ?????? ?? ?????? ????? ??????. ???? ?? ??? ???? ?? ???? ??????? ????? ??????? ??????. ?? ???? ??????? ??? ?? ????? ????? ????? ????? ???? ???? ???? ??????.

### ??????? ?????? ???????? ? ???????

- ???? ????? `/admin/character-studio` ??? ??? ??? ? ??????? ?? ?? ????? ?? ?? ???? `/admin/dashboard` ?? ????? ???. ??? ??????? ???? ???? ???? ? ?????? ?? ????? ????? ?? ???????? ???? ????? ???.
- ?? ?? ????????? ????? ?? ??????? ??????? ???????? ???? ????? ?????????? ?????? ? ???? ??????? ????????? ?????? ?????? ?????? ? ????? ?? ???? ???. ?? ?????? ? ???? ???? ?? ???????? ?????? ?????? ????? ? ??????? ???? ?? ??? ??????? ???? ?? ?? ????? ?? ??? ??????? ????? ? ?? ?????? ???? ??????.
- ????? ??????? ???? ?? ???????? ???? ?????? ????? ??????? ????? ???? ?????? ????? ????????? ??????? ???? ????? ????? ??????????? ????????? ? ??????? ???? ?? ???????? ???. ??? ??????? ???? ????? ?????? ???? ???? ?????? ???????? ??????.
- ?? ??? ????? ??????? ???????? ????? `Link to Predefined Agent` ???????? ???? ?????? ????? ???? ????. ??? ????? ???? ?? ???? ??? ?????? ?????? ? ????? ?????? ????? ????? ? ??????? ?? ?? ???? ??????.
- ???? ???? ??????? ?? ??????? ?? ?? ?????? ??????? `DELETE /api/v1/agents/:id` ?? ????? ??????. ?????? ?????? ?? ?? ????? `is_active = 0` ??????? ?????? ? ????? ?? ?? ?? ???? ??? ???????.
- ??? ?????? ?????? ? ???????? ?????? ? ??? ???? ??????? ??? ???????? ?????? ???????? ???????.

### ?????? ??????? ? ??????

- ??? ?? ???? ??????? ??????? ?? ?????? ?? ?????? ????? ?????? ????? ???. ???? ???????? `AI_MAX_INPUT_CHARS=30000` ?? ????? ??????? Gateway ???? ????? ?? ???? `.env` ???? ??? ???? ????? ????? ????? ? ????? ?????? ???? ???.
- ????? ??? ?? ? ??? ???? ??????? ??????? ?? `system_settings` ????? ??????. ?? ??? ???? `character_ai_provider=openai` ? `character_ai_model=gpt-4o-mini` ????? ??. ???? ????? ????? ?? ??????? ??? ????? ??????? ???? ? ????? ???? ??? ?? `AI_ALLOWED_MODELS` ? ???? ??????????? ?? Gateway ????? ??? ???.
- ???? ??????? ?? AI Gateway ?????? ???? ???????? ??????? ??????? ????? ????. ?? ??? ? ??? ????? ?? ??????? Gateway ? ???? `ai_gateway_logs` ???? ????? ?????? ???? ?????????.
- ?????? ?????? ??????? async ?? ?????? ??????. ?????? ????? ??????? ???? ????? ????? ?????? ????? ?????? ?? ????? ??????? ?? ???? ???? ????? ???? ????.
