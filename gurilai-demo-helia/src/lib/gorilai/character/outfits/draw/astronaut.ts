import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";
import {
  drawGarment,
  drawSleeves,
  torsoShape,
  type OutfitLayer,
} from "../shared";

const suitWhite = hex("#eef3f8");
const suitSlate = hex("#cad6e2");
const suitTrim = hex("#7f92a6");
const orange = hex("#ff7a3d");
const collarMetal = hex("#61758a");
const ledAqua = hex("#35d6c8");
const ledAmber = hex("#ffd166");

/**
 * Astronaut Suit: white EVA space suit with metallic neck ring, orange mission
 * stripes, and glowing chest telemetry console.
 */
export function draw(p: Pixmap, sk: Skeleton, layer: OutfitLayer = "all"): void {
  if (layer !== "sleeves") {
    drawGarment(p, sk, suitWhite, 75, 58, 24);
    torsoShape(p, sk, -24, 5, 9, 30, 4, suitSlate);
    torsoShape(p, sk, 24, 5, 9, 30, 4, suitSlate);

    // Neck helmet ring
    torsoShape(p, sk, 0, -25, 42, 10, 5, collarMetal);
    torsoShape(p, sk, 0, -25, 36, 5, 2.5, suitSlate);

    // Orange mission stripes across shoulders/belt
    torsoShape(p, sk, -17, -14, 12, 5, 2, orange);
    torsoShape(p, sk, 17, -14, 12, 5, 2, orange);
    torsoShape(p, sk, 0, 20, 56, 6, 3, collarMetal);
    torsoShape(p, sk, 0, 20, 14, 7, 2, orange);

    // Chest life-support control module
    torsoShape(p, sk, 0, 1, 24, 18, 4, collarMetal);
    torsoShape(p, sk, 0, 1, 20, 14, 3, suitSlate);
    torsoShape(p, sk, -5, -1, 5, 4, 1.5, ledAqua);
    torsoShape(p, sk, 3, -1, 5, 4, 1.5, ledAmber);
    torsoShape(p, sk, 0, 5, 14, 2.5, 1, orange);
  }

  if (layer !== "body") {
    drawSleeves(p, sk, suitWhite, orange, suitTrim);
  }
}
