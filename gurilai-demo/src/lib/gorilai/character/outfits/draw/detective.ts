import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";
import {
  drawGarment,
  drawSleeves,
  fillTorsoTriangle,
  torsoShape,
  type OutfitLayer,
} from "../shared";

const trench = hex("#c79c63");
const trenchDark = hex("#9f7742");
const trenchLight = hex("#dfb77d");
const shirt = hex("#f0ebe1");
const tie = hex("#3d4a5c");
const button = hex("#593f21");

/**
 * Detective Trench Coat: classic camel trench with wide storm lapels, belted
 * waist, and dark tie underneath.
 */
export function draw(p: Pixmap, sk: Skeleton, layer: OutfitLayer = "all"): void {
  if (layer !== "sleeves") {
    drawGarment(p, sk, trench, 75, 58, 22);
    torsoShape(p, sk, -24, 5, 9, 30, 4, trenchDark);
    torsoShape(p, sk, 24, 5, 9, 30, 4, trenchLight);

    // Shirt V & tie
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -9, y: -27 },
        { x: 9, y: -27 },
        { x: 0, y: -4 },
      ],
      shirt,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -2.6, y: -25 },
        { x: 2.6, y: -25 },
        { x: 3.2, y: -6 },
        { x: 0, y: -3 },
        { x: -3.2, y: -6 },
      ],
      tie,
    );

    // Wide trench lapels
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -3, y: -27 },
        { x: -21, y: -15 },
        { x: -11, y: 1 },
        { x: -5, y: -9 },
      ],
      trenchDark,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: 3, y: -27 },
        { x: 21, y: -15 },
        { x: 11, y: 1 },
        { x: 5, y: -9 },
      ],
      trenchDark,
    );

    // Waist belt + brass buckle
    torsoShape(p, sk, 0, 13, 62, 6, 2, trenchDark);
    torsoShape(p, sk, 0, 13, 8, 7, 1.5, hex("#d9b45a"));
    torsoShape(p, sk, 0, 13, 4, 4, 1, trenchDark);

    // Double buttons
    for (const y of [-1, 6]) {
      torsoShape(p, sk, -6, y, 2.6, 2.6, 1.3, button);
      torsoShape(p, sk, 6, y, 2.6, 2.6, 1.3, button);
    }
  }

  if (layer !== "body") {
    drawSleeves(p, sk, trench, trenchDark, button);
  }
}
