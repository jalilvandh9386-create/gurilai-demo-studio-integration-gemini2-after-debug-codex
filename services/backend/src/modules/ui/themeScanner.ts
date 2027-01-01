import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface ThemeManifest {
  id?: string;
  name?: string;
  description?: string;
  version?: string;
  entry?: string;
  mode?: "static" | "external";
  url?: string;
}

export interface DiscoveredTheme {
  id: string;
  name: string;
  description: string;
  version: string;
  folderName: string;
  relativePath: string;
  entry: string;
  mode: "static" | "external";
  url: string;
  hasManifest: boolean;
  hasIndexHtml: boolean;
}

const RESERVED_ROOT_DIRS = new Set([
  ".git",
  ".next",
  ".aistudio",
  ".vscode",
  ".idea",
  "node_modules",
  "services",
  "database",
  "gurilai-demo",
  "public",
  "dist",
  "build",
  "data",
  "themes",
  "src",
  "packages",
  "scripts",
  "coverage",
]);

const ALLOWED_MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

function resolveProjectRoot(): string {
  const fromEnv = process.env.GURILAI_PROJECT_ROOT?.trim();
  if (fromEnv) {
    return path.resolve(fromEnv);
  }
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  // services/backend/src/modules/ui -> project root (5 levels up)
  return path.resolve(thisDir, "../../../../..");
}

export const PROJECT_ROOT = resolveProjectRoot();

function isInsideDir(baseDir: string, candidate: string): boolean {
  const resolvedBase = path.resolve(baseDir);
  const resolvedCandidate = path.resolve(candidate);
  const prefix = resolvedBase.endsWith(path.sep) ? resolvedBase : resolvedBase + path.sep;
  return resolvedCandidate === resolvedBase || resolvedCandidate.startsWith(prefix);
}

function sanitizeThemeId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return /^[a-z0-9_-]{2,64}$/.test(cleaned) ? cleaned : "";
}

function sanitizeEntryFile(raw: unknown): string {
  if (typeof raw !== "string") return "index.html";
  const normalized = raw.trim().replace(/^\/+/, "").replace(/\\/g, "/");
  if (!normalized || normalized.includes("..") || normalized.startsWith(".")) {
    return "index.html";
  }
  if (!/^[a-zA-Z0-9._/-]+\.html?$/i.test(normalized)) {
    return "index.html";
  }
  return normalized;
}

function isSafeExternalUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function readManifest(dirPath: string): ThemeManifest | null {
  const manifestPath = path.join(dirPath, "gurilai-theme.json");
  if (!isInsideDir(dirPath, manifestPath)) return null;
  if (!fs.existsSync(manifestPath)) return null;
  try {
    const stat = fs.statSync(manifestPath);
    if (!stat.isFile() || stat.size > 64 * 1024) return null;
    const raw = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as unknown;
    if (!raw || typeof raw !== "object") return null;
    return raw as ThemeManifest;
  } catch {
    return null;
  }
}

function inspectCandidateDir(
  dirPath: string,
  folderName: string,
  relativePath: string,
  requireManifest: boolean,
): DiscoveredTheme | null {
  if (!isInsideDir(PROJECT_ROOT, dirPath)) return null;
  if (folderName.startsWith(".") || !/^[a-zA-Z0-9._-]+$/.test(folderName)) return null;

  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(dirPath);
  } catch {
    return null;
  }
  if (!stat.isDirectory() || stat.isSymbolicLink()) return null;

  const manifest = readManifest(dirPath);
  if (requireManifest && !manifest) return null;

  const entry = sanitizeEntryFile(manifest?.entry);
  const entryPath = path.resolve(dirPath, entry);
  const hasIndexHtml =
    isInsideDir(dirPath, entryPath) &&
    fs.existsSync(entryPath) &&
    (() => {
      try {
        return fs.statSync(entryPath).isFile();
      } catch {
        return false;
      }
    })();

  if (!manifest && !hasIndexHtml) return null;

  const id = sanitizeThemeId(manifest?.id || folderName);
  if (!id || id === "tropical-web") return null;

  const isExternal = manifest?.mode === "external" && isSafeExternalUrl(manifest?.url);
  const mode: "static" | "external" = isExternal ? "external" : "static";
  const url = isExternal ? manifest!.url!.trim() : `/api/themes/${id}`;

  return {
    id,
    name:
      typeof manifest?.name === "string" && manifest.name.trim()
        ? manifest.name.trim().slice(0, 120)
        : folderName,
    description:
      typeof manifest?.description === "string" ? manifest.description.trim().slice(0, 240) : "",
    version:
      typeof manifest?.version === "string" && manifest.version.trim()
        ? manifest.version.trim().slice(0, 32)
        : "1.0.0",
    folderName,
    relativePath,
    entry,
    mode,
    url,
    hasManifest: Boolean(manifest),
    hasIndexHtml,
  };
}

export function scanProjectRootThemes(): { projectRoot: string; themes: DiscoveredTheme[] } {
  const found: DiscoveredTheme[] = [];
  const seenIds = new Set<string>();

  // 1. Scan <projectRoot>/themes/* (gurilai-theme.json optional if index.html exists)
  const themesDir = path.join(PROJECT_ROOT, "themes");
  if (isInsideDir(PROJECT_ROOT, themesDir) && fs.existsSync(themesDir)) {
    try {
      const entries = fs.readdirSync(themesDir, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isDirectory()) continue;
        const candidate = inspectCandidateDir(
          path.join(themesDir, ent.name),
          ent.name,
          `themes/${ent.name}`,
          false,
        );
        if (candidate && !seenIds.has(candidate.id)) {
          seenIds.add(candidate.id);
          found.push(candidate);
        }
      }
    } catch {
      // Ignore unreadable directory
    }
  }

  // 2. Scan top-level <projectRoot>/* (requires gurilai-theme.json to avoid picking up app/infra folders)
  try {
    const rootEntries = fs.readdirSync(PROJECT_ROOT, { withFileTypes: true });
    for (const ent of rootEntries) {
      if (!ent.isDirectory()) continue;
      if (RESERVED_ROOT_DIRS.has(ent.name)) continue;
      const candidate = inspectCandidateDir(
        path.join(PROJECT_ROOT, ent.name),
        ent.name,
        ent.name,
        true,
      );
      if (candidate && !seenIds.has(candidate.id)) {
        seenIds.add(candidate.id);
        found.push(candidate);
      }
    }
  } catch {
    // Ignore unreadable root
  }

  found.sort((a, b) => a.name.localeCompare(b.name, "fa"));
  return { projectRoot: PROJECT_ROOT, themes: found };
}

export function resolveThemeDirectory(relativePath: string): string | null {
  const cleanRel = relativePath.trim().replace(/^\/+/, "").replace(/\\/g, "/");
  if (!cleanRel || cleanRel.includes("..") || cleanRel.startsWith(".")) return null;
  const parts = cleanRel.split("/").filter(Boolean);
  if (parts.length === 0 || parts.length > 2) return null;
  if (parts.some((p) => p.startsWith(".") || !/^[a-zA-Z0-9._-]+$/.test(p))) return null;
  if (parts.length === 1 && RESERVED_ROOT_DIRS.has(parts[0])) return null;
  if (parts.length === 2 && parts[0] !== "themes") return null;

  const resolved = path.resolve(PROJECT_ROOT, cleanRel);
  if (!isInsideDir(PROJECT_ROOT, resolved)) return null;

  try {
    const stat = fs.lstatSync(resolved);
    if (!stat.isDirectory() || stat.isSymbolicLink()) return null;
    const realRoot = fs.realpathSync(PROJECT_ROOT);
    const realTarget = fs.realpathSync(resolved);
    if (!isInsideDir(realRoot, realTarget)) return null;
    return realTarget;
  } catch {
    return null;
  }
}

export function resolveThemeAsset(
  themeDir: string,
  requestedAsset: string,
  entryFile = "index.html",
): { filePath: string; contentType: string } | null {
  const safeEntry = sanitizeEntryFile(entryFile);
  let rawRel = (requestedAsset || "").trim().replace(/^\/+/, "").replace(/\\/g, "/");
  try {
    rawRel = decodeURIComponent(rawRel);
  } catch {
    return null;
  }
  if (!rawRel) rawRel = safeEntry;
  if (rawRel.includes("\0") || rawRel.includes("..")) return null;

  const segments = rawRel.split("/").filter(Boolean);
  if (segments.some((s) => s.startsWith("."))) return null;

  const candidate = path.resolve(themeDir, segments.join("/"));
  if (!isInsideDir(themeDir, candidate)) return null;

  let resolvedPath = candidate;
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(resolvedPath);
    if (stat.isSymbolicLink()) return null;
    if (stat.isDirectory()) {
      resolvedPath = path.resolve(candidate, safeEntry);
      if (!isInsideDir(themeDir, resolvedPath)) return null;
      stat = fs.lstatSync(resolvedPath);
    }
    if (!stat.isFile() || stat.isSymbolicLink()) return null;
  } catch {
    // SPA fallback for client-side routes without file extension
    if (path.extname(rawRel)) return null;
    resolvedPath = path.resolve(themeDir, safeEntry);
    if (!isInsideDir(themeDir, resolvedPath)) return null;
    try {
      stat = fs.lstatSync(resolvedPath);
      if (!stat.isFile() || stat.isSymbolicLink()) return null;
    } catch {
      return null;
    }
  }

  const realThemeDir = fs.realpathSync(themeDir);
  const realFile = fs.realpathSync(resolvedPath);
  if (!isInsideDir(realThemeDir, realFile)) return null;

  const ext = path.extname(realFile).toLowerCase();
  const contentType = ALLOWED_MIME_TYPES[ext];
  if (!contentType) return null;

  return { filePath: realFile, contentType };
}
