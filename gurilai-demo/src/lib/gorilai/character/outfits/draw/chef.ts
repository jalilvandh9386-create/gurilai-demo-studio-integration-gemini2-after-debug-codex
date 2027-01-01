import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";
import {
  drawGarment,
  drawSleeves,
  fillTorsoTriangle,
  torsoShape,
  type OutfitLayer,
} from "../shared";

const chefWhite = hex("#f7f8f5");
const chefShade = hex("#dde3df");
const chefLine = hex("#bcc6c1");
const scarfRed = hex("#e04f5f");
const scarfDark = hex("#b43443");
const button = hex("#263038");

/**
 * Chef Coat: crisp double-breasted white chef uniform with red neckerchief
 * and dual row of dark buttons.
 */
export function draw(p: Pixmap, sk: Skeleton, layer: OutfitLayer = "all"): void {
  if (layer !== "sleeves") {
    drawGarment(p, sk, chefWhite, 73, 56, 23);
    torsoShape(p, sk, -24, 5, 8, 30, 4, chefShade);
    torsoShape(p, sk, 24, 5, 8, 30, 4, chefShade);
    torsoShape(p, sk, 0, 24, 48, 5, 2, chefShade);

    // Red neckerchief around collar
    torsoShape(p, sk, 0, -24, 34, 9, 4, scarfRed);
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -6, y: -21 },
        { x: 6, y: -21 },
        { x: 2, y: -7 },
        { x: -2, y: -10 },
      ],
      scarfDark,
    );

    // Double-breasted flap seam
    torsoShape(p, sk, 2, 4, 2, 34, 1, chefLine);

    // Two vertical columns of chef buttons
    for (const y of [-4, 4, 12]) {
      torsoShape(p, sk, -7, y, 2.6, 2.6, 1.3, button);
      torsoShape(p, sk, 7, y, 2.6, 2.6, 1.3, button);
    }

    // Small utensil pocket
    torsoShape(p, sk, 16, 4, 9, 7, 2, chefLine);
  }

  if (layer !== "body") {
    drawSleeves(p, sk, chefWhite, chefShade, chefLine);
  }
}
