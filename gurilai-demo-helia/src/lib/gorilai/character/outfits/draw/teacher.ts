import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";
import {
  drawElbowPatch,
  drawGarment,
  drawSleeves,
  fillTorsoTriangle,
  torsoShape,
  type OutfitLayer,
} from "../shared";

const blazer = hex("#6b4f3a");
const blazerDark = hex("#503a2a");
const blazerLight = hex("#82634a");
const patch = hex("#93704e");
const shirt = hex("#efe8da");
const button = hex("#3d2c20");
const pen = hex("#2f6f8f");

/**
 * Teacher: tweed blazer with elbow patches, shirt, breast pocket + pen.
 * Glasses + book are accessories.
 */
export function draw(p: Pixmap, sk: Skeleton, layer: OutfitLayer = "all"): void {
  if (layer !== "sleeves") {
    drawGarment(p, sk, blazer, 74, 58, 23);
    torsoShape(p, sk, 0, 19, 58, 18, 8, blazerDark);
    torsoShape(p, sk, 22, 2, 8, 26, 3, blazerLight);

    // shirt
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -8, y: -28 },
        { x: 8, y: -28 },
        { x: 0, y: -4 },
      ],
      shirt,
    );

    // lapels
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -2.5, y: -28 },
        { x: -18, y: -17 },
        { x: -10, y: 2 },
        { x: -4.5, y: -9 },
      ],
      blazerDark,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: 2.5, y: -28 },
        { x: 18, y: -17 },
        { x: 10, y: 2 },
        { x: 4.5, y: -9 },
      ],
      blazerDark,
    );

    // buttons
    for (const y of [3, 11]) {
      torsoShape(p, sk, 0, y, 2.5, 2.5, 1.2, button);
    }

    // breast pocket + pen
    torsoShape(p, sk, -14, 1, 9, 7, 1.5, blazerDark);
    torsoShape(p, sk, -13, -1, 2, 7, 1, pen);
  }

  if (layer !== "body") {
    drawSleeves(p, sk, blazer, blazerDark, button);
    drawElbowPatch(p, sk, "L", patch);
    drawElbowPatch(p, sk, "R", patch);
  }
}
