"use client";
import { Cpu } from 'lucide-react';
import { useEffect, useState } from 'react';
import { OPENAI_MODEL_PRESETS } from './usageMetrics';

interface ModelSelectorProps {
  value: string;
  onChange: (model: string) => void;
  defaultModel?: string;
  accent?: 'sky' | 'emerald' | 'amber' | 'indigo' | 'fuchsia' | 'violet';
  compact?: boolean;
}

const ACCENT_RING: Record<NonNullable<ModelSelectorProps['accent']>, string> = {
  sky: 'focus:border-sky-500',
  emerald: 'focus:border-emerald-500',
  amber: 'focus:border-amber-500',
  indigo: 'focus:border-indigo-500',
  fuchsia: 'focus:border-fuchsia-500',
  violet: 'focus:border-violet-500',
};

let cachedLiveModels: string[] | null = null;

export function ModelSelector({
  value,
  onChange,
  defaultModel,
  accent = 'sky',
  compact = false,
}: ModelSelectorProps) {
  const [customDraft, setCustomDraft] = useState(false);
  const [liveModels, setLiveModels] = useState<string[]>(cachedLiveModels ?? []);

  useEffect(() => {
    if (cachedLiveModels) return;
    let cancelled = false;
    fetch('/api/models')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { openaiModels?: string[]; geminiModels?: string[] } | null) => {
        if (!data || cancelled) return;
        const merged = [
          ...(Array.isArray(data.openaiModels) ? data.openaiModels : []).filter(
            (id) => !/-healthcare$|-\d{4}-\d{2}-\d{2}$/i.test(id)
          ),
          ...(Array.isArray(data.geminiModels) ? data.geminiModels : []),
        ];
        if (merged.length > 0) {
          cachedLiveModels = merged;
          setLiveModels(merged);
        }
      })
      .catch(() => {
        // Preset list remains available
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const options = [...OPENAI_MODEL_PRESETS];
  for (const id of liveModels) {
    if (!options.some((o) => o.id === id)) {
      options.push({ id, label: id });
    }
  }
  if (defaultModel && !options.some((o) => o.id === defaultModel)) {
    options.unshift({ id: defaultModel, label: `${defaultModel} (Env Default)` });
  }
  const activeValue = value || defaultModel || 'gemini-3.5-flash-lite';
  const isKnownPreset = options.some((o) => o.id === activeValue);
  const showCustomInput = customDraft || !isKnownPreset;

  const geminiOptions = options.filter((o) => /^gemini-/i.test(o.id));
  const openaiOptions = options.filter((o) => !/^gemini-/i.test(o.id));

  return (
    <div className="inline-flex items-center gap-1.5">
      <div
        className={`inline-flex items-center gap-1.5 bg-[#0B0F17] border border-slate-700/80 rounded-lg ${
          compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-2 text-xs'
        }`}
        title="Select live AI model used for planning and synthesis"
      >
        <Cpu className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="text-[10px] font-mono uppercase tracking-wide text-slate-400 hidden sm:inline">
          MODEL
        </span>
        {!showCustomInput ? (
          <select
            aria-label="Select AI Model"
            value={activeValue}
            onChange={(e) => {
              if (e.target.value === '__custom__') {
                setCustomDraft(true);
              } else {
                setCustomDraft(false);
                onChange(e.target.value);
              }
            }}
            className={`bg-transparent text-slate-100 font-mono focus:outline-none cursor-pointer ${ACCENT_RING[accent]}`}
          >
            <optgroup label="Google Gemini" className="bg-[#0B0F17] text-sky-400 font-sans font-semibold">
              {geminiOptions.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#0D121C] text-slate-100 font-mono font-normal">
                  {opt.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="OpenAI GPT" className="bg-[#0B0F17] text-amber-400 font-sans font-semibold">
              {openaiOptions.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#0D121C] text-slate-100 font-mono font-normal">
                  {opt.label}
                </option>
              ))}
            </optgroup>
            <option value="__custom__" className="bg-[#0D121C] text-amber-300">
              Custom model ID...
            </option>
          </select>
        ) : (
          <div className="inline-flex items-center gap-1">
            <input
              type="text"
              aria-label="Custom OPENAI_MODEL ID"
              value={activeValue}
              onChange={(e) => onChange(e.target.value)}
              placeholder="e.g. gpt-4o-2024-11-20"
              className={`w-36 bg-[#070B14] border border-slate-700 rounded px-1.5 py-0.5 font-mono text-slate-100 focus:outline-none ${ACCENT_RING[accent]}`}
            />
            <button
              type="button"
              onClick={() => {
                setCustomDraft(false);
                if (!isKnownPreset) {
                  onChange(defaultModel || 'gemini-3.5-flash-lite');
                }
              }}
              className="text-[10px] text-slate-400 hover:text-slate-200 px-1 cursor-pointer"
              title="Back to preset list"
            >
              List
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
