import "express-async-errors";
import express, { type Request, type Response, type NextFunction } from "express";
import { config } from "./config/env.js";
import { checkDatabaseHealth, startMaintenanceCleanup } from "./db/pool.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { agentsRouter } from "./modules/agents/agents.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { charactersRouter } from "./modules/characters/characters.routes.js";
import { chatsRouter } from "./modules/chats/chats.routes.js";
import { preferencesRouter } from "./modules/preferences/preferences.routes.js";
import { studioRouter } from "./modules/studio/studio.routes.js";
import { uiRouter } from "./modules/ui/ui.routes.js";
import { checkAIGatewayHealth } from "./modules/gateway-client/gatewayClient.js";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "2mb" }));

// Strict CORS allowlist (serves ANY registered UI without wildcard *)
app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.header("origin")?.replace(/\/$/, "");
  if (origin && config.allowedOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Request-Id");
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});

app.get("/health", async (_req: Request, res: Response) => {
  const [mariadb, aiGateway] = await Promise.all([checkDatabaseHealth(), checkAIGatewayHealth()]);
  res.status(mariadb.ok ? 200 : 503).json({
    ok: mariadb.ok,
    service: "gurilai-backend",
    mariadb,
    aiGateway,
  });
});

// UI-agnostic versioned REST API
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/agents", agentsRouter);
app.use("/api/v1/chats", chatsRouter);
app.use("/api/v1/characters", charactersRouter);
app.use("/api/v1/preferences", preferencesRouter);
app.use("/api/v1/studio", studioRouter);
app.use("/api/v1/ui", uiRouter);
app.use("/api/v1/admin", adminRouter);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Endpoint not found." });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[Backend] Unhandled error:", err.message);
  res.status(500).json({ error: "خطای داخلی سرور." });
});

startMaintenanceCleanup();

app.listen(config.BACKEND_PORT, config.BACKEND_HOST, () => {
  console.info(
    `[Backend] Listening on http://${config.BACKEND_HOST}:${config.BACKEND_PORT} ` +
      `(db=${config.DB_HOST}:${config.DB_PORT}/${config.DB_NAME}, gateway=${config.AI_GATEWAY_URL})`,
  );
});
