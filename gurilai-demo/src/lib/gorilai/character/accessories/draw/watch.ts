import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";

const band = hex("#24262b");
const bandLight = hex("#3a3d44");
const face = hex("#d7dee6");
const faceDark = hex("#20262e");

/** Wrist watch on the right forearm, following the forearm bone. */
export function draw(p: Pixmap, sk: Skeleton): void {
  const elbow = sk.elbowR;
  const hand = sk.handR;
  const x = elbow.x + (hand.x - elbow.x) * 0.84;
  const y = elbow.y + (hand.y - elbow.y) * 0.84;
  const angle = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);

  p.fillRotatedRoundRect(x, y, 3, 14, 1.3, angle, band);
  p.fillRotatedRoundRect(x, y, 1.4, 13, 0.6, angle, bandLight);
  p.fillEllipse(x, y, 3.6, 3.6, face);
  p.fillEllipse(x, y, 2.4, 2.4, faceDark);
  p.fillRect(x - 0.5, y - 2.3, 1, 2.6, hex("#9fb5c9"));
}
