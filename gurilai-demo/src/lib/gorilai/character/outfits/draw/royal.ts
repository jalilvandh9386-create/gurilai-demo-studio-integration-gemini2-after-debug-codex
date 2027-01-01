import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";
import {
  drawGarment,
  drawSleeves,
  fillTorsoTriangle,
  torsoShape,
  type OutfitLayer,
} from "../shared";

const crimson = hex("#9d1d3c");
const crimsonDark = hex("#6e1128");
const tunicNavy = hex("#1d2b4f");
const gold = hex("#f4c44e");
const ermine = hex("#f8f5ec");
const gemAqua = hex("#35d6c8");

/**
 * Royal Robe: regal crimson mantle with white ermine collar, navy royal tunic,
 * gold trim, and glowing aqua crest medallion.
 */
export function draw(p: Pixmap, sk: Skeleton, layer: OutfitLayer = "all"): void {
  if (layer !== "sleeves") {
    drawGarment(p, sk, tunicNavy, 72, 56, 23);

    // Crimson mantle drapes along both sides
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -10, y: -26 },
        { x: -35, y: -14 },
        { x: -30, y: 24 },
        { x: -10, y: 24 },
      ],
      crimson,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: 10, y: -26 },
        { x: 35, y: -14 },
        { x: 30, y: 24 },
        { x: 10, y: 24 },
      ],
      crimson,
    );

    // Gold sash & trim
    torsoShape(p, sk, -10, 1, 2.5, 44, 1, gold);
    torsoShape(p, sk, 10, 1, 2.5, 44, 1, gold);
    torsoShape(p, sk, 0, 14, 56, 5, 2, gold);

    // Ermine royal collar
    torsoShape(p, sk, 0, -23, 46, 11, 5, ermine);
    torsoShape(p, sk, -14, -23, 2.5, 2.5, 1, crimsonDark);
    torsoShape(p, sk, 0, -24, 2.5, 2.5, 1, crimsonDark);
    torsoShape(p, sk, 14, -23, 2.5, 2.5, 1, crimsonDark);

    // Royal crest medallion
    torsoShape(p, sk, 0, -5, 11, 11, 5.5, gold);
    torsoShape(p, sk, 0, -5, 6, 6, 3, gemAqua);
  }

  if (layer !== "body") {
    drawSleeves(p, sk, tunicNavy, gold, crimsonDark);
  }
}
