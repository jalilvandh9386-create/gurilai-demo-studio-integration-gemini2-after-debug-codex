import { hex, type Pixmap } from "../../pixmap";
import type { Skeleton } from "../../skeleton";

const chassis = hex("#3a3f47");
const chassisDark = hex("#262a30");
const screen = hex("#8fd3e8");
const screenDark = hex("#3f7484");
const key = hex("#585f69");

/** A small laptop held in the left hand. */
export function draw(p: Pixmap, sk: Skeleton): void {
  const hand = sk.handL;
  const x = hand.x - 1;
  const y = hand.y + 7;
  const tilt = -0.08;

  // lid / screen
  p.fillRotatedRoundRect(x, y - 11, 30, 20, 2.2, tilt, chassisDark);
  p.fillRotatedRoundRect(x, y - 10.4, 26.5, 15, 1.4, tilt, screenDark);
  p.fillRotatedRoundRect(x, y - 10, 24.5, 13, 1.2, tilt, screen);

  // code lines on screen
  for (let i = 0; i < 4; i++) {
    const line = i % 2 === 0 ? "#26505c" : "#3f8a9e";
    p.fillRect(x - 9 + (i % 3) * 2, y - 8 + i * 2.8, 12 - (i % 3) * 3, 1.2, hex(line));
  }

  // base / keyboard
  p.fillRotatedRoundRect(x, y + 3, 34, 11, 2, tilt, chassis);
  p.fillRotatedRoundRect(x, y + 4.2, 28, 6, 1.2, tilt, chassisDark);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 7; col++) {
      p.fillRect(x - 12 + col * 3.6, y + 4.4 + row * 2.8, 2.4, 1.6, key);
    }
  }
  p.fillRotatedRoundRect(x, y + 8.8, 8, 1.6, 0.8, tilt, key);
}
