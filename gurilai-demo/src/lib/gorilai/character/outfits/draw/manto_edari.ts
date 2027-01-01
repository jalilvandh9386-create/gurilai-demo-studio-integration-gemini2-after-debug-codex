import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";
import {
  drawGarment,
  drawSleeves,
  fillTorsoTriangle,
  torsoShape,
  type OutfitLayer,
} from "../shared";

const manto = hex("#6b4226");
const mantoDark = hex("#462916");
const mantoLight = hex("#8b5a36");
const lapel = hex("#52311b");
const shirtInner = hex("#f5efe6");
const button = hex("#dfc7a7");
const pocketLine = hex("#321c0e");

/**
 * Formal Iranian office coat (مانتو اداری) for elementary school teacher خانم قیاسی.
 */
export function draw(p: Pixmap, sk: Skeleton, layer: OutfitLayer = "all"): void {
  if (layer !== "sleeves") {
    drawGarment(p, sk, manto, 78, 62, 23);
    // Long tailored straight coat body extending cleanly over hips & thighs
    torsoShape(p, sk, 0, 34, 80, 48, 9, manto);
    torsoShape(p, sk, 0, 56, 76, 5, 2, mantoDark);
    torsoShape(p, sk, -31, 20, 9, 66, 4, mantoDark);
    torsoShape(p, sk, 31, 20, 9, 66, 4, mantoDark);
    torsoShape(p, sk, 21, 16, 7, 48, 3, mantoLight);

    // Subtle crisp inner neckline
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -9, y: -27 },
        { x: 9, y: -27 },
        { x: 0, y: -6 },
      ],
      shirtInner,
    );

    // Tailored formal lapels
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -3, y: -27 },
        { x: -18, y: -16 },
        { x: -11, y: 0 },
        { x: -5, y: -10 },
      ],
      lapel,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: 3, y: -27 },
        { x: 18, y: -16 },
        { x: 11, y: 0 },
        { x: 5, y: -10 },
      ],
      lapel,
    );

    // Vertical front placket & buttons running down the long coat
    torsoShape(p, sk, 0, 22, 4, 66, 1.2, mantoDark);
    for (const y of [-1, 9, 19, 29, 39, 49]) {
      torsoShape(p, sk, 0, y, 2.5, 2.5, 1.2, button);
    }

    // Two clean side pockets
    torsoShape(p, sk, -16, 18, 12, 2.2, 1, pocketLine);
    torsoShape(p, sk, 16, 18, 12, 2.2, 1, pocketLine);
  }

  if (layer !== "body") {
    drawSleeves(p, sk, manto, mantoDark, pocketLine);
  }
}
