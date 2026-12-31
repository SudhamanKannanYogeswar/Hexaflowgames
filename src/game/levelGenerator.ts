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

  // 100-level World Era modifiers unlock new elements across 10 Realms + infinite Ascension Leagues:
  // W1 (1–100): Classic | W2 (101–200): Dual Ice | W3 (201–300): Blitz Surge
  // W4 (301–400): Wild Rush | W5 (401–500): Vault Core | W6 (501–600): Prism Frenzy
  // W7 (601–700): Heavy Lock | W8 (701–800): Overdrive Belt | W9 (801–900): Quad Quota
  // W10 (901–1000): Grand Gauntlet | W11+ (1001+): Infinite Ascension Leagues
  const worldTier = Math.floor((safeLevel - 1) / 100);
  const ascensionTier = Math.max(0, worldTier - 9);
  const isDualIceOrHigher = worldTier >= 1;
  const isBlitzOrHigher = worldTier >= 2;
  const isVaultOrHigher = worldTier >= 4;
  const isPrismOrHigher = worldTier >= 5;
  const isHeavyLockOrHigher = worldTier >= 6;
  const isOverdriveOrHigher = worldTier >= 7;
  const isQuadQuotaOrHigher = worldTier >= 8;
  const isGauntletOrHigher = worldTier >= 9;

  // Hybrid-casual sawtooth pacing: relief levels stay brisk; every 5th level is Hard;
  // L50/150/etc. are Mini-Bosses and L100/200/etc. are World Gate Bosses!
  const isHardMilestone = safeLevel >= 5 && safeLevel % 5 === 0;
  const isMiniBoss = safeLevel >= 50 && safeLevel % 50 === 0 && safeLevel % 100 !== 0;
  const isWorldBoss = safeLevel >= 100 && safeLevel % 100 === 0;
  const isBossLevel = isMiniBoss || isWorldBoss;
  const isReliefLevel = safeLevel >= 6 && safeLevel % 5 === 1;
  const colorTargets: Array<{ color: number; target: number }> = [];
  let targetQuota = 20;

  if (safeLevel === 1) {
    targetQuota = 20;
  } else if (safeLevel === 2) {
    targetQuota = 24;
  } else {
    const targetColorCount =
      safeLevel <= 5
        ? 2
        : isQuadQuotaOrHigher && (isHardMilestone || isBossLevel)
          ? 4
          : isHardMilestone || isBossLevel
            ? 3
            : isBlitzOrHigher && !isReliefLevel
              ? 3
              : 2;
    const eraBaseBoost = Math.min(8, worldTier);
    const withinWorldStep = Math.floor(((safeLevel - 1) % 100) / 25) * 2;
    const baseRamp = Math.min(28, 10 + Math.floor(safeLevel / 5) * 2 + eraBaseBoost + (worldTier === 0 ? Math.floor(withinWorldStep * 0.5) : 0));
    const perColorBase = isWorldBoss
      ? Math.min(34, baseRamp + 6)
      : isMiniBoss
        ? Math.min(31, baseRamp + 4)
        : isHardMilestone
          ? Math.min(28, baseRamp + 2)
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
      const bonus = isWorldBoss && idx < 2 ? 4 : isHardMilestone && idx === 0 ? 4 : idx === 0 && safeLevel % 2 === 0 ? 2 : 0;
      const amt = perColorBase + bonus;
      colorTargets.push({ color: c, target: amt });
      sum += amt;
    });
    const ascCapBonus = Math.min(20, ascensionTier * 4);
    const bossCapBonus = isWorldBoss ? 20 : isMiniBoss ? 10 : 0;
    const hardCap = (isGauntletOrHigher ? 88 : isVaultOrHigher ? 76 : 64) + withinWorldStep + ascCapBonus + bossCapBonus;
    const normalCap = (isGauntletOrHigher ? 72 : isVaultOrHigher ? 62 : 52) + Math.floor(withinWorldStep * 0.7) + Math.floor(ascCapBonus * 0.7);
    targetQuota = Math.min(isHardMilestone || isBossLevel ? hardCap : normalCap, sum);
  }

  // Snappier arcade rhythm to maintain flow state; Bosses tighten belt pace noticeably
  const speedFloor =
    ascensionTier >= 1
      ? Math.max(3200, 3500 - ascensionTier * 80)
      : isOverdriveOrHigher
        ? 3550
        : isPrismOrHigher
          ? 3900
          : isBlitzOrHigher
            ? 4200
            : 5000;
  const blitzOffset = isOverdriveOrHigher
    ? 1250
    : isPrismOrHigher
      ? 900
      : isBlitzOrHigher
        ? 600
        : 0;
  const bossSpeedCut = isWorldBoss ? 480 : isMiniBoss ? 320 : 0;
  const conveyorIntervalMs = Math.max(
    Math.max(3000, speedFloor - bossSpeedCut),
    9500 - (safeLevel - 1) * 380 - blitzOffset - bossSpeedCut
  );

  const center = { q: 0, r: 0 };
  const byDist = [...coords].sort((a, b) => hexDistance(a, center) - hexDistance(b, center));

  const iceCells: Array<{ q: number; r: number; hp: number }> = [];
  const iceKeySet = new Set<string>();

  if (safeLevel >= 3) {
    const eraIceBonus = isHeavyLockOrHigher ? 3 : isVaultOrHigher ? 2 : isDualIceOrHigher ? 1 : 0;
    const bossIceBonus = isWorldBoss ? 2 : isMiniBoss ? 1 : 0;
    const maxIceCap = (isHeavyLockOrHigher ? 8 : isVaultOrHigher ? 7 : isDualIceOrHigher ? 6 : 5) + (isBossLevel ? 1 : 0);
    const desiredIce =
      safeLevel === 3
        ? 1
        : safeLevel <= 5
          ? 2
          : isHardMilestone || isBossLevel
            ? Math.min(maxIceCap, 3 + Math.floor(safeLevel / 10) + eraIceBonus + bossIceBonus)
            : isReliefLevel
              ? 1 + (isDualIceOrHigher ? 1 : 0)
              : Math.min(maxIceCap - 1, 2 + Math.floor((safeLevel - 6) / 6) + eraIceBonus);

    const candidates = coords.filter((c) => hexDistance(c, center) >= (isVaultOrHigher || isWorldBoss ? 1 : 2));
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    for (let i = 0; i < Math.min(desiredIce, candidates.length); i++) {
      const c = candidates[i];
      // Heavy Lock (L601+) introduces 4 HP reinforced shields; Bosses add +1 armor HP on lead locks!
      const baseHp = isHeavyLockOrHigher
        ? isHardMilestone && i < 2
          ? Math.min(5, 4 + Math.floor(ascensionTier / 3))
          : i < 3
            ? 3
            : 2
        : isVaultOrHigher
          ? isHardMilestone && i < 2
            ? 3
            : 2
          : isDualIceOrHigher
            ? isHardMilestone && i === 0
              ? 3
              : i < 2
                ? 2
                : 1
            : isHardMilestone && i === 0
              ? 2
              : 1;
      const hp = isBossLevel && i === 0 ? Math.min(5, baseHp + 1) : baseHp;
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

  // Real per-World blocker & distraction schedule so each 100-level World introduces a new 3D Candy Crush–style obstacle:
  const frostPulseEveryMoves =
    ascensionTier >= 1
      ? 7
      : worldTier >= 7
        ? 8
        : worldTier >= 5
          ? 10
          : worldTier >= 2
            ? 12
            : worldTier >= 1
              ? 14
              : 0;
  const beltSurgeAtPct = worldTier >= 2 ? 0.65 : 0;
  const coreVaultLocks = worldTier >= 4;
  const tallStacks = worldTier >= 3;

  // Track occupied static-blocker cells so obstacles never stack unfairly on the same slot
  const blockedKeys = new Set<string>(iceKeySet);
  const starterKeySet = new Set<string>(starterStacks.map((s) => hexKey(s.q, s.r)));

  const pickOpenForBlocker = (minDist: number, maxCount: number): Array<{ q: number; r: number }> => {
    const pool = coords.filter((c) => {
      const k = hexKey(c.q, c.r);
      return hexDistance(c, center) >= minDist && !blockedKeys.has(k) && !starterKeySet.has(k);
    });
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const chosen = pool.slice(0, Math.min(maxCount, Math.max(0, pool.length - 4)));
    chosen.forEach((c) => blockedKeys.add(hexKey(c.q, c.r)));
    return chosen;
  };

  // W1 (L6+): Candy Jelly / Frosting Floor underneath open hexes (1 layer in W1, 2 layers in W2+)
  const frostingCells: Array<{ q: number; r: number; hp: number }> = [];
  if (safeLevel >= 6) {
    const jellyCount = isHardMilestone ? 4 : worldTier >= 1 ? 3 : 2;
    const jellyPool = coords.filter((c) => !iceKeySet.has(hexKey(c.q, c.r)));
    for (let i = jellyPool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [jellyPool[i], jellyPool[j]] = [jellyPool[j], jellyPool[i]];
    }
    for (let i = 0; i < Math.min(jellyCount, jellyPool.length); i++) {
      const c = jellyPool[i];
      frostingCells.push({ q: c.q, r: c.r, hp: worldTier >= 1 && (isHardMilestone || i === 0) ? 2 : 1 });
    }
  }

  // W3 (L201+): Ticking Countdown Bomb orbs placed on starter stacks
  const countdownCells: Array<{ q: number; r: number; moves: number }> = [];
  if (worldTier >= 2 && starterStacks.length > 0) {
    const cdCount = worldTier >= 9 ? 2 : 1;
    const movesLimit = ascensionTier >= 1 ? 7 : worldTier >= 6 ? 8 : 9;
    for (let i = 0; i < Math.min(cdCount, starterStacks.length); i++) {
      const st = starterStacks[i];
      countdownCells.push({ q: st.q, r: st.r, moves: movesLimit });
    }
  }

  // W4 (L301+): Spreading Molten Chocolate Tar (oozes onto 1 empty adjacent cell every 3–4 moves)
  const tarCells: Array<{ q: number; r: number; hp: number }> = [];
  let tarSpreadEveryMoves = 0;
  if (worldTier >= 3) {
    const tarCount = worldTier >= 9 || isHardMilestone ? 2 : 1;
    const chosenTar = pickOpenForBlocker(2, tarCount);
    chosenTar.forEach((c) => tarCells.push({ q: c.q, r: c.r, hp: worldTier >= 6 ? 2 : 1 }));
    if (tarCells.length > 0) {
      tarSpreadEveryMoves = ascensionTier >= 1 ? 3 : isHardMilestone ? 3 : 4;
    }
  }

  // W5 (L401+): Licorice Swirl Heavy Crates (armored 1–3 HP blocks cleared by adjacent matches/bombs)
  const crateCells: Array<{ q: number; r: number; hp: number }> = [];
  if (worldTier >= 4) {
    const crateCount = worldTier >= 9 ? 3 : isHardMilestone ? 2 : 2;
    const chosenCrates = pickOpenForBlocker(1, crateCount);
    chosenCrates.forEach((c, idx) =>
      crateCells.push({
        q: c.q,
        r: c.r,
        hp: worldTier >= 9 && idx === 0 ? 3 : isHardMilestone ? 2 : 1,
      })
    );
  }

  // W6 (L501+): Cross-linked Satin Ribbon Locks strapping starter stacks down
  const ribbonCells: Array<{ q: number; r: number; hp: number }> = [];
  if (worldTier >= 5 && starterStacks.length >= 2) {
    const ribCount = worldTier >= 9 ? 2 : 1;
    for (let i = 1; i < Math.min(1 + ribCount, starterStacks.length); i++) {
      const st = starterStacks[i];
      ribbonCells.push({ q: st.q, r: st.r, hp: worldTier >= 7 || isHardMilestone ? 2 : 1 });
    }
  }

  // W7 (L601+): Disguised Mystery `?` Crystal Shells hiding true color on starter stacks
  const mysteryCells: Array<{ q: number; r: number }> = [];
  if (worldTier >= 6 && starterStacks.length >= 3) {
    const mystCount = worldTier >= 9 ? 3 : 2;
    for (let i = 0; i < Math.min(mystCount, starterStacks.length); i++) {
      const st = starterStacks[(i + 2) % starterStacks.length];
      if (!countdownCells.some((c) => c.q === st.q && c.r === st.r)) {
        mysteryCells.push({ q: st.q, r: st.r });
      }
    }
  }

  // W8 (L701+): Conveyor Portal vortex rings that teleport stacks every 4 moves
  const portalCells: Array<{ q: number; r: number }> = [];
  let portalEveryMoves = 0;
  if (worldTier >= 7) {
    const pPool = coords.filter((c) => !blockedKeys.has(hexKey(c.q, c.r)) && hexDistance(c, center) >= 1);
    for (let i = 0; i < Math.min(2, pPool.length); i++) {
      const idx = Math.floor((i * pPool.length) / 2);
      portalCells.push({ q: pPool[idx].q, r: pPool[idx].r });
    }
    if (portalCells.length >= 2) {
      portalEveryMoves = ascensionTier >= 1 ? 3 : 4;
    }
  }

  // W9 (L801+): Rising Magma / Lava Floor crust sealing outer-ring cells periodically
  const lavaCells: Array<{ q: number; r: number }> = [];
  let lavaEveryMoves = 0;
  if (worldTier >= 8) {
    const chosenLava = pickOpenForBlocker(2, worldTier >= 9 ? 2 : 1);
    chosenLava.forEach((c) => lavaCells.push({ q: c.q, r: c.r }));
    if (lavaCells.length > 0) {
      lavaEveryMoves = ascensionTier >= 1 ? 4 : 5;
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
    frostPulseEveryMoves,
    beltSurgeAtPct,
    coreVaultLocks,
    tallStacks,
    frostingCells,
    tarCells,
    tarSpreadEveryMoves,
    crateCells,
    ribbonCells,
    mysteryCells,
    countdownCells,
    portalCells,
    portalEveryMoves,
    lavaCells,
    lavaEveryMoves,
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
  // Wild Rush (L301+) & Prism Frenzy (L501+) dramatically boost Wildcard & Bomb cadence!
  if (!options?.highMatch && serial >= 3) {
    const worldTier = Math.floor((config.level - 1) / 100);
    const wildChance = worldTier >= 5 ? 0.165 : worldTier >= 3 ? 0.14 : 0.085;
    const bombChance = worldTier >= 5 ? 0.095 : worldTier >= 3 ? 0.08 : 0.06;
    const specialRoll = rng();
    if (config.level >= 2 && specialRoll < wildChance) {
      const wLen = rng() < 0.45 ? 2 : 3;
      return Array(wLen).fill(WILD_COLOR);
    }
    if (config.level >= 4 && specialRoll >= wildChance && specialRoll < wildChance + bombChance) {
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
      : config.tallStacks
        ? 3 + Math.floor(rng() * 3) // Tall 3–5 tile stacks in Wild Sanctuary (L301+)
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

  const worldTier = Math.floor((config.level - 1) / 100);
  const tripleMixChance = worldTier >= 5 ? 0.34 : worldTier >= 3 ? 0.28 : 0.2;
  if (config.level >= 5 && stackSize === 4 && rng() < tripleMixChance && config.colorCount >= 3) {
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
