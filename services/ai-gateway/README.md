# Gurilai AI Gateway (`services/ai-gateway`)

Isolated high-security firewall sitting strictly between the Gurilai Backend (`services/backend`) and upstream LLM providers (OpenAI & Google Gemini).

## Security Controls
- **Zero key exposure**: Only this service holds `OPENAI_API_KEY` and `GEMINI_API_KEY`.
- **Internal HMAC-SHA256 auth + anti-replay**: Every call must carry valid `X-Gateway-Timestamp` (±30s window), unique `X-Gateway-Nonce`, and `X-Gateway-Signature`.
- **Strict allowlist & caps**: Only models in `AI_ALLOWED_MODELS` are allowed; prompt size and max output tokens are enforced independently of backend/client.
- **Concurrency bulkhead**: Protects upstream APIs and memory under 200+ concurrent user traffic.
- **Network binding**: Defaults to `127.0.0.1:4100` so external clients cannot reach it directly.

## Run Locally
```bash
cd services/ai-gateway
cp .env.example .env
# Set AI_GATEWAY_INTERNAL_SECRET, OPENAI_API_KEY and/or GEMINI_API_KEY
npm install
npm run dev
```
