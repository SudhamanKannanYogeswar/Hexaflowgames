import { generateLevelBoardCoords, hexDistance, hexKey } from './hexMath';
import { createRng } from './levelGenerator';
import type { BoardShapeId, LevelConfig } from './types';

export const STREAK_REWARDS = [30, 45, 65, 90, 120, 150, 220] as const;

export function getTodayKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayKey(date = new Date()): string {
  const yest = new Date(date.getTime() - 86400000);
  return getTodayKey(yest);
}

/** Deterministic FNV-1a string hash for daily date seed. */
export function hashDateKey(dateKey: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const DAILY_SHAPES: readonly BoardShapeId[] = ['ring', 'hourglass', 'bridge', 'twin', 'star'];

/**
 * Generates the shared daily challenge board for a specific UTC date (YYYY-MM-DD).
 * Every player worldwide receives the exact same board silhouette, colors, and goals!
 */
export function generateDailyConfig(dateKey: string): LevelConfig {
  const seed = hashDateKey(dateKey);
  const rng = createRng(seed);

  // Pick one of the sculpted non-classic silhouettes (mapped to synthetic level 4..8)
  const shapeIdx = seed % DAILY_SHAPES.length;
  const syntheticLevel = 4 + shapeIdx;
  const { coords, radius, shape } = generateLevelBoardCoords(syntheticLevel);

  const colorCount = 5 + (seed % 2); // 5 or 6 colors
  const targetColorCount = 2 + (seed % 2); // 2 or 3 color targets

  const pool = Array.from({ length: colorCount }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const chosen = pool.slice(0, targetColorCount).sort((a, b) => a - b);
  const colorTargets = chosen.map((c, idx) => ({
    color: c,
    target: idx === 0 ? 20 : 15,
  }));
  const targetQuota = colorTargets.reduce((sum, ct) => sum + ct.target, 0);

  const center = { q: 0, r: 0 };
  const iceCandidates = coords.filter((c) => hexDistance(c, center) >= 2);
  for (let i = iceCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [iceCandidates[i], iceCandidates[j]] = [iceCandidates[j], iceCandidates[i]];
  }
  const iceCount = 2 + (seed % 2);
  const iceCells = iceCandidates.slice(0, iceCount).map((c, idx) => ({
    q: c.q,
    r: c.r,
    hp: idx === 0 ? 2 : 1,
  }));
  const iceKeySet = new Set(iceCells.map((ic) => hexKey(ic.q, ic.r)));

  const openCandidates = coords
    .filter((c) => !iceKeySet.has(hexKey(c.q, c.r)))
    .sort((a, b) => hexDistance(a, center) - hexDistance(b, center));

  const starterPool = openCandidates.slice(0, Math.min(openCandidates.length, 14));
  for (let i = starterPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [starterPool[i], starterPool[j]] = [starterPool[j], starterPool[i]];
  }

  const starterStacks = starterPool.slice(0, 7).map((c, i) => {
    const colorA = i < colorTargets.length ? colorTargets[i].color : i % colorCount;
    const len = 2 + Math.floor(rng() * 3);
    const mixed = rng() < 0.45;
    if (!mixed) return { q: c.q, r: c.r, stack: Array(len).fill(colorA) };
    const colorB = (colorA + 1 + Math.floor(rng() * (colorCount - 1))) % colorCount;
    const bottomLen = Math.max(1, Math.floor(len / 2));
    return {
      q: c.q,
      r: c.r,
      stack: [
        ...Array(bottomLen).fill(colorB),
        ...Array(len - bottomLen).fill(colorA),
      ],
    };
  });

  return {
    level: 9, // Enables wildcards + bombs in smart spawner
    shape,
    radius,
    cellCoords: coords,
    colorCount,
    targetQuota,
    colorTargets,
    conveyorIntervalMs: 7800,
    starterStacks,
    iceCells,
    seed,
  };
}
