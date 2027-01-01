# Gurilai Standalone Backend API (`services/backend`)

UI-agnostic REST backend serving Web (`gurilai-demo`), mobile apps, Telegram Mini Apps, or any future frontend.

## Key Capabilities
- **MariaDB (WAMP compatible)** via `mysql2/promise` connection pool (`connectionLimit=20`, tuned for 200+ concurrent initial users).
- **NO Redis required**: Rate limits, OTP codes, and revocable sessions live in indexed MariaDB tables with automatic cleanup.
- **Kavenegar OTP Auth**: Phone number is the canonical username (`09xxxxxxxxx`), with HMAC-SHA256 hashed codes, TTL, attempt limits, and per-IP/per-phone rate limits.
- **Anti-abuse Token Wallet**: Atomic `reserve -> AI Gateway -> commit/refund` transactions inside `SELECT ... FOR UPDATE`, immutable ledger, daily/monthly caps, and instant admin freeze.
- **Isolated AI Gateway Client**: All OpenAI/Gemini requests go through `services/ai-gateway` via HMAC-SHA256 signed requests.

## Run Locally (with WAMP MariaDB)
1. Start **WAMP** (ensure MariaDB/MySQL is running on `127.0.0.1:3306`).
2. Import `database/mariadb/schema.sql` and `database/mariadb/seed.sql` in phpMyAdmin.
3. Configure environment:
```bash
cd services/backend
cp .env.example .env
npm install
npm run dev
```
