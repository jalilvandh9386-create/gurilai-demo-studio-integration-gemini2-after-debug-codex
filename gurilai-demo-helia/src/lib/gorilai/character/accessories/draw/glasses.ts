import { hex, type Pixmap } from "../../pixmap";
import { facePoint, type Skeleton } from "../../skeleton";

const frame = hex("#e2b25b");
const frameDark = hex("#b98a3c");
const lens = hex("#cfeaff", 60);

/** Round golden glasses anchored to the face bones. */
export function draw(p: Pixmap, sk: Skeleton): void {
  const angle = sk.headAngle;

  for (const side of [-1, 1] as const) {
    const eye = facePoint(sk, side * 11, -4);
    p.fillRotatedRoundRect(eye.x, eye.y, 18, 14, 6.2, angle, frameDark);
    p.fillRotatedRoundRect(eye.x, eye.y, 15.4, 11.4, 4.9, angle, frame);
    p.fillRotatedRoundRect(eye.x, eye.y, 13.2, 9.2, 4.1, angle, lens);
  }

  const bridge = facePoint(sk, 0, -4);
  p.fillRotatedRoundRect(bridge.x, bridge.y, 7.5, 2.2, 1, angle, frame);

  const templeL = facePoint(sk, -18, -4);
  const earL = facePoint(sk, -28, -1);
  p.fillCapsule(templeL.x, templeL.y, earL.x, earL.y, 1.2, frameDark);
  const templeR = facePoint(sk, 18, -4);
  const earR = facePoint(sk, 28, -1);
  p.fillCapsule(templeR.x, templeR.y, earR.x, earR.y, 1.2, frameDark);
}
