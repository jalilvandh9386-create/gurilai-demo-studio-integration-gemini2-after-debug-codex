import type {
  ArticulatedAssetPart,
  ArticulatedAssetSpec,
  AssetSpatialManifest,
  HierarchicalAssetPart,
} from '@gurilai/shared-types';

export interface DecomposedComponent {
  id: string;
  name: string;
  family:
    | 'chassis'
    | 'frame'
    | 'body'
    | 'engine'
    | 'wheel'
    | 'cabin'
    | 'cockpit'
    | 'wing'
    | 'rotor'
    | 'control'
    | 'lighting'
    | 'barrel'
    | 'grip'
    | 'blade'
    | 'screen'
    | 'keyboard'
    | 'panel'
    | 'accessory';
  layer: ArticulatedAssetPart['layer'];
  localX: number;
  localY: number;
  width: number;
  height: number;
  shapes: ArticulatedAssetPart['shapes'];
  motion?: ArticulatedAssetPart['motion'];
  ikGrips?: ArticulatedAssetPart['ikGrips'];
  subcomponents?: DecomposedComponent[];
}

export interface DecompositionResult {
  rootName: string;
  components: DecomposedComponent[];
  totalPartsCount: number;
  spec: ArticulatedAssetSpec;
}

/**
 * Recursively flattens hierarchical components into a flat array of ArticulatedAssetParts
 * with parent-child offsets correctly preserved.
 */
export function flattenHierarchyToParts(
  components: DecomposedComponent[],
  parentX = 0,
  parentY = 0
): ArticulatedAssetPart[] {
  const parts: ArticulatedAssetPart[] = [];

  for (const comp of components) {
    const worldX = parentX + comp.localX;
    const worldY = parentY + comp.localY;

    parts.push({
      id: comp.id,
      layer: comp.layer,
      width: comp.width,
      height: comp.height,
      pivotX: 0.5,
      pivotY: 0.5,
      x: worldX,
      y: worldY,
      rotation: 0,
      outline: true,
      outlineColor: '#0D0C12',
      celHighlight: true,
      shapes: comp.shapes,
      ...(comp.motion ? { motion: comp.motion } : {}),
      ...(comp.ikGrips ? { ikGrips: comp.ikGrips } : {}),
    });

    if (comp.subcomponents && comp.subcomponents.length > 0) {
      const children = flattenHierarchyToParts(comp.subcomponents, worldX, worldY);
      parts.push(...children);
    }
  }

  return parts;
}

/**
 * Decomposes complex objects into hierarchical component trees based on domain semantics.
 */
export function decomposeComplexObject(
  name: string,
  manifest: AssetSpatialManifest
): DecompositionResult {
  const lower = name.toLowerCase();
  const pal = manifest.palette;
  const components: DecomposedComponent[] = [];

  // 1. Vehicle / Motorcycle / Bicycle
  if (/\b(motorcycle|motorbike|scooter)\b|موتور|اسکوتر/.test(lower)) {
    components.push({
      id: 'moto_chassis_frame',
      name: 'Chassis Frame',
      family: 'frame',
      layer: 'in_front_of_character',
      localX: 0,
      localY: -44,
      width: 48,
      height: 38,
      shapes: [
        { op: 'poly', points: [[12, 10], [36, 10], [42, 28], [6, 28]], color: pal.primary },
        { op: 'rect', x: 14, y: 12, w: 20, h: 4, color: pal.secondary },
        { op: 'rect', x: 8, y: 24, w: 32, h: 8, color: pal.metal },
      ],
      subcomponents: [
        {
          id: 'moto_engine_block',
          name: 'V-Twin Engine Block',
          family: 'engine',
          layer: 'in_front_of_character',
          localX: 0,
          localY: 10,
          width: 32,
          height: 18,
          shapes: [
            { op: 'rect', x: 4, y: 2, w: 24, h: 14, color: pal.dark },
            { op: 'line', x1: 6, y1: 5, x2: 26, y2: 5, width: 2, color: pal.metal },
            { op: 'line', x1: 6, y1: 9, x2: 26, y2: 9, width: 2, color: pal.metal },
            { op: 'rect', x: 20, y: 12, w: 10, h: 4, color: '#F59E0B' },
          ],
        },
        {
          id: 'moto_exhaust_pipe',
          name: 'Chrome Exhaust',
          family: 'engine',
          layer: 'in_front_of_character',
          localX: 16,
          localY: 14,
          width: 24,
          height: 8,
          shapes: [
            { op: 'rect', x: 2, y: 2, w: 20, h: 4, color: pal.metal },
            { op: 'rect', x: 18, y: 2, w: 4, h: 4, color: pal.dark },
          ],
        },
      ],
    });

    // Front fork & vertical tire
    components.push({
      id: 'moto_front_wheel',
      name: 'Front Suspension & Wheel',
      family: 'wheel',
      layer: 'between_legs',
      localX: 0,
      localY: -22,
      width: 24,
      height: 44,
      shapes: [
        { op: 'rect', x: 8, y: 4, w: 8, h: 36, color: '#111827' },
        { op: 'rect', x: 10, y: 12, w: 4, h: 20, color: pal.metal },
        { op: 'line', x1: 4, y1: 2, x2: 20, y2: 2, width: 2, color: pal.metal },
      ],
    });

    // Handlebars with grip IK
    components.push({
      id: 'moto_handlebars',
      name: 'Wide Handlebars & Controls',
      family: 'control',
      layer: 'in_front_of_character',
      localX: 0,
      localY: -106,
      width: 44,
      height: 14,
      shapes: [
        { op: 'line', x1: 4, y1: 6, x2: 40, y2: 6, width: 2, color: pal.metal },
        { op: 'rect', x: 2, y: 3, w: 6, h: 8, color: pal.dark },
        { op: 'rect', x: 36, y: 3, w: 6, h: 8, color: pal.dark },
        { op: 'ellipse', cx: 22, cy: 6, rx: 4, ry: 4, color: pal.glass },
      ],
      ikGrips: [
        { chain: 'left_arm', offsetX: -36, offsetY: 0, weight: 1, bendDirection: 1 },
        { chain: 'right_arm', offsetX: 36, offsetY: 0, weight: 1, bendDirection: -1 },
      ],
    });
  }
  // 2. Complex Electronics: Desktop Computer / Laptop / Workstation
  else if (/\b(computer|desktop|workstation|pc)\b|کامپیوتر|سیستم/.test(lower)) {
    components.push({
      id: 'comp_tower_case',
      name: 'ATX PC Tower Case',
      family: 'chassis',
      layer: 'in_front_of_character',
      localX: 38,
      localY: -32,
      width: 24,
      height: 48,
      shapes: [
        { op: 'rect', x: 2, y: 2, w: 20, h: 44, color: pal.dark },
        { op: 'rect', x: 4, y: 6, w: 16, h: 2, color: pal.glow },
        { op: 'rect', x: 4, y: 12, w: 16, h: 18, color: pal.glass },
        { op: 'rect', x: 6, y: 36, w: 12, h: 4, color: pal.metal },
      ],
    });

    components.push({
      id: 'comp_monitor_display',
      name: 'Widescreen Monitor',
      family: 'screen',
      layer: 'in_front_of_character',
      localX: -8,
      localY: -80,
      width: 58,
      height: 38,
      shapes: [
        { op: 'rect', x: 2, y: 2, w: 54, h: 32, color: pal.dark },
        { op: 'rect', x: 4, y: 4, w: 50, h: 28, color: '#0F172A' },
        { op: 'rect', x: 6, y: 6, w: 46, h: 24, color: pal.glass },
        { op: 'rect', x: 26, y: 34, w: 6, h: 4, color: pal.metal },
      ],
    });

    components.push({
      id: 'comp_keyboard_mouse',
      name: 'RGB Keyboard & Mouse',
      family: 'keyboard',
      layer: 'in_front_of_character',
      localX: -8,
      localY: -42,
      width: 48,
      height: 12,
      shapes: [
        { op: 'rect', x: 2, y: 2, w: 32, h: 8, color: pal.dark },
        { op: 'rect', x: 4, y: 3, w: 28, h: 3, color: pal.glow },
        { op: 'ellipse', cx: 42, cy: 6, rx: 4, ry: 5, color: pal.metal },
      ],
    });
  }
  // 3. Robot / Mech
  else if (/\b(robot|mech|cyborg|android)\b|ربات|مکانیک/.test(lower)) {
    components.push({
      id: 'mech_armored_chassis',
      name: 'Armored Mech Torso',
      family: 'chassis',
      layer: 'in_front_of_character',
      localX: 0,
      localY: -60,
      width: 64,
      height: 48,
      shapes: [
        { op: 'poly', points: [[14, 4], [50, 4], [58, 44], [6, 44]], color: pal.metal },
        { op: 'rect', x: 18, y: 12, w: 28, h: 14, color: pal.dark },
        { op: 'ellipse', cx: 32, cy: 19, rx: 6, ry: 6, color: pal.glow },
        { op: 'rect', x: 12, y: 32, w: 40, h: 6, color: pal.primary },
      ],
    });
  }

  // Fallback: If not explicitly decomposed by predefined domain, use manifest parts blueprint
  if (components.length === 0) {
    for (const pb of manifest.partsBlueprint) {
      components.push({
        id: pb.partId,
        name: pb.role,
        family: 'body',
        layer: pb.layer,
        localX: pb.centerX,
        localY: pb.centerY,
        width: pb.widthTexels,
        height: pb.heightTexels,
        shapes: [
          { op: 'rect', x: 2, y: 2, w: pb.widthTexels - 4, h: pb.heightTexels - 4, color: pal.primary },
          { op: 'rect', x: 4, y: 4, w: pb.widthTexels - 8, h: 4, color: pal.accent },
        ],
        ...(pb.motionType && pb.motionType !== 'static'
          ? { motion: { type: pb.motionType as never, speed: 6, amplitude: 0.1, phase: 0 } }
          : {}),
        ...(pb.ikChains
          ? {
              ikGrips: pb.ikChains.map((c) => ({
                chain: c,
                offsetX: c.includes('left') ? -32 : 32,
                offsetY: 0,
                weight: 1,
                bendDirection: (c.includes('left') ? 1 : -1) as 1 | -1,
              })),
            }
          : {}),
      });
    }
  }

  const flattenedParts = flattenHierarchyToParts(components);

  return {
    rootName: name,
    components,
    totalPartsCount: flattenedParts.length,
    spec: {
      version: 1,
      name,
      description: manifest.structuralSummary,
      anchorMode: manifest.anchorMode,
      defaultScale: 1,
      seatOffset: manifest.seatOffset,
      parts: flattenedParts,
    },
  };
}
