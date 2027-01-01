import { hex, type Pixmap } from "../../pixmap";
import { torsoPoint, type Skeleton } from "../../skeleton";

const card = hex("#f3f5f1");
const cardShade = hex("#d7ddd6");
const cross = hex("#2f8fd0");

/** Medical ID badge clipped to the coat. */
export function draw(p: Pixmap, sk: Skeleton): void {
  const badge = torsoPoint(sk, 14, -6);
  const angle = sk.torsoAngle;

  p.fillRotatedRoundRect(badge.x, badge.y, 9.5, 6.6, 1.4, angle, cardShade);
  p.fillRotatedRoundRect(badge.x, badge.y - 0.6, 9.5, 6.2, 1.4, angle, card);

  const vertical = torsoPoint(sk, 14, -6.6);
  p.fillRotatedRoundRect(vertical.x, vertical.y, 1.7, 4.6, 0.6, angle, cross);
  const horizontal = torsoPoint(sk, 14, -6);
  p.fillRotatedRoundRect(horizontal.x, horizontal.y, 4.4, 1.7, 0.6, angle, cross);

  // clip
  const clip = torsoPoint(sk, 14, -10.4);
  p.fillRotatedRoundRect(clip.x, clip.y, 4, 1.6, 0.7, angle, hex("#9aa4ad"));
}
