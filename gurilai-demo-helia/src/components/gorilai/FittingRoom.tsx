import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Activity,
  BookmarkPlus,
  Check,
  Glasses,
  MessageCircle,
  Pencil,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import {
  buildCelShadedGorillaRigTextures,
  buildSilhouetteFittedOutfitLayerTexture,
} from "@gurilai/character-renderer";
import { GURILAI_IDENTITY_SPEC } from "@gurilai/character-core";
import { mapOutfitIdToStudioSpec } from "@/lib/gorilai/characters/engineAdapter";
import { OUTFIT_LIST, OUTFIT_META } from "@/lib/gorilai/character/outfits";
import { ACCESSORY_LIST } from "@/lib/gorilai/character/accessories";
import type { RoleConfig, AccessoryId, OutfitId, Profession } from "@/lib/gorilai/types";
import {
  playDrawerCloseSound,
  playDrawerOpenSound,
  playWardrobeDoorCloseSound,
  playWardrobeDoorOpenSound,
} from "@/lib/gorilai/audio/soundEngine";
import type { GorillaHandle } from "./GorillaStage";

export type Look = Pick<RoleConfig["character"], "outfit" | "fabric" | "accessories">;
export type WardrobeDrawerId = "accessory" | "motion" | "vibe";
export type WardrobeSection = "outfit" | WardrobeDrawerId;
type Props = { role: RoleConfig; stage: RefObject<GorillaHandle | null> };
export type SavedStyle = Look & {
  id?: string;
  roleId?: string;
  name: string;
  image?: string;
  createdAt?: number;
};

const DRAWERS: Array<{ id: WardrobeDrawerId; label: string; Icon: typeof Glasses }> = [
  { id: "accessory", label: "اکسسوری", Icon: Glasses },
  { id: "motion", label: "حرکت", Icon: Activity },
  { id: "vibe", label: "اخلاق", Icon: Sparkles },
];

export const CLOTHES_COLORS = [
  "#ef476f",
  "#ffaf31",
  "#15b89b",
  "#306ae8",
  "#904adc",
  "#263442",
];

const HAND_PROPS: AccessoryId[] = ["book", "calculator", "laptop"];

export function compatible(ids: AccessoryId[], id: AccessoryId) {
  return [...ids.filter((x) => x !== id && !(HAND_PROPS.includes(id) && HAND_PROPS.includes(x))), id];
}

const outfitCanvasCache = new Map<string, HTMLCanvasElement>();
let torso: ReturnType<typeof buildCelShadedGorillaRigTextures>["torso"] | undefined;

export function Shirt({ id, color, image }: { id: OutfitId; color?: string; image?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const layer = mapOutfitIdToStudioSpec(id, "general")?.layers.find((l) => l.slot === "torso");
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, 96, 96);
    if (!layer && !image) return;
    ctx.imageSmoothingEnabled = false;

    if (image) {
      const img = new Image();
      img.onload = () => {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, 96, 96);
      };
      img.src = image;
      return () => {
        img.onload = null;
      };
    }

    const key = `${id}-${color || "default"}`;
    let cached = outfitCanvasCache.get(key);
    if (!cached && layer) {
      torso ??= buildCelShadedGorillaRigTextures(GURILAI_IDENTITY_SPEC).torso;
      const texture = buildSilhouetteFittedOutfitLayerTexture(torso, {
        ...layer,
        primaryColor: color || layer.primaryColor,
      });
      const src = texture.source.resource as HTMLCanvasElement;
      const copy = document.createElement("canvas");
      copy.width = src.width || 96;
      copy.height = src.height || 96;
      const cctx = copy.getContext("2d");
      if (cctx) {
        cctx.imageSmoothingEnabled = false;
        cctx.drawImage(src, 0, 0);
      }
      texture.destroy(true);
      if (outfitCanvasCache.size > 40) outfitCanvasCache.clear();
      outfitCanvasCache.set(key, copy);
      cached = copy;
    }
    if (cached) {
      ctx.drawImage(cached, 0, 0, 96, 96);
    }
  }, [id, color, image]);
  return id === "none" && !image ? (
    <span className="fit-none">∅</span>
  ) : (
    <canvas aria-hidden ref={ref} width={96} height={96} />
  );
}

/**
 * Slim jewel-like outfit color swatch strip placed directly beneath the live gorilla
 * so color changes happen right in view without scrolling.
 */
export function ColorSwatchDock({
  outfit,
  profession,
  fabric,
  onChange,
}: {
  outfit: OutfitId;
  profession: Profession;
  fabric?: string;
  onChange: (value?: string) => void;
}) {
  const original = mapOutfitIdToStudioSpec(outfit, profession)?.layers.find(
    (l) => l.slot === "torso",
  )?.primaryColor;
  if (!original || outfit === "none") return null;

  return (
    <div className="fit-color-dock" role="group" aria-label="تغییر رنگ لباس">
      {CLOTHES_COLORS.map((c) => {
        const active = fabric?.toLowerCase() === c.toLowerCase();
        return (
          <button
            key={c}
            type="button"
            className="fit-color-swatch"
            style={{ backgroundColor: c }}
            aria-label={`رنگ ${c}`}
            aria-pressed={active}
            onClick={() => onChange(c)}
          >
            {active && <Check size={13} strokeWidth={3.2} aria-hidden="true" />}
          </button>
        );
      })}
      <label
        className="fit-color-custom"
        title="رنگ دلخواه"
        style={
          fabric && !CLOTHES_COLORS.some((c) => c.toLowerCase() === fabric.toLowerCase())
            ? { background: fabric }
            : undefined
        }
      >
        <input
          type="color"
          aria-label="رنگ دلخواه"
          value={fabric || original}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {fabric && (
        <button
          type="button"
          className="fit-color-reset"
          aria-label="برگشت به رنگ اصلی لباس"
          title="رنگ اصلی"
          onClick={() => onChange(undefined)}
        >
          <RotateCcw size={13} strokeWidth={2.5} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

function Hanger({
  id,
  selected,
  target,
  choose,
  inspect,
}: {
  id: OutfitId;
  selected: boolean;
  target: RefObject<HTMLDivElement | null>;
  choose: () => void;
  inspect: () => void;
}) {
  const gesture = useRef<{
    x: number;
    y: number;
    timer: number;
    ghost?: HTMLElement;
    button: HTMLButtonElement;
    pointer: number;
  } | null>(null);
  const suppress = useRef(false);

  function clear() {
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    clearTimeout(g.timer);
    g.ghost?.remove();
    g.button.removeAttribute("data-drag");
    if (g.button.hasPointerCapture(g.pointer)) g.button.releasePointerCapture(g.pointer);
    target.current?.removeAttribute("data-drop");
  }

  useEffect(() => () => clear(), [target]); // eslint-disable-line react-hooks/exhaustive-deps

  function isOverTarget(x: number, y: number, pointerType: string) {
    const r = target.current?.getBoundingClientRect();
    if (!r) return false;
    const padX = 36;
    const padY = 30;
    const inRect = (px: number, py: number) =>
      px >= r.left - padX && px <= r.right + padX && py >= r.top - padY && py <= r.bottom + padY;
    // Check both finger position and floating garment position above thumb on touch
    if (inRect(x, y)) return true;
    if (pointerType === "touch" && inRect(x, y - 78)) return true;
    return false;
  }

  return (
    <button
      type="button"
      className={`fit-card${id === "none" ? " is-empty-hanger" : ""}`}
      aria-pressed={selected}
      aria-label={OUTFIT_META[id].label}
      title={OUTFIT_META[id].label}
      draggable={false}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === " " && e.shiftKey) {
          e.preventDefault();
          inspect();
        }
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        clear();
        suppress.current = false;
        const button = e.currentTarget;
        try {
          button.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if browser rejects capture on synthetic events
        }
        gesture.current = {
          button,
          pointer: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          timer: window.setTimeout(() => {
            if (gesture.current && !gesture.current.ghost) {
              suppress.current = true;
              clear();
              inspect();
            }
          }, 680),
        };
      }}
      onPointerMove={(e) => {
        const g = gesture.current;
        if (!g || g.pointer !== e.pointerId) return;
        const dx = e.clientX - g.x;
        const dy = e.clientY - g.y;
        if (!g.ghost) {
          if (Math.hypot(dx, dy) < 6) return;
          suppress.current = true;
          clearTimeout(g.timer);
          const src = g.button.querySelector("canvas");
          const ghost = document.createElement("canvas");
          ghost.width = ghost.height = 96;
          if (src) {
            ghost.getContext("2d")?.drawImage(src, 0, 0);
          } else {
            const gctx = ghost.getContext("2d");
            if (gctx) {
              gctx.strokeStyle = "#f5d08a";
              gctx.lineWidth = 4.5;
              gctx.lineCap = "round";
              gctx.lineJoin = "round";
              gctx.beginPath();
              gctx.moveTo(48, 22);
              gctx.lineTo(18, 54);
              gctx.lineTo(78, 54);
              gctx.closePath();
              gctx.stroke();
            }
          }
          ghost.className = "fit-ghost";
          document.body.append(ghost);
          g.ghost = ghost;
          g.button.dataset.drag = "true";
          target.current?.setAttribute("data-drop", "ready");
        }
        if (e.cancelable) e.preventDefault();
        const over = isOverTarget(e.clientX, e.clientY, e.pointerType);
        const offsetY = e.pointerType === "touch" ? 78 : 48;
        const tilt = over ? 0 : Math.max(-10, Math.min(10, dx * 0.06));
        g.ghost.style.transform = `translate3d(${e.clientX - 43}px, ${e.clientY - offsetY - 43}px, 0) rotate(${tilt}deg)`;
        g.ghost.dataset.over = over ? "yes" : "no";
        target.current?.setAttribute("data-drop", over ? "yes" : "ready");
      }}
      onLostPointerCapture={clear}
      onPointerCancel={clear}
      onPointerUp={(e) => {
        const g = gesture.current;
        const drop = Boolean(g?.ghost && isOverTarget(e.clientX, e.clientY, e.pointerType));
        clear();
        if (drop) choose();
      }}
      onClick={(e) => {
        if (!e.detail || !suppress.current) choose();
      }}
    >
      <span className="fit-hanging-item">
        <span className="fit-hanger" aria-hidden="true">
          <svg viewBox="0 0 64 38">
            <path
              d="M32 15v-3.5c0-3.2 2.2-5.6 5.2-5.6 2.8 0 4.6 1.8 4.6 4.2 0 2.3-1.6 3.9-4.1 4.2"
              fill="none"
              stroke={`url(#hb-${id})`}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M32 14.5 9 29.5c-2.2 1.4-1.2 4.5 1.4 4.5h43.2c2.6 0 3.6-3.1 1.4-4.5L32 14.5z"
              fill={`url(#hw-${id})`}
              stroke="#5c361a"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M13 30h38"
              stroke="#6f4323"
              strokeWidth="1.8"
              strokeLinecap="round"
              opacity=".55"
            />
            <defs>
              <linearGradient id={`hb-${id}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#f8e1a2" />
                <stop offset=".5" stopColor="#c99345" />
                <stop offset="1" stopColor="#7a4e1d" />
              </linearGradient>
              <linearGradient id={`hw-${id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#d9a56e" />
                <stop offset=".5" stopColor="#b97f49" />
                <stop offset="1" stopColor="#8e5a2e" />
              </linearGradient>
            </defs>
          </svg>
        </span>
        {id === "none" ? (
          <span className="fit-empty-slot" aria-hidden="true" />
        ) : (
          <span className="fit-garment">
            <Shirt id={id} />
          </span>
        )}
      </span>
      {selected && (
        <b className="fit-equipped-mark" aria-hidden="true">
          <svg viewBox="0 0 16 16">
            <path
              d="M3.5 8.4 6.6 11.4 12.6 4.8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </b>
      )}
    </button>
  );
}

function SavedStylesPanel({
  role,
  look,
  apply,
  stage,
  onRandomize,
  canUndo,
  onUndo,
  onSaveAsGorilla,
  onChatWithSaved,
  onRenameSavedRole,
}: {
  role: RoleConfig;
  look: Look;
  apply: (l: Look) => void;
  stage: Props["stage"];
  onRandomize: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onSaveAsGorilla?: (payload: {
    name: string;
    look: Look;
    image?: string;
    openChat?: boolean;
  }) => RoleConfig;
  onChatWithSaved?: (saved: SavedStyle) => RoleConfig | null;
  onRenameSavedRole?: (roleId: string, name: string) => void;
}) {
  const storageKey = "gurilai.wardrobe.v1";
  const [list, setList] = useState<SavedStyle[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const data = JSON.parse(localStorage.getItem(storageKey) || "[]");
        if (!Array.isArray(data)) throw Error();
        setList(data);
      } catch {
        setStorageError("خواندن استایل‌های ذخیره‌شده ممکن نیست.");
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (composerOpen) {
      inputRef.current?.focus();
    }
  }, [composerOpen]);

  function commit(next: SavedStyle[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setList(next);
      setStorageError(null);
      return true;
    } catch {
      setStorageError("فضای ذخیره‌سازی مرورگر پر است یا در دسترس نیست.");
      return false;
    }
  }

  function handleOpenComposer() {
    const base = role.name?.trim() || "گوریل من";
    setNewName(`${base} ویژه`);
    setFeedback(null);
    setStorageError(null);
    setComposerOpen(true);
  }

  function handleConfirmSave(openChat: boolean) {
    const cleanName = newName.trim().slice(0, 80);
    if (!cleanName) {
      setStorageError("یه اسم کوتاه برای گوریل یا استایلت بنویس.");
      inputRef.current?.focus();
      return;
    }
    let image: string | undefined;
    try {
      image = stage.current?.snapshot?.() || undefined;
    } catch {
      image = undefined;
    }
    const createdRole = onSaveAsGorilla?.({
      name: cleanName,
      look,
      image,
      openChat,
    });
    const entry: SavedStyle = {
      id: `style-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      roleId: createdRole?.id,
      name: cleanName,
      ...look,
      accessories: [...look.accessories],
      image,
      createdAt: Date.now(),
    };
    const ok = commit([entry, ...list]);
    if (ok && !openChat) {
      setComposerOpen(false);
      setNewName("");
      setFeedback(`«${cleanName}» ذخیره شد و به لیست دستیارها اضافه شد!`);
      window.setTimeout(() => setFeedback(null), 3200);
    }
  }

  function handleChatSaved(index: number) {
    const item = list[index];
    if (!item || !onChatWithSaved) return;
    const roleRecord = onChatWithSaved(item);
    if (roleRecord && item.roleId !== roleRecord.id) {
      const updated = list.map((x, j) => (j === index ? { ...x, roleId: roleRecord.id } : x));
      commit(updated);
    }
  }

  function handleRenameSave(index: number) {
    const clean = editingName.trim().slice(0, 80);
    if (!clean) {
      setEditingIndex(null);
      return;
    }
    const targetItem = list[index];
    const updated = list.map((x, j) => (j === index ? { ...x, name: clean } : x));
    if (commit(updated)) {
      if (targetItem?.roleId && onRenameSavedRole) {
        onRenameSavedRole(targetItem.roleId, clean);
      }
      setEditingIndex(null);
    }
  }

  return (
    <div className="fit-styles-panel">
      {/* Compact game toolbar: Save Style + Randomize + Undo */}
      <div className="fit-style-toolbar">
        <button
          type="button"
          className="fit-style-save-btn"
          aria-expanded={composerOpen}
          onClick={() => (composerOpen ? setComposerOpen(false) : handleOpenComposer())}
        >
          <BookmarkPlus size={16} strokeWidth={2.5} aria-hidden="true" />
          <span>ذخیره استایل</span>
        </button>
        <button type="button" className="fit-style-util-btn" onClick={onRandomize}>
          <Shuffle size={15} strokeWidth={2.4} aria-hidden="true" />
          <span>شانسی</span>
        </button>
        {canUndo && (
          <button type="button" className="fit-style-util-btn" onClick={onUndo}>
            <Undo2 size={15} strokeWidth={2.4} aria-hidden="true" />
            <span>برگرد قبلی</span>
          </button>
        )}
      </div>

      {/* Inline Save Style Composer (no blocked browser prompt/alert!) */}
      {composerOpen && (
        <div className="fit-style-composer" role="region" aria-label="ذخیره استایل جدید">
          <div className="fit-style-composer-head">
            <span className="fit-style-composer-preview" aria-hidden="true">
              <Shirt id={look.outfit} color={look.fabric} />
            </span>
            <div className="min-w-0 flex-1">
              <label htmlFor="fit-save-style-name" className="fit-style-composer-label">
                اسم استایل یا گوریل خودت
              </label>
              <input
                ref={inputRef}
                id="fit-save-style-name"
                value={newName}
                maxLength={80}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleConfirmSave(false);
                  } else if (e.key === "Escape") {
                    setComposerOpen(false);
                  }
                }}
                placeholder="مثلاً کاپیتان موز شب"
                className="fit-style-composer-input"
              />
            </div>
          </div>
          <div className="fit-style-composer-actions">
            <button
              type="button"
              className="fit-style-confirm-chat"
              onClick={() => handleConfirmSave(true)}
            >
              <MessageCircle size={15} strokeWidth={2.4} aria-hidden="true" />
              <span>ذخیره و چت</span>
            </button>
            <button
              type="button"
              className="fit-style-confirm-save"
              onClick={() => handleConfirmSave(false)}
            >
              <Check size={15} strokeWidth={2.6} aria-hidden="true" />
              <span>ذخیره</span>
            </button>
            <button
              type="button"
              className="fit-style-cancel"
              onClick={() => setComposerOpen(false)}
              aria-label="بستن"
            >
              <X size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {storageError && (
        <p className="fit-style-feedback is-error" role="alert">
          {storageError}
        </p>
      )}
      {feedback && (
        <p className="fit-style-feedback is-success" role="status">
          {feedback}
        </p>
      )}

      {/* Saved Styles Gallery */}
      {list.length > 0 && (
        <div className="fit-style-gallery">
          <div className="fit-style-gallery-title">استایل‌های ذخیره‌شده من</div>
          <div className="fit-style-grid">
            {list.map((item, i) => {
              const isEditing = editingIndex === i;
              const isConfirmingDelete = confirmDeleteIndex === i;
              return (
                <div key={item.id ?? `${item.name}-${i}`} className="fit-style-card">
                  <button
                    type="button"
                    className="fit-style-card-wear"
                    title={`پوشیدن ${item.name}`}
                    onClick={() =>
                      apply({
                        outfit: item.outfit,
                        fabric: item.fabric,
                        accessories: item.accessories,
                      })
                    }
                  >
                    <span className="fit-style-thumb">
                      <Shirt id={item.outfit} color={item.fabric} image={item.image} />
                      {item.fabric && (
                        <i
                          className="fit-style-color-dot"
                          style={{ backgroundColor: item.fabric }}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </button>

                  {isEditing ? (
                    <div className="fit-style-rename-row">
                      <input
                        value={editingName}
                        maxLength={80}
                        autoFocus
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleRenameSave(i);
                          if (e.key === "Escape") setEditingIndex(null);
                        }}
                        aria-label="نام جدید استایل"
                        className="fit-style-rename-input"
                      />
                      <button
                        type="button"
                        className="fit-style-mini-btn is-ok"
                        aria-label="تأیید نام"
                        onClick={() => handleRenameSave(i)}
                      >
                        <Check size={13} strokeWidth={2.8} />
                      </button>
                    </div>
                  ) : (
                    <div className="fit-style-card-name" title={item.name}>
                      {item.name}
                    </div>
                  )}

                  {isConfirmingDelete ? (
                    <div className="fit-style-confirm-del">
                      <span>حذف؟</span>
                      <button
                        type="button"
                        className="fit-style-del-yes"
                        onClick={() => {
                          commit(list.filter((_, j) => j !== i));
                          setConfirmDeleteIndex(null);
                        }}
                      >
                        بله
                      </button>
                      <button
                        type="button"
                        className="fit-style-del-no"
                        onClick={() => setConfirmDeleteIndex(null)}
                      >
                        نه
                      </button>
                    </div>
                  ) : (
                    <div className="fit-style-card-actions">
                      <button
                        type="button"
                        className="fit-style-chat-btn"
                        onClick={() => handleChatSaved(i)}
                        aria-label={`چت با ${item.name}`}
                      >
                        <MessageCircle size={13} strokeWidth={2.4} aria-hidden="true" />
                        <span>چت</span>
                      </button>
                      <button
                        type="button"
                        className="fit-style-mini-btn"
                        aria-label={`تغییر نام ${item.name}`}
                        title="تغییر نام"
                        onClick={() => {
                          setConfirmDeleteIndex(null);
                          setEditingIndex(i);
                          setEditingName(item.name);
                        }}
                      >
                        <Pencil size={12} strokeWidth={2.4} />
                      </button>
                      <button
                        type="button"
                        className="fit-style-mini-btn is-danger"
                        aria-label={`حذف ${item.name}`}
                        title="حذف"
                        onClick={() => {
                          setEditingIndex(null);
                          setConfirmDeleteIndex(i);
                        }}
                      >
                        <Trash2 size={12} strokeWidth={2.4} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function pick<T,>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

export function Rack({
  role,
  stage,
  target,
  compare,
  apply,
  reduced,
  changing,
  activeSection,
  onSectionChange,
  drawers,
  onSaveAsGorilla,
  onChatWithSaved,
  onRenameSavedRole,
}: Props & {
  target: RefObject<HTMLDivElement | null>;
  compare: (l: Look | null) => void;
  apply: (l: Look, animate?: boolean) => void;
  reduced: boolean;
  changing: boolean;
  activeSection: WardrobeSection;
  onSectionChange: (s: WardrobeSection) => void;
  drawers: Record<WardrobeDrawerId, ReactNode>;
  onSaveAsGorilla?: (payload: {
    name: string;
    look: Look;
    image?: string;
    openChat?: boolean;
  }) => RoleConfig;
  onChatWithSaved?: (saved: SavedStyle) => RoleConfig | null;
  onRenameSavedRole?: (roleId: string, name: string) => void;
}) {
  const { outfit, fabric, accessories } = role.character;
  const current: Look = { outfit, fabric, accessories };
  const [before, undo] = useState<Look | null>(null);
  const [candidate, set] = useState<Look | null>(null);
  const [after, show] = useState(true);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [railMounted, setRailMounted] = useState(false);

  useEffect(() => () => compare(null), [compare]);

  function inspect(l: Look | null) {
    set(l);
    compare(l);
    show(true);
  }

  const openDrawer: WardrobeDrawerId | null = activeSection === "outfit" ? null : activeSection;
  const isUpperOpen = activeSection === "outfit" && doorsOpen;

  function handleUpperDoorClick() {
    if (openDrawer) {
      if (candidate) inspect(null);
      onSectionChange("outfit");
      setRailMounted(true);
      setDoorsOpen(true);
      playWardrobeDoorOpenSound();
      return;
    }
    const next = !doorsOpen;
    if (next) setRailMounted(true);
    setDoorsOpen(next);
    if (!next && candidate) inspect(null);
    if (next) {
      playWardrobeDoorOpenSound();
    } else {
      playWardrobeDoorCloseSound();
    }
  }

  function handleDrawerToggle(id: WardrobeDrawerId) {
    if (candidate) inspect(null);
    if (openDrawer === id) {
      onSectionChange("outfit");
      setDoorsOpen(false);
      playDrawerCloseSound();
      return;
    }
    setDoorsOpen(false);
    onSectionChange(id);
    playDrawerOpenSound();
  }

  function handleRandomize() {
    undo(current);
    const ids = ACCESSORY_LIST.filter(() => Math.random() < 0.4).reduce<AccessoryId[]>(
      (a, x) => compatible(a, x.id),
      [],
    );
    apply({
      outfit: pick(OUTFIT_LIST.filter((x) => x.id !== "none" && x.id !== outfit)).id,
      fabric: pick(CLOTHES_COLORS),
      accessories: ids.length ? ids : ["headphones"],
    });
    if (!reduced) stage.current?.play("happy");
  }

  return (
    <div className="fit-controls">
      <div
        className="armoire"
        data-open={isUpperOpen ? "true" : "false"}
        data-drawer-open={openDrawer ? "true" : "false"}
        data-active-drawer={openDrawer ?? undefined}
        role="region"
        aria-label="کمد لباس"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (openDrawer) {
              e.stopPropagation();
              onSectionChange("outfit");
              setDoorsOpen(false);
              playDrawerCloseSound();
            } else if (isUpperOpen) {
              e.stopPropagation();
              setDoorsOpen(false);
              playWardrobeDoorCloseSound();
            }
          }
        }}
      >
        <div className="armoire-cornice" aria-hidden="true">
          <span className="armoire-cornice-cap" />
          <span className="armoire-cornice-lip" />
        </div>
        <div className="armoire-body">
          <button
            type="button"
            className="armoire-latch-btn"
            aria-label={isUpperOpen ? "بستن درهای کمد" : "باز کردن درهای کمد"}
            title={isUpperOpen ? "بستن درهای کمد" : "باز کردن درهای کمد"}
            aria-expanded={isUpperOpen}
            onClick={handleUpperDoorClick}
          >
            <span className="armoire-latch-knob" aria-hidden="true" />
            <span className="armoire-latch-label">بستن در</span>
          </button>
          <div className="armoire-interior" aria-hidden={!isUpperOpen}>
            <div className="armoire-lights" aria-hidden="true">
              <i />
              <i />
            </div>
            <div className="armoire-rail" inert={!isUpperOpen}>
              {(railMounted || isUpperOpen) &&
                Array.from(
                  { length: Math.ceil(OUTFIT_LIST.length / 4) },
                  (_, row) => OUTFIT_LIST.slice(row * 4, row * 4 + 4),
                ).map((items, row) => (
                  <div key={row} className="armoire-rod-row">
                    <span className="armoire-rod" aria-hidden="true">
                      <i />
                      <i />
                    </span>
                    <div className="armoire-rod-items">
                      {items.map(({ id }) => {
                        const look = { outfit: id, accessories, fabric: undefined };
                        return (
                          <Hanger
                            key={id}
                            id={id}
                            selected={outfit === id}
                            target={target}
                            choose={() => (candidate ? inspect(look) : apply(look))}
                            inspect={() => inspect(look)}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
            <div className="armoire-floor-shadow" aria-hidden="true" />
          </div>
          <div className="armoire-doors" dir="ltr">
            <button
              type="button"
              className="armoire-door armoire-door-left"
              aria-label={isUpperOpen ? "بستن کمد" : "باز کردن کمد لباس"}
              aria-expanded={isUpperOpen}
              onClick={handleUpperDoorClick}
            >
              <span className="armoire-hinge armoire-hinge-top" aria-hidden="true" />
              <span className="armoire-hinge armoire-hinge-bottom" aria-hidden="true" />
              <span className="armoire-panel armoire-panel-top" aria-hidden="true" />
              <span className="armoire-panel armoire-panel-bottom" aria-hidden="true" />
              <span className="armoire-knob" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="armoire-door armoire-door-right"
              aria-label={isUpperOpen ? "بستن کمد" : "باز کردن کمد لباس"}
              aria-expanded={isUpperOpen}
              onClick={handleUpperDoorClick}
            >
              <span className="armoire-hinge armoire-hinge-top" aria-hidden="true" />
              <span className="armoire-hinge armoire-hinge-bottom" aria-hidden="true" />
              <span className="armoire-panel armoire-panel-top" aria-hidden="true" />
              <span className="armoire-panel armoire-panel-bottom" aria-hidden="true" />
              <span className="armoire-knob" aria-hidden="true" />
              <span className="armoire-keyhole" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="armoire-base" role="group" aria-label="کشوهای کمد">
          {DRAWERS.map(({ id, label, Icon }) => {
            const active = openDrawer === id;
            return (
              <button
                key={id}
                type="button"
                className="armoire-drawer-btn"
                aria-expanded={active}
                aria-controls={`armoire-drawer-panel-${id}`}
                data-active={active ? "true" : "false"}
                onClick={() => handleDrawerToggle(id)}
              >
                <span className="armoire-drawer-pull" aria-hidden="true" />
                <span className="armoire-drawer-tag">
                  <Icon size={13} strokeWidth={2.2} aria-hidden="true" />
                  <span>{label}</span>
                </span>
              </button>
            );
          })}
        </div>
        {openDrawer && (
          <div
            key={openDrawer}
            id={`armoire-drawer-panel-${openDrawer}`}
            role="region"
            aria-label={DRAWERS.find((d) => d.id === openDrawer)?.label}
            data-drawer={openDrawer}
            className="armoire-drawer-tray"
          >
            <div className="armoire-drawer-tray-inner">{drawers[openDrawer]}</div>
          </div>
        )}
        <div className="armoire-feet" aria-hidden="true">
          <i />
          <i />
        </div>
        <div className="armoire-ground-shadow" aria-hidden="true" />
      </div>

      {isUpperOpen && candidate && (
        <div className="fit-actions">
          <button
            type="button"
            onClick={() => {
              compare(after ? null : candidate);
              show(!after);
            }}
          >
            {after ? "دیدن لباس قبلی" : "دیدن پیشنهاد"}
          </button>
          <button
            type="button"
            onClick={() => {
              apply(candidate);
              inspect(null);
            }}
          >
            انتخاب این لباس
          </button>
          <button type="button" onClick={() => inspect(null)}>
            بازگشت
          </button>
        </div>
      )}

      {!candidate && (
        <fieldset disabled={changing}>
          <SavedStylesPanel
            role={role}
            look={current}
            apply={apply}
            stage={stage}
            onRandomize={handleRandomize}
            canUndo={!!before}
            onUndo={() => {
              if (!before) return;
              apply(before);
              undo(null);
            }}
            onSaveAsGorilla={onSaveAsGorilla}
            onChatWithSaved={onChatWithSaved}
            onRenameSavedRole={onRenameSavedRole}
          />
        </fieldset>
      )}
    </div>
  );
}

export function Tools({ role, stage }: Props) {
  const [tool, set] = useState<AccessoryId | null>(null);
  const [a, A] = useState("0");
  const [b, B] = useState("0");
  const [op, O] = useState("+");
  const ids = role.character.accessories;
  if (!ids.length) return null;
  return (
    <div className="fit-actions col-span-full">
      {ACCESSORY_LIST.filter((x) => ids.includes(x.id)).map((x) => (
        <button
          type="button"
          key={x.id}
          onClick={() => {
            set(x.id);
            const actions = {
              headphones: "dance",
              book: "think_pose",
              calculator: "think_pose",
              watch: "nod",
              glasses: "wear",
              medical_badge: "nod",
              stethoscope: "ui_scan",
              laptop: "type_laptop",
            } as const;
            stage.current?.dressAction?.(actions[x.id]);
          }}
        >
          اجرای {x.label}
        </button>
      ))}
      {tool && ids.includes(tool) && (
        <output key={tool}>
          {tool === "watch" && new Date().toLocaleTimeString("fa-IR")}
          {tool === "book" &&
            "گوریل یک دانه کاشت. فردا جوانه‌ای دید و سال بعد، زیر سایه‌اش برای دوستانش قصه خواند."}
          {tool === "medical_badge" && role.name}
          {tool === "calculator" && (
            <span dir="ltr">
              <input
                aria-label="عدد اول"
                type="number"
                value={a}
                onChange={(e) => A(e.target.value)}
              />
              <select aria-label="عملگر" value={op} onChange={(e) => O(e.target.value)}>
                {["+", "−", "×", "÷"].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
              <input
                aria-label="عدد دوم"
                type="number"
                value={b}
                onChange={(e) => B(e.target.value)}
              />{" "}
              = {op === "+" ? +a + +b : op === "−" ? +a - +b : op === "×" ? +a * +b : +b ? +a / +b : "—"}
            </span>
          )}
        </output>
      )}
    </div>
  );
}
