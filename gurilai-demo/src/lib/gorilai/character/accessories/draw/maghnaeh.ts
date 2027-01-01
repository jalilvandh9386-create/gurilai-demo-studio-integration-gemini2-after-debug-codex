import { hex, type Pixmap } from "../../pixmap";
import { facePoint, type Skeleton } from "../../skeleton";

const fabric = hex("#181e2a");
const fabricShade = hex("#0f141d");
const fabricLight = hex("#273044");

/**
 * Classic formal Iranian teacher maghnaeh (مقنعه اداری/مدرسه‌ای) with sleek arched crown,
 * cheek-hugging side panels covering the ears, snug chin seam, flared shoulder sweep,
 * and crisp V-pointed triangular chest drape.
 */
export function draw(p: Pixmap, sk: Skeleton): void {
  const angle = sk.headAngle;

  // Sleek arched top crown closely hugging the skull
  const crown = facePoint(sk, 0, -27);
  p.fillRotatedEllipse(crown.x, crown.y, 28, 12, angle, fabricShade);
  p.fillRotatedEllipse(crown.x, crown.y + 1, 26, 10, angle, fabric);
  p.fillRotatedEllipse(crown.x - 6, crown.y - 2, 13, 3.2, angle, fabricLight);

  // Subtle forehead peaked arch revealing brow clearly
  p.fillPolygon(
    [
      facePoint(sk, -23, -18),
      facePoint(sk, 0, -23),
      facePoint(sk, 23, -18),
      facePoint(sk, 20, -15),
      facePoint(sk, 0, -18),
      facePoint(sk, -20, -15),
    ],
    fabricShade,
  );

  // Hugged teardrop side panels covering ears cleanly while keeping face wide open
  for (const side of [-1, 1] as const) {
    const sideTop = facePoint(sk, side * 27.5, -10);
    const sideMid = facePoint(sk, side * 29.2, 8);
    const sideBot = facePoint(sk, side * 24.5, 24);
    p.fillCapsule(sideTop.x, sideTop.y, sideMid.x, sideMid.y, 7.6, fabricShade);
    p.fillCapsule(sideMid.x, sideMid.y, sideBot.x, sideBot.y, 6.8, fabricShade);
    p.fillCapsule(sideTop.x, sideTop.y, sideMid.x, sideMid.y, 6.2, fabric);
    p.fillCapsule(sideMid.x, sideMid.y, sideBot.x, sideBot.y, 5.5, fabric);
  }

  // Iconic flared shoulder sweep & V-pointed triangular chest drape
  p.fillPolygon(
    [
      facePoint(sk, -24, 20),
      facePoint(sk, -12, 26),
      facePoint(sk, 0, 28),
      facePoint(sk, 12, 26),
      facePoint(sk, 24, 20),
      facePoint(sk, 39, 39),
      facePoint(sk, 31, 49),
      facePoint(sk, 0, 68),
      facePoint(sk, -31, 49),
      facePoint(sk, -39, 39),
    ],
    fabricShade,
  );
  p.fillPolygon(
    [
      facePoint(sk, -22, 21),
      facePoint(sk, -11, 27),
      facePoint(sk, 0, 29),
      facePoint(sk, 11, 27),
      facePoint(sk, 22, 21),
      facePoint(sk, 36, 39),
      facePoint(sk, 28, 48),
      facePoint(sk, 0, 65),
      facePoint(sk, -28, 48),
      facePoint(sk, -36, 39),
    ],
    fabric,
  );

  // Subtle under-chin seam & soft diagonal drape folds
  const chinFold = facePoint(sk, 0, 31);
  p.fillRotatedRoundRect(chinFold.x, chinFold.y, 20, 2.8, 1.4, angle, fabricShade);
  const chinHi = facePoint(sk, 0, 33);
  p.fillRotatedRoundRect(chinHi.x, chinHi.y, 16, 2, 1, angle, fabricLight);
  for (const side of [-1, 1] as const) {
    const f1 = facePoint(sk, side * 9, 36);
    const f2 = facePoint(sk, side * 19, 51);
    p.fillCapsule(f1.x, f1.y, f2.x, f2.y, 1.3, fabricShade);
  }
}
