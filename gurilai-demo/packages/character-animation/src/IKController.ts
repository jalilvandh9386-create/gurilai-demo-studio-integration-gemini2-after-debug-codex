import type { BoneId, IKTarget } from '@gurilai/shared-types';
import { clamp, GorillaRig } from './GorillaRig';

interface ChainMapping {
  upper: BoneId;
  lower: BoneId;
  end: BoneId;
}

const CHAIN_MAP: Record<IKTarget['chain'], ChainMapping> = {
  left_arm: {
    upper: 'left_upper_arm',
    lower: 'left_forearm',
    end: 'left_hand',
  },
  right_arm: {
    upper: 'right_upper_arm',
    lower: 'right_forearm',
    end: 'right_hand',
  },
  left_leg: {
    upper: 'left_thigh',
    lower: 'left_lower_leg',
    end: 'left_foot',
  },
  right_leg: {
    upper: 'right_thigh',
    lower: 'right_lower_leg',
    end: 'right_foot',
  },
};

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * 2-bone analytical Inverse Kinematics solver using Law of Cosines.
 * Operates in 2D character space where bone rest direction points straight down (+Y: angle 0 = +Y vector).
 */
export class IKController {
  public solveTwoBoneIK(rig: GorillaRig, target: IKTarget): void {
    if (target.weight <= 0.001) return;

    const map = CHAIN_MAP[target.chain];
    const defs = rig.getDefinitions();

    // Ensure FK is up-to-date for parent bone world transform
    rig.solveForwardKinematics();

    // Automatic anatomical shoulder protraction when arm reaches across/near the chest midline
    if (target.chain === 'left_arm' || target.chain === 'right_arm') {
      const shoulderId: BoneId = target.chain === 'left_arm' ? 'left_shoulder' : 'right_shoulder';
      const shoulderDef = defs[shoulderId];
      const shoulderT = rig.getBoneTransform(shoulderId);
      const chestT = rig.getBoneTransform('chest');
      const relX = target.targetX - chestT.worldX;
      const crossFactor =
        target.chain === 'left_arm'
          ? clamp((relX + 34) / 52, 0, 1)
          : clamp((34 - relX) / 52, 0, 1);
      if (crossFactor > 0.01) {
        const curOffX = shoulderT.localX - shoulderDef.x;
        const curOffY = shoulderT.localY - shoulderDef.y;
        const protractX = (target.chain === 'left_arm' ? 14 : -14) * crossFactor * target.weight;
        const protractY = 4 * crossFactor * target.weight;
        rig.setBoneLocalOffset(
          shoulderId,
          clamp(curOffX + protractX, -8, 16),
          clamp(curOffY + protractY, -8, 10)
        );
        rig.solveForwardKinematics();
      }
    }

    const upperTransform = rig.getBoneTransform(map.upper);
    const upperDef = defs[map.upper];
    const lowerDef = defs[map.lower];
    const endDef = defs[map.end];

    const parentDef = upperDef.parent ? defs[upperDef.parent] : null;
    const parentWorldRot = parentDef ? rig.getBoneTransform(parentDef.id).worldRotation : 0;

    const rootX = upperTransform.worldX;
    const rootY = upperTransform.worldY;

    // Exact segment lengths and rest-pose vector angles (arms include intermediate wrist bone between forearm & hand)
    const L1 = Math.max(1, Math.hypot(lowerDef.x, lowerDef.y) || upperDef.length);
    let lowerSpanX = endDef.x;
    let lowerSpanY = endDef.y;
    if (endDef.parent && endDef.parent !== map.lower) {
      const midDef = defs[endDef.parent];
      if (midDef) {
        lowerSpanX += midDef.x;
        lowerSpanY += midDef.y;
      }
    }
    const L2 = Math.max(1, Math.hypot(lowerSpanX, lowerSpanY) || lowerDef.length);
    const restUpperAngle = Math.atan2(-lowerDef.x, lowerDef.y);
    const restLowerAngle = Math.atan2(-lowerSpanX, lowerSpanY);

    const dx = target.targetX - rootX;
    const dy = target.targetY - rootY;
    const rawDist = Math.hypot(dx, dy);
    const maxReach = Math.max(0.01, L1 + L2 - 1.5);
    const minReach = Math.max(4, Math.abs(L1 - L2) + 2);
    const dist = clamp(rawDist, minReach, maxReach);

    // Angle from +Y axis in Pixi coordinate space: rotating (0, L) by theta yields (-L*sin(theta), L*cos(theta))
    const targetWorldAngle = Math.atan2(-dx, dy);

    // Law of cosines for interior triangle angles
    const cosAngle1 = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
    const angle1 = Math.acos(cosAngle1);

    const cosAngle2 = clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1);
    const interiorKnee = Math.acos(cosAngle2);

    const bendSign = target.bendDirection;
    const desiredUpperWorld = targetWorldAngle + bendSign * angle1;
    const desiredLowerLocal = -bendSign * (Math.PI - interiorKnee) - restLowerAngle;
    const desiredUpperLocal = desiredUpperWorld - parentWorldRot - restUpperAngle;

    const blendedUpper = lerpAngle(upperTransform.localRotation, desiredUpperLocal, target.weight);
    const lowerTransform = rig.getBoneTransform(map.lower);
    const blendedLower = lerpAngle(lowerTransform.localRotation, desiredLowerLocal, target.weight);

    rig.setBoneLocalRotation(map.upper, blendedUpper);
    rig.setBoneLocalRotation(map.lower, blendedLower);
    rig.solveForwardKinematics();
  }
}
