"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Bot,
  Coins,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FolderSearch,
  KeyRound,
  Layout,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { GurilaiStudioEmbed } from "@/components/studio-embed";
import {
  BACKEND_BASE_URL,
  agentsApi,
  authApi,
  backendFetch,
  type DiscoveredTheme,
  type RegisteredUi,
} from "@/lib/api/backendClient";
import { useSession } from "@/lib/auth/sessionStore";
import { normalizeValidIranPhone } from "@/lib/validation/phone";
import type { OutfitId, Profession, RoleConfig } from "@/lib/gorilai/types";
import { AdminDashboardHeader } from "./AdminDashboardHeader";
import { AdminAddAgent } from "./AdminAddAgent";
import { playBananaBurst } from "./banana-burst";
import { GorilaiAuthShell } from "./GorilaiAuthShell";
import { GorillaPortrait } from "./GorillaPortrait";

type AdminTab = "overview" | "users" | "agents" | "studio" | "chats" | "security";

interface AdminUserRow {
  id: number;
  phone: string;
  name: string;
  role: "user" | "admin";
  has_admin_password?: number | boolean;
  is_active: number;
  total_quota: number;
  used_tokens: number;
  available_tokens: number;
  daily_limit: number;
  daily_used: number;
  monthly_limit: number;
  monthly_used: number;
  is_frozen: number;
  last_login_at: string | null;
}

const PROVIDER_MODELS: Record<"openai" | "gemini", string[]> = {
  openai: ["gpt-4o-mini", "gpt-4o", "gpt-4.1"],
  gemini: ["gemini-3.5-flash-lite", "gemini-helium"],
};

const DEDICATED_SETTING_KEYS = new Set([
  "active_ui_id",
  "ui_registry_json",
  "default_ai_provider",
  "default_ai_model",
  "character_ai_provider",
  "character_ai_model",
  "allowed_providers_json",
  "default_user_total_quota",
  "default_user_daily_limit",
  "default_user_monthly_limit",
  "rate_limit_chat_per_minute",
  "ai_kill_switch",
]);

interface OverviewPayload {
  metrics?: {
    users?: { total_users: number; active_users: number; active_24h: number };
    chats?: { total_conversations: number; total_messages: number; total_tokens: number; total_cost_usd: number };
    gateway24h?: { requests_24h: number; errors_24h: number; blocked_24h: number };
  };
  health?: {
    mariadb?: { ok: boolean; latencyMs: number; error?: string };
    aiGateway?: { ok: boolean; error?: string };
  };
}

interface AgentRow {
  id: string;
  name: string;
  profession: string;
  tagline: string;
  greeting?: string;
  systemPrompt?: string;
  isPreset?: boolean;
  isActive: boolean;
  linkedCharacterId?: string | null;
  character?: {
    outfit?: string;
    accessories?: string[];
    personality?: Record<string, number>;
  };
  creator?: {
    id: number;
    phone: string;
    name: string;
    role: string;
  } | null;
  linkedCharacter?: {
    id: string;
    name: string;
    category: string;
    version: number;
    thumbnailDataUrl: string | null;
  } | null;
  updatedAt?: number;
}

interface AdminUserCharacterRow {
  id: string;
  name: string;
  category: string;
  ownerUserId: number | null;
  ownerPhone: string | null;
  ownerName: string | null;
  linkedAgentId: string | null;
  linkedAgentName: string | null;
  version: number;
  outfitName: string | null;
  thumbnailDataUrl: string | null;
  updatedAt: number;
}

interface ConversationMessageRow {
  id: number;
  role: "user" | "assistant" | "system";
  content: string;
  emotion?: string | null;
  provider?: string | null;
  model?: string | null;
  total_tokens?: number;
  created_at: string;
}

interface ConversationRow {
  id: string;
  user_name: string;
  phone: string;
  agent_name: string;
  title: string;
  message_count: number;
  total_tokens: number;
  total_cost_usd: number;
  updated_at: string;
}

interface GatewayLogRow {
  id: number;
  request_id: string;
  provider: string;
  model: string;
  status: string;
  total_tokens: number;
  cost_usd: number;
  latency_ms: number;
  error_code: string | null;
  created_at: string;
}

interface RateLimitRow {
  bucket_key: string;
  hit_count: number;
  expires_at: string;
}

const TABS: Array<{ id: AdminTab; label: string; icon: typeof Activity }> = [
  { id: "overview", label: "داشبورد", icon: Activity },
  { id: "users", label: "کاربران و توکن‌ها", icon: Users },
  { id: "agents", label: "دستیارها", icon: Bot },
  { id: "studio", label: "استودیوی کاراکتر", icon: Sparkles },
  { id: "chats", label: "گفتگوها", icon: MessageSquare },
  { id: "security", label: "AI Gateway و تنظیمات", icon: Shield },
];

export function AdminDashboardWorkspace() {
  const { user: sessionUser, token: sessionToken, setSession, setAdminUnlocked, requestLogout } = useSession();
  const [manualAdminToken, setManualAdminToken] = useState<string>("");
  const adminToken =
    manualAdminToken ||
    (sessionUser?.role === "admin" && sessionToken ? sessionToken : "");
  const setAdminToken = setManualAdminToken;
  useEffect(() => {
    if (!sessionToken) setManualAdminToken("");
  }, [sessionToken]);
  const [passcode, setPasscode] = useState("");
  const [needsLocalSetup, setNeedsLocalSetup] = useState(false);
  const [loginMode, setLoginMode] = useState<"credentials" | "passcode">("credentials");
  const [adminPhone, setAdminPhone] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const adminLoginBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setAdminUnlocked(Boolean(adminToken));
    return () => setAdminUnlocked(false);
  }, [adminToken, setAdminUnlocked]);

  useEffect(() => {
    if (adminToken) return;
    void fetch("/api/admin/auth", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.needsSetup === "boolean") {
          setNeedsLocalSetup(data.needsSetup);
        }
      })
      .catch(() => {});
  }, [adminToken]);

  const [tab, setTab] = useState<AdminTab>("overview");
  const [studioAgentId, setStudioAgentId] = useState<string>("");
  const [agentFilter, setAgentFilter] = useState<"all" | "preset" | "user">("all");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [roleTarget, setRoleTarget] = useState<AdminUserRow | null>(null);
  const [targetRole, setTargetRole] = useState<"user" | "admin">("admin");
  const [targetAdminPw, setTargetAdminPw] = useState("");
  const [showRoleTargetPw, setShowRoleTargetPw] = useState(false);
  const [showAddAdmin, setShowAddAdmin] = useState(false);
  const [newAdminPhone, setNewAdminPhone] = useState("");
  const [newAdminName, setNewAdminName] = useState("");
  const [newAdminRole, setNewAdminRole] = useState<"user" | "admin">("admin");
  const [newAdminPw, setNewAdminPw] = useState("");
  const [newAdminShowPw, setNewAdminShowPw] = useState(false);
  const [newAdminQuota, setNewAdminQuota] = useState("");
  const [createUserBusy, setCreateUserBusy] = useState(false);
  const [limitTarget, setLimitTarget] = useState<AdminUserRow | null>(null);
  const [editDailyLimit, setEditDailyLimit] = useState("");
  const [editMonthlyLimit, setEditMonthlyLimit] = useState("");
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [deletingAgentId, setDeletingAgentId] = useState<string | null>(null);
  const [userCharacters, setUserCharacters] = useState<AdminUserCharacterRow[]>([]);
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [activeConvModal, setActiveConvModal] = useState<{
    conv: ConversationRow;
    messages: ConversationMessageRow[];
    loading: boolean;
  } | null>(null);
  const [gatewayLogs, setGatewayLogs] = useState<GatewayLogRow[]>([]);
  const [rateLimits, setRateLimits] = useState<RateLimitRow[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [newUiId, setNewUiId] = useState("");
  const [newUiName, setNewUiName] = useState("");
  const [newUiUrl, setNewUiUrl] = useState("");
  const [newUiDesc, setNewUiDesc] = useState("");
  const [scannedThemes, setScannedThemes] = useState<DiscoveredTheme[]>([]);
  const [projectRootPath, setProjectRootPath] = useState("");
  const [scanningThemes, setScanningThemes] = useState(false);
  const [themeBusyId, setThemeBusyId] = useState<string | null>(null);
  const [themeScanError, setThemeScanError] = useState<string | null>(null);

  async function handleAdminSignIn(e: React.FormEvent) {
    e.preventDefault();
    let validPhone = "";
    if (loginMode === "credentials") {
      const normalized = normalizeValidIranPhone(adminPhone);
      if (!normalized) {
        setAuthError("شماره موبایل معتبر نیست (باید ۱۱ رقم و با ۰۹ شروع شود، مثال: 09156858168).");
        return;
      }
      validPhone = normalized;
    }

    playBananaBurst(adminLoginBtnRef.current);
    setAuthBusy(true);
    setAuthError(null);
    try {
      if (loginMode === "credentials") {
        const res = await authApi.adminCredentialsLogin(validPhone, adminPassword);
        setAdminToken(res.token);
        setSession({ token: res.token, user: res.user });
        setAdminPassword("");
      } else {
        const res = await authApi.adminLogin(passcode);
        setAdminToken(res.token);
        setSession({ token: res.token, user: { id: 0, phone: "", name: "Admin", role: "admin" } });
        setPasscode("");
      }
    } catch (err) {
      const maybe = err as { status?: number; backendUnavailable?: boolean; message?: string };
      const offline =
        Boolean(maybe?.backendUnavailable) ||
        maybe?.status === 503 ||
        (err instanceof Error && /failed to fetch|اتصال به سرور مرکزی/i.test(err.message));

      if (loginMode === "credentials" && offline) {
        setAuthError("سرور مرکزی (services/backend) یا دیتابیس MariaDB در دسترس نیست. لطفاً بک‌اند و MariaDB را روشن کنید.");
        return;
      }

      if (loginMode === "passcode") {
        // Allow fallback sign-in through local Next.js admin auth so Studio works even before WAMP starts
        try {
          const localRes = await fetch("/api/admin/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: needsLocalSetup ? "setup" : "login",
              passcode,
            }),
          });
          const localData = await localRes.json();
          if (localRes.status === 409) setNeedsLocalSetup(false);
          if (localRes.ok && localData.isAdmin && localData.token) {
            setAdminToken(localData.token);
            setPasscode("");
            setNotice("بک‌اند MariaDB در دسترس نیست؛ حالت محلی (استودیو) فعال شد.");
            return;
          }
          if (localRes.status === 401) {
            setAuthError("رمز مستر سرور اشتباه است.");
            return;
          }
        } catch {
          // Ignore
        }
      }
      setAuthError(
        err instanceof Error && !/failed to fetch/i.test(err.message)
          ? err.message
          : "ورود ناموفق بود. رمز مدیریت یا اتصال به بک‌اند را بررسی کنید.",
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function openConversationMessages(conv: ConversationRow) {
    setActiveConvModal({ conv, messages: [], loading: true });
    try {
      const data = await backendFetch<{ ok: boolean; messages: ConversationMessageRow[] }>(
        `/admin/conversations/${encodeURIComponent(conv.id)}/messages`,
        {},
        adminToken,
      );
      setActiveConvModal({ conv, messages: data.messages || [], loading: false });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "خطا در دریافت پیام‌های گفتگو.");
      setActiveConvModal(null);
    }
  }

  const refreshActiveTab = useCallback(async () => {
    if (!adminToken || tab === "studio") return;
    setLoading(true);
    setNotice(null);
    try {
      if (tab === "overview") {
        const data = await backendFetch<OverviewPayload>("/admin/overview", {}, adminToken);
        setOverview(data);
      } else if (tab === "users") {
        const q = userSearch.trim() ? `?q=${encodeURIComponent(userSearch.trim())}` : "";
        const data = await backendFetch<{ users: AdminUserRow[] }>(`/admin/users${q}`, {}, adminToken);
        setUsers(data.users || []);
      } else if (tab === "agents") {
        const data = await backendFetch<{
          agents: AgentRow[];
          userCharacters?: AdminUserCharacterRow[];
        }>("/admin/agents", {}, adminToken);
        setAgents(data.agents || []);
        setUserCharacters(data.userCharacters || []);
      } else if (tab === "chats") {
        const data = await backendFetch<{ conversations: ConversationRow[] }>("/admin/conversations", {}, adminToken);
        setConversations(data.conversations || []);
      } else if (tab === "security") {
        const [gw, st] = await Promise.all([
          backendFetch<{ logs: GatewayLogRow[]; rateLimits: RateLimitRow[] }>("/admin/gateway-logs", {}, adminToken),
          backendFetch<{ settings: Record<string, string> }>("/admin/settings", {}, adminToken),
        ]);
        setGatewayLogs(gw.logs || []);
        setRateLimits(gw.rateLimits || []);
        setSettings(st.settings || {});
        setScanningThemes(true);
        setThemeScanError(null);
        try {
          const scan = await backendFetch<{
            ok: boolean;
            projectRoot: string;
            themes: DiscoveredTheme[];
          }>("/admin/themes/scan", {}, adminToken);
          setProjectRootPath(scan.projectRoot || "");
          setScannedThemes(scan.themes || []);
        } catch (scanErr) {
          setThemeScanError(
            scanErr instanceof Error ? scanErr.message : "خطا در اسکن پوشه‌های تم در روت پروژه.",
          );
        } finally {
          setScanningThemes(false);
        }
      }
    } catch (err) {
      setNotice(
        err instanceof Error
          ? `اتصال به بک‌اند (${BACKEND_BASE_URL}) برقرار نشد: ${err.message}`
          : "خطا در بارگذاری داده‌های پنل ادمین.",
      );
    } finally {
      setLoading(false);
    }
  }, [adminToken, tab, userSearch]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshActiveTab();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshActiveTab]);

  async function adjustTokens(userId: number, quotaDelta: number, note: string) {
    try {
      await backendFetch(
        `/admin/users/${userId}/wallet`,
        { method: "PATCH", body: JSON.stringify({ quotaDelta, note }) },
        adminToken,
      );
      setNotice("موجودی توکن کاربر با موفقیت به‌روزرسانی شد.");
      void refreshActiveTab();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "خطا در تغییر توکن.");
    }
  }

  async function toggleFreezeWallet(userId: number, isFrozen: boolean) {
    try {
      await backendFetch(
        `/admin/users/${userId}/wallet`,
        {
          method: "PATCH",
          body: JSON.stringify({
            isFrozen: !isFrozen,
            note: !isFrozen ? "مسدودسازی توسط ادمین" : "رفع مسدودسازی توسط ادمین",
          }),
        },
        adminToken,
      );
      void refreshActiveTab();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "خطا در تغییر وضعیت کیف پول.");
    }
  }

  async function saveSettings(override?: Record<string, string>) {
    const payload = override ?? settings;
    try {
      await backendFetch(
        "/admin/settings",
        { method: "PUT", body: JSON.stringify(payload) },
        adminToken,
      );
      if (override) setSettings(override);
      setNotice("تنظیمات سیستم در MariaDB ذخیره شد.");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "ذخیره تنظیمات ناموفق بود.");
    }
  }

  function isStrongAdminPassword(pw: string): boolean {
    const trimmed = pw.trim();
    return trimmed.length >= 8 && /[a-zA-Z]/.test(trimmed) && /\d/.test(trimmed);
  }

  async function submitCreateAdminUser(e: React.FormEvent) {
    e.preventDefault();
    const normalizedPhone = normalizeValidIranPhone(newAdminPhone);
    if (!normalizedPhone) {
      setNotice("شماره موبایل معتبر نیست (باید ۱۱ رقم و با ۰۹ شروع شود، مثال: 09123456789).");
      return;
    }
    const cleanName = newAdminName.trim();
    if (cleanName.length < 2) {
      setNotice("نام کاربر باید حداقل ۲ حرف باشد.");
      return;
    }
    if (newAdminRole === "admin" && !isStrongAdminPassword(newAdminPw)) {
      setNotice("رمز ادمین باید حداقل ۸ کاراکتر و شامل حداقل یک حرف انگلیسی و یک عدد باشد.");
      return;
    }
    let parsedQuota: number | undefined;
    if (newAdminQuota.trim() !== "") {
      const qNum = Number(newAdminQuota.trim());
      if (!Number.isInteger(qNum) || qNum < 0) {
        setNotice("سهمیه توکن اولیه باید عدد صحیح غیرمنفی باشد.");
        return;
      }
      parsedQuota = qNum;
    }

    setCreateUserBusy(true);
    try {
      await backendFetch(
        "/admin/users",
        {
          method: "POST",
          body: JSON.stringify({
            phone: normalizedPhone,
            name: cleanName,
            role: newAdminRole,
            ...(newAdminRole === "admin" ? { adminPassword: newAdminPw.trim() } : {}),
            ...(parsedQuota !== undefined ? { totalQuota: parsedQuota } : {}),
          }),
        },
        adminToken,
      );
      setNotice(
        newAdminRole === "admin"
          ? `کاربر ${normalizedPhone} با نقش ادمین و رمز امن در MariaDB ثبت/ارتقا داده شد.`
          : `کاربر ${normalizedPhone} در MariaDB ثبت شد.`,
      );
      setNewAdminPhone("");
      setNewAdminName("");
      setNewAdminPw("");
      setNewAdminQuota("");
      setNewAdminShowPw(false);
      setShowAddAdmin(false);
      void refreshActiveTab();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "خطا در ثبت یا ارتقای کاربر.");
    } finally {
      setCreateUserBusy(false);
    }
  }

  async function submitRoleChange(e: React.FormEvent) {
    e.preventDefault();
    if (!roleTarget) return;
    const incomingPw = targetAdminPw.trim();
    if (targetRole === "admin") {
      if (!roleTarget.has_admin_password && !isStrongAdminPassword(incomingPw)) {
        setNotice("برای ارتقا به ادمین، رمز حداقل ۸ کاراکتری (شامل حرف انگلیسی و عدد) الزامی است.");
        return;
      }
      if (incomingPw && !isStrongAdminPassword(incomingPw)) {
        setNotice("رمز ادمین جدید باید حداقل ۸ کاراکتر و شامل حرف انگلیسی و عدد باشد.");
        return;
      }
    }
    try {
      await backendFetch(
        `/admin/users/${roleTarget.id}/role`,
        {
          method: "PATCH",
          body: JSON.stringify({
            role: targetRole,
            ...(incomingPw ? { adminPassword: incomingPw } : {}),
          }),
        },
        adminToken,
      );
      setNotice(
        targetRole === "admin"
          ? `نقش ${roleTarget.phone} با رمز امن به ادمین تغییر یافت.`
          : `نقش ${roleTarget.phone} به کاربر عادی تغییر یافت و نشست‌هایش لغو شد.`,
      );
      setRoleTarget(null);
      setTargetAdminPw("");
      setShowRoleTargetPw(false);
      void refreshActiveTab();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "خطا در تغییر نقش کاربر.");
    }
  }

  async function submitUserLimits(e: React.FormEvent) {
    e.preventDefault();
    if (!limitTarget) return;
    const dailyLimit = Number(editDailyLimit);
    const monthlyLimit = Number(editMonthlyLimit);
    if (!Number.isInteger(dailyLimit) || dailyLimit < 0 || !Number.isInteger(monthlyLimit) || monthlyLimit < 0) {
      setNotice("مقادیر سقف روزانه و ماهانه باید عدد صحیح غیرمنفی باشند.");
      return;
    }
    try {
      await backendFetch(
        `/admin/users/${limitTarget.id}/wallet`,
        {
          method: "PATCH",
          body: JSON.stringify({
            dailyLimit,
            monthlyLimit,
            note: "تنظیم سقف مصرف توسط ادمین",
          }),
        },
        adminToken,
      );
      setNotice(`سقف مصرف ${limitTarget.phone} ذخیره شد.`);
      setLimitTarget(null);
      void refreshActiveTab();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "خطا در ذخیره سقف مصرف.");
    }
  }

  function getAllowedProviders(): Array<"openai" | "gemini"> {
    try {
      const parsed = JSON.parse(settings.allowed_providers_json || '["openai","gemini"]') as unknown;
      if (Array.isArray(parsed)) {
        const clean = parsed.filter((p): p is "openai" | "gemini" => p === "openai" || p === "gemini");
        if (clean.length > 0) return clean;
      }
    } catch {
      // keep both
    }
    return ["openai", "gemini"];
  }

  function toggleAllowedProvider(provider: "openai" | "gemini") {
    const current = getAllowedProviders();
    const exists = current.includes(provider);
    if (exists && current.length === 1) {
      setNotice("حداقل یک پروایدر باید فعال باقی بماند.");
      return;
    }
    const next = exists ? current.filter((p) => p !== provider) : [...current, provider];
    setSettings((prev) => ({
      ...prev,
      allowed_providers_json: JSON.stringify(next),
      ...(!next.includes((prev.default_ai_provider as "openai" | "gemini") || "openai")
        ? {
            default_ai_provider: next[0],
            default_ai_model: PROVIDER_MODELS[next[0]][0],
          }
        : {}),
      ...(!next.includes((prev.character_ai_provider as "openai" | "gemini") || "openai")
        ? {
            character_ai_provider: next[0],
            character_ai_model: PROVIDER_MODELS[next[0]][0],
          }
        : {}),
    }));
  }

  function updateProviderField(
    kind: "chat" | "character",
    provider: "openai" | "gemini",
  ) {
    const modelList = PROVIDER_MODELS[provider];
    if (kind === "chat") {
      setSettings((prev) => ({
        ...prev,
        default_ai_provider: provider,
        default_ai_model: modelList.includes(prev.default_ai_model || "")
          ? prev.default_ai_model
          : modelList[0],
      }));
    } else {
      setSettings((prev) => ({
        ...prev,
        character_ai_provider: provider,
        character_ai_model: modelList.includes(prev.character_ai_model || "")
          ? prev.character_ai_model
          : modelList[0],
      }));
    }
  }

  function getParsedUiRegistry(): RegisteredUi[] {
    const fallback: RegisteredUi[] = [
      {
        id: "tropical-web",
        name: "گوریلای وب (جزیره استوایی)",
        url: "/",
        description: "رابط اصلی فعلی با چت، ایجنت‌روم و استودیو",
        enabled: true,
      },
    ];
    try {
      const parsed = JSON.parse(settings.ui_registry_json || "[]") as unknown;
      if (!Array.isArray(parsed) || parsed.length === 0) return fallback;
      return parsed.filter(
        (item): item is RegisteredUi =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as RegisteredUi).id === "string" &&
          typeof (item as RegisteredUi).name === "string" &&
          typeof (item as RegisteredUi).url === "string",
      );
    } catch {
      return fallback;
    }
  }

  const activeUiId = settings.active_ui_id || "tropical-web";
  const uiRegistry = getParsedUiRegistry();

  function isSafePreviewHref(url: string): boolean {
    if (!url) return false;
    return url.startsWith("/") || /^https?:\/\//i.test(url);
  }

  async function scanRootThemes() {
    if (!adminToken) return;
    setScanningThemes(true);
    setThemeScanError(null);
    try {
      const scan = await backendFetch<{
        ok: boolean;
        projectRoot: string;
        themes: DiscoveredTheme[];
      }>("/admin/themes/scan", {}, adminToken);
      setProjectRootPath(scan.projectRoot || "");
      setScannedThemes(scan.themes || []);
      setNotice(`اسکن روت پروژه انجام شد (${scan.themes?.length ?? 0} پوشه تم پیدا شد).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "خطا در اسکن پوشه‌های تم.";
      setThemeScanError(msg);
      setNotice(msg);
    } finally {
      setScanningThemes(false);
    }
  }

  async function registerDiscoveredTheme(theme: DiscoveredTheme, activate: boolean) {
    setThemeBusyId(theme.id);
    try {
      const res = await backendFetch<{
        ok: boolean;
        theme: RegisteredUi;
        activeUiId: string;
        registeredUis: RegisteredUi[];
      }>(
        "/admin/themes/register",
        {
          method: "POST",
          body: JSON.stringify({
            id: theme.id,
            folderName: theme.folderName,
            relativePath: theme.relativePath,
            name: theme.name,
            description: theme.description,
            activate,
          }),
        },
        adminToken,
      );
      setSettings((prev) => ({
        ...prev,
        ui_registry_json: JSON.stringify(res.registeredUis),
        active_ui_id: res.activeUiId,
      }));
      setNotice(
        activate
          ? `تم «${theme.name}» در دیتابیس ثبت و به‌عنوان رابط کاربری فعال انتخاب شد.`
          : `تم «${theme.name}» در دیتابیس MariaDB ثبت شد.`,
      );
      await scanRootThemes();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "ثبت تم در دیتابیس ناموفق بود.");
    } finally {
      setThemeBusyId(null);
    }
  }

  async function activateUiTheme(id: string) {
    setThemeBusyId(id);
    try {
      const res = await backendFetch<{ ok: boolean; activeUiId: string; activeUi: RegisteredUi }>(
        "/admin/themes/activate",
        { method: "POST", body: JSON.stringify({ id }) },
        adminToken,
      );
      setSettings((prev) => ({ ...prev, active_ui_id: res.activeUiId }));
      setScannedThemes((prev) =>
        prev.map((t) => ({ ...t, isActive: t.id === res.activeUiId })),
      );
      setNotice(`رابط کاربری «${res.activeUi?.name || res.activeUiId}» در دیتابیس فعال شد.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "فعال‌سازی تم ناموفق بود.");
    } finally {
      setThemeBusyId(null);
    }
  }

  async function selectActiveUi(id: string) {
    await activateUiTheme(id);
  }

  async function addRegisteredUi(e: React.FormEvent) {
    e.preventDefault();
    const id = newUiId.trim();
    const name = newUiName.trim();
    const url = newUiUrl.trim();
    if (!/^[a-zA-Z0-9_-]{2,64}$/.test(id)) {
      setNotice("شناسه UI فقط می‌تواند شامل حروف انگلیسی، عدد، خط تیره و زیرخط باشد.");
      return;
    }
    if (!name || (!url.startsWith("/") && !/^https?:\/\//i.test(url))) {
      setNotice("نام UI و آدرس معتبر (شروع با / یا http/https) الزامی است.");
      return;
    }
    if (uiRegistry.some((u) => u.id === id)) {
      setNotice("این شناسه قبلاً ثبت شده است.");
      return;
    }
    const nextList: RegisteredUi[] = [
      ...uiRegistry,
      { id, name, url, description: newUiDesc.trim(), enabled: true },
    ];
    const next = { ...settings, ui_registry_json: JSON.stringify(nextList) };
    await saveSettings(next);
    setNewUiId("");
    setNewUiName("");
    setNewUiUrl("");
    setNewUiDesc("");
  }

  async function removeRegisteredUi(id: string) {
    if (uiRegistry.length <= 1) {
      setNotice("حداقل یک رابط کاربری باید ثبت بماند.");
      return;
    }
    const nextList = uiRegistry.filter((u) => u.id !== id);
    const nextActive = activeUiId === id ? nextList[0].id : activeUiId;
    const next = {
      ...settings,
      active_ui_id: nextActive,
      ui_registry_json: JSON.stringify(nextList),
    };
    await saveSettings(next);
  }

  if (!adminToken) {
    return (
      <GorilaiAuthShell
        title="ورود به پنل مدیریت گوریلای"
        subtitle="برای ورود به پنل ادمین، شماره موبایل و رمز مدیریت را وارد کن"
      >
        <form onSubmit={handleAdminSignIn} className="grid gap-4">
          <div
            className="grid grid-cols-2 gap-1.5 rounded-2xl border p-1 text-xs font-extrabold"
            style={{
              backgroundColor: "var(--g-surface-soft)",
              borderColor: "var(--g-border-strong)",
            }}
          >
            <button
              type="button"
              onClick={() => {
                setLoginMode("credentials");
                setAuthError(null);
              }}
              className="min-h-[38px] rounded-xl py-1.5 transition"
              style={{
                backgroundColor: loginMode === "credentials" ? "var(--g-cta-bg)" : "transparent",
                color: loginMode === "credentials" ? "var(--g-cta-text)" : "var(--g-text-secondary)",
              }}
            >
              موبایل + رمز ادمین
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode("passcode");
                setAuthError(null);
              }}
              className="min-h-[38px] rounded-xl py-1.5 transition"
              style={{
                backgroundColor: loginMode === "passcode" ? "var(--g-cta-bg)" : "transparent",
                color: loginMode === "passcode" ? "var(--g-cta-text)" : "var(--g-text-secondary)",
              }}
            >
              رمز مستر سرور
            </button>
          </div>

          {loginMode === "credentials" ? (
            <>
              <label className="grid gap-1.5 text-xs font-extrabold sm:text-sm">
                <span className="flex items-center gap-1.5">
                  <Phone size={15} /> شماره موبایل ادمین
                </span>
                <input
                  type="tel"
                  dir="ltr"
                  required
                  placeholder="09156858168"
                  value={adminPhone}
                  onChange={(e) => setAdminPhone(e.target.value)}
                  className="auth-input-solid min-h-[46px] rounded-2xl px-3.5 py-2.5 text-sm font-bold outline-none transition"
                />
              </label>
              <label className="grid gap-1.5 text-xs font-extrabold sm:text-sm">
                <span className="flex items-center gap-1.5">
                  <KeyRound size={15} /> رمز ادمین
                </span>
                <input
                  type="password"
                  required
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="auth-input-solid min-h-[46px] rounded-2xl px-3.5 py-2.5 text-sm font-bold outline-none transition"
                />
              </label>
            </>
          ) : (
            <label className="grid gap-1.5 text-xs font-extrabold sm:text-sm">
              <span className="flex items-center gap-1.5">
                <KeyRound size={15} />
                {needsLocalSetup ? "یک رمز مدیریت تعیین کنید (حداقل ۴ نویسه)" : "رمز مستر سرور"}
              </span>
              <input
                type="password"
                required
                minLength={4}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="auth-input-solid min-h-[46px] rounded-2xl px-3.5 py-2.5 text-sm font-bold outline-none transition"
              />
            </label>
          )}

          <button
            ref={adminLoginBtnRef}
            type="submit"
            disabled={authBusy}
            className="tg-btn auth-cta-solid mt-1 flex min-h-[48px] items-center justify-center rounded-2xl px-5 py-3 text-sm font-extrabold disabled:opacity-60"
          >
            {authBusy ? "در حال بررسی…" : "ورود به پنل ادمین"}
          </button>

          {authError && (
            <p
              role="alert"
              className="rounded-2xl border px-3.5 py-2.5 text-xs font-extrabold"
              style={{
                backgroundColor: "var(--g-surface-strong)",
                borderColor: "var(--g-danger-border)",
                color: "var(--g-danger-text)",
              }}
            >
              {authError}
            </p>
          )}
        </form>
      </GorilaiAuthShell>
    );
  }

  return (
    <div dir="rtl" className="relative z-10 min-h-dvh pb-16">
      <AdminDashboardHeader onLocalLogout={() => setAdminToken("")} />

      <main className="mx-auto max-w-[1480px] space-y-4 px-4 py-5 sm:px-6">
        <div
          className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl border p-4"
          style={{
            backgroundColor: "var(--g-surface-strong)",
            borderColor: "var(--g-border-strong)",
          }}
        >
          <div>
            <h1 className="text-lg font-extrabold" style={{ color: "var(--g-text)" }}>
              پنل مدیریت جامع گوریلای (MVP)
            </h1>
            <p className="mt-0.5 text-xs" style={{ color: "var(--g-text-muted)" }}>
              مدیریت کاربران، توکن‌ها، دستیارها، چت‌ها، AI Gateway و استودیوی کاراکتر · بدون نیاز به Redis
            </p>
          </div>

        </div>

        {/* Navigation tabs */}
        <nav
          className="glass-soft flex flex-wrap gap-1.5 rounded-2xl border p-2"
          style={{ backgroundColor: "var(--g-surface)", borderColor: "var(--g-border)" }}
        >
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition"
                style={{
                  backgroundColor: active ? "var(--g-cta-bg)" : "var(--g-surface-soft)",
                  color: active ? "var(--g-cta-text)" : "var(--g-text-secondary)",
                  borderColor: active ? "var(--g-cta-bg)" : "var(--g-border)",
                }}
              >
                <Icon size={15} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {notice && (
          <div
            className="rounded-2xl border px-4 py-2.5 text-xs font-bold"
            style={{
              backgroundColor: "var(--g-surface-strong)",
              borderColor: "var(--g-border-strong)",
              color: "var(--g-text)",
            }}
          >
            {notice}
          </div>
        )}

        {/* Tab 1: Overview */}
        {tab === "overview" && (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div
              className="glass-panel rounded-2xl border p-4"
              style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
            >
              <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "var(--g-text-muted)" }}>
                <Users size={15} /> کل کاربران
              </div>
              <div className="mt-2 text-2xl font-extrabold">
                {overview?.metrics?.users?.total_users ?? "—"}
              </div>
              <div className="mt-1 text-[11px]" style={{ color: "var(--g-text-muted)" }}>
                فعال در ۲۴ ساعت اخیر: {overview?.metrics?.users?.active_24h ?? "—"}
              </div>
            </div>

            <div
              className="glass-panel rounded-2xl border p-4"
              style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
            >
              <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "var(--g-text-muted)" }}>
                <MessageSquare size={15} /> کل پیام‌ها
              </div>
              <div className="mt-2 text-2xl font-extrabold">
                {overview?.metrics?.chats?.total_messages ?? "—"}
              </div>
              <div className="mt-1 text-[11px]" style={{ color: "var(--g-text-muted)" }}>
                تعداد گفتگوها: {overview?.metrics?.chats?.total_conversations ?? "—"}
              </div>
            </div>

            <div
              className="glass-panel rounded-2xl border p-4"
              style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
            >
              <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "var(--g-text-muted)" }}>
                <Coins size={15} /> مصرف کل توکن
              </div>
              <div className="mt-2 text-2xl font-extrabold">
                {Number(overview?.metrics?.chats?.total_tokens ?? 0).toLocaleString("fa-IR")}
              </div>
              <div className="mt-1 text-[11px]" style={{ color: "var(--g-text-muted)" }}>
                هزینه تخمینی: ${Number(overview?.metrics?.chats?.total_cost_usd ?? 0).toFixed(4)}
              </div>
            </div>

            <div
              className="glass-panel rounded-2xl border p-4"
              style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
            >
              <div className="flex items-center gap-2 text-xs font-bold" style={{ color: "var(--g-text-muted)" }}>
                <Database size={15} /> سلامت سرویس‌ها
              </div>
              <div className="mt-2 space-y-1 text-xs font-bold">
                <p>
                  MariaDB (WAMP):{" "}
                  {overview?.health?.mariadb?.ok ? `متصل (${overview.health.mariadb.latencyMs}ms)` : "قطع / نیاز به اتصال"}
                </p>
                <p>
                  AI Gateway: {overview?.health?.aiGateway?.ok ? "متصل و ایزوله" : "در دسترس نیست"}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Tab 2: Users & Token Wallets */}
        {tab === "users" && (
          <section
            className="glass-panel space-y-3 rounded-3xl border p-4"
            style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold">مدیریت کاربران، نقش ادمین و توکن‌ها</h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddAdmin((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/45 bg-amber-500/15 px-3 py-1.5 text-xs font-extrabold text-amber-950 dark:text-amber-200"
                >
                  <UserPlus size={14} />
                  {showAddAdmin ? "بستن فرم" : "ساخت / ارتقای ادمین"}
                </button>
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="جستجو با شماره یا نام…"
                  className="rounded-xl border px-3 py-1.5 text-xs outline-none"
                  style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                />
                <button
                  type="button"
                  onClick={() => void refreshActiveTab()}
                  className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold"
                  style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
                >
                  <Search size={13} /> جستجو
                </button>
              </div>
            </div>

            {showAddAdmin && (
              <form
                onSubmit={(e) => void submitCreateAdminUser(e)}
                className="grid gap-2.5 rounded-2xl border p-3.5 text-xs sm:grid-cols-2 lg:grid-cols-3"
                style={{ borderColor: "var(--g-border-strong)", backgroundColor: "var(--g-surface-soft)" }}
              >
                <div className="sm:col-span-2 lg:col-span-3">
                  <strong className="text-xs font-extrabold">
                    ثبت کاربر جدید یا ارتقای مستقیم کاربر موجود به ادمین (ذخیره در MariaDB)
                  </strong>
                  <p className="mt-0.5 text-[11px] opacity-75">
                    اگر این شماره قبلاً در دیتابیس باشد، نقش و رمز ادمین آن به‌صورت امن (scrypt) به‌روزرسانی می‌شود.
                  </p>
                </div>
                <label className="grid gap-1 font-bold">
                  شماره موبایل
                  <input
                    dir="ltr"
                    type="tel"
                    required
                    placeholder="09123456789"
                    value={newAdminPhone}
                    onChange={(e) => setNewAdminPhone(e.target.value)}
                    className="rounded-xl border px-3 py-2 font-mono outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  />
                </label>
                <label className="grid gap-1 font-bold">
                  نام و نام خانوادگی
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="مثلاً مدیر سیستم"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    className="rounded-xl border px-3 py-2 outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  />
                </label>
                <label className="grid gap-1 font-bold">
                  نقش حساب
                  <select
                    value={newAdminRole}
                    onChange={(e) => setNewAdminRole(e.target.value === "user" ? "user" : "admin")}
                    className="rounded-xl border px-3 py-2 outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  >
                    <option value="admin">ادمین (با رمز ورود به پنل)</option>
                    <option value="user">کاربر عادی</option>
                  </select>
                </label>
                {newAdminRole === "admin" && (
                  <label className="grid gap-1 font-bold">
                    رمز ادمین (حداقل ۸ کاراکتر، حرف انگلیسی + عدد)
                    <div className="relative flex items-center">
                      <input
                        dir="ltr"
                        type={newAdminShowPw ? "text" : "password"}
                        required
                        minLength={8}
                        placeholder="مثلاً Admin2025!"
                        value={newAdminPw}
                        onChange={(e) => setNewAdminPw(e.target.value)}
                        className="w-full rounded-xl border px-3 py-2 pl-9 font-mono outline-none"
                        style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                      />
                      <button
                        type="button"
                        onClick={() => setNewAdminShowPw((v) => !v)}
                        aria-label="نمایش یا مخفی‌سازی رمز"
                        className="absolute left-2 opacity-70 hover:opacity-100"
                      >
                        {newAdminShowPw ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </label>
                )}
                <label className="grid gap-1 font-bold">
                  سهمیه اولیه توکن (اختیاری)
                  <input
                    type="number"
                    min={0}
                    placeholder="پیش‌فرض سیستم"
                    value={newAdminQuota}
                    onChange={(e) => setNewAdminQuota(e.target.value)}
                    className="rounded-xl border px-3 py-2 outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  />
                </label>
                <div className="flex items-end gap-2">
                  <button
                    type="submit"
                    disabled={createUserBusy}
                    className="rounded-xl px-4 py-2 font-bold disabled:opacity-60"
                    style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
                  >
                    {createUserBusy ? "در حال ذخیره…" : "ذخیره در دیتابیس"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddAdmin(false)}
                    className="rounded-xl border px-3 py-2 font-bold"
                    style={{ borderColor: "var(--g-border)" }}
                  >
                    انصراف
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-right text-xs">
                <thead>
                  <tr className="border-b opacity-75" style={{ borderColor: "var(--g-border)" }}>
                    <th className="py-2">شماره (نام کاربری)</th>
                    <th className="py-2">نام</th>
                    <th className="py-2">نقش</th>
                    <th className="py-2">سهمیه کل</th>
                    <th className="py-2">مصرف‌شده</th>
                    <th className="py-2">باقی‌مانده</th>
                    <th className="py-2">سقف روزانه</th>
                    <th className="py-2">وضعیت</th>
                    <th className="py-2">عملیات توکن و نقش</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className="border-b" style={{ borderColor: "var(--g-border)" }}>
                      <td dir="ltr" className="py-2.5 text-right font-mono font-bold">
                        {u.phone}
                      </td>
                      <td className="py-2.5">{u.name || "—"}</td>
                      <td className="py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            u.role === "admin"
                              ? "bg-amber-500/20 text-amber-950 dark:text-amber-200"
                              : "bg-sky-500/15 text-sky-900 dark:text-sky-200"
                          }`}
                        >
                          {u.role === "admin"
                            ? u.has_admin_password
                              ? "ادمین (دارای رمز)"
                              : "ادمین (بدون رمز!)"
                            : "کاربر عادی"}
                        </span>
                      </td>
                      <td className="py-2.5">{Number(u.total_quota ?? 0).toLocaleString("en-US")}</td>
                      <td className="py-2.5">{Number(u.used_tokens ?? 0).toLocaleString("en-US")}</td>
                      <td className="py-2.5 font-bold">
                        {Number(u.available_tokens ?? 0).toLocaleString("en-US")}
                      </td>
                      <td className="py-2.5">
                        {Number(u.daily_used ?? 0)} / {Number(u.daily_limit ?? 0)}
                      </td>
                      <td className="py-2.5">{u.is_frozen ? "مسدود" : "فعال"}</td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => void adjustTokens(u.id, 10_000, "شارژ دستی +۱۰k")}
                            className="rounded-lg border px-2 py-1 font-bold"
                            style={{ borderColor: "var(--g-border-strong)" }}
                          >
                            +10k
                          </button>
                          <button
                            type="button"
                            onClick={() => void adjustTokens(u.id, -5_000, "کسر دستی -۵k")}
                            className="rounded-lg border px-2 py-1 font-bold"
                            style={{ borderColor: "var(--g-border)" }}
                          >
                            -5k
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLimitTarget(u);
                              setEditDailyLimit(String(u.daily_limit ?? 10000));
                              setEditMonthlyLimit(String(u.monthly_limit ?? 100000));
                            }}
                            className="rounded-lg border px-2 py-1 font-bold"
                            style={{ borderColor: "var(--g-border-strong)" }}
                          >
                            سقف مصرف
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRoleTarget(u);
                              setTargetRole("admin");
                              setTargetAdminPw("");
                              setShowRoleTargetPw(false);
                            }}
                            className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 font-bold text-amber-950 dark:text-amber-200"
                          >
                            {u.role === "admin" ? "نقش / تغییر رمز" : "تبدیل به ادمین"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleFreezeWallet(u.id, Boolean(u.is_frozen))}
                            className="rounded-lg border px-2 py-1 font-bold"
                            style={{
                              borderColor: "var(--g-danger-border)",
                              color: "var(--g-danger-text)",
                            }}
                          >
                            {u.is_frozen ? "آزادسازی" : "فریز"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {users.length === 0 && (
                    <tr>
                      <td colSpan={9} className="py-6 text-center opacity-70">
                        کاربری یافت نشد (پس از اتصال MariaDB کاربران اینجا نمایش داده می‌شوند).
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {roleTarget && (
              <form
                onSubmit={(e) => void submitRoleChange(e)}
                className="mt-3 grid gap-2.5 rounded-2xl border p-3.5 text-xs sm:grid-cols-4"
                style={{ borderColor: "var(--g-border-strong)", backgroundColor: "var(--g-surface-soft)" }}
              >
                <div className="sm:col-span-4 font-extrabold">
                  مدیریت نقش و رمز ادمین برای{" "}
                  <span dir="ltr" className="font-mono">{roleTarget.phone}</span> ({roleTarget.name || "—"})
                </div>
                <select
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value === "admin" ? "admin" : "user")}
                  className="rounded-xl border px-3 py-2 outline-none"
                  style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                >
                  <option value="user">کاربر عادی (حذف رمز ادمین)</option>
                  <option value="admin">ادمین (نیازمند رمز ادمین)</option>
                </select>
                {targetRole === "admin" && (
                  <div className="relative flex items-center sm:col-span-2">
                    <input
                      dir="ltr"
                      type={showRoleTargetPw ? "text" : "password"}
                      minLength={roleTarget.has_admin_password ? 0 : 8}
                      required={!roleTarget.has_admin_password}
                      value={targetAdminPw}
                      onChange={(e) => setTargetAdminPw(e.target.value)}
                      placeholder={
                        roleTarget.has_admin_password
                          ? "رمز جدید (اختیاری؛ حداقل ۸ کاراکتر، حرف + عدد)"
                          : "رمز ادمین الزامی (حرف انگلیسی + عدد، حداقل ۸)"
                      }
                      className="w-full rounded-xl border px-3 py-2 pl-9 font-mono outline-none"
                      style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRoleTargetPw((v) => !v)}
                      aria-label="نمایش یا مخفی‌سازی رمز"
                      className="absolute left-2 opacity-70 hover:opacity-100"
                    >
                      {showRoleTargetPw ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="rounded-xl px-3 py-2 font-bold"
                    style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
                  >
                    ثبت در دیتابیس
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRoleTarget(null);
                      setShowRoleTargetPw(false);
                    }}
                    className="rounded-xl border px-3 py-2 font-bold"
                    style={{ borderColor: "var(--g-border)" }}
                  >
                    انصراف
                  </button>
                </div>
                {targetRole === "admin" && (
                  <p className="sm:col-span-4 text-[11px] opacity-75">
                    رمز ادمین به‌صورت هش‌شده (scrypt) در دیتابیس ذخیره می‌شود و دیگر نیازی به اجرای اسکریپت یا رمز مستر سرور نیست.
                  </p>
                )}
              </form>
            )}

            {limitTarget && (
              <form
                onSubmit={(e) => void submitUserLimits(e)}
                className="mt-3 grid gap-2.5 rounded-2xl border p-3.5 text-xs sm:grid-cols-4"
                style={{ borderColor: "var(--g-border-strong)", backgroundColor: "var(--g-surface-soft)" }}
              >
                <div className="sm:col-span-4 font-extrabold">
                  تنظیم سقف مصرف توکن برای{" "}
                  <span dir="ltr" className="font-mono">{limitTarget.phone}</span>
                </div>
                <label className="grid gap-1 font-bold">
                  سقف روزانه
                  <input
                    type="number"
                    min={0}
                    required
                    value={editDailyLimit}
                    onChange={(e) => setEditDailyLimit(e.target.value)}
                    className="rounded-xl border px-3 py-2 outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  />
                </label>
                <label className="grid gap-1 font-bold">
                  سقف ماهانه
                  <input
                    type="number"
                    min={0}
                    required
                    value={editMonthlyLimit}
                    onChange={(e) => setEditMonthlyLimit(e.target.value)}
                    className="rounded-xl border px-3 py-2 outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  />
                </label>
                <div className="flex items-end gap-2">
                  <button
                    type="submit"
                    className="rounded-xl px-3 py-2 font-bold"
                    style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
                  >
                    ذخیره سقف
                  </button>
                  <button
                    type="button"
                    onClick={() => setLimitTarget(null)}
                    className="rounded-xl border px-3 py-2 font-bold"
                    style={{ borderColor: "var(--g-border)" }}
                  >
                    انصراف
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {/* Tab 3: DB Agents + User-Created Characters Gallery */}
        {tab === "agents" && (
          <section className="space-y-4">
            <AdminAddAgent token={adminToken} onCreated={(id) => {
              setStudioAgentId(id);
              setTab("studio");
            }} />
            <div
              className="glass-panel rounded-3xl border p-4"
              style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold">دستیارهای ذخیره‌شده در دیتابیس</h2>
                <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                  {(
                    [
                      { id: "all", label: `همه (${agents.length})` },
                      { id: "preset", label: `پیش‌فرض ادمین (${agents.filter((a) => a.isPreset !== false).length})` },
                      { id: "user", label: `ساخته کاربران (${agents.filter((a) => a.isPreset === false).length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAgentFilter(f.id)}
                      className="rounded-xl border px-3 py-1 transition"
                      style={{
                        backgroundColor: agentFilter === f.id ? "var(--g-cta-bg)" : "var(--g-surface-soft)",
                        color: agentFilter === f.id ? "var(--g-cta-text)" : "var(--g-text-secondary)",
                        borderColor: agentFilter === f.id ? "var(--g-cta-bg)" : "var(--g-border)",
                      }}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {agents
                  .filter((a) =>
                    agentFilter === "all"
                      ? true
                      : agentFilter === "preset"
                        ? a.isPreset !== false
                        : a.isPreset === false,
                  )
                  .map((a) => {
                    const thumbUrl = a.linkedCharacter?.thumbnailDataUrl;
                    const portraitRole: RoleConfig = {
                      id: a.id,
                      name: a.name,
                      profession: (a.profession || "general") as Profession,
                      tagline: a.tagline || "",
                      greeting: a.greeting || "",
                      systemPrompt: a.systemPrompt || "",
                      character: {
                        base: "gorilla",
                        outfit: (a.character?.outfit || "none") as OutfitId,
                        accessories: (a.character?.accessories || []) as RoleConfig["character"]["accessories"],
                        personality: {
                          friendliness: Number(a.character?.personality?.friendliness ?? 0.7),
                          humor: Number(a.character?.personality?.humor ?? 0.5),
                          formality: Number(a.character?.personality?.formality ?? 0.5),
                          energy: Number(a.character?.personality?.energy ?? 0.6),
                          creativity: Number(a.character?.personality?.creativity ?? 0.6),
                          empathy: Number(a.character?.personality?.empathy ?? 0.7),
                        },
                      },
                      animations: ["idle"],
                      createdAt: 0,
                      updatedAt: a.updatedAt || 0,
                    };
                    return (
                      <div
                        key={a.id}
                        className="flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5"
                        style={{ backgroundColor: "var(--g-surface-soft)", borderColor: "var(--g-border)" }}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border bg-slate-950/60"
                            style={{ borderColor: "var(--g-border)" }}
                          >
                            {thumbUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={thumbUrl}
                                alt={a.name}
                                className="h-full w-full object-contain"
                              />
                            ) : (
                              <GorillaPortrait role={portraitRole} className="h-full w-full" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <strong className="truncate text-sm">{a.name}</strong>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  a.isPreset === false
                                    ? "bg-sky-500/15 text-sky-900 dark:text-sky-200"
                                    : "bg-amber-500/20 text-amber-950 dark:text-amber-200"
                                }`}
                              >
                                {a.isPreset === false ? "ساخته کاربر" : "پیش‌فرض ادمین"}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] font-bold opacity-75">
                              {a.profession} · <span dir="ltr" className="font-mono">{a.id}</span>
                            </p>
                            {a.creator ? (
                              <p className="mt-0.5 text-[11px]" style={{ color: "var(--g-accent-ink)" }}>
                                سازنده: {a.creator.name || "کاربر"} (
                                <span dir="ltr" className="font-mono">{a.creator.phone}</span>)
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <p className="text-xs opacity-80">{a.tagline}</p>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-75">
                          <span>لباس: {a.character?.outfit || "none"}</span>
                          <span>کاراکتر: {a.linkedCharacterId ? "متصل" : "پایه"}</span>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setStudioAgentId(a.id);
                            setTab("studio");
                          }}
                          className="rounded-xl px-3 py-1.5 text-xs font-bold"
                          style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
                        >
                          ویرایش ظاهر در استودیو
                        </button>
                        <button
                          type="button"
                          disabled={deletingAgentId !== null}
                          onClick={async () => {
                            if (!window.confirm(`دستیار «${a.name}» غیرفعال شود؟`)) return;
                            setDeletingAgentId(a.id);
                            try {
                              await agentsApi.remove(a.id, adminToken);
                              setAgents((current) => current.filter((agent) => agent.id !== a.id));
                            } catch (error) {
                              setNotice(error instanceof Error ? error.message : "حذف دستیار انجام نشد.");
                            } finally {
                              setDeletingAgentId(null);
                            }
                          }}
                          className="rounded-xl border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 disabled:opacity-50"
                        >
                          {deletingAgentId === a.id ? "در حال حذف…" : "حذف دستیار"}
                        </button>
                      </div>
                    );
                  })}
                {agents.length === 0 && (
                  <p className="text-xs opacity-70">
                    برای مدیریت دستیارهای دیتابیس، فایل seed.sql را در MariaDB اجرا کنید.
                  </p>
                )}
              </div>
            </div>

            <div
              className="glass-panel rounded-3xl border p-4"
              style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
            >
              <h3 className="mb-3 text-sm font-extrabold">
                تصاویر و کاراکترهای ساخته‌شده در دیتابیس ({userCharacters.length})
              </h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {userCharacters.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col gap-2 rounded-2xl border p-3 text-xs"
                    style={{ backgroundColor: "var(--g-surface-soft)", borderColor: "var(--g-border)" }}
                  >
                    <div
                      className="aspect-square w-full overflow-hidden rounded-xl border bg-slate-950/65"
                      style={{ borderColor: "var(--g-border)" }}
                    >
                      {c.thumbnailDataUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={c.thumbnailDataUrl}
                          alt={c.name}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-4xl">🦍</div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1.5">
                      <strong className="truncate">{c.name}</strong>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          c.category === "user"
                            ? "bg-sky-500/15 text-sky-900 dark:text-sky-200"
                            : "bg-amber-500/20 text-amber-950 dark:text-amber-200"
                        }`}
                      >
                        {c.category === "user" ? "کاربر" : "ادمین"}
                      </span>
                    </div>
                    <p className="opacity-75">
                      نسخه v{c.version} · {c.outfitName || "لباس پایه"}
                    </p>
                    {(c.ownerName || c.ownerPhone) && (
                      <p style={{ color: "var(--g-accent-ink)" }}>
                        سازنده: {c.ownerName || "—"} (
                        <span dir="ltr" className="font-mono">{c.ownerPhone || "—"}</span>)
                      </p>
                    )}
                    {c.linkedAgentName && (
                      <p className="opacity-80">متصل به: {c.linkedAgentName}</p>
                    )}
                    {c.linkedAgentId && (
                      <button
                        type="button"
                        onClick={() => {
                          setStudioAgentId(c.linkedAgentId || "");
                          setTab("studio");
                        }}
                        className="mt-auto rounded-xl border px-2.5 py-1.5 text-[11px] font-bold"
                        style={{ borderColor: "var(--g-border-strong)" }}
                      >
                        باز کردن در استودیو
                      </button>
                    )}
                  </div>
                ))}
                {userCharacters.length === 0 && (
                  <p className="col-span-full text-xs opacity-70">
                    هنوز کاراکتر سفارشی توسط کاربران یا ادمین در دیتابیس ثبت نشده است.
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Tab 4: Embedded Character Studio Component */}
        {tab === "studio" && (
          <section>
            <GurilaiStudioEmbed
              key={studioAgentId || "default"}
              apiBaseUrl="/api"
              adminToken={adminToken}
              initialRoleId={studioAgentId || undefined}
              embedded={true}
              onSaved={() => void refreshActiveTab()}
              onLinked={() => void refreshActiveTab()}
            />
          </section>
        )}

        {/* Tab 5: Conversations */}
        {tab === "chats" && (
          <section
            className="glass-panel rounded-3xl border p-4"
            style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
          >
            <h2 className="mb-3 text-sm font-extrabold">تمام گفتگوهای ذخیره‌شده در MariaDB</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-right text-xs">
                <thead>
                  <tr className="border-b opacity-75" style={{ borderColor: "var(--g-border)" }}>
                    <th className="py-2">کاربر</th>
                    <th className="py-2">دستیار</th>
                    <th className="py-2">عنوان</th>
                    <th className="py-2">پیام‌ها</th>
                    <th className="py-2">توکن</th>
                    <th className="py-2">هزینه ($)</th>
                    <th className="py-2">مشاهده</th>
                  </tr>
                </thead>
                <tbody>
                  {conversations.map((c) => (
                    <tr key={c.id} className="border-b" style={{ borderColor: "var(--g-border)" }}>
                      <td className="py-2.5">
                        {c.user_name} <span dir="ltr" className="opacity-70">({c.phone})</span>
                      </td>
                      <td className="py-2.5">{c.agent_name}</td>
                      <td className="py-2.5">{c.title}</td>
                      <td className="py-2.5">{c.message_count}</td>
                      <td className="py-2.5">{Number(c.total_tokens ?? 0).toLocaleString("en-US")}</td>
                      <td className="py-2.5">${Number(c.total_cost_usd ?? 0).toFixed(5)}</td>
                      <td className="py-2.5">
                        <button
                          type="button"
                          onClick={() => void openConversationMessages(c)}
                          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold"
                          style={{ borderColor: "var(--g-border-strong)", color: "var(--g-accent-ink)" }}
                        >
                          <Eye size={12} /> پیام‌ها
                        </button>
                      </td>
                    </tr>
                  ))}
                  {conversations.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center opacity-70">
                        هنوز گفتگویی ثبت نشده است.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {activeConvModal && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
                onClick={() => setActiveConvModal(null)}
              >
                <div
                  className="glass-panel flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border shadow-2xl"
                  style={{
                    backgroundColor: "var(--g-surface-strong)",
                    borderColor: "var(--g-border-strong)",
                    color: "var(--g-text)",
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    className="flex items-center justify-between border-b px-5 py-3.5"
                    style={{ borderColor: "var(--g-border)" }}
                  >
                    <div>
                      <h3 className="text-sm font-extrabold">
                        پیام‌های گفتگو — {activeConvModal.conv.user_name} با {activeConvModal.conv.agent_name}
                      </h3>
                      <p dir="ltr" className="text-[11px] opacity-75">
                        {activeConvModal.conv.phone} · {activeConvModal.conv.id}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveConvModal(null)}
                      className="rounded-xl border p-1.5"
                      style={{ borderColor: "var(--g-border)" }}
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="chat-scroll flex-1 space-y-2.5 overflow-y-auto p-4 text-xs">
                    {activeConvModal.loading ? (
                      <p className="py-8 text-center opacity-70">در حال بارگذاری پیام‌ها…</p>
                    ) : activeConvModal.messages.length === 0 ? (
                      <p className="py-8 text-center opacity-70">پیامی در این گفتگو ثبت نشده است.</p>
                    ) : (
                      activeConvModal.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-2xl border p-3 leading-6 ${
                            m.role === "user" ? "mr-auto max-w-[85%]" : "ml-auto max-w-[85%]"
                          }`}
                          style={{
                            borderColor: "var(--g-border)",
                            backgroundColor:
                              m.role === "user" ? "var(--g-accent-soft)" : "var(--g-surface-soft)",
                          }}
                        >
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[10px] opacity-75">
                            <span className="font-extrabold">
                              {m.role === "user" ? "کاربر" : "دستیار"}
                              {m.emotion ? ` · ${m.emotion}` : ""}
                            </span>
                            <span dir="ltr" className="font-mono">
                              {m.model || ""} {m.total_tokens ? `· ${m.total_tokens} tok` : ""}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap break-words">{m.content}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Tab 6: AI Gateway, Provider Routing, Daily Limits, UI Switcher & Settings */}
        {tab === "security" && (
          <section className="grid gap-4 lg:grid-cols-2">
            <div
              className="glass-panel space-y-4 rounded-3xl border p-4 lg:col-span-2"
              style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-extrabold">
                  <Shield size={16} /> انتخاب پروایدر هوش مصنوعی و سقف مصرف کاربران
                </h2>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-800 dark:text-rose-200">
                  <input
                    type="checkbox"
                    checked={settings.ai_kill_switch === "true"}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        ai_kill_switch: e.target.checked ? "true" : "false",
                      }))
                    }
                  />
                  توقف اضطراری AI (Kill Switch)
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-bold opacity-80">پروایدرهای فعال:</span>
                {(["openai", "gemini"] as const).map((prov) => (
                  <label
                    key={prov}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold"
                    style={{ borderColor: "var(--g-border)", backgroundColor: "var(--g-surface-soft)" }}
                  >
                    <input
                      type="checkbox"
                      checked={getAllowedProviders().includes(prov)}
                      onChange={() => toggleAllowedProvider(prov)}
                    />
                    {prov === "openai" ? "OpenAI" : "Google Gemini"}
                  </label>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                <label className="grid gap-1 font-bold">
                  پروایدر چت و پرسش‌گرفتن
                  <select
                    value={settings.default_ai_provider === "gemini" ? "gemini" : "openai"}
                    onChange={(e) => updateProviderField("chat", e.target.value === "gemini" ? "gemini" : "openai")}
                    className="rounded-xl border px-3 py-2 outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  >
                    {getAllowedProviders().map((p) => (
                      <option key={p} value={p}>{p === "openai" ? "OpenAI" : "Google Gemini"}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 font-bold">
                  مدل چت
                  <select
                    dir="ltr"
                    value={settings.default_ai_model || "gpt-4o-mini"}
                    onChange={(e) => setSettings((prev) => ({ ...prev, default_ai_model: e.target.value }))}
                    className="rounded-xl border px-3 py-2 font-mono outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  >
                    {PROVIDER_MODELS[settings.default_ai_provider === "gemini" ? "gemini" : "openai"].map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 font-bold">
                  پروایدر ساخت گوریل / کاراکتر
                  <select
                    value={settings.character_ai_provider === "gemini" ? "gemini" : "openai"}
                    onChange={(e) => updateProviderField("character", e.target.value === "gemini" ? "gemini" : "openai")}
                    className="rounded-xl border px-3 py-2 outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  >
                    {getAllowedProviders().map((p) => (
                      <option key={p} value={p}>{p === "openai" ? "OpenAI" : "Google Gemini"}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 font-bold">
                  مدل ساخت گوریل
                  <select
                    dir="ltr"
                    value={settings.character_ai_model || "gpt-4o-mini"}
                    onChange={(e) => setSettings((prev) => ({ ...prev, character_ai_model: e.target.value }))}
                    className="rounded-xl border px-3 py-2 font-mono outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  >
                    {PROVIDER_MODELS[settings.character_ai_provider === "gemini" ? "gemini" : "openai"].map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1 font-bold">
                  سقف روزانه پیش‌فرض (توکن)
                  <input
                    type="number"
                    min={0}
                    value={settings.default_user_daily_limit ?? "10000"}
                    onChange={(e) => setSettings((prev) => ({ ...prev, default_user_daily_limit: e.target.value }))}
                    className="rounded-xl border px-3 py-2 outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  />
                </label>
                <label className="grid gap-1 font-bold">
                  سقف ماهانه پیش‌فرض (توکن)
                  <input
                    type="number"
                    min={0}
                    value={settings.default_user_monthly_limit ?? "100000"}
                    onChange={(e) => setSettings((prev) => ({ ...prev, default_user_monthly_limit: e.target.value }))}
                    className="rounded-xl border px-3 py-2 outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  />
                </label>
                <label className="grid gap-1 font-bold">
                  سهمیه کل اولیه (توکن)
                  <input
                    type="number"
                    min={0}
                    value={settings.default_user_total_quota ?? "50000"}
                    onChange={(e) => setSettings((prev) => ({ ...prev, default_user_total_quota: e.target.value }))}
                    className="rounded-xl border px-3 py-2 outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  />
                </label>
                <label className="grid gap-1 font-bold">
                  حداکثر پیام در دقیقه
                  <input
                    type="number"
                    min={1}
                    value={settings.rate_limit_chat_per_minute ?? "12"}
                    onChange={(e) => setSettings((prev) => ({ ...prev, rate_limit_chat_per_minute: e.target.value }))}
                    className="rounded-xl border px-3 py-2 outline-none"
                    style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => void saveSettings()}
                className="rounded-xl px-4 py-2 text-xs font-bold"
                style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
              >
                ذخیره تنظیمات پروایدر و سقف مصرف در MariaDB
              </button>
            </div>

            <div
              className="glass-panel space-y-3 rounded-3xl border p-4 lg:col-span-2"
              style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-extrabold">
                  <Layout size={16} /> مدیریت و فعال‌سازی تم دوم (UI Switcher)
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void scanRootThemes()}
                    disabled={scanningThemes}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold disabled:opacity-60"
                    style={{
                      backgroundColor: "var(--g-surface-soft)",
                      borderColor: "var(--g-border-strong)",
                    }}
                  >
                    <FolderSearch size={14} className={scanningThemes ? "animate-pulse" : ""} />
                    {scanningThemes ? "در حال اسکن…" : "اسکن روت پروژه"}
                  </button>
                  <span dir="ltr" className="rounded-lg border px-2 py-0.5 font-mono text-[11px] opacity-80" style={{ borderColor: "var(--g-border)" }}>
                    GET /api/v1/ui/config
                  </span>
                </div>
              </div>
              <p className="text-xs opacity-80">
                پوشه تم دوم را مستقیماً در روت پروژه همراه با فایل <code dir="ltr" className="font-mono">gurilai-theme.json</code> یا داخل پوشه <code dir="ltr" className="font-mono">themes/</code> قرار بدهید. اینجا اسکن می‌شود، در MariaDB ثبت و به‌صورت زنده روی سایت فعال می‌شود (مسیر پنل ادمین همیشه باز می‌ماند).
              </p>

              {/* Root-folder discovered themes */}
              <div
                className="space-y-2.5 rounded-2xl border p-3.5"
                style={{ borderColor: "var(--g-border-strong)", backgroundColor: "var(--g-surface-soft)" }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold">تم‌های کشف‌شده در روت پروژه ({scannedThemes.length})</span>
                  {projectRootPath && (
                    <span dir="ltr" className="font-mono text-[11px] opacity-70">
                      {projectRootPath}
                    </span>
                  )}
                </div>

                {themeScanError && (
                  <p className="text-xs font-bold text-rose-700 dark:text-rose-300">{themeScanError}</p>
                )}

                {scannedThemes.length > 0 ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {scannedThemes.map((theme) => {
                      const busy = themeBusyId === theme.id;
                      const ready = theme.mode === "external" || theme.hasIndexHtml;
                      return (
                        <div
                          key={`${theme.relativePath}-${theme.id}`}
                          className="flex flex-col justify-between gap-2 rounded-2xl border p-3 text-xs"
                          style={{
                            borderColor: theme.isActive ? "var(--g-border-strong)" : "var(--g-border)",
                            backgroundColor: "var(--g-surface-strong)",
                          }}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <strong className="text-xs">{theme.name}</strong>
                              <div className="flex flex-wrap items-center gap-1">
                                {theme.isActive && (
                                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-900 dark:text-emerald-200">
                                    فعال
                                  </span>
                                )}
                                {theme.isRegistered && (
                                  <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-900 dark:text-sky-200">
                                    در دیتابیس ثبت شده
                                  </span>
                                )}
                                {!ready && (
                                  <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:text-rose-200">
                                    فایل ورودی یافت نشد
                                  </span>
                                )}
                              </div>
                            </div>
                            <p dir="ltr" className="font-mono text-[11px] opacity-75">
                              {theme.relativePath} · {theme.id} · v{theme.version}
                            </p>
                            <p className="text-[11px] opacity-75">
                              {theme.mode === "static"
                                ? `حالت فایل استاتیک · ورودی: ${theme.entry} (${theme.hasIndexHtml ? "موجود" : "مفقود"})`
                                : `حالت URL خارجی: ${theme.url}`}
                            </p>
                            {theme.description && <p className="opacity-80">{theme.description}</p>}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={busy || !ready}
                              onClick={() => void registerDiscoveredTheme(theme, false)}
                              className="rounded-xl border px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50"
                              style={{ borderColor: "var(--g-border-strong)" }}
                            >
                              {theme.isRegistered ? "بروزرسانی در دیتابیس" : "ثبت در دیتابیس"}
                            </button>
                            <button
                              type="button"
                              disabled={busy || !ready || theme.isActive}
                              onClick={() => void registerDiscoveredTheme(theme, true)}
                              className="rounded-xl px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
                              style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
                            >
                              {theme.isActive ? "هم‌اکنون فعال" : "ثبت و فعال‌سازی"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] opacity-75">
                    فعلاً پوشه تم جدیدی در روت پروژه یا پوشه <code dir="ltr" className="font-mono">themes/</code> پیدا نشد. پس از قرار دادن پوشه تم (همراه با <code dir="ltr" className="font-mono">index.html</code> و <code dir="ltr" className="font-mono">gurilai-theme.json</code>)، روی «اسکن روت پروژه» بزنید.
                  </p>
                )}
              </div>

              <div className="text-xs font-extrabold">رابط‌های کاربری ثبت‌شده در MariaDB ({uiRegistry.length})</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {uiRegistry.map((ui) => {
                  const isActive = ui.id === activeUiId;
                  const busy = themeBusyId === ui.id;
                  const safeHref = isSafePreviewHref(ui.url);
                  return (
                    <div
                      key={ui.id}
                      className="flex flex-col justify-between gap-2 rounded-2xl border p-3 text-xs"
                      style={{
                        borderColor: isActive ? "var(--g-border-strong)" : "var(--g-border)",
                        backgroundColor: isActive ? "var(--g-accent-soft)" : "var(--g-surface-soft)",
                      }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold">{ui.name}</span>
                          <div className="flex items-center gap-1">
                            {ui.mode && (
                              <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] font-bold opacity-85">
                                {ui.mode === "static" ? "روت پروژه" : ui.mode === "external" ? "خارجی" : "اصلی"}
                              </span>
                            )}
                            {isActive && (
                              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-900 dark:text-emerald-200">
                                فعال
                              </span>
                            )}
                          </div>
                        </div>
                        <p dir="ltr" className="mt-1 font-mono text-[11px] opacity-75">
                          {ui.id} · {ui.url}
                        </p>
                        {ui.relativePath && (
                          <p dir="ltr" className="font-mono text-[10px] opacity-65">
                            پوشه: {ui.relativePath}
                          </p>
                        )}
                        {ui.description && <p className="mt-1 opacity-80">{ui.description}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isActive || busy}
                          onClick={() => void selectActiveUi(ui.id)}
                          className="rounded-xl px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
                          style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
                        >
                          {isActive ? "UI فعلی" : busy ? "در حال فعال‌سازی…" : "فعال‌سازی این تم"}
                        </button>
                        {safeHref && ui.url !== "/" && (
                          <a
                            href={ui.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold"
                            style={{ borderColor: "var(--g-border-strong)" }}
                          >
                            <ExternalLink size={12} /> بازکردن تم
                          </a>
                        )}
                        {uiRegistry.length > 1 && (
                          <button
                            type="button"
                            onClick={() => void removeRegisteredUi(ui.id)}
                            aria-label={`حذف ${ui.name}`}
                            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold text-rose-700"
                            style={{ borderColor: "var(--g-border)" }}
                          >
                            <Trash2 size={12} /> حذف
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={(e) => void addRegisteredUi(e)} className="grid gap-2 border-t pt-3 sm:grid-cols-4" style={{ borderColor: "var(--g-border)" }}>
                <input
                  dir="ltr"
                  value={newUiId}
                  onChange={(e) => setNewUiId(e.target.value)}
                  placeholder="id (مثلاً v2-minimal)"
                  required
                  className="rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                />
                <input
                  value={newUiName}
                  onChange={(e) => setNewUiName(e.target.value)}
                  placeholder="نام نمایشی UI جدید"
                  required
                  className="rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                />
                <input
                  dir="ltr"
                  value={newUiUrl}
                  onChange={(e) => setNewUiUrl(e.target.value)}
                  placeholder="/ یا https://..."
                  required
                  className="rounded-xl border px-3 py-2 text-xs outline-none"
                  style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
                  style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
                >
                  <Plus size={14} /> افزودن UI
                </button>
                <input
                  value={newUiDesc}
                  onChange={(e) => setNewUiDesc(e.target.value)}
                  placeholder="توضیح کوتاه (اختیاری)"
                  className="rounded-xl border px-3 py-2 text-xs outline-none sm:col-span-4"
                  style={{ backgroundColor: "var(--g-input-bg)", borderColor: "var(--g-border)" }}
                />
              </form>
            </div>

            <div
              className="glass-panel space-y-3 rounded-3xl border p-4"
              style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
            >
              <h2 className="flex items-center gap-2 text-sm font-extrabold">
                <Settings size={16} /> تنظیمات دینامیک سیستم
              </h2>
              <div className="grid gap-2.5">
                {Object.entries(settings)
                  .filter(([key]) => !DEDICATED_SETTING_KEYS.has(key))
                  .map(([key, value]) => (
                  <label key={key} className="grid gap-1 text-xs font-bold">
                    <span dir="ltr" className="text-right font-mono opacity-80">
                      {key}
                    </span>
                    <input
                      dir="ltr"
                      value={value}
                      onChange={(e) => setSettings((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="rounded-xl border px-3 py-1.5 text-xs outline-none"
                      style={{
                        backgroundColor: "var(--g-input-bg)",
                        borderColor: "var(--g-border)",
                      }}
                    />
                  </label>
                ))}
              </div>
              {Object.keys(settings).length > 0 && (
                <button
                  type="button"
                  onClick={() => void saveSettings()}
                  className="rounded-xl px-4 py-2 text-xs font-bold"
                  style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
                >
                  ذخیره تنظیمات در MariaDB
                </button>
              )}
            </div>

            <div className="space-y-4">
              <div
                className="glass-panel rounded-3xl border p-4"
                style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
              >
                <h2 className="mb-2 text-sm font-extrabold">لاگ‌های اخیر AI Gateway</h2>
                <div className="max-h-60 overflow-y-auto text-xs">
                  {gatewayLogs.map((l) => (
                    <div
                      key={l.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-b py-2"
                      style={{ borderColor: "var(--g-border)" }}
                    >
                      <span dir="ltr" className="font-mono font-bold">
                        {l.provider}/{l.model}
                      </span>
                      <span>
                        {l.status} · {l.total_tokens} tok · {l.latency_ms}ms
                      </span>
                    </div>
                  ))}
                  {gatewayLogs.length === 0 && <p className="opacity-70">لاگی ثبت نشده است.</p>}
                </div>
              </div>

              <div
                className="glass-panel rounded-3xl border p-4"
                style={{ backgroundColor: "var(--g-surface-strong)", borderColor: "var(--g-border)" }}
              >
                <h2 className="mb-2 text-sm font-extrabold">محدودیت‌های نرخ فعال (DB Rate Limits)</h2>
                <div className="max-h-48 overflow-y-auto text-xs">
                  {rateLimits.map((rl) => (
                    <div
                      key={`${rl.bucket_key}-${rl.expires_at}`}
                      className="flex items-center justify-between border-b py-1.5"
                      style={{ borderColor: "var(--g-border)" }}
                    >
                      <span dir="ltr" className="font-mono">
                        {rl.bucket_key}
                      </span>
                      <span className="font-bold">{rl.hit_count} hits</span>
                    </div>
                  ))}
                  {rateLimits.length === 0 && <p className="opacity-70">سطل فعالی وجود ندارد.</p>}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
