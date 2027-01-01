import type { FacialExpressionName, FacialParameters } from '@gurilai/shared-types';

export const EXPRESSION_PRESETS: Record<FacialExpressionName, FacialParameters> = {
  neutral: {
    eyeOpenness: 1,
    blink: 0,
    eyebrowPosition: 0,
    eyebrowTilt: 0,
    eyeDirectionX: 0,
    eyeDirectionY: 0,
    mouthShape: 'neutral',
    jawOpening: 0,
    smileIntensity: 0.15,
    frownIntensity: 0,
    tongueVisibility: 0,
    tearIntensity: 0,
    headTilt: 0,
  },
  happy: {
    eyeOpenness: 1,
    blink: 0,
    eyebrowPosition: 0.22,
    eyebrowTilt: 0,
    eyeDirectionX: 0,
    eyeDirectionY: 0,
    mouthShape: 'smile',
    jawOpening: 0.05,
    smileIntensity: 0.85,
    frownIntensity: 0,
    tongueVisibility: 0,
    tearIntensity: 0,
    headTilt: 0.03,
  },
  laughing: {
    eyeOpenness: 0.45,
    blink: 0,
    eyebrowPosition: 0.48,
    eyebrowTilt: -0.06,
    eyeDirectionX: 0,
    eyeDirectionY: -0.05,
    mouthShape: 'open_laugh',
    jawOpening: 0.72,
    smileIntensity: 1,
    frownIntensity: 0,
    tongueVisibility: 0.65,
    tearIntensity: 0,
    headTilt: -0.05,
  },
  sad: {
    eyeOpenness: 0.78,
    blink: 0,
    eyebrowPosition: -0.25,
    eyebrowTilt: -0.75,
    eyeDirectionX: 0,
    eyeDirectionY: 0.35,
    mouthShape: 'frown',
    jawOpening: 0,
    smileIntensity: 0,
    frownIntensity: 0.85,
    tongueVisibility: 0,
    tearIntensity: 0.15,
    headTilt: 0.1,
  },
  crying: {
    eyeOpenness: 0.52,
    blink: 0,
    eyebrowPosition: -0.22,
    eyebrowTilt: -0.92,
    eyeDirectionX: 0,
    eyeDirectionY: 0.35,
    mouthShape: 'frown',
    jawOpening: 0.24,
    smileIntensity: 0,
    frownIntensity: 0.95,
    tongueVisibility: 0,
    tearIntensity: 1,
    headTilt: 0.14,
  },
  angry: {
    eyeOpenness: 0.82,
    blink: 0,
    eyebrowPosition: -0.68,
    eyebrowTilt: 0.9,
    eyeDirectionX: 0,
    eyeDirectionY: 0,
    mouthShape: 'frown',
    jawOpening: 0.22,
    smileIntensity: 0,
    frownIntensity: 0.9,
    tongueVisibility: 0,
    tearIntensity: 0,
    headTilt: -0.08,
  },
  surprised: {
    eyeOpenness: 1.15,
    blink: 0,
    eyebrowPosition: 0.85,
    eyebrowTilt: 0,
    eyeDirectionX: 0,
    eyeDirectionY: 0,
    mouthShape: 'o_shape',
    jawOpening: 0.7,
    smileIntensity: 0,
    frownIntensity: 0,
    tongueVisibility: 0,
    tearIntensity: 0,
    headTilt: -0.04,
  },
  confused: {
    eyeOpenness: 0.95,
    blink: 0,
    eyebrowPosition: 0.35,
    eyebrowTilt: -0.55,
    eyeDirectionX: 0.55,
    eyeDirectionY: -0.2,
    mouthShape: 'smirk',
    jawOpening: 0.05,
    smileIntensity: 0.1,
    frownIntensity: 0.35,
    tongueVisibility: 0,
    tearIntensity: 0,
    headTilt: 0.18,
  },
  focused: {
    eyeOpenness: 0.92,
    blink: 0,
    eyebrowPosition: -0.2,
    eyebrowTilt: 0.3,
    eyeDirectionX: 0,
    eyeDirectionY: 0.25,
    mouthShape: 'neutral',
    jawOpening: 0,
    smileIntensity: 0.1,
    frownIntensity: 0.1,
    tongueVisibility: 0,
    tearIntensity: 0,
    headTilt: 0,
  },
  thinking: {
    eyeOpenness: 0.86,
    blink: 0,
    eyebrowPosition: 0.25,
    eyebrowTilt: -0.35,
    eyeDirectionX: 0.65,
    eyeDirectionY: -0.45,
    mouthShape: 'smirk',
    jawOpening: 0,
    smileIntensity: 0.15,
    frownIntensity: 0.1,
    tongueVisibility: 0,
    tearIntensity: 0,
    headTilt: 0.15,
  },
  excited: {
    eyeOpenness: 1.1,
    blink: 0,
    eyebrowPosition: 0.65,
    eyebrowTilt: 0,
    eyeDirectionX: 0,
    eyeDirectionY: -0.1,
    mouthShape: 'open_laugh',
    jawOpening: 0.62,
    smileIntensity: 0.95,
    frownIntensity: 0,
    tongueVisibility: 0.45,
    tearIntensity: 0,
    headTilt: -0.05,
  },
  playful: {
    eyeOpenness: 0.96,
    blink: 0,
    eyebrowPosition: 0.35,
    eyebrowTilt: -0.15,
    eyeDirectionX: 0.3,
    eyeDirectionY: 0,
    mouthShape: 'smile',
    jawOpening: 0.32,
    smileIntensity: 0.9,
    frownIntensity: 0,
    tongueVisibility: 0.85,
    tearIntensity: 0,
    headTilt: 0.12,
  },
  chewing: {
    eyeOpenness: 0.88,
    blink: 0,
    eyebrowPosition: 0.25,
    eyebrowTilt: 0,
    eyeDirectionX: 0,
    eyeDirectionY: 0.15,
    mouthShape: 'chew',
    jawOpening: 0.45,
    smileIntensity: 0.72,
    frownIntensity: 0,
    tongueVisibility: 0.25,
    tearIntensity: 0,
    headTilt: 0.05,
  },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class EmotionController {
  private currentExpression: FacialExpressionName = 'happy';
  private baseTarget: FacialParameters = { ...EXPRESSION_PRESETS.happy };
  private manualOverrides: Partial<FacialParameters> = {};

  public setExpression(expression: FacialExpressionName, overrides?: Partial<FacialParameters>): void {
    this.currentExpression = expression;
    this.baseTarget = { ...EXPRESSION_PRESETS[expression] };
    if (overrides) {
      this.manualOverrides = { ...overrides };
    } else {
      this.manualOverrides = {};
    }
  }

  public setOverrides(overrides: Partial<FacialParameters>): void {
    this.manualOverrides = { ...this.manualOverrides, ...overrides };
  }

  public clearOverrides(): void {
    this.manualOverrides = {};
  }

  public getExpressionName(): FacialExpressionName {
    return this.currentExpression;
  }

  public getTargetParameters(): FacialParameters {
    return {
      ...this.baseTarget,
      ...this.manualOverrides,
    };
  }
}

export class FacialController {
  private emotionController = new EmotionController();
  private currentParams: FacialParameters = { ...EXPRESSION_PRESETS.happy };
  private blinkTimer = 0;
  private nextBlinkInterval = 3.2;
  private blinkDuration = 0.16;
  private isBlinking = false;
  private eyeLookTimer = 0;
  private nextLookInterval = 2.4;
  private proceduralLookX = 0;
  private proceduralLookY = 0;
  private chewPhase = 0;
  private laughPhase = 0;
  private whistlePhase = 0;
  private isChewingActive = false;
  private isWhistlingActive = false;
  private idleVariationEnabled = true;
  private animatedOverrides: Partial<FacialParameters> | null = null;

  public setExpression(
    expression: FacialExpressionName,
    overrides?: Partial<FacialParameters>
  ): void {
    this.emotionController.setExpression(expression, overrides);
  }

  public setFacialOverrides(overrides: Partial<FacialParameters>): void {
    this.emotionController.setOverrides(overrides);
  }

  public setAnimatedOverrides(overrides: Partial<FacialParameters> | null): void {
    this.animatedOverrides = overrides && Object.keys(overrides).length > 0 ? { ...overrides } : null;
  }

  public setChewing(active: boolean): void {
    this.isChewingActive = active;
    if (!active) {
      this.chewPhase = 0;
    }
  }

  public setWhistling(active: boolean): void {
    this.isWhistlingActive = active;
    if (!active) {
      this.whistlePhase = 0;
    }
  }

  public setIdleVariationEnabled(enabled: boolean): void {
    this.idleVariationEnabled = enabled;
  }

  public getExpressionName(): FacialExpressionName {
    return this.emotionController.getExpressionName();
  }

  public getCurrentParameters(): FacialParameters {
    return { ...this.currentParams };
  }

  public getTargetParameters(): FacialParameters {
    return this.emotionController.getTargetParameters();
  }

  public reset(): void {
    this.isChewingActive = false;
    this.isWhistlingActive = false;
    this.animatedOverrides = null;
    this.chewPhase = 0;
    this.laughPhase = 0;
    this.whistlePhase = 0;
    this.emotionController.setExpression('happy');
    this.currentParams = { ...EXPRESSION_PRESETS.happy };
  }

  public update(dtSeconds: number): FacialParameters {
    const dt = Math.min(Math.max(dtSeconds, 0), 0.1);
    const baseTarget = this.emotionController.getTargetParameters();
    const target: FacialParameters = this.animatedOverrides
      ? { ...baseTarget, ...this.animatedOverrides }
      : baseTarget;

    // Smooth blend toward target facial parameters (faster response for live animation overrides)
    const blendRate = this.animatedOverrides ? 16 : 10;
    const blendAlpha = 1 - Math.exp(-blendRate * dt);

    const nextEyeOpen = lerp(this.currentParams.eyeOpenness, target.eyeOpenness, blendAlpha);
    const curLeftOpen = this.currentParams.leftEyeOpenness ?? this.currentParams.eyeOpenness;
    const curRightOpen = this.currentParams.rightEyeOpenness ?? this.currentParams.eyeOpenness;
    const nextLeftOpen =
      target.leftEyeOpenness !== undefined
        ? lerp(curLeftOpen, target.leftEyeOpenness, blendAlpha)
        : this.currentParams.leftEyeOpenness !== undefined
          ? lerp(curLeftOpen, nextEyeOpen, blendAlpha)
          : undefined;
    const nextRightOpen =
      target.rightEyeOpenness !== undefined
        ? lerp(curRightOpen, target.rightEyeOpenness, blendAlpha)
        : this.currentParams.rightEyeOpenness !== undefined
          ? lerp(curRightOpen, nextEyeOpen, blendAlpha)
          : undefined;

    this.currentParams = {
      eyeOpenness: nextEyeOpen,
      ...(nextLeftOpen !== undefined && Math.abs(nextLeftOpen - nextEyeOpen) > 0.015
        ? { leftEyeOpenness: nextLeftOpen }
        : target.leftEyeOpenness !== undefined
          ? { leftEyeOpenness: nextLeftOpen }
          : {}),
      ...(nextRightOpen !== undefined && Math.abs(nextRightOpen - nextEyeOpen) > 0.015
        ? { rightEyeOpenness: nextRightOpen }
        : target.rightEyeOpenness !== undefined
          ? { rightEyeOpenness: nextRightOpen }
          : {}),
      blink: lerp(this.currentParams.blink, target.blink, blendAlpha),
      eyebrowPosition: lerp(this.currentParams.eyebrowPosition, target.eyebrowPosition, blendAlpha),
      eyebrowTilt: lerp(this.currentParams.eyebrowTilt, target.eyebrowTilt, blendAlpha),
      eyeDirectionX: lerp(this.currentParams.eyeDirectionX, target.eyeDirectionX, blendAlpha),
      eyeDirectionY: lerp(this.currentParams.eyeDirectionY, target.eyeDirectionY, blendAlpha),
      mouthShape: target.mouthShape,
      jawOpening: lerp(this.currentParams.jawOpening, target.jawOpening, blendAlpha),
      smileIntensity: lerp(this.currentParams.smileIntensity, target.smileIntensity, blendAlpha),
      frownIntensity: lerp(this.currentParams.frownIntensity, target.frownIntensity, blendAlpha),
      tongueVisibility: lerp(this.currentParams.tongueVisibility, target.tongueVisibility, blendAlpha),
      tearIntensity: lerp(this.currentParams.tearIntensity, target.tearIntensity, blendAlpha),
      headTilt: lerp(this.currentParams.headTilt, target.headTilt, blendAlpha),
    };

    const eyesIntentionallyClosed =
      target.eyeOpenness <= 0.18 ||
      ((target.leftEyeOpenness ?? target.eyeOpenness) <= 0.18 &&
        (target.rightEyeOpenness ?? target.eyeOpenness) <= 0.18);

    // Procedural blinking (runs locally with deterministic-friendly rhythm when eyes are open)
    if (this.idleVariationEnabled && !eyesIntentionallyClosed) {
      this.blinkTimer += dt;
      if (!this.isBlinking && this.blinkTimer >= this.nextBlinkInterval) {
        this.isBlinking = true;
        this.blinkTimer = 0;
        // Double-blink occasionally for natural biological feel
        this.nextBlinkInterval = 2.6 + ((Math.sin(Date.now() * 0.0017) + 1) * 0.5) * 2.8;
      }

      if (this.isBlinking) {
        const half = this.blinkDuration * 0.5;
        if (this.blinkTimer <= half) {
          this.currentParams.blink = Math.max(this.currentParams.blink, this.blinkTimer / half);
        } else if (this.blinkTimer <= this.blinkDuration) {
          this.currentParams.blink = Math.max(
            this.currentParams.blink,
            1 - (this.blinkTimer - half) / half
          );
        } else {
          this.isBlinking = false;
          this.blinkTimer = 0;
        }
      }

      // Subtle micro eye darts when target direction is centered (avoid twitchiness)
      this.eyeLookTimer += dt;
      if (this.eyeLookTimer >= this.nextLookInterval) {
        this.eyeLookTimer = 0;
        this.nextLookInterval = 2.8 + ((Math.cos(Date.now() * 0.0013) + 1) * 0.5) * 2.6;
        const seed = Math.sin(Date.now() * 0.0021);
        const seedY = Math.cos(Date.now() * 0.0017);
        this.proceduralLookX = Math.abs(seed) > 0.45 ? seed * 0.14 : 0;
        this.proceduralLookY = Math.abs(seedY) > 0.65 ? seedY * 0.08 : 0;
      }

      if (Math.abs(target.eyeDirectionX) < 0.05 && Math.abs(target.eyeDirectionY) < 0.05) {
        this.currentParams.eyeDirectionX = lerp(
          this.currentParams.eyeDirectionX,
          this.proceduralLookX,
          blendAlpha * 0.35
        );
        this.currentParams.eyeDirectionY = lerp(
          this.currentParams.eyeDirectionY,
          this.proceduralLookY,
          blendAlpha * 0.35
        );
      }
    } else if (eyesIntentionallyClosed) {
      this.isBlinking = false;
      this.blinkTimer = 0;
    }

    // Laughing bounce animation on jaw & happy crinkled eyes
    if (this.emotionController.getExpressionName() === 'laughing') {
      this.laughPhase += dt * 10.5;
      const bounce = (Math.sin(this.laughPhase) + 1) * 0.5;
      this.currentParams.jawOpening = Math.min(0.95, 0.56 + bounce * 0.3);
      this.currentParams.eyebrowPosition = Math.min(1, 0.36 + bounce * 0.24);
      this.currentParams.eyeOpenness = Math.min(0.55, 0.4 + bounce * 0.1);
    }

    // Crying / sobbing tremor on eyebrows and lower lip
    if (this.emotionController.getExpressionName() === 'crying' || this.currentParams.tearIntensity > 0.2) {
      this.laughPhase += dt * 13;
      const sob = (Math.sin(this.laughPhase) + 1) * 0.5;
      const tAmt = Math.max(
        this.emotionController.getExpressionName() === 'crying' ? 1 : 0,
        this.currentParams.tearIntensity
      );
      this.currentParams.jawOpening = Math.min(1, Math.max(this.currentParams.jawOpening, (0.14 + sob * 0.22) * tAmt));
      this.currentParams.eyebrowPosition = lerp(
        this.currentParams.eyebrowPosition,
        -0.25 + sob * 0.08,
        0.35 * tAmt
      );
    }

    // Chewing jaw & mouth oscillation while eating
    if (this.isChewingActive) {
      this.chewPhase += dt * 10;
      const chewWave = (Math.sin(this.chewPhase) + 1) * 0.5;
      this.currentParams.mouthShape = 'chew';
      this.currentParams.jawOpening = 0.1 + chewWave * 0.65;
      this.currentParams.smileIntensity = 0.6 + chewWave * 0.25;
      this.currentParams.eyebrowPosition = 0.2 + chewWave * 0.2;
    }

    // Whistling pursed O-mouth & cheerful brow lift
    if (this.isWhistlingActive && !this.isChewingActive) {
      this.whistlePhase += dt * 7.5;
      const pulse = (Math.sin(this.whistlePhase) + 1) * 0.5;
      this.currentParams.mouthShape = 'o_shape';
      this.currentParams.jawOpening = 0.08 + pulse * 0.14;
      this.currentParams.smileIntensity = 0.18;
      this.currentParams.frownIntensity = 0;
      this.currentParams.eyebrowPosition = Math.max(this.currentParams.eyebrowPosition, 0.25 + pulse * 0.16);
      this.currentParams.headTilt = Math.sin(this.whistlePhase * 0.5) * 0.07;
    }

    return this.getCurrentParameters();
  }
}
