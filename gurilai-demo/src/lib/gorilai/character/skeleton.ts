import type { Point } from "./pixmap";

/**
 * The one shared gorilla rig.
 *
 * Every profession reuses this skeleton. Only the drawings layered on top
 * (outfits, accessories, face) and the pose samples change. Poses are angles in
 * radians measured from "hanging straight down" for limbs.
 */

export interface Pose {
  /** Vertical body offset in logical pixels (negative = up). */
  bodyY: number;
  /** Torso lean. */
  lean: number;
  /** Extra head tilt on top of the torso lean. */
  headTilt: number;
  /** Vertical head bob. */
  headY: number;
  armL: number;
  armR: number;
  elbowL: number;
  elbowR: number;
  legL: number;
  legR: number;
  footL: number;
  footR: number;
  /** 0 = closed, 1 = open, can be > 1 for a surprised look. */
  eyeOpen: number;
  /** -1 = worried/sad inner-up brows, +1 = angry inner-down brows. */
  brow: number;
  /** -1 = frown, +1 = big smile. */
  smile: number;
  /** 0 = closed, 1 = wide open. */
  mouthOpen: number;
  /** 0..1 tongue visibility. */
  tongue: number;
  /** -1..1 vertical squash/stretch. */
  squash: number;
  /** Pupil look direction (-1..1). */
  lookX: number;
  lookY: number;
}

export const NEUTRAL_POSE: Pose = {
  bodyY: 0,
  lean: 0,
  headTilt: 0,
  headY: 0,
  armL: -0.16,
  armR: 0.16,
  elbowL: 0.14,
  elbowR: -0.14,
  legL: -0.05,
  legR: 0.05,
  footL: 0,
  footR: 0,
  eyeOpen: 1,
  brow: 0.08,
  smile: 0.45,
  mouthOpen: 0.08,
  tongue: 0,
  squash: 0,
  lookX: 0,
  lookY: 0,
};

export interface Skeleton {
  pose: Pose;
  hip: Point;
  torsoCenter: Point;
  torsoAngle: number;
  torsoW: number;
  torsoH: number;
  neck: Point;
  shoulderCenter: Point;
  head: Point;
  headAngle: number;
  shoulderL: Point;
  elbowL: Point;
  handL: Point;
  shoulderR: Point;
  elbowR: Point;
  handR: Point;
  hipL: Point;
  kneeL: Point;
  footL: Point;
  hipR: Point;
  kneeR: Point;
  footR: Point;
}

export const CANVAS_SIZE = 192;
export const HEAD_RX = 30;
export const HEAD_RY = 28;
export const TORSO_W = 64;
export const TORSO_H = 50;
const TORSO_LEN = 32;
const UPPER_ARM = 24;
const FOREARM = 21;
const THIGH = 20;
const SHIN = 18;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

function limb(
  origin: Point,
  a1: number,
  elbowAngle: number,
  upper: number,
  fore: number,
): { elbow: Point; end: Point } {
  const elbow: Point = {
    x: origin.x + Math.sin(a1) * upper,
    y: origin.y + Math.cos(a1) * upper,
  };
  const a2 = a1 + elbowAngle;
  const end: Point = {
    x: elbow.x + Math.sin(a2) * fore,
    y: elbow.y + Math.cos(a2) * fore,
  };
  return { elbow, end };
}

export function computeSkeleton(pose: Pose): Skeleton {
  const hip: Point = { x: CANVAS_SIZE / 2, y: 127 + pose.bodyY };
  const lean = pose.lean;
  const dirX = Math.sin(lean);
  const dirY = -Math.cos(lean);
  const perpX = Math.cos(lean);
  const perpY = Math.sin(lean);

  const neck: Point = {
    x: hip.x + dirX * TORSO_LEN,
    y: hip.y + dirY * TORSO_LEN,
  };
  const shoulderCenter: Point = {
    x: hip.x + dirX * TORSO_LEN * 0.82,
    y: hip.y + dirY * TORSO_LEN * 0.82,
  };
  const torsoCenter: Point = {
    x: hip.x + dirX * TORSO_LEN * 0.46,
    y: hip.y + dirY * TORSO_LEN * 0.46,
  };

  const squash = clamp(pose.squash, -0.25, 0.25);
  const torsoW = TORSO_W * (1 + squash * 0.5);
  const torsoH = TORSO_H * (1 - squash);

  const headAngle = lean * 0.35 + pose.headTilt;
  const head: Point = {
    x: neck.x + Math.sin(headAngle) * 19,
    y: neck.y - Math.cos(headAngle) * 19 + pose.headY,
  };

  const shoulderL: Point = {
    x: shoulderCenter.x - perpX * 19,
    y: shoulderCenter.y - perpY * 19,
  };
  const shoulderR: Point = {
    x: shoulderCenter.x + perpX * 19,
    y: shoulderCenter.y + perpY * 19,
  };

  const leftArm = limb(shoulderL, pose.armL, pose.elbowL, UPPER_ARM, FOREARM);
  const rightArm = limb(shoulderR, pose.armR, pose.elbowR, UPPER_ARM, FOREARM);

  const hipL: Point = {
    x: hip.x - perpX * 11,
    y: hip.y - perpY * 11 + 2,
  };
  const hipR: Point = {
    x: hip.x + perpX * 11,
    y: hip.y + perpY * 11 + 2,
  };

  const legL = limb(hipL, pose.legL, pose.footL, THIGH, SHIN);
  const legR = limb(hipR, pose.legR, pose.footR, THIGH, SHIN);

  return {
    pose,
    hip,
    torsoCenter,
    torsoAngle: lean,
    torsoW,
    torsoH,
    neck,
    shoulderCenter,
    head,
    headAngle,
    shoulderL,
    elbowL: leftArm.elbow,
    handL: leftArm.end,
    shoulderR,
    elbowR: rightArm.elbow,
    handR: rightArm.end,
    hipL,
    kneeL: legL.elbow,
    footL: legL.end,
    hipR,
    kneeR: legR.elbow,
    footR: legR.end,
  };
}

/** Transform a point expressed in head-local space into canvas space. */
export function facePoint(sk: Skeleton, dx: number, dy: number): Point {
  const cos = Math.cos(sk.headAngle);
  const sin = Math.sin(sk.headAngle);
  return {
    x: sk.head.x + dx * cos - dy * sin,
    y: sk.head.y + dx * sin + dy * cos,
  };
}

/** Transform a vector from torso-local space to canvas space. */
export function torsoPoint(sk: Skeleton, dx: number, dy: number): Point {
  const cos = Math.cos(sk.torsoAngle);
  const sin = Math.sin(sk.torsoAngle);
  return {
    x: sk.torsoCenter.x + dx * cos - dy * sin,
    y: sk.torsoCenter.y + dx * sin + dy * cos,
  };
}

export function lerpPose(from: Pose, to: Pose, t: number): Pose {
  const mix = (a: number, b: number) => a + (b - a) * t;
  return {
    bodyY: mix(from.bodyY, to.bodyY),
    lean: mix(from.lean, to.lean),
    headTilt: mix(from.headTilt, to.headTilt),
    headY: mix(from.headY, to.headY),
    armL: mix(from.armL, to.armL),
    armR: mix(from.armR, to.armR),
    elbowL: mix(from.elbowL, to.elbowL),
    elbowR: mix(from.elbowR, to.elbowR),
    legL: mix(from.legL, to.legL),
    legR: mix(from.legR, to.legR),
    footL: mix(from.footL, to.footL),
    footR: mix(from.footR, to.footR),
    eyeOpen: mix(from.eyeOpen, to.eyeOpen),
    brow: mix(from.brow, to.brow),
    smile: mix(from.smile, to.smile),
    mouthOpen: mix(from.mouthOpen, to.mouthOpen),
    tongue: mix(from.tongue, to.tongue),
    squash: mix(from.squash, to.squash),
    lookX: mix(from.lookX, to.lookX),
    lookY: mix(from.lookY, to.lookY),
  };
}

export function mergePose(base: Pose, partial: Partial<Pose>): Pose {
  return { ...base, ...partial };
}

export const EYE_DX = 11;
export const EYE_DY = -4;
