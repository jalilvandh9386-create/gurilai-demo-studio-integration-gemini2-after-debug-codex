import { hex, type Pixmap } from "../../pixmap";
import { facePoint, type Skeleton } from "../../skeleton";

const shell = hex("#23232a");
const shellLight = hex("#35353f");
const pad = hex("#7c6bbd");
const padLight = hex("#a493e6");

/** Over-ear headphones. The band is sampled along the head bone. */
export function draw(p: Pixmap, sk: Skeleton): void {
  const points: { x: number; y: number }[] = [];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const localX = -34 + 68 * u;
    const localY = -30 - Math.sin(u * Math.PI) * 13;
    points.push(facePoint(sk, localX, localY));
  }

  p.strokePolyline(points, 3.6, shell);
  p.strokePolyline(points, 1.8, shellLight);

  for (const side of [-1, 1] as const) {
    const cup = facePoint(sk, side * 33, 2);
    p.fillRotatedRoundRect(cup.x, cup.y, 11, 18, 5, sk.headAngle, shell);
    p.fillRotatedRoundRect(cup.x, cup.y, 7.5, 13.5, 3.6, sk.headAngle, pad);
    p.fillEllipse(cup.x - 1, cup.y - 1, 2, 2.6, padLight);
  }
}
