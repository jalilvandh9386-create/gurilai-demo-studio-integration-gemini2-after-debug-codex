import type { AnimationId } from "../types";
import type { Pose } from "../character/skeleton";

export interface AnimationDefinition {
  id: AnimationId;
  /** Persian label shown in the UI / admin panel. */
  label: string;
  description: string;
  /** Full cycle length in ms. */
  duration: number;
  loop: boolean;
  /** Higher priority animations interrupt lower priority ones. */
  priority: number;
  /** Cross-fade length in ms. */
  transition: number;
  /** t is 0..1 across one cycle. Only the changed channels need returning. */
  sample: (t: number) => Partial<Pose>;
}

const TAU = Math.PI * 2;
const sin = (t: number, cycles = 1) => Math.sin(t * TAU * cycles);
const hop = (t: number, bounces = 2) => Math.abs(Math.sin(t * Math.PI * bounces));

/**
 * The shared animation library. Every role draws from these ids; the role
 * config only decides which of them the AI may trigger.
 */
export const ANIMATIONS: Record<AnimationId, AnimationDefinition> = {
  idle: {
    id: "idle",
    label: "آماده",
    description: "نفس کشیدن آرام، پلک زدن و تکان‌های ریز",
    duration: 4200,
    loop: true,
    priority: 0,
    transition: 280,
    sample: (t) => {
      const breath = sin(t, 2);
      const sway = sin(t, 1);
      return {
        bodyY: breath * 1.2,
        squash: breath * 0.012,
        lean: sway * 0.008,
        headTilt: sway * 0.018,
        headY: breath * 0.9,
        armL: -0.16 + sway * 0.022,
        armR: 0.16 + sway * 0.022,
        elbowL: 0.14 + breath * 0.018,
        elbowR: -0.14 - breath * 0.018,
        eyeOpen: 1,
        smile: 0.45,
        brow: 0.08,
      };
    },
  },

  breathing: {
    id: "breathing",
    label: "نفس کشیدن",
    description: "تنفس آرام و کشیدگی قفسه سینه",
    duration: 4600,
    loop: true,
    priority: 1,
    transition: 400,
    sample: (t) => {
      const breath = sin(t, 1);
      return {
        bodyY: breath * 1.4,
        squash: breath * 0.05,
        headY: breath * 1.1,
        armL: -0.16 - breath * 0.01,
        armR: 0.16 + breath * 0.01,
        smile: 0.45,
        eyeOpen: 1,
      };
    },
  },

  blinking: {
    id: "blinking",
    label: "پلک زدن",
    description: "بستن و باز کردن سریع چشم‌ها",
    duration: 180,
    loop: false,
    priority: 5,
    transition: 40,
    sample: () => ({
      eyeOpen: 0.05,
      smile: 0.4,
    }),
  },

  listening: {
    id: "listening",
    label: "گوش دادن",
    description: "سر کج، دست کنار گوش و تکان ملایم",
    duration: 3000,
    loop: true,
    priority: 20,
    transition: 220,
    sample: (t) => {
      const nod = sin(t, 2);
      return {
        bodyY: nod * 0.8,
        lean: 0.028,
        headTilt: 0.11 + nod * 0.02,
        headY: 1 + nod * 0.6,
        armL: -0.22,
        elbowL: 0.18,
        armR: 2.5 + nod * 0.035,
        elbowR: 0.62,
        eyeOpen: 0.96,
        brow: -0.18,
        smile: 0.38,
        lookX: 0.35,
        lookY: -0.15,
      };
    },
  },

  thinking: {
    id: "thinking",
    label: "فکر کردن",
    description: "دست روی چانه، نگاه بالا و اخم ملایم",
    duration: 3200,
    loop: true,
    priority: 22,
    transition: 240,
    sample: (t) => {
      const tilt = sin(t, 1);
      return {
        bodyY: tilt * 0.6,
        lean: -0.02,
        headTilt: 0.1 + tilt * 0.02,
        headY: 1.4,
        armL: -0.24,
        elbowL: 0.2,
        armR: -1.7 + tilt * 0.05,
        elbowR: -0.9 + tilt * 0.07,
        eyeOpen: 0.85,
        brow: 0.3,
        smile: 0.16,
        mouthOpen: 0.04,
        lookX: -0.35,
        lookY: -0.55,
      };
    },
  },

  eating_banana: {
    id: "eating_banana",
    label: "موز خوردن",
    description: "بالا آوردن موز به سمت دهان و جویدن پیوسته هنگام پاسخ‌گویی",
    duration: 1800,
    loop: true,
    priority: 30,
    transition: 180,
    sample: (t) => {
      const biteWave = Math.max(0, Math.sin(t * TAU * 2));
      const bite = biteWave * biteWave;
      const chew = Math.abs(Math.sin(t * TAU * 4));
      const sway = sin(t, 1);
      return {
        bodyY: sin(t, 2) * 1.3,
        squash: bite * 0.025,
        lean: sway * 0.018,
        headTilt: -0.04 + bite * 0.08,
        headY: 0.7 + bite * 1.4 - chew * 0.4,
        armL: -0.22 + sway * 0.04,
        elbowL: 0.22,
        armR: 0.26 - bite * 0.06,
        elbowR: -2.28 - bite * 0.36,
        eyeOpen: 0.9 - bite * 0.14,
        brow: -0.15,
        smile: 0.52 + (1 - bite) * 0.26,
        mouthOpen: 0.14 + bite * 0.58 + (1 - bite) * chew * 0.24,
        lookX: 0.14,
        lookY: 0.24,
      };
    },
  },

  kiss_heart: {
    id: "kiss_heart",
    label: "بوس و قلب",
    description: "بوسه فرستادن با دست و پخش قلب‌های مهربان",
    duration: 2200,
    loop: false,
    priority: 46,
    transition: 160,
    sample: (t) => {
      // Phase 1 (0..0.38): bring right hand up to lips for a kiss
      // Phase 2 (0.38..0.82): sweep hand outward blowing a kiss with open palm
      // Phase 3 (0.82..1.0): settle warmly with happy bounce
      const approach = Math.min(1, t / 0.28);
      const blow = Math.max(0, Math.min(1, (t - 0.35) / 0.3));
      const settle = Math.max(0, (t - 0.82) / 0.18);
      const bounce = Math.sin(t * Math.PI) * 3.2;

      return {
        bodyY: -bounce,
        squash: Math.sin(t * Math.PI) * 0.024,
        lean: 0.03 * blow - 0.02 * approach * (1 - blow),
        headTilt: 0.11 * Math.sin(t * Math.PI),
        headY: 0.8 - bounce * 0.4,
        armL: -0.26 - 0.1 * blow,
        elbowL: 0.24,
        armR:
          0.35 * approach * (1 - blow) +
          (1.65 + 0.25 * Math.sin(t * TAU * 2)) * blow * (1 - settle * 0.65),
        elbowR:
          -2.32 * approach * (1 - blow) +
          0.42 * blow * (1 - settle * 0.5),
        eyeOpen: 0.24 + 0.68 * settle,
        brow: -0.32,
        smile: 0.96,
        mouthOpen: t > 0.2 && t < 0.52 ? 0.18 : 0.06,
        lookX: 0.15,
        lookY: -0.08,
      };
    },
  },

  happy: {
    id: "happy",
    label: "خوشحال",
    description: "پرش کوچک با دست‌های بالا",
    duration: 1300,
    loop: false,
    priority: 40,
    transition: 180,
    sample: (t) => {
      const jump = hop(t, 2);
      const wiggle = sin(t, 3);
      return {
        bodyY: -jump * 12,
        squash: -jump * 0.05 + (1 - jump) * 0.035,
        lean: wiggle * 0.02,
        headTilt: wiggle * 0.06,
        headY: -jump * 2,
        armL: -2.3 - jump * 0.15,
        armR: 2.3 + jump * 0.15,
        elbowL: -0.35,
        elbowR: 0.35,
        legL: -0.08,
        legR: 0.08,
        eyeOpen: 0.95,
        brow: -0.25,
        smile: 1,
        mouthOpen: 0.32,
      };
    },
  },

  dance: {
    id: "dance",
    label: "رقص",
    description: "تاب خوردن، بالا و پایین رفتن و دست‌های موزون",
    duration: 2800,
    loop: false,
    priority: 50,
    transition: 200,
    sample: (t) => {
      const beat = sin(t, 3);
      const bounce = hop(t, 3);
      return {
        bodyY: -bounce * 5,
        squash: bounce * 0.02,
        lean: beat * 0.09,
        headTilt: beat * 0.14,
        headY: -bounce * 2,
        armL: -2.05 + beat * 0.5,
        armR: 2.05 + beat * 0.5,
        elbowL: -0.4 + beat * 0.3,
        elbowR: 0.4 - beat * 0.3,
        legL: -0.08 + beat * 0.14,
        legR: 0.08 + beat * 0.14,
        footL: beat * 0.22,
        footR: -beat * 0.22,
        eyeOpen: 0.9,
        brow: -0.12,
        smile: 0.85,
        mouthOpen: 0.25,
      };
    },
  },

  sad: {
    id: "sad",
    label: "ناراحت",
    description: "شانه‌های افتاده، سر پایین و قطره اشک",
    duration: 2400,
    loop: false,
    priority: 40,
    transition: 300,
    sample: (t) => {
      const tremor = sin(t, 6) * (0.4 + 0.6 * Math.sin(t * Math.PI));
      return {
        bodyY: 4,
        squash: 0.05,
        lean: 0.03 + tremor * 0.01,
        headTilt: -0.13,
        headY: 5 + tremor * 0.4,
        armL: -0.06,
        armR: 0.06,
        elbowL: 0.05,
        elbowR: -0.05,
        legL: -0.03,
        legR: 0.03,
        eyeOpen: 0.45,
        brow: -0.9,
        smile: -0.9,
        mouthOpen: 0.12,
        lookY: 0.45,
      };
    },
  },

  laughing: {
    id: "laughing",
    label: "خندیدن",
    description: "تکان شدید بدن، چشم‌های بسته و دهان باز",
    duration: 1900,
    loop: false,
    priority: 45,
    transition: 160,
    sample: (t) => {
      const bounce = hop(t, 4);
      const shake = sin(t, 8) * (1 - t * 0.3);
      return {
        bodyY: -bounce * 6,
        squash: bounce * 0.04,
        lean: shake * 0.02,
        headTilt: -0.06 + shake * 0.035,
        headY: -bounce * 2,
        armL: -0.55,
        elbowL: 0.95,
        armR: 0.55,
        elbowR: -0.95,
        eyeOpen: 0.07,
        brow: -0.4,
        smile: 1,
        mouthOpen: 0.85,
        tongue: 0.18,
      };
    },
  },

  angry: {
    id: "angry",
    label: "عصبانی",
    description: "اخم غلیظ، مشت‌های بالا و لرزش",
    duration: 1700,
    loop: false,
    priority: 42,
    transition: 140,
    sample: (t) => {
      const shake = sin(t, 12) * (1 - t) * 0.055;
      return {
        bodyY: -1,
        lean: shake,
        headTilt: -shake * 1.5,
        headY: -1,
        armL: -0.5,
        elbowL: -1.7,
        armR: 0.5,
        elbowR: 1.7,
        eyeOpen: 0.7,
        brow: 0.95,
        smile: -0.6,
        mouthOpen: 0.35,
        lookY: -0.15,
      };
    },
  },

  middle_finger: {
    id: "middle_finger",
    label: "اخم و واکنش تند",
    description: "اخم غلیظ و نشان دادن انگشت وسط در برابر فحش جنسی",
    duration: 2400,
    loop: false,
    priority: 55,
    transition: 130,
    sample: (t) => {
      const thrust = Math.sin(Math.min(1, t * 2.2) * Math.PI) * 0.14;
      const shake = sin(t, 7) * (1 - t * 0.4) * 0.035;
      return {
        bodyY: -1.5,
        lean: -0.04 + shake,
        headTilt: -0.07 - shake,
        headY: -0.5,
        armL: -0.34,
        elbowL: -0.68,
        armR: 2.02,
        elbowR: 1.04 + thrust,
        eyeOpen: 0.54,
        brow: 1,
        smile: -1,
        mouthOpen: 0.14,
        lookX: 0.1,
        lookY: -0.08,
      };
    },
  },

  surprised: {
    id: "surprised",
    label: "شگفت‌زده",
    description: "پریدن، چشم‌های گرد و دهان باز",
    duration: 1300,
    loop: false,
    priority: 44,
    transition: 120,
    sample: (t) => {
      const pop = Math.min(1, t * 9);
      const settle = Math.max(0, (t - 0.55) / 0.45);
      const base = pop * (1 - settle * 0.7);
      return {
        bodyY: -base * 9,
        squash: -base * 0.04,
        headTilt: -base * 0.03,
        headY: -base * 2,
        armL: -1.95 * base - 0.16,
        armR: 1.95 * base + 0.16,
        elbowL: -0.45 * base,
        elbowR: 0.45 * base,
        eyeOpen: 0.6 + 0.8 * base,
        brow: -0.35,
        smile: 0.1,
        mouthOpen: 0.25 + 0.55 * base,
      };
    },
  },

  waving: {
    id: "waving",
    label: "دست تکان دادن",
    description: "سلام دوستانه با دست راست",
    duration: 1900,
    loop: false,
    priority: 43,
    transition: 180,
    sample: (t) => {
      const wave = sin(t, 4);
      const rise = Math.min(1, t * 6) * (t > 0.9 ? (1 - t) * 10 : 1);
      return {
        bodyY: sin(t, 1) * 1.2,
        headTilt: 0.06,
        armL: -0.2,
        // Upper arm sweeps up beside the head, forearm points straight up and
        // rocks side to side. Keeping the elbow angle near 0.7 rad is what stops
        // the fist from "floating" away from the shoulder.
        armR: 2.34,
        elbowR: 0.68 + wave * 0.16,
        eyeOpen: 0.95,
        brow: -0.18,
        smile: 0.92,
        mouthOpen: 0.12,
        lean: 0.01,
        lookX: 0.22,
        lookY: -0.18,
        // gentle vertical offset while the arm is up
        headY: (rise - 0.5) * 0.8,
      };
    },
  },

  tongue_out: {
    id: "tongue_out",
    label: "زبون‌درازک",
    description: "شیطنت با زبان بیرون و چشم‌های نیمه‌بسته",
    duration: 2000,
    loop: false,
    priority: 41,
    transition: 160,
    sample: (t) => {
      const wiggle = sin(t, 5);
      const appear = Math.min(1, t * 6);
      return {
        bodyY: sin(t, 1) * 1,
        headTilt: 0.08,
        headY: 0.5,
        armL: -0.3,
        elbowL: 0.32,
        armR: 0.3,
        elbowR: -0.32,
        eyeOpen: 0.72,
        brow: -0.38,
        smile: 0.3,
        mouthOpen: 0.5 * appear,
        tongue: appear,
        lookX: 0.2 + wiggle * 0.08,
      };
    },
  },
};

export const ANIMATION_LIST: AnimationDefinition[] = Object.values(ANIMATIONS);

export const ALL_ANIMATION_IDS: AnimationId[] = ANIMATION_LIST.map((a) => a.id);

export function isAnimationId(value: unknown): value is AnimationId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(ANIMATIONS, value);
}

export function getAnimation(id: AnimationId): AnimationDefinition {
  return ANIMATIONS[id] ?? ANIMATIONS.idle;
}

/** Human readable duration, e.g. 2.4s */
export function animationDurationLabel(id: AnimationId): string {
  const seconds = ANIMATIONS[id].duration / 1000;
  return `${seconds.toFixed(seconds % 1 === 0 ? 0 : 1)} ثانیه`;
}
