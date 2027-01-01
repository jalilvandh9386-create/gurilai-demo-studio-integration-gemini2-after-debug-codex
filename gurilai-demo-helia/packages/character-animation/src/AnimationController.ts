import type { FacialController } from '@gurilai/character-face';
import type {
  BoneId,
  BoneTransformState,
  FacialExpressionName,
  HandPoseName,
  IKTarget,
  MotionActionStep,
  MotionPlan,
} from '@gurilai/shared-types';
import { BONE_IDS } from '@gurilai/shared-types';
import { GorillaRig } from './GorillaRig';
import { IKController } from './IKController';
import { MotionPlanner } from './MotionPlanner';
import {
  emptyPoseContribution,
  evaluateActionStep,
  evaluateHandPoseFingers,
  evaluateIdleMotion,
  type PoseContribution,
} from './ProceduralMotion';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface AnimationCallbacks {
  onActionLabelChange?: (label: string) => void;
  onPlanCompleted?: (planId: string) => void;
  onWearStepTriggered?: (target?: string, action?: 'wear' | 'remove_wearable') => void;
  onPickUpStepTriggered?: (target?: string) => void;
  onBiteProgress?: (progressDelta: number) => void;
}

export class AnimationController {
  public readonly rig = new GorillaRig();
  public readonly ik = new IKController();
  public readonly planner = new MotionPlanner();

  private facialController: FacialController;
  private callbacks: AnimationCallbacks;

  private activePlan: MotionPlan | null = null;
  private lastPlan: MotionPlan | null = null;
  private replayEpoch = 0;
  private sequenceIndex = 0;
  private stepElapsedMs = 0;
  private parallelElapsedMs = 0;
  private totalElapsedSec = 0;
  private isPlaying = true;
  private isPaused = false;
  private blendWeight = 0;

  private smoothedRotations: Record<BoneId, number>;
  private smoothedOffsets: Record<BoneId, { x: number; y: number }>;
  private smoothedScales: Record<BoneId, { x: number; y: number }>;
  private currentIKTargets: IKTarget[] = [];
  private activeHandGrip: 'left' | 'right' | 'both' | null = null;
  private activeLeftHandPose: HandPoseName = 'open';
  private activeRightHandPose: HandPoseName = 'open';
  private firedOneShotSteps = new Set<string>();
  private activeWearState: PoseContribution['wearActive'] | null = null;
  private preMotionExpression: FacialExpressionName | null = null;
  private keyframeTriggeredExpression = false;

  constructor(facialController: FacialController, callbacks: AnimationCallbacks = {}) {
    this.facialController = facialController;
    this.callbacks = callbacks;

    this.smoothedRotations = {} as Record<BoneId, number>;
    this.smoothedOffsets = {} as Record<BoneId, { x: number; y: number }>;
    this.smoothedScales = {} as Record<BoneId, { x: number; y: number }>;
    this.initSmoothedMaps();
  }

  private initSmoothedMaps(): void {
    const defs = this.rig.getDefinitions();
    for (const id of BONE_IDS) {
      this.smoothedRotations[id] = defs[id].defaultAngle;
      this.smoothedOffsets[id] = { x: 0, y: 0 };
      this.smoothedScales[id] = { x: 1, y: 1 };
    }
  }

  public executeMotionPlan(rawPlan: MotionPlan): boolean {
    const validation = this.planner.validatePlan(rawPlan);
    if (!validation.valid || !validation.plan) {
      return false;
    }

    const plan = validation.plan;
    const prevAction = this.activePlan?.sequence[this.sequenceIndex]?.action;
    const nextStep = plan.sequence[0];
    const preserveSeatedBlend = Boolean(
      prevAction === 'sit' && nextStep?.action === 'sit' && nextStep.loop
    );

    if (plan.expression) {
      this.preMotionExpression = null;
      this.keyframeTriggeredExpression = false;
      this.facialController.setExpression(plan.expression);
    } else if (!this.keyframeTriggeredExpression) {
      this.preMotionExpression = this.facialController.getExpressionName();
    }

    this.activePlan = plan;
    this.lastPlan = plan;
    if (!preserveSeatedBlend) {
      this.replayEpoch += 1;
      this.sequenceIndex = 0;
      this.stepElapsedMs = 0;
      this.parallelElapsedMs = 0;
      this.blendWeight = 0;
      this.firedOneShotSteps.clear();
    }
    this.isPlaying = true;
    this.isPaused = false;

    const firstLabel =
      plan.sequence[0]?.action ?? plan.parallel[0]?.action ?? plan.summary ?? 'Animating';
    this.callbacks.onActionLabelChange?.(this.formatLabel(firstLabel));
    return true;
  }

  public updateActivePlanFacial(
    facialOverrides?: MotionPlan['facialOverrides'],
    expression?: FacialExpressionName
  ): boolean {
    if (!this.activePlan) return false;
    this.activePlan = {
      ...this.activePlan,
      facialOverrides: facialOverrides ? { ...facialOverrides } : undefined,
    };
    if (expression) {
      this.preMotionExpression = null;
      this.keyframeTriggeredExpression = false;
      this.facialController.setExpression(expression);
    }
    return true;
  }

  private formatLabel(action: string): string {
    return action
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  public pause(): void {
    this.isPaused = true;
  }

  public resume(): void {
    this.isPaused = false;
    this.isPlaying = true;
  }

  public stop(): void {
    this.activePlan = null;
    this.sequenceIndex = 0;
    this.stepElapsedMs = 0;
    this.parallelElapsedMs = 0;
    this.facialController.setChewing(false);
    this.facialController.setWhistling(false);
    this.facialController.setAnimatedOverrides(null);
    if (this.keyframeTriggeredExpression && this.preMotionExpression) {
      this.facialController.setExpression(this.preMotionExpression);
    }
    this.preMotionExpression = null;
    this.keyframeTriggeredExpression = false;
    this.activeWearState = null;
    this.activeHandGrip = null;
    this.activeLeftHandPose = 'open';
    this.activeRightHandPose = 'open';
    this.callbacks.onActionLabelChange?.('Natural Idle');
  }

  public restart(): void {
    const planToReplay = this.activePlan ?? this.lastPlan;
    if (!planToReplay) return;
    this.activePlan = planToReplay;
    if (planToReplay.expression) {
      this.facialController.setExpression(planToReplay.expression);
    }
    this.sequenceIndex = 0;
    this.stepElapsedMs = 0;
    this.parallelElapsedMs = 0;
    this.blendWeight = 0;
    this.firedOneShotSteps.clear();
    this.replayEpoch += 1;
    this.isPlaying = true;
    this.isPaused = false;
    const firstLabel =
      planToReplay.sequence[0]?.action ??
      planToReplay.parallel[0]?.action ??
      planToReplay.summary ??
      'Animating';
    this.callbacks.onActionLabelChange?.(this.formatLabel(firstLabel));
  }

  public getReplayEpoch(): number {
    return this.replayEpoch;
  }

  public getPlaybackStatus(): { isPlaying: boolean; isPaused: boolean; activePlan: MotionPlan | null; lastPlan: MotionPlan | null } {
    return {
      isPlaying: this.isPlaying,
      isPaused: this.isPaused,
      activePlan: this.activePlan,
      lastPlan: this.lastPlan,
    };
  }

  public getActiveIKTargets(): IKTarget[] {
    return this.currentIKTargets;
  }

  public getHandGripState(): 'left' | 'right' | 'both' | null {
    return this.activeHandGrip;
  }

  public getHandPoses(): { left: HandPoseName; right: HandPoseName } {
    return { left: this.activeLeftHandPose, right: this.activeRightHandPose };
  }

  public getActiveWearState(): PoseContribution['wearActive'] | null {
    return this.activeWearState;
  }

  public getBoneTransforms(): Record<BoneId, BoneTransformState> {
    return this.rig.getAllTransforms();
  }

  /**
   * Drives Gurilai's arm/leg IK chains directly from articulated asset rig grips/pedals
   * on the current frame so hands lock onto steering yokes/handlebars and legs pedal in sync.
   */
  public applyCoupledAssetIK(
    targets: IKTarget[],
    options?: {
      pelvisOffset?: { x: number; y: number };
      foreshortenSeatedLegs?: boolean;
      leftHandPose?: HandPoseName;
      rightHandPose?: HandPoseName;
    }
  ): void {
    if (targets.length === 0 && !options?.pelvisOffset) return;

    if (options?.pelvisOffset) {
      const pelvisDef = this.rig.getDefinitions().pelvis;
      const curPelvis = this.rig.getBoneTransform('pelvis');
      const curOffX = curPelvis.localX - pelvisDef.x;
      const curOffY = curPelvis.localY - pelvisDef.y;
      if (Math.abs(curOffY) < 6) {
        this.rig.setBoneLocalOffset('pelvis', curOffX + options.pelvisOffset.x, curOffY + options.pelvisOffset.y);
      }
    }

    if (options?.leftHandPose) {
      this.activeLeftHandPose = options.leftHandPose;
    }
    if (options?.rightHandPose) {
      this.activeRightHandPose = options.rightHandPose;
    }

    for (const target of targets) {
      this.ik.solveTwoBoneIK(this.rig, target);
      if (options?.foreshortenSeatedLegs && (target.chain === 'left_leg' || target.chain === 'right_leg')) {
        const thighId: BoneId = target.chain === 'left_leg' ? 'left_thigh' : 'right_thigh';
        const hipId: BoneId = target.chain === 'left_leg' ? 'left_hip' : 'right_hip';
        const hipT = this.rig.getBoneTransform(hipId);
        const footDistY = Math.max(12, target.targetY - hipT.worldY);
        const squashY = Math.max(0.58, Math.min(1.0, footDistY / 62));
        this.rig.setBoneScale(thighId, 1.05, squashY);
      }
    }
    this.rig.solveForwardKinematics();

    // Record active coupled IK targets so the debug Rig overlay visualizes them
    const byChain = new Map<IKTarget['chain'], IKTarget>();
    for (const ik of this.currentIKTargets) byChain.set(ik.chain, ik);
    for (const ik of targets) byChain.set(ik.chain, ik);
    this.currentIKTargets = Array.from(byChain.values());
  }

  public getActiveActionInfo(): {
    actions: Array<{
      action: string;
      elapsedSec: number;
      speed: number;
      progress01: number;
      durationMs: number;
      repetitions: number;
      loop: boolean;
      target?: string;
      effect?: string;
      stepKey: string;
    }>;
  } {
    const actions: Array<{
      action: string;
      elapsedSec: number;
      speed: number;
      progress01: number;
      durationMs: number;
      repetitions: number;
      loop: boolean;
      target?: string;
      effect?: string;
      stepKey: string;
    }> = [];
    if (!this.activePlan) return { actions };
    for (let i = 0; i < this.activePlan.parallel.length; i++) {
      const pStep = this.activePlan.parallel[i];
      const spd = pStep.speed ?? 1;
      const dur = Math.max(200, pStep.durationMs / spd);
      const progress01 = pStep.loop
        ? (this.parallelElapsedMs % dur) / dur
        : Math.min(1, this.parallelElapsedMs / dur);
      actions.push({
        action: pStep.action,
        elapsedSec: this.parallelElapsedMs / 1000,
        speed: spd,
        progress01,
        durationMs: dur,
        repetitions: pStep.repetitions ?? 1,
        loop: Boolean(pStep.loop),
        target: pStep.target,
        effect: pStep.effect,
        stepKey: `${this.activePlan.id}_p_${i}`,
      });
    }
    if (this.sequenceIndex < this.activePlan.sequence.length) {
      const step = this.activePlan.sequence[this.sequenceIndex];
      const spd = step.speed ?? 1;
      const dur = Math.max(200, step.durationMs / spd);
      const progress01 = step.loop
        ? (this.stepElapsedMs % dur) / dur
        : Math.min(1, this.stepElapsedMs / dur);
      actions.push({
        action: step.action,
        elapsedSec: this.stepElapsedMs / 1000,
        speed: spd,
        progress01,
        durationMs: dur,
        repetitions: step.repetitions ?? 1,
        loop: Boolean(step.loop),
        target: step.target,
        effect: step.effect,
        stepKey: `${this.activePlan.id}_s_${this.sequenceIndex}`,
      });
    }
    return { actions };
  }

  public update(dtSeconds: number): void {
    if (!this.isPlaying || this.isPaused) {
      return;
    }

    const dt = Math.min(Math.max(dtSeconds, 0), 0.05);
    this.totalElapsedSec += dt;

    // Update face engine
    const facial = this.facialController.update(dt);

    // 1. Evaluate base biological idle
    const hasActiveMotion = Boolean(
      this.activePlan &&
        (this.sequenceIndex < this.activePlan.sequence.length || this.activePlan.parallel.length > 0)
    );
    const idleSuppression = hasActiveMotion ? 0.28 : 1;
    const combined = evaluateIdleMotion(this.totalElapsedSec, idleSuppression);

    // Compute approximate mouth target in character space for IK actions like eat/think
    const mouthSocket = this.rig.getSocketWorldTransform('mouth_target');
    const mouthPos = { x: mouthSocket.x, y: mouthSocket.y };

    let chewing = false;
    let whistling = false;
    let handGrip: 'left' | 'right' | 'both' | null = null;
    let leftHandPose: HandPoseName = 'open';
    let rightHandPose: HandPoseName = 'open';
    const ikList: IKTarget[] = [];
    const explicitFingerRot = new Set<string>();
    const explicitFingerOff = new Set<string>();
    const explicitFingerScale = new Set<string>();
    const isFingerBone = (id: string) =>
      id.endsWith('_thumb') ||
      id.endsWith('_index') ||
      id.endsWith('_middle') ||
      id.endsWith('_ring') ||
      id.endsWith('_pinky');

    const mergePose = (src: PoseContribution, weight = 1) => {
      for (const [k, val] of Object.entries(src.rotations)) {
        const id = k as BoneId;
        if (val === undefined) continue;
        if (isFingerBone(k)) explicitFingerRot.add(k);
        const base = combined.rotations[id] ?? 0;
        combined.rotations[id] = lerp(base, val, weight);
      }
      for (const [k, off] of Object.entries(src.offsets)) {
        const id = k as BoneId;
        if (!off) continue;
        if (isFingerBone(k)) explicitFingerOff.add(k);
        const base = combined.offsets[id] ?? { x: 0, y: 0 };
        combined.offsets[id] = {
          x: lerp(base.x, off.x, weight),
          y: lerp(base.y, off.y, weight),
        };
      }
      for (const [k, sc] of Object.entries(src.scales)) {
        const id = k as BoneId;
        if (!sc) continue;
        if (isFingerBone(k)) explicitFingerScale.add(k);
        const base = combined.scales[id] ?? { x: 1, y: 1 };
        combined.scales[id] = {
          x: lerp(base.x, sc.x, weight),
          y: lerp(base.y, sc.y, weight),
        };
      }
      if (src.ikTargets.length > 0) {
        ikList.push(...src.ikTargets);
      }
      if (src.chewingActive) chewing = true;
      if (src.handGripClosed) {
        handGrip = src.handGripClosed;
        if (src.handGripClosed === 'left' || src.handGripClosed === 'both') {
          if (!src.leftHandPose) leftHandPose = 'closed';
        }
        if (src.handGripClosed === 'right' || src.handGripClosed === 'both') {
          if (!src.rightHandPose) rightHandPose = 'closed';
        }
      }
      if (src.leftHandPose) leftHandPose = src.leftHandPose;
      if (src.rightHandPose) rightHandPose = src.rightHandPose;
    };

    // 2. Evaluate active MotionPlan (sequential + parallel)
    let activeStepBlendMs = 240;
    let keyframeExpression: PoseContribution['expressionTrigger'] = undefined;
    let frameAnimatedFacial: PoseContribution['facialOverrides'] = this.activePlan?.facialOverrides
      ? { ...this.activePlan.facialOverrides }
      : undefined;
    let frameWearState: PoseContribution['wearActive'] | null = null;
    if (this.activePlan) {
      const dtMs = dt * 1000;
      const firstBlendMs = this.activePlan.sequence[this.sequenceIndex]?.blendMs ?? this.activePlan.parallel[0]?.blendMs ?? 240;
      activeStepBlendMs = firstBlendMs;
      const blendRate = 1000 / Math.max(80, firstBlendMs);
      this.blendWeight = Math.min(1, this.blendWeight + dt * blendRate);

      // Parallel continuous/background tracks (e.g., balance_head + dance + stick_tongue + whistle + wear + pick_up)
      if (this.activePlan.parallel.length > 0) {
        this.parallelElapsedMs += dtMs;
        for (let pIdx = 0; pIdx < this.activePlan.parallel.length; pIdx++) {
          const pStep = this.activePlan.parallel[pIdx];
          const speed = pStep.speed ?? 1;
          const dur = Math.max(200, pStep.durationMs / speed);
          const p01 = pStep.loop
            ? (this.parallelElapsedMs % dur) / dur
            : Math.min(1, this.parallelElapsedMs / dur);

          const pKey = `${this.activePlan.id}_p_${pIdx}`;
          if (!this.firedOneShotSteps.has(pKey)) {
            this.firedOneShotSteps.add(pKey);
            if (pStep.expression) {
              this.facialController.setExpression(pStep.expression);
            }
            if (pStep.action === 'wear') {
              this.callbacks.onWearStepTriggered?.(pStep.target, 'wear');
            } else if (pStep.action === 'pick_up') {
              this.callbacks.onPickUpStepTriggered?.(pStep.target);
            }
          }
          if (pStep.action === 'remove_wearable' && p01 >= 0.92) {
            const pRemKey = `${pKey}_remove_done`;
            if (!this.firedOneShotSteps.has(pRemKey)) {
              this.firedOneShotSteps.add(pRemKey);
              this.callbacks.onWearStepTriggered?.(pStep.target, 'remove_wearable');
            }
          }

          const pPose = evaluateActionStep(pStep, p01, this.parallelElapsedMs / 1000, mouthPos);
          if (pStep.action === 'whistle') whistling = true;
          if (pPose.expressionTrigger) keyframeExpression = pPose.expressionTrigger;
          if (pPose.facialOverrides) {
            frameAnimatedFacial = { ...(frameAnimatedFacial ?? {}), ...pPose.facialOverrides };
          }
          if (pPose.wearActive) frameWearState = pPose.wearActive;
          mergePose(pPose, this.blendWeight);
        }
      }

      // Sequential step queue
      if (this.sequenceIndex < this.activePlan.sequence.length) {
        const step: MotionActionStep = this.activePlan.sequence[this.sequenceIndex];
        const totalDur = Math.max(200, step.durationMs / (step.speed ?? 1));
        this.stepElapsedMs += dtMs;

        const stepKey = `${this.activePlan.id}_${this.sequenceIndex}`;
        if (!this.firedOneShotSteps.has(stepKey)) {
          this.firedOneShotSteps.add(stepKey);
          this.callbacks.onActionLabelChange?.(this.formatLabel(step.action));
          if (step.expression) {
            this.facialController.setExpression(step.expression);
          }
          if (step.action === 'wear') {
            this.callbacks.onWearStepTriggered?.(step.target, 'wear');
          } else if (step.action === 'pick_up') {
            this.callbacks.onPickUpStepTriggered?.(step.target);
          }
        }

        const p01 = step.loop
          ? (this.stepElapsedMs % totalDur) / totalDur
          : Math.min(1, this.stepElapsedMs / totalDur);
        if (step.action === 'remove_wearable' && p01 >= 0.92) {
          const remKey = `${stepKey}_remove_done`;
          if (!this.firedOneShotSteps.has(remKey)) {
            this.firedOneShotSteps.add(remKey);
            this.callbacks.onWearStepTriggered?.(step.target, 'remove_wearable');
          }
        }

        const stepPose = evaluateActionStep(step, p01, this.stepElapsedMs / 1000, mouthPos);
        if (step.action === 'whistle') whistling = true;
        if (stepPose.expressionTrigger) keyframeExpression = stepPose.expressionTrigger;
        if (stepPose.facialOverrides) {
          frameAnimatedFacial = { ...(frameAnimatedFacial ?? {}), ...stepPose.facialOverrides };
        }
        if (stepPose.wearActive) frameWearState = stepPose.wearActive;
        mergePose(stepPose, this.blendWeight);

        if (step.action === 'eat' && stepPose.chewingActive) {
          this.callbacks.onBiteProgress?.(dt * 0.14);
        }

        if (!step.loop && this.stepElapsedMs >= totalDur) {
          this.sequenceIndex += 1;
          this.stepElapsedMs = 0;

          if (this.sequenceIndex >= this.activePlan.sequence.length) {
            if (this.activePlan.returnToIdle && this.activePlan.parallel.length === 0) {
              const doneId = this.activePlan.id;
              this.stop();
              this.callbacks.onPlanCompleted?.(doneId);
            } else if (this.activePlan.parallel.length > 0) {
              const parAction = this.activePlan.parallel[0].action;
              this.callbacks.onActionLabelChange?.(this.formatLabel(parAction));
            }
          }
        }
      }
    }

    if (keyframeExpression && keyframeExpression !== this.facialController.getExpressionName()) {
      this.keyframeTriggeredExpression = true;
      this.facialController.setExpression(keyframeExpression);
    }
    this.facialController.setAnimatedOverrides(frameAnimatedFacial ?? null);
    this.activeWearState = frameWearState;
    this.facialController.setChewing(chewing);
    this.facialController.setWhistling(whistling);
    this.activeHandGrip = handGrip;
    this.activeLeftHandPose = leftHandPose;
    this.activeRightHandPose = rightHandPose;

    // 2b. Apply articulated 5-finger bone transforms for left & right hands (preserving explicit AI overrides)
    const fingerBlend = hasActiveMotion ? Math.max(0.25, this.blendWeight) : 0;
    const applyFingerSide = (side: 'left' | 'right', poseName: HandPoseName) => {
      if (poseName === 'open' && !hasActiveMotion) return;
      const fp = evaluateHandPoseFingers(side, poseName);
      for (const suffix of ['thumb', 'index', 'middle', 'ring', 'pinky'] as const) {
        const fBone = `${side}_${suffix}` as BoneId;
        const rot = fp.rotations[fBone];
        if (rot !== undefined && !explicitFingerRot.has(fBone)) {
          combined.rotations[fBone] = lerp(combined.rotations[fBone] ?? defs[fBone]?.defaultAngle ?? 0, rot, fingerBlend);
        }
        const off = fp.offsets[fBone];
        if (off && !explicitFingerOff.has(fBone)) {
          const baseOff = combined.offsets[fBone] ?? { x: 0, y: 0 };
          combined.offsets[fBone] = {
            x: lerp(baseOff.x, off.x, fingerBlend),
            y: lerp(baseOff.y, off.y, fingerBlend),
          };
        }
        const sc = fp.scales[fBone];
        if (sc && !explicitFingerScale.has(fBone)) {
          const baseSc = combined.scales[fBone] ?? { x: 1, y: 1 };
          combined.scales[fBone] = {
            x: lerp(baseSc.x, sc.x, fingerBlend),
            y: lerp(baseSc.y, sc.y, fingerBlend),
          };
        }
      }
    };
    const defs = this.rig.getDefinitions();
    applyFingerSide('left', leftHandPose);
    applyFingerSide('right', rightHandPose);

    // 3. Apply facial bone transforms from FacialController
    combined.rotations.head = (combined.rotations.head ?? 0) + facial.headTilt;
    combined.offsets.left_eyebrow = { x: 0, y: -facial.eyebrowPosition * 5 };
    combined.offsets.right_eyebrow = { x: 0, y: -facial.eyebrowPosition * 5 };
    combined.rotations.left_eyebrow = -facial.eyebrowTilt * 0.25;
    combined.rotations.right_eyebrow = facial.eyebrowTilt * 0.25;
    combined.offsets.jaw = { x: 0, y: facial.jawOpening * 6 };
    combined.offsets.left_eye = { x: facial.eyeDirectionX * 3, y: facial.eyeDirectionY * 2.5 };
    combined.offsets.right_eye = { x: facial.eyeDirectionX * 3, y: facial.eyeDirectionY * 2.5 };

    // 4. Smooth bone blending & push into GorillaRig (respects active step blendMs)
    const smoothingSpeed = Math.max(8, Math.min(24, (1000 / Math.max(80, activeStepBlendMs)) * 3.8));
    const smoothAlpha = 1 - Math.exp(-smoothingSpeed * dt);

    for (const id of BONE_IDS) {
      const targetRot = combined.rotations[id] ?? defs[id].defaultAngle;
      const targetOff = combined.offsets[id] ?? { x: 0, y: 0 };
      const targetScale = combined.scales[id] ?? { x: 1, y: 1 };

      // Wrap full-rotation flips on body_pivot when snapping back to rest so the gorilla never unwinds backwards
      if (id === 'body_pivot' && Math.abs(targetRot) < 0.02 && Math.abs(this.smoothedRotations[id]) > Math.PI * 1.5) {
        const turns = Math.round(this.smoothedRotations[id] / (Math.PI * 2));
        this.smoothedRotations[id] -= turns * Math.PI * 2;
      }

      this.smoothedRotations[id] = lerp(this.smoothedRotations[id], targetRot, smoothAlpha);
      this.smoothedOffsets[id] = {
        x: lerp(this.smoothedOffsets[id].x, targetOff.x, smoothAlpha),
        y: lerp(this.smoothedOffsets[id].y, targetOff.y, smoothAlpha),
      };
      this.smoothedScales[id] = {
        x: lerp(this.smoothedScales[id].x, targetScale.x, smoothAlpha),
        y: lerp(this.smoothedScales[id].y, targetScale.y, smoothAlpha),
      };

      this.rig.setBoneLocalRotation(id, this.smoothedRotations[id]);
      this.rig.setBoneLocalOffset(id, this.smoothedOffsets[id].x, this.smoothedOffsets[id].y);
      this.rig.setBoneScale(id, this.smoothedScales[id].x, this.smoothedScales[id].y);
    }

    this.rig.solveForwardKinematics();

    // 5. Solve Inverse Kinematics targets after FK base pose
    this.currentIKTargets = ikList;
    for (const target of ikList) {
      this.ik.solveTwoBoneIK(this.rig, target);
    }
  }
}

export function createEmptyPose(): PoseContribution {
  return emptyPoseContribution();
}
