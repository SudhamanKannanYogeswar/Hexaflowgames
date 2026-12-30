import type { AxialCoord, BoardShapeId } from './types';

export const HEX_RADIUS = 0.92;
export const HEX_SPACING = 1.06;
export const SQRT3 = Math.sqrt(3);

export const AXIAL_DIRS: readonly AxialCoord[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function parseHexKey(key: string): AxialCoord {
  const [q, r] = key.split(',').map(Number);
  return { q, r };
}

export function hexDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

export function getNeighborKeys(q: number, r: number): string[] {
  return AXIAL_DIRS.map((d) => hexKey(q + d.q, r + d.r));
}

/** Pointy-top axial to world XZ plane. */
export function axialToWorld(q: number, r: number, scale = 1): { x: number; z: number } {
  const size = HEX_RADIUS * HEX_SPACING * scale;
  const x = size * (SQRT3 * q + (SQRT3 / 2) * r);
  const z = size * (1.5 * r);
  return { x, z };
}

/** Generates a symmetric ring of radius N centered at (0,0). R=2 => 19 cells, R=3 => 37 cells. */
export function generateHexDisk(radius: number): AxialCoord[] {
  const coords: AxialCoord[] = [];
  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) {
      coords.push({ q, r });
    }
  }
  coords.sort((a, b) => {
    const da = hexDistance(a, { q: 0, r: 0 });
    const db = hexDistance(b, { q: 0, r: 0 });
    if (da !== db) return da - db;
    if (a.r !== b.r) return a.r - b.r;
    return a.q - b.q;
  });
  return coords;
}

const SHAPE_ROTATION: readonly BoardShapeId[] = [
  'ring',
  'hourglass',
  'bridge',
  'twin',
  'star',
  'classic',
];

export function selectLevelShape(level: number): BoardShapeId {
  if (level <= 3) return 'classic';
  return SHAPE_ROTATION[(level - 4) % SHAPE_ROTATION.length];
}

/**
 * Generates 6 distinct connected symmetric board silhouettes:
 * classic (19 / 37), ring (hollow atoll), hourglass (narrow waist),
 * bridge (notched span), twin (two lobes + causeway), star (6-point rosette).
 */
export function generateLevelBoardCoords(level: number): {
  coords: AxialCoord[];
  radius: number;
  shape: BoardShapeId;
} {
  const shape = selectLevelShape(level);
  if (level <= 3) {
    return { coords: generateHexDisk(2), radius: 2, shape: 'classic' };
  }

  const disk3 = generateHexDisk(3);

  if (shape === 'classic') {
    return { coords: disk3, radius: 3, shape };
  }

  if (shape === 'ring') {
    // 30-cell donut/atoll with open hollow core (removes center 1 + alternating inner corners? Keep center 1 + 6 ring1? No, remove center (0,0) and keep ring1+ring2+selected outer ears so it stays rich & connected!)
    const coords = disk3.filter((c) => {
      const d = hexDistance(c, { q: 0, r: 0 });
      if (d === 0) return false;
      if (d <= 2) return true;
      // Add symmetric side wings so ring has 24-30 lush cells
      const p = axialToWorld(c.q, c.r);
      return Math.abs(p.x) > Math.abs(p.z) * 0.9;
    });
    return { coords, radius: 3, shape };
  }

  if (shape === 'hourglass') {
    // Wide top & bottom lobes tapering through a crisp center waist
    const coords = disk3.filter((c) => {
      const p = axialToWorld(c.q, c.r);
      if (Math.abs(p.z) < 0.9) return Math.abs(p.x) <= 2.9;
      return Math.abs(p.x) <= 4.3;
    });
    return { coords, radius: 3, shape };
  }

  if (shape === 'bridge') {
    // Sculpted horizontal bridge: removes top/bottom far caps for sleek landscape-on-portrait span
    const coords = disk3.filter((c) => {
      if (Math.abs(c.r) === 3) return false;
      if (Math.abs(c.r) === 2 && Math.abs(c.q + c.r * 0.5) > 1.8) return false;
      return true;
    });
    return { coords, radius: 3, shape };
  }

  if (shape === 'twin') {
    // Paired left & right islands linked by a crisp central causeway
    const coords = disk3.filter((c) => {
      const d = hexDistance(c, { q: 0, r: 0 });
      if (d === 0) return true; // causeway core
      const p = axialToWorld(c.q, c.r);
      if (Math.abs(p.x) < 0.9 && Math.abs(p.z) >= 2.1) return false;
      return d <= 2 || Math.abs(p.x) >= 3.2;
    });
    return { coords, radius: 3, shape };
  }

  // 'star': 6-pointed blossom rosette (31 hexes — removes the 6 flat midpoint corners of ring 3)
  const coords = disk3.filter((c) => {
    const d = hexDistance(c, { q: 0, r: 0 });
    if (d <= 2) return true;
    // Keep true axial star tips (where one cube coord is 0)
    const s = -c.q - c.r;
    return c.q === 0 || c.r === 0 || s === 0;
  });
  return { coords, radius: 3, shape: 'star' };
}

/** Counts contiguous matching tiles from the top of a stack. */
export function getTopRunLength(stack: readonly number[]): number {
  if (stack.length === 0) return 0;
  const top = stack[stack.length - 1];
  let count = 0;
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i] === top) count++;
    else break;
  }
  return count;
}

export function getTopColor(stack: readonly number[]): number | null {
  if (stack.length === 0) return null;
  return stack[stack.length - 1];
}
