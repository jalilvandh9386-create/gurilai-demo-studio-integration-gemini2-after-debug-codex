# معماری MVP گوریلای (Clean 3-Tier Architecture + WAMP MariaDB)

این پروژه به صورت کامل برای **MVP مقیاس‌پذیر و امن (۲۰۰+ کاربر هم‌زمان اولیه بدون Redis)** سازمان‌دهی شده است:

```text
[ هر UI دلخواه: Web Next.js (gurilai-demo) | Mobile | Telegram Mini App ]
                         │  HTTPS + Bearer Session Token
                         ▼
┌──────────────────────────────────────────────────────────────────────┐
│  services/backend (Port 4000) — UI-Agnostic REST API                 │
│  • Kavenegar OTP (phone = username) + hashed DB sessions             │
│  • MariaDB (WAMP) pool (connectionLimit=20, utf8mb4, InnoDB)         │
│  • DB-backed rate limiter (NO Redis)                                 │
│  • Atomic Token Wallet (reserve -> call AI -> commit / refund)       │
│  • Agents CRUD, Chats/Messages, Characters, Comprehensive Admin API  │
└────────────────────────┬─────────────────────────────────────────────┘
                         │  HMAC-SHA256 Signed Request (Timestamp + Nonce)
                         ▼
┌──────────────────────────────────────────────────────────────────────┐
│  services/ai-gateway (Port 4100, bound to 127.0.0.1)                 │
│  • Isolated firewall — ONLY layer holding OPENAI / GEMINI API keys   │
│  • Replay protection, model allowlist, max prompt/output token caps  │
│  • Concurrency bulkhead (prevents overload at 200+ users)            │
└────────────────────────┬─────────────────────────────────────────────┘
                         ▼
               [ OpenAI / Google Gemini ]
```

---

## ۱. ساختار پوشه‌ها

| مسیر | نقش |
|---|---|
| `database/mariadb/schema.sql` | اسکیمای کامل MariaDB با ایندکس‌های بهینه (بدون Redis) |
| `database/mariadb/seed.sql` | ۵ دستیار پیش‌فرض فارسی، کاراکتر پایه و تنظیمات سیستم |
| `services/ai-gateway/` | لایه ایزوله و فایروال ارتباط با OpenAI و Gemini |
| `services/backend/` | بک‌اند مستقل قابل استفاده برای هر UI |
| `gurilai-demo/` | یکی از کلاینت‌های UI (Next.js 16) |
| `gurilai-demo/src/components/studio-embed/GurilaiStudioEmbed.tsx` | **کامپوننت مستقل و قابل فراخوانی استودیو** |
| `gurilai-demo/src/components/gorilai/AdminDashboardWorkspace.tsx` | **پنل ادمین جامع (`/admin/dashboard`)** |
| `gurilai-demo/src/components/gorilai/OtpAuthModal.tsx` | مودال ورود OTP کاوه‌نگار |

---

## ۲. راه‌اندازی استودیو به‌صورت کامپوننت مستقل

کامپوننت `GurilaiStudioEmbed` اکنون کاملاً جدا و قابل ایمپورت است:

```tsx
import { GurilaiStudioEmbed } from "@/components/studio-embed";

<GurilaiStudioEmbed
  apiBaseUrl="/api"
  adminToken={adminToken}
  initialRoleId="preset-doctor"
  embedded={true}
  onSaved={(summary) => console.log("saved", summary)}
  onLinked={(roleId, charId) => console.log("linked", roleId, charId)}
/>
```

این کامپوننت در هر دو مسیر `/admin/character-studio` و تب «استودیوی کاراکتر» داخل `/admin/dashboard` استفاده شده است.

---

## ۳. اتصال به WAMP (MariaDB) روی سیستم شما

> محیط ابری پیش‌نمایش به WAMP روی کامپیوتر محلی شما دسترسی شبکه ندارد؛ برای اجرای واقعی روی سیستم خودتان این ۳ مرحله را انجام دهید:

1. **ساخت دیتابیس در WAMP (phpMyAdmin):**
   - وارد `http://localhost/phpmyadmin` شوید.
   - فایل `database/mariadb/schema.sql` و سپس `database/mariadb/seed.sql` را Import کنید.

2. **اجرای AI Gateway (ترمینال ۱):**
   ```bash
   cd services/ai-gateway
   cp .env.example .env
   # مقدار AI_GATEWAY_INTERNAL_SECRET (یک رشته تصادفی ۳۲+ کاراکتری)،
   # و کلیدهای OPENAI_API_KEY / GEMINI_API_KEY را وارد کنید.
   npm install
   npm run dev
   ```

3. **اجرای Backend API (ترمینال ۲):**
   ```bash
   cd services/backend
   cp .env.example .env
   # همان AI_GATEWAY_INTERNAL_SECRET، تنظیمات WAMP (DB_USER=root, DB_PASSWORD=),
   # ADMIN_PASSCODE و تنظیمات کاوه‌نگار را وارد کنید.
   npm install
   npm run dev
   ```

4. **اجرای UI (ترمینال ۳):**
   ```bash
   # در روت پروژه (در .env.local داخل gurilai-demo مقدار NEXT_PUBLIC_BACKEND_API_URL=http://localhost:4000/api/v1)
   npm run dev
   ```

---

## ۴. تدابیر امنیتی کلیدی

- **جداسازی کامل کلیدهای هوش مصنوعی**: فقط `services/ai-gateway` کلیدهای OpenAI/Gemini را می‌بیند و روی `127.0.0.1` بسته می‌شود.
- **امضای داخلی HMAC-SHA256 + Anti-Replay**: هر درخواست بک‌اند به AI Gateway دارای `timestamp` (±۳۰ ثانیه)، `nonce` یکبارمصرف و امضای بدنه است.
- **OTP کاوه‌نگار + رمز اجباری ادمین**: کدها فقط به‌صورت `HMAC-SHA256` ذخیره می‌شوند، ۲ دقیقه اعتبار دارند، حداکثر ۵ تلاش مجاز، cooldown ۶۰ ثانیه‌ای و Rate Limit در MariaDB دارند. حساب‌های `role='admin'` ملزم به داشتن رمز قوی هش‌شده با `scrypt` (`admin_password_hash`) هستند.
- **توکن‌منیجینگ ضد سوءاستفاده و کنترل پروایدر**: تراکنش اتمی `SELECT ... FOR UPDATE` با سه مرحله `reserve -> AI call -> commit / refund`، سقف روزانه/ماهانه، انتخاب جداگانه پروایدر/مدل برای چت و ساخت کاراکتر، دکمه `freeze` و `ai_kill_switch` در پنل ادمین.
- **بدون SQL Injection، بدون `localStorage` و با نشست‌های قابل لغو**: تمام کوئری‌های MariaDB پارامتری (`pool.execute`) هستند، ترجیحات کاربر در جدول `user_preferences` نگهداری می‌شود و نشست‌ها به‌صورت SHA-256 hash در جدول `sessions` ذخیره و آنی قابل لغو هستند.
- **مناسب ۲۰۰+ کاربر هم‌زمان**: `connectionLimit=20`، `queueLimit=100`، ایندکس‌های ترکیبی روی تمام مسیرهای داغ، `ConcurrencyBulkhead` روی AI Gateway و پاک‌سازی دوره‌ای خودکار `rate_limits`/`otp_codes`/`sessions`.

> **مستندات کامل‌تر:** برای فهرست دقیق تمام فایل‌ها، جداول (۱۴ جدول)، APIها، مهاجرت `database/mariadb/migrations/001_admin_password_and_providers.sql` و راهنمای قدم‌به‌قدم اتصال به WAMP به فایل [`README.md`](./README.md) مراجعه کنید.
