import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";
import {
  drawGarment,
  drawSleeves,
  fillTorsoTriangle,
  torsoShape,
  type OutfitLayer,
} from "../shared";

const suit = hex("#26324d");
const suitDark = hex("#1a2338");
const suitLight = hex("#33415f");
const shirt = hex("#e9eaf0");
const tie = hex("#b8495a");
const tieDark = hex("#953444");
const button = hex("#0f1524");

/**
 * Accountant: navy suit, crisp shirt, tie, pocket square.
 */
export function draw(p: Pixmap, sk: Skeleton, layer: OutfitLayer = "all"): void {
  if (layer !== "sleeves") {
    drawGarment(p, sk, suit, 74, 58, 22);
    torsoShape(p, sk, 0, 19, 58, 18, 8, suitDark);
    torsoShape(p, sk, -24, 4, 8, 28, 3, suitLight);

    // shirt
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -9, y: -28 },
        { x: 9, y: -28 },
        { x: 5, y: 8 },
        { x: -5, y: 8 },
      ],
      shirt,
    );

    // tie
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -3, y: -26 },
        { x: 3, y: -26 },
        { x: 0, y: -18 },
      ],
      tieDark,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -3.2, y: -19 },
        { x: 3.2, y: -19 },
        { x: 4.4, y: 6 },
        { x: 0, y: 10 },
        { x: -4.4, y: 6 },
      ],
      tie,
    );

    // lapels
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -3, y: -28 },
        { x: -19, y: -15 },
        { x: -10, y: 3 },
        { x: -5, y: -9 },
      ],
      suitDark,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: 3, y: -28 },
        { x: 19, y: -15 },
        { x: 10, y: 3 },
        { x: 5, y: -9 },
      ],
      suitDark,
    );

    // pocket square + buttons
    torsoShape(p, sk, -14, 2, 7, 4, 1, shirt);
    for (const y of [4, 12]) {
      torsoShape(p, sk, 0, y, 2.4, 2.4, 1.2, button);
    }
  }

  if (layer !== "body") {
    drawSleeves(p, sk, suit, suitDark, button);
  }
}
