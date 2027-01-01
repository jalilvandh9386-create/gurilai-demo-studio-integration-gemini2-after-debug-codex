import type {
  BoneId,
  FacialExpressionName,
  FacialParameters,
  HandPoseName,
  IKTarget,
  MotionActionStep,
} from '@gurilai/shared-types';

export interface PoseContribution {
  rotations: Partial<Record<BoneId, number>>;
  offsets: Partial<Record<BoneId, { x: number; y: number }>>;
  scales: Partial<Record<BoneId, { x: number; y: number }>>;
  ikTargets: IKTarget[];
  headBalanceActive?: boolean;
  chewingActive?: boolean;
  handGripClosed?: 'left' | 'right' | 'both' | null;
  leftHandPose?: HandPoseName;
  rightHandPose?: HandPoseName;
  expressionTrigger?: FacialExpressionName;
  facialOverrides?: Partial<FacialParameters>;
  wearActive?: {
    action: 'wear' | 'remove_wearable';
    progress01: number;
    target?: string;
  };
}

export function emptyPoseContribution(): PoseContribution {
  return {
    rotations: {},
    offsets: {},
    scales: {},
    ikTargets: [],
  };
}

/**
 * Maps a semantic HandPoseName to articulated 5-finger skeletal transforms
 * on left_thumb..left_pinky or right_thumb..right_pinky.
 * Note: left side has thumb on +X (inner, s = +1); right side has thumb on -X (inner, s = -1).
 */
export function evaluateHandPoseFingers(
  side: 'left' | 'right',
  poseName: HandPoseName
): {
  rotations: Partial<Record<BoneId, number>>;
  offsets: Partial<Record<BoneId, { x: number; y: number }>>;
  scales: Partial<Record<BoneId, { x: number; y: number }>>;
} {
  const s = side === 'left' ? 1 : -1;
  const thumb = `${side}_thumb` as BoneId;
  const index = `${side}_index` as BoneId;
  const middle = `${side}_middle` as BoneId;
  const ring = `${side}_ring` as BoneId;
  const pinky = `${side}_pinky` as BoneId;

  const rotations: Partial<Record<BoneId, number>> = {};
  const offsets: Partial<Record<BoneId, { x: number; y: number }>> = {};
  const scales: Partial<Record<BoneId, { x: number; y: number }>> = {};

  const extend = (bone: BoneId, rot: number, sy = 1, sx = 1, ox = 0, oy = 0) => {
    rotations[bone] = rot;
    scales[bone] = { x: sx, y: sy };
    offsets[bone] = { x: ox, y: oy };
  };
  const curl = (bone: BoneId, rot: number, sy = 0.42, oy = -3.5) => {
    rotations[bone] = rot;
    scales[bone] = { x: 1.08, y: sy };
    offsets[bone] = { x: 0, y: oy };
  };

  switch (poseName) {
    case 'closed': {
      curl(thumb, 0.55 * s, 0.58, -1);
      curl(index, 0.14 * s, 0.36, -4);
      curl(middle, 0.04 * s, 0.36, -4.5);
      curl(ring, -0.06 * s, 0.36, -4);
      curl(pinky, -0.18 * s, 0.36, -3.5);
      break;
    }
    case 'grip': {
      curl(thumb, 0.48 * s, 0.64, -1);
      curl(index, 0.16 * s, 0.44, -3.2);
      curl(middle, 0.05 * s, 0.44, -3.5);
      curl(ring, -0.06 * s, 0.44, -3.2);
      curl(pinky, -0.16 * s, 0.44, -2.8);
      break;
    }
    case 'clap': {
      extend(thumb, 0.18 * s, 0.92, 0.92, -1.5 * s, 0);
      extend(index, -0.02 * s, 1.02, 0.92);
      extend(middle, 0, 1.04, 0.92);
      extend(ring, 0.02 * s, 1.0, 0.92);
      extend(pinky, 0.06 * s, 0.96, 0.92);
      break;
    }
    case 'point': {
      curl(thumb, 0.42 * s, 0.56, -1.5);
      extend(index, -0.02 * s, 1.16, 1);
      curl(middle, 0.08 * s, 0.38, -4);
      curl(ring, -0.04 * s, 0.38, -3.8);
      curl(pinky, -0.14 * s, 0.38, -3.2);
      break;
    }
    case 'peace': {
      curl(thumb, 0.45 * s, 0.54, -1.5);
      extend(index, 0.24 * s, 1.14, 1);
      extend(middle, -0.24 * s, 1.16, 1);
      curl(ring, -0.08 * s, 0.38, -4);
      curl(pinky, -0.18 * s, 0.38, -3.5);
      break;
    }
    case 'thumbs_up': {
      extend(thumb, -1.32 * s, 1.18, 1.04, 1.5 * s, -3);
      curl(index, 0.12 * s, 0.38, -4);
      curl(middle, 0.04 * s, 0.38, -4.2);
      curl(ring, -0.06 * s, 0.38, -4);
      curl(pinky, -0.16 * s, 0.38, -3.4);
      break;
    }
    case 'middle_finger': {
      curl(thumb, 0.48 * s, 0.56, -1.5);
      curl(index, 0.16 * s, 0.36, -4.2);
      extend(middle, 0, 1.24, 1.04, 0, 0.5);
      curl(ring, -0.1 * s, 0.36, -4.2);
      curl(pinky, -0.2 * s, 0.36, -3.5);
      break;
    }
    case 'pinch': {
      extend(thumb, 0.52 * s, 0.88, 0.96, -1 * s, 1);
      extend(index, -0.44 * s, 0.88, 0.96, 1 * s, 0);
      curl(middle, -0.08 * s, 0.58, -2);
      curl(ring, -0.14 * s, 0.54, -2.2);
      curl(pinky, -0.22 * s, 0.52, -2);
      break;
    }
    case 'open':
    default: {
      extend(thumb, -0.46 * s, 1, 1);
      extend(index, -0.1 * s, 1, 1);
      extend(middle, 0, 1, 1);
      extend(ring, 0.1 * s, 1, 1);
      extend(pinky, 0.24 * s, 1, 1);
      break;
    }
  }

  return { rotations, offsets, scales };
}

/**
 * Procedural biological idle motion (breathing, subtle sway, head micro-look, posture shifts).
 * Always runs locally at 60fps with zero AI calls.
 */
export function evaluateIdleMotion(timeSec: number, suppressionFactor = 1): PoseContribution {
  const s = suppressionFactor;
  const breath = Math.sin(timeSec * 2.1);
  const slowSway = Math.sin(timeSec * 0.95);
  const microHead = Math.sin(timeSec * 1.35 + 0.7);
  const chestLift = -breath * 1.6 * s;

  return {
    rotations: {
      pelvis: slowSway * 0.015 * s,
      spine: slowSway * -0.012 * s,
      chest: breath * 0.01 * s,
      head: microHead * 0.025 * s,
      left_shoulder: breath * 0.02 * s,
      right_shoulder: -breath * 0.02 * s,
      left_upper_arm: breath * 0.025 * s,
      right_upper_arm: -breath * 0.025 * s,
      left_forearm: slowSway * 0.018 * s,
      right_forearm: -slowSway * 0.018 * s,
      left_wrist: microHead * 0.02 * s,
      right_wrist: -microHead * 0.02 * s,
      left_thigh: -slowSway * 0.01 * s,
      right_thigh: slowSway * 0.01 * s,
      left_lower_leg: slowSway * 0.01 * s,
      right_lower_leg: -slowSway * 0.01 * s,
      left_wing: breath * 0.08 * s,
      right_wing: -breath * 0.08 * s,
      left_thumb: -0.45 + breath * 0.04 * s,
      left_index: -0.08 + breath * 0.03 * s,
      left_middle: breath * 0.025 * s,
      left_ring: 0.08 + breath * 0.03 * s,
      left_pinky: 0.22 + breath * 0.04 * s,
      right_thumb: 0.45 - breath * 0.04 * s,
      right_index: 0.08 - breath * 0.03 * s,
      right_middle: -breath * 0.025 * s,
      right_ring: -0.08 - breath * 0.03 * s,
      right_pinky: -0.22 - breath * 0.04 * s,
    },
    offsets: {
      chest: { x: 0, y: chestLift },
      pelvis: { x: slowSway * 1.0 * s, y: Math.abs(breath) * 0.6 * s },
    },
    scales: {
      chest: { x: 1 + breath * 0.01 * s, y: 1 - breath * 0.006 * s },
    },
    ikTargets: [],
  };
}

/**
 * Evaluates a validated MotionActionStep at normalized progress p (0..1) and elapsed timeSec.
 */
export function evaluateActionStep(
  step: MotionActionStep,
  progress01: number,
  elapsedSec: number,
  mouthWorldPos: { x: number; y: number }
): PoseContribution {
  const intensity = step.intensity ?? 1;
  const speed = step.speed ?? 1;
  const t = elapsedSec * speed;
  const p = progress01;
  const pose = emptyPoseContribution();

  switch (step.action) {
    case 'idle': {
      return evaluateIdleMotion(t, 1);
    }

    case 'dance': {
      // Hawaiian Hula tropical dance: graceful figure-8 hip sway, undulating ocean-wave arms, and upbeat island groove
      const beat = t * 5.2;
      const sway = Math.sin(beat * 0.5);
      const hipLift = Math.sin(beat);
      const waveArm = Math.sin(beat * 0.75);
      const waveForearm = Math.sin(beat * 0.75 - 0.85);
      const waveWrist = Math.sin(beat * 0.75 - 1.55);
      pose.leftHandPose = 'open';
      pose.rightHandPose = 'open';
      pose.offsets.pelvis = { x: sway * 12 * intensity, y: Math.abs(hipLift) * 6 * intensity };
      pose.rotations = {
        pelvis: sway * 0.14 * intensity,
        waist: -sway * 0.1 * intensity,
        spine: -sway * 0.06 * intensity,
        chest: sway * 0.07 * intensity,
        neck: -sway * 0.05 * intensity,
        head: Math.sin(beat * 0.5 + 0.4) * 0.08 * intensity,
        left_shoulder: (0.14 + waveArm * 0.12) * intensity,
        right_shoulder: (-0.14 + waveArm * 0.12) * intensity,
        left_upper_arm: (1.42 + waveArm * 0.52) * intensity,
        left_forearm: (0.35 + waveForearm * 0.58) * intensity,
        left_wrist: (waveWrist * 0.42) * intensity,
        right_upper_arm: (-1.42 + waveArm * 0.52) * intensity,
        right_forearm: (-0.35 + waveForearm * 0.58) * intensity,
        right_wrist: (waveWrist * 0.42) * intensity,
        left_thigh: Math.max(0, sway) * 0.22 * intensity,
        left_lower_leg: -Math.max(0, sway) * 0.26 * intensity,
        left_ankle: -Math.max(0, sway) * 0.06 * intensity,
        right_thigh: -Math.max(0, -sway) * 0.22 * intensity,
        right_lower_leg: Math.max(0, -sway) * 0.26 * intensity,
        right_ankle: Math.max(0, -sway) * 0.06 * intensity,
      };
      pose.facialOverrides = {
        smileIntensity: 0.94,
        eyebrowPosition: 0.28,
        headTilt: sway * 0.06,
      };
      break;
    }

    case 'petted': {
      // Affectionate cuddly reaction while user pets Gurilai's face: closed crescent eyes, sweet smile, gentle head lean
      const nuzzle = Math.sin(t * 2.8);
      const purrBob = Math.sin(t * 5.6);
      pose.leftHandPose = 'open';
      pose.rightHandPose = 'open';
      pose.offsets.chest = { x: 0, y: purrBob * 0.9 * intensity };
      pose.rotations = {
        chest: nuzzle * 0.03 * intensity,
        neck: nuzzle * 0.02 * intensity,
        head: nuzzle * 0.09 * intensity,
        left_shoulder: 0.08 * intensity,
        right_shoulder: -0.08 * intensity,
        left_upper_arm: (0.28 + Math.sin(t * 2.2) * 0.06) * intensity,
        left_forearm: -0.45 * intensity,
        right_upper_arm: (-0.28 - Math.sin(t * 2.2) * 0.06) * intensity,
        right_forearm: 0.45 * intensity,
      };
      pose.facialOverrides = {
        eyeOpenness: 0.04,
        leftEyeOpenness: 0.04,
        rightEyeOpenness: 0.04,
        blink: 0,
        mouthShape: 'smile',
        smileIntensity: 0.98,
        jawOpening: 0.08,
        eyebrowPosition: 0.34,
        eyebrowTilt: -0.14,
        headTilt: 0,
      };
      break;
    }

    case 'sleep': {
      // Peaceful sleeping pose: gently tucked shoulders, subtle cozy head tilt, slow breathing, closed eyes
      const breath = Math.sin(t * 1.3);
      pose.leftHandPose = 'open';
      pose.rightHandPose = 'open';
      pose.offsets.pelvis = { x: 0, y: 5 + breath * 1.2 };
      pose.offsets.chest = { x: 0, y: 1.5 + breath * 1.8 };
      pose.offsets.left_shoulder = { x: 2, y: 1.5 };
      pose.offsets.right_shoulder = { x: -2, y: 1.5 };
      pose.rotations = {
        spine: 0.015,
        chest: 0.015 + breath * 0.012,
        neck: 0.015,
        head: 0.075 + breath * 0.018,
        left_shoulder: -0.02,
        right_shoulder: 0.02,
        left_upper_arm: -0.04,
        left_forearm: -0.1,
        right_upper_arm: 0.04,
        right_forearm: 0.1,
        left_thigh: 0.06,
        left_lower_leg: -0.06,
        right_thigh: -0.06,
        right_lower_leg: 0.06,
      };
      pose.scales = {
        chest: { x: 1 + breath * 0.015, y: 1 - breath * 0.008 },
      };
      pose.facialOverrides = {
        eyeOpenness: 0.02,
        leftEyeOpenness: 0.02,
        rightEyeOpenness: 0.02,
        blink: 0,
        mouthShape: 'neutral',
        jawOpening: Math.max(0, breath * 0.07),
        smileIntensity: 0.12,
        frownIntensity: 0,
        eyebrowPosition: -0.18,
        eyebrowTilt: -0.05,
        headTilt: Math.sin(t * 0.65) * 0.018,
      };
      break;
    }

    case 'yawn': {
      // Big sleepy yawn: tilt head back slightly, wide O-mouth, drowsy squinting eyes, gentle chest expansion
      const env = Math.sin(Math.min(1, p) * Math.PI);
      const ease = 0.5 - 0.5 * Math.cos(Math.min(1, p) * Math.PI * 2);
      pose.offsets.chest = { x: 0, y: -3 * env };
      pose.rotations = {
        chest: -0.07 * env,
        neck: -0.05 * env,
        head: -0.14 * env,
        left_upper_arm: 0.42 * env,
        left_forearm: -1.15 * env,
        right_upper_arm: -0.42 * env,
        right_forearm: 1.15 * env,
      };
      pose.facialOverrides = {
        eyeOpenness: 0.28 + 0.35 * (1 - env),
        leftEyeOpenness: 0.28 + 0.35 * (1 - env),
        rightEyeOpenness: 0.28 + 0.35 * (1 - env),
        mouthShape: 'o_shape',
        jawOpening: 0.12 + 0.8 * ease,
        smileIntensity: 0.08,
        eyebrowPosition: 0.22 * env,
        eyebrowTilt: -0.15 * env,
      };
      break;
    }

    case 'stretch': {
      // Big wake-up overhead stretch: arms sweep high overhead, chest arches, happy refreshed smile
      const stretchArc = Math.sin(Math.min(1, p) * Math.PI);
      const holdPeak = Math.min(1, Math.sin(Math.min(1, p) * Math.PI) * 1.25);
      pose.leftHandPose = 'open';
      pose.rightHandPose = 'open';
      pose.offsets.pelvis = { x: 0, y: -8 * stretchArc * intensity };
      pose.offsets.left_shoulder = { x: 4 * holdPeak, y: -7 * holdPeak };
      pose.offsets.right_shoulder = { x: -4 * holdPeak, y: -7 * holdPeak };
      pose.rotations = {
        spine: -0.08 * holdPeak,
        chest: -0.12 * holdPeak,
        head: -0.12 * holdPeak,
        left_shoulder: 0.35 * holdPeak,
        left_upper_arm: 2.95 * holdPeak,
        left_forearm: 0.18 * holdPeak,
        right_shoulder: -0.35 * holdPeak,
        right_upper_arm: -2.95 * holdPeak,
        right_forearm: -0.18 * holdPeak,
        left_ankle: -0.12 * stretchArc,
        right_ankle: 0.12 * stretchArc,
      };
      pose.facialOverrides = {
        eyeOpenness: 1.0,
        leftEyeOpenness: 1.0,
        rightEyeOpenness: 1.0,
        mouthShape: 'smile',
        smileIntensity: 0.85,
        jawOpening: 0.18 * stretchArc,
        eyebrowPosition: 0.36 * holdPeak,
      };
      break;
    }

    case 'typing_peek': {
      // Attentive peek posture above mobile composer bar: head tucked snugly (no neck gap) while eyes gaze down at typed text
      pose.offsets.head = { x: 0, y: 2 };
      const breath = Math.sin(t * 2.8);
      pose.offsets.neck = { x: 0, y: 0 };
      // Lower the hips and fold the shins inward across the lap.
      pose.offsets.pelvis = { x: 0, y: 38 };
      pose.offsets.left_hip = { x: 16, y: 0 };
      pose.offsets.right_hip = { x: -16, y: 0 };
      pose.scales = {
        head: { x: 1, y: .99 },
        left_lower_leg: { x: 1, y: 1.6 },
        right_lower_leg: { x: 1, y: 1.6 },
      };
      pose.offsets.chest = { x: 0, y: 3.5 + breath };
      pose.offsets.left_shoulder = { x: 2.5, y: -1 };
      pose.offsets.right_shoulder = { x: -2.5, y: -1 };
      pose.rotations = {
        left_thigh: 1.06, right_thigh: -1.06,
        left_lower_leg: -2.53, right_lower_leg: 2.4,
        left_ankle: 1.18, right_ankle: -1.1,
        chest: 0.01 * intensity,
        neck: 0.008 * intensity,
        head: (0.008 + Math.sin(t * 1.5) * 0.004) * intensity,
        left_shoulder: 0.03,
        right_shoulder: -0.03,
      };
      pose.facialOverrides = {
        eyeOpenness: 0.96,
        mouthShape: 'smile',
        smileIntensity: .45,
        jawOpening: 0,
        eyebrowPosition: -.04,
        headTilt: 0,
      };
      break;
    }

    case 'balance_head': {
      // Keeps the torso/neck/head subtly stabilized upright so objects on head_top stay balanced
      const microAdjust = Math.sin(t * 4.5) * 0.035;
      pose.headBalanceActive = true;
      pose.rotations = {
        neck: microAdjust,
        head: -microAdjust * 0.8,
      };
      break;
    }

    case 'wave': {
      const isLeft = step.target?.includes('left');
      const waveOsc = Math.sin(t * 8.8) * 0.36 * intensity;
      const wristOsc = Math.sin(t * 8.8 - 0.5) * 0.25 * intensity;
      if (isLeft) {
        pose.rotations = {
          chest: -0.05,
          left_shoulder: 0.14,
          left_upper_arm: 2.25,
          left_forearm: -0.45 + waveOsc,
          left_wrist: wristOsc,
          left_hand: wristOsc * 0.35,
          right_upper_arm: 0,
          right_forearm: 0,
          head: -0.06,
        };
      } else {
        pose.rotations = {
          chest: 0.05,
          right_shoulder: -0.14,
          right_upper_arm: -2.25,
          right_forearm: 0.45 + waveOsc,
          right_wrist: wristOsc,
          right_hand: wristOsc * 0.35,
          left_upper_arm: 0,
          left_forearm: 0,
          head: 0.06,
        };
      }
      break;
    }

    case 'raise_arms': {
      const target = (step.target ?? '').toLowerCase();
      const onlyLeft = target.includes('left') && !target.includes('right');
      const onlyRight = target.includes('right') && !target.includes('left');
      // Smooth continuous raise that stays lifted without snapping on loop boundaries
      const reach = step.loop
        ? Math.min(1, elapsedSec * 3.2) * intensity
        : Math.min(1, p * 2.8) * intensity;
      const topSway = Math.sin(t * 3.2) * 0.08 * reach;
      const topBob = Math.sin(t * 6.4) * 0.03 * reach;
      const breathe = Math.sin(t * 2.6) * 0.03 * reach;

      pose.leftHandPose = 'open';
      pose.rightHandPose = 'open';
      pose.offsets = {
        pelvis: { x: 0, y: -2 * reach },
        ...(onlyRight ? {} : { left_shoulder: { x: 4 * reach, y: -6 * reach } }),
        ...(onlyLeft ? {} : { right_shoulder: { x: -4 * reach, y: -6 * reach } }),
      };
      pose.rotations = {
        chest: 0.06 * reach,
        head: -0.06 * reach,
        ...(onlyRight
          ? {}
          : {
              left_shoulder: 0.32 * reach,
              left_upper_arm: (2.86 + topSway + breathe) * reach,
              left_forearm: (0.16 + topBob) * reach,
              left_wrist: -0.14 * reach,
            }),
        ...(onlyLeft
          ? {}
          : {
              right_shoulder: -0.32 * reach,
              right_upper_arm: (-2.86 - topSway - breathe) * reach,
              right_forearm: (-0.16 - topBob) * reach,
              right_wrist: 0.14 * reach,
            }),
      };
      pose.expressionTrigger = 'happy';
      pose.facialOverrides = {
        smileIntensity: 0.75 * reach,
        eyeOpenness: 1.0,
        eyebrowPosition: 0.4 * reach,
      };
      break;
    }

    case 'lower_arms': {
      pose.rotations = {
        left_shoulder: 0,
        left_upper_arm: 0,
        left_forearm: 0,
        left_wrist: 0,
        right_shoulder: 0,
        right_upper_arm: 0,
        right_forearm: 0,
        right_wrist: 0,
      };
      break;
    }

    case 'lift_leg': {
      const tgt = (step.target ?? '').toLowerCase();
      const isBoth =
        /\bboth\b|\ball\b|\balternat|\bmarch|\bhigh\s*knee|\blegs\b|پاها|پاهات|هر\s*دو|جفت/.test(tgt) ||
        (!tgt.includes('left') && !tgt.includes('right'));
      const isLeftSingle = !isBoth && tgt.includes('left');

      if (isBoth) {
        // Alternating high-knee leg lifts so lifting "both legs" reads dynamically and naturally in 2D front view
        const cycle = Math.sin(t * 4.2);
        const liftL = Math.max(0, cycle) * intensity;
        const liftR = Math.max(0, -cycle) * intensity;
        const sway = cycle * intensity;
        const activeLift = Math.max(liftL, liftR);
        pose.offsets.pelvis = { x: sway * 8, y: -9 * activeLift };
        if (liftL > 0.02) pose.offsets.left_hip = { x: -3 * liftL, y: -12 * liftL };
        if (liftR > 0.02) pose.offsets.right_hip = { x: 3 * liftR, y: -12 * liftR };
        pose.rotations = {
          pelvis: 0.1 * sway,
          waist: -0.06 * sway,
          chest: -0.09 * sway,
          head: 0.05 * sway,
          left_upper_arm: 0.55 - 0.35 * liftL + 0.45 * liftR,
          left_forearm: 0.55 * liftR + 0.25,
          right_upper_arm: -0.55 + 0.35 * liftR - 0.45 * liftL,
          right_forearm: -0.55 * liftL - 0.25,
          left_thigh: 1.12 * liftL,
          left_lower_leg: -1.28 * liftL,
          left_ankle: 0.24 * liftL,
          left_toe: 0.18 * liftL,
          right_thigh: -1.12 * liftR,
          right_lower_leg: 1.28 * liftR,
          right_ankle: -0.24 * liftR,
          right_toe: -0.18 * liftR,
        };
        pose.scales = {
          ...(liftL > 0.02 ? { left_thigh: { x: 1.06, y: Math.max(0.54, 1 - 0.44 * liftL) } } : {}),
          ...(liftR > 0.02 ? { right_thigh: { x: 1.06, y: Math.max(0.54, 1 - 0.44 * liftR) } } : {}),
        };
      } else {
        const lift = step.loop ? 0.68 + Math.sin(t * 3.4) * 0.28 : Math.sin(p * Math.PI);
        const amt = Math.max(0, lift) * intensity;
        const s = isLeftSingle ? 1 : -1;
        pose.offsets.pelvis = { x: 10 * s * amt, y: -8 * amt };
        if (isLeftSingle) {
          pose.offsets.left_hip = { x: -4 * amt, y: -13 * amt };
        } else {
          pose.offsets.right_hip = { x: 4 * amt, y: -13 * amt };
        }
        pose.rotations = {
          pelvis: 0.11 * s * amt,
          waist: -0.06 * s * amt,
          chest: -0.1 * s * amt,
          head: 0.06 * s * amt,
          left_upper_arm: (0.72 + (isLeftSingle ? 0.18 : 0)) * amt,
          left_forearm: 0.28 * amt,
          right_upper_arm: (-0.72 - (isLeftSingle ? 0 : 0.18)) * amt,
          right_forearm: -0.28 * amt,
          ...(isLeftSingle
            ? {
                left_thigh: 1.18 * amt,
                left_lower_leg: -1.32 * amt,
                left_ankle: 0.28 * amt,
                left_toe: 0.2 * amt,
              }
            : {
                right_thigh: -1.18 * amt,
                right_lower_leg: 1.32 * amt,
                right_ankle: -0.28 * amt,
                right_toe: -0.2 * amt,
              }),
        };
        pose.scales = isLeftSingle
          ? { left_thigh: { x: 1.06, y: Math.max(0.52, 1 - 0.45 * amt) } }
          : { right_thigh: { x: 1.06, y: Math.max(0.52, 1 - 0.45 * amt) } };
      }
      break;
    }

    case 'juggle_ball': {
      // Rhythmic alternating keepy-uppy kicks synced cleanly with football physics in renderer
      const cycle = (t * 2.0) % 1;
      const isRightTap = cycle < 0.5;
      const subPhase = isRightTap ? cycle * 2 : (cycle - 0.5) * 2;
      const lift = Math.sin(subPhase * Math.PI) * intensity;

      pose.offsets.pelvis = {
        x: (isRightTap ? -6 : 6) * lift,
        y: -4 * lift,
      };
      pose.rotations = {
        pelvis: (isRightTap ? -0.08 : 0.08) * lift,
        chest: (isRightTap ? 0.06 : -0.06) * lift,
        head: 0.12 + Math.sin(t * 4) * 0.04,
        left_upper_arm: 0.55 + (isRightTap ? 0.15 : -0.1) * lift,
        left_forearm: -0.55,
        right_upper_arm: -0.55 + (isRightTap ? 0.1 : -0.15) * lift,
        right_forearm: 0.55,
        left_thigh: isRightTap ? 0.04 : 0.46 * lift,
        left_lower_leg: isRightTap ? 0 : -0.56 * lift,
        right_thigh: isRightTap ? -0.46 * lift : -0.04,
        right_lower_leg: isRightTap ? 0.56 * lift : 0,
      };
      pose.scales = isRightTap
        ? { right_thigh: { x: 1.04, y: Math.max(0.58, 1 - 0.38 * lift) } }
        : { left_thigh: { x: 1.04, y: Math.max(0.58, 1 - 0.38 * lift) } };
      break;
    }

    case 'type_laptop': {
      // Lean attentively over laptop keyboard while fingers/wrists tap rhythmically
      const tapL = Math.sin(t * 16) * 0.18 * intensity;
      const tapR = Math.cos(t * 16 + 0.6) * 0.18 * intensity;
      const headScan = Math.sin(t * 2.4) * 0.05;
      pose.leftHandPose = 'open';
      pose.rightHandPose = 'open';
      pose.offsets.pelvis = { x: 0, y: 12 };
      pose.rotations = {
        spine: 0.08,
        chest: 0.1,
        head: 0.16 + headScan,
        left_shoulder: -0.12,
        right_shoulder: 0.12,
        left_upper_arm: 0.38 + tapL * 0.2,
        left_forearm: -1.18 + tapL * 0.55,
        left_wrist: 0.25 + tapL * 0.8,
        right_upper_arm: -0.38 + tapR * 0.2,
        right_forearm: 1.18 + tapR * 0.55,
        right_wrist: -0.25 + tapR * 0.8,
        left_index: -0.1 + tapL * 1.1,
        left_middle: tapR * 1.1,
        left_ring: 0.1 + tapL * 0.9,
        right_index: 0.1 + tapR * 1.1,
        right_middle: tapL * 1.1,
        right_ring: -0.1 + tapR * 0.9,
        left_thigh: -0.28,
        left_lower_leg: 0.3,
        right_thigh: 0.28,
        right_lower_leg: -0.3,
      };
      break;
    }

    case 'fly': {
      // Smooth takeoff & hovering flight pose with real articulated wing-beats + trailing legs
      const takeoff = step.loop ? Math.min(1, t * 1.8) : Math.sin(p * Math.PI);
      const wingPhase = t * 7.8;
      const wingBeat = Math.sin(wingPhase);
      const hoverY = (-64 * takeoff + Math.sin(wingPhase - 0.55) * 14) * intensity;
      const driftX = Math.sin(t * 1.7) * 18 * intensity;
      const armBeat = Math.sin(wingPhase - 0.2) * 0.22 * intensity;
      pose.offsets.root = { x: driftX, y: hoverY };
      pose.rotations = {
        pelvis: 0.1 * takeoff,
        spine: 0.1 * takeoff,
        chest: 0.12 * takeoff + wingBeat * 0.04,
        head: -0.18 * takeoff,
        left_shoulder: 0.16,
        right_shoulder: -0.16,
        left_upper_arm: 1.25 + armBeat,
        left_forearm: -0.35 - armBeat * 0.35,
        right_upper_arm: -1.25 - armBeat,
        right_forearm: 0.35 + armBeat * 0.35,
        left_thigh: 0.18 + Math.sin(t * 3.4) * 0.08,
        left_lower_leg: 0.32,
        right_thigh: -0.14 - Math.sin(t * 3.4) * 0.08,
        right_lower_leg: 0.24,
        left_wing: -0.1 + wingBeat * 0.68 * intensity,
        right_wing: 0.1 - wingBeat * 0.68 * intensity,
      };
      pose.scales = {
        left_wing: { x: 0.88 + Math.cos(wingPhase) * 0.16, y: 1.0 - Math.abs(wingBeat) * 0.08 },
        right_wing: { x: 0.88 + Math.cos(wingPhase) * 0.16, y: 1.0 - Math.abs(wingBeat) * 0.08 },
      };
      break;
    }

    case 'flap_wings': {
      const wingPhase = t * 8.2;
      const wingBeat = Math.sin(wingPhase);
      pose.offsets.pelvis = { x: 0, y: -Math.max(0, -wingBeat) * 8 * intensity };
      pose.rotations = {
        chest: wingBeat * 0.05 * intensity,
        left_wing: -0.12 + wingBeat * 0.72 * intensity,
        right_wing: 0.12 - wingBeat * 0.72 * intensity,
      };
      pose.scales = {
        left_wing: { x: 0.86 + Math.cos(wingPhase) * 0.18, y: 1.0 - Math.abs(wingBeat) * 0.08 },
        right_wing: { x: 0.86 + Math.cos(wingPhase) * 0.18, y: 1.0 - Math.abs(wingBeat) * 0.08 },
      };
      break;
    }

    case 'swim': {
      // Horizontal freestyle swim with alternating arm strokes and flutter kicks
      const stroke = t * 5.2;
      const kick = Math.sin(t * 11) * 0.32 * intensity;
      pose.offsets.root = {
        x: Math.sin(t * 2.1) * 12,
        y: -46 + Math.sin(t * 3.8) * 7,
      };
      pose.rotations = {
        pelvis: 0.88 + Math.sin(stroke) * 0.08,
        spine: 0.2,
        chest: 0.14,
        head: -0.52,
        left_upper_arm: 1.55 + Math.sin(stroke) * 0.95 * intensity,
        left_forearm: -0.55 + Math.cos(stroke) * 0.45,
        right_upper_arm: -1.55 + Math.sin(stroke + Math.PI) * 0.95 * intensity,
        right_forearm: 0.55 - Math.cos(stroke + Math.PI) * 0.45,
        left_thigh: kick,
        left_lower_leg: Math.max(0, -kick) * 0.65,
        right_thigh: -kick,
        right_lower_leg: Math.max(0, kick) * 0.65,
      };
      break;
    }

    case 'jump': {
      const reps = step.repetitions ?? 1;
      const cycle = (p * reps) % 1;
      let jumpY = 0;
      let kneeBend = 0;
      let armLift = 0;
      let squashX = 1;
      let squashY = 1;

      if (cycle < 0.2) {
        const k = cycle / 0.2;
        jumpY = 12 * k * intensity;
        kneeBend = 0.45 * k * intensity;
        armLift = -0.35 * k;
        squashX = 1 + 0.07 * k;
        squashY = 1 - 0.07 * k;
      } else if (cycle < 0.72) {
        const air = (cycle - 0.2) / 0.52;
        const arc = Math.sin(air * Math.PI);
        jumpY = -92 * arc * intensity;
        kneeBend = -0.15 * arc;
        armLift = 1.65 * arc * intensity;
        squashX = 1 - 0.05 * arc;
        squashY = 1 + 0.06 * arc;
      } else {
        const land = (cycle - 0.72) / 0.28;
        const settle = Math.sin(land * Math.PI);
        jumpY = 10 * settle * intensity;
        kneeBend = 0.35 * settle;
        squashX = 1 + 0.08 * settle;
        squashY = 1 - 0.08 * settle;
      }

      pose.offsets.root = { x: 0, y: jumpY };
      pose.scales.pelvis = { x: squashX, y: squashY };
      pose.rotations = {
        left_upper_arm: 0.2 + armLift,
        right_upper_arm: -0.2 - armLift,
        left_forearm: -0.35,
        right_forearm: 0.35,
        left_thigh: kneeBend * 0.6,
        left_lower_leg: -kneeBend * 0.85,
        right_thigh: -kneeBend * 0.6,
        right_lower_leg: kneeBend * 0.85,
      };
      break;
    }

    case 'rotate': {
      const totalAngleDeg = step.angle ?? 360;
      const rad = ((totalAngleDeg * Math.PI) / 180) * p;
      const cosSpin = Math.cos(rad);
      const scaleX = Math.abs(cosSpin) < 0.16 ? (cosSpin >= 0 ? 0.16 : -0.16) : cosSpin;
      pose.scales.root = { x: scaleX, y: 1 + Math.abs(Math.sin(rad)) * 0.04 };
      pose.offsets.root = { x: 0, y: -Math.abs(Math.sin(rad)) * 18 * intensity };
      pose.rotations = {
        left_upper_arm: 0.85 * intensity,
        right_upper_arm: -0.85 * intensity,
        left_forearm: -0.4,
        right_forearm: 0.4,
      };
      break;
    }

    case 'eat': {
      // Natural 4-phase eating cycle: smooth reach -> bite at mouth -> lower to chest while chewing -> repeat
      const reps = Math.max(1, step.repetitions ?? 2);
      const repIdx = Math.min(reps - 1, Math.floor(p * reps));
      const cycle = (p * reps) % 1 || (p >= 1 ? 1 : 0);
      const isLastRep = repIdx >= reps - 1;
      const easeCos = (u: number) => 0.5 - 0.5 * Math.cos(Math.max(0, Math.min(1, u)) * Math.PI);

      let liftWeight = 0;
      let targetX = mouthWorldPos.x + 18;
      let targetY = mouthWorldPos.y + 12;
      let headLean = 0;
      let biteDip = 0;

      if (cycle < 0.28) {
        const k = easeCos(cycle / 0.28);
        liftWeight = k;
        targetX = mouthWorldPos.x + 22 - 8 * k;
        targetY = mouthWorldPos.y + 20 - 8 * k;
        headLean = 0.09 * k;
      } else if (cycle < 0.48) {
        const bPhase = (cycle - 0.28) / 0.2;
        biteDip = Math.sin(bPhase * Math.PI);
        liftWeight = 1;
        targetX = mouthWorldPos.x + 12 - 2 * biteDip;
        targetY = mouthWorldPos.y + 10 - 3 * biteDip;
        headLean = 0.13 + 0.06 * biteDip;
        pose.chewingActive = true;
      } else if (cycle < 0.86) {
        const lowerT = easeCos(Math.min(1, (cycle - 0.48) / 0.18));
        const chewBob = Math.sin((cycle - 0.48) * 18) * 2.2;
        liftWeight = 1 - 0.54 * lowerT;
        targetX = mouthWorldPos.x + 12 + 22 * lowerT;
        targetY = mouthWorldPos.y + 10 + 44 * lowerT + chewBob;
        headLean = 0.13 * (1 - lowerT) + Math.sin((cycle - 0.48) * 18) * 0.035;
        pose.chewingActive = true;
      } else {
        const endK = easeCos((cycle - 0.86) / 0.14);
        liftWeight = isLastRep ? 0.46 * (1 - endK) : 0.46;
        targetX = mouthWorldPos.x + 34;
        targetY = mouthWorldPos.y + 54;
        headLean = 0.04 * (1 - endK);
      }

      pose.handGripClosed = 'right';
      pose.rightHandPose = step.rightHandPose ?? 'grip';
      pose.leftHandPose = step.leftHandPose ?? 'open';
      pose.rotations = {
        head: headLean,
        chest: 0.04 * liftWeight,
        left_upper_arm: 0.08 * liftWeight,
        left_forearm: -0.16 * liftWeight,
        right_wrist: -0.32 * liftWeight,
        right_hand: 0.12 * liftWeight,
      };
      pose.ikTargets.push({
        chain: 'right_arm',
        targetX,
        targetY,
        weight: liftWeight,
        bendDirection: -1,
      });
      break;
    }

    case 'pick_up': {
      const dip = Math.sin(p * Math.PI);
      pose.rightHandPose = dip > 0.42 ? 'grip' : 'pinch';
      pose.handGripClosed = dip > 0.42 ? 'right' : null;
      pose.offsets.pelvis = { x: 0, y: 18 * dip };
      pose.rotations = {
        spine: 0.16 * dip,
        chest: 0.14 * dip,
        left_thigh: 0.35 * dip,
        left_lower_leg: -0.45 * dip,
        right_thigh: -0.35 * dip,
        right_lower_leg: 0.45 * dip,
      };
      pose.ikTargets.push({
        chain: 'right_arm',
        targetX: 46,
        targetY: -18 * (1 - dip) - 8,
        weight: dip,
        bendDirection: -1,
      });
      break;
    }

    case 'wear': {
      const targetStr = (step.target ?? '').toLowerCase();
      const isGlasses = /\b(glass|sunglass|shade|mask|eye)\b|عینک|ماسک|نقاب|چشم/.test(targetStr);
      const isNeck = /\b(neck|scarf|tie|bowtie|necklace)\b|گردن|شال|دستمال|کراوات|پاپیون|گردنبند/.test(targetStr);
      const isWaist = /\b(waist|belt|sash)\b|کمر|کمربند/.test(targetStr);
      const isChest = /\b(chest|badge|medal|pin|brooch)\b|سینه|نشان|مدال/.test(targetStr);
      const isWrist = /\b(wrist|watch|bracelet)\b|مچ|ساعت|دستبند/.test(targetStr);
      const endY = isGlasses ? -236 : isNeck ? -168 : isChest ? -136 : isWaist ? -84 : isWrist ? -128 : -282;
      const startY = isGlasses ? -136 : isNeck ? -118 : isChest ? -102 : isWaist ? -112 : isWrist ? -104 : -156;
      const baseHandX = isWaist ? 34 : isChest ? 20 : isWrist ? 24 : isGlasses ? 30 : 28;

      // 3-phase real-time choreography: hold at front (0..0.28) -> lift onto socket (0.28..0.76) -> click & release (0.76..1)
      let liftK = 0;
      let reachWeight = 1;
      let handY = startY;
      let handX = baseHandX;
      if (p < 0.28) {
        const k = p / 0.28;
        const e = 0.5 - 0.5 * Math.cos(k * Math.PI);
        liftK = 0.08 * e;
        reachWeight = Math.min(1, 0.35 + 0.65 * e);
        handY = startY + (endY - startY) * liftK;
        pose.leftHandPose = 'pinch';
        pose.rightHandPose = 'pinch';
      } else if (p < 0.76) {
        const k = (p - 0.28) / 0.48;
        const e = 0.5 - 0.5 * Math.cos(k * Math.PI);
        liftK = 0.08 + 0.92 * e;
        handY = startY + (endY - startY) * liftK;
        handX = baseHandX - 3 * e;
        pose.leftHandPose = 'pinch';
        pose.rightHandPose = 'pinch';
      } else {
        const k = (p - 0.76) / 0.24;
        const e = 0.5 - 0.5 * Math.cos(k * Math.PI);
        liftK = 1;
        reachWeight = Math.max(0, 1 - e);
        handY = endY + (isWaist ? -12 : 26) * e;
        handX = baseHandX - 3 + 16 * e;
        pose.leftHandPose = k > 0.45 ? 'open' : 'pinch';
        pose.rightHandPose = k > 0.45 ? 'open' : 'pinch';
      }

      pose.wearActive = {
        action: 'wear',
        progress01: p,
        target: step.target,
      };
      pose.rotations = {
        head: isWaist || isChest ? 0.14 * Math.sin(p * Math.PI) : isGlasses ? -0.05 * Math.sin(p * Math.PI) : -0.08 * Math.sin(p * Math.PI),
        chest: (isWaist ? 0.08 : -0.03) * Math.sin(p * Math.PI),
      };
      pose.ikTargets.push(
        {
          chain: 'right_arm',
          targetX: handX,
          targetY: handY,
          weight: reachWeight,
          bendDirection: -1,
        },
        {
          chain: 'left_arm',
          targetX: -handX,
          targetY: handY,
          weight: reachWeight,
          bendDirection: 1,
        }
      );
      break;
    }

    case 'remove_wearable': {
      const targetStr = (step.target ?? '').toLowerCase();
      const isGlasses = /\b(glass|sunglass|shade|mask|eye)\b|عینک|ماسک|نقاب|چشم/.test(targetStr);
      const isNeck = /\b(neck|scarf|tie|bowtie|necklace)\b|گردن|شال|دستمال|کراوات|پاپیون|گردنبند/.test(targetStr);
      const isWaist = /\b(waist|belt|sash)\b|کمر|کمربند/.test(targetStr);
      const isChest = /\b(chest|badge|medal|pin|brooch)\b|سینه|نشان|مدال/.test(targetStr);
      const isWrist = /\b(wrist|watch|bracelet)\b|مچ|ساعت|دستبند/.test(targetStr);
      const endY = isGlasses ? -236 : isNeck ? -168 : isChest ? -136 : isWaist ? -84 : isWrist ? -128 : -282;
      const startY = isWaist ? -112 : -136;
      const baseHandX = isWaist ? 34 : isChest ? 20 : 28;

      let reachWeight = 1;
      let handY = endY;
      let handX = baseHandX;
      if (p < 0.24) {
        const k = p / 0.24;
        reachWeight = Math.min(1, k);
        handY = endY + 12 * (1 - k);
      } else if (p < 0.78) {
        const k = (p - 0.24) / 0.54;
        const e = 0.5 - 0.5 * Math.cos(k * Math.PI);
        handY = endY + (startY - endY) * e;
        handX = baseHandX + 4 * e;
      } else {
        const k = (p - 0.78) / 0.22;
        reachWeight = Math.max(0, 1 - k);
        handY = startY + 18 * k;
      }

      pose.wearActive = {
        action: 'remove_wearable',
        progress01: p,
        target: step.target,
      };
      pose.leftHandPose = p < 0.78 ? 'pinch' : 'open';
      pose.rightHandPose = p < 0.78 ? 'pinch' : 'open';
      pose.ikTargets.push(
        {
          chain: 'right_arm',
          targetX: handX,
          targetY: handY,
          weight: reachWeight,
          bendDirection: -1,
        },
        {
          chain: 'left_arm',
          targetX: -handX,
          targetY: handY,
          weight: reachWeight,
          bendDirection: 1,
        }
      );
      break;
    }

    case 'stick_tongue': {
      const env = step.loop
        ? Math.min(1, 0.78 + Math.sin(t * 7.5) * 0.22)
        : Math.sin(Math.min(1, p) * Math.PI);
      const tongueOut = Math.max(0, Math.min(1, env * intensity));
      const wiggle = Math.sin(t * 9.0) * 0.08 * tongueOut;
      pose.expressionTrigger = 'playful';
      pose.rotations = {
        head: (0.14 + wiggle) * tongueOut,
        neck: 0.05 * tongueOut,
        chest: -0.04 * tongueOut,
      };
      pose.facialOverrides = {
        tongueVisibility: Math.max(0.2, Math.min(1, 0.35 + tongueOut * 0.65)),
        jawOpening: Math.max(0.2, Math.min(0.75, 0.3 + tongueOut * 0.35)),
        smileIntensity: 0.92,
        eyebrowPosition: 0.42 * tongueOut,
        eyebrowTilt: -0.18 * tongueOut,
        headTilt: (0.14 + wiggle) * tongueOut,
      };
      break;
    }

    case 'sit': {
      const sway = Math.sin(t * 1.4) * 0.03;
      pose.offsets.pelvis = { x: 0, y: 22 };
      pose.rotations = {
        spine: 0.05,
        chest: 0.03 + sway * 0.5,
        head: -0.03 + sway,
        left_thigh: 0.14,
        left_lower_leg: -0.14,
        left_foot: 0.06,
        right_thigh: -0.14,
        right_lower_leg: 0.14,
        right_foot: -0.06,
        left_upper_arm: 0.42,
        left_forearm: -0.92,
        right_upper_arm: -0.42,
        right_forearm: 0.92,
      };
      pose.scales = {
        left_thigh: { x: 1.04, y: 0.62 },
        right_thigh: { x: 1.04, y: 0.62 },
      };
      break;
    }

    case 'whistle': {
      const groove = Math.sin(t * 5.2) * 0.08 * intensity;
      const bounce = Math.sin(t * 10.4) * 0.03 * intensity;
      pose.rotations = {
        head: groove + bounce,
        chest: groove * 0.35,
      };
      pose.offsets.head = { x: groove * 12, y: Math.abs(bounce) * -28 };
      break;
    }

    case 'blow_kiss': {
      // 3-phase romantic blow kiss positioned organically at the lips:
      // 0.00..0.36: bring right hand gently up to lips & tilt head affectionately
      // 0.36..0.54: kiss fingertips at lips with sweet pursed lips & soft winking eyes
      // 0.54..1.00: sweep right hand open-palm gracefully forward & upward to blow/launch pixel hearts
      const phase = step.loop ? (p % 1) : p;
      const ease = (x: number) => x * x * (3 - 2 * x);

      // Resting side position near hip
      const restArmX = 42;
      const restArmY = mouthWorldPos.y + 65;

      // Exact lips position
      const lipsX = mouthWorldPos.x + 8;
      const lipsY = mouthWorldPos.y + 4;

      // Forward sweep release position
      const launchX = mouthWorldPos.x + 58;
      const launchY = mouthWorldPos.y - 16;

      let handX = lipsX;
      let handY = lipsY;
      let headTilt = -0.12;
      let jaw = 0.22;
      let smile = 0.85;
      let eyeOpen = 0.72;

      if (phase < 0.36) {
        const k = ease(phase / 0.36);
        handX = restArmX + (lipsX - restArmX) * k;
        handY = restArmY + (lipsY - restArmY) * k;
        headTilt = -0.1 * k;
        jaw = 0.12 + 0.1 * k;
        smile = 0.65 + 0.25 * k;
        eyeOpen = 0.9 - 0.22 * k;
      } else if (phase < 0.54) {
        const k = ease((phase - 0.36) / 0.18);
        handX = lipsX - 2 * Math.sin(k * Math.PI);
        handY = lipsY - 1 * Math.sin(k * Math.PI);
        headTilt = -0.12;
        jaw = 0.22;
        smile = 0.88;
        eyeOpen = 0.62;
      } else {
        const k = ease((phase - 0.54) / 0.46);
        handX = lipsX + (launchX - lipsX) * k;
        handY = lipsY + (launchY - lipsY) * k - Math.sin(k * Math.PI) * 14;
        headTilt = -0.12 + 0.18 * k;
        jaw = 0.2 + 0.14 * Math.sin(k * Math.PI);
        smile = 0.96;
        eyeOpen = 0.85 + 0.15 * k;
      }

      pose.ikTargets.push({
        chain: 'right_arm',
        targetX: handX,
        targetY: handY,
        weight: 1,
        bendDirection: -1,
      });

      pose.rightHandPose = phase < 0.5 ? 'pinch' : 'open';
      pose.leftHandPose = 'open';
      pose.rotations = {
        head: headTilt * intensity,
        chest: (phase >= 0.54 ? 0.07 : -0.05) * intensity,
        left_upper_arm: 0.16,
        left_forearm: -0.25,
      };
      pose.offsets.head = {
        x: (phase >= 0.54 ? 4 : 0) * intensity,
        y: (phase >= 0.36 && phase < 0.54 ? -2 : 0) * intensity,
      };
      pose.expressionTrigger = 'happy';
      pose.facialOverrides = {
        smileIntensity: smile,
        jawOpening: jaw,
        eyeOpenness: eyeOpen,
        headTilt: headTilt * 0.8,
        eyebrowPosition: 0.32,
      };
      break;
    }

    case 'repair': {
      // Mechanic tightening/wrenching action:
      // Gorilla leans in focused over engine/motor, rotates wrist/forearm in tightening torque strokes,
      // and steadies with left hand.
      const beat = t * 7.5;
      const torqueStroke = Math.sin(beat);
      const torqueForward = Math.max(0, torqueStroke);
      const cyclePause = Math.sin(t * 1.8) > 0.7; // Periodic inspection pause

      pose.rightHandPose = 'grip';
      pose.leftHandPose = 'grip';
      pose.offsets.pelvis = { x: 0, y: 7 * intensity };
      pose.offsets.chest = { x: 4 * intensity, y: 3 * intensity };
      pose.offsets.head = { x: 6 * intensity, y: 5 * intensity };

      // Left arm stabilizes on the vehicle/table
      pose.ikTargets.push({
        chain: 'left_arm',
        targetX: mouthWorldPos.x - 32,
        targetY: mouthWorldPos.y + 72,
        weight: 0.92,
        bendDirection: 1,
      });

      // Right arm turns the wrench
      const wrenchWiggle = cyclePause ? 0 : torqueStroke * 0.32 * intensity;
      pose.rotations = {
        pelvis: 0.06 * intensity,
        chest: 0.18 * intensity,
        neck: 0.08 * intensity,
        head: 0.22 * intensity,
        right_shoulder: -0.16 * intensity,
        right_upper_arm: (0.48 + (cyclePause ? 0 : torqueForward * 0.18)) * intensity,
        right_forearm: (-0.88 + wrenchWiggle) * intensity,
        right_wrist: (0.28 + wrenchWiggle * 1.4) * intensity,
      };

      pose.facialOverrides = {
        eyebrowPosition: 0.38,
        eyebrowTilt: 0.32,
        eyeOpenness: 0.88,
        smileIntensity: 0.35,
        jawOpening: 0.14,
      };
      break;
    }

    case 'steer': {
      const bank = Math.sin(t * 2.2) * 0.16 * intensity;
      pose.handGripClosed = 'both';
      pose.leftHandPose = 'grip';
      pose.rightHandPose = 'grip';
      pose.offsets.pelvis = { x: 0, y: 20 + Math.sin(t * 14) * 1.1 };
      pose.rotations = {
        chest: bank * 0.3,
        head: bank * 0.22,
        left_thigh: 0.12,
        left_lower_leg: -0.12,
        right_thigh: -0.12,
        right_lower_leg: 0.12,
        left_upper_arm: 0.44 + bank * 0.45,
        left_forearm: -0.96 + bank * 0.25,
        left_wrist: bank * 0.3,
        right_upper_arm: -0.44 + bank * 0.45,
        right_forearm: 0.96 + bank * 0.25,
        right_wrist: bank * 0.3,
      };
      pose.scales = {
        left_thigh: { x: 1.04, y: 0.62 },
        right_thigh: { x: 1.04, y: 0.62 },
      };
      break;
    }

    case 'hold': {
      const tgt = (step.target ?? '').toLowerCase();
      const isBoth = tgt.includes('both');
      const isLeft = !isBoth && tgt.includes('left');
      if (isBoth) {
        pose.handGripClosed = 'both';
        pose.leftHandPose = step.leftHandPose ?? 'grip';
        pose.rightHandPose = step.rightHandPose ?? 'grip';
        pose.offsets.left_shoulder = { x: 10, y: 3 };
        pose.offsets.right_shoulder = { x: -10, y: 3 };
        pose.ikTargets.push(
          {
            chain: 'left_arm',
            targetX: -14,
            targetY: -124,
            weight: 1,
            bendDirection: 1,
          },
          {
            chain: 'right_arm',
            targetX: 14,
            targetY: -124,
            weight: 1,
            bendDirection: -1,
          }
        );
      } else if (isLeft) {
        pose.handGripClosed = 'left';
        pose.leftHandPose = step.leftHandPose ?? 'grip';
        pose.rotations = {
          left_upper_arm: 0.25,
          left_forearm: -1.15,
          left_wrist: 0.25,
        };
      } else {
        pose.handGripClosed = 'right';
        pose.rightHandPose = step.rightHandPose ?? 'grip';
        pose.rotations = {
          right_upper_arm: -0.25,
          right_forearm: 1.15,
          right_wrist: -0.25,
        };
      }
      break;
    }

    case 'clap': {
      // Rhythmic two-handed clapping in front of chest center (palms genuinely meet at x=0)
      const beat = t * 9.5;
      const gap = (0.5 + 0.5 * Math.sin(beat)) * 22; // 0 (palms touching) .. 22px apart
      const slapImpact = Math.max(0, -Math.sin(beat));
      pose.leftHandPose = 'clap';
      pose.rightHandPose = 'clap';
      pose.offsets.pelvis = { x: 0, y: -slapImpact * 4 * intensity };
      pose.offsets.left_shoulder = { x: 11, y: 3 };
      pose.offsets.right_shoulder = { x: -11, y: 3 };
      pose.rotations = {
        chest: -0.04 * slapImpact,
        head: Math.sin(beat * 0.5) * 0.08 * intensity,
        left_wrist: -0.28,
        right_wrist: 0.28,
      };
      pose.ikTargets.push(
        {
          chain: 'left_arm',
          targetX: -(4 + gap),
          targetY: -132 - slapImpact * 4,
          weight: 1,
          bendDirection: 1,
        },
        {
          chain: 'right_arm',
          targetX: 4 + gap,
          targetY: -132 - slapImpact * 4,
          weight: 1,
          bendDirection: -1,
        }
      );
      break;
    }

    case 'hand_gesture': {
      const raw = (step.target ?? 'right:thumbs_up').toLowerCase();
      const useBoth = raw.includes('both');
      const useLeft = !useBoth && raw.includes('left');
      const poseMatch = raw.match(/(middle_finger|thumbs_up|peace|point|pinch|grip|closed|clap|open)/);
      const gesture: HandPoseName = (poseMatch?.[1] as HandPoseName) ?? 'thumbs_up';
      const raise = Math.min(1, p * 3.2) * intensity;
      const bob = Math.sin(t * 4.5) * 0.05 * intensity;
      const isPointingSide = gesture === 'point';

      if (useLeft || useBoth) {
        pose.leftHandPose = step.leftHandPose ?? gesture;
      }
      if (!useLeft || useBoth) {
        pose.rightHandPose = step.rightHandPose ?? gesture;
      }
      if (gesture === 'closed' || gesture === 'grip' || gesture === 'middle_finger' || gesture === 'thumbs_up' || gesture === 'pinch') {
        pose.handGripClosed = useBoth ? 'both' : useLeft ? 'left' : 'right';
      }

      const armBlock = (side: 'left' | 'right') => {
        const s = side === 'left' ? 1 : -1;
        if (isPointingSide) {
          return {
            [`${side}_shoulder`]: 0.08 * s * raise,
            [`${side}_upper_arm`]: 1.15 * s * raise,
            [`${side}_forearm`]: (0.45 + bob) * s * raise,
            [`${side}_wrist`]: -0.05 * s,
          };
        }
        return {
          [`${side}_shoulder`]: -0.06 * s * raise,
          [`${side}_upper_arm`]: 0.72 * s * raise,
          [`${side}_forearm`]: (2.25 + bob) * s * raise,
          [`${side}_wrist`]: 0.14 * s,
        };
      };

      pose.offsets = {
        ...(useLeft || useBoth ? { left_shoulder: { x: 6 * raise, y: -2 * raise } } : {}),
        ...(!useLeft || useBoth ? { right_shoulder: { x: -6 * raise, y: -2 * raise } } : {}),
      };
      pose.rotations = {
        head: useBoth ? 0 : (useLeft ? -0.1 : 0.1) * raise,
        chest: useBoth ? -0.04 * raise : (useLeft ? 0.04 : -0.04) * raise,
        ...(useLeft || useBoth ? armBlock('left') : {}),
        ...(!useLeft || useBoth ? armBlock('right') : {}),
      };
      break;
    }

    case 'cheer': {
      const pump = Math.sin(t * 7) * 0.22 * intensity;
      pose.offsets = {
        pelvis: { x: 0, y: -Math.abs(Math.sin(t * 7)) * 7 * intensity },
        left_shoulder: { x: 3, y: -4 },
        right_shoulder: { x: -3, y: -4 },
      };
      pose.rotations = {
        chest: -0.05,
        head: -0.1,
        left_shoulder: 0.24,
        left_upper_arm: 2.74 + pump,
        left_forearm: 0.14,
        right_shoulder: -0.24,
        right_upper_arm: -2.74 - pump,
        right_forearm: -0.14,
      };
      break;
    }

    case 'kick': {
      const kickArc = Math.sin(p * Math.PI);
      pose.offsets.pelvis = { x: -8 * kickArc, y: -5 * kickArc };
      pose.rotations = {
        pelvis: -0.12 * kickArc,
        chest: 0.12 * kickArc,
        left_upper_arm: 0.75 * kickArc,
        right_upper_arm: -0.65 * kickArc,
        right_thigh: -0.85 * kickArc * intensity,
        right_lower_leg: 0.52 * kickArc,
      };
      pose.scales = {
        right_thigh: { x: 1.04, y: Math.max(0.65, 1 - 0.3 * kickArc) },
      };
      break;
    }

    case 'shoot': {
      const tgt = (step.target ?? '').toLowerCase();
      const useLeft = tgt.includes('left');
      const reps = Math.max(1, step.repetitions ?? 3);
      const sp = p >= 1 && !step.loop ? 1 : (p * reps) % 1;
      const recoil = sp < 0.35 ? Math.sin((sp / 0.35) * Math.PI) * intensity : 0;

      pose.handGripClosed = useLeft ? 'left' : 'right';
      if (useLeft) {
        pose.leftHandPose = step.leftHandPose ?? 'grip';
        pose.offsets = {
          pelvis: { x: recoil * 3, y: recoil * 2 },
          left_shoulder: { x: -2, y: -2 },
        };
        pose.rotations = {
          chest: -0.05 - recoil * 0.06,
          head: 0.04 + recoil * 0.05,
          left_shoulder: 0.1,
          left_upper_arm: 1.44 + recoil * 0.24,
          left_forearm: 0.16 + recoil * 0.14,
          left_wrist: 0.08 - recoil * 0.14,
          right_upper_arm: -0.35,
          right_forearm: 0.65,
        };
      } else {
        pose.rightHandPose = step.rightHandPose ?? 'grip';
        pose.offsets = {
          pelvis: { x: -recoil * 3, y: recoil * 2 },
          right_shoulder: { x: 2, y: -2 },
        };
        pose.rotations = {
          chest: 0.05 + recoil * 0.06,
          head: -0.04 - recoil * 0.05,
          right_shoulder: -0.1,
          right_upper_arm: -1.44 - recoil * 0.24,
          right_forearm: -0.16 - recoil * 0.14,
          right_wrist: -0.08 + recoil * 0.14,
          left_upper_arm: 0.35,
          left_forearm: -0.65,
        };
      }
      break;
    }

    case 'throw': {
      const tgt = (step.target ?? '').toLowerCase();
      const useLeft = tgt.includes('left');
      const s = useLeft ? 1 : -1;
      const clampedP = Math.max(0, Math.min(1, p));

      let upperArm = 0;
      let forearm = 0;
      let wrist = 0;
      let chestRot = 0;
      let headRot = 0;
      let pelvisOffY = 0;

      if (clampedP < 0.38) {
        const w = Math.sin((clampedP / 0.38) * Math.PI * 0.5);
        upperArm = (useLeft ? -0.75 : 0.75) * w;
        forearm = (useLeft ? 1.25 : -1.25) * w;
        wrist = (useLeft ? -0.2 : 0.2) * w;
        chestRot = -0.16 * s * w;
        headRot = 0.12 * s * w;
        pelvisOffY = 4 * w;
        pose.handGripClosed = useLeft ? 'left' : 'right';
        if (useLeft) pose.leftHandPose = step.leftHandPose ?? 'grip';
        else pose.rightHandPose = step.rightHandPose ?? 'grip';
      } else if (clampedP < 0.58) {
        const r = (clampedP - 0.38) / 0.20;
        const ease = 0.5 - 0.5 * Math.cos(r * Math.PI);
        const startArm = useLeft ? -0.75 : 0.75;
        const endArm = useLeft ? 1.95 : -1.95;
        upperArm = startArm + (endArm - startArm) * ease;
        const startFore = useLeft ? 1.25 : -1.25;
        const endFore = useLeft ? 0.12 : -0.12;
        forearm = startFore + (endFore - startFore) * ease;
        wrist = 0;
        chestRot = (-0.16 + 0.34 * ease) * s;
        headRot = (0.12 - 0.22 * ease) * s;
        pelvisOffY = 4 - 9 * ease;
        if (clampedP < 0.42) {
          pose.handGripClosed = useLeft ? 'left' : 'right';
          if (useLeft) pose.leftHandPose = step.leftHandPose ?? 'grip';
          else pose.rightHandPose = step.rightHandPose ?? 'grip';
        } else {
          if (useLeft) pose.leftHandPose = 'open';
          else pose.rightHandPose = 'open';
        }
      } else {
        const f = (clampedP - 0.58) / 0.42;
        const endArm = useLeft ? 1.95 : -1.95;
        const settleArm = useLeft ? 0.65 : -0.65;
        upperArm = endArm + (settleArm - endArm) * f;
        forearm = (useLeft ? 0.12 : -0.12) * (1 - f);
        chestRot = 0.18 * s * (1 - f * 0.7);
        headRot = -0.10 * s * (1 - f * 0.5);
        pelvisOffY = -5 * (1 - f);
        if (useLeft) pose.leftHandPose = 'open';
        else pose.rightHandPose = 'open';
      }

      pose.offsets.pelvis = { x: -4 * s * Math.sin(clampedP * Math.PI), y: pelvisOffY * intensity };
      const stepKnee = Math.sin(clampedP * Math.PI) * 0.22 * intensity;
      pose.rotations = {
        chest: chestRot * intensity,
        waist: chestRot * 0.45 * intensity,
        head: headRot * intensity,
        ...(useLeft
          ? {
              left_upper_arm: upperArm * intensity,
              left_forearm: forearm * intensity,
              left_wrist: wrist * intensity,
              right_upper_arm: -0.45 * intensity,
              right_forearm: -0.45 * intensity,
              left_thigh: stepKnee,
              left_lower_leg: -stepKnee * 1.1,
            }
          : {
              right_upper_arm: upperArm * intensity,
              right_forearm: forearm * intensity,
              right_wrist: wrist * intensity,
              left_upper_arm: 0.45 * intensity,
              left_forearm: 0.45 * intensity,
              right_thigh: -stepKnee,
              right_lower_leg: stepKnee * 1.1,
            }),
      };
      break;
    }

    case 'walk_in_place': {
      const stride = Math.sin(t * 6.5) * intensity;
      const liftL = Math.max(0, stride);
      const liftR = Math.max(0, -stride);
      pose.offsets.pelvis = { x: 0, y: Math.abs(Math.cos(t * 6.5)) * 5 };
      pose.rotations = {
        chest: stride * 0.06,
        left_upper_arm: -stride * 0.35,
        left_forearm: -0.1,
        right_upper_arm: -stride * 0.35,
        right_forearm: 0.1,
        left_thigh: liftL * 0.32,
        left_lower_leg: -liftL * 0.42,
        right_thigh: -liftR * 0.32,
        right_lower_leg: liftR * 0.42,
      };
      pose.scales = {
        left_thigh: { x: 1.02, y: 1 - 0.22 * liftL },
        right_thigh: { x: 1.02, y: 1 - 0.22 * liftR },
      };
      break;
    }

    case 'think_pose': {
      pose.rightHandPose = 'pinch';
      pose.rotations = {
        head: 0.14,
        chest: 0.04,
        left_upper_arm: 0.15,
        left_forearm: -0.55,
      };
      pose.ikTargets.push({
        chain: 'right_arm',
        targetX: mouthWorldPos.x + 14,
        targetY: mouthWorldPos.y + 18,
        weight: 0.9,
        bendDirection: -1,
      });
      break;
    }

    case 'nod': {
      pose.rotations = {
        head: Math.sin(t * 7.5) * 0.18 * intensity,
      };
      break;
    }

    case 'shake_head': {
      pose.offsets.head = { x: Math.sin(t * 10) * 5 * intensity, y: 0 };
      pose.rotations = {
        head: Math.sin(t * 10) * 0.12 * intensity,
      };
      break;
    }

    case 'reach_ik': {
      if (step.ikTarget) {
        pose.ikTargets.push({
          chain: step.ikTarget.chain,
          targetX: step.ikTarget.offsetX,
          targetY: step.ikTarget.offsetY,
          weight: Math.min(1, p * 2),
          bendDirection: step.ikTarget.chain.startsWith('left') ? 1 : -1,
        });
      }
      break;
    }

    case 'custom_pose': {
      const kfs = step.keyframes;
      if (kfs && kfs.length > 0) {
        const sorted = [...kfs].sort((a, b) => a.at - b.at);
        const reps = Math.max(1, step.repetitions ?? 1);
        const cyclePos = step.loop ? p : (p * reps) % 1 || (p >= 1 ? 1 : 0);

        let prev = sorted[0];
        let next = sorted[sorted.length - 1];
        for (let i = 0; i < sorted.length; i++) {
          if (sorted[i].at <= cyclePos) prev = sorted[i];
          if (sorted[i].at >= cyclePos) {
            next = sorted[i];
            break;
          }
        }

        const span = next.at - prev.at;
        const rawLocal = span > 0.0001 ? Math.max(0, Math.min(1, (cyclePos - prev.at) / span)) : 0;
        // Cosine ease-in-out for organic non-mechanical motion transitions
        const ease = 0.5 - 0.5 * Math.cos(rawLocal * Math.PI);

        const allRotBones = new Set<string>([
          ...Object.keys(prev.boneRotations ?? {}),
          ...Object.keys(next.boneRotations ?? {}),
        ]);
        for (const bId of allRotBones) {
          const a = prev.boneRotations?.[bId] ?? 0;
          const b = next.boneRotations?.[bId] ?? 0;
          pose.rotations[bId as BoneId] = (a + (b - a) * ease) * intensity;
        }

        const allOffBones = new Set<string>([
          ...Object.keys(prev.boneOffsets ?? {}),
          ...Object.keys(next.boneOffsets ?? {}),
        ]);
        for (const bId of allOffBones) {
          const a = prev.boneOffsets?.[bId] ?? { x: 0, y: 0 };
          const b = next.boneOffsets?.[bId] ?? { x: 0, y: 0 };
          pose.offsets[bId as BoneId] = {
            x: (a.x + (b.x - a.x) * ease) * intensity,
            y: (a.y + (b.y - a.y) * ease) * intensity,
          };
        }

        const allScaleBones = new Set<string>([
          ...Object.keys(prev.boneScales ?? {}),
          ...Object.keys(next.boneScales ?? {}),
        ]);
        for (const bId of allScaleBones) {
          const a = prev.boneScales?.[bId] ?? { x: 1, y: 1 };
          const b = next.boneScales?.[bId] ?? { x: 1, y: 1 };
          pose.scales[bId as BoneId] = {
            x: a.x + (b.x - a.x) * ease,
            y: a.y + (b.y - a.y) * ease,
          };
        }

        pose.handGripClosed = ease > 0.5 ? (next.handGripClosed ?? prev.handGripClosed) : (prev.handGripClosed ?? next.handGripClosed);
        pose.leftHandPose =
          (ease > 0.5 ? (next.leftHandPose ?? prev.leftHandPose) : (prev.leftHandPose ?? next.leftHandPose)) ??
          step.leftHandPose;
        pose.rightHandPose =
          (ease > 0.5 ? (next.rightHandPose ?? prev.rightHandPose) : (prev.rightHandPose ?? next.rightHandPose)) ??
          step.rightHandPose;
        pose.expressionTrigger = ease > 0.5 ? (next.expression ?? prev.expression) : (prev.expression ?? next.expression);

        const prevFace = prev.facialOverrides;
        const nextFace = next.facialOverrides;
        if (prevFace || nextFace) {
          const mergedFace: Record<string, number> = {};
          const keys = new Set<string>([
            ...Object.keys(prevFace ?? {}),
            ...Object.keys(nextFace ?? {}),
          ]);
          for (const fk of keys) {
            const a = (prevFace as Record<string, number> | undefined)?.[fk];
            const b = (nextFace as Record<string, number> | undefined)?.[fk];
            if (typeof a === 'number' && typeof b === 'number') {
              mergedFace[fk] = a + (b - a) * ease;
            } else if (typeof b === 'number') {
              mergedFace[fk] = b;
            } else if (typeof a === 'number') {
              mergedFace[fk] = a;
            }
          }
          if (Object.keys(mergedFace).length > 0) {
            pose.facialOverrides = mergedFace as Partial<FacialParameters>;
          }
        }

        const prevIKs = prev.ikTargets ?? [];
        const nextIKs = next.ikTargets ?? [];
        if (prevIKs.length > 0 || nextIKs.length > 0) {
          const chains = new Set([
            ...prevIKs.map((ik) => ik.chain),
            ...nextIKs.map((ik) => ik.chain),
          ]);
          for (const chain of chains) {
            const pIK = prevIKs.find((ik) => ik.chain === chain);
            const nIK = nextIKs.find((ik) => ik.chain === chain);
            const aX = pIK?.offsetX ?? nIK!.offsetX;
            const bX = nIK?.offsetX ?? pIK!.offsetX;
            const aY = pIK?.offsetY ?? nIK!.offsetY;
            const bY = nIK?.offsetY ?? pIK!.offsetY;
            const aW = pIK?.weight ?? (nIK ? 0 : 1);
            const bW = nIK?.weight ?? (pIK ? 0 : 1);
            pose.ikTargets.push({
              chain,
              targetX: aX + (bX - aX) * ease,
              targetY: aY + (bY - aY) * ease,
              weight: aW + (bW - aW) * ease,
              bendDirection: chain.startsWith('left') ? 1 : -1,
            });
          }
        } else if (step.ikTarget) {
          pose.ikTargets.push({
            chain: step.ikTarget.chain,
            targetX: step.ikTarget.offsetX,
            targetY: step.ikTarget.offsetY,
            weight: 1,
            bendDirection: step.ikTarget.chain.startsWith('left') ? 1 : -1,
          });
        }
        break;
      }

      if (step.leftHandPose) pose.leftHandPose = step.leftHandPose;
      if (step.rightHandPose) pose.rightHandPose = step.rightHandPose;
      const ramp = step.loop ? 1 : Math.sin(Math.min(1, p) * Math.PI * 0.5);
      if (step.boneRotations) {
        for (const [bId, angle] of Object.entries(step.boneRotations)) {
          if (typeof angle === 'number') {
            pose.rotations[bId as BoneId] = angle * intensity * ramp;
          }
        }
      }
      if (step.boneOffsets) {
        for (const [bId, off] of Object.entries(step.boneOffsets)) {
          if (off) {
            pose.offsets[bId as BoneId] = {
              x: off.x * intensity * ramp,
              y: off.y * intensity * ramp,
            };
          }
        }
      }
      if (step.boneScales) {
        for (const [bId, sc] of Object.entries(step.boneScales)) {
          if (sc) {
            pose.scales[bId as BoneId] = {
              x: 1 + (sc.x - 1) * ramp,
              y: 1 + (sc.y - 1) * ramp,
            };
          }
        }
      }
      if (step.ikTarget) {
        pose.ikTargets.push({
          chain: step.ikTarget.chain,
          targetX: step.ikTarget.offsetX,
          targetY: step.ikTarget.offsetY,
          weight: ramp,
          bendDirection: step.ikTarget.chain.startsWith('left') ? 1 : -1,
        });
      }
      break;
    }

    case 'backflip':
    case 'frontflip': {
      const dir = step.action === 'backflip' ? -1 : 1;
      const reps = Math.max(1, step.repetitions ?? 1);
      const cycle = (p * reps) % 1 || (p >= 1 ? 1 : 0);
      let liftY = 0;
      let flipRot = 0;
      let tuck = 0;
      let squash = 1;

      if (cycle < 0.22) {
        const k = cycle / 0.22;
        liftY = 16 * k * intensity;
        tuck = 0.45 * k;
        squash = 1 - 0.1 * k;
      } else if (cycle < 0.78) {
        const air = (cycle - 0.22) / 0.56;
        const arc = Math.sin(air * Math.PI);
        liftY = -112 * arc * intensity;
        flipRot = dir * air * Math.PI * 2;
        tuck = Math.sin(air * Math.PI);
      } else {
        const land = (cycle - 0.78) / 0.22;
        const settle = Math.sin(land * Math.PI);
        liftY = 14 * settle * intensity;
        flipRot = dir * Math.PI * 2;
        tuck = 0.25 * settle;
        squash = 1 - 0.09 * settle;
      }

      pose.offsets.body_pivot = { x: 0, y: liftY };
      pose.scales.pelvis = { x: 2 - squash, y: squash };
      pose.rotations = {
        body_pivot: flipRot,
        waist: dir * 0.42 * tuck,
        spine: dir * 0.34 * tuck,
        chest: dir * 0.28 * tuck,
        head: dir * 0.35 * tuck,
        left_upper_arm: 1.55 * tuck,
        left_forearm: -1.1 * tuck,
        right_upper_arm: -1.55 * tuck,
        right_forearm: 1.1 * tuck,
        left_thigh: 0.65 * tuck,
        left_lower_leg: -1.05 * tuck,
        left_ankle: 0.35 * tuck,
        right_thigh: -0.65 * tuck,
        right_lower_leg: 1.05 * tuck,
        right_ankle: -0.35 * tuck,
      };
      break;
    }

    case 'handstand': {
      const hold = step.loop ? Math.min(1, t * 2.2) : Math.sin(p * Math.PI);
      const sway = Math.sin(t * 2.4) * 0.06 * hold;
      const k = Math.min(1, hold) * intensity;
      pose.leftHandPose = 'clap';
      pose.rightHandPose = 'clap';
      pose.offsets.body_pivot = { x: sway * 48, y: -74 * k };
      pose.rotations = {
        body_pivot: Math.PI * Math.min(1, hold),
        waist: sway * 0.6,
        spine: -sway * 0.5,
        head: -0.25 * k,
        left_shoulder: 0.14 * k,
        right_shoulder: -0.14 * k,
        left_upper_arm: 3.02 * k,
        left_forearm: -0.08 * k,
        left_wrist: -0.18 * k,
        right_upper_arm: -3.02 * k,
        right_forearm: 0.08 * k,
        right_wrist: 0.18 * k,
        left_thigh: (0.14 + sway) * k,
        right_thigh: (-0.14 + sway) * k,
        left_ankle: -0.35 * k,
        right_ankle: 0.35 * k,
        left_toe: -0.3 * k,
        right_toe: 0.3 * k,
      };
      break;
    }

    case 'cartwheel': {
      const reps = Math.max(1, step.repetitions ?? 1);
      const cycle = (p * reps) % 1 || (p >= 1 ? 1 : 0);
      const wheelRot = cycle * Math.PI * 2;
      const arcLift = Math.sin(cycle * Math.PI);
      const travelX = Math.sin(cycle * Math.PI * 2) * 34 * intensity;
      pose.leftHandPose = 'open';
      pose.rightHandPose = 'open';
      pose.offsets.body_pivot = { x: travelX, y: -56 * arcLift * intensity };
      pose.rotations = {
        body_pivot: wheelRot,
        waist: Math.sin(cycle * Math.PI * 2) * 0.18,
        left_upper_arm: 2.38 * intensity,
        left_forearm: -0.1,
        right_upper_arm: -2.38 * intensity,
        right_forearm: 0.1,
        left_thigh: 0.72 * intensity,
        right_thigh: -0.72 * intensity,
        left_ankle: -0.3,
        right_ankle: 0.3,
      };
      break;
    }

    case 'split': {
      const drop = step.loop ? Math.min(1, t * 2.1) : Math.sin(p * Math.PI);
      const k = Math.min(1, drop) * intensity;
      const bounce = Math.sin(t * 2.8) * 2.5 * k;
      pose.offsets.body_pivot = { x: 0, y: 56 * k + bounce };
      pose.rotations = {
        pelvis: 0,
        waist: 0.08 * k,
        chest: -0.08 * k,
        left_hip: 0.28 * k,
        right_hip: -0.28 * k,
        left_thigh: 1.24 * k,
        left_lower_leg: -0.06 * k,
        left_ankle: -0.45 * k,
        left_toe: -0.35 * k,
        right_thigh: -1.24 * k,
        right_lower_leg: 0.06 * k,
        right_ankle: 0.45 * k,
        right_toe: 0.35 * k,
        left_upper_arm: 1.35 * k,
        left_forearm: -0.25 * k,
        right_upper_arm: -1.35 * k,
        right_forearm: 0.25 * k,
      };
      break;
    }

    case 'stand':
    case 'reset_pose':
    case 'set_expression':
      break;
  }

  if (step.facialOverrides) {
    pose.facialOverrides = {
      ...(pose.facialOverrides ?? {}),
      ...step.facialOverrides,
    };
  }

  return pose;
}
