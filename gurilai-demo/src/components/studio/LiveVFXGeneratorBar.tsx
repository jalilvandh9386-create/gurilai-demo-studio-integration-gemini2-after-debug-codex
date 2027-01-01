"use client";
import type { GurilaiCharacterHandle } from '@gurilai/character-react';
import type { VFXManifest } from '@gurilai/shared-types';
import { Loader2, Sparkles, Square, Wand2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ModelSelector } from './ModelSelector';

interface LiveVFXGeneratorBarProps {
  character: GurilaiCharacterHandle;
  selectedModel?: string;
  defaultServerModel?: string;
  onSelectModel?: (model: string) => void;
  authToken?: string;
}

const QUICK_VFX_PRESETS = [
  'بارش موز از آسمون',
  'برف و سیب از آسمون',
  'ریختن برگ‌های پاییزی',
  'بارش ستاره طلایی',
  'بارون و رعدوبرق',
  'بارش برف',
  'قلب‌های صورتی',
  'ریختن سکه طلا',
  'حباب‌های رنگی',
];

export function LiveVFXGeneratorBar({
  character,
  selectedModel,
  defaultServerModel = 'gpt-4o-mini',
  onSelectModel,
  authToken,
}: LiveVFXGeneratorBarProps) {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [lastVfxList, setLastVfxList] = useState<VFXManifest[]>([]);
  const [error, setError] = useState<string | null>(null);
  const effectiveModel = selectedModel || defaultServerModel;

  const triggerVfx = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isGenerating) return;
    setIsGenerating(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/vfx', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          prompt: trimmed,
          ...(effectiveModel ? { model: effectiveModel } : {}),
        }),
      });
      const data = (await res.json()) as {
        manifests?: VFXManifest[];
        manifest?: VFXManifest;
        error?: string;
      };
      const list =
        Array.isArray(data.manifests) && data.manifests.length > 0
          ? data.manifests
          : data.manifest
            ? [data.manifest]
            : [];
      if (!res.ok || list.length === 0) {
        throw new Error(data.error || 'Could not generate live VFX');
      }
      setLastVfxList(list);
      for (const fx of list) {
        character.spawnVFX(fx, false);
      }
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Live VFX generation failed');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void triggerVfx(prompt);
  };

  return (
    <div className="bg-[#0B111E] border border-slate-800/90 rounded-xl p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
          <Wand2 className="w-3.5 h-3.5 text-fuchsia-400" />
          <span>Live Custom VFX Generator (AI Pixel Particles)</span>
        </div>
        <div className="flex items-center gap-2">
          {onSelectModel && (
            <ModelSelector
              compact
              value={effectiveModel}
              defaultModel={defaultServerModel}
              accent="fuchsia"
              onChange={onSelectModel}
            />
          )}
          <button
            type="button"
            onClick={() => {
              character.clearVFX();
              setLastVfxList([]);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/80 rounded-md cursor-pointer"
          >
            <Square className="w-2.5 h-2.5 fill-current" />
            <span>Clear FX</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_VFX_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            disabled={isGenerating}
            onClick={() => void triggerVfx(preset)}
            className="text-[11px] px-2 py-0.5 bg-slate-800/80 hover:bg-fuchsia-500/20 hover:text-fuchsia-200 border border-slate-700/70 rounded text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
          >
            {preset}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          dir="auto"
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="هر افکتی می‌خوای بنویس (مثلاً: برف و سیب از آسمون، بارش موز، برگ پاییزی...)"
          className="flex-1 bg-[#070B14] border border-slate-700/80 focus:border-fuchsia-500 focus:outline-none rounded-lg px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
        />
        <button
          type="submit"
          disabled={isGenerating || !prompt.trim()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-fuchsia-500 hover:bg-fuchsia-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-xs rounded-lg transition-colors cursor-pointer shrink-0"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Building FX</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Run Live FX</span>
            </>
          )}
        </button>
      </form>

      {error && (
        <div className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded px-2 py-1">
          {error}
        </div>
      )}

      {lastVfxList.length > 0 && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-0.5">
          <span className="truncate">
            Active FX:{' '}
            <strong className="text-fuchsia-300">
              {lastVfxList.map((f) => f.name).join(' + ')}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => {
              for (const fx of lastVfxList) character.spawnVFX(fx, false);
            }}
            className="text-fuchsia-300 hover:underline shrink-0 cursor-pointer"
          >
            Replay
          </button>
        </div>
      )}
    </div>
  );
}
