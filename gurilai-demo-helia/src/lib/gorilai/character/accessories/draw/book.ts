import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";

const cover = hex("#3f7f6f");
const coverDark = hex("#2c5c50");
const pages = hex("#f1e9d8");
const pagesShade = hex("#d9cfb9");
const title = hex("#e9c46a");

/** A hardcover book held in the right hand. */
export function draw(p: Pixmap, sk: Skeleton): void {
  const hand = sk.handR;
  const x = hand.x + 1;
  const y = hand.y + 6;
  const tilt = 0.08;

  // page block
  p.fillRotatedRoundRect(x + 1.5, y, 20, 26, 2, tilt, pagesShade);
  p.fillRotatedRoundRect(x + 0.8, y - 0.6, 19, 25, 1.6, tilt, pages);

  // cover
  p.fillRotatedRoundRect(x, y, 22, 27, 2.4, tilt, cover);
  p.fillRotatedRoundRect(x, y, 22, 27, 2.4, tilt, coverDark);
  p.fillRotatedRoundRect(x + 1, y + 1, 20, 25, 2, tilt, cover);

  // spine + title
  p.fillRotatedRoundRect(x - 7.5, y, 3, 26, 1, tilt, coverDark);
  p.fillRect(x - 4, y - 6, 9, 1.8, title);
  p.fillRect(x - 4, y - 2.6, 6, 1.4, pages);
  p.fillRect(x - 4, y + 0.4, 7, 1.4, pages);
}
