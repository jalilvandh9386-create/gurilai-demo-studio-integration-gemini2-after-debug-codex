"use client";

import { useState, type FormEvent } from "react";
import { agentsApi } from "@/lib/api/backendClient";
import { createRoleDraft, PROFESSION_LIST, PROFESSION_META } from "@/lib/gorilai/roles/presets";
import { roleToBackendPayload } from "@/lib/gorilai/roles/store";
import type { Profession } from "@/lib/gorilai/types";

const traits = {
  friendliness: "صمیمیت", humor: "شوخ‌طبعی", formality: "رسمیت",
  energy: "انرژی", creativity: "خلاقیت", empathy: "همدلی",
} as const;

export function AdminAddAgent({ token, onCreated }: { token: string; onCreated: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(createRoleDraft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function chooseProfession(id: Profession) {
    const meta = PROFESSION_META[id];
    setDraft({ ...draft, profession: id, systemPrompt: meta.defaultPrompt,
      tagline: meta.defaultTagline, greeting: meta.defaultGreeting,
      character: { ...draft.character, outfit: meta.defaultOutfit,
        accessories: [...meta.defaultAccessories], personality: { ...meta.defaultPersonality } } });
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const agent = { ...draft, name: draft.name.trim(), systemPrompt: draft.systemPrompt.trim(), isPreset: true };
      const result = await agentsApi.upsert(roleToBackendPayload(agent, true), token);
      onCreated(result.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیرهٔ دستیار انجام نشد.");
    } finally {
      setBusy(false);
    }
  }
  const button = "rounded-xl border border-teal-800 bg-teal-800 px-4 py-2 text-sm font-bold text-white hover:bg-teal-900 disabled:opacity-50";
  if (!open) return <button type="button" className={button} onClick={() => {
    setDraft({ ...createRoleDraft(), name: "" }); setError(""); setOpen(true);
  }}>افزودن دستیار</button>;
  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-amber-300 bg-[#fff9e9] p-5 text-slate-900 shadow-xl">
      <h2 className="font-bold">افزودن دستیار</h2>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <label>نام دستیار<input required maxLength={120} value={draft.name}
          onChange={e => setDraft({ ...draft, name: e.target.value })} className="block w-full rounded-xl border border-amber-300 bg-white p-2 text-slate-900" /></label>
        <label>تخصص<select value={draft.profession} className="block w-full rounded-xl border border-amber-300 bg-white p-2 text-slate-900"
          onChange={e => chooseProfession(e.target.value as Profession)}>
          {PROFESSION_LIST.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select></label>
        <label className="sm:col-span-2">نقش و دستورالعمل رفتاری دستیار
          <textarea required maxLength={12000} rows={3} value={draft.systemPrompt}
            onChange={e => setDraft({ ...draft, systemPrompt: e.target.value })} className="block w-full rounded-xl border border-amber-300 bg-white p-2 text-slate-900" />
        </label>
        {(Object.keys(traits) as (keyof typeof traits)[]).map(key => {
          const percent = Math.round(draft.character.personality[key] * 100);
          return <label key={key}>{traits[key]} · {percent.toLocaleString("fa-IR")}٪
            <input type="range" className="block w-full" min={0} max={100} value={percent}
              onChange={e => setDraft({ ...draft, character: { ...draft.character,
                personality: { ...draft.character.personality, [key]: Number(e.target.value) / 100 } } })} />
          </label>;
        })}
      </fieldset>
      {error && <p role="alert" className="font-bold text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy || !draft.name.trim() || !draft.systemPrompt.trim()} className={button}>ذخیره و ساخت ظاهر در استودیو</button>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} className="rounded-xl border border-slate-400 bg-white px-4 py-2 text-sm font-bold text-slate-800">انصراف</button>
      </div>
    </form>
  );
}
