"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HttpAIProvider } from "@gurilai/character-ai";
import { GurilaiCharacter, useGurilaiCharacter } from "@gurilai/character-react";
import type { SavedCharacterStatePayload } from "@gurilai/shared-types";
import { History, Loader2, Save, Sparkles, Wand2, X } from "lucide-react";
import type { UnifiedCharacterSummary } from "@/lib/gorilai/characters/types";
import { createBaseGorillaSnapshot } from "@/lib/gorilai/characters/engineAdapter";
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
  const [prompt, setPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [versions, setVersions] = useState<LocalVersion[]>([]);
  const [activeVersion, setActiveVersion] = useState<number>(0);
  const [progressStep, setProgressStep] = useState<string>("");
  const initialRestoredRef = useRef(false);

  const aiProvider = useMemo(() => new HttpAIProvider("/api/ai"), []);

  const character = useGurilaiCharacter({
    characterId: `user-creator-${role.id}`,
    role: role.profession,
    appearance: { expression: "happy" },
    showScene: false,
    syncTelemetry: false,
  });

  // Always start from the linked character or the original Studio Base Gorilla
  useEffect(() => {
    if (!open || initialRestoredRef.current) return;
    initialRestoredRef.current = true;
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
    setError(null);
    setStatus(null);
  }, [open, character]);

  useEffect(() => {
    if (!open) {
      initialRestoredRef.current = false;
    }
  }, [open]);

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
    const trimmed = prompt.trim();
    if (!trimmed) {
      setError("لطفاً توضیح دهید گوریل شما چه شکلی باشد.");
      return;
    }
    setGenerating(true);
    setError(null);
    setStatus(null);
    setProgressStep("در حال ارسال توصیف به موتور کاراکتر...");

    try {
      const current = character.core.getState();
      const taskId = `user_gen_${Date.now()}`;
      setProgressStep("در حال طراحی لباس، اکسسوری و انیمیشن...");

      const response = await aiProvider.interpretPrompt({
        taskId,
        prompt: trimmed,
        generateImages: true,
        currentState: {
          role: current.role,
          expression: current.expression,
          outfit: current.outfit,
          accessories: current.accessories,
          objects: current.objects,
          scene: current.scene,
        },
      });

      setProgressStep("در حال اعمال روی اسکلت ۴۶ استخوانی گوریل...");
      await character.applyAIInterpretation(response);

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
      setStatus(`نسخه ${nextNum} با موفقیت ساخته شد. می‌توانید تغییر بعدی را بنویسید یا ذخیره کنید.`);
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
    setSaving(true);
    setError(null);
    try {
      const snapshot = captureCurrentSnapshot();
      const thumbnailDataUrl = character.captureSnapshotDataUrl() ?? undefined;
      const currentVer = versions.find((v) => v.version === activeVersion);
      const res = await fetch("/api/characters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${role.name} - کاراکتر سفارشی`,
          category: "user",
          linkedRoleId: role.id,
          prompt: currentVer?.prompt || "Custom user gorilla",
          thumbnailDataUrl,
          character: snapshot,
          assets: [],
          motionHistory: [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "ذخیره‌سازی کاراکتر انجام نشد.");
      onSaved(data.character as UnifiedCharacterSummary);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره‌سازی کاراکتر.");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm sm:p-5"
    >
      <div
        className="glass-panel flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border shadow-2xl"
        style={{
          backgroundColor: "var(--g-surface-strong)",
          borderColor: "var(--g-border-strong)",
          color: "var(--g-text)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: "var(--g-border)" }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="grid h-9 w-9 place-items-center rounded-xl border"
              style={{
                backgroundColor: "var(--g-accent-soft)",
                borderColor: "var(--g-border-strong)",
                color: "var(--g-accent-ink)",
              }}
            >
              <Wand2 className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold sm:text-base">
                ساخت گوریل اختصاصی برای «{role.name}»
              </h2>
              <p className="text-[11px]" style={{ color: "var(--g-text-muted)" }}>
                کاراکتر دلخواه خود را به زبان ساده توصیف کنید؛ هر تغییر روی همان گوریل اعمال می‌شود.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border p-2 transition hover:opacity-80"
            style={{ borderColor: "var(--g-border)", backgroundColor: "var(--g-surface-soft)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="chat-scroll grid flex-1 gap-4 overflow-y-auto p-4 sm:p-5 md:grid-cols-12">
          {/* Live Transparent Studio Preview */}
          <div className="md:col-span-5 flex flex-col gap-3">
            <div
              className="tropical-stage relative h-[280px] w-full overflow-hidden rounded-2xl border sm:h-[320px]"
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
                  <Loader2 className="h-6 w-6 animate-spin text-[#35D6C8]" />
                  <span className="text-xs font-bold">{progressStep || "در حال ساخت..."}</span>
                </div>
              )}
            </div>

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
          </div>

          {/* Prompt Controls */}
          <div className="md:col-span-7 flex flex-col gap-3">
            <form onSubmit={handleGenerate} className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-extrabold">توصیف یا ویرایش کاراکتر</span>
                <textarea
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  disabled={generating}
                  placeholder="مثلاً: یک گوریل مهندس نرم‌افزار دوستانه با هودی تیره، عینک و هدفون بساز که لپ‌تاپ در دست داشته باشد."
                  className="w-full resize-none rounded-2xl border p-3 text-sm leading-6 outline-none transition focus:ring-2 focus:ring-[#35D6C8]/40"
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

              <button
                type="submit"
                disabled={generating || !prompt.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition disabled:opacity-50"
                style={{ backgroundColor: "var(--g-accent-soft)", color: "var(--g-accent-ink)", border: "1px solid var(--g-border-strong)" }}
              >
                {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                <span>{versions.length > 1 ? "اعمال تغییر و ساخت نسخه جدید" : "ساخت کاراکتر"}</span>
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

            <div
              className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t pt-3"
              style={{ borderColor: "var(--g-border)" }}
            >
              <button
                type="button"
                onClick={onClose}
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
      </div>
    </div>
  );
}
