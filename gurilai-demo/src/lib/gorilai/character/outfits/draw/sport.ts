import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";
import {
  drawGarment,
  drawSleeves,
  fillTorsoTriangle,
  torsoShape,
  type OutfitLayer,
} from "../shared";

const teal = hex("#0c8d94");
const tealDark = hex("#076069");
const stripe = hex("#f4faf9");
const aquaAccent = hex("#35d6c8");
const zip = hex("#e5eef0");

/**
 * Sport Tracksuit: energetic ocean-teal athletic zip-up jacket with white
 * racing stripes and chest crest.
 */
export function draw(p: Pixmap, sk: Skeleton, layer: OutfitLayer = "all"): void {
  if (layer !== "sleeves") {
    drawGarment(p, sk, teal, 73, 56, 23);
    torsoShape(p, sk, 0, 21, 56, 12, 5, tealDark);

    // Athletic collar
    torsoShape(p, sk, 0, -26, 34, 9, 4, tealDark);
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -16, y: -22 },
        { x: -11, y: -22 },
        { x: -18, y: 20 },
        { x: -23, y: 20 },
      ],
      stripe,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: 16, y: -22 },
        { x: 11, y: -22 },
        { x: 18, y: 20 },
        { x: 23, y: 20 },
      ],
      stripe,
    );

    // Center zipper line + puller
    torsoShape(p, sk, 0, -2, 2.2, 42, 1, zip);
    torsoShape(p, sk, 0, -14, 4, 4, 1.5, aquaAccent);

    // Chest sport badge
    torsoShape(p, sk, 12, -8, 8, 6, 2, aquaAccent);
  }

  if (layer !== "body") {
    drawSleeves(p, sk, teal, stripe, tealDark);
  }
}
