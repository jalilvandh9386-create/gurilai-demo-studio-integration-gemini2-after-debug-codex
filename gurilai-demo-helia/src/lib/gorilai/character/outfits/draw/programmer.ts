import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";
import {
  drawGarment,
  drawSleeves,
  fillTorsoTriangle,
  torsoShape,
  type OutfitLayer,
} from "../shared";

const hoodie = hex("#4b3f72");
const hoodieDark = hex("#382e57");
const hoodieLight = hex("#5f518e");
const string = hex("#d9d4ea");
const badge = hex("#a6ff7a");

/**
 * Programmer: purple hoodie with a bunched hood, kangaroo pocket, drawstrings
 * and a tiny terminal badge. Headphones + laptop are accessories.
 */
export function draw(p: Pixmap, sk: Skeleton, layer: OutfitLayer = "all"): void {
  if (layer !== "sleeves") {
    drawGarment(p, sk, hoodie, 74, 58, 23);
    torsoShape(p, sk, 0, 19, 58, 18, 8, hoodieDark);
    torsoShape(p, sk, -23, 2, 8, 26, 3, hoodieLight);

    // bunched hood around the neck
    torsoShape(p, sk, 0, -27, 47, 15, 7, hoodieDark);
    torsoShape(p, sk, 0, -29, 38, 9, 4, hoodie);

    // drawstrings
    torsoShape(p, sk, -6, -14, 2.2, 17, 1, string);
    torsoShape(p, sk, 6, -12, 2.2, 14, 1, string);
    torsoShape(p, sk, -6, 3.5, 3.4, 3.4, 1.7, string);
    torsoShape(p, sk, 6, 5.5, 3.4, 3.4, 1.7, string);

    // kangaroo pocket
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -17, y: 6 },
        { x: 17, y: 6 },
        { x: 13, y: 21 },
        { x: -13, y: 21 },
      ],
      hoodieDark,
    );
    torsoShape(p, sk, 0, 7, 32, 2.6, 1.2, hoodieLight);

    // chest badge
    torsoShape(p, sk, 15, -14, 10, 5, 1.5, hoodieDark);
    torsoShape(p, sk, 15, -14, 7, 2.6, 1, badge);
  }

  if (layer !== "body") {
    drawSleeves(p, sk, hoodie, hoodieDark, hoodieDark);
  }
}
