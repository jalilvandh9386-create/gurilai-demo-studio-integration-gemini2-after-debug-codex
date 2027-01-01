"use client";

import { HttpAIProvider } from "@gurilai/character-ai";
import { useGurilaiCharacter } from "@gurilai/character-react";
import type {
  ModelPricingConfig,
  StudioTabId,
  TaskCostSummary,
  TokenPricingSettings,
} from "@gurilai/shared-types";
import {
  BookmarkPlus,
  Coins,
  Film,
  FolderOpen,
  Glasses,
  Image as ImageIcon,
  Layers,
  Link2,
  Package,
  RotateCcw,
  Search,
  Shirt,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CharacterViewport } from "@/components/studio/CharacterViewport";
import { TokenPricingModal } from "@/components/studio/TokenPricingModal";
import { AccessoriesWorkspace } from "@/components/studio/tabs/AccessoriesWorkspace";
import { AllWorkspace } from "@/components/studio/tabs/AllWorkspace";
import { AnimationMotionWorkspace } from "@/components/studio/tabs/AnimationMotionWorkspace";
import { BackgroundWorkspace } from "@/components/studio/tabs/BackgroundWorkspace";
import { CharacterPreviewWorkspace } from "@/components/studio/tabs/CharacterPreviewWorkspace";
import { ClothingWorkspace } from "@/components/studio/tabs/ClothingWorkspace";
import { ManifestInspectorWorkspace } from "@/components/studio/tabs/ManifestInspectorWorkspace";
import { ObjectsWorkspace } from "@/components/studio/tabs/ObjectsWorkspace";
import { useStudioState } from "@/components/studio/useStudioState";
import {
  calculateAssetCostUsd,
  formatCostUsd,
  resolveModelDefaultRates,
} from "@/components/studio/usageMetrics";
import {
  agentsApi,
  charactersApi,
  isLocalAdminToken,
  isPreviewOtpToken,
  type BackendAgentRecord,
} from "@/lib/api/backendClient";
import { buildStudioSnapshotFromRole } from "@/lib/gorilai/characters/engineAdapter";
import type {
  CharacterCategory,
  UnifiedCharacterRecord,
  UnifiedCharacterSummary,
} from "@/lib/gorilai/characters/types";
import { useRoles } from "@/lib/gorilai/roles/store";
import type { OutfitId, Personality, Profession, RoleConfig } from "@/lib/gorilai/types";
import { StudioCharacterLibraryModal } from "@/components/gorilai/StudioCharacterLibraryModal";

interface TabConfig {
  id: StudioTabId;
  label: string;
  icon: typeof Shirt;
  badge?: number;
}

export interface GurilaiStudioEmbedProps {
  /** Base API URL for AI/characters routes. Defaults to local Next.js `/api`. */
  apiBaseUrl?: string;
  /** Optional admin Bearer token forwarded to protected character endpoints. */
  adminToken?: string;
  /** Preselect a specific agent/role ID on mount. */
  initialRoleId?: string;
  /** Compact mode when mounted inside another panel (e.g. Admin Dashboard tab). */
  embedded?: boolean;
  /** Callback fired after saving a character snapshot. */
  onSaved?: (summary: UnifiedCharacterSummary) => void;
  /** Callback fired after linking a character to an agent. */
  onLinked?: (roleId: string, characterId: string) => void;
  /** Optional close button handler for modal/drawer hosting. */
  onClose?: () => void;
}

function backendAgentToRoleConfig(agent: BackendAgentRecord): RoleConfig {
  const p = agent.character?.personality || {};
  return {
    id: agent.id,
    name: agent.name,
    profession: (agent.profession || "general") as Profession,
    tagline: agent.tagline || "",
    greeting: agent.greeting,
    systemPrompt: agent.systemPrompt,
    character: {
      base: "gorilla",
      outfit: (agent.character?.outfit || "none") as OutfitId,
      accessories: (agent.character?.accessories || []) as RoleConfig["character"]["accessories"],
      personality: {
        friendliness: typeof p.friendliness === "number" ? p.friendliness : 0.7,
        humor: typeof p.humor === "number" ? p.humor : 0.5,
        formality: typeof p.formality === "number" ? p.formality : 0.5,
        energy: typeof p.energy === "number" ? p.energy : 0.6,
        creativity: typeof p.creativity === "number" ? p.creativity : 0.6,
        empathy: typeof p.empathy === "number" ? p.empathy : 0.7,
      } satisfies Personality,
    },
    animations: (agent.animations || ["idle"]) as RoleConfig["animations"],
    linkedCharacterId: agent.linkedCharacterId ?? undefined,
    isPreset: agent.isPreset,
    createdAt: agent.createdAt || Date.now(),
    updatedAt: agent.updatedAt || Date.now(),
  };
}

/**
 * Reusable, prop-driven Character Studio component.
 * Can be mounted standalone (/admin/character-studio), inside the comprehensive
 * Admin Dashboard tab (/admin/dashboard), or embedded inside any host React UI.
 */
export function GurilaiStudioEmbed({
  apiBaseUrl = "/api",
  adminToken = "",
  initialRoleId,
  embedded = false,
  onSaved,
  onLinked,
  onClose,
}: GurilaiStudioEmbedProps) {
  const normalizedBase = apiBaseUrl.replace(/\/$/, "");
  const isBackendAuth = Boolean(
    adminToken && !isLocalAdminToken(adminToken) && !isPreviewOtpToken(adminToken),
  );
  const { roles, linkCharacterToRole, refreshFromBackend } = useRoles();
  const [selectedRoleId, setSelectedRoleId] = useState<string>(
    () => initialRoleId || roles[0]?.id || "",
  );
  const [loadedRoleDetails, setLoadedRoleDetails] = useState<RoleConfig | null>(null);
  const [activeCharacterId, setActiveCharacterId] = useState<string | undefined>(undefined);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [providerName, setProviderName] = useState("none");
  const [configuredModels, setConfiguredModels] = useState({
    textModel: "gemini-3.5-flash-lite",
    imageModel: "live-pixel-rig-synthesizer",
  });
  const [usageHistory, setUsageHistory] = useState<TaskCostSummary[]>([]);
  const [pricingConfig, setPricingConfig] = useState<ModelPricingConfig | undefined>(undefined);
  const [isPricingModalOpen, setIsPricingModalOpen] = useState(false);
  const [libraryState, setLibraryState] = useState<{ open: boolean; mode: "save" | "library" }>({
    open: false,
    mode: "save",
  });
  const [savedCount, setSavedCount] = useState(0);
  const [linkBanner, setLinkBanner] = useState<string | null>(null);
  const initialLoadedKeyRef = useRef<string>("");

  const character = useGurilaiCharacter({
    characterId: embedded ? "gurilai-studio-embed" : "gurilai-admin-studio",
    role: "default",
    appearance: { expression: "happy" },
    showScene: true,
    syncTelemetry: true,
  });

  const aiProvider = useMemo(
    () => new HttpAIProvider(`${normalizedBase}/ai`, adminToken),
    [normalizedBase, adminToken],
  );

  const {
    activeTab,
    setActiveTab,
    assets,
    motionHistory,
    addMotionRecord,
    replaceMotionHistory,
    replaceAllAssets,
    tokenPricing,
    setTokenPricing,
    selectedModel,
    setSelectedModel,
    initDefaultModelIfUnset,
    selectedAssetId,
    setSelectedAssetId,
    isProcessing,
    errorMessage,
    statusMessage,
    addOrUpdateAsset,
    removeAsset,
    approveAsset,
    approveAssetsBatch,
    rejectAsset,
    regenerateIndividualAsset,
  } = useStudioState(character, aiProvider);

  const activeTextModel = selectedModel || configuredModels.textModel;
  const modelDefaultRates = useMemo(
    () => resolveModelDefaultRates(activeTextModel, pricingConfig),
    [activeTextModel, pricingConfig],
  );

  const refreshUsageHistory = useCallback(async () => {
    try {
      const r = await fetch(`${normalizedBase}/usage`);
      if (!r.ok) return;
      const data = await r.json();
      if (Array.isArray(data.tasks)) setUsageHistory(data.tasks);
    } catch {
      // Non-fatal in preview
    }
  }, [normalizedBase]);

  useEffect(() => {
    void fetch(`${normalizedBase}/health`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setAiConfigured(Boolean(data.aiConfigured));
        if (data.provider) setProviderName(String(data.provider));
        if (data.textModel && data.imageModel) {
          setConfiguredModels({ textModel: data.textModel, imageModel: data.imageModel });
          initDefaultModelIfUnset(String(data.textModel));
        }
        if (data.pricingConfig) {
          setPricingConfig(data.pricingConfig as ModelPricingConfig);
        }
      })
      .catch(() => {});

    const timer = window.setTimeout(() => {
      void refreshUsageHistory();
    }, 0);
    if (isBackendAuth) {
      void refreshFromBackend(adminToken);
      void charactersApi
        .list(adminToken)
        .then((d) => {
          if (d && Array.isArray(d.characters)) setSavedCount(d.characters.length);
        })
        .catch(() => {});
    } else {
      void fetch(`${normalizedBase}/characters`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.characters)) setSavedCount(d.characters.length);
        })
        .catch(() => {});
    }
    return () => window.clearTimeout(timer);
  }, [initDefaultModelIfUnset, normalizedBase, refreshUsageHistory, isBackendAuth, adminToken, refreshFromBackend]);

  const loadRoleCharacterIntoStudio = useCallback(
    async (roleId: string) => {
      setSelectedRoleId(roleId);
      setLinkBanner(null);

      let role: RoleConfig | undefined;
      if (isBackendAuth) {
        try {
          const agentRes = await agentsApi.get(roleId, adminToken);
          if (agentRes?.ok && agentRes.agent) {
            role = backendAgentToRoleConfig(agentRes.agent);
          }
        } catch {
          // Fall back to in-memory roles list
        }
      }
      if (!role) {
        role = roles.find((r) => r.id === roleId);
      }
      if (!role) return;
      setLoadedRoleDetails(role);

      if (role.linkedCharacterId) {
        if (isBackendAuth) {
          try {
            const backendRes = await charactersApi.get(role.linkedCharacterId, adminToken);
            if (backendRes?.ok && backendRes.character) {
              const rec = backendRes.character as unknown as UnifiedCharacterRecord & {
                snapshot?: UnifiedCharacterRecord["character"];
              };
              const snap = rec.character ?? rec.snapshot;
              if (snap) {
                setActiveCharacterId(rec.id);
                replaceAllAssets(rec.assets ?? []);
                replaceMotionHistory((rec.motionHistory as never) ?? []);
                character.restoreCharacterSnapshot(snap);
                setLinkBanner(
                  `دستیار «${role.name}» (${role.profession}) به همراه کاراکتر متصل v${rec.version ?? 1} از دیتابیس بارگذاری شد.`,
                );
                return;
              }
            }
          } catch {
            // Fall through to Next.js store or baseline
          }
        }

        try {
          const res = await fetch(
            `${normalizedBase}/characters/${encodeURIComponent(role.linkedCharacterId)}`,
            {
              cache: "no-store",
              headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : undefined,
            },
          );
          if (res.ok) {
            const data = await res.json();
            if (data.character) {
              const rec = data.character as UnifiedCharacterRecord;
              setActiveCharacterId(rec.id);
              replaceAllAssets(rec.assets ?? []);
              replaceMotionHistory((rec.motionHistory as never) ?? []);
              character.restoreCharacterSnapshot(rec.character);
              setLinkBanner(`Loaded saved v${rec.version} character linked to "${role.name}".`);
              return;
            }
          }
        } catch {
          // Fall through to role baseline
        }
      }

      setActiveCharacterId(undefined);
      replaceAllAssets([]);
      replaceMotionHistory([]);
      character.restoreCharacterSnapshot(buildStudioSnapshotFromRole(role));
      setLinkBanner(
        isBackendAuth
          ? `دستیار «${role.name}» (${role.profession}) با مشخصات دیتابیس بارگذاری شد. پس از ویرایش روی ذخیره کلیک کنید.`
          : `Loaded baseline rig for "${role.name}". Customize and click Save & Link.`,
      );
    },
    [roles, normalizedBase, adminToken, isBackendAuth, character, replaceAllAssets, replaceMotionHistory],
  );

  useEffect(() => {
    const targetId = initialRoleId || roles[0]?.id;
    if (!targetId) return;
    const key = `${targetId}:${isBackendAuth ? "db" : "local"}`;
    if (initialLoadedKeyRef.current === key) return;
    const timer = window.setTimeout(() => {
      initialLoadedKeyRef.current = key;
      void loadRoleCharacterIntoStudio(targetId);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialRoleId, roles, isBackendAuth, loadRoleCharacterIntoStudio]);

  const handleUpdatePricing = useCallback(
    (next: TokenPricingSettings) => {
      setTokenPricing(next);
      void fetch(`${normalizedBase}/usage/pricing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      }).catch(() => {});
    },
    [normalizedBase, setTokenPricing],
  );

  const handleBuildSavePayload = useCallback(
    (name: string, linkedRoleId?: string, category?: CharacterCategory) => {
      const snap = character.core.getState();
      const rawThumb = character.captureSnapshotDataUrl();
      const thumbnailDataUrl =
        rawThumb && rawThumb.length <= 440_000 ? rawThumb : undefined;
      return {
        name,
        category: category ?? "admin",
        linkedRoleId,
        thumbnailDataUrl,
        character: {
          characterId: snap.identity.id,
          role: snap.role,
          outfit: snap.outfit,
          accessories: snap.accessories,
          objects: snap.objects,
          scene: snap.scene,
          expression: snap.expression,
          facialParams: snap.facialParams,
          activeMotionPlan: snap.activeMotionPlan,
          activeActionLabel: snap.activeActionLabel,
          isPlaying: snap.isPlaying,
          isPaused: snap.isPaused,
        },
        assets,
        motionHistory,
      };
    },
    [character, assets, motionHistory],
  );

  const handleQuickSaveAndLink = async () => {
    const role =
      (loadedRoleDetails?.id === selectedRoleId ? loadedRoleDetails : undefined) ??
      roles.find((r) => r.id === selectedRoleId);
    if (!role) return;
    setLinkBanner(null);
    const payload = handleBuildSavePayload(`${role.name} Gorilla`, role.id, "admin");
    try {
      if (isBackendAuth) {
        const backendRes = await charactersApi.save(
          {
            ...(activeCharacterId && activeCharacterId !== "base-gorilla"
              ? { id: activeCharacterId }
              : {}),
            name: payload.name,
            category: "admin",
            linkedAgentId: role.id,
            isPublic: true,
            snapshot: payload.character as unknown as Record<string, unknown>,
            assets: payload.assets,
            motionHistory: payload.motionHistory,
            thumbnailDataUrl: payload.thumbnailDataUrl ?? null,
          },
          adminToken,
        );
        await agentsApi.upsert(
          {
            id: role.id,
            name: role.name,
            profession: role.profession,
            tagline: role.tagline,
            greeting: role.greeting,
            systemPrompt: role.systemPrompt,
            outfit: role.character.outfit,
            accessories: role.character.accessories,
            personality: role.character.personality,
            allowedAnimations: role.animations,
            linkedCharacterId: backendRes.id,
            isPreset: role.isPreset !== false,
            isActive: true,
          },
          adminToken,
        );
        const rec = (backendRes.character ?? {}) as Partial<UnifiedCharacterSummary>;
        const savedSummary: UnifiedCharacterSummary = {
          id: backendRes.id,
          name: rec.name || payload.name,
          category: "admin",
          baseRef: "gurilai-base-v1",
          linkedRoleId: role.id,
          ownerId: String(rec.ownerId ?? "admin"),
          isPublic: true,
          version: Number(rec.version ?? 1),
          versionCount: Number(rec.versionCount ?? 1),
          createdAt: Number(rec.createdAt ?? Date.now()),
          updatedAt: Number(rec.updatedAt ?? Date.now()),
          thumbnailDataUrl: rec.thumbnailDataUrl ?? payload.thumbnailDataUrl,
          role: role.profession,
          expression: String(payload.character.expression || "happy"),
          outfitName: rec.outfitName ?? payload.character.outfit?.name,
          objectCount: payload.character.objects?.length ?? 0,
          accessoryCount: payload.character.accessories?.length ?? 0,
        };
        setActiveCharacterId(savedSummary.id);
        setLoadedRoleDetails({ ...role, linkedCharacterId: savedSummary.id });
        linkCharacterToRole(role.id, savedSummary.id, "admin");
        void refreshFromBackend(adminToken);
        onLinked?.(role.id, savedSummary.id);
        onSaved?.(savedSummary);
        setLinkBanner(`نسخه v${savedSummary.version} در MariaDB ذخیره و به «${role.name}» متصل شد.`);
        setSavedCount((c) => c + 1);
        return;
      }

      const res = await fetch(`${normalizedBase}/characters`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify({
          ...payload,
          ...(activeCharacterId && activeCharacterId !== "base-gorilla"
            ? { id: activeCharacterId }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save character.");
      const saved = data.character as UnifiedCharacterSummary;
      setActiveCharacterId(saved.id);
      linkCharacterToRole(role.id, saved.id, "admin");
      onLinked?.(role.id, saved.id);
      onSaved?.(saved);
      setLinkBanner(`Saved v${saved.version} and linked to "${role.name}".`);
      setSavedCount((c) => c + 1);
    } catch (err) {
      setLinkBanner(err instanceof Error ? err.message : "Failed to save.");
    }
  };

  const handleLoadRecord = useCallback(
    (record: UnifiedCharacterRecord) => {
      setActiveCharacterId(record.id);
      replaceAllAssets(record.assets ?? []);
      replaceMotionHistory((record.motionHistory as never) ?? []);
      character.restoreCharacterSnapshot(record.character);
      if (record.linkedRoleId) setSelectedRoleId(record.linkedRoleId);
      setLinkBanner(`Loaded "${record.name}" (v${record.version}).`);
    },
    [character, replaceAllAssets, replaceMotionHistory],
  );

  const handleSavedSuccess = useCallback(
    (summary: UnifiedCharacterSummary) => {
      setActiveCharacterId(summary.id);
      if (summary.linkedRoleId) {
        linkCharacterToRole(summary.linkedRoleId, summary.id, summary.category);
        onLinked?.(summary.linkedRoleId, summary.id);
      }
      onSaved?.(summary);
      setLinkBanner(
        `Saved "${summary.name}" (v${summary.version})${summary.linkedRoleId ? " and linked to agent." : "."}`,
      );
    },
    [linkCharacterToRole, onLinked, onSaved],
  );

  const studioTabs: TabConfig[] = [
    { id: "all", label: "All", icon: Layers },
    { id: "clothing", label: "Clothing", icon: Shirt, badge: assets.filter((a) => a.category === "clothing").length },
    { id: "objects", label: "Objects", icon: Package, badge: assets.filter((a) => a.category === "object").length },
    { id: "accessories", label: "Accessories", icon: Glasses, badge: assets.filter((a) => a.category === "accessory").length },
    { id: "background", label: "Background", icon: ImageIcon, badge: assets.filter((a) => a.category === "background").length },
    { id: "animation", label: "Animation & Motion", icon: Film },
    { id: "inspector", label: "Manifest Inspector", icon: Search, badge: assets.filter((a) => a.approvalStatus === "pending").length },
    { id: "preview", label: "Character Preview", icon: User },
  ];

  const totalSessionCost = [...assets.map((a) => a.usage), ...motionHistory.map((m) => m.usage)].reduce(
    (acc, u) => acc + (calculateAssetCostUsd(u, tokenPricing) ?? 0),
    0,
  );

  return (
    <div dir="ltr" className={embedded ? "space-y-4" : "mx-auto max-w-[1520px] px-3 py-4 sm:px-5 lg:px-6 space-y-4"}>
      <section
        className="glass-panel rounded-3xl border p-4 shadow-xl"
        style={{
          backgroundColor: "var(--g-surface)",
          borderColor: "var(--g-border-strong)",
          boxShadow: "var(--g-shadow)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#35D6C8]" />
              <h2 className="text-lg font-extrabold tracking-tight" style={{ color: "var(--g-text)" }}>
                Gurilai Character Studio
              </h2>
              <span
                className="rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase"
                style={{ borderColor: "var(--g-border-strong)", color: "var(--g-accent-ink)" }}
              >
                {embedded ? "Embedded Component" : "Admin Engine"}
              </span>
            </div>
            <p className="mt-0.5 text-xs" style={{ color: "var(--g-text-muted)" }}>
              46-bone GorillaRig · PixiJS v8 · Provider:{" "}
              <strong className="uppercase">{providerName}</strong> (
              {aiConfigured ? "AI Connected" : "API key not configured"})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void refreshUsageHistory();
                setIsPricingModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold glass-soft"
              style={{
                backgroundColor: "var(--g-surface-soft)",
                borderColor: "var(--g-border)",
                color: "var(--g-text)",
              }}
            >
              <Coins className="h-3.5 w-3.5 text-amber-500" />
              <span>Tokens ({formatCostUsd(totalSessionCost)})</span>
            </button>

            <button
              type="button"
              onClick={() => setLibraryState({ open: true, mode: "library" })}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold glass-soft"
              style={{
                backgroundColor: "var(--g-surface-soft)",
                borderColor: "var(--g-border)",
                color: "var(--g-text)",
              }}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Library ({savedCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setLibraryState({ open: true, mode: "save" })}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold"
              style={{
                backgroundColor: "var(--g-accent-soft)",
                borderColor: "var(--g-border-strong)",
                color: "var(--g-accent-ink)",
              }}
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Save As...</span>
            </button>

            <button
              type="button"
              onClick={() => character.reset()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold"
              style={{
                backgroundColor: "var(--g-surface-soft)",
                borderColor: "var(--g-border)",
                color: "var(--g-text)",
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Rig</span>
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close studio"
                className="grid h-8 w-8 place-items-center rounded-xl border"
                style={{
                  backgroundColor: "var(--g-surface-soft)",
                  borderColor: "var(--g-border)",
                  color: "var(--g-text)",
                }}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div
          className="mt-3 flex flex-wrap items-center gap-2.5 rounded-2xl border p-3"
          style={{ backgroundColor: "var(--g-surface-soft)", borderColor: "var(--g-border)" }}
        >
          <Link2 className="h-4 w-4 shrink-0" style={{ color: "var(--g-accent-ink)" }} />
          <span className="text-xs font-bold" style={{ color: "var(--g-text-secondary)" }}>
            Predefined Agent:
          </span>
          <select
            value={selectedRoleId}
            onChange={(e) => void loadRoleCharacterIntoStudio(e.target.value)}
            className="rounded-xl border px-3 py-1.5 text-xs font-bold outline-none"
            style={{
              backgroundColor: "var(--g-select-bg)",
              borderColor: "var(--g-border-strong)",
              color: "var(--g-text)",
            }}
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.profession}){r.linkedCharacterId ? " · Linked" : ""}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleQuickSaveAndLink()}
            disabled={!selectedRoleId}
            className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition disabled:opacity-50"
            style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span>Save &amp; Link to Agent</span>
          </button>

          {linkBanner && (
            <span className="text-xs font-semibold" style={{ color: "var(--g-accent-ink)" }}>
              {linkBanner}
            </span>
          )}
        </div>

        {loadedRoleDetails && loadedRoleDetails.id === selectedRoleId && (
          <div
            dir="rtl"
            className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border px-3.5 py-2 text-xs"
            style={{ backgroundColor: "var(--g-surface-soft)", borderColor: "var(--g-border)" }}
          >
            <span className="font-extrabold" style={{ color: "var(--g-text)" }}>
              دستیار فعال: {loadedRoleDetails.name}
            </span>
            <span style={{ color: "var(--g-text-secondary)" }}>
              شناسه: <span dir="ltr" className="font-mono">{loadedRoleDetails.id}</span>
            </span>
            <span style={{ color: "var(--g-text-secondary)" }}>
              حرفه: {loadedRoleDetails.profession}
            </span>
            {loadedRoleDetails.tagline && (
              <span style={{ color: "var(--g-text-muted)" }}>«{loadedRoleDetails.tagline}»</span>
            )}
            <span style={{ color: "var(--g-text-secondary)" }}>
              پوشش DB: {loadedRoleDetails.character.outfit} · اکسسوری: {loadedRoleDetails.character.accessories.length}
            </span>
            <span style={{ color: "var(--g-accent-ink)" }}>
              کاراکتر متصل: {loadedRoleDetails.linkedCharacterId || "پایه / انتخاب‌نشده"}
            </span>
          </div>
        )}
      </section>

      <div
        className="glass-soft flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-2"
        style={{ backgroundColor: "var(--g-surface)", borderColor: "var(--g-border)" }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {studioTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition"
                style={{
                  backgroundColor: isActive ? "var(--g-cta-bg)" : "var(--g-surface-soft)",
                  color: isActive ? "var(--g-cta-text)" : "var(--g-text-secondary)",
                  borderColor: isActive ? "var(--g-cta-bg)" : "var(--g-border)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {typeof tab.badge === "number" && tab.badge > 0 && (
                  <span className="rounded-full bg-black/20 px-1.5 text-[10px] font-bold">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {statusMessage && (
          <div
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: "var(--g-accent-soft)",
              borderColor: "var(--g-border-strong)",
              color: "var(--g-accent-ink)",
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      {errorMessage && (
        <div
          className="rounded-2xl border px-4 py-2.5 text-xs font-semibold"
          style={{
            backgroundColor: "var(--g-danger-bg)",
            borderColor: "var(--g-danger-border)",
            color: "var(--g-danger-text)",
          }}
        >
          {errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {activeTab === "preview" ? (
          <div
            className="studio-tropical-shell lg:col-span-12 rounded-3xl border p-4 glass-panel"
            style={{ backgroundColor: "var(--g-surface)", borderColor: "var(--g-border)" }}
          >
            <CharacterPreviewWorkspace
              character={character}
              assets={assets}
              motionHistory={motionHistory}
              pricing={tokenPricing}
              selectedModel={selectedModel}
              defaultServerModel={configuredModels.textModel}
              onSelectModel={setSelectedModel}
              authToken={adminToken}
              onNavigateTab={setActiveTab}
              onSelectForInspection={(id) => {
                setSelectedAssetId(id);
                setActiveTab("inspector");
              }}
            />
          </div>
        ) : (
          <>
            <div
              className="studio-tropical-shell glass-panel lg:col-span-7 rounded-3xl border p-4 sm:p-5 min-h-[560px]"
              style={{
                backgroundColor: "rgba(9, 25, 38, 0.78)",
                borderColor: "var(--g-border-strong)",
                boxShadow: "var(--g-shadow)",
              }}
            >
              {activeTab === "all" && (
                <AllWorkspace
                  character={character}
                  aiProvider={aiProvider}
                  assets={assets}
                  pricing={tokenPricing}
                  selectedModel={selectedModel}
                  defaultServerModel={configuredModels.textModel}
                  onSelectModel={setSelectedModel}
                  onAddOrUpdateAsset={addOrUpdateAsset}
                  onApproveAssetsBatch={approveAssetsBatch}
                  onAddMotionRecord={addMotionRecord}
                  onNavigateTab={setActiveTab}
                />
              )}
              {activeTab === "clothing" && (
                <ClothingWorkspace
                  character={character}
                  aiProvider={aiProvider}
                  assets={assets}
                  pricing={tokenPricing}
                  selectedModel={selectedModel}
                  defaultServerModel={configuredModels.textModel}
                  onSelectModel={setSelectedModel}
                  onAddOrUpdateAsset={addOrUpdateAsset}
                  onRemoveAsset={removeAsset}
                  onApproveAsset={approveAsset}
                  onRejectAsset={rejectAsset}
                  onRegenerateAsset={regenerateIndividualAsset}
                  onSelectForInspection={(id) => {
                    setSelectedAssetId(id);
                    setActiveTab("inspector");
                  }}
                />
              )}
              {activeTab === "objects" && (
                <ObjectsWorkspace
                  character={character}
                  aiProvider={aiProvider}
                  assets={assets}
                  pricing={tokenPricing}
                  selectedModel={selectedModel}
                  defaultServerModel={configuredModels.textModel}
                  onSelectModel={setSelectedModel}
                  onAddOrUpdateAsset={addOrUpdateAsset}
                  onRemoveAsset={removeAsset}
                  onApproveAsset={approveAsset}
                  onApproveAssetsBatch={approveAssetsBatch}
                  isBatchProcessing={isProcessing}
                  onRejectAsset={rejectAsset}
                  onRegenerateAsset={regenerateIndividualAsset}
                  onSelectForInspection={(id) => {
                    setSelectedAssetId(id);
                    setActiveTab("inspector");
                  }}
                />
              )}
              {activeTab === "accessories" && (
                <AccessoriesWorkspace
                  character={character}
                  aiProvider={aiProvider}
                  assets={assets}
                  pricing={tokenPricing}
                  selectedModel={selectedModel}
                  defaultServerModel={configuredModels.textModel}
                  onSelectModel={setSelectedModel}
                  onAddOrUpdateAsset={addOrUpdateAsset}
                  onRemoveAsset={removeAsset}
                  onApproveAsset={approveAsset}
                  onApproveAssetsBatch={approveAssetsBatch}
                  isBatchProcessing={isProcessing}
                  onRejectAsset={rejectAsset}
                  onRegenerateAsset={regenerateIndividualAsset}
                  onSelectForInspection={(id) => {
                    setSelectedAssetId(id);
                    setActiveTab("inspector");
                  }}
                />
              )}
              {activeTab === "background" && (
                <BackgroundWorkspace
                  character={character}
                  aiProvider={aiProvider}
                  assets={assets}
                  pricing={tokenPricing}
                  selectedModel={selectedModel}
                  defaultServerModel={configuredModels.textModel}
                  onSelectModel={setSelectedModel}
                  onAddOrUpdateAsset={addOrUpdateAsset}
                  onRemoveAsset={removeAsset}
                  onApproveAsset={approveAsset}
                  onRejectAsset={rejectAsset}
                  onRegenerateAsset={regenerateIndividualAsset}
                  onSelectForInspection={(id) => {
                    setSelectedAssetId(id);
                    setActiveTab("inspector");
                  }}
                />
              )}
              {activeTab === "animation" && (
                <AnimationMotionWorkspace
                  character={character}
                  aiProvider={aiProvider}
                  assets={assets}
                  pricing={tokenPricing}
                  selectedModel={selectedModel}
                  defaultServerModel={configuredModels.textModel}
                  onSelectModel={setSelectedModel}
                  authToken={adminToken}
                  motionHistory={motionHistory}
                  onAddMotionRecord={addMotionRecord}
                  onNavigateTab={setActiveTab}
                />
              )}
              {activeTab === "inspector" && (
                <ManifestInspectorWorkspace
                  assets={assets}
                  selectedAssetId={selectedAssetId}
                  pricing={tokenPricing}
                  selectedModel={selectedModel}
                  defaultServerModel={configuredModels.textModel}
                  onSelectModel={setSelectedModel}
                  isProcessing={isProcessing}
                  onSelectAsset={setSelectedAssetId}
                  onUpdateAsset={addOrUpdateAsset}
                  onApproveAsset={approveAsset}
                  onApproveAssetsBatch={approveAssetsBatch}
                  onRejectAsset={rejectAsset}
                  onRegenerateAsset={regenerateIndividualAsset}
                  onDeleteAsset={removeAsset}
                />
              )}
            </div>

            <div
              className="studio-tropical-shell glass-panel lg:col-span-5 rounded-3xl border p-3.5"
              style={{
                backgroundColor: "rgba(9, 25, 38, 0.72)",
                borderColor: "var(--g-border-strong)",
                boxShadow: "var(--g-shadow)",
              }}
            >
              <CharacterViewport character={character} />
            </div>
          </>
        )}
      </div>

      <TokenPricingModal
        isOpen={isPricingModalOpen}
        onClose={() => setIsPricingModalOpen(false)}
        pricing={tokenPricing}
        modelDefaultRates={modelDefaultRates}
        activeTextModel={activeTextModel}
        onUpdatePricing={handleUpdatePricing}
        assets={assets}
        motionHistory={motionHistory}
        usageHistory={usageHistory}
        onClearHistory={() => {
          void fetch(`${normalizedBase}/usage`, { method: "DELETE" }).then(() =>
            setUsageHistory([]),
          );
        }}
      />

      <StudioCharacterLibraryModal
        open={libraryState.open}
        mode={libraryState.mode}
        onClose={() => setLibraryState((prev) => ({ ...prev, open: false }))}
        roles={roles}
        selectedRoleId={selectedRoleId}
        activeCharacterId={activeCharacterId}
        adminToken={adminToken}
        onBuildSavePayload={handleBuildSavePayload}
        onLoadRecord={handleLoadRecord}
        onSavedSuccess={handleSavedSuccess}
      />
    </div>
  );
}
