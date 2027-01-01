import { Pixmap, hex, withAlpha } from "./pixmap";
import {
  facePoint,
  torsoPoint,
  HEAD_RX,
  HEAD_RY,
  type Skeleton,
} from "./skeleton";
import type { OutfitDraw } from "./outfits";
import type { AccessoryAsset } from "./accessories";

/**
 * Shared gorilla renderer.
 *
 * One body + one face + one shading language for every role. Outfits and
 * accessories are layered on top of the same skeleton so sleeves, glasses,
 * headphones, books etc. follow the bones automatically.
 */

const P = {
  fur: hex("#26262b"),
  furDark: hex("#17171a"),
  furDeep: hex("#0d0d10"),
  furLight: hex("#36363d"),
  furRim: hex("#4d4d56"),
  skin: hex("#5c5566"),
  skinLight: hex("#6f6678"),
  skinDark: hex("#3b3541"),
  muzzle: hex("#6d6478"),
  brow: hex("#141216"),
  eyeWhite: hex("#f1ebdc"),
  iris: hex("#7a5432"),
  pupil: hex("#120f11"),
  mouth: hex("#1b0e11"),
  tongue: hex("#d87383"),
  teeth: hex("#f5f1e4"),
  tear: hex("#7fc9ff"),
  accent: hex("#a6ff7a"),
  accent2: hex("#ffd166"),
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export interface RenderAssets {
  outfit: OutfitDraw | null;
  accessories: AccessoryAsset[];
}

function drawShadow(p: Pixmap, sk: Skeleton): void {
  const lift = clamp(-sk.pose.bodyY, 0, 20);
  const w = 34 - lift * 0.35;
  p.fillEllipse(sk.hip.x, 178, w, 5.5, hex("#000000", 90 - lift * 2));
}

function drawLeg(p: Pixmap, sk: Skeleton, side: "L" | "R", dark: boolean): void {
  const hip = side === "L" ? sk.hipL : sk.hipR;
  const knee = side === "L" ? sk.kneeL : sk.kneeR;
  const foot = side === "L" ? sk.footL : sk.footR;
  const color = dark ? P.furDark : P.fur;

  p.fillCapsule(hip.x, hip.y, knee.x, knee.y, 10.6, P.furDeep);
  p.fillCapsule(hip.x, hip.y, knee.x, knee.y, 9.3, color);
  p.fillCapsule(knee.x, knee.y, foot.x, foot.y, 9.2, P.furDeep);
  p.fillCapsule(knee.x, knee.y, foot.x, foot.y, 8, color);

  // foot
  const fx = foot.x + (side === "L" ? -1.5 : 1.5);
  p.fillEllipse(fx, foot.y + 3.4, 11.2, 7.1, P.furDeep);
  p.fillEllipse(fx, foot.y + 3.4, 10, 6.2, color);
  p.fillEllipse(fx, foot.y + 4.6, 6.4, 2.6, P.skinDark);
  // toes
  p.fillEllipse(fx - 4.4, foot.y + 5.6, 1.7, 1.4, P.skin);
  p.fillEllipse(fx, foot.y + 6.4, 1.7, 1.4, P.skin);
  p.fillEllipse(fx + 4.4, foot.y + 5.6, 1.7, 1.4, P.skin);
}

function drawArm(
  p: Pixmap,
  sk: Skeleton,
  side: "L" | "R",
  dark: boolean,
): void {
  const shoulder = side === "L" ? sk.shoulderL : sk.shoulderR;
  const elbow = side === "L" ? sk.elbowL : sk.elbowR;
  const hand = side === "L" ? sk.handL : sk.handR;
  const color = dark ? P.furDark : P.fur;

  p.fillEllipse(shoulder.x, shoulder.y, 11.4, 11.4, P.furDeep);
  p.fillEllipse(shoulder.x, shoulder.y, 10.2, 10.2, color);
  p.fillCapsule(shoulder.x, shoulder.y, elbow.x, elbow.y, 10.3, P.furDeep);
  p.fillCapsule(shoulder.x, shoulder.y, elbow.x, elbow.y, 9.1, color);
  p.fillCapsule(elbow.x, elbow.y, hand.x, hand.y, 8.9, P.furDeep);
  p.fillCapsule(elbow.x, elbow.y, hand.x, hand.y, 7.7, color);
  p.fillEllipse(elbow.x, elbow.y, 8.1, 8.1, color);
}

type HandStyle = "fist" | "open" | "middle_finger";

function drawHand(
  p: Pixmap,
  sk: Skeleton,
  side: "L" | "R",
  style: HandStyle = "fist",
): void {
  const hand = side === "L" ? sk.handL : sk.handR;
  const elbow = side === "L" ? sk.elbowL : sk.elbowR;
  const dir = side === "L" ? -1 : 1;

  if (style === "middle_finger") {
    // Extended middle finger pointing upright from a clenched fist
    p.fillCapsule(hand.x, hand.y - 2, hand.x, hand.y - 16, 3.1, P.furDeep);
    p.fillCapsule(hand.x, hand.y - 2, hand.x, hand.y - 16, 2.2, P.skinLight);
    p.fillEllipse(hand.x, hand.y - 15.8, 2.0, 1.8, P.muzzle);
    p.fillRect(hand.x - 1.5, hand.y - 9.5, 3, 1.1, P.skinDark);

    // Clenched fist base + folded adjacent fingers
    p.fillEllipse(hand.x, hand.y + 1, 9.2, 8.6, P.furDeep);
    p.fillEllipse(hand.x, hand.y + 1, 8.2, 7.6, P.fur);
    p.fillEllipse(hand.x, hand.y + 2.2, 6.2, 4.6, P.skin);

    for (const fx of [-4.8, -2.5, 2.5, 4.8]) {
      p.fillEllipse(hand.x + fx, hand.y - 1.6, 2.0, 2.3, P.furDeep);
      p.fillEllipse(hand.x + fx, hand.y - 1.4, 1.5, 1.8, P.skinDark);
    }
    return;
  }

  if (style === "open") {
    // Waving needs a readable open palm, otherwise a raised fist reads as a
    // punch. The palm uses the lighter muzzle tone and the fingers fan out
    // along the forearm direction.
    const elbowAngle = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
    p.fillEllipse(hand.x, hand.y, 8.6, 9.2, P.furDeep);
    p.fillEllipse(hand.x, hand.y, 7.8, 8.4, P.fur);
    p.fillEllipse(hand.x, hand.y, 6.6, 7.4, P.muzzle);
    p.fillEllipse(hand.x, hand.y, 5.1, 5.9, P.skinLight);
    const spreads = [-0.42, -0.14, 0.14, 0.42];
    for (const spread of spreads) {
      const a = elbowAngle + spread;
      const cos = Math.cos(a);
      const sinA = Math.sin(a);
      const rootX = hand.x + cos * 3.2;
      const rootY = hand.y + sinA * 3.2;
      const tipX = hand.x + cos * 10;
      const tipY = hand.y + sinA * 10;
      p.fillCapsule(rootX, rootY, tipX, tipY, 2.4, P.muzzle);
      p.fillEllipse(tipX, tipY, 2.3, 2.3, P.skinLight);
    }
    return;
  }

  p.fillEllipse(hand.x, hand.y, 9.2, 9.6, P.furDeep);
  p.fillEllipse(hand.x, hand.y, 8.2, 8.6, P.fur);
  p.fillEllipse(hand.x, hand.y + 3.2, 5.2, 3.4, P.skin);
  // knuckles
  p.fillEllipse(hand.x - 3.4 * dir, hand.y + 4.2, 1.5, 1.5, P.skinDark);
  p.fillEllipse(hand.x, hand.y + 5, 1.5, 1.5, P.skinDark);
  p.fillEllipse(hand.x + 3.4 * dir, hand.y + 4.2, 1.5, 1.5, P.skinDark);
}

function drawTorso(p: Pixmap, sk: Skeleton): void {
  const c = sk.torsoCenter;
  p.fillRotatedRoundRect(
    c.x,
    c.y,
    sk.torsoW + 3,
    sk.torsoH + 3,
    25,
    sk.torsoAngle,
    P.furDeep,
  );
  p.fillRotatedRoundRect(c.x, c.y, sk.torsoW, sk.torsoH, 24, sk.torsoAngle, P.fur);

  // chest volume / belly highlight
  p.fillRotatedEllipse(
    c.x - 4,
    c.y - 3,
    sk.torsoW * 0.31,
    sk.torsoH * 0.32,
    sk.torsoAngle,
    withAlpha(P.furLight, 150),
  );
  p.fillRotatedEllipse(
    c.x + 5,
    c.y + 12,
    sk.torsoW * 0.3,
    sk.torsoH * 0.2,
    sk.torsoAngle,
    withAlpha(P.furDeep, 120),
  );

  // shoulder caps
  p.fillEllipse(sk.shoulderL.x, sk.shoulderL.y - 1, 10.5, 9.5, P.fur);
  p.fillEllipse(sk.shoulderR.x, sk.shoulderR.y - 1, 10.5, 9.5, P.fur);

  // subtle chest fur strokes
  for (let i = 0; i < 4; i++) {
    const a = torsoPoint(sk, -12 + i * 8, -2);
    p.fillRect(a.x, a.y, 1.4, 4.5, withAlpha(P.furDeep, 90));
  }
}

function drawEars(p: Pixmap, sk: Skeleton): void {
  for (const side of [-1, 1] as const) {
    const ear = facePoint(sk, side * 30.5, 3);
    p.fillEllipse(ear.x, ear.y, 9, 10, P.fur);
    p.fillEllipse(ear.x, ear.y, 5, 6, P.skinDark);
    p.fillEllipse(ear.x - side * 1.2, ear.y - 1.2, 2, 2.6, P.skin);
  }
}

function drawHead(p: Pixmap, sk: Skeleton): void {
  const head = sk.head;
  const angle = sk.headAngle;

  // sagittal crest bump
  const crest = facePoint(sk, 0, -22);
  p.fillRotatedEllipse(crest.x, crest.y, 16.5, 8.5, angle, P.fur);

  // main head
  p.fillRotatedEllipseAA(head.x, head.y, HEAD_RX, HEAD_RY, angle, P.fur);

  // top rim light
  p.fillRotatedEllipse(
    head.x - 8,
    head.y - 14,
    15,
    9,
    angle,
    withAlpha(P.furRim, 60),
  );

  // ears
  drawEars(p, sk);

  // brow ridge belongs to the fur, so it sits *under* the bare face mask
  const ridge = facePoint(sk, 0, -15);
  p.fillRotatedRoundRect(ridge.x, ridge.y, 33, 6.5, 3, angle, P.furDark);

  // bare face mask
  const face = facePoint(sk, 0, 5);
  p.fillRotatedEllipseAA(face.x, face.y, 21.5, 19.5, angle, P.skin);

  // muzzle
  const muzzle = facePoint(sk, 0, 12);
  p.fillRotatedEllipseAA(muzzle.x, muzzle.y, 14.8, 9.8, angle, P.muzzle);
  p.fillRotatedEllipse(
    muzzle.x,
    muzzle.y + 4,
    10,
    4,
    angle,
    withAlpha(P.skinDark, 90),
  );

  drawEyes(p, sk);
  drawBrows(p, sk);

  // nostrils
  for (const side of [-1, 1] as const) {
    const n = facePoint(sk, side * 4.4, 10);
    p.fillEllipse(n.x, n.y, 2.1, 1.5, P.brow);
  }

  drawMouth(p, sk);
}

function drawEyes(p: Pixmap, sk: Skeleton): void {
  const open = clamp(sk.pose.eyeOpen, 0, 1.35);

  for (const side of [-1, 1] as const) {
    const eye = facePoint(sk, side * 10, -4);
    const ry = 4.9 * open;

    if (ry < 1.2) {
      // closed eye: small curved line
      p.fillCapsule(eye.x - 4.4, eye.y, eye.x + 4.4, eye.y + 0.5, 1, P.skinDark);
      continue;
    }

    p.fillEllipse(eye.x, eye.y, 5.2, ry, P.eyeWhite);

    const ix = eye.x + clamp(sk.pose.lookX, -1, 1) * 1.9;
    const iy = eye.y + clamp(sk.pose.lookY, -1, 1) * 1.6 + (1 - clamp(open, 0, 1)) * 1.2;
    p.fillEllipse(ix, iy, 3, Math.min(3.1, ry * 0.8), P.iris);
    p.fillEllipse(ix, iy, 1.8, Math.min(2.1, ry * 0.68), P.pupil);
    p.fillRect(ix - 1.6, iy - 2.2, 1.2, 1.2, hex("#ffffff"));

    // upper lid shadow
    p.fillEllipse(eye.x, eye.y - ry * 0.78, 5, 0.9, withAlpha(P.furDark, 130));
  }
}

function drawBrows(p: Pixmap, sk: Skeleton): void {
  const brow = clamp(sk.pose.brow, -1, 1);

  for (const side of [-1, 1] as const) {
    const inner = facePoint(sk, side * 5.6, -12.4);
    const outer = facePoint(sk, side * 18, -13.4);
    const iy = inner.y + brow * 2.6;
    const oy = outer.y - brow * 2.6;
    p.fillCapsule(inner.x, iy, outer.x, oy, 2.15, P.brow);
  }
}

function drawMouth(p: Pixmap, sk: Skeleton): void {
  const open = clamp(sk.pose.mouthOpen, 0, 1);
  const smile = clamp(sk.pose.smile, -1, 1);
  const tongue = clamp(sk.pose.tongue, 0, 1);

  if (open > 0.3) {
    const my = facePoint(sk, 0, 16.5);
    const ry = 2.2 + open * 5.2;
    p.fillRotatedEllipse(my.x, my.y + 1.2, 8.2, ry, sk.headAngle, P.mouth);

    // upper teeth
    p.fillRotatedRoundRect(
      my.x,
      my.y + 1.2 - ry * 0.58,
      11,
      2,
      1,
      sk.headAngle,
      P.teeth,
    );

    if (tongue > 0.04) {
      if (tongue > 0.55) {
        // Tongue out: starts just under the teeth and hangs over the lower lip.
        const th = ry * 0.85 + 3.4 + tongue * 2.4;
        const ty = my.y + 1.2 - ry * 0.08 + th / 2;
        p.fillRotatedRoundRect(my.x, ty, 6.6, th, 2.6, sk.headAngle, P.tongue);
        p.fillRect(my.x - 0.7, ty - th * 0.15, 1.4, th * 0.5, withAlpha(P.mouth, 70));
      } else {
        // A small tongue stays inside the open mouth.
        p.fillRotatedEllipse(
          my.x,
          my.y + 1.2 + ry * 0.28,
          4.2,
          2 + tongue * 2,
          sk.headAngle,
          P.tongue,
        );
      }
    }
    return;
  }

  // closed mouth: quadratic smile/frown made of pixel capsules
  const steps = 9;
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const dx = -8 + u * 16;
    const control = 16.5 + smile * 4.2;
    const dy = 16.5 * (1 - u) * (1 - u) + control * 2 * u * (1 - u) + 16.5 * u * u;
    const pt = facePoint(sk, dx, dy);
    points.push({ x: pt.x, y: pt.y });
  }
  p.strokePolyline(points, 1.15, P.skinDark);

  // little chin dimple
  const chin = facePoint(sk, 0, 21.5);
  p.fillEllipse(chin.x, chin.y, 1.6, 0.9, withAlpha(P.skinDark, 110));
}

function drawHands(
  p: Pixmap,
  sk: Skeleton,
  rightStyle: HandStyle = "fist",
): void {
  drawHand(p, sk, "L", "fist");
  drawHand(p, sk, "R", rightStyle);
}

const BANANA_OUTLINE = hex("#6b4f12");
const BANANA_PEEL = hex("#ffe14d");
const BANANA_SHADE = hex("#e5b822");
const BANANA_HIGHLIGHT = hex("#fff59d");
const BANANA_FLESH = hex("#fff7d6");
const BANANA_STEM = hex("#5a3e1b");

/**
 * Draws an animated peeled banana held in the right hand, angled toward the
 * gorilla's mouth so biting/chewing aligns cleanly with the skeleton.
 */
function drawBananaProp(p: Pixmap, sk: Skeleton, timeMs: number): void {
  const hand = sk.handR;
  const chewPulse = (Math.sin(timeMs / 145) + 1) / 2;
  const tilt = -0.36 + chewPulse * 0.06;
  const baseX = hand.x - 1;
  const baseY = hand.y - 2;

  // Lower stem & base gripped by the hand
  p.fillRotatedRoundRect(baseX + 2.5, baseY + 5.5, 4.2, 6, 1.4, tilt, BANANA_STEM);

  // Main curved yellow peel body
  const segs = [
    { dx: 1.5, dy: 2.5, rx: 4.5, ry: 5.5 },
    { dx: -0.8, dy: -3.2, rx: 4.6, ry: 6.0 },
    { dx: -3.6, dy: -8.5, rx: 4.1, ry: 5.2 },
  ];
  for (const s of segs) {
    p.fillRotatedEllipse(baseX + s.dx, baseY + s.dy, s.rx + 1.1, s.ry + 1.1, tilt, BANANA_OUTLINE);
  }
  for (const s of segs) {
    p.fillRotatedEllipse(baseX + s.dx, baseY + s.dy, s.rx, s.ry, tilt, BANANA_PEEL);
  }
  // Shading & highlight along banana curve
  p.fillRotatedEllipse(baseX + 0.6, baseY - 2.5, 1.8, 5.2, tilt, BANANA_SHADE);
  p.fillRotatedEllipse(baseX - 2.4, baseY - 5.2, 1.3, 4.4, tilt, BANANA_HIGHLIGHT);

  // Folded-down peel flaps at the top
  p.fillRotatedEllipse(baseX - 7.4, baseY - 8.2, 2.2, 4.4, tilt - 0.65, BANANA_OUTLINE);
  p.fillRotatedEllipse(baseX - 7.4, baseY - 8.2, 1.6, 3.8, tilt - 0.65, BANANA_PEEL);
  p.fillRotatedEllipse(baseX + 0.4, baseY - 10.2, 2.2, 4.2, tilt + 0.68, BANANA_OUTLINE);
  p.fillRotatedEllipse(baseX + 0.4, baseY - 10.2, 1.6, 3.6, tilt + 0.68, BANANA_SHADE);

  // Creamy banana tip peeking out toward the gorilla's mouth (shortens slightly on bite)
  const tipLift = chewPulse * 1.4;
  p.fillRotatedRoundRect(
    baseX - 5.2,
    baseY - 14.2 + tipLift,
    5.8,
    7.4,
    2.4,
    tilt - 0.1,
    BANANA_OUTLINE,
  );
  p.fillRotatedRoundRect(
    baseX - 5.2,
    baseY - 14.2 + tipLift,
    4.4,
    6.0,
    1.9,
    tilt - 0.1,
    BANANA_FLESH,
  );

  // Re-draw fingers across the banana grip so the hand holds it naturally
  p.fillEllipse(hand.x - 1.5, hand.y + 1.2, 4.8, 3.4, P.skin);
  p.fillEllipse(hand.x + 1.8, hand.y + 2.4, 2.2, 2.0, P.skinDark);
}

// --- Effects -------------------------------------------------------------

function heart(p: Pixmap, x: number, y: number, color: number): void {
  p.fillEllipse(x - 1.7, y, 2.1, 1.7, color);
  p.fillEllipse(x + 1.7, y, 2.1, 1.7, color);
  p.fillPolygon(
    [
      { x: x - 3.4, y: y + 0.7 },
      { x: x + 3.4, y: y + 0.7 },
      { x, y: y + 4.2 },
    ],
    color,
  );
}

function sparkle(p: Pixmap, x: number, y: number, color: number): void {
  p.fillRect(x - 0.8, y - 3.6, 1.6, 7.2, color);
  p.fillRect(x - 3.6, y - 0.8, 7.2, 1.6, color);
}

function musicNote(p: Pixmap, x: number, y: number, color: number): void {
  p.fillEllipse(x, y, 2.5, 2.1, color);
  p.fillRect(x + 1.9, y - 6, 1.5, 6.2, color);
  p.fillRect(x + 2.6, y - 6, 2.6, 1.5, color);
}

function puff(p: Pixmap, x: number, y: number, r: number, color: number): void {
  p.fillEllipse(x, y, r, r, color);
}

function drawEffects(
  p: Pixmap,
  sk: Skeleton,
  animationId: string,
  timeMs: number,
): void {
  const t = (timeMs % 3000) / 3000;
  const head = sk.head;
  const neckY = sk.neck.y;

  switch (animationId) {
    case "thinking": {
      for (let i = 0; i < 3; i++) {
        const phase = (t * 2 + i * 0.22) % 1;
        const alpha = Math.round((1 - phase) * 230);
        const bx = head.x + 20 + i * 6.5;
        const by = head.y - 33 - phase * 9 - i * 2;
        p.fillEllipse(bx, by, 1.8 + i * 0.4, 1.8 + i * 0.4, withAlpha(P.accent, alpha));
      }
      break;
    }
    case "listening": {
      const pulse = (Math.sin(timeMs / 160) + 1) / 2;
      for (let i = 0; i < 3; i++) {
        const alpha = Math.round((0.35 + pulse * 0.6) * (200 - i * 40));
        const ex = head.x + 38 + i * 3.5;
        const ey = head.y - 4 + i * 1.5;
        p.fillRect(ex, ey - 4 - i, 1.3, 8 + i * 2, withAlpha(P.accent, alpha));
      }
      break;
    }
    case "sad": {
      const phase = (t * 3) % 1;
      const tear = facePoint(sk, -12, 1 + phase * 16);
      p.fillEllipse(tear.x, tear.y, 1.7, 2.6, withAlpha(P.tear, Math.round(240 * (1 - phase))));
      if (phase > 0.5) {
        const tear2 = facePoint(sk, 12, 1 + (phase - 0.5) * 20);
        p.fillEllipse(tear2.x, tear2.y, 1.4, 2.2, withAlpha(P.tear, Math.round(200 * (1 - phase))));
      }
      break;
    }
    case "happy": {
      const phase = (t * 2) % 1;
      heart(p, head.x + 24, head.y - 30 - phase * 18, withAlpha(hex("#ff7e9a"), Math.round(230 * (1 - phase))));
      heart(p, head.x - 26, head.y - 22 - ((phase + 0.35) % 1) * 16, withAlpha(hex("#ff9aae"), Math.round(190 * (1 - phase))));
      sparkle(p, head.x + 33, head.y - 6, withAlpha(P.accent2, 200));
      break;
    }
    case "dance": {
      const phase = (t + 0.1) % 1;
      musicNote(p, head.x + 26 + Math.sin(t * 6.28) * 4, head.y - 30 - phase * 22, withAlpha(P.accent, Math.round(230 * (1 - phase))));
      musicNote(p, head.x - 30 - Math.sin(t * 6.28) * 3, head.y - 20 - ((phase + 0.4) % 1) * 20, withAlpha(P.accent2, 200));
      sparkle(p, head.x + 36, head.y + 8, withAlpha(P.accent, 170));
      break;
    }
    case "laughing": {
      const bounce = Math.abs(Math.sin(timeMs / 120)) * 3;
      p.fillRect(head.x + 22, neckY - 12 - bounce, 1.3, 3.4, withAlpha(P.accent2, 150));
      p.fillRect(head.x + 26, neckY - 9 - bounce, 1.3, 2.6, withAlpha(P.accent2, 120));
      sparkle(p, head.x - 26, head.y - 26, withAlpha(P.accent2, 160));
      break;
    }
    case "angry": {
      const pulse = (Math.sin(timeMs / 150) + 1) / 2;
      puff(p, head.x + 30, head.y - 20, 3.4 + pulse * 1.4, withAlpha(hex("#ff6b5e"), 140));
      puff(p, head.x + 35, head.y - 26, 2.4 + pulse, withAlpha(hex("#ff8b6b"), 110));
      puff(p, head.x - 31, head.y - 18, 3 + pulse, withAlpha(hex("#ff6b5e"), 120));
      break;
    }
    case "middle_finger": {
      const pulse = (Math.sin(timeMs / 120) + 1) / 2;
      const crimson = withAlpha(hex("#ff4d4d"), Math.round(180 + pulse * 60));
      // Anger cross-mark near temple + crimson steam puffs
      const vx = head.x - 19;
      const vy = head.y - 24;
      p.fillRect(vx - 3.5, vy - 1.2, 3, 1.4, crimson);
      p.fillRect(vx - 1.2, vy - 3.5, 1.4, 3, crimson);
      p.fillRect(vx + 1, vy - 1.2, 3, 1.4, crimson);
      p.fillRect(vx - 1.2, vy + 1, 1.4, 3, crimson);
      puff(p, head.x - 32, head.y - 18, 3.2 + pulse * 1.2, withAlpha(hex("#ff6b5e"), 150));
      puff(p, head.x + 28, head.y - 22, 2.8 + pulse, withAlpha(hex("#ff5757"), 145));
      break;
    }
    case "surprised": {
      const y = head.y - 34;
      p.fillRotatedRoundRect(head.x + 27.7, y + 4, 3.4, 8, 1.4, 0, withAlpha(P.accent2, 235));
      p.fillEllipse(head.x + 27.7, y + 11.4, 1.9, 1.9, withAlpha(P.accent2, 235));
      break;
    }
    case "waving": {
      const hand = sk.handR;
      const flick = Math.sin(timeMs / 110) * 2.2;
      for (let i = 0; i < 3; i++) {
        p.fillRect(hand.x + 10 + i * 3.4, hand.y - 8 + i * 4 + flick, 1.3, 3.6, withAlpha(P.accent, 160 - i * 35));
      }
      break;
    }
    case "tongue_out": {
      sparkle(p, head.x + 28, head.y - 24, withAlpha(P.accent, 190));
      sparkle(p, head.x - 27, head.y - 14, withAlpha(P.accent2, 150));
      break;
    }
    case "eating_banana": {
      const phase = (t * 2.5) % 1;
      const alpha = Math.round(210 * (1 - phase));
      sparkle(p, head.x + 26, head.y - 18 - phase * 10, withAlpha(P.accent2, alpha));
      p.fillEllipse(
        head.x - 24,
        head.y - 10 - ((phase + 0.4) % 1) * 9,
        1.7,
        1.7,
        withAlpha(BANANA_PEEL, Math.round(200 * (1 - ((phase + 0.4) % 1)))),
      );
      break;
    }
    case "kiss_heart": {
      // Warm rosy cheek blush
      const blushL = facePoint(sk, -14.5, 6.8);
      const blushR = facePoint(sk, 14.5, 6.8);
      const blushColor = withAlpha(hex("#ff6b8b"), 145);
      p.fillEllipse(blushL.x, blushL.y, 4.2, 2.3, blushColor);
      p.fillEllipse(blushR.x, blushR.y, 4.2, 2.3, blushColor);

      // Stream of floating hearts & sparkles drifting out from the blown kiss
      const originX = (sk.handR.x + head.x + 18) * 0.5;
      const originY = (sk.handR.y + head.y) * 0.5;
      const heartColors = [hex("#ff3b6b"), hex("#ff6b93"), hex("#ff99b8")];
      for (let i = 0; i < 5; i++) {
        const phase = (t * 1.8 + i * 0.2) % 1;
        const driftX = originX + 10 + phase * 32 + Math.sin(phase * 6.28 + i) * 4;
        const driftY = originY - 4 - phase * 36 - i * 3;
        const alpha = Math.round(245 * (1 - phase * 0.85));
        heart(p, driftX, driftY, withAlpha(heartColors[i % heartColors.length], alpha));
      }
      sparkle(p, originX + 26, originY - 22, withAlpha(hex("#ffd166"), 220));
      sparkle(p, head.x - 24, head.y - 20, withAlpha(hex("#ff99b8"), 200));
      break;
    }
    default:
      break;
  }
}

function drawGorilla(
  p: Pixmap,
  sk: Skeleton,
  assets: RenderAssets,
  animationId: string,
  timeMs: number,
): void {
  drawShadow(p, sk);
  drawLeg(p, sk, "L", true);
  drawLeg(p, sk, "R", false);
  drawTorso(p, sk);
  drawArm(p, sk, "L", true);
  drawArm(p, sk, "R", false);

  // Garments go over the body but *behind* the head so a high collar can never
  // cover the muzzle. Sleeves are painted after the head so a raised arm stays
  // visible during waving / surprise.
  if (assets.outfit) assets.outfit(p, sk, "body");

  for (const accessory of assets.accessories) {
    if (accessory.layer === "back") accessory.draw(p, sk);
  }

  drawHead(p, sk);

  // Raised arms have to pass in front of the head. The same is true when a
  // hand rests on the face (thinking / listening): without this second pass the
  // hand floats in front of the muzzle with its forearm hidden behind the head.
  const shoulderY = sk.shoulderCenter.y;
  const overlapsHead = (x: number, y: number) => {
    const dx = (x - sk.head.x) / (HEAD_RX + 5);
    const dy = (y - sk.head.y) / (HEAD_RY + 5);
    return dx * dx + dy * dy < 1;
  };
  if (sk.handL.y < shoulderY - 8 || overlapsHead(sk.handL.x, sk.handL.y)) {
    drawArm(p, sk, "L", true);
  }
  if (
    sk.handR.y < shoulderY - 8 ||
    overlapsHead(sk.handR.x, sk.handR.y) ||
    animationId === "eating_banana" ||
    animationId === "kiss_heart" ||
    animationId === "middle_finger"
  ) {
    drawArm(p, sk, "R", false);
  }

  if (assets.outfit) assets.outfit(p, sk, "sleeves");

  const rightHandStyle: HandStyle =
    animationId === "waving" || animationId === "kiss_heart"
      ? "open"
      : animationId === "middle_finger"
        ? "middle_finger"
        : "fist";
  drawHands(p, sk, rightHandStyle);

  if (animationId === "eating_banana") {
    drawBananaProp(p, sk, timeMs);
  }

  for (const accessory of assets.accessories) {
    if (accessory.layer === "front") accessory.draw(p, sk);
  }

  drawEffects(p, sk, animationId, timeMs);
}

export function renderCharacter(
  p: Pixmap,
  sk: Skeleton,
  assets: RenderAssets,
  animationId: string,
  timeMs: number,
): void {
  p.clear();
  drawGorilla(p, sk, assets, animationId, timeMs);
}

export const GORILLA_PALETTE = P;
