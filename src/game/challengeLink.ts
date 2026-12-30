import { generateLevelBoardCoords, hexDistance, hexKey } from './hexMath';
import { createRng } from './levelGenerator';
import type { BoardShapeId, LevelConfig } from './types';

export type ParsedChallenge =
  | { kind: 'seed'; seed: number; targetScore: number | null }
  | { kind: 'daily'; dateKey: string; targetScore: number | null };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_SEED = 2147483647;
const MAX_TARGET = 999999;

export function parseChallengeFromUrl(search?: string): ParsedChallenge | null {
  try {
    const raw =
      search ?? (typeof window !== 'undefined' ? window.location.search : '');
    if (!raw || raw.length > 256) return null;
    const params = new URLSearchParams(raw);

    const targetRaw = params.get('target');
    let targetScore: number | null = null;
    if (targetRaw !== null && /^\d{1,6}$/.test(targetRaw)) {
      const parsed = Number.parseInt(targetRaw, 10);
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= MAX_TARGET) {
        targetScore = parsed;
      }
    }

    const dailyRaw = params.get('daily');
    if (dailyRaw && DATE_RE.test(dailyRaw)) {
      return { kind: 'daily', dateKey: dailyRaw, targetScore };
    }

    const seedRaw = params.get('seed');
    if (seedRaw && /^\d{1,10}$/.test(seedRaw)) {
      const seed = Number.parseInt(seedRaw, 10);
      if (Number.isFinite(seed) && seed >= 1 && seed <= MAX_SEED) {
        return { kind: 'seed', seed, targetScore };
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function buildChallengeUrl(opts: {
  seed?: number;
  dailyDateKey?: string;
  targetScore?: number;
}): string {
  try {
    const base =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : '';
    const params = new URLSearchParams();
    if (opts.dailyDateKey && DATE_RE.test(opts.dailyDateKey)) {
      params.set('daily', opts.dailyDateKey);
    } else if (
      typeof opts.seed === 'number' &&
      Number.isFinite(opts.seed) &&
      opts.seed >= 1
    ) {
      params.set('seed', String(Math.floor(opts.seed) % MAX_SEED || 1));
    }
    if (
      typeof opts.targetScore === 'number' &&
      Number.isFinite(opts.targetScore) &&
      opts.targetScore > 0
    ) {
      params.set('target', String(Math.min(MAX_TARGET, Math.floor(opts.targetScore))));
    }
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  } catch {
    return '';
  }
}

const CHALLENGE_SHAPES: readonly BoardShapeId[] = [
  'classic',
  'ring',
  'hourglass',
  'bridge',
  'twin',
  'star',
];

/** Deterministic board builder for friend-shared ?seed= challenge links. */
export function generateChallengeConfig(seedInput: number): LevelConfig {
  const seed = Math.max(1, Math.floor(seedInput) % MAX_SEED);
  const rng = createRng(seed);

  const shapeIdx = seed % CHALLENGE_SHAPES.length;
  const syntheticLevel = 3 + shapeIdx;
  const { coords, radius, shape } = generateLevelBoardCoords(syntheticLevel);

  const colorCount = 4 + (seed % 3); // 4..6 colors
  const pool = Array.from({ length: colorCount }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const targetCount = 2;
  const colorTargets = pool
    .slice(0, targetCount)
    .sort((a, b) => a - b)
    .map((color, idx) => ({
      color,
      target: idx === 0 ? 20 : 15,
    }));
  const targetQuota = colorTargets.reduce((sum, ct) => sum + ct.target, 0);

  const center = { q: 0, r: 0 };
  const iceCandidates = coords.filter((c) => hexDistance(c, center) >= 2);
  for (let i = iceCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [iceCandidates[i], iceCandidates[j]] = [iceCandidates[j], iceCandidates[i]];
  }
  const iceCells = iceCandidates.slice(0, 2).map((c) => ({ q: c.q, r: c.r, hp: 1 }));
  const iceSet = new Set(iceCells.map((ic) => hexKey(ic.q, ic.r)));

  const openCandidates = coords
    .filter((c) => !iceSet.has(hexKey(c.q, c.r)))
    .sort((a, b) => hexDistance(a, center) - hexDistance(b, center));

  const starterPool = openCandidates.slice(0, Math.min(openCandidates.length, 13));
  for (let i = starterPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [starterPool[i], starterPool[j]] = [starterPool[j], starterPool[i]];
  }

  const starterStacks = starterPool.slice(0, 6).map((c, i) => {
    const colorA = i < colorTargets.length ? colorTargets[i].color : i % colorCount;
    const len = 2 + Math.floor(rng() * 3);
    if (rng() < 0.5) return { q: c.q, r: c.r, stack: Array(len).fill(colorA) };
    const colorB = (colorA + 1 + Math.floor(rng() * (colorCount - 1))) % colorCount;
    const bottomLen = Math.max(1, Math.floor(len / 2));
    return {
      q: c.q,
      r: c.r,
      stack: [...Array(bottomLen).fill(colorB), ...Array(len - bottomLen).fill(colorA)],
    };
  });

  return {
    level: 7, // Enables wildcards + bombs for exciting challenge boards
    shape,
    radius,
    cellCoords: coords,
    colorCount,
    targetQuota,
    colorTargets,
    conveyorIntervalMs: 8200,
    starterStacks,
    iceCells,
    seed,
  };
}
