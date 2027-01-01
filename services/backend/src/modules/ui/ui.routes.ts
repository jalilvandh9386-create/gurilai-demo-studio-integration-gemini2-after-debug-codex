import fs from "node:fs";
import { Router, type Request, type Response } from "express";
import { getSettingString } from "../../db/settings.js";
import { resolveThemeAsset, resolveThemeDirectory } from "./themeScanner.js";

export const uiRouter = Router();

export type UiMode = "builtin" | "static" | "external";

export interface RegisteredUi {
  id: string;
  name: string;
  url: string;
  description: string;
  enabled: boolean;
  mode?: UiMode;
  folderName?: string;
  relativePath?: string;
  entry?: string;
  version?: string;
}

export const DEFAULT_UI_REGISTRY: RegisteredUi[] = [
  {
    id: "tropical-web",
    name: "گوریلای وب (جزیره استوایی)",
    url: "/",
    description: "رابط اصلی فعلی با چت، ایجنت‌روم و استودیو",
    enabled: true,
    mode: "builtin",
  },
];

export function isSafeUiUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function parseUiRegistry(raw: string): RegisteredUi[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return DEFAULT_UI_REGISTRY;
    const valid: RegisteredUi[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === "string" ? obj.id.trim() : "";
      const name = typeof obj.name === "string" ? obj.name.trim() : "";
      const url = typeof obj.url === "string" ? obj.url.trim() : "";
      if (!/^[a-zA-Z0-9_-]{2,64}$/.test(id) || !name || !isSafeUiUrl(url)) continue;
      const mode: UiMode | undefined =
        obj.mode === "builtin" || obj.mode === "static" || obj.mode === "external"
          ? obj.mode
          : undefined;
      valid.push({
        id,
        name: name.slice(0, 120),
        url,
        description: typeof obj.description === "string" ? obj.description.trim().slice(0, 240) : "",
        enabled: obj.enabled !== false,
        ...(mode ? { mode } : {}),
        ...(typeof obj.folderName === "string" && obj.folderName.trim()
          ? { folderName: obj.folderName.trim().slice(0, 100) }
          : {}),
        ...(typeof obj.relativePath === "string" && obj.relativePath.trim()
          ? { relativePath: obj.relativePath.trim().slice(0, 140) }
          : {}),
        ...(typeof obj.entry === "string" && obj.entry.trim()
          ? { entry: obj.entry.trim().slice(0, 100) }
          : {}),
        ...(typeof obj.version === "string" && obj.version.trim()
          ? { version: obj.version.trim().slice(0, 32) }
          : {}),
      });
    }
    return valid.length > 0 ? valid : DEFAULT_UI_REGISTRY;
  } catch {
    return DEFAULT_UI_REGISTRY;
  }
}

// Public config endpoint consumed by any frontend / reverse-proxy to decide which UI loads
uiRouter.get("/config", async (_req: Request, res: Response) => {
  const [activeIdRaw, registryRaw] = await Promise.all([
    getSettingString("active_ui_id", "tropical-web"),
    getSettingString("ui_registry_json", JSON.stringify(DEFAULT_UI_REGISTRY)),
  ]);

  const availableUis = parseUiRegistry(registryRaw);
  const enabledUis = availableUis.filter((u) => u.enabled);
  const activeUi =
    enabledUis.find((u) => u.id === activeIdRaw.trim()) ??
    enabledUis[0] ??
    DEFAULT_UI_REGISTRY[0];

  res.json({
    ok: true,
    activeUiId: activeUi.id,
    activeUi,
    availableUis,
  });
});

async function serveRegisteredThemeAsset(req: Request, res: Response, assetPath: string) {
  const themeId = String(req.params.id ?? "").trim();
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(themeId)) {
    res.status(400).json({ error: "شناسه تم نامعتبر است." });
    return;
  }

  const registryRaw = await getSettingString("ui_registry_json", JSON.stringify(DEFAULT_UI_REGISTRY));
  const registry = parseUiRegistry(registryRaw);
  const entry = registry.find((u) => u.id === themeId && u.enabled);
  if (!entry || entry.mode !== "static" || !entry.relativePath) {
    res.status(404).json({ error: "تم مورد نظر در دیتابیس ثبت نشده یا از نوع پوشه استاتیک نیست." });
    return;
  }

  const themeDir = resolveThemeDirectory(entry.relativePath);
  if (!themeDir) {
    res.status(404).json({ error: "پوشه تم روی سرور یافت نشد." });
    return;
  }

  const resolved = resolveThemeAsset(themeDir, assetPath, entry.entry || "index.html");
  if (!resolved) {
    res.status(404).json({ error: "فایل مورد نظر در تم یافت نشد یا پسوند آن مجاز نیست." });
    return;
  }

  res.setHeader("Content-Type", resolved.contentType);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  fs.createReadStream(resolved.filePath)
    .on("error", () => {
      if (!res.headersSent) res.status(500).end("Failed to read theme asset.");
    })
    .pipe(res);
}

// Express 4 syntax: base entry + wildcard asset path
uiRouter.get("/themes/:id", async (req: Request, res: Response) => {
  await serveRegisteredThemeAsset(req, res, "");
});

uiRouter.get("/themes/:id/*", async (req: Request, res: Response) => {
  const wildcard = String((req.params as Record<string, string>)[0] ?? "");
  await serveRegisteredThemeAsset(req, res, wildcard);
});
