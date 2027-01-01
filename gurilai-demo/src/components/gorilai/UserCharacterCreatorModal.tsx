"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HttpAIProvider } from "@gurilai/character-ai";
import { GurilaiCharacter, useGurilaiCharacter } from "@gurilai/character-react";
import type { SavedCharacterStatePayload } from "@gurilai/shared-types";
import { History, Loader2, Save, Smartphone, Sparkles } from "lucide-react";
import { charactersApi, isPreviewOtpToken } from "@/lib/api/backendClient";
import { useSession } from "@/lib/auth/sessionStore";
import type { UnifiedCharacterSummary } from "@/lib/gorilai/characters/types";
import { createBaseGorillaSnapshot } from "@/lib/gorilai/characters/engineAdapter";
import { getOwnerAuthHeaders } from "@/lib/gorilai/characters/ownerToken";
import type { RoleConfig } from "@/lib/gorilai/types";

interface LocalVersion {
  version: number;
  prompt: string;
  snapshot: SavedCharacterStatePayload;
  createdAt: number;
}

interface Props {
  open: boolean;
  role: RoleConfig;
  onClose: () => void;
  onSaved: (summary: UnifiedCharacterSummary) => void;
}

export function UserCharacterCreatorModal({ open, role, onClose, onSaved }: Props) {
  const { token: sessionToken, user: sessionUser, openAuthModal } = useSession();
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [versions, setVersions] = useState<LocalVersion[]>([]);
  const [activeVersion, setActiveVersion] = useState<number>(0);
  const [progressStep, setProgressStep] = useState<string>("");
  const [freshRebuild, setFreshRebuild] = useState(false);
  const loadedForSessionRef = useRef<string | null>(null);
  const lastPromptRef = useRef<string>("");

  const aiProvider = useMemo(
    () => new HttpAIProvider("/api/ai", sessionToken || ""),
    [sessionToken],
  );

  const character = useGurilaiCharacter({
    characterId: `user-creator-${role.id}`,
    role: role.profession,
    appearance: { expression: "happy" },
    showScene: false,
    syncTelemetry: false,
  });

  // Always start from the linked character (if accessible) or the original Studio Base Gorilla (StrictMode-safe)
  useEffect(() => {
    if (!open) {
      loadedForSessionRef.current = null;
      lastPromptRef.current = "";
      return;
    }

    const sessionKey = `${role.id}:${role.linkedCharacterId ?? "base"}:${sessionToken ? "auth" : "anon"}`;
    if (loadedForSessionRef.current === sessionKey) return;

    setError(null);
    setStatus(null);

    const applyBaseFallback = () => {
      loadedForSessionRef.current = sessionKey;
      const baseSnapshot = createBaseGorillaSnapshot();
      character.restoreCharacterSnapshot(baseSnapshot);
      setVersions([
        {
          version: 1,
          prompt: "گوریل پایه (نسخه اصلی)",
          snapshot: baseSnapshot,
          createdAt: Date.now(),
        },
      ]);
      setActiveVersion(1);
    };

    if (!role.linkedCharacterId) {
      applyBaseFallback();
      return;
    }

    let cancelled = false;
    const abortController = new AbortController();
    const charId = role.linkedCharacterId;

    void (async () => {
      try {
        if (!isPreviewOtpToken(sessionToken)) {
          try {
            const backendRes = await charactersApi.get(charId, sessionToken);
            if (!cancelled && backendRes?.ok && backendRes.character) {
              const rec = backendRes.character as {
                name?: string;
                snapshot?: SavedCharacterStatePayload;
                character?: SavedCharacterStatePayload;
                updatedAt?: number;
              };
              const snap = rec.character ?? rec.snapshot;
              if (snap) {
                loadedForSessionRef.current = sessionKey;
                character.restoreCharacterSnapshot(snap);
                setVersions([
                  {
                    version: 1,
                    prompt: rec.name || "کاراکتر متصل فعلی",
                    snapshot: snap,
                    createdAt: rec.updatedAt || Date.now(),
                  },
                ]);
                setActiveVersion(1);
                return;
              }
            }
          } catch {
            // Fall through to local Next.js character store if not yet in MariaDB
          }
        }

        const res = await fetch(`/api/characters/${encodeURIComponent(charId)}`, {
          cache: "no-store",
          credentials: "same-origin",
          headers: getOwnerAuthHeaders(),
          signal: abortController.signal,
        });
        const data = (res.ok ? await res.json() : null) as {
          character?: {
            name?: string;
            prompt?: string;
            character?: SavedCharacterStatePayload;
            updatedAt?: number;
          };
        } | null;

        if (cancelled) return;
        loadedForSessionRef.current = sessionKey;
        const existing = data?.character?.character;
        if (existing) {
          character.restoreCharacterSnapshot(existing);
          setVersions([
            {
              version: 1,
              prompt: data?.character?.prompt || data?.character?.name || "کاراکتر متصل فعلی",
              snapshot: existing,
              createdAt: data?.character?.updatedAt || Date.now(),
            },
          ]);
          setActiveVersion(1);
        } else {
          applyBaseFallback();
        }
      } catch (err) {
        if (cancelled || (err as { name?: string })?.name === "AbortError") return;
        applyBaseFallback();
      }
    })();

    return () => {
      cancelled = true;
      abortController.abort();
    };
  }, [open, character, role.id, role.linkedCharacterId, sessionToken]);

  const handleClose = useCallback(() => {
    setFreshRebuild(false);
    setPrompt("");
    setError(null);
    setStatus(null);
    onClose();
  }, [onClose]);

  const captureCurrentSnapshot = useCallback((): SavedCharacterStatePayload => {
    const snap = character.core.getState();
    return {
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
    };
  }, [character]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken || isPreviewOtpToken(sessionToken)) {
      setError("برای ساخت کاراکتر با هوش مصنوعی و اتصال به AI Gateway، ابتدا وارد حساب خود شوید.");
      openAuthModal();
      return;
    }
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError("لطفاً توضیح دهید گوریل شما چه شکلی باشد.");
      return;
    }
    setGenerating(true);
    setError(null);
    setStatus(null);
    setProgressStep("در حال ارسال توصیف به موتور کاراکتر...");

    const normalizedPrompt = trimmed.replace(/\s+/g, " ").toLowerCase();
    const isRepeatedPrompt =
      normalizedPrompt.length > 0 && normalizedPrompt === lastPromptRef.current;
    const isFreshBuild = freshRebuild || isRepeatedPrompt || versions.length <= 1;

    try {
      const taskId = `user_gen_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const currentForRequest = isFreshBuild
        ? {
            role: role.profession,
            expression: "happy" as const,
            outfit: null,
            accessories: [],
            objects: [],
            scene: null,
          }
        : (() => {
            const current = character.core.getState();
            return {
              role: current.role,
              expression: current.expression,
              outfit: current.outfit,
              accessories: current.accessories,
              objects: current.objects,
              scene: current.scene,
            };
          })();

      setProgressStep(
        isFreshBuild
          ? "در حال ساخت تازه از صفر (بدون کش)..."
          : "در حال طراحی لباس، اکسسوری و انیمیشن...",
      );

      const response = await aiProvider.interpretPrompt({
        taskId,
        prompt: trimmed,
        generateImages: true,
        freshRegenerate: isFreshBuild,
        variationNonce: taskId,
        currentState: currentForRequest,
      });

      setProgressStep("در حال اعمال روی اسکلت ۴۶ استخوانی گوریل...");
      if (isFreshBuild) {
        const cleanBase = createBaseGorillaSnapshot();
        cleanBase.role = role.profession;
        character.restoreCharacterSnapshot(cleanBase);
      }
      await character.applyAIInterpretation(response, {
        forceReplaceOutfit: isFreshBuild,
      });

      lastPromptRef.current = normalizedPrompt;
      const updatedSnapshot = captureCurrentSnapshot();
      const nextNum = versions.length + 1;
      setVersions((prev) => [
        {
          version: nextNum,
          prompt: trimmed,
          snapshot: updatedSnapshot,
          createdAt: Date.now(),
        },
        ...prev,
      ]);
      setActiveVersion(nextNum);
      setPrompt("");
      setStatus(
        isRepeatedPrompt
          ? `نسخه ${nextNum} به‌صورت کاملاً تازه از صفر (بدون کش) دوباره ساخته شد.`
          : `نسخه ${nextNum} با موفقیت ساخته شد. می‌توانید تغییر بعدی را بنویسید یا ذخیره کنید.`,
      );
    } catch (err) {
      // Never silently replace a failed generation with a fake placeholder
      setError(
        err instanceof Error
          ? err.message
          : "خطا در تولید کاراکتر. لطفاً اتصال هوش مصنوعی یا کلید API سرور را بررسی کنید.",
      );
    } finally {
      setGenerating(false);
      setProgressStep("");
    }
  };

  const handleRestoreVersion = (ver: LocalVersion) => {
    character.restoreCharacterSnapshot(ver.snapshot);
    setActiveVersion(ver.version);
    setStatus(`بازگشت به نسخه ${ver.version} انجام شد.`);
  };

  const handleSave = async () => {
    if (!sessionToken || isPreviewOtpToken(sessionToken)) {
      setError("برای ذخیره دائمی کاراکتر در دیتابیس، ابتدا با شماره موبایل وارد شوید.");
      openAuthModal();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const snapshot = captureCurrentSnapshot();
      const rawThumb = character.captureSnapshotDataUrl();
      const thumbnailDataUrl =
        rawThumb && rawThumb.length <= 440_000 ? rawThumb : undefined;
      const isAdminActor = sessionUser?.role === "admin";
      const canLinkDirectlyInDb = Boolean(role.id && (isAdminActor || !role.isPreset));

      const savedRes = await charactersApi.save(
        {
          name: `${role.name} - کاراکتر سفارشی`,
          category: isAdminActor ? "admin" : "user",
          ...(canLinkDirectlyInDb ? { linkedAgentId: role.id } : {}),
          isPublic: isAdminActor,
          snapshot: snapshot as unknown as Record<string, unknown>,
          assets: [],
          motionHistory: [],
          ...(thumbnailDataUrl ? { thumbnailDataUrl } : {}),
        },
        sessionToken,
      );

      const rec = (savedRes.character ?? {}) as Partial<UnifiedCharacterSummary>;
      const summary: UnifiedCharacterSummary = {
        id: savedRes.id,
        name: rec.name || `${role.name} - کاراکتر سفارشی`,
        category: (rec.category as UnifiedCharacterSummary["category"]) || (isAdminActor ? "admin" : "user"),
        baseRef: rec.baseRef || "gurilai-base-v1",
        linkedRoleId: rec.linkedRoleId ?? role.id,
        ownerId: String(sessionUser?.id ?? ""),
        isPublic: Boolean(rec.isPublic),
        version: Number(rec.version ?? 1),
        versionCount: Number(rec.versionCount ?? 1),
        createdAt: Number(rec.createdAt ?? Date.now()),
        updatedAt: Number(rec.updatedAt ?? Date.now()),
        thumbnailDataUrl: rec.thumbnailDataUrl ?? thumbnailDataUrl,
        role: role.profession,
        expression: String(snapshot.expression || "happy"),
        outfitName: rec.outfitName ?? snapshot.outfit?.name,
        objectCount: snapshot.objects?.length ?? 0,
        accessoryCount: snapshot.accessories?.length ?? 0,
      };
      onSaved(summary);
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره‌سازی کاراکتر در دیتابیس.");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;
  return (
    <div className="wardrobe-layout">
      <div className="wardrobe-preview">
            <div
              className="tropical-stage relative aspect-square w-full overflow-hidden rounded-2xl"
              style={{ borderColor: "var(--g-border-strong)" }}
            >
              <GurilaiCharacter
                controller={character}
                transparentOnly
                syncTelemetry={false}
                className="h-full w-full"
              />
              {generating && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/55 p-4 text-center text-white backdrop-blur-xs">
                  <Loader2 className="h-6 w-6 animate-spin text-[#398DE1]" />
                  <span className="text-xs font-bold">{progressStep || "در حال ساخت..."}</span>
                </div>
              )}
            </div>
      </div>
      <div className="wardrobe-options">
            {(!sessionToken || isPreviewOtpToken(sessionToken)) && (
              <div
                className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs font-bold"
                style={{
                  backgroundColor: "var(--g-accent-soft)",
                  borderColor: "var(--g-border-strong)",
                  color: "var(--g-accent-ink)",
                }}
              >
                <span>برای ساخت کاراکتر با هوش مصنوعی و ذخیره در دیتابیس، ابتدا وارد شوید.</span>
                <button
                  type="button"
                  onClick={openAuthModal}
                  className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11px] font-extrabold"
                  style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  ورود با موبایل
                </button>
              </div>
            )}
            <form onSubmit={handleGenerate} className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-extrabold">توصیف یا ویرایش کاراکتر</span>
                <textarea
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  disabled={generating}
                  placeholder="مثلاً: یک گوریل مهندس نرم‌افزار دوستانه با هودی تیره، عینک و هدفون بساز که لپ‌تاپ در دست داشته باشد."
                  className="w-full resize-none rounded-2xl border p-3 text-sm leading-6 outline-none transition focus:ring-2 focus:ring-[#398DE1]/40"
                  style={{
                    backgroundColor: "var(--g-input-bg)",
                    borderColor: "var(--g-border)",
                    color: "var(--g-text)",
                  }}
                />
              </label>

              <div className="flex flex-wrap gap-1.5">
                {[
                  "هودی آبی با هدفون و لپ‌تاپ",
                  "عینک را بردار و لبخندش را بیشتر کن",
                  "روپوش سفید پزشکی با گوشی پزشکی",
                  "کت و شلوار رسمی و عینک",
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    disabled={generating}
                    onClick={() => setPrompt(sample)}
                    className="rounded-xl border px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-85 disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--g-surface-soft)",
                      borderColor: "var(--g-border)",
                      color: "var(--g-text-secondary)",
                    }}
                  >
                    {sample}
                  </button>
                ))}
              </div>

              <label
                className="flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--g-surface-soft)",
                  borderColor: "var(--g-border)",
                  color: "var(--g-text-secondary)",
                }}
              >
                <input
                  type="checkbox"
                  checked={freshRebuild}
                  onChange={(e) => setFreshRebuild(e.target.checked)}
                  disabled={generating}
                  className="h-4 w-4 accent-[#1469a2]"
                />
                <span>ساخت تازه از صفر (بدون حفظ ظاهر قبلی — روی پرامپت تکراری خودکار فعال می‌شود)</span>
              </label>

              <button
                type="submit"
                disabled={generating || !prompt.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition disabled:opacity-50"
                style={{ backgroundColor: "var(--g-accent-soft)", color: "var(--g-accent-ink)", border: "1px solid var(--g-border-strong)" }}
              >
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>{versions.length > 1 && !freshRebuild ? "اعمال تغییر و ساخت نسخه جدید" : "ساخت کاراکتر جدید"}</span>
              </button>
            </form>

            {error && (
              <div
                className="rounded-2xl border px-3.5 py-2.5 text-xs font-semibold leading-5"
                style={{
                  backgroundColor: "var(--g-danger-bg)",
                  borderColor: "var(--g-danger-border)",
                  color: "var(--g-danger-text)",
                }}
              >
                {error}
              </div>
            )}

            {status && (
              <div
                className="rounded-2xl border px-3.5 py-2.5 text-xs font-semibold"
                style={{
                  backgroundColor: "var(--g-accent-soft)",
                  borderColor: "var(--g-border-strong)",
                  color: "var(--g-accent-ink)",
                }}
              >
                {status}
              </div>
            )}
            {versions.length > 0 && (
              <div
                className="rounded-2xl border p-3 space-y-2"
                style={{ backgroundColor: "var(--g-surface-soft)", borderColor: "var(--g-border)" }}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: "var(--g-text-muted)" }}>
                  <History className="h-3.5 w-3.5" />
                  <span>نسخه‌های قبلی</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {versions.map((v) => (
                    <button
                      key={v.version}
                      type="button"
                      onClick={() => handleRestoreVersion(v)}
                      title={v.prompt}
                      className="rounded-lg border px-2.5 py-1 text-[11px] font-bold transition"
                      style={{
                        backgroundColor: activeVersion === v.version ? "var(--g-cta-bg)" : "var(--g-surface)",
                        color: activeVersion === v.version ? "var(--g-cta-text)" : "var(--g-text)",
                        borderColor: activeVersion === v.version ? "var(--g-cta-bg)" : "var(--g-border)",
                      }}
                    >
                      نسخه {v.version}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div
              className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t pt-3"
              style={{ borderColor: "var(--g-border)" }}
            >
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border px-4 py-2 text-xs font-bold"
                style={{ borderColor: "var(--g-border)", backgroundColor: "var(--g-surface-soft)" }}
              >
                انصراف
              </button>
              <button
                type="button"
                disabled={saving || generating}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-extrabold transition disabled:opacity-50"
                style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>تایید و اتصال به دستیار</span>
              </button>
            </div>
      </div>
    </div>
  );
}
