import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";
import {
  drawGarment,
  drawSleeves,
  fillTorsoTriangle,
  torsoShape,
  type OutfitLayer,
} from "../shared";

const coat = hex("#eef1ec");
const coatShade = hex("#d4dad3");
const coatLine = hex("#b7c1b8");
const scrub = hex("#7fc2d4");
const scrubDark = hex("#5fa4b8");
const button = hex("#8d9a91");

/**
 * Doctor: white lab coat over teal scrubs with an open V collar and two pockets.
 * The stethoscope / badge are separate accessories so they can be swapped.
 */
export function draw(p: Pixmap, sk: Skeleton, layer: OutfitLayer = "all"): void {
  if (layer !== "sleeves") {
    // teal scrubs form the base layer, visible through the coat opening
    drawGarment(p, sk, scrub, 64, 50, 22);

    // white coat
    drawGarment(p, sk, coat, 72, 56, 24);

    // gentle side + hem shading keeps the coat from reading as a flat white blob
    torsoShape(p, sk, -25, 5, 8, 32, 4, coatShade);
    torsoShape(p, sk, 25, 5, 8, 32, 4, coatShade);
    torsoShape(p, sk, 0, 25, 46, 4, 2, coatShade);

    // open V neckline: a visible triangle of scrubs below the chin
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -12.5, y: -13 },
        { x: 12.5, y: -13 },
        { x: 0, y: 4 },
      ],
      scrub,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -5.5, y: -11 },
        { x: 5.5, y: -11 },
        { x: 0, y: 0 },
      ],
      scrubDark,
    );

    // folded lapels framing the V
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -3, y: -25 },
        { x: -17, y: -17 },
        { x: -12, y: -4 },
        { x: -6, y: -11 },
      ],
      coatShade,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: 3, y: -25 },
        { x: 17, y: -17 },
        { x: 12, y: -4 },
        { x: 6, y: -11 },
      ],
      coatShade,
    );

    // breast pocket with a pen
    torsoShape(p, sk, -14, 9, 11, 9, 2, coatLine);
    torsoShape(p, sk, -14, 8, 1.6, 5, 0.8, scrubDark);

    // buttons down the centre
    for (const y of [1, 9, 17]) {
      torsoShape(p, sk, 0, y, 2.4, 2.4, 1.2, button);
    }
  }

  if (layer !== "body") {
    // sleeves follow the arm bones
    drawSleeves(p, sk, coat, coatShade, coatLine);
  }
}
