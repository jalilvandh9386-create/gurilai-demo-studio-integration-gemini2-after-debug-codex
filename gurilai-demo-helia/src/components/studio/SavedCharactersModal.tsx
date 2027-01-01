"use client";
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import type {
  MotionHistoryRecord,
  SavedCharacterSnapshot,
  SavedCharacterSummary,
  WorkspaceAssetRecord,
} from '@gurilai/shared-types';
import {
  BookmarkPlus,
  Download,
  FolderOpen,
  Loader2,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';

interface SavedCharactersModalProps {
  isOpen: boolean;
  initialMode: 'save' | 'library';
  onClose: () => void;
  character: GurilaiCharacterHandle;
  assets: WorkspaceAssetRecord[];
  motionHistory: MotionHistoryRecord[];
  onLoadSnapshot: (snapshot: SavedCharacterSnapshot) => void;
  onCountChange?: (count: number) => void;
}

export function SavedCharactersModal({
  isOpen,
  initialMode,
  onClose,
  character,
  assets,
  motionHistory,
  onLoadSnapshot,
  onCountChange,
}: SavedCharactersModalProps) {
  const [mode, setMode] = useState<'save' | 'library'>(initialMode);
  const [name, setName] = useState('');
  const [previewThumb, setPreviewThumb] = useState<string | null>(null);
  const [savedList, setSavedList] = useState<SavedCharacterSummary[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchSavedList = useCallback(async () => {
    setIsLoadingList(true);
    setError(null);
    try {
      const res = await fetch('/api/characters', {
        cache: 'no-store',
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not load saved characters.');
      const list = Array.isArray(data?.characters) ? (data.characters as SavedCharacterSummary[]) : [];
      setSavedList(list);
      onCountChange?.(list.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch saved characters.');
    } finally {
      setIsLoadingList(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    if (!isOpen) return;
    const t = window.setTimeout(() => {
      setMode(initialMode);
      setError(null);
      setNotice(null);
      const thumb = character.captureSnapshotDataUrl();
      setPreviewThumb(thumb);
      if (!name.trim()) {
        const defaultName =
          character.state.outfit?.name ||
          character.state.scene?.name ||
          `Gurilai ${new Date().toLocaleDateString()}`;
        setName(defaultName);
      }
      void fetchSavedList();
    }, 0);
    return () => window.clearTimeout(t);
  }, [isOpen, initialMode]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!isOpen) return null;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName || isSaving) return;

    setIsSaving(true);
    setError(null);
    setNotice(null);

    try {
      const st = character.core.getState();
      const thumb = character.captureSnapshotDataUrl() ?? previewThumb ?? undefined;
      const payload = {
        name: trimmedName,
        ...(thumb ? { thumbnailDataUrl: thumb } : {}),
        character: {
          characterId: st.characterId,
          role: st.role,
          outfit: st.outfit,
          accessories: st.accessories,
          objects: st.objects,
          scene: st.scene,
          expression: st.expression,
          facialParams: st.facialParams,
          activeMotionPlan: st.activeMotionPlan,
          activeActionLabel: st.activeActionLabel,
          isPlaying: st.isPlaying,
          isPaused: st.isPaused,
        },
        assets,
        motionHistory,
      };

      const res = await fetch('/api/characters', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not save character.');

      setNotice(`Saved "${trimmedName}" exactly as shown.`);
      setName('');
      await fetchSavedList();
      setMode('library');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save character.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoad = async (id: string) => {
    setLoadingId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      });
      const data = await res.json();
      if (!res.ok || !data?.character) {
        throw new Error(data?.error || 'Could not load saved character.');
      }
      onLoadSnapshot(data.character as SavedCharacterSnapshot);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restore character.');
    } finally {
      setLoadingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not delete saved character.');
      await fetchSavedList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete saved character.');
    } finally {
      setDeletingId(null);
    }
  };

  const st = character.state;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl bg-[#0F1522] border border-slate-700/90 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('save');
                setError(null);
                setNotice(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                mode === 'save'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Save Current</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('library');
                setError(null);
                setNotice(null);
                void fetchSavedList();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                mode === 'library'
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Saved Characters ({savedList.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5">
              {error}
            </div>
          )}
          {notice && (
            <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2.5">
              {notice}
            </div>
          )}

          {mode === 'save' ? (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="w-36 h-36 rounded-xl border border-slate-800 bg-[#0B111E] overflow-hidden shrink-0 flex items-center justify-center">
                  {previewThumb ? (
                    <img
                      src={previewThumb}
                      alt="Character preview"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-[11px] text-slate-500">No preview</span>
                  )}
                </div>

                <div className="flex-1 space-y-3 w-full">
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1.5">
                      Character Name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Astronaut Gorilla, Mechanic..."
                      dir="auto"
                      required
                      maxLength={120}
                      className="w-full rounded-lg bg-[#0B111E] border border-slate-700 focus:border-emerald-400 focus:outline-none px-3 py-2 text-sm text-slate-100"
                    />
                  </div>

                  <div className="text-[11px] text-slate-400 space-y-1 bg-[#0B111E] border border-slate-800/90 rounded-lg p-2.5">
                    <div className="font-semibold text-slate-300">Exact Snapshot Included:</div>
                    <div>Outfit: {st.outfit?.name || 'None'}</div>
                    <div>Background: {st.scene?.name || 'None'}</div>
                    <div>
                      Objects: {st.objects.length} · Accessories: {st.accessories.length}
                    </div>
                    <div>
                      Motion: {st.activeMotionPlan?.summary || st.activeActionLabel} · Expression:{' '}
                      {st.expression}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !name.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Exact Character</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              {isLoadingList ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading saved characters directly from storage...</span>
                </div>
              ) : savedList.length === 0 ? (
                <div className="text-center py-10 text-xs text-slate-400 space-y-2">
                  <p>No characters saved yet.</p>
                  <button
                    type="button"
                    onClick={() => setMode('save')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>Save Current Character</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {savedList.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col rounded-xl border border-slate-800 bg-[#0B111E] overflow-hidden"
                    >
                      <div className="h-32 bg-[#080C15] flex items-center justify-center overflow-hidden border-b border-slate-800/80">
                        {item.thumbnailDataUrl ? (
                          <img
                            src={item.thumbnailDataUrl}
                            alt={item.name}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-600">No preview</span>
                        )}
                      </div>
                      <div className="p-3 space-y-2 flex-1 flex flex-col">
                        <div>
                          <div className="text-xs font-bold text-slate-100 truncate" dir="auto">
                            {item.name}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {new Date(item.updatedAt).toLocaleString()}
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-400 space-y-0.5 flex-1">
                          {item.outfitName && <div className="truncate">Outfit: {item.outfitName}</div>}
                          {item.sceneName && <div className="truncate">BG: {item.sceneName}</div>}
                          <div>
                            {item.objectCount} obj · {item.accessoryCount} acc · {item.expression}
                          </div>
                          {item.motionSummary && (
                            <div className="truncate text-sky-400">Motion: {item.motionSummary}</div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => void handleLoad(item.id)}
                            disabled={loadingId === item.id}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs cursor-pointer"
                          >
                            {loadingId === item.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            <span>Load</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            disabled={deletingId === item.id}
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-700/80 cursor-pointer"
                            title="Delete saved character"
                            aria-label="Delete saved character"
                          >
                            {deletingId === item.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
