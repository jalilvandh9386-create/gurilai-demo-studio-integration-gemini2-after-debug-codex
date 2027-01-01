import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";

const body = hex("#3b4048");
const bodyDark = hex("#282c33");
const screen = hex("#9fe8b0");
const screenDark = hex("#2f5f3d");
const button = hex("#c9ced6");
const buttonDark = hex("#8d939d");

/** A pocket calculator held in the left hand. */
export function draw(p: Pixmap, sk: Skeleton): void {
  const hand = sk.handL;
  const x = hand.x - 1;
  const y = hand.y + 7;
  const tilt = -0.06;

  p.fillRotatedRoundRect(x, y, 19, 27, 2.4, tilt, body);
  p.fillRotatedRoundRect(x, y - 0.8, 19, 4, 1.6, tilt, bodyDark);

  // screen
  p.fillRotatedRoundRect(x, y - 8, 15, 8, 1.4, tilt, screenDark);
  p.fillRotatedRoundRect(x, y - 7.6, 13, 6.4, 1, tilt, screen);
  p.fillRect(x + 1, y - 5.4, 7, 1.2, screenDark);

  // buttons
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const color = row === 0 && col === 2 ? hex("#e8a04b") : button;
      p.fillRotatedRoundRect(
        x - 5.5 + col * 5.6,
        y + 1.5 + row * 5,
        4,
        3,
        1,
        tilt,
        color,
      );
    }
  }
  p.fillRect(x - 5.5, y + 16.5, 15, 1.2, buttonDark);
}
