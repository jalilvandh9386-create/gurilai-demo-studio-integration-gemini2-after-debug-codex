import { MeshPlane, type Texture } from 'pixi.js';

export interface DeformableWingMeshHandle {
  mesh: MeshPlane;
  side: 'left' | 'right';
  texWidth: number;
  texHeight: number;
  verticesX: number;
  verticesY: number;
  restPositions: Float32Array;
}

/**
 * Builds a PixiJS v8 deformable MeshPlane for an articulated left or right wing.
 * The inner root edge remains anchored rigidly to the gorilla's upper back while
 * outer feathers flex smoothly along an aerodynamic wave during flapping.
 */
export function createDeformableWingMesh(
  texture: Texture,
  side: 'left' | 'right',
  targetWidth = 212,
  targetHeight = 184
): DeformableWingMeshHandle {
  const verticesX = 8;
  const verticesY = 5;
  const mesh = new MeshPlane({
    texture,
    verticesX,
    verticesY,
  });

  const texW = Math.max(1, texture.width || targetWidth);
  const texH = Math.max(1, texture.height || targetHeight);
  const scale = Math.min(targetWidth / texW, targetHeight / texH);
  mesh.scale.set(scale);

  // Anchor at inner-back root so wing rotates & flexes cleanly out of the shoulder blades
  const rootShiftX = side === 'left' ? -texW * 0.91 : -texW * 0.09;
  const rootShiftY = -texH * 0.42;
  mesh.x = rootShiftX * scale;
  mesh.y = rootShiftY * scale;

  const posBuffer = mesh.geometry.getBuffer('aPosition');
  const restPositions = new Float32Array(posBuffer.data as Float32Array);

  return {
    mesh,
    side,
    texWidth: texW,
    texHeight: texH,
    verticesX,
    verticesY,
    restPositions,
  };
}

/**
 * Applies smooth vertex deformation across the wing mesh grid.
 * distFromRoot = 0 at the shoulder-blade spine anchor -> 0 deformation (never detaches!)
 * distFromRoot = 1 at the wingtip -> full feather camber + trailing-edge flex.
 */
export function updateDeformableWingMesh(
  handle: DeformableWingMeshHandle,
  timeSec: number,
  flapSpeed: number,
  flapAmplitude: number
): void {
  const posBuffer = handle.mesh.geometry.getBuffer('aPosition');
  const data = posBuffer.data as Float32Array;
  const rest = handle.restPositions;
  const { verticesX, verticesY, texWidth, texHeight, side } = handle;

  const beat = Math.sin(timeSec * flapSpeed);
  const lagWave = Math.sin(timeSec * flapSpeed - 0.85);

  for (let iy = 0; iy < verticesY; iy++) {
    const ny = iy / Math.max(1, verticesY - 1); // 0 top leading edge .. 1 bottom feather tips
    for (let ix = 0; ix < verticesX; ix++) {
      const idx = (iy * verticesX + ix) * 2;
      const rx = rest[idx];
      const ry = rest[idx + 1];

      // Left wing root is on the right edge (nx=1); right wing root is on the left edge (nx=0)
      const nx = ix / Math.max(1, verticesX - 1);
      const distFromRoot = side === 'left' ? 1 - nx : nx;

      // Quadratic flex curve keeps inner attachment completely locked at distFromRoot=0
      const tipWeight = distFromRoot * distFromRoot;
      const camberLift =
        (-beat * 0.14 + lagWave * 0.22 * (0.4 + ny * 0.8)) *
        texHeight *
        flapAmplitude *
        tipWeight;
      const spanStretch =
        Math.cos(timeSec * flapSpeed) * 0.04 * texWidth * flapAmplitude * tipWeight * (side === 'left' ? -1 : 1);

      data[idx] = rx + spanStretch;
      data[idx + 1] = ry + camberLift;
    }
  }

  posBuffer.update();
}
