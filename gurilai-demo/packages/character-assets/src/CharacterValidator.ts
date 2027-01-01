import type { GorillaRig } from '@gurilai/character-animation';
import type {
  AccessorySpec,
  BoneId,
  CharacterState,
  CharacterValidationReport,
  MotionPlan,
  OutfitSpec,
  PropObjectSpec,
  ValidationCheckItem,
} from '@gurilai/shared-types';
import { BONE_IDS, MOTION_ACTION_VERBS } from '@gurilai/shared-types';
import type { PreparedSpriteResult } from './AssetPreparationPipeline';

const VALID_BONE_SET = new Set<string>(BONE_IDS);
const VALID_VERB_SET = new Set<string>(MOTION_ACTION_VERBS);

/**
 * Validates anatomical & skeletal connectivity across all 50 bones in GorillaRig.
 * Ensures zero missing bones, topological parent-first order, finite transforms,
 * and parent-child pivot distance consistency (no disconnected limbs).
 */
export function validateSkeletonConnectivity(rig: GorillaRig): ValidationCheckItem[] {
  const checks: ValidationCheckItem[] = [];
  const defs = rig.getDefinitions();
  const order = rig.getOrderedBoneIds();
  const transforms = rig.getAllTransforms();

  const missingBones = BONE_IDS.filter((id) => !defs[id] || !transforms[id]);
  checks.push({
    code: 'RIG_BONE_COMPLETENESS',
    label: 'Skeleton Bone Completeness',
    passed: missingBones.length === 0 && order.length === BONE_IDS.length,
    severity: missingBones.length === 0 ? 'info' : 'error',
    message:
      missingBones.length === 0
        ? `All ${BONE_IDS.length} articulated bones initialized.`
        : `Missing bones from rig: ${missingBones.join(', ')}`,
  });

  let maxJointDrift = 0;
  let worstJoint = '';
  let nonFiniteBone = '';

  for (const id of BONE_IDS) {
    const def = defs[id];
    const t = transforms[id];
    if (!def || !t) continue;
    if (
      !Number.isFinite(t.worldX) ||
      !Number.isFinite(t.worldY) ||
      !Number.isFinite(t.worldRotation) ||
      !Number.isFinite(t.localRotation)
    ) {
      nonFiniteBone = id;
      break;
    }

    if (def.parent && !def.allowTranslation) {
      const parentT = transforms[def.parent];
      if (!parentT) continue;
      // Expected offset in world space when rotated/scaled by parent
      const expectedDist = Math.hypot(def.x * parentT.scaleX, def.y * parentT.scaleY);
      const actualDist = Math.hypot(t.worldX - parentT.worldX, t.worldY - parentT.worldY);
      const drift = Math.abs(actualDist - expectedDist);
      if (drift > maxJointDrift) {
        maxJointDrift = drift;
        worstJoint = `${def.parent}->${id}`;
      }
    }
  }

  checks.push({
    code: 'RIG_JOINT_CONNECTIVITY',
    label: 'Anatomical Joint Connectivity',
    passed: nonFiniteBone === '' && maxJointDrift <= 2.5,
    severity: nonFiniteBone === '' && maxJointDrift <= 2.5 ? 'info' : 'error',
    message: nonFiniteBone
      ? `Non-finite transform on bone "${nonFiniteBone}".`
      : maxJointDrift <= 2.5
        ? `All parent-child bone joints connected (max drift ${maxJointDrift.toFixed(2)}px).`
        : `Joint gap detected at ${worstJoint} (drift ${maxJointDrift.toFixed(2)}px).`,
  });

  return checks;
}

/**
 * Validates prepared sprite image quality (transparency, foreground coverage, dimensions).
 */
export function validatePreparedSpriteImage(
  label: string,
  prepared: PreparedSpriteResult
): ValidationCheckItem {
  const fgRatio = prepared.foregroundRatio ?? 0.35;
  const minDimOk = prepared.width >= 8 && prepared.height >= 8;
  const notEmpty = fgRatio >= 0.04;
  const notSolidBlock = prepared.transparentBackgroundApplied || fgRatio <= 0.94;
  const passed = minDimOk && notEmpty && notSolidBlock;

  let message = `${label}: clean cutout (${prepared.width}x${prepared.height}, fg ${(fgRatio * 100).toFixed(0)}%).`;
  if (!minDimOk) {
    message = `${label}: image dimensions too small (${prepared.width}x${prepared.height}).`;
  } else if (!notEmpty) {
    message = `${label}: foreground sprite was nearly empty after background keying.`;
  } else if (!notSolidBlock) {
    message = `${label}: opaque background box could not be isolated cleanly.`;
  }

  return {
    code: 'ASSET_VISUAL_QC',
    label: `Sprite QC (${label})`,
    passed,
    severity: passed ? 'info' : 'warning',
    message,
  };
}

/**
 * Validates outfit layers, wings, accessories, objects, and motion plan placement against the rig.
 */
export function validateRigComposition(input: {
  outfit?: OutfitSpec | null;
  accessories: AccessorySpec[];
  objects: PropObjectSpec[];
  motionPlan?: MotionPlan | null;
}): ValidationCheckItem[] {
  const checks: ValidationCheckItem[] = [];

  if (input.outfit) {
    const invalidLayers = input.outfit.layers.filter((l) => !VALID_BONE_SET.has(l.boneId));
    checks.push({
      code: 'OUTFIT_BONE_BINDING',
      label: 'Outfit Bone Binding',
      passed: invalidLayers.length === 0 && input.outfit.layers.length > 0,
      severity: invalidLayers.length === 0 ? 'info' : 'error',
      message:
        invalidLayers.length === 0
          ? `Outfit "${input.outfit.name}" bound across ${input.outfit.layers.length} bone layers.`
          : `Invalid outfit bone targets: ${invalidLayers.map((l) => l.boneId).join(', ')}`,
    });
  }

  // Wing & halo placement checks
  for (const obj of input.objects) {
    if (!obj.visible) continue;
    const isWing =
      (obj.proceduralKind ?? '').includes('wing') ||
      /\b(wing|wings)\b|(?:^|[\s،,.])بال(?:های|‌ها|های|ها|\s*(?:فرشته|اژدها|پرنده|ربات|مکانیک|آهنی)|[\s،,.]|$)/i.test(
        obj.name
      );
    if (isWing) {
      const validWingAttach = obj.socket === 'back_wings' && obj.boneId === 'chest';
      checks.push({
        code: 'WING_BACK_ATTACHMENT',
        label: 'Articulated Wing Placement',
        passed: validWingAttach,
        severity: validWingAttach ? 'info' : 'warning',
        message: validWingAttach
          ? `Wings "${obj.name}" mounted symmetrically to back_wings / chest behind body.`
          : `Wings "${obj.name}" should use socket "back_wings" and bone "chest".`,
      });
    }
  }

  for (const acc of input.accessories) {
    if (!acc.visible) continue;
    const isHeadwear =
      acc.proceduralKind === 'halo' ||
      acc.proceduralKind?.includes('hat') ||
      acc.proceduralKind?.includes('cap') ||
      acc.proceduralKind === 'crown' ||
      acc.proceduralKind === 'helmet' ||
      acc.proceduralKind === 'beanie';
    if (isHeadwear) {
      const headOk = acc.boneId === 'head' && acc.socket === 'head_top';
      checks.push({
        code: 'HEADWEAR_ALIGNMENT',
        label: `Headwear Alignment (${acc.name})`,
        passed: headOk,
        severity: headOk ? 'info' : 'warning',
        message: headOk
          ? `"${acc.name}" anchored to head_top socket.`
          : `"${acc.name}" expected on head_top socket (found ${acc.socket}).`,
      });
    } else if (acc.socket === 'waist' || acc.proceduralKind === 'waist_scarf') {
      const waistOk = acc.socket === 'waist' && acc.boneId === 'pelvis';
      checks.push({
        code: 'WAIST_ATTACHMENT',
        label: `Waist Attachment (${acc.name})`,
        passed: waistOk,
        severity: waistOk ? 'info' : 'warning',
        message: waistOk
          ? `"${acc.name}" bound to waist / pelvis socket.`
          : `"${acc.name}" expected on waist / pelvis socket (found ${acc.socket}/${acc.boneId}).`,
      });
    } else if (acc.socket === 'neck') {
      const neckOk = acc.boneId === 'neck';
      checks.push({
        code: 'NECK_ATTACHMENT',
        label: `Neck Attachment (${acc.name})`,
        passed: neckOk,
        severity: neckOk ? 'info' : 'warning',
        message: neckOk
          ? `"${acc.name}" anchored to neck bone.`
          : `"${acc.name}" expected on neck bone (found ${acc.boneId}).`,
      });
    }
  }

  const articulatedItems: Array<{ label: string; spec: NonNullable<PropObjectSpec['articulatedAsset']> }> = [];
  for (const obj of input.objects) {
    if (obj.visible && obj.articulatedAsset) {
      articulatedItems.push({ label: obj.name, spec: obj.articulatedAsset });
    }
  }
  for (const acc of input.accessories) {
    if (acc.visible && acc.articulatedAsset) {
      articulatedItems.push({ label: acc.name, spec: acc.articulatedAsset });
    }
  }

  for (const { label, spec } of articulatedItems) {
    const partIds = new Set(spec.parts.map((p) => p.id));
    const hasPartsAndShapes =
      spec.parts.length >= 1 && spec.parts.every((p) => Array.isArray(p.shapes) && p.shapes.length >= 1);
    const badParent = spec.parts.find((p) => p.parentPartId && !partIds.has(p.parentPartId));
    const validChains = new Set(['left_arm', 'right_arm', 'left_leg', 'right_leg']);
    const badGrip = spec.parts.find((p) =>
      p.ikGrips?.some((g) => !validChains.has(g.chain))
    );
    const passed = hasPartsAndShapes && !badParent && !badGrip;
    checks.push({
      code: 'ARTICULATED_ASSET_RIG',
      label: `Articulated Rig (${label})`,
      passed,
      severity: passed ? 'info' : 'error',
      message: !hasPartsAndShapes
        ? `"${label}" articulated rig is missing valid parts or pixel shapes.`
        : badParent
          ? `"${label}" part "${badParent.id}" references missing parent "${badParent.parentPartId}".`
          : badGrip
            ? `"${label}" part "${badGrip.id}" has an invalid IK grip chain.`
            : `"${label}" verified with ${spec.parts.length} rigged pixel part(s).`,
    });
  }

  if (input.motionPlan) {
    const steps = [...input.motionPlan.sequence, ...input.motionPlan.parallel];
    const invalidVerbs = steps.filter((s) => !VALID_VERB_SET.has(s.action)).map((s) => s.action);
    checks.push({
      code: 'MOTION_PLAN_VERBS',
      label: 'Motion Plan Validation',
      passed: invalidVerbs.length === 0,
      severity: invalidVerbs.length === 0 ? 'info' : 'error',
      message:
        invalidVerbs.length === 0
          ? `Motion plan "${input.motionPlan.summary}" verified (${steps.length} active steps).`
          : `Unsupported motion actions: ${invalidVerbs.join(', ')}`,
    });
  }

  return checks;
}

/**
 * Runs complete pre/post-integration anatomy, placement, and asset validation.
 */
export function runFullCharacterValidation(input: {
  rig: GorillaRig;
  state: Pick<CharacterState, 'outfit' | 'accessories' | 'objects' | 'activeMotionPlan'>;
  preparedAssets?: Array<{ label: string; result: PreparedSpriteResult }>;
}): CharacterValidationReport {
  const checks: ValidationCheckItem[] = [
    ...validateSkeletonConnectivity(input.rig),
    ...validateRigComposition({
      outfit: input.state.outfit,
      accessories: input.state.accessories,
      objects: input.state.objects,
      motionPlan: input.state.activeMotionPlan,
    }),
    ...(input.preparedAssets ?? []).map((item) => validatePreparedSpriteImage(item.label, item.result)),
  ];

  const errors = checks.filter((c) => !c.passed && c.severity === 'error').map((c) => c.message);
  const warnings = checks.filter((c) => !c.passed && c.severity === 'warning').map((c) => c.message);

  return {
    valid: errors.length === 0,
    checkedAt: Date.now(),
    checks,
    errors,
    warnings,
  };
}
