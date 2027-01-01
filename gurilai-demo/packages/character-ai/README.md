# @gurilai/character-ai

Provider-agnostic AI orchestration and accurate token/image cost accounting for Gurilai.

## Architecture
- `AIProvider`: Abstract interface decoupling the character engine from any single AI vendor.
- `HttpAIProvider`: Browser-safe proxy client calling `/api/ai/*` routes without exposing API keys.
- `OpenAIServerProvider` (`@gurilai/character-ai/server`): Server-side OpenAI SDK implementation using configurable `OPENAI_MODEL` and `OPENAI_IMAGE_MODEL` environment variables.
- `UsageTracker` & `CostCalculator`: Records actual text token counts and image-generation operations per `taskId` using configurable pricing tables (`unavailable` label when pricing is absent).
