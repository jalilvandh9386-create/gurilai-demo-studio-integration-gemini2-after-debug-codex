"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Download,
  History,
  Link2,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  CharacterCategory,
  UnifiedCharacterRecord,
  UnifiedCharacterSummary,
} from "@/lib/gorilai/characters/types";
import type { RoleConfig } from "@/lib/gorilai/types";

interface Props {
  open: boolean;
  mode: "save" | "library";
  onClose: () => void;
  roles: RoleConfig[];
  selectedRoleId: string;
  activeCharacterId?: string;
  adminToken: string | null;
  onBuildSavePayload: (name: string, linkedRoleId?: string, category?: CharacterCategory) => Record<string, unknown>;
  onLoadRecord: (record: UnifiedCharacterRecord) => void;
  onSavedSuccess: (summary: UnifiedCharacterSummary) => void;
}

export function StudioCharacterLibraryModal({
  open,
  mode,
  onClose,
  roles,
  selectedRoleId,
  activeCharacterId,
  adminToken,
  onBuildSavePayload,
  onLoadRecord,
  onSavedSuccess,
}: Props) {
  const [name, setName] = useState("");
  const [linkRoleId, setLinkRoleId] = useState<string>(selectedRoleId);
  const [filterCategory, setFilterCategory] = useState<"all" | CharacterCategory>("all");
  const [characters, setCharacters] = useState<UnifiedCharacterSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<UnifiedCharacterRecord | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
    return headers;
  }, [adminToken]);

  const fetchCharacters = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/characters", {
        cache: "no-store",
        headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load saved characters.");
      setCharacters(Array.isArray(data.characters) ? data.characters : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load saved characters.");
    } finally {
      setLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      setLinkRoleId(selectedRoleId);
      const matchingRole = roles.find((r) => r.id === selectedRoleId);
      if (matchingRole && !name) {
        setName(`${matchingRole.name} Gorilla`);
      }
      void fetchCharacters();
    }, 0);
    return () => window.clearTimeout(t);
  }, [open, selectedRoleId, roles, fetchCharacters]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const filtered =
    filterCategory === "all"
      ? characters
      : characters.filter((c) => c.category === filterCategory);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter a character name.");
      return;
    }
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const payload = onBuildSavePayload(name.trim(), linkRoleId || undefined, "admin");
      const res = await fetch("/api/characters", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          ...payload,
          ...(activeCharacterId && activeCharacterId !== "base-gorilla"
            ? { id: activeCharacterId }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save character.");
      setStatus(`Saved "${data.character.name}" (v${data.character.version}).`);
      onSavedSuccess(data.character as UnifiedCharacterSummary);
      await fetchCharacters();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save character.");
    } finally {
      setSaving(false);
    }
  };

  const handleLoad = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
        cache: "no-store",
        headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : undefined,
      });
      const data = await res.json();
      if (!res.ok || !data.character) throw new Error(data.error || "Failed to load character.");
      onLoadRecord(data.character as UnifiedCharacterRecord);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load character.");
    }
  };

  const handleOpenHistory = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
        cache: "no-store",
        headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : undefined,
      });
      const data = await res.json();
      if (!res.ok || !data.character) throw new Error(data.error || "Could not load history.");
      setExpandedHistory(data.character as UnifiedCharacterRecord);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load history.");
    }
  };

  const handleRestoreVersion = async (charId: string, version: number) => {
    setError(null);
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(charId)}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ restoreVersion: version }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not restore version.");
      setStatus(`Restored version v${version}.`);
      setExpandedHistory(null);
      await fetchCharacters();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not restore version.");
    }
  };

  const handleLinkToRole = async (charId: string, roleId: string) => {
    setError(null);
    try {
      const res = await fetch("/api/characters/link", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ characterId: charId, roleId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to link character.");
      onSavedSuccess(data.character as UnifiedCharacterSummary);
      setStatus(`Linked character to agent.`);
      await fetchCharacters();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to link character.");
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete character.");
      await fetchCharacters();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete character.");
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetch("/api/characters/import", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(json.character ? json : { character: json }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed.");
      setStatus(`Imported "${data.character.name}".`);
      await fetchCharacters();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid import file.");
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div
      dir="ltr"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm"
    >
      <div
        className="glass-panel flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border shadow-2xl"
        style={{
          backgroundColor: "var(--g-surface-strong)",
          borderColor: "var(--g-border-strong)",
          color: "var(--g-text)",
        }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: "var(--g-border)" }}
        >
          <div>
            <h2 className="text-base font-extrabold">
              {mode === "save" ? "Save & Link Character" : "Unified Character Library"}
            </h2>
            <p className="text-xs" style={{ color: "var(--g-text-muted)" }}>
              Base gorilla, admin prebuilt agent characters, and user creations
            </p>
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

        <div className="chat-scroll flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div
              className="rounded-xl border px-3 py-2 text-xs font-medium"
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
              className="rounded-xl border px-3 py-2 text-xs font-semibold"
              style={{
                backgroundColor: "var(--g-accent-soft)",
                borderColor: "var(--g-border-strong)",
                color: "var(--g-accent-ink)",
              }}
            >
              {status}
            </div>
          )}

          {mode === "save" && (
            <form
              onSubmit={handleSave}
              className="space-y-3 rounded-2xl border p-4"
              style={{ backgroundColor: "var(--g-surface-soft)", borderColor: "var(--g-border)" }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-xs font-bold">
                  <span>Character Name</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Dr. Gurilai"
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: "var(--g-input-bg)",
                      borderColor: "var(--g-border)",
                      color: "var(--g-text)",
                    }}
                  />
                </label>

                <label className="block space-y-1 text-xs font-bold">
                  <span>Link to Predefined Agent</span>
                  <select
                    value={linkRoleId}
                    onChange={(e) => setLinkRoleId(e.target.value)}
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: "var(--g-select-bg)",
                      borderColor: "var(--g-border)",
                      color: "var(--g-text)",
                    }}
                  >
                    <option value="">No agent link (library only)</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.profession})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition disabled:opacity-50"
                style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>Save Character Snapshot</span>
              </button>
            </form>
          )}

          {/* Filter + Import bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(["all", "base", "admin", "user"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className="rounded-xl border px-3 py-1.5 text-xs font-bold capitalize transition"
                  style={{
                    backgroundColor: filterCategory === cat ? "var(--g-accent-soft)" : "var(--g-surface-soft)",
                    borderColor: filterCategory === cat ? "var(--g-border-strong)" : "var(--g-border)",
                    color: filterCategory === cat ? "var(--g-text)" : "var(--g-text-muted)",
                  }}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition"
                style={{
                  backgroundColor: "var(--g-surface-soft)",
                  borderColor: "var(--g-border)",
                }}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import JSON</span>
              </button>
            </div>
          </div>

          {expandedHistory && (
            <div
              className="rounded-2xl border p-4 space-y-2"
              style={{ backgroundColor: "var(--g-surface-soft)", borderColor: "var(--g-border-strong)" }}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold">
                  Version History — {expandedHistory.name} (Current: v{expandedHistory.version})
                </h3>
                <button
                  type="button"
                  onClick={() => setExpandedHistory(null)}
                  className="text-xs font-bold underline"
                >
                  Close
                </button>
              </div>
              {expandedHistory.versionHistory.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--g-text-muted)" }}>
                  No earlier versions saved yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {expandedHistory.versionHistory.map((v) => (
                    <div
                      key={v.version}
                      className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs"
                      style={{ borderColor: "var(--g-border)", backgroundColor: "var(--g-surface)" }}
                    >
                      <div>
                        <span className="font-bold">v{v.version}</span>
                        {v.note && <span className="ml-2 opacity-75">{v.note}</span>}
                        <span className="ml-2 opacity-60">
                          {new Date(v.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestoreVersion(expandedHistory.id, v.version)}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold"
                        style={{ borderColor: "var(--g-border-strong)", color: "var(--g-accent-ink)" }}
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Restore</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-8 text-xs">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading characters...
            </div>
          ) : filtered.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed p-6 text-center text-xs"
              style={{ borderColor: "var(--g-border)", color: "var(--g-text-muted)" }}
            >
              No saved characters match this filter yet.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filtered.map((item) => {
                const linkedRole = roles.find((r) => r.id === item.linkedRoleId);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-2.5 rounded-2xl border p-3"
                    style={{ backgroundColor: "var(--g-surface-soft)", borderColor: "var(--g-border)" }}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border bg-slate-950/60"
                        style={{ borderColor: "var(--g-border)" }}
                      >
                        {item.thumbnailDataUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.thumbnailDataUrl}
                            alt={item.name}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <div className="grid h-full w-full place-items-center text-lg">🦍</div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-extrabold">{item.name}</p>
                          <span
                            className="rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase"
                            style={{ borderColor: "var(--g-border-strong)", color: "var(--g-accent-ink)" }}
                          >
                            {item.category}
                          </span>
                        </div>
                        <p className="text-[11px]" style={{ color: "var(--g-text-muted)" }}>
                          v{item.version} · {item.outfitName || "Base"} · {item.accessoryCount} acc · {item.objectCount} obj
                        </p>
                        {linkedRole && (
                          <p className="mt-0.5 text-[11px] font-bold" style={{ color: "var(--g-accent-ink)" }}>
                            Linked to: {linkedRole.name}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleLoad(item.id)}
                        className="rounded-lg px-2.5 py-1 text-[11px] font-bold"
                        style={{ backgroundColor: "var(--g-cta-bg)", color: "var(--g-cta-text)" }}
                      >
                        Load into Studio
                      </button>

                      {selectedRoleId && item.category !== "base" && (
                        <button
                          type="button"
                          onClick={() => void handleLinkToRole(item.id, selectedRoleId)}
                          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
                          style={{ borderColor: "var(--g-border-strong)" }}
                        >
                          <Link2 className="h-3 w-3" />
                          <span>Link</span>
                        </button>
                      )}

                      {item.versionCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleOpenHistory(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
                          style={{ borderColor: "var(--g-border)" }}
                        >
                          <History className="h-3 w-3" />
                          <span>History ({item.versionCount})</span>
                        </button>
                      )}

                      <a
                        href={`/api/characters/${encodeURIComponent(item.id)}/export`}
                        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
                        style={{ borderColor: "var(--g-border)" }}
                      >
                        <Download className="h-3 w-3" />
                      </a>

                      {item.category !== "base" && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold text-rose-400"
                          style={{ borderColor: "var(--g-border)" }}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
