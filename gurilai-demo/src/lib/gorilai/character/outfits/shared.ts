import type { Pixmap, Point } from "../pixmap";
import { torsoPoint, type Skeleton } from "../skeleton";

/** A garment is split so sleeves can be painted in front of the head/hands. */
export type OutfitLayer = "body" | "sleeves" | "all";

/** Draw a torso garment that follows the shared torso bone. */
export function drawGarment(
  p: Pixmap,
  sk: Skeleton,
  color: number,
  width = 72,
  height = 56,
  radius = 24,
): void {
  p.fillRotatedRoundRect(
    sk.torsoCenter.x,
    sk.torsoCenter.y,
    width,
    height,
    radius,
    sk.torsoAngle,
    color,
  );
}

/** Fill a torso-local polygon (points are rotated with the torso). */
export function fillTorsoTriangle(
  p: Pixmap,
  sk: Skeleton,
  points: Point[],
  color: number,
): void {
  p.fillPolygon(points.map((pt) => torsoPoint(sk, pt.x, pt.y)), color);
}

export function torsoShape(
  p: Pixmap,
  sk: Skeleton,
  cx: number,
  cy: number,
  width: number,
  height: number,
  radius: number,
  color: number,
): void {
  const pt = torsoPoint(sk, cx, cy);
  p.fillRotatedRoundRect(
    pt.x,
    pt.y,
    width,
    height,
    radius,
    sk.torsoAngle,
    color,
  );
}

function lerp(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Sleeves are re-drawn over the arms along the exact same shoulder→elbow→hand
 * bones, which is what keeps the coat sleeve attached during animations.
 */
export function drawSleeves(
  p: Pixmap,
  sk: Skeleton,
  color: number,
  cuffColor?: number,
  outlineColor?: number,
): void {
  for (const side of ["L", "R"] as const) {
    const shoulder = side === "L" ? sk.shoulderL : sk.shoulderR;
    const elbow = side === "L" ? sk.elbowL : sk.elbowR;
    const hand = side === "L" ? sk.handL : sk.handR;

    // Optional rim: without it a light coat and its light sleeve merge into a
    // single blob, because the garment body already covers the shoulder joint.
    if (outlineColor !== undefined) {
      p.fillEllipse(shoulder.x, shoulder.y, 11.7, 11.3, outlineColor);
      p.fillCapsule(shoulder.x, shoulder.y, elbow.x, elbow.y, 11, outlineColor);
      p.fillEllipse(elbow.x, elbow.y, 9.9, 9.9, outlineColor);
      p.fillCapsule(elbow.x, elbow.y, hand.x, hand.y, 9.7, outlineColor);
    }

    p.fillEllipse(shoulder.x, shoulder.y, 10.2, 9.8, color);
    p.fillCapsule(shoulder.x, shoulder.y, elbow.x, elbow.y, 9.6, color);
    p.fillEllipse(elbow.x, elbow.y, 8.4, 8.4, color);
    p.fillCapsule(elbow.x, elbow.y, hand.x, hand.y, 8.2, color);

    if (cuffColor !== undefined) {
      const cuff = lerp(elbow, hand, 0.72);
      const angle = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
      p.fillRotatedRoundRect(cuff.x, cuff.y, 3.2, 19, 1.2, angle, cuffColor);
    }
  }
}

export function drawElbowPatch(
  p: Pixmap,
  sk: Skeleton,
  side: "L" | "R",
  color: number,
): void {
  const elbow = side === "L" ? sk.elbowL : sk.elbowR;
  const dir = side === "L" ? -1 : 1;
  p.fillEllipse(elbow.x + dir * 2.5, elbow.y, 6.4, 5.4, color);
}
