import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";
import {
  drawGarment,
  drawSleeves,
  fillTorsoTriangle,
  torsoShape,
  type OutfitLayer,
} from "../shared";

const aqua = hex("#1cb5b2");
const aquaDark = hex("#0f878d");
const aquaLight = hex("#45ddd5");
const hibiscus = hex("#ff5c7c");
const hibiscusCenter = hex("#ffd166");
const palmLeaf = hex("#2ecc71");
const skinTee = hex("#fff4dc");

/**
 * Hawaiian Aloha Shirt: vibrant turquoise tropical camp-collar shirt with
 * hibiscus flowers, palm leaves, and short rolled sleeves.
 */
export function draw(p: Pixmap, sk: Skeleton, layer: OutfitLayer = "all"): void {
  if (layer !== "sleeves") {
    drawGarment(p, sk, aqua, 73, 56, 23);
    torsoShape(p, sk, 0, 19, 58, 16, 7, aquaDark);
    torsoShape(p, sk, -22, 3, 8, 28, 3, aquaLight);

    // Open V camp collar
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -10, y: -27 },
        { x: 10, y: -27 },
        { x: 0, y: -6 },
      ],
      skinTee,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: -11, y: -27 },
        { x: -17, y: -15 },
        { x: -7, y: -12 },
      ],
      aquaLight,
    );
    fillTorsoTriangle(
      p,
      sk,
      [
        { x: 11, y: -27 },
        { x: 17, y: -15 },
        { x: 7, y: -12 },
      ],
      aquaLight,
    );

    // Hibiscus blossoms & palm accents
    const flowers = [
      { x: -16, y: 2 },
      { x: 15, y: -4 },
      { x: -10, y: 15 },
      { x: 13, y: 14 },
    ];
    for (const f of flowers) {
      torsoShape(p, sk, f.x - 2.6, f.y + 1, 5.2, 3.2, 1.5, palmLeaf);
      torsoShape(p, sk, f.x, f.y, 6.2, 6.2, 3.1, hibiscus);
      torsoShape(p, sk, f.x, f.y, 2.2, 2.2, 1.1, hibiscusCenter);
    }

    // Coconut buttons down center
    for (const y of [-2, 6, 14]) {
      torsoShape(p, sk, 0, y, 2.4, 2.4, 1.2, hex("#7d4f2d"));
    }
  }

  if (layer !== "body") {
    drawSleeves(p, sk, aqua, aquaLight, aquaDark);
  }
}
