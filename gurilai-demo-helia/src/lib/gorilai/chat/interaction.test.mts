import assert from "node:assert/strict";
import { test } from "node:test";
// Node runs this suite directly with native TypeScript type stripping.
// @ts-expect-error This runtime import intentionally retains the .ts extension.
import { canInterrupt, DeleteSequence, draftChange, isDownwardPull, LONG_DRAFT, TapSequence } from "./interaction.ts";

test("three fast taps activate peek once; cooldown and slow taps do not", () => {
  const taps = new TapSequence();
  for (const time of [0, 900, 1800, 2000]) assert.equal(taps.tap(time), false);
  assert.equal(taps.tap(2260), true);
  for (const time of [2300, 2500, 2700, 4660, 4810]) assert.equal(taps.tap(time), false);
  assert.equal(taps.tap(4900), true);
});

test("draft threshold ignores outside whitespace; only meaningful deletion bursts", () => {
  const short = "ب".repeat(LONG_DRAFT - 1);
  assert.deepEqual(draftChange("", `  ${short}  `), { waiting: false, removed: 0 });
  assert.deepEqual(draftChange(short, short + "ب"), { waiting: true, removed: 0 });
  const deletions = new DeleteSequence();
  assert.equal(deletions.edit(draftChange(short, short.slice(11)).removed, 0), false);
  assert.equal(deletions.edit(1, 80), true);
  assert.equal(deletions.edit(20, 90), false);
  assert.equal(deletions.edit(draftChange(short, short.slice(12)).removed, 900), true);
});

test("pause interrupts a response; decoration and repeated activation cannot preempt it", () => {
  assert.equal(canInterrupt("response", "scan"), false);
  assert.equal(canInterrupt("response", "hang"), false);
  assert.equal(canInterrupt("response", "peek"), false);
  assert.equal(canInterrupt("response", "pause"), true);
  assert.equal(canInterrupt("pause", "response"), false);
  assert.equal(canInterrupt("peek", "peek"), false);
  assert.equal(canInterrupt("keyboard", "peek"), true);
  assert.equal(canInterrupt(null, "scan"), true);
});

test("pull requires a brisk mostly downward swipe", () => {
  assert.equal(isDownwardPull(8, 75, 300), true);
  assert.equal(isDownwardPull(60, 75, 300), false);
  assert.equal(isDownwardPull(0, 80, 800), false);
  assert.equal(isDownwardPull(0, -100, 200), false);
});
