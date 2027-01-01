import {
  MotionActionStepSchema,
  MotionPlanSchema,
  type MotionActionStep,
  type MotionPlan,
} from '@gurilai/shared-types';

export interface ValidationResult {
  valid: boolean;
  plan?: MotionPlan;
  warnings: string[];
  errors: string[];
}

export class MotionPlanner {
  /**
   * Validates any AI-generated or programmatic MotionPlan against strict Zod schemas
   * and anatomical parameter bounds. Never evaluates dynamic code.
   */
  public validatePlan(rawPlan: unknown): ValidationResult {
    const warnings: string[] = [];
    const parsed = MotionPlanSchema.safeParse(rawPlan);
    if (!parsed.success) {
      return {
        valid: false,
        warnings,
        errors: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      };
    }

    const plan = parsed.data;

    // Ensure every step has a unique id and reasonable duration
    const normalizeStep = (step: MotionActionStep, idx: number, prefix: string): MotionActionStep => {
      const checked = MotionActionStepSchema.parse(step);
      if (checked.durationMs < 200) {
        warnings.push(`Step ${prefix}_${idx} duration clamped to minimum 200ms.`);
      }
      return {
        ...checked,
        id: checked.id ?? `${prefix}_${idx}_${checked.action}`,
        durationMs: Math.max(200, checked.durationMs),
      };
    };

    const normalized: MotionPlan = {
      ...plan,
      sequence: plan.sequence.map((s, idx) => normalizeStep(s, idx, 'seq')),
      parallel: plan.parallel.map((s, idx) => normalizeStep(s, idx, 'par')),
    };

    return {
      valid: true,
      plan: normalized,
      warnings,
      errors: [],
    };
  }

  public createSingleActionPlan(
    action: MotionActionStep['action'],
    options?: Partial<MotionActionStep> & { summary?: string; expression?: MotionPlan['expression'] }
  ): MotionPlan {
    return {
      id: `plan_${action}_${Date.now()}`,
      summary: options?.summary ?? `Execute ${action}`,
      expression: options?.expression,
      expressionBlendMs: 280,
      interruptCurrent: true,
      returnToIdle: !(options?.loop ?? false),
      sequence: [
        {
          id: `step_${action}_0`,
          type: 'motion',
          action,
          durationMs: options?.durationMs ?? 2400,
          repetitions: options?.repetitions ?? 1,
          loop: options?.loop ?? false,
          speed: options?.speed ?? 1,
          intensity: options?.intensity ?? 1,
          angle: options?.angle,
          target: options?.target,
          ikTarget: options?.ikTarget,
          leftHandPose: options?.leftHandPose,
          rightHandPose: options?.rightHandPose,
          boneRotations: options?.boneRotations,
          boneOffsets: options?.boneOffsets,
          boneScales: options?.boneScales,
          keyframes: options?.keyframes,
          blendMs: options?.blendMs ?? 280,
        },
      ],
      parallel: [],
    };
  }
}
