import { hex, type Pixmap } from "../../pixmap";
import { torsoPoint, type Skeleton } from "../../skeleton";

const tube = hex("#2d323a");
const tubeLight = hex("#3c434d");
const metal = hex("#cdd5dd");
const metalDark = hex("#8d98a3");

/**
 * Stethoscope: two tubes around the collar and a chest piece. Anchored to the
 * neck/torso bones so it swings with the body.
 */
export function draw(p: Pixmap, sk: Skeleton): void {
  const collarL = torsoPoint(sk, -13, -18);
  const collarR = torsoPoint(sk, 13, -18);
  const chest = torsoPoint(sk, 2, 6);

  const leftPath = [
    collarL,
    torsoPoint(sk, -17, -7),
    torsoPoint(sk, -9, 1),
    { x: chest.x - 1.5, y: chest.y - 3 },
  ];
  const rightPath = [
    collarR,
    torsoPoint(sk, 17, -7),
    torsoPoint(sk, 10, 1),
    { x: chest.x + 2, y: chest.y - 3 },
  ];

  p.strokePolyline(leftPath, 1.9, tube);
  p.strokePolyline(rightPath, 1.9, tube);
  p.strokePolyline(leftPath, 0.6, tubeLight);
  p.strokePolyline(rightPath, 0.6, tubeLight);

  // earpieces
  p.fillEllipse(collarL.x, collarL.y, 2.1, 2.1, metal);
  p.fillEllipse(collarR.x, collarR.y, 2.1, 2.1, metal);

  // chest piece
  p.fillEllipse(chest.x, chest.y, 4.6, 4.6, metalDark);
  p.fillEllipse(chest.x, chest.y, 3.7, 3.7, metal);
  p.fillEllipse(chest.x, chest.y, 2.1, 2.1, tube);
  p.fillEllipse(chest.x - 0.8, chest.y - 0.8, 0.8, 0.8, hex("#eef4f9"));
}
