import {
  ATTACHMENT_SOCKETS,
  BONE_IDS,
  type ArticulatedAssetSpec,
  type AssetSpatialManifest,
  type AttachmentSocketId,
  type ValidationCheckItem,
} from '@gurilai/shared-types';

export interface AssetValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  checks: ValidationCheckItem[];
}

export function validateAssetRigCompatibility(
  spec: ArticulatedAssetSpec,
  socket?: AttachmentSocketId
): AssetValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const checks: ValidationCheckItem[] = [];

  const addCheck = (
    code: string,
    label: string,
    passed: boolean,
    severity: 'error' | 'warning' | 'info',
    message: string
  ) => {
    checks.push({ code, label, passed, severity, message });
    if (!passed) {
      if (severity === 'error') errors.push(message);
      else if (severity === 'warning') warnings.push(message);
    }
  };

  // 1. Structure check: must have at least 1 part
  const hasParts = Array.isArray(spec.parts) && spec.parts.length > 0;
  addCheck(
    'VAL_PARTS_MIN',
    'Component Quantity',
    hasParts,
    'error',
    hasParts ? `Found ${spec.parts.length} rig parts.` : 'Asset has no parts defined.'
  );

  if (!hasParts) {
    return { valid: false, errors, warnings, checks };
  }

  // 2. Reject degenerate single-circle blobs
  const isDegenerateBlob =
    spec.parts.length === 1 &&
    spec.parts[0].shapes.length === 1 &&
    spec.parts[0].shapes[0].op === 'ellipse';
  addCheck(
    'VAL_NOT_BLOB',
    'Recognizable Silhouette & Articulation',
    !isDegenerateBlob,
    'error',
    isDegenerateBlob
      ? 'Asset rejected: single circle shape detected without structured multi-part pixel geometry.'
      : 'Asset has verified non-degenerate multi-part construction.'
  );

  // 3. Dimensions and boundaries
  let allDimsValid = true;
  for (const part of spec.parts) {
    if (part.width < 4 || part.height < 4 || part.width > 240 || part.height > 240) {
      allDimsValid = false;
      errors.push(`Part '${part.id}' dimensions (${part.width}x${part.height}) exceed safe limits [4..240].`);
    }
    if (part.pivotX < 0 || part.pivotX > 1 || part.pivotY < 0 || part.pivotY > 1) {
      warnings.push(`Part '${part.id}' pivot (${part.pivotX}, ${part.pivotY}) is outside normalized range [0..1].`);
    }
  }
  addCheck(
    'VAL_DIMENSIONS',
    'Pixel Dimensions & Bounds',
    allDimsValid,
    'error',
    allDimsValid ? 'All part dimensions are within valid pixel limits.' : 'One or more parts have invalid dimensions.'
  );

  // 4. Layer verification
  const validLayers = new Set(['behind_character', 'between_legs', 'with_socket', 'in_front_of_character']);
  const allLayersValid = spec.parts.every((p) => validLayers.has(p.layer));
  addCheck(
    'VAL_LAYERS',
    'Layer Stacking Order',
    allLayersValid,
    'error',
    allLayersValid ? 'All part layers are valid character layers.' : 'Unknown layer assigned to part.'
  );

  // 5. Socket validation
  if (socket) {
    const validSocket = (ATTACHMENT_SOCKETS as readonly string[]).includes(socket);
    addCheck(
      'VAL_SOCKET',
      'Rig Attachment Socket',
      validSocket,
      'error',
      validSocket ? `Attached to valid rig socket: ${socket}` : `Invalid attachment socket: ${socket}`
    );
  }

  // 6. IK Chains & Grips verification
  const validChains = new Set(['left_arm', 'right_arm', 'left_leg', 'right_leg']);
  let ikValid = true;
  for (const part of spec.parts) {
    if (part.ikGrips) {
      for (const grip of part.ikGrips) {
        if (!validChains.has(grip.chain)) {
          ikValid = false;
          errors.push(`Part '${part.id}' references invalid IK chain '${grip.chain}'.`);
        }
      }
    }
  }
  addCheck(
    'VAL_IK_CHAINS',
    'Kinematic Chain Grips',
    ikValid,
    'error',
    ikValid ? 'All IK chain targets match valid gorilla limbs.' : 'Invalid IK chain references found.'
  );

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    checks,
  };
}
