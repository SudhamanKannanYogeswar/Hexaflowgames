import { generateLevelBoardCoords, hexDistance, hexKey } from './hexMath';
import { BOMB_COLOR, WILD_COLOR, type HexCellData, type LevelConfig } from './types';

/** Deterministic Mulberry32 PRNG */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates an infinite deterministic level config from Level 1 to infinity.
 * Includes 6 rotating board silhouettes, color-specific target quotas (L3+),
 * ice cells, and escalating conveyor speed tiers.
 */
export function generateLevelConfig(level: number): LevelConfig {
  const safeLevel = Math.max(1, Math.floor(level));
  const seed = (safeLevel * 2654435761) ^ 0x9e3779b9;
  const rng = createRng(seed);

  const { coords, radius, shape } = generateLevelBoardCoords(safeLevel);

  let colorCount = 3;
  if (safeLevel === 2) colorCount = 3;
  else if (safeLevel === 3) colorCount = 4;
  else if (safeLevel <= 5) colorCount = 5;
  else colorCount = 6;

  // Hybrid-casual sawtooth pacing: target ~45–70s per level (never 120–130 tile slogs!)
  // Relief levels stay brisk; every 5th level is an exciting Hard Level spike (~60–65 tiles max).
  const isHardMilestone = safeLevel >= 5 && safeLevel % 5 === 0;
  const isReliefLevel = safeLevel >= 6 && safeLevel % 5 === 1;
  const colorTargets: Array<{ color: number; target: number }> = [];
  let targetQuota = 20;

  if (safeLevel === 1) {
    targetQuota = 20;
  } else if (safeLevel === 2) {
    targetQuota = 24;
  } else {
    const targetColorCount = safeLevel <= 5 ? 2 : isHardMilestone ? 3 : 2;
    const baseRamp = Math.min(22, 10 + Math.floor(safeLevel / 4) * 2);
    const perColorBase = isHardMilestone
      ? Math.min(22, baseRamp + 2)
      : isReliefLevel
        ? Math.max(12, baseRamp - 3)
        : baseRamp;

    const chosen: number[] = [];
    const pool = Array.from({ length: colorCount }, (_, i) => i);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    for (let i = 0; i < Math.min(targetColorCount, pool.length); i++) {
      chosen.push(pool[i]);
    }
    chosen.sort((a, b) => a - b);

    let sum = 0;
    chosen.forEach((c, idx) => {
      const bonus = isHardMilestone && idx === 0 ? 4 : idx === 0 && safeLevel % 2 === 0 ? 2 : 0;
      const amt = perColorBase + bonus;
      colorTargets.push({ color: c, target: amt });
      sum += amt;
    });
    targetQuota = Math.min(isHardMilestone ? 68 : 54, sum);
  }

  // Snappier arcade rhythm to maintain flow state without feeling frantic
  const conveyorIntervalMs = Math.max(5000, 9500 - (safeLevel - 1) * 380);

  const center = { q: 0, r: 0 };
  const byDist = [...coords].sort((a, b) => hexDistance(a, center) - hexDistance(b, center));

  const iceCells: Array<{ q: number; r: number; hp: number }> = [];
  const iceKeySet = new Set<string>();

  if (safeLevel >= 3) {
    const desiredIce =
      safeLevel === 3
        ? 1
        : safeLevel <= 5
          ? 2
          : isHardMilestone
            ? Math.min(5, 3 + Math.floor(safeLevel / 10))
            : isReliefLevel
              ? 1
              : Math.min(4, 2 + Math.floor((safeLevel - 6) / 6));

    const candidates = coords.filter((c) => hexDistance(c, center) >= 2);
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    for (let i = 0; i < Math.min(desiredIce, candidates.length); i++) {
      const c = candidates[i];
      const hp = isHardMilestone && i === 0 ? 2 : 1;
      iceCells.push({ q: c.q, r: c.r, hp });
      iceKeySet.add(hexKey(c.q, c.r));
    }
  }

  const openCandidates = byDist.filter((c) => !iceKeySet.has(hexKey(c.q, c.r)));
  const starterStacks: Array<{ q: number; r: number; stack: number[] }> = [];

  if (safeLevel === 1) {
    // Crafted instant-hook opening: placing Bay 0 [0,0,0,0] at (0,0) triggers instant 11-tile clear!
    starterStacks.push(
      { q: -1, r: 0, stack: [0, 0, 0, 0] },
      { q: 1, r: 0, stack: [1, 1, 1] },
      { q: 0, r: -1, stack: [0, 0, 0] },
      { q: 0, r: 1, stack: [2, 2, 2] }
    );
  } else {
    // Endowed Progress hook: start with ready-to-chain target clusters near center
    const starterCount = Math.min(
      Math.max(5, Math.floor(openCandidates.length * 0.28)),
      11
    );
    const shuffled = openCandidates.slice(0, Math.min(openCandidates.length, 16));
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    for (let i = 0; i < Math.min(starterCount, shuffled.length); i++) {
      const c = shuffled[i];
      // Bias starter stacks toward target colors for fast, rewarding first 2 moves
      const useTarget = colorTargets.length > 0 && (i < colorTargets.length + 2);
      const colorA = useTarget
        ? colorTargets[i % colorTargets.length].color
        : i % colorCount;
      const mixed = safeLevel >= 4 && rng() < 0.35;
      const len = mixed ? 3 + Math.floor(rng() * 2) : 3 + Math.floor(rng() * 2);
      const stack: number[] = [];
      if (mixed) {
        const colorB = (colorA + 1 + Math.floor(rng() * (colorCount - 1))) % colorCount;
        const bottomLen = Math.max(1, Math.floor(len / 2));
        for (let t = 0; t < bottomLen; t++) stack.push(colorB);
        for (let t = bottomLen; t < len; t++) stack.push(colorA);
      } else {
        for (let t = 0; t < len; t++) stack.push(colorA);
      }
      starterStacks.push({ q: c.q, r: c.r, stack });
    }
  }

  return {
    level: safeLevel,
    shape,
    radius,
    cellCoords: coords,
    colorCount,
    targetQuota,
    colorTargets,
    conveyorIntervalMs,
    starterStacks,
    iceCells,
    seed,
  };
}

/**
 * Smart Anti-Frustration Conveyor Stack Spawner.
 * Weights incoming stacks toward colors exposed on the board AND colors with remaining
 * level quota, plus unlocks thrilling Rainbow Wildcard (L2+) and Bomb (L4+) stacks!
 */
export function generateConveyorStack(
  config: LevelConfig,
  cells: Map<string, HexCellData>,
  serial: number,
  options?: {
    highMatch?: boolean;
    level1Intro?: boolean;
    neededColors?: number[];
  }
): number[] {
  const rng = createRng((config.seed ^ Math.imul(serial + 1, 0x85ebca6b)) >>> 0);

  // Level 1 instant-gratification opening
  if (options?.level1Intro) {
    if (serial === 0) return [0, 0, 0, 0];
    if (serial === 1) return [1, 1, 1, 1];
    if (serial === 2) return [2, 2, 2, 2];
  }

  // Introduce Rainbow Wildcard early on Level 2 so players experience the magic fast!
  if (config.level === 2 && serial === 2 && !options?.highMatch) {
    return [WILD_COLOR, WILD_COLOR, WILD_COLOR];
  }
  // Introduce Bomb early on Level 4!
  if (config.level === 4 && serial === 2 && !options?.highMatch) {
    return [BOMB_COLOR];
  }

  // Occasional Wildcard / Bomb special stacks during ongoing play
  if (!options?.highMatch && serial >= 3) {
    const specialRoll = rng();
    if (config.level >= 2 && specialRoll < 0.085) {
      const wLen = rng() < 0.45 ? 2 : 3;
      return Array(wLen).fill(WILD_COLOR);
    }
    if (config.level >= 4 && specialRoll >= 0.085 && specialRoll < 0.145) {
      return [BOMB_COLOR];
    }
  }

  // Count exposed colors on board + boost remaining quota target colors
  const topWeights = new Array<number>(config.colorCount).fill(0.45);
  let hasExposed = false;
  cells.forEach((cell) => {
    if (cell.iceHp > 0 || cell.stack.length === 0) return;
    const top = cell.stack[cell.stack.length - 1];
    if (top >= 0 && top < config.colorCount) {
      topWeights[top] += 2.3;
      hasExposed = true;
    }
    if (cell.stack.length >= 2) {
      const below = cell.stack[cell.stack.length - 2];
      if (below >= 0 && below < config.colorCount && below !== top) {
        topWeights[below] += 0.6;
      }
    }
  });

  if (options?.neededColors && options.neededColors.length > 0) {
    for (const nc of options.neededColors) {
      if (nc >= 0 && nc < config.colorCount) {
        topWeights[nc] += 1.9;
        hasExposed = true;
      }
    }
  }

  const pickColor = (preferExposed: boolean): number => {
    if (!preferExposed || !hasExposed) {
      return Math.floor(rng() * config.colorCount);
    }
    const total = topWeights.reduce((acc, w) => acc + w, 0);
    let r = rng() * total;
    for (let i = 0; i < topWeights.length; i++) {
      r -= topWeights[i];
      if (r <= 0) return i;
    }
    return 0;
  };

  const biasThreshold = options?.highMatch ? 0.94 : 0.68;
  const preferExposed = rng() < biasThreshold;

  const stackSize = options?.highMatch
    ? 3 + (rng() < 0.55 ? 1 : 0)
    : config.level <= 2
      ? 3 + (rng() < 0.4 ? 1 : 0)
      : 2 + Math.floor(rng() * 3);

  const singleChance = options?.highMatch
    ? 0.72
    : config.level <= 2
      ? 0.65
      : config.level <= 5
        ? 0.44
        : 0.34;

  const roll = rng();
  const topColor = pickColor(preferExposed);

  if (roll < singleChance) {
    return Array(stackSize).fill(topColor);
  }

  let bottomColor = pickColor(rng() < 0.5);
  if (bottomColor === topColor) {
    bottomColor = (topColor + 1 + Math.floor(rng() * (config.colorCount - 1))) % config.colorCount;
  }

  if (config.level >= 5 && stackSize === 4 && rng() < 0.2 && config.colorCount >= 3) {
    const midColor = (topColor + bottomColor + 1) % config.colorCount;
    return [bottomColor, midColor, topColor, topColor];
  }

  const topCount = stackSize === 4 ? (rng() < 0.55 ? 2 : 3) : stackSize === 3 ? 2 : 1;
  const bottomCount = stackSize - topCount;
  const result: number[] = [];
  for (let i = 0; i < bottomCount; i++) result.push(bottomColor);
  for (let i = 0; i < topCount; i++) result.push(topColor);
  return result;
}
