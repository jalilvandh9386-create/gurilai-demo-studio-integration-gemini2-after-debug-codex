"use client";

import { useRef, useEffect, useMemo, useState, type ReactNode } from "react";
import type {
  AccessoryId,
  OutfitId,
  Personality,
  Profession,
  RoleConfig,
} from "@/lib/gorilai/types";
import { cloneRole, useRoles } from "@/lib/gorilai/roles/store";
import {
  GREETING_LIMIT,
  createRoleDraft,
  getProfessionMeta,
  PRESET_ROLES,
  PROFESSION_LIST,
} from "@/lib/gorilai/roles/presets";
import {
  buildPersonalityDirectives,
  PERSONALITY_TRAITS,
} from "@/lib/gorilai/chat/personality";
import { ACCESSORY_LIST } from "@/lib/gorilai/character/accessories";
import { OUTFIT_LIST } from "@/lib/gorilai/character/outfits";
import { GorillaPortrait } from "./GorillaPortrait";
import { FittingRoomPreview } from "./FittingRoomPreview";
import { WardrobeItemThumb } from "./WardrobeItemThumb";
import { resumeIslandAudio, startIslandSound } from "@/lib/gorilai/audio/soundEngine";
import { MobileBottomDock, SeaScenery } from "./MobileBottomDock";
import { useOceanWave } from "./OceanWaveTransition";
import { TraitIcon } from "./AnimatedIcons";
import type { UnifiedCharacterSummary } from "@/lib/gorilai/characters/types";
import { UserCharacterCreatorModal } from "./UserCharacterCreatorModal";
import {
  Fingerprint,
  Heart,
  ScrollText,
  Shirt,
  X,
  Compass,
  Check,
} from "lucide-react";
import "./assistant-admin.css";


function IslandBackdrop() {
  useEffect(() => {
    let stop: (() => void) | undefined;
    const sync = () => {
      if (document.hidden) {
        stop?.();
        stop = undefined;
      } else if (!stop && navigator.userActivation?.hasBeenActive) {
        stop = startIslandSound();
      }
    };
    const activate = () => {
      if (document.hidden) return;
      if (stop) resumeIslandAudio();
      else stop = startIslandSound();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    document.addEventListener("pointerup", activate);
    document.addEventListener("keydown", activate);
    return () => {
      stop?.();
      document.removeEventListener("visibilitychange", sync);
      document.removeEventListener("pointerup", activate);
      document.removeEventListener("keydown", activate);
    };
  }, []);
  return (
    <div className="island-backdrop sea-scenery" aria-hidden="true">
      <SeaScenery />
      <svg className="atlas-islands">
        <use href="/assistant-atlas.svg?v=islands#islands" />
      </svg>
    </div>
  );
}

function Portrait({ role }: { role: RoleConfig }) {
  return <GorillaPortrait role={role} className="map-portrait" />;
}

const landmarks = { "۰۱": Fingerprint, "۰۲": Heart, "۰۳": ScrollText, "۰۴": Shirt };

function AppearanceEditor({ draft, onSourceChange, onSaved, children }: {
  draft: RoleConfig;
  onSourceChange: (preset: boolean) => void;
  onSaved: (summary: UnifiedCharacterSummary) => void;
  children: ReactNode;
}) {
  const [prompt, setPrompt] = useState(false);
  const [started, setStarted] = useState(false);
  const custom = draft.linkedCharacterId && !draft.preferPresetAppearance;
  return (
    <>
      <nav className="wardrobe-tabs" aria-label="روش انتخاب ظاهر">
        <button aria-pressed={prompt} onClick={() => { setStarted(true); setPrompt(true); }}>ساخت گوریل با پرامپت</button>
        <button aria-pressed={!prompt} onClick={() => setPrompt(false)}>لباس و اکسسوری آماده</button>
      </nav>
      {started && (
        <div hidden={!prompt} className="prompt-panel">
          <UserCharacterCreatorModal open role={draft}
            onClose={() => { setStarted(false); setPrompt(false); }}
            onSaved={onSaved}
          />
        </div>
      )}
      <div hidden={prompt} className="wardrobe-layout">
        <FittingRoomPreview draft={draft} />
        <div className="wardrobe-options">
          {draft.linkedCharacterId && (
            <button className="source-toggle" onClick={() => onSourceChange(Boolean(custom))}>
              {custom ? "ظاهر اختصاصی فعال است · استفاده از لباس آماده" : "بازگرداندن ظاهر اختصاصی"}
            </button>
          )}
          {children}
        </div>
      </div>
    </>
  );
}

function EditorSection({ number, title, description, children }: {
  number: keyof typeof landmarks;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const Icon = landmarks[number];
  return (
    <div className="landmark">
      <button type="button" className="map-marker" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        <span className="map-seal"><Icon size={24}/><b>{number}</b></span>
        <span><strong>{title}</strong><small>{description}</small></span>
      </button>
      <dialog ref={dialog} className="map-dialog" data-identity={number === "۰۱"} data-appearance={number === "۰۴"} aria-label={title}>
        <header>
          <Icon size={22} aria-hidden="true"/>
          <h2>{number} · {title}</h2>
          <button aria-label="بستن" onClick={() => dialog.current?.close()}><X size={20}/></button>
        </header>
        <div className="editor-fields">{children}</div>
        <footer>
          <button onClick={() => dialog.current?.close()}><Check size={18}/> انجام شد</button>
        </footer>
      </dialog>
    </div>
  );
}

export function AdminWorkspace({
  requestedRoleId,
}: {
  requestedRoleId?: string;
}) {
  const { navigateWithWave } = useOceanWave();
  const {
    roles,
    activeRole,
    backendSynced,
    syncError,
    upsertRole,
    saveAndActivateRole,
    deleteRole,
    resetPresets,
  } = useRoles();

  const initialTarget = useMemo(() => {
    if (requestedRoleId) {
      const found = roles.find((role) => role.id === requestedRoleId);
      if (found) return found;
    }
    return activeRole;
  }, [requestedRoleId, roles, activeRole]);

  const [selectedId, setSelectedId] = useState<string>(() => initialTarget.id);
  const [editedDraft, setEditedDraft] = useState<RoleConfig | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [professionFilter, setProfessionFilter] = useState<string>("all");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const [view, setView] = useState<"list" | "new" | "edit">(
    requestedRoleId ? "edit" : "list",
  );
  const lastHandledRoleRef = useRef<string | undefined>(requestedRoleId);

  useEffect(() => {
    if (!requestedRoleId) return;
    if (lastHandledRoleRef.current === requestedRoleId && view === "edit") return;
    const match = roles.find((role) => role.id === requestedRoleId);
    if (match) {
      lastHandledRoleRef.current = requestedRoleId;
      queueMicrotask(() => {
        setSelectedId(match.id);
        setEditedDraft(null);
        setView("edit");
      });
    }
  }, [requestedRoleId, roles, view]);

  const selectedSource = useMemo(() => {
    return (
      roles.find((role) => role.id === selectedId) ??
      roles.find((role) => role.id === requestedRoleId) ??
      activeRole
    );
  }, [roles, selectedId, requestedRoleId, activeRole]);

  const draft = editedDraft ?? selectedSource;
  const profession = getProfessionMeta(draft.profession);
  const [newDraftChanged, setNewDraftChanged] = useState(false);
  const isDirty = view === "new" ? newDraftChanged : editedDraft !== null;

  const filteredRoles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roles.filter((role) => {
      if (professionFilter !== "all" && role.profession !== professionFilter) {
        return false;
      }
      if (!q) return true;
      const meta = getProfessionMeta(role.profession);
      return (
        role.name.toLowerCase().includes(q) ||
        role.tagline.toLowerCase().includes(q) ||
        meta.label.toLowerCase().includes(q)
      );
    });
  }, [roles, searchQuery, professionFilter]);

  function mutateDraft(updater: (current: RoleConfig) => RoleConfig) {
    if (view === "new") setNewDraftChanged(true);
    setError(null);
    setEditedDraft((prev) => updater(cloneRole(prev ?? selectedSource)));
    setSaved(null);
    setConfirmDelete(false);
  }

  function setField<K extends keyof RoleConfig>(key: K, value: RoleConfig[K]) {
    mutateDraft((current) => ({ ...current, [key]: value }));
  }

  function updateCharacter(patch: Partial<RoleConfig["character"]>) {
    mutateDraft((current) => ({
      ...current,
      ...(patch.outfit !== undefined && { preferPresetAppearance: true }),
      character: { ...current.character, ...patch },
    }));
  }

  function setPersonality(key: keyof Personality, value: number) {
    mutateDraft((current) => ({
      ...current,
      character: {
        ...current.character,
        personality: { ...current.character.personality, [key]: value },
      },
    }));
  }

  function resetPersonalityToProfession() {
    const defaults = getProfessionMeta(draft.profession).defaultPersonality;
    updateCharacter({ personality: { ...defaults } });
  }

  function selectRole(role: RoleConfig) {
    setSelectedId(role.id);
    setEditedDraft(null);
    setError(null);
    setSaved(null);
    setConfirmDelete(false);
    setConfirmReset(false);
    setView("edit");
    window.scrollTo(0, 0);
  }

  function handleNewRole() {
    const fresh = createRoleDraft();
    setNewDraftChanged(false);
    setConfirmReset(false);
    setSelectedId(fresh.id);
    setEditedDraft(fresh);
    setError(null);
    setSaved(null);
    setConfirmDelete(false);
    setView("new");
    window.scrollTo(0, 0);
  }

  function showLibrary() {
    if (isDirty && !window.confirm("بدون ذخیرهٔ تغییرات به فهرست برگردید؟")) return;
    setView("list");
    setEditedDraft(null);
    setConfirmDelete(false);
    setSaved(null);
    setError(null);
    window.scrollTo(0, 0);
  }

  function handleProfessionChange(next: Profession) {
    const meta = getProfessionMeta(next);
    mutateDraft((current) => ({
      ...current,
      profession: next,
      systemPrompt: meta.defaultPrompt,
      greeting: meta.defaultGreeting,
      tagline: meta.defaultTagline,
      character: {
        ...current.character,
        outfit: meta.defaultOutfit,
        accessories: [...meta.defaultAccessories],
        personality: { ...meta.defaultPersonality },
      },
    }));
    setError(null);
  }

  function toggleAccessory(id: AccessoryId) {
    mutateDraft((current) => {
      const exists = current.character.accessories.includes(id);
      return {
        ...current,
        preferPresetAppearance: true,
        character: {
          ...current.character,
          accessories: exists
            ? current.character.accessories.filter((item) => item !== id)
            : [...current.character.accessories, id],
        },
      };
    });
  }

  function revealError(id: string, message: string) {
    setError(message);
    const field = document.querySelector<HTMLInputElement | HTMLTextAreaElement>("#" + id);
    const section = field?.closest("dialog");
    section?.showModal();
    field?.setCustomValidity(message);
    field?.reportValidity();
    field?.addEventListener("input", () => field.setCustomValidity(""), { once: true });
    field?.focus();
    return null;
  }

  function validate(): RoleConfig | null {
    if (!draft.name.trim()) {
      return revealError("role-name", "نام دستیار را وارد کن.");
    }
    if (draft.systemPrompt.trim().length < 10) {
      return revealError("role-prompt", "دستور سیستم باید حداقل ۱۰ کاراکتر باشد.");
    }
    if (draft.greeting.length > GREETING_LIMIT) {
      return revealError("role-greeting", "پیام خوش‌آمد را به ۱۲۰ کاراکتر یا کمتر کوتاه کن.");
    }
    setError(null);
    return {
      ...cloneRole(draft),
      name: draft.name.trim().slice(0, 80),
      systemPrompt: draft.systemPrompt.trim(),
      greeting: draft.greeting.trim() || profession.defaultGreeting,
      tagline: draft.tagline.trim(),
    };
  }

  function handleSave(): RoleConfig | null {
    const next = validate();
    if (!next) return null;
    const stored = upsertRole(next);
    setSelectedId(stored.id);
    setEditedDraft(null);
    setSaved(view === "new" ? "دستیار جدید ساخته شد." : "تغییرات ذخیره شد.");
    setView("list");
    setSearchQuery("");
    setProfessionFilter("all");
    window.scrollTo(0, 0);
    return stored;
  }

  function handleUseInChat() {
    const next = validate();
    if (!next) return;
    const saved = saveAndActivateRole(next);
    navigateWithWave(`/?role=${encodeURIComponent(saved.id)}`);
  }

  function handleDeleteConfirmed() {
    if (roles.length <= 1) return;
    setSaved(null);
    setView("list");
    const remaining = roles.filter((role) => role.id !== draft.id);
    deleteRole(draft.id);
    setConfirmDelete(false);
    setEditedDraft(null);
    if (remaining[0]) {
      setSelectedId(remaining[0].id);
    }
  }

  function handleResetConfirmed() {
    resetPresets();
    setConfirmReset(false);
    setEditedDraft(null);
    if (PRESET_ROLES[0]) {
      setSelectedId(PRESET_ROLES[0].id);
    }
    setSaved("همه نقش‌ها به حالت پیش‌فرض بازنشانی شدند.");
  }

  const composedPersonalityPreview = useMemo(
    () => buildPersonalityDirectives(draft.character.personality),
    [draft.character.personality],
  );

  const inputStyle = {
    backgroundColor: "var(--g-input-bg)",
    borderColor: "var(--g-border)",
    color: "var(--g-text)",
  };

  return (
    <div className="admin-scope assistant-admin relative z-10 min-h-dvh pb-24" dir="rtl">
      <IslandBackdrop />
      <main className="mx-auto max-w-5xl px-3 pt-5 sm:px-6 sm:pt-9">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
          <h1 className="text-xl font-extrabold sm:text-2xl">
            <Compass size={26} aria-hidden="true" />
            مدیریت دستیارها
          </h1>
        </div>
        <nav className="editor-tabs" aria-label="مدیریت دستیارها">
          <button aria-pressed={view !== "new"} onClick={() => view !== "list" && showLibrary()}>
            دستیارهای ساخته‌شده
          </button>
          <button aria-pressed={view === "new"} onClick={() => {
            if (view === "new") return;
            if (view === "edit" && isDirty && !window.confirm("بدون ذخیرهٔ تغییرات دستیار جدید بسازید؟")) return;
            handleNewRole();
          }}>ساخت دستیار جدید</button>
        </nav>
        {view === "list" ? (
          <section className="mt-5 space-y-4">
            {saved && <p role="status" className="editor-notice">{saved}</p>}
            {syncError && <p role="alert" className="editor-notice text-rose-700">{syncError}</p>}
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,38%)] gap-2 sm:grid-cols-[1fr_220px]">
              <input type="search" aria-label="جستجوی دستیار" placeholder="جستجوی دستیار…" value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)} />
              <select aria-label="فیلتر حرفه" value={professionFilter} onChange={e => setProfessionFilter(e.target.value)}>
                <option value="all">همهٔ حرفه‌ها</option>
                {PROFESSION_LIST.map(meta => <option key={meta.id} value={meta.id}>{meta.label}</option>)}
              </select>
            </div>
            <div className="treasure-map library-map">
              {filteredRoles.map(role => {
                const meta = getProfessionMeta(role.profession);
                return (
                  <article className="assistant-card" key={role.id}>
                    <div className="flex items-center gap-3">
                      <Portrait role={role} />
                      <div className="min-w-0">
                        <h2 className="break-words text-sm font-extrabold">{role.name}</h2>
                        <span className="editor-hint">{meta.icon} {meta.label}{activeRole.id === role.id && " · فعال"}</span>
                      </div>
                    </div>
                    <p className="editor-hint line-clamp-2 flex-1 break-words">{role.tagline}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button className="edit-role" aria-label={"ویرایش " + role.name} onClick={() => selectRole(role)}>ویرایش</button>
                      <button onClick={() => navigateWithWave("/?role=" + encodeURIComponent(role.id))}>گفتگو</button>
                    </div>
                    <span className="card-tropics" aria-hidden="true">
                      <svg viewBox="-56 -110 122 120">
                        <use href="/assistant-atlas.svg#tree" />
                      </svg>
                    </span>
                  </article>
                );
              })}
            </div>
            {!filteredRoles.length && <p className="editor-notice">دستیاری با این مشخصات پیدا نشد.</p>}
            <div className="flex justify-start">

            {confirmReset ? (
              <div
                className="flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 py-1.5 text-xs"
                style={{
                  borderColor: "var(--g-danger-border)",
                  backgroundColor: "var(--g-danger-bg)",
                }}
              >
                <span>بازنشانی؟</span>
                <button
                  type="button"
                  onClick={handleResetConfirmed}
                  className="font-extrabold underline"
                >
                  تأیید
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="opacity-75 hover:opacity-100"
                >
                  لغو
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="tg-btn min-h-[42px] whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-bold"
                style={{
                  borderColor: "var(--g-border)",
                  backgroundColor: "var(--g-surface-muted)",
                  color: "var(--g-text-secondary)",
                }}
              >
                بازنشانی پیش‌فرض‌ها
              </button>
            )}
            </div>
          </section>
        ) : (
          <section className="mt-5 space-y-4" key={selectedId}>
            <div className="treasure-map builder-map">
              <figure className="captain">
                <div className="captain-shore">
                  <Portrait role={draft} />
                  <span className="captain-fruit" aria-hidden="true"><i /><i /><i /></span>
                </div>
                <figcaption>{draft.name || profession.label}</figcaption>
              </figure>
              <div className="map-stops">
                <EditorSection number="۰۱" title="هویت دستیار" description="نام، حرفه، معرفی و پیام خوش‌آمد">
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label
                        className="mb-1.5 block text-xs font-bold"
                        htmlFor="role-name"
                        style={{ color: "var(--g-text-secondary)" }}
                      >
                        نام دستیار
                      </label>
                      <input
                        id="role-name"
                        className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#398DE1]/40"
                        style={inputStyle}
                        value={draft.name}
                        maxLength={80}
                        onChange={(event) => setField("name", event.target.value)}
                        placeholder="مثلاً دستیار پزشکی"
                      />
                    </div>

                    <div>
                      <label
                        className="mb-1.5 block text-xs font-bold"
                        htmlFor="role-profession"
                        style={{ color: "var(--g-text-secondary)" }}
                      >
                        حرفه
                      </label>
                      <select
                        id="role-profession"
                        className="w-full cursor-pointer rounded-xl border px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#398DE1]/40"
                        style={inputStyle}
                        value={draft.profession}
                        onChange={(event) =>
                          handleProfessionChange(event.target.value as Profession)
                        }
                      >
                        {PROFESSION_LIST.map((meta) => (
                          <option key={meta.id} value={meta.id}>
                            {meta.icon} {meta.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        className="mb-1.5 block text-xs font-bold"
                        htmlFor="role-tagline"
                        style={{ color: "var(--g-text-secondary)" }}
                      >
                        شعار کوتاه
                      </label>
                      <input
                        id="role-tagline"
                        className="w-full rounded-xl border px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#398DE1]/40"
                        style={inputStyle}
                        value={draft.tagline}
                        maxLength={140}
                        onChange={(event) => setField("tagline", event.target.value)}
                        placeholder="مثلاً همراه سلامتی تو"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        className="mb-1.5 block text-xs font-bold"
                        htmlFor="role-greeting"
                        style={{ color: "var(--g-text-secondary)" }}
                      >
                        پیام خوش‌آمد ({draft.greeting.length.toLocaleString("fa-IR")} از {GREETING_LIMIT.toLocaleString("fa-IR")} کاراکتر)
                      </label>
                      <textarea
                        id="role-greeting"
                        className="min-h-[76px] w-full resize-y rounded-xl border px-3 py-2.5 text-sm leading-6 outline-none focus:ring-2 focus:ring-[#398DE1]/40"
                        style={inputStyle}
                        value={draft.greeting}
                        maxLength={GREETING_LIMIT}
                        onChange={(event) => setField("greeting", event.target.value)}
                      />
                    </div>
                  </div>
                </EditorSection>
                <EditorSection number="۰۲" title="شخصیت دستیار" description="لحن گفتگو و ویژگی‌های رفتاری">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p
                        className="mt-0.5 text-xs"
                        style={{ color: "var(--g-text-muted)" }}
                      >
                        این درصدها مستقیماً لحن پاسخ‌های هوش مصنوعی و شدت واکنش
                        گوریل را تغییر می‌دهند.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={resetPersonalityToProfession}
                      className="whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:opacity-80"
                      style={{
                        borderColor: "var(--g-border)",
                        backgroundColor: "var(--g-surface-muted)",
                        color: "var(--g-text-secondary)",
                      }}
                    >
                      مقادیر پیش‌فرض حرفه
                    </button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    {PERSONALITY_TRAITS.map((trait) => {
                      const pctValue = Math.round(
                        draft.character.personality[trait.key] * 100,
                      );
                      return (
                        <div
                          key={trait.key}
                          className="border-b pb-3 sm:border-b-0 sm:pb-1"
                          style={{ borderColor: "var(--g-border)" }}
                        >
                          <div className="mb-1.5 flex items-center justify-between">
                            <label
                              className="flex items-center gap-1.5 text-xs font-extrabold"
                              htmlFor={`personality-${trait.key}`}
                            >
                              <TraitIcon trait={trait.key} className="h-4 w-4" />
                              <span>{trait.label}</span>
                            </label>
                            <span
                              className="text-xs font-extrabold tabular-nums"
                              style={{ color: "var(--g-accent-ink)" }}
                            >
                              {pctValue}%
                            </span>
                          </div>
                          <input
                            id={`personality-${trait.key}`}
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={pctValue}
                            onChange={(event) =>
                              setPersonality(
                                trait.key,
                                Number(event.target.value) / 100,
                              )
                            }
                            className="w-full cursor-pointer"
                          />
                          <p
                            className="mt-1 text-[11px] leading-5"
                            style={{ color: "var(--g-text-muted)" }}
                          >
                            {trait.hint}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <details
                    className="mt-4 border-t pt-3"
                    style={{ borderColor: "var(--g-border)" }}
                  >
                    <summary
                      className="cursor-pointer text-xs font-bold"
                      style={{ color: "var(--g-text-secondary)" }}
                    >
                      مشاهده اثر دقیق درصدها بر دستور هوش مصنوعی
                    </summary>
                    <pre
                      className="mt-2.5 whitespace-pre-wrap rounded-xl border p-3 text-[11px] leading-6"
                      style={{
                        borderColor: "var(--g-border)",
                        backgroundColor: "var(--g-surface-muted)",
                        color: "var(--g-text-secondary)",
                      }}
                    >
                      {composedPersonalityPreview}
                    </pre>
                  </details>
                </EditorSection>
                <EditorSection number="۰۳" title="دستور سیستم" description="وظایف و شیوهٔ پاسخ‌گویی دستیار">
                  <label
                    className="mb-1.5 block text-xs font-bold"
                    htmlFor="role-prompt"
                    style={{ color: "var(--g-text-secondary)" }}
                  >
                    دستورالعمل پایه دستیار
                  </label>
                  <textarea
                    id="role-prompt"
                    className="min-h-[136px] w-full resize-y rounded-xl border px-3 py-2.5 text-sm leading-7 outline-none focus:ring-2 focus:ring-[#398DE1]/40"
                    style={inputStyle}
                    value={draft.systemPrompt}
                    maxLength={6000}
                    onChange={(event) =>
                      setField("systemPrompt", event.target.value)
                    }
                  />
                  <p
                    className="mt-2 text-[11px] leading-5"
                    style={{ color: "var(--g-text-muted)" }}
                  >
                    تنظیمات شخصیت بالا بدون جایگزینی دستور سیستم، به شکل خودکار با
                    آن ترکیب و به OpenAI ارسال می‌شوند.
                  </p>
                </EditorSection>
                <EditorSection number="۰۴" title="ظاهر و اکسسوری‌ها" description="ساخت با پرامپت، انتخاب لباس و اکسسوری">
                  <AppearanceEditor draft={draft} onSourceChange={preset => setField("preferPresetAppearance", preset)}
                    onSaved={summary => {
                      mutateDraft(current => ({
                        ...current,
                        linkedCharacterId: summary.id,
                        characterCategory: summary.category,
                        preferPresetAppearance: false,
                      }));
                      setSaved("ظاهر جدید آماده است. برای ثبت آن دستیار را ذخیره کنید.");
                    }}>


                  <p
                    className="mb-2 text-xs font-bold"
                    style={{ color: "var(--g-text-secondary)" }}
                  >
                    پوشش
                  </p>
                  <div className="grid wardrobe-card-grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                    {OUTFIT_LIST.map((outfit) => {
                      const selected =
                        (!draft.linkedCharacterId || draft.preferPresetAppearance) &&
                        draft.character.outfit === outfit.id;
                      return (
                        <button
                          key={outfit.id}
                          aria-pressed={selected}
                          type="button"
                          title={outfit.description}
                          onClick={() =>
                            updateCharacter({ outfit: outfit.id as OutfitId })
                          }
                          className="wardrobe-item-card group relative flex flex-col items-center gap-2 rounded-2xl border p-2.5 text-center transition-transform duration-150 hover:-translate-y-0.5"
                        >
                          {selected && (
                            <span className="wardrobe-item-check" aria-hidden="true">
                              <Check size={12} />
                            </span>
                          )}
                          <WardrobeItemThumb
                            kind="outfit"
                            itemId={outfit.id}
                            label={outfit.label}
                          />
                          <span className="wardrobe-item-name w-full truncate text-xs font-extrabold">
                            {outfit.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <p
                    className="mb-2 mt-5 text-xs font-bold"
                    style={{ color: "var(--g-text-secondary)" }}
                  >
                    اکسسوری‌ها
                  </p>
                  <div className="grid wardrobe-card-grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                    {ACCESSORY_LIST.map((accessory) => {
                      const selected =
                        (!draft.linkedCharacterId || draft.preferPresetAppearance) &&
                        draft.character.accessories.includes(accessory.id);
                      return (
                        <button
                          key={accessory.id}
                          aria-pressed={selected}
                          type="button"
                          title={accessory.description}
                          onClick={() => toggleAccessory(accessory.id)}
                          className="wardrobe-item-card group relative flex flex-col items-center gap-2 rounded-2xl border p-2.5 text-center transition-transform duration-150 hover:-translate-y-0.5"
                        >
                          {selected && (
                            <span className="wardrobe-item-check" aria-hidden="true">
                              <Check size={12} />
                            </span>
                          )}
                          <WardrobeItemThumb
                            kind="accessory"
                            itemId={accessory.id}
                            label={accessory.label}
                          />
                          <span className="wardrobe-item-name w-full truncate text-xs font-extrabold">
                            {accessory.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  </AppearanceEditor>
                </EditorSection>
              </div>
            </div>
            <div
              className="glass-soft flex flex-col gap-3 rounded-2xl border p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:p-4"
              style={{
                backgroundColor: "var(--g-surface-strong)",
                borderColor: "var(--g-border)",
                boxShadow: "var(--g-shadow)",
              }}
            >
              <button
                type="button"
                onClick={handleUseInChat}
                className="tg-btn flex min-h-[44px] w-full items-center justify-center whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-extrabold sm:w-auto sm:px-5"
                style={{
                  backgroundColor: "var(--g-cta-bg)",
                  color: "var(--g-cta-text)",
                }}
              >
                ذخیره و استفاده در گفتگو
              </button>

              <div className="flex flex-wrap gap-2 sm:items-center">
                <button
                  type="button"
                  onClick={() => handleSave()}
                  className="tg-btn flex min-h-[44px] w-full items-center justify-center whitespace-nowrap rounded-xl border px-3.5 py-2.5 text-xs font-extrabold sm:w-auto sm:px-4"
                  style={{
                    borderColor: "var(--g-border-strong)",
                    backgroundColor: "var(--g-surface-soft)",
                    color: "var(--g-text)",
                  }}
                >
                  {view === "new" ? "ساخت دستیار" : "ذخیره تغییرات"}
                </button>

                {view === "edit" && (confirmDelete ? (
                  <div
                    className="col-span-2 flex min-h-[42px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs sm:col-span-1"
                    style={{
                      borderColor: "var(--g-danger-border)",
                      backgroundColor: "var(--g-danger-bg)",
                      color: "#dc2626",
                    }}
                  >
                    <span className="truncate">حذف «{draft.name}»؟</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDeleteConfirmed}
                        className="font-extrabold underline"
                      >
                        حذف قطعی
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="opacity-75 hover:opacity-100"
                      >
                        انصراف
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    disabled={roles.length <= 1}
                    className="tg-btn flex min-h-[42px] w-full items-center justify-center whitespace-nowrap rounded-xl border px-3.5 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
                    style={{
                      borderColor: "var(--g-danger-border)",
                      backgroundColor: "var(--g-danger-bg)",
                      color: "var(--g-danger-text)",
                    }}
                  >
                    حذف دستیار
                  </button>
                ))}
              </div>

              <div
                className="border-t pt-2.5 text-center text-xs font-bold sm:ms-auto sm:border-t-0 sm:pt-0 sm:text-start"
                style={{ borderColor: "var(--g-border)" }}
              >
                {error ? (
                  <span role="alert" style={{ color: "var(--g-danger-text)" }}>{error}</span>
                ) : syncError ? (
                  <span role="alert" style={{ color: "var(--g-danger-text)" }}>{syncError}</span>
                ) : saved ? (
                  <span style={{ color: "var(--g-accent-ink)" }}>{saved}</span>
                ) : isDirty ? (
                  <span style={{ color: "var(--g-text-muted)" }}>
                    تغییرات ذخیره‌نشده
                  </span>
                ) : (
                  <span style={{ color: "var(--g-text-muted)" }}>
                    {backendSynced ? "همگام با دیتابیس MariaDB" : "ذخیره در مرورگر"}
                  </span>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <MobileBottomDock
        ambientPlaying
        ariaLabel="منوی اصلی"
        items={[
          {
            id: "chat",
            label: "گفتگو",
            icon: "chat",
            href: "/",
          },
          {
            id: "room",
            label: "ایجنت روم",
            icon: "room",
            href: "/room",
          },
          {
            id: "use",
            label: "شروع گفتگو",
            icon: "customize",
            destinationId: "chat",
            onClick: view === "list" ? () => navigateWithWave("/") : handleUseInChat,
          },
          { id: "admin", label: "مدیریت دستیارها", icon: "customize", active: true },
        ]}
      />

    </div>
  );
}
