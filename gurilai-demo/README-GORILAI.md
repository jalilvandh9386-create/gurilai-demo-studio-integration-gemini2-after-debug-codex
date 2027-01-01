# گوریلای (Gorilai)

A Persian, RTL pixel-art assistant app built around one shared gorilla character.
Every profession reuses the same body, skeleton and renderer; only the outfit,
accessories, personality, system prompt and allowed animations change.

- **Chat + live character:** `/`
- **Role studio (admin):** `/admin`
- **Chat API:** `POST /api/chat`

> Requires Node.js 20+ (built with Next.js 16.3.4 and React 19).

---

## Run it

```bash
cd submagic-fa
npm install
npm run dev
# open http://localhost:3000
```

Production check:

```bash
npm run build
npm run start
```

### Optional AI provider

The app works with **zero API keys** thanks to a deterministic local Persian chat
engine. To use a hosted model instead, set:

```bash
OPENAI_API_KEY=sk-...
# optional:
OPENAI_MODEL=gpt-4o-mini
OPENAI_BASE_URL=https://api.openai.com/v1
```

The route asks the model for strict JSON:

```json
{ "reply": "متن پاسخ", "character": { "emotion": "happy", "animation": "happy", "intensity": 0.8 } }
```

If the request fails, times out (18s), or the model returns unusable data, the
route silently falls back to the local engine — the gorilla still reacts.

---

## What is implemented

- One shared 192×192 software pixel rasterizer (`Pixmap`) rendered to a
  `<canvas width="192" height="192">` with `image-rendering: pixelated`.
- Procedural skeleton with head, torso, arms, legs and face helpers; outfits
  redraw sleeves along the same bones, so clothing follows every pose.
- 13 animations: idle, breathing, blinking, listening, thinking, happy, dance,
  sad, laughing, angry, surprised, waving, tongue out.
- Animation metadata: `duration`, `loop`, `priority`, `transition` and a typed
  `sample(t)` pose function; looped states return to idle automatically.
- Chat replies carry validated `{ emotion, animation, intensity }` metadata.
  Unknown animations/professions are rejected, and the local fallback derives
  metadata without an extra paid call.
- Lazy `import()` per outfit and accessory with module-level promise caching.
- 30 fps `requestAnimationFrame` loop, no per-frame React state updates, and a
  `visibilitychange` pause when the tab is hidden.
- Persian admin studio: profession, system prompt, outfit, accessories,
  personality sliders, allowed-animation toggles, live preview, save/use/delete,
  preset reset.
- Roles persist in `localStorage` (`gorilai.roles.v1`, `gorilai.activeRole.v1`)
  and are re-sanitized on load so hand-edited storage cannot break the renderer.

---

## Structure

```
src/
  app/
    page.tsx                  chat page
    admin/page.tsx            role studio page
    layout.tsx                fa/rtl shell + RoleProvider + Vazirmatn
    globals.css               dark pixel theme, stage grid, chat scrollbar
    api/chat/route.ts         OpenAI (optional) + local fallback
  components/gorilai/
    AppHeader.tsx             shared header, nav, active actions
    GorillaStage.tsx          imperative canvas wrapper (no frame re-render)
    ChatWorkspace.tsx         role switcher, chat, streaming, test panel
    AdminWorkspace.tsx        role editor + live preview(s)
  lib/gorilai/
    types.ts                  RoleConfig, AnimationId, OutfitId, ...
    animation/registry.ts     all animation definitions + metadata
    chat/emotion.ts           emotion→animation map, validation, hold timings
    chat/localEngine.ts       Persian local replies + prompt builder
    roles/presets.ts          profession metadata + 5 preset roles
    roles/store.tsx           RoleProvider / localStorage / CRUD
    character/pixmap.ts       software rasterizer (ellipse, capsule, ...)
    character/skeleton.ts     shared rig + pose interpolation
    character/renderer.ts     shared body/face/effects painting
    character/controller.ts   rAF loop, transitions, lazy assets, visibility
    character/outfits/        metadata + loaders + 4 draw modules
    character/accessories/    metadata + loaders + 8 draw modules
```

### Layers

```
shadow → legs → torso → arms
       → outfit body
       → back accessories (e.g. stethoscope tube)
       → head
       → raised arms (in front of the head)
       → outfit sleeves + cuffs
       → hands
       → front accessories (glasses, headphones, held props)
       → effects (hearts, tears, notes, steam, dots...)
```

Splitting the outfit into `body` and `sleeves` is what keeps a high collar from
covering the muzzle while allowing a raised waving arm to pass in front of the
head.

---

## Role config

`RoleConfig` is the single source of truth for both AI behaviour and appearance:

```ts
interface RoleConfig {
  id: string;
  name: string;
  profession: Profession;          // doctor | accountant | programmer | teacher | ...
  systemPrompt: string;
  character: {
    base: "gorilla";
    outfit: OutfitId;
    accessories: AccessoryId[];
    personality: { energy; humor; friendliness; formality }; // 0..1
  };
  animations: AnimationId[];       // whitelist the AI may trigger
  greeting: string;
  tagline: string;
  isPreset?: boolean;
  createdAt: number;
  updatedAt: number;
}
```

### Add a profession

1. Add an entry to `PROFESSION_META` and `Profession` in
   `roles/presets.ts` / `types.ts` (label, icon, defaults, prompt, greeting,
   suggestions, disclaimer).
2. Add an outfit module under `character/outfits/draw/`, export `draw(p, sk,
   layer)` using `drawGarment` / `drawSleeves`, and register it in
   `outfits/index.ts` (`OUTFIT_META` + `LOADERS`).
3. (Optional) add accessories, register them in `accessories/index.ts`, and
   choose their layer (`"back"` or `"front"`).
4. (Optional) add Persian replies in `chat/localEngine.ts` under `CONTENT`.
5. Add a preset in `roles/presets.ts`; the studio picks it up automatically.

### Add an animation

1. Append the id to `AnimationId` in `types.ts`.
2. Add a definition in `animation/registry.ts` with label, description,
   duration, loop, priority, transition and a `sample(t)` returning a partial
   `Pose`.
3. That's it — the registry drives the test panel, admin toggles, lazy idle
   timings and metadata validation.

Rules used by the controller:

- A higher-priority animation can interrupt a lower-priority one.
- A forced play (test buttons) always wins.
- Non-looping animations return to `idle` when their duration ends.
- The UI schedules idle after a reply with `animationHoldMs(id)`.

---

## How to test animations

### 1. Chat test panel

1. Open `/` and pick a role from the header select.
2. Expand **«تست انیمیشن‌ها (۱۳)»** under the character.
3. Click any label. The status pill shows the animation name and it returns to
   idle on its own.

### 2. Admin live preview

1. Open `/admin`.
2. Select a role, change outfit/accessories/personality.
3. The sticky preview (and the compact floating preview on narrow screens)
   updates immediately without saving.
4. Expand **«پیش‌نمایش انیمیشن»** to play a specific animation.
5. Use **«ذخیره و استفاده در گفتگو»** to make the draft active in chat.

### 3. Chat reactions

Try these messages and watch metadata-driven reactions:

| Message | Expected reaction |
| --- | --- |
| `سلام` | waving |
| `یک جوک بگو` | laughing |
| `برای خواب بهتر چه کنم؟` (doctor) | thinking + medical answer |
| `غمگینم` / `استرس دارم` | sad + careful wording |
| `برقص` | dance |
| `واقعاً؟` | surprised |

Useful checks:

```bash
curl -s http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"یک جوک بگو","role":{"profession":"programmer","character":{"personality":{"energy":0.7,"humor":0.8,"friendliness":0.8,"formality":0.3}}}}'
```

Response header `x-gorilai-source` is `local` or `openai`. Empty messages return
HTTP 400.

To verify validation, include an animation id that is not in
`role.animations`; the server/browser will replace it with a safe fallback
(`idle` / a mapped emotion) instead of executing it.

---

## Performance notes

- Assets are fetched only when a role needs them; promises are cached so
  switching back is instant.
- React is not involved in the animation frame: the controller writes pixels to
  a single 192×192 `ImageData` buffer and calls `putImageData` at 30 fps.
- The loop pauses on `document.visibilitychange` and on unmount.
- Blinking is a cheap overlay state, not an extra animation definition.
- `prefers-reduced-motion` is not yet wired; the character is decorative and can
  be hidden with CSS if needed.

---

## Dependencies

Runtime:

- `next` 16.3.4
- `react` / `react-dom` 19.2.8

Dev/build:

- `typescript`, `@types/*`
- `tailwindcss` v4 + `@tailwindcss/postcss`
- `eslint`, `eslint-config-next`

No animation, canvas or game-engine package is installed: the pixel renderer is
a small in-repo rasterizer. This keeps the bundle tiny and avoids third-party
canvas dependencies.

---

## Known limits

- Roles are stored per browser in `localStorage`; there is no database or auth.
  To make the studio multi-user, replace `roles/store.tsx` with a server-backed
  repository; the rest of the app only needs `RoleConfig`.
- The optional OpenAI call is the only network dependency. Without a key the
  local engine answers.
- The Vazirmatn font is loaded from Google Fonts. If the deployment has no
  outbound access, the app falls back to system sans-serif fonts.
- Pixel art is intentionally drawn in code (no external sprite sheets), so new
  outfits are TypeScript modules rather than image files.
